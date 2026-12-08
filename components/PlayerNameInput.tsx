"use client";

import { MAX_PLAYER_NAME_LENGTH, sanitizePlayerName } from "@/lib/player";

interface Props {
  value: string;
  onChange: (name: string) => void;
}

// Optional name the commentator calls the player by. Without one, the
// commentary says "the player".
export function PlayerNameInput({ value, onChange }: Props) {
  const unusable = value.trim() !== "" && sanitizePlayerName(value) === null;

  return (
    <div className="flex flex-col gap-1">
      <label className="flex items-center gap-3 text-sm text-zinc-400">
        <span>Your name</span>
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={MAX_PLAYER_NAME_LENGTH}
          placeholder="optional"
          autoComplete="given-name"
          className="w-48 bg-zinc-900 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
        />
      </label>
      {unusable && (
        <span className="text-xs text-zinc-500">
          Not used: letters, spaces, hyphens and apostrophes only.
        </span>
      )}
    </div>
  );
}
