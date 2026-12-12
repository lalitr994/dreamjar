import type { MeResponse } from '@dreamjar/shared';
import { requireUser } from './auth';
import { adminDb, rateLimit, todayDream } from './db';
import { createDream, fixPage, paintPage, compactPage } from './dreams';
import type { Env } from './env';
import { corsHeaders, HttpError, json } from './http';
import { providers, withFallback } from './providers/registry';

const MAX_AUDIO_BYTES = 8 * 1024 * 1024; // ~3+ minutes of opus audio
const TRANSCRIBES_PER_DAY = 20;
const UUID = '([0-9a-f-]{36})';

type Handler = (req: Request, env: Env, params: string[]) => Promise<Response>;
const routes: [method: string, path: RegExp, handler: Handler][] = [
  ['GET', /^\/health$/, async () => json({ ok: true })],

  [
    'GET',
    /^\/me$/,
    async (req, env) => {
      const user = await requireUser(req, env);
      const today = await todayDream(adminDb(env), user.id);
      const body: MeResponse = {
        user_id: user.id,
        email: user.email,
        can_create_today: !today,
        today_dream_id: today?.id ?? null,
      };
      return json(body);
    },
  ],

  /** Fallback speech-to-text for browsers without the Web Speech API. Body: multipart `audio`. */
  [
    'POST',
    /^\/transcribe$/,
    async (req, env) => {
      const user = await requireUser(req, env);
      await rateLimit(adminDb(env), user.id, 'transcribe', TRANSCRIBES_PER_DAY);
      const len = Number(req.headers.get('Content-Length') ?? 0);
      if (len > MAX_AUDIO_BYTES) throw new HttpError(413, 'That recording is too long - try a shorter one', 'too_large');
      const form = await req.formData();
      const audio = form.get('audio');
      if (!(audio instanceof Blob) || audio.size === 0) throw new HttpError(400, 'No audio received', 'bad_request');
      if (audio.size > MAX_AUDIO_BYTES) throw new HttpError(413, 'That recording is too long - try a shorter one', 'too_large');
      const { result: text, provider } = await withFallback(providers.stt(env), (p) => p.transcribe(audio, env));
      return json({ text, provider });
    },
  ],

  ['POST', /^\/dreams$/, (req, env) => createDream(req, env)],
  [
    'POST',
    new RegExp(`^/dreams/${UUID}/pages/([1-6])/image$`),
    (req, env, [id, n]) => paintPage(req, env, id, Number(n)),
  ],
  [
    'POST',
    new RegExp(`^/dreams/${UUID}/pages/([1-6])/fix$`),
    (req, env, [id, n]) => fixPage(req, env, id, Number(n)),
  ],
  [
    'POST',
    new RegExp(`^/dreams/${UUID}/pages/([1-6])/compact$`),
    (req, env, [id, n]) => compactPage(req, env, id, Number(n)),
  ],
];

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(req.url);
    try {
      for (const [method, re, handler] of routes) {
        const m = method === req.method ? re.exec(url.pathname) : null;
        if (!m) continue;
        const res = await handler(req, env, m.slice(1));
        for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
        return res;
      }
      throw new HttpError(404, 'Not found', 'not_found');
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message, code: e.code }, e.status, cors);
      console.error(e);
      const msg = (e as Error).message ?? '';
      if (msg.startsWith('All providers failed'))
        return json({ error: 'The dream painters are busy. Please try again shortly.', code: 'providers_down' }, 503, cors);
      return json({ error: 'Something went wrong', code: 'internal' }, 500, cors);
    }
  },
} satisfies ExportedHandler<Env>;
