"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

interface Props {
  onSave: (key: string) => void;
}

export function ApiKeyInput({ onSave }: Props) {
  const [value, setValue] = useState("");
  const [visible, setVisible] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;
    localStorage.setItem("sportscast_api_key", trimmed);
    onSave(trimmed);
  }

  return (
    <div className="flex flex-col gap-4 w-full max-w-md">
      <div className="text-sm text-zinc-400 leading-relaxed">
        Sportscast uses{" "}
        <a
          href="https://openrouter.ai/keys"
          target="_blank"
          rel="noopener noreferrer"
          className="text-white underline underline-offset-2"
        >
          OpenRouter
        </a>{" "}
        to run Gemini Flash —{" "}
        <span className="text-green-400 font-medium">free tier, no card required.</span>
      </div>

      <form onSubmit={handleSubmit} className="flex gap-2">
        <div className="relative flex-1">
          <input
            type={visible ? "text" : "password"}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="sk-or-v1-..."
            className="w-full bg-zinc-900 border border-zinc-700 rounded-lg px-4 py-2.5 text-sm text-white placeholder:text-zinc-600 focus:outline-none focus:border-zinc-500"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 text-xs"
          >
            {visible ? "hide" : "show"}
          </button>
        </div>
        <Button
          type="submit"
          disabled={!value.trim()}
          className="bg-white text-black hover:bg-zinc-200 px-5"
        >
          Start
        </Button>
      </form>
    </div>
  );
}
