"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ApiKeyInput } from "@/components/ApiKeyInput";
import { CommentaryOverlay } from "@/components/CommentaryOverlay";
import { ShareButton } from "@/components/ShareButton";
import { PlayerNameInput } from "@/components/PlayerNameInput";
import { Button } from "@/components/ui/button";
import { useScreenCapture } from "@/hooks/useScreenCapture";
import { useCommentary } from "@/hooks/useCommentary";
import { useVoice } from "@/hooks/useVoice";
import { PLAYER_NAME_STORAGE_KEY } from "@/lib/player";

const FRAME_INTERVAL_MS = 12000;

export default function Home() {
  const [clientKey, setClientKey] = useState<string>("");
  const [playerName, setPlayerName] = useState("");
  // hasKey starts false and is resolved from /api/config, so the server's env decides.
  const [hasKey, setHasKey] = useState(false);
  const [keyLoading, setKeyLoading] = useState(true);
  const [voiceOn, setVoiceOn] = useState(true);
  // isStarting stops a double click from spawning two capture loops.
  const [isStarting, setIsStarting] = useState(false);
  const isStartingRef = useRef(false);

  const [displayTime, setDisplayTime] = useState<string | null>(null);
  useEffect(() => {
    const fmt = () =>
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const tick = () => setDisplayTime(fmt());
    // First tick is deferred, not run in the effect body, so the clock still
    // renders only on the client and the effect doesn't set state synchronously.
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, []);

  const { isCapturing, error: captureError, startCapture, stopCapture, getFrame, waitForFrame } =
    useScreenCapture();
  const { commentate, currentText, isStreaming, error: commentaryError, reset } =
    useCommentary(clientKey, playerName);
  const { speak, stop: stopVoice, setEnabled: setVoiceEnabled } = useVoice();

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const commentateRef = useRef(commentate);
  const getFrameRef = useRef(getFrame);
  const prevStreamingRef = useRef(false);
  // mountedRef and startAbortRef guard handleStart against unmount or stop
  // racing its awaits (startCapture, waitForFrame). Without them, leaving the
  // page or clicking End Broadcast during the 2s frame poll could schedule an
  // interval against null capture refs.
  const mountedRef = useRef(true);
  const startAbortRef = useRef<AbortController | null>(null);

  useEffect(() => { commentateRef.current = commentate; }, [commentate]);
  useEffect(() => { getFrameRef.current = getFrame; }, [getFrame]);

  // The server reports whether it has a provider key; otherwise use a saved browser key.
  useEffect(() => {
    fetch("/api/config")
      .then((r) => r.json())
      .then(({ hasServerKey }: { hasServerKey: boolean }) => {
        if (hasServerKey) {
          setHasKey(true);
        } else {
          const saved = localStorage.getItem("sportscast_api_key");
          if (saved) {
            setClientKey(saved);
            setHasKey(true);
          }
        }
      })
      .catch(() => {
        // Fallback: try localStorage
        const saved = localStorage.getItem("sportscast_api_key");
        if (saved) {
          setClientKey(saved);
          setHasKey(true);
        }
      })
      .finally(() => {
        setPlayerName(localStorage.getItem(PLAYER_NAME_STORAGE_KEY) ?? "");
        setKeyLoading(false);
      });
  }, []);

  // Speak when a commentary burst finishes streaming.
  // Never speak when an error fired. useCommentary also clears currentText on
  // error; this check keeps a half-sentence from being spoken if that changes.
  useEffect(() => {
    const wasStreaming = prevStreamingRef.current;
    prevStreamingRef.current = isStreaming;
    if (wasStreaming && !isStreaming && currentText && !commentaryError) {
      speak(currentText);
    }
  }, [isStreaming, currentText, commentaryError, speak]);

  useEffect(() => {
    setVoiceEnabled(voiceOn);
  }, [voiceOn, setVoiceEnabled]);

  // The browser's own "Stop sharing" button bypasses handleStop, so clear the
  // interval whenever isCapturing turns false.
  useEffect(() => {
    if (!isCapturing) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      // Ensure voice + state are cleaned up for the native-stop path
      stopVoice();
      reset();
    }
  }, [isCapturing, stopVoice, reset]);

  const handleNameChange = useCallback((name: string) => {
    setPlayerName(name);
    const trimmed = name.trim();
    if (trimmed) localStorage.setItem(PLAYER_NAME_STORAGE_KEY, trimmed);
    else localStorage.removeItem(PLAYER_NAME_STORAGE_KEY);
  }, []);

  const handleKeySet = useCallback((key: string) => {
    setClientKey(key);
    setHasKey(true);
  }, []);

  const handleChangeKey = useCallback(() => {
    // Abort any in-flight handleStart so a pending picker grant doesn't leak
    // a screen-share track after the user changes keys.
    startAbortRef.current?.abort();
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    stopCapture();
    stopVoice();
    reset();
    localStorage.removeItem("sportscast_api_key");
    setClientKey("");
    setHasKey(false);
  }, [stopCapture, stopVoice, reset]);

  // isStartingRef prevents double-click; isStarting disables the button.
  // First commentary fires as soon as a decodable frame is ready (within ~2s),
  // not after the full 12s interval.
  const handleStart = useCallback(async () => {
    if (isStartingRef.current) return;
    isStartingRef.current = true;
    setIsStarting(true);

    // Fresh abort signal scoped to THIS start attempt. Aborted by unmount,
    // handleStop, or handleChangeKey.
    startAbortRef.current?.abort();
    const ac = new AbortController();
    startAbortRef.current = ac;
    const isCancelled = () => !mountedRef.current || ac.signal.aborted;

    try {
      console.time("[sportscast] capture-to-first-frame");
      const ok = await startCapture();
      if (!ok) return;
      // If unmount or stop fired while the picker was open, the user can
      // still grant capture after the cleanup ran. The newly-acquired stream
      // must be stopped or it keeps recording silently. stopCapture() is
      // idempotent and tears down the tracks held in streamRef.
      if (isCancelled()) {
        stopCapture();
        return;
      }

      // Wait for the first decodable frame, then commentate immediately.
      const ready = await waitForFrame(2000);
      if (isCancelled()) {
        stopCapture();
        return;
      }
      console.timeEnd("[sportscast] capture-to-first-frame");
      if (ready) {
        const first = getFrameRef.current();
        if (first) {
          console.time("[sportscast] first-commentary-text");
          commentateRef.current(first);
        }
      }

      if (isCancelled()) {
        stopCapture();
        return;
      }
      intervalRef.current = setInterval(() => {
        const f = getFrameRef.current();
        if (f) commentateRef.current(f);
      }, FRAME_INTERVAL_MS);
    } finally {
      isStartingRef.current = false;
      setIsStarting(false);
    }
  }, [startCapture, stopCapture, waitForFrame]);

  const handleStop = useCallback(() => {
    // Cancel any in-flight handleStart (waitForFrame poll may still be running)
    startAbortRef.current?.abort();
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    stopCapture();
    stopVoice();
    reset();
  }, [stopCapture, stopVoice, reset]);

  // Full cleanup on unmount: stop tracks, abort fetches, cancel voice, and
  // abort handleStart so a pending waitForFrame doesn't start an interval on
  // an unmounted component.
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      startAbortRef.current?.abort();
      if (intervalRef.current) clearInterval(intervalRef.current);
      stopCapture();
      reset();
      stopVoice();
    };
  }, [stopCapture, reset, stopVoice]);

  const error = captureError ?? commentaryError;

  // Loading skeleton while we check server key
  if (keyLoading) {
    return (
      <main className="min-h-screen bg-zinc-950 flex items-center justify-center">
        <div className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-white flex flex-col">
      <header className="flex items-center justify-between px-8 py-5 border-b border-zinc-900">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-red-600" />
          <span className="font-black text-xl tracking-widest uppercase">Sportscast</span>
        </div>
        {hasKey && !clientKey && (
          // Server key — no "change key" needed
          null
        )}
        {hasKey && clientKey && (
          <button
            onClick={handleChangeKey}
            className="text-xs text-zinc-600 hover:text-zinc-400 transition-colors"
          >
            change key
          </button>
        )}
      </header>

      <div className="flex-1 flex flex-col items-center justify-center px-8 py-12">
        <AnimatePresence mode="wait">
          {!hasKey ? (
            <motion.div
              key="onboarding"
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              className="flex flex-col gap-8 items-center text-center max-w-lg"
            >
              <div>
                <h1 className="text-5xl font-black tracking-tight mb-3">
                  Your screen.{" "}
                  <span className="text-red-500">Live on air.</span>
                </h1>
                <p className="text-zinc-400 text-lg">
                  Share your screen. AI commentates everything like a world
                  championship is on the line.
                </p>
              </div>
              <ApiKeyInput onSave={handleKeySet} />
            </motion.div>
          ) : (
            <motion.div
              key="broadcaster"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="w-full max-w-3xl flex flex-col gap-8"
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-2 h-2 rounded-full transition-colors duration-300 ${
                    isCapturing ? "bg-red-500 animate-pulse" : "bg-zinc-700"
                  }`}
                />
                <span className="text-xs font-mono uppercase tracking-widest text-zinc-500">
                  {isCapturing ? "Live" : "Off Air"}
                </span>
                {isStreaming && (
                  <span className="text-xs font-mono text-red-400 animate-pulse">
                    · Commentating
                  </span>
                )}
              </div>

              <div
                id="share-card"
                className="bg-zinc-900 rounded-xl p-8 border border-zinc-800 min-h-[200px] flex flex-col justify-between gap-6"
              >
                <CommentaryOverlay text={currentText} isStreaming={isStreaming} />
                <div className="flex items-center justify-between pt-4 border-t border-zinc-800">
                  <div className="flex items-center gap-2">
                    <div className="bg-red-600 text-white text-xs font-black px-2 py-0.5 rounded">
                      LIVE
                    </div>
                    <span className="text-zinc-600 text-xs font-mono">Sportscast</span>
                  </div>
                  <span className="text-zinc-700 text-xs font-mono">{displayTime ?? ""}</span>
                </div>
              </div>

              {error && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-red-400 text-sm bg-red-950/30 px-4 py-3 rounded-lg border border-red-900/40"
                >
                  {error}
                </motion.p>
              )}

              <div className="flex gap-3 items-center flex-wrap">
                {!isCapturing ? (
                  <Button
                    onClick={handleStart}
                    disabled={isStarting}
                    className="bg-red-600 hover:bg-red-500 text-white font-bold px-8 disabled:opacity-50"
                  >
                    {isStarting ? "Starting..." : "Go Live"}
                  </Button>
                ) : (
                  <Button
                    onClick={handleStop}
                    variant="outline"
                    className="border-red-800 text-red-400 hover:bg-red-950/30 hover:text-red-300"
                  >
                    End Broadcast
                  </Button>
                )}

                <button
                  onClick={() => setVoiceOn((v) => !v)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                    voiceOn
                      ? "border-zinc-600 text-white bg-zinc-800 hover:bg-zinc-700"
                      : "border-zinc-800 text-zinc-600 hover:text-zinc-400"
                  }`}
                >
                  <span>{voiceOn ? "🔊" : "🔇"}</span>
                  <span>Voice {voiceOn ? "On" : "Off"}</span>
                </button>

                <ShareButton
                  getFrame={getFrame}
                  commentary={currentText}
                  disabled={!currentText || !isCapturing}
                />
              </div>

              <PlayerNameInput value={playerName} onChange={handleNameChange} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}
