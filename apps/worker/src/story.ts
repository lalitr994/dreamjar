import { extractJson, LIMITS, parseStory, type Mood, type Story, type StoryPage, type Style } from '@dreamjar/shared';
import type { Env } from './env';
import { revisePrompt, reviseSystemPrompt, storySystemPrompt, storyUserPrompt } from './prompts';
import { providers, withFallback } from './providers/registry';
import { softenStory } from './safety';

/** Transcript -> softened story. Parsing happens inside the fallback so bad JSON tries the next provider. */
export async function writeStory(transcript: string, mood: Mood, style: Style, env: Env): Promise<Story> {
  const { result } = await withFallback(providers.story(env), async (p) =>
    parseStory(await p.chatJson(storySystemPrompt(style), storyUserPrompt(transcript, mood, style), env)),
  );
  return softenStory(result, style);
}

/** Rewrites one page to apply the user's correction, keeping it soft and consistent. */
export async function revisePage(
  input: { title: string; page: StoryPage; note: string; otherPages: StoryPage[]; style: Style },
  env: Env,
): Promise<StoryPage> {
  const { result } = await withFallback(providers.story(env), async (p) => {
    const raw = JSON.parse(extractJson(await p.chatJson(reviseSystemPrompt(input.style), revisePrompt(input), env))) as Partial<StoryPage>;
    const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, LIMITS.pageTextMax) : '';
    const scene = typeof raw.scene_prompt === 'string' ? raw.scene_prompt.trim().slice(0, 600) : '';
    if (!text || !scene) throw new Error('Revision missing text or scene_prompt');
    return { text, scene_prompt: scene };
  });
  const [soft] = softenStory({ title: input.title, pages: [result] }, input.style).pages;
  return { text: soft.text, scene_prompt: soft.scene_prompt };
}
