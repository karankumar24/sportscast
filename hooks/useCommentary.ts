"use client";

import { useState, useRef, useCallback } from "react";
import { createClient, resizeFrame } from "@/lib/openrouter";
import {
  buildMessagesWithFrame,
  trimHistory,
  type ChatMessage,
} from "@/lib/commentary";
import { BROADCAST_SYSTEM_PROMPT, BROADCAST_USER_PROMPT } from "@/lib/prompts";

export function useCommentary(apiKey: string) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [currentText, setCurrentText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const historyRef = useRef<ChatMessage[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  // Ref-based guard prevents stale closure issues with setInterval
  const isStreamingRef = useRef(false);

  const commentate = useCallback(
    async (frame: string) => {
      if (!apiKey || isStreamingRef.current) return;

      isStreamingRef.current = true;
      setIsStreaming(true);
      setError(null);
      setCurrentText("");

      try {
        const resized = await resizeFrame(frame);
        const messages = buildMessagesWithFrame(
          historyRef.current,
          resized,
          BROADCAST_USER_PROMPT
        );

        const client = createClient(apiKey);
        abortRef.current = new AbortController();

        const stream = await client.chat.completions.create(
          {
            model: "google/gemini-2.0-flash-exp:free",
            messages: [
              { role: "system", content: BROADCAST_SYSTEM_PROMPT },
              ...messages,
            ] as Parameters<typeof client.chat.completions.create>[0]["messages"],
            max_tokens: 150,
            stream: true,
          },
          { signal: abortRef.current.signal }
        );

        let fullText = "";
        for await (const chunk of stream) {
          const delta = chunk.choices[0]?.delta?.content ?? "";
          fullText += delta;
          setCurrentText(fullText);
        }

        // Append completed turn to history
        const userMsg = messages[messages.length - 1];
        historyRef.current = trimHistory([
          ...historyRef.current,
          userMsg,
          { role: "assistant", content: fullText },
        ]);
      } catch (err) {
        if ((err as Error).name !== "AbortError") {
          setError((err as Error).message ?? "Commentary failed");
        }
      } finally {
        isStreamingRef.current = false;
        setIsStreaming(false);
      }
    },
    [apiKey] // no isStreaming dep — guarded by ref
  );

  const reset = useCallback(() => {
    abortRef.current?.abort();
    historyRef.current = [];
    isStreamingRef.current = false;
    setCurrentText("");
    setError(null);
    setIsStreaming(false);
  }, []);

  return { commentate, currentText, isStreaming, error, reset };
}
