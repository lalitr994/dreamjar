import type { DreamPage, DreamStatus } from '@dreamjar/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { compactPage, fixPage, paintPage } from '../lib/api';
import { isCompactKey, shrinkImage } from '../lib/compact';
import { signedImageUrls } from '../lib/images';

export type PaintState = 'waiting' | 'painting' | 'done' | 'failed';
export interface PaintedPage extends DreamPage {
  state: PaintState;
  url: string | null;
  error?: string;
}

const CONCURRENCY = 2;

/** Paints every page that has no image yet (two at a time), then signs image URLs. */
export function usePainter(dreamId: string, initialPages: DreamPage[], initialStatus: DreamStatus) {
  const [pages, setPages] = useState<PaintedPage[]>(() =>
    initialPages.map((p) => ({ ...p, state: p.image_key ? 'done' : 'waiting', url: null })),
  );
  const [status, setStatus] = useState<DreamStatus>(initialStatus);
  const started = useRef(false);

  const update = (pageNo: number, patch: Partial<PaintedPage>) =>
    setPages((ps) => ps.map((p) => (p.page_no === pageNo ? { ...p, ...patch } : p)));

  const sign = useCallback(async (keys: string[]) => {
    const urls = await signedImageUrls(keys).catch(() => ({}) as Record<string, string>);
    setPages((ps) => ps.map((p) => (p.image_key && urls[p.image_key] ? { ...p, url: urls[p.image_key] } : p)));
  }, []);

  /**
   * Shrinks a page's stored picture in the background (best effort, one at a time).
   * The full-size version keeps showing until the small one is signed, so nothing flickers.
   */
  const shrinkQueue = useRef(Promise.resolve());
  const shrink = useCallback(
    (pageNo: number, key: string) => {
      if (isCompactKey(key)) return;
      shrinkQueue.current = shrinkQueue.current.then(async () => {
        try {
          const [url] = Object.values(await signedImageUrls([key], 300));
          if (!url) return;
          const small = await shrinkImage(url);
          if (!small) return;
          const { page } = await compactPage(dreamId, pageNo, small);
          if (page.image_key) {
            const urls = await signedImageUrls([page.image_key]);
            setPages((ps) => ps.map((p) => (p.page_no === pageNo && p.image_key === key ? { ...p, ...page, url: urls[page.image_key!] ?? p.url } : p)));
          }
        } catch {
          // Keeping the full-size picture is fine; it will be retried next time the dream is opened.
        }
      });
    },
    [dreamId],
  );

  const paintOne = useCallback(
    async (pageNo: number, redraw = false) => {
      update(pageNo, { state: 'painting', error: undefined });
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const res = await paintPage(dreamId, pageNo, redraw);
          update(pageNo, { ...res.page, state: 'done' });
          setStatus(res.dream_status);
          if (res.page.image_key) {
            await sign([res.page.image_key]);
            shrink(pageNo, res.page.image_key);
          }
          return;
        } catch (e) {
          const err = e as Error & { status?: number };
          if (attempt === 1 || err.status === 429) {
            update(pageNo, { state: 'failed', error: err.message });
            return;
          }
          await new Promise((r) => setTimeout(r, 1500));
        }
      }
    },
    [dreamId, sign, shrink],
  );

  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in dev
    started.current = true;
    const done = initialPages.filter((p) => p.image_key).map((p) => p.image_key!);
    if (done.length) void sign(done);
    // Older full-size pictures get shrunk when the dream is opened.
    initialPages.forEach((p) => p.image_key && shrink(p.page_no, p.image_key));
    const queue = initialPages.filter((p) => !p.image_key).map((p) => p.page_no);
    const worker = async () => {
      for (let n = queue.shift(); n !== undefined; n = queue.shift()) await paintOne(n);
    };
    void Promise.all(Array.from({ length: CONCURRENCY }, worker));
  }, [initialPages, paintOne, sign, shrink]);

  /** "Fix details": rewrite + repaint. Returns a message when only the text changed. */
  const fix = useCallback(
    async (pageNo: number, note: string): Promise<string | null> => {
      update(pageNo, { state: 'painting', error: undefined });
      try {
        const res = await fixPage(dreamId, pageNo, note);
        update(pageNo, { ...res.page, state: 'done' });
        setStatus(res.dream_status);
        if (res.repainted && res.page.image_key) {
          await sign([res.page.image_key]);
          shrink(pageNo, res.page.image_key);
        }
        return res.repainted ? null : 'I updated the words. The picture stayed the same (no redraws left for this scene).';
      } catch (e) {
        update(pageNo, { state: 'done' });
        throw e;
      }
    },
    [dreamId, sign, shrink],
  );

  return { pages, status, fix, retry: (pageNo: number) => paintOne(pageNo), redraw: (pageNo: number) => paintOne(pageNo, true) };
}
