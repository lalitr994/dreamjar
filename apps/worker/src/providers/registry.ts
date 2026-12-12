import type { Env } from '../env';
import { cfFlux } from './cf-flux';
import { cfFlux2 } from './cf-flux2';
import { cfLlm } from './cf-llm';
import { cfWhisper } from './cf-whisper';
import { groqLlama } from './groq-llama';
import { groqWhisper } from './groq-whisper';
import { pollinations } from './pollinations';
import type { ImageProvider, StoryProvider, SttProvider } from './types';

// Every adapter is listed here by id; wrangler.toml picks which ones run and in what order.
const stt: Record<string, SttProvider> = {
  [groqWhisper.id]: groqWhisper,
  [cfWhisper.id]: cfWhisper,
};
const story: Record<string, StoryProvider> = {
  [groqLlama.id]: groqLlama,
  [cfLlm.id]: cfLlm,
};
const image: Record<string, ImageProvider> = {
  [cfFlux2.id]: cfFlux2,
  [cfFlux.id]: cfFlux,
  [pollinations.id]: pollinations,
};

function chain<T extends { id: string }>(config: string, table: Record<string, T>): T[] {
  return config
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((id) => table[id])
    .filter((p): p is T => Boolean(p));
}

/** Try each configured provider in order; return the first success. */
export async function withFallback<T extends { id: string }, R>(
  providers: T[],
  run: (p: T) => Promise<R>,
): Promise<{ result: R; provider: string }> {
  const errors: string[] = [];
  for (const p of providers) {
    try {
      return { result: await run(p), provider: p.id };
    } catch (e) {
      errors.push(`${p.id}: ${(e as Error).message}`);
    }
  }
  throw new Error(`All providers failed - ${errors.join(' | ') || 'none configured'}`);
}

export const providers = {
  stt: (env: Env) => chain(env.PROVIDERS_STT, stt),
  story: (env: Env) => chain(env.PROVIDERS_STORY, story),
  image: (env: Env) => chain(env.PROVIDERS_IMAGE, image),
};
