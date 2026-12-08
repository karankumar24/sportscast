# Contributing

Thanks for looking. Sportscast sends what is on someone's screen to AI providers, so the bar for a change is that it doesn't send, store or show anything new without saying so.

## Setup

You need Node.js 20.9 or newer (CI uses Node 22).

```
npm ci
cp .env.example .env.local   # set at least one provider key, or paste an OpenRouter key in the app
npm run dev
```

`docs/DEVELOPMENT.md` lists the providers, their order and every variable.

## Checks

```
npm run typecheck
npm run lint
npm test
npm run build
```

The tests are pure unit tests (Vitest with jsdom). They don't call any provider and need no keys. CI runs the same four commands on every pull request.

## What fits

- Commentary that misses what is on screen, with the kind of screen and what it said.
- A provider that changed its model names or limits.
- Fixes to the trust boundary: anything that lets on-screen text act as instructions.

## What doesn't

- Sending frames, keys or commentary anywhere new, or adding analytics.
- Storing frames on the server.
- Real network or league branding in the UI, prompts or share image.

## Style

Match what is there. Comments say why, in a line or two. Decision logic goes in a pure function in `lib/` with a test. Keep user-facing text plain. Commit messages are short and imperative, one change per commit.

## Security

If you find a way to leak a key or make on-screen text act as instructions, please report it privately. [SECURITY.md](SECURITY.md) says how.
