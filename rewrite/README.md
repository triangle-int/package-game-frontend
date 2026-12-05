# Package rewrite — Phase 1 PWA spike

Throwaway spike for the [rewrite plan](https://claude.ai/artifact/MdJQ7ayxWadjjg9BFhsUN1). It proves the four things the plan's Phase 1 gate needs on real phones:

1. **Map**: MapLibre GL JS with a free OpenFreeMap vector style, H3 cells (resolution 9) drawn around you.
2. **GPS**: live position from the browser's geolocation.
3. **Sign-in**: Better Auth with email one-time codes; Sign in with Apple is wired and turns on when its env vars are set.
4. **Web push**: VAPID web push from the Bun server; "Send a test truck" pushes 10 s later, like a truck arrival.

![Spike in a phone-sized browser](docs/spike-signed-in.png)

## Layout

```
rewrite/apps/server   Bun.serve: Better Auth, push API, serves the built PWA
rewrite/apps/web      SvelteKit 3 (Svelte 5) SPA + service worker + web manifest
```

Spike shortcuts, replaced in Phase 2: a `setTimeout` for the test push instead of the job queue, codes printed to the server log unless Resend is configured.

## Run it locally

Needs [Bun](https://bun.sh) 1.4+ and a Postgres database (local, or a Supabase session-pooler URL) in `DATABASE_URL`. Migrations run on start.

```bash
cd rewrite/apps/web && bun install && bun run build
cd ../server && bun install
cp .env.example .env
bun run vapid >> .env          # appends VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY
# set BETTER_AUTH_SECRET in .env (openssl rand -base64 32)
bun run start                  # http://localhost:3000
```

For UI work, run `bun run dev` in `apps/web` too (Vite on :5173 proxies `/api` to :3000).

## Test on your phones

Web push and GPS need HTTPS, so expose the server with a tunnel, for example:

```bash
cloudflared tunnel --url http://localhost:3000     # or: ngrok http 3000
```

Put the tunnel URL in `.env` as `PUBLIC_URL=https://….trycloudflare.com` and restart the server.

**iPhone (iOS 16.4+)**
1. Open the tunnel URL in Safari, tap **Share → Add to Home Screen**, then open **Package** from the home screen. Push only works from the installed app.
2. Allow location. You should see your dot and the hex grid.
3. Enter your email, then the 6-digit code from the server log (or your inbox if Resend is set).
4. Tap **Turn on notifications** → Allow, then **Send a test truck**, and lock the phone. A "Truck arrived" notification should show in about 10 s.

**Android (Chrome)**: same steps; installing is optional for push on Android.

Gate for Phase 1: all four work on both phones.

## Deployed setup

- `apps/web` → Vercel (`vercel.json`): static build, `/api/*` rewritten to the Fly app, so the app and API share one origin and the sign-in cookie just works.
- `apps/server` → Fly.io (`fly.toml`, `Dockerfile`), region `fra`. Secrets go in `fly secrets set`, never in the repo (it's public): `DATABASE_URL`, `BETTER_AUTH_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`.
- Database → Supabase Postgres (`eu-central-1`), via the session pooler.

## Optional settings

- `RESEND_API_KEY` + `MAIL_FROM`: real email delivery for codes.
- `APPLE_CLIENT_ID`, `APPLE_CLIENT_SECRET`, `APPLE_APP_BUNDLE_IDENTIFIER`: Sign in with Apple (needs an Apple Developer Services ID with the tunnel domain as a return URL: `<PUBLIC_URL>/api/auth/callback/apple`).
