import { describe, it, expect } from "vitest";
import {
  trimHistory,
  buildMessagesWithFrame,
  formatUserMessage,
  MAX_HISTORY_TURNS,
} from "@/lib/commentary";
import type { ChatMessage } from "@/lib/commentary";

const FAKE_FRAME = "data:image/jpeg;base64,/9j/fakebase64data==";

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
    expect(trimmed).toHaveLength(8); // 4 turns = 8 messages
    expect(trimmed[0].content).toBe("msg12"); // last 8 of 20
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
    const content = msg.content as Array<{ type: string; image_url?: { url: string }; text?: string }>;
    const imageBlock = content.find((c) => c.type === "image_url");
    expect(imageBlock).toBeDefined();
    expect(imageBlock!.image_url!.url).toBe(FAKE_FRAME);
  });

  it("includes text content block with the prompt", () => {
    const msg = formatUserMessage(FAKE_FRAME, "Describe it");
    const content = msg.content as Array<{ type: string; text?: string }>;
    const textBlock = content.find((c) => c.type === "text");
    expect(textBlock?.text).toBe("Describe it");
  });
});

describe("buildMessagesWithFrame", () => {
  it("appends a new user message to existing history", () => {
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
    expect(result[0].role).toBe("user");
  });

  it("does not mutate the original history array", () => {
    const history: ChatMessage[] = [
      { role: "user", content: "msg" },
    ];
    const original = [...history];
    buildMessagesWithFrame(history, FAKE_FRAME, "prompt");
    expect(history).toEqual(original);
  });

  it("trims history before appending so total stays bounded", () => {
    // history already at 2*MAX turns, adding one more should still trim
    const history: ChatMessage[] = Array.from(
      { length: MAX_HISTORY_TURNS * 2 },
      (_, i) => ({
        role: i % 2 === 0 ? "user" : ("assistant" as const),
        content: `msg${i}`,
      })
    );
    const result = buildMessagesWithFrame(history, FAKE_FRAME, "new");
    // trimmed to MAX_HISTORY_TURNS*2, then +1 new = MAX_HISTORY_TURNS*2 + 1
    expect(result.length).toBeLessThanOrEqual(MAX_HISTORY_TURNS * 2 + 1);
  });
});
