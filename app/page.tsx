"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ApiKeyInput } from "@/components/ApiKeyInput";
import { CommentaryOverlay } from "@/components/CommentaryOverlay";
import { ShareButton } from "@/components/ShareButton";
import { Button } from "@/components/ui/button";
import { useScreenCapture } from "@/hooks/useScreenCapture";
import { useCommentary } from "@/hooks/useCommentary";

const FRAME_INTERVAL_MS = 5000;

export default function Home() {
  const [apiKey, setApiKey] = useState<string>("");
  const [hasKey, setHasKey] = useState(false);

  const {
    isCapturing,
    error: captureError,
    startCapture,
    stopCapture,
    getFrame,
  } = useScreenCapture();

  const {
    commentate,
    currentText,
    isStreaming,
    error: commentaryError,
    reset,
  } = useCommentary(apiKey);

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Load saved key on mount
  useEffect(() => {
    const saved = localStorage.getItem("sportscast_api_key");
    if (saved) {
      setApiKey(saved);
      setHasKey(true);
    }
  }, []);

  const handleKeySet = useCallback((key: string) => {
    setApiKey(key);
    setHasKey(true);
  }, []);

  const handleChangeKey = useCallback(() => {
    stopCapture();
    reset();
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    localStorage.removeItem("sportscast_api_key");
    setApiKey("");
    setHasKey(false);
  }, [stopCapture, reset]);

  const handleStart = useCallback(async () => {
    const ok = await startCapture();
    if (!ok) return;
    intervalRef.current = setInterval(() => {
      const frame = getFrame();
      if (frame) commentate(frame);
    }, FRAME_INTERVAL_MS);
  }, [startCapture, getFrame, commentate]);

  const handleStop = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = null;
    stopCapture();
    reset();
  }, [stopCapture, reset]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const error = captureError ?? commentaryError;

  return (
    <main className="min-h-screen bg-zinc-950 text-white flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-8 py-5 border-b border-zinc-900">
        <div className="flex items-center gap-3">
          <div className="w-2 h-2 rounded-full bg-red-600" />
          <span className="font-black text-xl tracking-widest uppercase">
            Sportscast
          </span>
        </div>
        {hasKey && (
          <button
            onClick={handleChangeKey}
            className="text-xs text-zinc-600 hover:text-zinc-400 transition-colors"
          >
            change key
          </button>
        )}
      </header>

      {/* Main */}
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
              {/* Live indicator */}
              <div className="flex items-center gap-2">
                <div
                  className={`w-2 h-2 rounded-full transition-colors ${
                    isCapturing ? "bg-red-500 animate-pulse" : "bg-zinc-700"
                  }`}
                />
                <span className="text-xs font-mono uppercase tracking-widest text-zinc-500">
                  {isCapturing ? "Live" : "Off Air"}
                </span>
                {isStreaming && (
                  <span className="ml-2 text-xs font-mono text-red-400 animate-pulse">
                    Commentating...
                  </span>
                )}
              </div>

              {/* Commentary card — share target */}
              <div
                id="share-card"
                className="bg-zinc-900 rounded-xl p-8 border border-zinc-800 min-h-[200px] flex flex-col justify-between gap-6"
              >
                <CommentaryOverlay
                  text={currentText}
                  isStreaming={isStreaming}
                />
                <div className="flex items-center justify-between pt-4 border-t border-zinc-800">
                  <div className="flex items-center gap-2">
                    <div className="bg-red-600 text-white text-xs font-black px-2 py-0.5 rounded">
                      LIVE
                    </div>
                    <span className="text-zinc-600 text-xs font-mono">
                      sportscast.app
                    </span>
                  </div>
                  <span className="text-zinc-700 text-xs font-mono">
                    {new Date().toLocaleTimeString([], {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
              </div>

              {/* Error */}
              {error && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="text-red-400 text-sm bg-red-950/30 px-4 py-3 rounded-lg border border-red-900/40"
                >
                  {error}
                </motion.p>
              )}

              {/* Controls */}
              <div className="flex gap-3">
                {!isCapturing ? (
                  <Button
                    onClick={handleStart}
                    className="bg-red-600 hover:bg-red-500 text-white font-bold px-8"
                  >
                    Go Live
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
                <ShareButton
                  targetId="share-card"
                  disabled={!currentText}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </main>
  );
}
