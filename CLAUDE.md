# Sportscast

Next.js app that watches a shared screen and speaks sports-broadcast play-by-play about it. Read `AGENTS.md` first: this Next.js version differs from older ones.

## How it works

- `app/page.tsx` runs the loop: API key gate, Go Live, first frame as soon as one decodes, then one frame every 12 s.
- `hooks/useScreenCapture.ts` captures frames with `getDisplayMedia`; `lib/frame.ts` resizes them before upload.
- `hooks/useCommentary.ts` posts a frame plus recent commentary to `/api/commentary` and reads the SSE stream (`lib/sse.ts`).
- `app/api/commentary/route.ts` validates the frame, rate limits per IP, and tries providers in order, moving to the next on any error.
- `lib/prompts.ts` builds the system prompt with `buildBroadcastSystemPrompt(name)` and holds `BROADCAST_USER_PROMPT`. `lib/player.ts` validates the optional player name (`sanitizePlayerName`); without a valid name the commentary says "the player".
- `lib/commentary.ts` holds the pure helpers: history sanitizing, the `<history>` trust-boundary wrapper, and the provider-failure to HTTP status mapping.
- `hooks/useVoice.ts` speaks with the Web Speech API. `components/ShareButton.tsx` draws the share image on a canvas in the browser.

## Provider chain

Tried in this order, each only when its key is set: Together (`TOGETHER_API_KEY`), NVIDIA NIM (`NVIDIA_API_KEY`), Gemini (`GEMINI_API_KEY`), Groq (`GROQ_API_KEY`), OpenRouter (`OPENROUTER_API_KEY`), then an OpenRouter key the user pasted in the browser. `app/api/config/route.ts` must list the same server keys. Models and overrides are in `docs/DEVELOPMENT.md`.

## Rules

- Prior model output and anything read off the screen is untrusted. Pass it as a tagged user-role message via `buildHistoryMessage`, never in the system prompt.
- Provider names and upstream error text go to the server log only. Clients get the generic messages from `pickStatusFromFailures` or the route.
- No real network or league branding in the UI, prompts or share image.
- Decision logic goes in a pure function in `lib/` with a test in `__tests__/`.

## Commands

```bash
npm run dev
npm run typecheck
npm run lint
npm test          # vitest, no keys needed
npm run build
```
