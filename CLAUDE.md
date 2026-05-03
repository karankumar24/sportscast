# Sportscast — Project Context

## What This Is

**Sportscast** turns your screen into a live sports broadcast. You share your screen,
AI watches what you're doing, and every few seconds you hear broadcast-style commentary
treating your mundane work like a world championship. Writing an email becomes a
clutch 4th quarter drive. A bug hunt becomes a VAR review. Scrolling Reddit becomes
a multi-sport highlights reel.

The product lives at the intersection of:
- Screen capture (browser getDisplayMedia API)
- Vision AI (frame every 12s → AI reads screen → generates commentary)
- TTS voice (Web Speech API → speaks the commentary aloud)
- Viral share (one-click PNG download of broadcast card with commentary)

---

## The Viral Loop (what actually matters)

The product only works if this sequence feels immediate and magical:

1. Click **Go Live** → browser asks which screen/window/tab to share → user picks
2. Within **3-5 seconds**: first commentary appears as text AND speaks aloud
3. Commentary is **specifically about what's visible** — not generic "championship moment" filler
4. Commentary builds a **narrative arc** — remembers "third failed deploy," "dangerous hover over delete"
5. Click **Share Moment** → downloads an image that looks like a **real sports broadcast screenshot** (lower third, fake score, commentary, branding) — something you'd actually post on Twitter

If steps 2, 3, 4, or 5 fail the experience dies. The current API plumbing work was
necessary but not sufficient. The viral loop requires:
- Fast first frame (not 12s wait)
- Prompt that produces domain-specific jokes (not generic AI slop)
- Share artifact that looks broadcast-quality
- Voice that doesn't sound like an accessibility reader

---

## Current State (May 2026)

### What's built and working

- `app/page.tsx` — full orchestration: API key gate → broadcaster UI → interval loop
- `app/api/commentary/route.ts` — server-side proxy, provider chain with auto-fallback
- `app/api/config/route.ts` — checks if any server key is configured
- `hooks/useScreenCapture.ts` — getDisplayMedia + canvas frame extraction (fixed: uses onplaying)
- `hooks/useCommentary.ts` — fetch-based SSE streaming, monotonic request IDs
- `hooks/useVoice.ts` — Web Speech API TTS with Chrome GC fix + voice selection
- `lib/prompts.ts` — broadcast prompt (needs improvement)
- `lib/sse.ts` — SSE parsing (extracted, tested)
- `lib/frame.ts` — resize frame before sending
- `lib/commentary.ts` — history/message pure functions
- `components/CommentaryOverlay.tsx` — text streaming with Framer Motion
- `components/ShareButton.tsx` — html-to-image PNG download
- `components/ApiKeyInput.tsx` — localStorage key + server key detection
- Tests: 27/27 passing. TypeScript: clean. Build: clean.

### Provider chain (tried in order, fallback on 429)

```
TOGETHER_API_KEY  → meta-llama/Llama-3.2-11B-Vision-Instruct-Turbo  (~10 RPM free, $25 credit)
NVIDIA_API_KEY    → meta/llama-3.2-11b-vision-instruct               (40 RPM free forever)
GEMINI_API_KEY    → gemini-2.5-flash-lite                             (15 RPM / 1000 RPD free)
OPENROUTER_API_KEY → google/gemma-4-31b-it:free                      (200 RPD free)
```

**Key bug history**: `gemini-2.0-flash` was retired March 2026 — caused all 429s.
Now using `gemini-2.5-flash-lite`.

### What still needs work

1. **First frame fire** — currently waits full 12s interval before first commentary.
   Should fire within 3s of Go Live (after video is playing and first frame ready).

2. **broadcast prompt quality** — current prompt produces generic "championship moment" filler.
   Needs domain-specific joke examples: coding, spreadsheets, Reddit, email, terminal errors.
   Needs narrative arc: remember running storyline across commentary bursts.
   Needs banned phrases list: no "crowd goes silent," no "millions watching" unless earned.
   Needs two-voice structure: play-by-play specific action + color commentary punchline.

3. **Share artifact** — currently exports just the commentary card (dark card + text).
   Should export a broadcast-style image: the actual captured screen + broadcast lower third overlaid.
   Requires capturing the last frame + html-to-image of composite.

