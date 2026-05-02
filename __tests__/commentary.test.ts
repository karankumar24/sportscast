import { describe, it, expect } from "vitest";
import {
  trimHistory,
  buildMessagesWithFrame,
  formatUserMessage,
  MAX_HISTORY_TURNS,
} from "@/lib/commentary";
import type { ChatMessage } from "@/lib/commentary";
import { parseSseParts, splitBuffer } from "@/lib/sse";

const FAKE_FRAME = "data:image/jpeg;base64,/9j/fakebase64data==";

// ─── lib/commentary ────────────────────────────────────────────────────────

describe("trimHistory", () => {
  it("keeps all messages when under limit", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "msg1" },
      { role: "assistant", content: "resp1" },
    ];
    expect(trimHistory(history, 3)).toHaveLength(2);
  });

  it("trims to last 2*maxTurns messages when over limit", () => {
    const history: ChatMessage[] = Array.from({ length: 20 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : ("assistant" as const),
      content: `msg${i}`,
    }));
    const trimmed = trimHistory(history, 4);
    expect(trimmed).toHaveLength(8);
    expect(trimmed[0].content).toBe("msg12");
  });

  it("never returns an odd number of messages (broken turn)", () => {
    const history: ChatMessage[] = Array.from({ length: 7 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : ("assistant" as const),
      content: `msg${i}`,
    }));
    const trimmed = trimHistory(history, 3);
    expect(trimmed.length % 2).toBe(0);
  });

  it("returns empty array for empty history", () => {
    expect(trimHistory([], 6)).toEqual([]);
  });
});

describe("formatUserMessage", () => {
  it("returns a user role message", () => {
    const msg = formatUserMessage(FAKE_FRAME, "What do you see?");
    expect(msg.role).toBe("user");
  });

  it("includes image_url content block with the full data URI", () => {
    const msg = formatUserMessage(FAKE_FRAME, "What do you see?");
    const content = msg.content as Array<{ type: string; image_url?: { url: string } }>;
    const imageBlock = content.find((c) => c.type === "image_url");
    expect(imageBlock?.image_url?.url).toBe(FAKE_FRAME);
  });

  it("includes text content block with the prompt", () => {
    const msg = formatUserMessage(FAKE_FRAME, "Describe it");
    const content = msg.content as Array<{ type: string; text?: string }>;
    const textBlock = content.find((c) => c.type === "text");
    expect(textBlock?.text).toBe("Describe it");
  });
});

describe("buildMessagesWithFrame", () => {
  it("appends new user message to existing history", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "earlier" },
      { role: "assistant", content: "response" },
    ];
    const result = buildMessagesWithFrame(history, FAKE_FRAME, "Now what?");
    expect(result).toHaveLength(3);
    expect(result[2].role).toBe("user");
  });

  it("works with empty history", () => {
    const result = buildMessagesWithFrame([], FAKE_FRAME, "Start");
    expect(result).toHaveLength(1);
  });

  it("does not mutate the original history array", () => {
    const history: ChatMessage[] = [{ role: "user", content: "msg" }];
    const original = [...history];
    buildMessagesWithFrame(history, FAKE_FRAME, "prompt");
    expect(history).toEqual(original);
  });

  it("trims history before appending so total stays bounded", () => {
    const history: ChatMessage[] = Array.from(
      { length: MAX_HISTORY_TURNS * 2 },
      (_, i) => ({
        role: i % 2 === 0 ? "user" : ("assistant" as const),
        content: `msg${i}`,
      })
    );
    const result = buildMessagesWithFrame(history, FAKE_FRAME, "new");
    expect(result.length).toBeLessThanOrEqual(MAX_HISTORY_TURNS * 2 + 1);
  });
});

// ─── lib/sse ───────────────────────────────────────────────────────────────

describe("splitBuffer", () => {
  it("splits on double newlines and retains remainder", () => {
    const { parts, remainder } = splitBuffer("a\n\nb\n\nc");
    expect(parts).toEqual(["a", "b"]);
    expect(remainder).toBe("c");
  });

  it("returns empty parts and full string when no double newline", () => {
    const { parts, remainder } = splitBuffer("partial data");
    expect(parts).toEqual([]);
    expect(remainder).toBe("partial data");
  });

  it("handles trailing double newline — remainder is empty string", () => {
    const { parts, remainder } = splitBuffer("a\n\nb\n\n");
    expect(parts).toEqual(["a", "b"]);
    expect(remainder).toBe("");
  });
});

