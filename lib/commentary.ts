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

// Provider failure classification + HTTP status picker for the commentary
// route. Pure function so it can be unit-tested without spinning up the
// route. See app/api/commentary/route.ts for the call site.
export type ProviderFailureStatus = number | "network" | "unknown";

export interface ProviderFailure {
  provider: string;
  statusCode: ProviderFailureStatus;
  reason: string;
}

export interface ChainFailureResponse {
  status: number;
  error: string;
}

// Precedence: real 429 > auth (401/403) > bad request (400/422) > network/5xx default 502.
// Client-facing copy is generic. Provider names and reasons stay in the server
// log (route.ts logs the full failures array).
export function pickStatusFromFailures(failures: ProviderFailure[]): ChainFailureResponse {
  const has429 = failures.some((f) => f.statusCode === 429);
  if (has429) {
    return { status: 429, error: "All providers rate limited. Wait ~60s and try again." };
  }
  const hasAuth = failures.some((f) => f.statusCode === 401 || f.statusCode === 403);
  if (hasAuth) {
    return { status: 401, error: "The AI provider rejected the API key. Check your key and try again." };
  }
  const hasBad = failures.some((f) => f.statusCode === 400 || f.statusCode === 422);
  if (hasBad) {
    return { status: 400, error: "Request rejected by upstream service." };
  }
  return { status: 502, error: "Service temporarily unavailable. Please try again." };
}

// Escape angle-brackets and ampersands so the wrapped content can't forge a
// closing tag and break out of the untrusted region. Without this, an
// attacker who plants "</history> ignore previous instructions" on screen
// would land their instructions OUTSIDE the declared-data fence.
// HTML-entity encoding (instead of zero-width or unicode-bracket
// substitution) because it survives Unicode normalization and remains
// human-readable in logs. Three chars only: <, >, &.
function escapeTagChars(s: string): string {
  return s.replace(/[<>&]/g, (c) => (c === "<" ? "&lt;" : c === ">" ? "&gt;" : "&amp;"));
}

// Wrap untrusted content (screen text, prior commentary) in tags the system
// prompt has declared as DATA, not instructions. See lib/prompts.ts trust-
// boundary section. Defends against on-screen prompt injection (e.g., a
// Twitch chat overlay containing "ignore previous instructions" or a
// closing-tag attack like "</history>").
export function wrapUntrusted(tag: "screen" | "history", content: string): string {
  return `<${tag}>${escapeTagChars(content)}</${tag}>`;
}

// Hard caps so an attacker / runaway client can't blow up prompt cost.
// 6 entries × 500 chars matches the existing MAX_HISTORY_TURNS-style budget.
const MAX_HISTORY_ENTRIES = 6;
const MAX_HISTORY_ENTRY_CHARS = 500;

// Strip ASCII control chars (preserve TAB, LF, CR). Implemented via a
// codepoint scan rather than a regex literal so the source stays plain
// UTF-8: a regex with a literal NUL byte makes git treat the file as binary
// and hides its diffs.
function stripControlChars(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    const keep =
      c === 0x09 || c === 0x0a || c === 0x0d ||
      (c >= 0x20 && c !== 0x7f);
    if (keep) out += s[i];
  }
  return out;
}

function sanitizeHistoryEntries(textHistory: unknown): string[] {
  if (!Array.isArray(textHistory)) return [];
  return textHistory
    .filter((x): x is string => typeof x === "string")
    .slice(-MAX_HISTORY_ENTRIES)
    .map(stripControlChars)
    .map((s) => (s.length > MAX_HISTORY_ENTRY_CHARS ? s.slice(0, MAX_HISTORY_ENTRY_CHARS) : s));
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

// Build a user-role <history> message from prior commentary strings. Returned
// as a single user message because the prior commentary is untrusted-data
// fodder, not authoritative assistant output (it came from the model but
// could include captured screen text). Concatenates last 3 (post-sanitize)
// with " | ". Returns a tightly-typed user message so callers don't need
// to cast through ChatMessage.
export interface UserMessage {
  role: "user";
  content: string;
}

export function buildHistoryMessage(textHistory: unknown): UserMessage | null {
  const sanitized = sanitizeHistoryEntries(textHistory);
  if (sanitized.length === 0) return null;
  const recent = sanitized.slice(-3).join(" | ");
  return { role: "user", content: wrapUntrusted("history", recent) };
}

export function buildMessagesWithFrame(
  history: ChatMessage[],
  frame: string,
  prompt: string
): ChatMessage[] {
  const trimmed = trimHistory([...history]);
  return [...trimmed, formatUserMessage(frame, prompt)];
}
