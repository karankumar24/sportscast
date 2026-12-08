"use client";

import { useState, useRef, useCallback } from "react";
import { resizeFrame } from "@/lib/frame";
import { parseSseParts, splitBuffer } from "@/lib/sse";
import { sanitizePlayerName } from "@/lib/player";

export function useCommentary(clientKey: string, playerName: string) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentText, setCurrentText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const textHistoryRef = useRef<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const isStreamingRef = useRef(false);
  // Monotonic request ID, so an old request's finally() can't clobber a newer one's state.
  const requestIdRef = useRef(0);

  const commentate = useCallback(
    async (frame: string) => {
      if (isStreamingRef.current) return;

      // Create the AbortController before any async work so reset() can abort
      // the resize phase too, not just the fetch.
      const ac = new AbortController();
      abortRef.current = ac;
      const requestId = ++requestIdRef.current;

      isStreamingRef.current = true;
      setIsStreaming(true);
      setError(null);
      setCurrentText("");

      try {
        const resized = await resizeFrame(frame);

        // Bail if reset() was called during the resize.
        if (ac.signal.aborted) return;

        const response = await fetch("/api/commentary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            frame: resized,
            textHistory: textHistoryRef.current,
            clientApiKey: clientKey || undefined,
            playerName: sanitizePlayerName(playerName) ?? undefined,
          }),
          signal: ac.signal,
        });

        if (!response.ok) {
          const body = await response.json().catch(() => ({}));
          const msg = (body as { error?: string }).error ?? `API error ${response.status}`;
          if (response.status === 429) {
            console.warn("[commentary] rate limited, skipping turn");
            return;
          }
          throw new Error(msg);
        }

        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let fullText = "";
        let buffer = "";
        let isDone = false;

        while (!isDone) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const { parts, remainder } = splitBuffer(buffer);
          buffer = remainder;

          for (const event of parseSseParts(parts)) {
            if (event.type === "done") { isDone = true; break; }
            if (event.type === "error") {
              // A provider failing mid-stream must not leave partial text on
              // screen, or the post-stream voice effect would speak a
              // half-sentence. Clear before throwing.
              setCurrentText("");
              fullText = ""; // also drop from history-append candidate below
              throw new Error(event.error);
            }
            if (event.type === "text") {
              if (!fullText) {
                // First token — closes the timer started in handleStart.
                console.timeEnd("[sportscast] first-commentary-text");
              }
              fullText += event.text;
              setCurrentText(fullText);
            }
          }
        }

        if (fullText) {
          // Only append clean (non-errored) commentary. Erroring throws
          // upward and skips this branch entirely.
          textHistoryRef.current = [...textHistoryRef.current, fullText].slice(-6);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError((err as Error).message ?? "Commentary failed");
        }
      } finally {
        // Only clear streaming state if this is still the current request.
        if (requestIdRef.current === requestId) {
          isStreamingRef.current = false;
          setIsStreaming(false);
        }
      }
    },
    [clientKey, playerName]
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    textHistoryRef.current = [];
    isStreamingRef.current = false;
    setCurrentText("");
    setError(null);
    setIsStreaming(false);
  }, []);

  return { commentate, currentText, isStreaming, error, reset };
}
