// The player's display name, set in the browser and read into the commentary
// prompt. Shared by the client (to hint and to skip sending an unusable name)
// and the server (which never trusts the client's check).

export const PLAYER_NAME_STORAGE_KEY = "sportscast_player_name";
export const MAX_PLAYER_NAME_LENGTH = 32;

// Starts with a letter; then letters, combining marks, spaces, hyphens and
// straight or curly apostrophes. Keeps the name from carrying markup,
// newlines or prompt structure into the system prompt.
const PLAYER_NAME_PATTERN = /^\p{L}[\p{L}\p{M} '’-]*$/u;

/** Returns the trimmed name, or null when it is missing, too long or has other characters. */
export function sanitizePlayerName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw.trim();
  if (name.length === 0 || name.length > MAX_PLAYER_NAME_LENGTH) return null;
  return PLAYER_NAME_PATTERN.test(name) ? name : null;
}
