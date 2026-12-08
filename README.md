<div align="center">

<img src="docs/banner.png" alt="Sportscast" width="720">

# Your screen, live on air.

**Sportscast turns whatever you're doing on screen into a live sports broadcast.**

<a href="https://github.com/karankumar24/sportscast/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/karankumar24/sportscast/ci.yml?branch=main&style=flat-square&label=ci" alt="ci"></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT license"></a>

</div>

---

Share your screen, and every few seconds you hear play-by-play on what you're doing. Writing an email becomes a fourth-quarter drive. A bug hunt becomes a video review.

## Run it

Needs Node 22. Copy `.env.example` to `.env.local` and set at least one provider key, such as `GROQ_API_KEY`. With none set, the app asks you to paste an OpenRouter key.

```bash
npm install
npm run dev
```

Provider order and every variable are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Your data and keys

- **Screen frames.** While you are live, the browser grabs a frame of the screen you shared (one right away, then every 12 seconds), shrinks it, and sends it with the last few commentary lines to this app's own server route, `/api/commentary`. That route forwards them to the AI providers you configured, trying them in order until one answers. Each provider handles the frame under its own terms.
- **A pasted OpenRouter key** is stored in this browser's `localStorage` and sent with every request to the app's server route, which forwards it to OpenRouter. "change key" removes it from the browser.
- **Your name**, if you enter one, is stored in this browser's `localStorage` and sent with each frame to the app's server route, which puts it in the prompt sent to the AI provider. Clear the field to stop sending it.
- **Server keys** in `.env.local` stay on the server and are never sent to the browser.
- **Voice.** Commentary is read aloud by your browser's speech synthesis. The app prefers Google and Microsoft voices when available, and some browsers generate those online, so the commentary text may go to Google or Microsoft.
- **Share Moment** builds the image in your browser from the last frame. It is downloaded or handed to your system's share sheet, never uploaded by the app.
- **Deploying with server keys.** `/api/commentary` is a public route, so anyone who finds your deployment can spend your provider quota. The built-in limit (20 requests a minute per IP, kept in memory on each server instance, keyed on `X-Forwarded-For`) is best effort, not protection. Add real rate limiting or auth in front of it.

## Contributing

Issues and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup and tests, and [SECURITY.md](SECURITY.md) says how to report a vulnerability.

## Status

Built in May 2026 as an experiment. Not actively maintained.

Not affiliated with any sports network or league.

---

MIT licensed. See [LICENSE](LICENSE).
