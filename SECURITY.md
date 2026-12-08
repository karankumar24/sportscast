# Security

## What Sportscast sends and stores

- **Screen frames.** While you are live, the browser sends a resized frame of the screen you shared, plus the last few commentary lines, to the app's own `/api/commentary` route. The route forwards them to the configured AI providers (Together, NVIDIA, Gemini, Groq, OpenRouter), trying them in order.
- **A pasted OpenRouter key** is kept in the browser's `localStorage` under `sportscast_api_key` and sent with each request to `/api/commentary`, which uses it to call OpenRouter. The app does not store it on the server.
- **Your name**, if you enter one, is kept in `localStorage` under `sportscast_player_name` and sent with each frame. The server accepts up to 32 letters, spaces, hyphens and apostrophes, ignores anything else, and puts the name in the system prompt sent to the provider.
- **Server keys** set in the environment stay on the server. The browser only learns whether one is set.
- **Errors.** Provider names and upstream error messages are written to the server log. The browser gets a generic message.

## Limits

- On-screen text reaches the model. Prior commentary is wrapped in tags the system prompt declares as untrusted data, and the frame itself is an image, but a model can still be steered by what it sees. Treat the commentary as untrusted output.
- `/api/commentary` has no authentication. Its rate limit (20 requests a minute per IP, in memory, per server instance, keyed on `X-Forwarded-For`) is best effort. If you deploy with server keys, put real rate limiting or auth in front of it, or anyone can spend your provider quota.

## Reporting a vulnerability

If you find a way to make Sportscast leak a key, send screen content somewhere other than the configured providers, or run as instructions what it should treat as data, report it privately: open this repository's **Security** tab and choose **Report a vulnerability**. Please don't put details in a public issue.

This is a single-maintainer project with no bug bounty. You'll get an honest answer about whether and when it will be fixed.
