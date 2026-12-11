import { supabase } from './supabase';

const BUCKET = 'dream-images';

/** Short-lived signed URLs for the user's own images (RLS limits them to their own folder). */
export async function signedImageUrls(paths: string[], expiresIn = 3600): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, expiresIn);
  if (error) throw error;
  const out: Record<string, string> = {};
  for (const item of data) if (item.path && item.signedUrl) out[item.path] = item.signedUrl;
  return out;
}
