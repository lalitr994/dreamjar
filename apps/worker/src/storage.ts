import type { SupabaseClient } from '@supabase/supabase-js';

export const IMAGE_BUCKET = 'dream-images';

/** Path convention: <user_id>/<dream_id>/<page_no>-<version>.<ext>. The first folder must be the owner's id (RLS). */
export function imagePath(userId: string, dreamId: string, pageNo: number, version: number, contentType: string): string {
  const ext = contentType.includes('jpeg') ? 'jpg' : contentType.includes('webp') ? 'webp' : 'png';
  return `${userId}/${dreamId}/${pageNo}-${version}.${ext}`;
}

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
