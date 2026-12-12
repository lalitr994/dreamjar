import {
  LIMITS,
  MOODS,
  STYLES,
  DEFAULT_STYLE,
  type Style,
  type CreateDreamRequest,
  type Dream,
  type DreamPage,
  type DreamWithPages,
  type PageImageResponse,
} from '@dreamjar/shared';
import { requireTurnstile, requireUser } from './auth';
import { writeStory } from './story';
import { adminDb, getTimezone, localDate, rateLimit, refundUsage } from './db';
import type { Env } from './env';
import { HttpError, json } from './http';
import { fullImagePrompt } from './prompts';
import { providers, withFallback } from './providers/registry';
import { compactPath, imagePath, isCompact, removeImage, uploadImage } from './storage';
import { revisePage } from './story';
import type { SupabaseClient } from '@supabase/supabase-js';

const CREATES_PER_DAY = 3;
const IMAGE_CALLS_PER_DAY = 24; // first paints + retries + redraws, across all dreams

/** POST /dreams - create today's dream and write its story. Images are painted per page afterwards. */
export async function createDream(req: Request, env: Env): Promise<Response> {
  const user = await requireUser(req, env);
  await requireTurnstile(req, env);

  const body = (await req.json().catch(() => null)) as Partial<CreateDreamRequest> | null;
  const transcript = typeof body?.transcript === 'string' ? body.transcript.trim() : '';
  const mood = body?.mood;
  if (transcript.length < LIMITS.transcriptMin || transcript.length > LIMITS.transcriptMax)
    throw new HttpError(400, 'Tell me a little more about your dream', 'bad_request');
  if (!mood || !MOODS.includes(mood)) throw new HttpError(400, 'Pick a mood', 'bad_request');
  const style: Style = body?.style && STYLES.includes(body.style) ? body.style : DEFAULT_STYLE;

  const db = adminDb(env);
  // Deleting today's dream frees the date, so also cap creations per day (allows retries after failures).
  await rateLimit(db, user.id, 'dream_create', CREATES_PER_DAY);
  const dreamDate = localDate(await getTimezone(db, user.id));

  // The unique (user_id, dream_date) constraint is the real 1-per-day lock - no race possible.
  const row = { user_id: user.id, dream_date: dreamDate, transcript, mood, status: 'generating' };
  let { data: dream, error } = await db.from('dreams').insert({ ...row, style }).select().single<Dream>();
  if (error && /style/i.test(error.message)) {
    // Database not migrated yet (0004_style.sql): save without the column rather than fail.
    ({ data: dream, error } = await db.from('dreams').insert(row).select().single<Dream>());
  }
  if (error) {
    if (error.code === '23505')
      throw new HttpError(409, 'You’ve already caught today’s dream. See you tomorrow night!', 'already_today');
    throw error;
  }
  if (!dream) throw new HttpError(500, 'Could not save your dream', 'db_error');

  try {
    const story = await writeStory(transcript, mood, style, env);

    const { data: pages, error: pagesError } = await db
      .from('dream_pages')
      .insert(
        story.pages.map((p, i) => ({
          dream_id: dream.id,
          user_id: user.id,
          page_no: i + 1,
          text: p.text,
          scene_prompt: p.scene_prompt,
        })),
      )
      .select()
      .order('page_no')
      .returns<DreamPage[]>();
    if (pagesError) throw pagesError;

    const { data: titled, error: titleError } = await db
      .from('dreams')
      .update({ title: story.title })
      .eq('id', dream.id)
      .select()
      .single<Dream>();
    if (titleError) throw titleError;

    const out: DreamWithPages = { dream: titled, pages };
    return json(out, 201);
  } catch (e) {
    // Don't burn the user's daily dream on our failure - remove it so they can retry.
    await db.from('dreams').delete().eq('id', dream.id);
    console.error('story generation failed', e);
    throw new HttpError(502, 'The story-teller is napping. Please try again in a minute.', 'story_failed');
  }
}

const FIXES_PER_DAY = 10;
const NOTE_MAX = 500;