4. **Voice quality** — Web Speech TTS sounds like accessibility. For V2, add ElevenLabs or
   browser TTS at 1.4x speed with an American male voice.

5. **Multiple personalities** — One voice only now. Add a celebrity chef, BBC Cricket, Anime narrator.
   Each needs its own visual identity (colors, typography, sound on load).

---

## Tech Stack

```
Framework:      Next.js 16 (App Router)
Styling:        Tailwind CSS + shadcn/ui components
Animations:     Framer Motion
AI SDK:         OpenAI SDK (OpenAI-compatible wire format, works with any provider)
Screen capture: browser getDisplayMedia() + canvas frame extraction
TTS:            Web Speech API (browser built-in, free)
Share:          html-to-image
Tests:          Vitest
Deploy:         Vercel (free tier)
```

## File Structure

```
app/
  page.tsx                  — main app (state, intervals, voice trigger)
  api/
    commentary/route.ts     — AI proxy (provider chain, rate limit, MIME check)
    config/route.ts         — checks if server has any API key
hooks/
  useScreenCapture.ts       — getDisplayMedia + canvas frames
  useCommentary.ts          — fetch SSE streaming, abort, history
  useVoice.ts               — Web Speech TTS
lib/
  prompts.ts                — broadcast system prompt (NEEDS IMPROVEMENT)
  commentary.ts             — pure history functions (tested)
  sse.ts                    — SSE line parser (tested)
  frame.ts                  — resize JPEG before sending
components/
  CommentaryOverlay.tsx     — streams text with animation
  ShareButton.tsx           — html-to-image download
  ApiKeyInput.tsx           — key storage + server key detection
__tests__/
  commentary.test.ts        — 27 tests covering SSE parsing, history, validation
```

## Environment Variables (.env.local)

```bash
TOGETHER_API_KEY=         # FREE: api.together.ai, sign up, no card
NVIDIA_API_KEY=           # FREE: build.nvidia.com personal account (not org)
GEMINI_API_KEY=...        # FREE: aistudio.google.com
GEMINI_MODEL=gemini-2.5-flash-lite   # DO NOT change to 2.0-flash (retired)
OPENROUTER_API_KEY=...    # FREE: openrouter.ai/keys (200 RPD limit)
NEXT_PUBLIC_HAS_SERVER_KEY=true
```

---

## End Product Vision (what "done" looks like)

Open the app. It looks like a broadcast control room: dark background, broadcast red accents,
status light that goes live red. Click **Go Live**. Browser asks what to share. Pick
your screen/window/tab.

Within 3 seconds, commentary appears: **play-by-play text** streams in across the bottom
of the card, broadcast typography, red live indicator pulsing. A voice speaks it — fast,
authoritative, American sports accent — finishing the line before the next frame fires.

The commentary is **specific**: "AND THE PLAYER GOES FOR THE NESTED USEEFFECT HOOK — he tried
this pattern last Thursday and it cost him forty minutes. The linter is watching. The
TypeScript server goes quiet. The crowd senses danger."

Every 12 seconds, a new moment. The app builds a **running narrative** — it remembers
the failed deploy three minutes ago, the moment you hovered over delete, the suspicious
number of tabs open.

You hit a bug. You hear: "TIMEOUT ERROR. Back from commercial. This is not how the team
drew it up in practice. We are in foul trouble."

You click **Share Moment**. It downloads a 1920×1080 image: your actual screen in the
top two-thirds, broadcast-style lower third across the bottom with your commentary line,
fake scorebug in the corner showing "WORK 0 — FRIDAY 1", broadcast-style branding.
Something you'd actually post. Something that makes other people want to try it.

That is the product. Everything else is infrastructure.

---

## Codex Review Verdict (May 2026)

> Continue if next work attacks the viral loop.
> Kill if next step is more provider plumbing.

Top 3 next actions:
1. Fire first commentary within 3s of Go Live (not after 12s interval)
2. Rewrite broadcast prompt with domain-specific joke structure + narrative arc + banned phrases
3. Share artifact = captured screen + broadcast overlay (not just the text card)

Codex review done 2026-05-02. 27/27 tests passing. Architecture is solid.
The idea has a real viral hook — but the current build doesn't deliver the wow moment yet.
