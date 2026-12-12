import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Env } from './env';
import { HttpError } from './http';

/** Service-role client: bypasses RLS. Only use with a verified user id. */
export function adminDb(env: Env): SupabaseClient {
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** YYYY-MM-DD for "now" in the given IANA timezone. */
export function localDate(timezone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export async function getTimezone(db: SupabaseClient, userId: string): Promise<string> {
  const { data } = await db.from('profiles').select('timezone').eq('id', userId).maybeSingle();
  return data?.timezone ?? 'UTC';
}

/** Today's dream (in the user's timezone), if any. */
export async function todayDream(db: SupabaseClient, userId: string): Promise<{ id: string } | null> {
  const today = localDate(await getTimezone(db, userId));
  const { data, error } = await db
    .from('dreams')
    .select('id')
    .eq('user_id', userId)
    .eq('dream_date', today)
    .maybeSingle();
  if (error) throw error;
  return data;
}

/** Daily per-user cap for a kind of request. Throws 429 when exceeded. */
export async function rateLimit(db: SupabaseClient, userId: string, kind: string, limit: number): Promise<void> {
  const { data, error } = await db.rpc('bump_usage', { p_user: userId, p_kind: kind, p_limit: limit });
  if (error) throw error;
  if (data !== true) throw new HttpError(429, 'That’s enough for today - try again tomorrow', 'rate_limited');
}

/** Gives back one use after a failed attempt, so failures don't eat the daily allowance. */
export async function refundUsage(db: SupabaseClient, userId: string, kind: string): Promise<void> {
  try {
    const day = new Date().toISOString().slice(0, 10); // bump_usage uses the DB's current_date (UTC)
    const { data } = await db
      .from('usage_counters')
      .select('count')
      .eq('user_id', userId)
      .eq('day', day)
      .eq('kind', kind)
      .maybeSingle<{ count: number }>();
    if (!data || data.count <= 0) return;
    await db.from('usage_counters').update({ count: data.count - 1 }).eq('user_id', userId).eq('day', day).eq('kind', kind);
  } catch {
    // Best effort: never hide the original error.
  }
}
