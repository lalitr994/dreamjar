import type { StoryProvider } from './types';

export const groqLlama: StoryProvider = {
  id: 'groq-llama',
  async chatJson(system, user, env) {
    if (!env.GROQ_API_KEY) throw new Error('GROQ_API_KEY not set');
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.GROQ_STORY_MODEL || 'llama-3.3-70b-versatile',
        temperature: 0.8,
        max_tokens: 1200,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Groq ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const out = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    return out.choices?.[0]?.message?.content ?? '';
  },
};
