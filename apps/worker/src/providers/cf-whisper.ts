import type { SttProvider } from './types';

/** Workers AI Whisper - free daily allowance, used as STT fallback. */
export const cfWhisper: SttProvider = {
  id: 'cf-whisper',
  async transcribe(audio, env) {
    const bytes = new Uint8Array(await audio.arrayBuffer());
    const out = (await env.AI.run('@cf/openai/whisper', { audio: [...bytes] })) as { text?: string };
    return (out.text ?? '').trim();
  },
};
