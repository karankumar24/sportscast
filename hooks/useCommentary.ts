"use client";

import { useState, useRef, useCallback } from "react";
import { resizeFrame } from "@/lib/frame";
import { parseSseParts, splitBuffer } from "@/lib/sse";

export function useCommentary(clientKey: string) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentText, setCurrentText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const textHistoryRef = useRef<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const isStreamingRef = useRef(false);
  // Fix #7: monotonic ID prevents old finally() from clobbering a new request's state
  const requestIdRef = useRef(0);

  const commentate = useCallback(
    async (frame: string) => {
      if (isStreamingRef.current) return;

      // Fix #6: create AbortController BEFORE any async work so reset() can abort
      // the resize phase too, not just the fetch
      const ac = new AbortController();
      abortRef.current = ac;
      const requestId = ++requestIdRef.current;

      isStreamingRef.current = true;
      setIsStreaming(true);
      setError(null);
      setCurrentText("");

      try {
        const resized = await resizeFrame(frame);

        // Fix #6: bail if reset() was called during resize
        if (ac.signal.aborted) return;

        const response = await fetch("/api/commentary", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            frame: resized,
            textHistory: textHistoryRef.current,
            clientApiKey: clientKey || undefined,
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
              // Phase 1.5 P1 #3: a mid-stream provider death must not leave
              // partial text on screen (the post-stream TTS effect would
              // speak a half-sentence). Clear before throwing.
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
        // Fix #7: only clear streaming state if we're still the current request
        if (requestIdRef.current === requestId) {
          isStreamingRef.current = false;
          setIsStreaming(false);
        }
      }
    },
    [clientKey]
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