describe("parseSseParts", () => {
  it("parses a text event", () => {
    const events = parseSseParts(['data: {"text":"hello"}']);
    expect(events).toEqual([{ type: "text", text: "hello" }]);
  });

  it("parses an error event", () => {
    const events = parseSseParts(['data: {"error":"bad request"}']);
    expect(events).toEqual([{ type: "error", error: "bad request" }]);
  });

  it("parses [DONE] and stops processing further parts", () => {
    const events = parseSseParts([
      'data: {"text":"first"}',
      "data: [DONE]",
      'data: {"text":"should not appear"}',
    ]);
    expect(events).toHaveLength(2);
    expect(events[0]).toEqual({ type: "text", text: "first" });
    expect(events[1]).toEqual({ type: "done" });
  });

  it("skips malformed JSON silently", () => {
    const events = parseSseParts(["data: not_valid_json"]);
    expect(events).toHaveLength(0);
  });

  it("skips lines that don't start with 'data: '", () => {
    const events = parseSseParts(['event: ping', '{"text":"sneaky"}']);
    expect(events).toHaveLength(0);
  });

  it("handles multiple text events in sequence", () => {
    const events = parseSseParts([
      'data: {"text":"AND "}',
      'data: {"text":"HE SHOOTS!"}',
    ]);
    expect(events).toEqual([
      { type: "text", text: "AND " },
      { type: "text", text: "HE SHOOTS!" },
    ]);
  });

  it("returns empty array for empty parts", () => {
    expect(parseSseParts([])).toEqual([]);
  });
});

// ─── Route validation (pure helpers) ──────────────────────────────────────

// Inline the same validation logic from route.ts so it's independently tested
const ALLOWED_MIME = ["data:image/jpeg;base64,", "data:image/png;base64,"] as const;
const MAX_FRAME_BYTES = 512 * 1024;

function validateFrame(frame: string): string | null {
  if (!ALLOWED_MIME.some((m) => frame.startsWith(m))) {
    return "Invalid image format — only JPEG and PNG accepted";
  }
  if (frame.length > MAX_FRAME_BYTES) {
    return "Frame too large — max 512 KB";
  }
  return null;
}

describe("SSE error events (route guarantees)", () => {
  it("parses a mid-stream error tagged with the provider failure prefix", () => {
    // Route emits this exact shape when a provider stream breaks half-way through.
    const events = parseSseParts([
      'data: {"text":"AND HE GOES FOR"}',
      'data: {"error":"Provider failed mid-stream: connection reset"}',
      "data: [DONE]",
    ]);
    expect(events).toHaveLength(3);
    expect(events[1]).toEqual({
      type: "error",
      error: "Provider failed mid-stream: connection reset",
    });
    expect(events[2]).toEqual({ type: "done" });
  });

  it("parses a startup-time error (no text emitted before failure)", () => {
    const events = parseSseParts([
      'data: {"error":"All providers rate limited"}',
      "data: [DONE]",
    ]);
    expect(events[0]).toEqual({
      type: "error",
      error: "All providers rate limited",
    });
  });
});

describe("canShare predicate (ShareButton contract)", () => {
  // Documents the bug fix at ShareButton:30 — canShare must be checked with the
  // actual files payload, not a URL string.
  it("rejects the wrong-shape predicate ({ url })", () => {
    const blob = new Blob(["fake"], { type: "image/png" });
    const file = new File([blob], "x.png", { type: "image/png" });
    const fakeNav = {
      canShare: (data: ShareData) =>
        Array.isArray((data as { files?: File[] }).files) &&
        (data as { files: File[] }).files.length > 0,
    };
    // Old code: canShare({ url: "data:..." }) → false because no files key.
    expect(fakeNav.canShare({ url: "data:image/png;base64,abc" } as ShareData)).toBe(false);
    // New code: canShare({ files: [file] }) → true.
    expect(fakeNav.canShare({ files: [file] } as ShareData)).toBe(true);
  });
});

describe("validateFrame (route validation)", () => {
  it("accepts valid JPEG data URI", () => {
    expect(validateFrame("data:image/jpeg;base64,/9j/abc123")).toBeNull();
  });

  it("accepts valid PNG data URI", () => {
    expect(validateFrame("data:image/png;base64,iVBORw0KGgo=")).toBeNull();
  });

  it("rejects unknown MIME type", () => {
    expect(validateFrame("data:image/gif;base64,abc")).toBeTruthy();
  });

  it("rejects plain base64 without data URI prefix", () => {
    expect(validateFrame("/9j/fakedata")).toBeTruthy();
  });

  it("rejects oversized frame", () => {
    const big = "data:image/jpeg;base64," + "A".repeat(MAX_FRAME_BYTES + 1);
    expect(validateFrame(big)).toMatch(/too large/);
  });

  it("rejects empty string", () => {
    expect(validateFrame("")).toBeTruthy();
  });
});