async function loadOwnPage(db: SupabaseClient, userId: string, dreamId: string, pageNo: number): Promise<DreamPage> {
  const { data: page, error } = await db
    .from('dream_pages')
    .select()
    .eq('dream_id', dreamId)
    .eq('page_no', pageNo)
    .eq('user_id', userId) // ownership check (service role bypasses RLS)
    .maybeSingle<DreamPage>();
  if (error) throw error;
  if (!page) throw new HttpError(404, 'Page not found', 'not_found');
  return page;
}

/** Paints (or repaints) one page and stores the image. Caller checks redraw caps. */
async function dreamStyle(db: SupabaseClient, dreamId: string): Promise<Style> {
  const { data, error } = await db.from('dreams').select('style').eq('id', dreamId).maybeSingle<{ style: string }>();
  // Before the 0004 migration there is no column: those dreams were made in the storybook look.
  if (error || !data) return 'storybook';
  return STYLES.includes(data.style as Style) ? (data.style as Style) : DEFAULT_STYLE;
}

async function paint(db: SupabaseClient, env: Env, userId: string, page: DreamPage, redraw: boolean): Promise<DreamPage> {
  await rateLimit(db, userId, 'image', IMAGE_CALLS_PER_DAY);
  const style = await dreamStyle(db, page.dream_id);
  const seed = Math.floor(Math.random() * 2 ** 31);
  let img;
  try {
    ({ result: img } = await withFallback(providers.image(env), (p) =>
      p.generate(fullImagePrompt(page.scene_prompt, style), env, { seed }),
    ));
  } catch (err) {
    await refundUsage(db, userId, 'image');
    throw err;
  }

  const version = page.redraw_count + (redraw ? 1 : 0);
  const path = imagePath(userId, page.dream_id, page.page_no, version, img.contentType);
  await uploadImage(db, path, img.bytes, img.contentType);

  const { data: updated, error } = await db
    .from('dream_pages')
    .update({ image_key: path, redraw_count: version })
    .eq('id', page.id)
    .select()
    .single<DreamPage>();
  if (error) throw error;
  if (redraw && page.image_key && page.image_key !== path) await removeImage(db, page.image_key);
  return updated;
}

/**
 * POST /dreams/:id/pages/:n/image  body: { redraw?: boolean }
 * Paints a page's illustration (idempotent unless redraw). One call per page keeps each
 * request short and lets the client show progress and retry single pages.
 */
export async function paintPage(req: Request, env: Env, dreamId: string, pageNo: number): Promise<Response> {
  const user = await requireUser(req, env);
  const body = (await req.json().catch(() => ({}))) as { redraw?: boolean };
  const db = adminDb(env);
  const page = await loadOwnPage(db, user.id, dreamId, pageNo);

  const redraw = Boolean(body.redraw) && page.image_key !== null;
  if (!redraw && page.image_key) return json(await withStatus(db, page));
  if (redraw && page.redraw_count >= LIMITS.redrawsPerPage)
    throw new HttpError(429, 'This scene has been redrawn enough times', 'redraw_limit');

  return json(await withStatus(db, await paint(db, env, user.id, page, redraw)));
}

/**
 * POST /dreams/:id/pages/:n/fix  body: { note: string }
 * "Fix details": the LLM rewrites the page's text + scene to apply the correction,
 * then the scene is repainted (if redraws remain). Response: PageImageResponse + repainted flag.
 */
