import type { ImageProvider } from './types';

/**
 * Workers AI FLUX.2 [klein] 4B - photoreal, ~104 neurons per 1024x1024 image (~95/day free).
 * FLUX.2 models take multipart form input instead of JSON.
 */
export const cfFlux2: ImageProvider = {
  id: 'cf-flux2',
  async generate(prompt, env, opts) {
    const model = (env.CF_IMAGE2_MODEL || '@cf/black-forest-labs/flux-2-klein-4b') as Parameters<Ai['run']>[0];
    const form = new FormData();
    form.append('prompt', prompt.slice(0, 2048));
    form.append('width', '1024');
    form.append('height', '1024');
    if (opts?.seed != null) form.append('seed', String(opts.seed));
    const packed = new Response(form);
    const out = (await env.AI.run(model, {
      multipart: { body: packed.body, contentType: packed.headers.get('content-type') ?? 'multipart/form-data' },
    } as never)) as { image?: string };
    if (!out.image) throw new Error('FLUX.2 returned no image');
    const bin = atob(out.image);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    // JPEG starts FF D8; anything else we treat as PNG.
    const contentType = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : 'image/png';
    return { bytes: bytes.buffer, contentType };
  },
};
