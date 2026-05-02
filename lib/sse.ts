export type SseEvent =
  | { type: "text"; text: string }
  | { type: "error"; error: string }
  | { type: "done" };

/**
 * Parse SSE data lines from a set of double-newline-separated parts.
 * Stops at [DONE] and skips malformed lines silently.
 */
export function parseSseParts(parts: string[]): SseEvent[] {
  const events: SseEvent[] = [];

  for (const part of parts) {
    if (!part.startsWith("data: ")) continue;
    const raw = part.slice(6).trim();

    if (raw === "[DONE]") {
      events.push({ type: "done" });
      break;
    }

    try {
      const parsed = JSON.parse(raw) as { text?: string; error?: string };
      if (parsed.error) {
        events.push({ type: "error", error: parsed.error });
      } else if (parsed.text) {
        events.push({ type: "text", text: parsed.text });
      }
    } catch {
      // Malformed JSON line — skip
    }
  }

  return events;
}

/** Split a raw SSE buffer by double newlines, retaining the incomplete tail. */
export function splitBuffer(buffer: string): { parts: string[]; remainder: string } {
  const chunks = buffer.split("\n\n");
  const remainder = chunks.pop() ?? "";
  return { parts: chunks, remainder };
}