export async function fixPage(req: Request, env: Env, dreamId: string, pageNo: number): Promise<Response> {
  const user = await requireUser(req, env);
  const body = (await req.json().catch(() => ({}))) as { note?: unknown };
  const note = typeof body.note === 'string' ? body.note.trim() : '';
  if (note.length < 3 || note.length > NOTE_MAX) throw new HttpError(400, 'Tell me what to change', 'bad_request');

  const db = adminDb(env);
  const page = await loadOwnPage(db, user.id, dreamId, pageNo);
  await rateLimit(db, user.id, 'fix', FIXES_PER_DAY);

  const [{ data: dream }, { data: others }, style] = await Promise.all([
    db.from('dreams').select('title').eq('id', dreamId).single<{ title: string | null }>(),
    db.from('dream_pages').select('text, scene_prompt').eq('dream_id', dreamId).neq('page_no', pageNo).order('page_no'),
    dreamStyle(db, dreamId),
  ]);
  const revised = await revisePage(
    { title: dream?.title ?? '', page: { text: page.text, scene_prompt: page.scene_prompt }, note, otherPages: others ?? [], style },
    env,
  );

  const { data: rewritten, error } = await db
    .from('dream_pages')
    .update({ text: revised.text, scene_prompt: revised.scene_prompt })
    .eq('id', page.id)
    .select()
    .single<DreamPage>();
  if (error) throw error;

  // Repaint only if the scene changed and the page still has redraws left.
  const canRepaint = revised.scene_prompt !== page.scene_prompt && (!page.image_key || page.redraw_count < LIMITS.redrawsPerPage);
  const final = canRepaint ? await paint(db, env, user.id, rewritten, rewritten.image_key !== null) : rewritten;
  return json({ ...(await withStatus(db, final)), repainted: canRepaint });
}

/** Marks the dream ready once every page has an image; returns the page plus dream status. */
async function withStatus(db: ReturnType<typeof adminDb>, page: DreamPage): Promise<PageImageResponse> {
  const { data: pages } = await db.from('dream_pages').select('image_key').eq('dream_id', page.dream_id);
  const allPainted = (pages ?? []).length > 0 && (pages ?? []).every((p) => p.image_key);
  if (allPainted) {
    await db.from('dreams').update({ status: 'ready' }).eq('id', page.dream_id).eq('status', 'generating');
    return { page, dream_status: 'ready' };
  }
  return { page, dream_status: 'generating' };
}

const COMPACT_MAX_BYTES = 400 * 1024;

/** True when the bytes really are a WebP or JPEG (not just labelled as one). */
function sniffImage(b: Uint8Array): 'image/webp' | 'image/jpeg' | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  const ascii = (i: number, n: number) => String.fromCharCode(...b.subarray(i, i + n));
  if (b.length > 12 && ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
  return null;
}

/**
 * POST /dreams/:id/pages/:n/compact  body: the picture re-encoded small (WebP or JPEG) by the app.
 * Workers on the free plan have ~10ms of CPU, too little to re-encode images here, so the browser
 * does it and this just swaps the stored file for the smaller one.
 */
export async function compactPage(req: Request, env: Env, dreamId: string, pageNo: number): Promise<Response> {
  const user = await requireUser(req, env);
  const len = Number(req.headers.get('Content-Length') ?? 0);
  if (len > COMPACT_MAX_BYTES) throw new HttpError(413, 'Picture too large', 'too_large');
  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length === 0 || bytes.length > COMPACT_MAX_BYTES) throw new HttpError(413, 'Picture too large', 'too_large');
  const contentType = sniffImage(bytes);
  if (!contentType) throw new HttpError(400, 'Not a WebP or JPEG picture', 'bad_request');

  const db = adminDb(env);
  const page = await loadOwnPage(db, user.id, dreamId, pageNo);
  if (!page.image_key) throw new HttpError(409, 'This scene has no picture yet', 'not_painted');
  if (isCompact(page.image_key)) return json({ page });

  const path = compactPath(page.image_key, contentType);
  await uploadImage(db, path, bytes.buffer, contentType);
  // Only swap if nobody repainted the page meanwhile.
  const { data: updated, error } = await db
    .from('dream_pages')
    .update({ image_key: path })
    .eq('id', page.id)
    .eq('image_key', page.image_key)
    .select()
    .maybeSingle<DreamPage>();
  if (error) throw error;
  if (!updated) {
    await removeImage(db, path);
    throw new HttpError(409, 'The scene changed while shrinking', 'changed');
  }
  await removeImage(db, page.image_key);
  return json({ page: updated });
}
