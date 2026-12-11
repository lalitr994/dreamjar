import type { SttProvider } from './types';

export const groqWhisper: SttProvider = {
  id: 'groq-whisper',
  async transcribe(audio, env) {
    if (!env.GROQ_API_KEY) throw new Error('GROQ_API_KEY not set');
    const form = new FormData();
    form.append('file', audio, 'dream.webm');
    form.append('model', 'whisper-large-v3-turbo');
    form.append('response_format', 'json');
    form.append('temperature', '0');
    const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: form,
    });
    if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const out = (await res.json()) as { text?: string };
    return (out.text ?? '').trim();
  },
};
