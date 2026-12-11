import type { Env } from '../env';

/** Speech-to-text (server fallback when the browser Web Speech API is unavailable). */
export interface SttProvider {
  id: string;
  transcribe(audio: Blob, env: Env): Promise<string>;
}

/** Text LLM in JSON mode: system + user prompt -> raw model text (expected to hold one JSON object). */
export interface StoryProvider {
  id: string;
  chatJson(system: string, user: string, env: Env): Promise<string>;
}

/** Scene prompt -> image bytes (PNG/JPEG). */
export interface ImageProvider {
  id: string;
  generate(prompt: string, env: Env, opts?: { seed?: number }): Promise<{ bytes: ArrayBuffer; contentType: string }>;
}
