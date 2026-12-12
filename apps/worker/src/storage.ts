import type { SupabaseClient } from '@supabase/supabase-js';

export const IMAGE_BUCKET = 'dream-images';

/** Path convention: <user_id>/<dream_id>/<page_no>-<version>.<ext>. The first folder must be the owner's id (RLS). */
export function imagePath(userId: string, dreamId: string, pageNo: number, version: number, contentType: string): string {
  const ext = contentType.includes('jpeg') ? 'jpg' : contentType.includes('webp') ? 'webp' : 'png';
  return `${userId}/${dreamId}/${pageNo}-${version}.${ext}`;
}

/** Shrunk copies get a "-c" suffix so the app knows not to shrink them again. */
export function compactPath(oldPath: string, contentType: string): string {
  const ext = contentType.includes('webp') ? 'webp' : 'jpg';
  return oldPath.replace(/(-c)?\.(jpg|png|webp)$/, `-c.${ext}`);
}

export const isCompact = (path: string) => /-c\.(jpg|webp)$/.test(path);

/** Upload with the service-role client (users have no insert policy). */
export async function uploadImage(
  db: SupabaseClient,
  path: string,
  bytes: ArrayBuffer,
  contentType: string,
): Promise<void> {
  const { error } = await db.storage.from(IMAGE_BUCKET).upload(path, bytes, { contentType, upsert: true });
  if (error) throw new Error(`Image upload failed: ${error.message}`);
}

export async function removeImage(db: SupabaseClient, path: string): Promise<void> {
  await db.storage.from(IMAGE_BUCKET).remove([path]);
}
