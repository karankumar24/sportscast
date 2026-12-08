<div align="center">

<img src="docs/banner.png" alt="Sportscast" width="720">

# Your screen, live on air.

**Sportscast turns whatever you're doing on screen into a live sports broadcast.**

</div>

---

Share your screen, and every few seconds you hear play-by-play on what you're doing. Writing an email becomes a fourth-quarter drive. A bug hunt becomes a video review.

## Run it

Copy `.env.example` to `.env.local` and set at least one provider key (`TOGETHER_API_KEY`, `NVIDIA_API_KEY`, `GEMINI_API_KEY`, `GROQ_API_KEY` or `OPENROUTER_API_KEY`). The server tries them in that order and falls back to the next when one is rate limited. All five are optional individually; if none is set, the app asks you to paste an OpenRouter key instead.

```bash
npm install
npm run dev
```

---

Private project. All rights reserved.
