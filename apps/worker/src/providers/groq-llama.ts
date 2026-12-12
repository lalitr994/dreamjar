import type { StoryProvider } from './types';

export const groqLlama: StoryProvider = {
  id: 'groq-llama',
  async chatJson(system, user, env) {
    if (!env.GROQ_API_KEY) throw new Error('GROQ_API_KEY not set');
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.GROQ_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: env.GROQ_STORY_MODEL || 'openai/gpt-oss-120b',
        temperature: 0.8,
        // gpt-oss models reason before answering; keep that short so tokens go to the story.
        ...((env.GROQ_STORY_MODEL || 'openai/gpt-oss-120b').startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
        max_tokens: 2500,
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
