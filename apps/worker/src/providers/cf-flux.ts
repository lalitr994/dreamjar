import type { ImageProvider } from './types';

/** Workers AI FLUX.1 [schnell] - free daily allowance. Returns a 1024x1024 JPEG. */
export const cfFlux: ImageProvider = {
  id: 'cf-flux',
  async generate(prompt, env, opts) {
    const model = (env.CF_IMAGE_MODEL || '@cf/black-forest-labs/flux-1-schnell') as Parameters<Ai['run']>[0];
    const out = (await env.AI.run(model, { prompt: prompt.slice(0, 2048), steps: 6, seed: opts?.seed } as never)) as {
      image?: string;
    };
    if (!out.image) throw new Error('Flux returned no image');
    const bin = atob(out.image);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { bytes: bytes.buffer, contentType: 'image/jpeg' };
  },
};
