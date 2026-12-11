import type { StoryProvider } from './types';

/** Workers AI LLM - free daily allowance, story fallback. */
export const cfLlm: StoryProvider = {
  id: 'cf-llm',
  async chatJson(system, user, env) {
    const model = (env.CF_STORY_MODEL || '@cf/meta/llama-3.3-70b-instruct-fp8-fast') as Parameters<Ai['run']>[0];
    const out = (await env.AI.run(model, {
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      max_tokens: 1200,
      temperature: 0.8,
    } as never)) as { response?: unknown };
    // Some models return parsed JSON, others a string.
    return typeof out.response === 'string' ? out.response : JSON.stringify(out.response ?? '');
  },
};
