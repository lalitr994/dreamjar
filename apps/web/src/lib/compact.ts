/**
 * Shrinks a painted picture on the device: 1024px WebP (JPEG where the browser can't make WebP).
 * Typical result ~100-180 KB instead of ~700 KB, so the free 1 GB of storage lasts ~5x longer.
 */
export const isCompactKey = (key: string) => /-c\.(jpg|webp)$/.test(key);

const MAX_SIDE = 1024;
const MAX_BYTES = 380 * 1024;

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

export async function shrinkImage(url: string): Promise<Blob | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  const original = await res.blob();
  const bitmap = await createImageBitmap(original);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  for (const quality of [0.8, 0.68, 0.55]) {
    let out = await toBlob(canvas, 'image/webp', quality);
    if (!out || out.type !== 'image/webp') out = await toBlob(canvas, 'image/jpeg', quality); // e.g. older Safari
    if (!out) return null;
    if (out.size <= MAX_BYTES) return out.size < original.size * 0.9 ? out : null; // not worth it if barely smaller
  }
  return null;
}
