# Dreamjar

Speak last night's dream, and get a cute illustrated, animated storybook saved to a private journal.
Built to run on **free tiers only** (no card on file anywhere).

```
apps/web             Vite + React + TS PWA            → Cloudflare Pages
apps/worker          Cloudflare Worker (all AI calls)  → Cloudflare Workers
packages/shared      shared types + story JSON contract
supabase/migrations  Postgres schema, RLS, storage bucket, usage counters
scripts/             node tests (npm test)
```

| Concern | Primary | Fallback |
|---|---|---|
| Login + DB + images | Supabase (Google OAuth, Postgres + RLS, Storage bucket `dream-images`) | – |
| Speech to text | Browser Web Speech API (live) | Worker `/transcribe` → Groq Whisper → Workers AI Whisper |
| Story | Groq Llama 3.3 70B | Workers AI Llama 3.3 70B |
| Images | Workers AI FLUX.1 schnell | Pollinations |
| Narration | Browser `speechSynthesis` | – |
| Bot protection | Cloudflare Turnstile | – |

Providers sit behind adapters (`apps/worker/src/providers/`) and are picked in `wrangler.toml`:
`PROVIDERS_STT`, `PROVIDERS_STORY`, `PROVIDERS_IMAGE` (`"primary,fallback"`). `withFallback()` tries each in order.

## Features (v1)

1. **Google login** (required). The Worker verifies the Supabase JWT (JWKS, or `SUPABASE_JWT_SECRET` for legacy projects).
2. **Morning capture**: hold-to-talk (mouse/touch/Space), live transcript, editable text, mood chips, draft autosave on device.
3. **Generate**: `POST /dreams` writes a 3–4 page story as JSON. Dark or adult content is softened twice: by prompt rules and by the
   `safety.ts` word filter on scene prompts. Every image uses one fixed watercolor style. Pages are painted one request each
   (`POST /dreams/:id/pages/:n/image`) so the client shows progress and can retry a single scene.
4. **Storybook**: slow zoom/pan per scene, typewriter text, swipe/arrow keys, "Read it to me" narration with auto page turn,
   **Fix details** (AI rewrites that page from your correction, then repaints), **Redraw scene** (3 per page).
5. **Journal**: dream list with covers, nights-in-a-row streak + this week's moons, 30-day mood summary, delete forever.
6. **Share**: 9:16 story card (PNG) and a 10-second video (canvas + MediaRecorder), both made on-device;
   "Hide dream text" option and cover picker. Uses the native share sheet on mobile, download elsewhere.
7. **Limits (server-side)**: 1 dream per user per day (unique `(user_id, dream_date)` in the user's timezone), plus daily caps:
   3 dream creations (retries after failures), 24 image calls, 10 fixes, 20 transcriptions.
8. **Privacy**: dreams are private (RLS on every table + storage folder per user); notice on login and in the journal.

## Setup (all free)

1. **Supabase**: create a project, then in the SQL editor run in order:
   `0001_init.sql`, `0002_storage.sql`, `0003_usage.sql`.
   - Authentication → Providers → **Google**: enable it and paste the OAuth client ID and secret
     (Google Cloud Console → APIs & Services → Credentials → OAuth client ID, type "Web application").
     Authorized redirect URI: `https://<project>.supabase.co/auth/v1/callback`.
   - Authentication → URL Configuration: Site URL = your Pages URL; add `http://localhost:5173` to Redirect URLs.
2. **Groq**: create a free API key at console.groq.com.
3. **Cloudflare**: free account. Turnstile → add a widget for your Pages domain (and `localhost`) to get a site key and secret.
4. **Web env**: `cp apps/web/.env.example apps/web/.env.local` and fill in the Supabase URL + anon/publishable key, the Worker URL,
   and the Turnstile site key.
5. **Worker env**: set `SUPABASE_URL` and `ALLOWED_ORIGINS` in `apps/worker/wrangler.toml`.
   `cp apps/worker/.dev.vars.example apps/worker/.dev.vars` and fill in `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `TURNSTILE_SECRET_KEY`.

## Run locally

```
npm install
npx wrangler login        # Workers AI runs remotely even in dev (free allowance)
npm run dev:worker        # http://localhost:8787
npm run dev:web           # http://localhost:5173
npm test                  # story parsing, softening, streak/mood stats
```

Dev-only previews with fake data (no Supabase or Worker needed):
`/?preview=capture`, `/?preview=generating`, `/?preview=storybook`, `/?preview=journal`, `/?preview=share`.

## Deploy

- **Worker**: `cd apps/worker`, then `npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY`, same for `GROQ_API_KEY` and
  `TURNSTILE_SECRET_KEY`, then `npm run deploy`. Add your Pages URL to `ALLOWED_ORIGINS`.
- **Web (Cloudflare Pages)**: connect the repo. Build command `npm install && npm run build`; output directory `apps/web/dist`.
  Set the `VITE_*` variables in the Pages project settings (`VITE_API_URL` = your `*.workers.dev` URL).

## Free-tier notes

- Workers AI has a daily free allowance. FLUX schnell images are the biggest user; with 10–15 users × ~4–7 images a day
  this stays well inside it. If it runs out, images fall back to Pollinations automatically.
- Groq free tier rate limits are per minute/day; the story falls back to Workers AI.
- Supabase free: 500 MB database, 1 GB storage (thousands of ~150 KB images). Free projects pause after a week of
  no activity; daily use keeps it awake.
