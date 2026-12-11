import type { ImageProvider } from './types';

/** Pollinations - free, keyless image fallback (rate-limited). Optional token raises limits. */
export const pollinations: ImageProvider = {
  id: 'pollinations',
  async generate(prompt, env, opts) {
    const params = new URLSearchParams({
      width: '1024',
      height: '1024',
      nologo: 'true',
      private: 'true',
      safe: 'true',
      model: 'flux',
      seed: String(opts?.seed ?? Math.floor(Math.random() * 1e9)),
    });
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt.slice(0, 1500))}?${params}`;
    const headers: Record<string, string> = {};
    if (env.POLLINATIONS_TOKEN) headers.Authorization = `Bearer ${env.POLLINATIONS_TOKEN}`;
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`Pollinations ${res.status}`);
    const contentType = res.headers.get('Content-Type') ?? 'image/jpeg';
    if (!contentType.startsWith('image/')) throw new Error(`Pollinations returned ${contentType}`);
    return { bytes: await res.arrayBuffer(), contentType: contentType.split(';')[0] };
  },
};
