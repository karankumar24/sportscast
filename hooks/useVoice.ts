"use client";

import { useCallback, useEffect, useRef } from "react";

// Takes cached voices instead of calling getVoices() inline (race-safe)
function getBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const preferred = [
    "Google US English",
    "Google UK English Male",
    "Microsoft Guy Online (Natural) - English (United States)",
    "Alex",   // macOS
    "Daniel", // macOS UK
  ];
  for (const name of preferred) {
    const v = voices.find((v) => v.name === name);
    if (v) return v;
  }
  return voices.find((v) => v.lang.startsWith("en")) ?? voices[0] ?? null;
}

export function useVoice() {
  const enabledRef = useRef(true);
  // Voices load asynchronously in most browsers; keep them in a ref updated on voiceschanged.
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  // Hold the current utterance so Chrome doesn't garbage-collect it mid-speech.
  const uttRef = useRef<SpeechSynthesisUtterance | null>(null);

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;

    const load = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };

    load(); // Populates immediately in Firefox; empty in Chrome until voiceschanged
    window.speechSynthesis.addEventListener("voiceschanged", load);
    return () => {
      window.speechSynthesis.removeEventListener("voiceschanged", load);
    };
  }, []);

  const speak = useCallback((text: string) => {
    if (!enabledRef.current || !("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();
    uttRef.current = null;

    const utt = new SpeechSynthesisUtterance(text);
    utt.rate = 1.25;
    utt.pitch = 1.05;
    utt.volume = 1.0;

    const voice = getBestVoice(voicesRef.current);
    if (voice) utt.voice = voice;

    // Clear ref when utterance finishes so it can be GC'd
    utt.onend = () => { uttRef.current = null; };
    utt.onerror = () => { uttRef.current = null; };

    uttRef.current = utt; // Must be set BEFORE speak() or Chrome may drop it

    const speakAt = performance.now();
    utt.onstart = () => {
      console.log(
        `[sportscast] tts-startup: ${Math.round(performance.now() - speakAt)}ms`
      );
    };

    window.speechSynthesis.speak(utt);
  }, []);

  const stop = useCallback(() => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      uttRef.current = null;
    }
  }, []);

  const setEnabled = useCallback((on: boolean) => {
    enabledRef.current = on;
    if (!on) stop();
  }, [stop]);

  return { speak, stop, setEnabled, enabledRef };
}
