# Developing Sportscast

## Provider keys

Copy `.env.example` to `.env.local`. Set at least one provider key. The server tries the providers in the order below and moves to the next one when one fails (rate limit, auth error, outage). All five are optional individually; if none is set, the app asks you to paste an OpenRouter key instead.

| Order | Variable | Provider | Model override (optional) |
|---|---|---|---|
| 1 | `TOGETHER_API_KEY` | Together AI (Llama 3.2 11B Vision) | none |
| 2 | `NVIDIA_API_KEY` | NVIDIA NIM (Llama 3.2 11B Vision) | none |
| 3 | `GEMINI_API_KEY` | Google Gemini | `GEMINI_MODEL`, default `gemini-2.5-flash-lite` |
| 4 | `GROQ_API_KEY` | Groq (Llama 4 Scout) | `GROQ_MODEL`, default `meta-llama/llama-4-scout-17b-16e-instruct` |
| 5 | `OPENROUTER_API_KEY` | OpenRouter (Gemma) | `OPENROUTER_MODEL`, default `google/gemma-4-31b-it:free` |

Set `NEXT_PUBLIC_HAS_SERVER_KEY=true` when a server key is set, so the UI skips the key prompt (optional).

Set `APP_URL` to your deployment's public URL to send it to OpenRouter as `HTTP-Referer` (optional; the header is left out when unset).

## Commands

```bash
npm install
npm run dev     # development server
npm run typecheck
npm run lint
npm test        # vitest
npm run build
```

`CLAUDE.md` has a short map of the code for coding agents and contributors.
