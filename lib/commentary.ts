export const MAX_HISTORY_TURNS = 6;

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content:
    | string
    | Array<
        | { type: "text"; text: string }
        | { type: "image_url"; image_url: { url: string } }
      >;
}

export function trimHistory(
  history: ChatMessage[],
  maxTurns: number = MAX_HISTORY_TURNS
): ChatMessage[] {
  const max = maxTurns * 2;
  if (history.length <= max) return history;
  // Always keep an even number to avoid broken turns
  const trimmed = history.slice(history.length - max);
  return trimmed.length % 2 === 0 ? trimmed : trimmed.slice(1);
}

export function formatUserMessage(
  frame: string,
  prompt: string
): ChatMessage {
  return {
    role: "user",
    content: [
      { type: "image_url", image_url: { url: frame } },
      { type: "text", text: prompt },
    ],
  };
}

export function buildMessagesWithFrame(
  history: ChatMessage[],
  frame: string,
  prompt: string
): ChatMessage[] {
  const trimmed = trimHistory([...history]);
  return [...trimmed, formatUserMessage(frame, prompt)];
}
