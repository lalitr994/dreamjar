import type { Dream, DreamPage, DreamWithPages } from '@dreamjar/shared';
import { supabase } from './supabase';

/** Reads a dream and its pages straight from Supabase (RLS: only the owner can read). */
export async function fetchDream(id: string): Promise<DreamWithPages | null> {
  const [{ data: dream, error: e1 }, { data: pages, error: e2 }] = await Promise.all([
    supabase.from('dreams').select('*').eq('id', id).maybeSingle<Dream>(),
    supabase.from('dream_pages').select('*').eq('dream_id', id).order('page_no').returns<DreamPage[]>(),
  ]);
  if (e1) throw e1;
  if (e2) throw e2;
  return dream ? { dream, pages: pages ?? [] } : null;
}

export interface JournalEntry {
  id: string;
  title: string | null;
  dream_date: string;
  mood: Dream['mood'];
  status: Dream['status'];
  cover_key: string | null;
}

/** All the user's dreams, newest first, with page 1's image as the cover. */
export async function fetchJournal(): Promise<JournalEntry[]> {
  const { data, error } = await supabase
    .from('dreams')
    .select('id, title, dream_date, mood, status, dream_pages(page_no, image_key)')
    .order('dream_date', { ascending: false })
    .limit(366);
  if (error) throw error;
  return (data ?? []).map((d) => {
    const pages = (d.dream_pages ?? []) as { page_no: number; image_key: string | null }[];
    const cover = pages.sort((a, b) => a.page_no - b.page_no).find((p) => p.image_key)?.image_key ?? null;
    return { id: d.id, title: d.title, dream_date: d.dream_date, mood: d.mood, status: d.status, cover_key: cover };
  });
}

/** Deletes a dream and its images (RLS allows owners to delete both). */
export async function deleteDream(userId: string, dreamId: string): Promise<void> {
  const folder = `${userId}/${dreamId}`;
  const { data: files } = await supabase.storage.from('dream-images').list(folder);
  if (files?.length) await supabase.storage.from('dream-images').remove(files.map((f) => `${folder}/${f.name}`));
  const { error } = await supabase.from('dreams').delete().eq('id', dreamId);
  if (error) throw error;
}
