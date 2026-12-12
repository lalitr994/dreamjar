export const MOODS = ['happy', 'weird', 'scary', 'calm'] as const;
export type Mood = (typeof MOODS)[number];

/** Look of the pictures and voice of the story. Cinematic is the default. */
export const STYLES = ['cinematic', 'painterly', 'storybook'] as const;
export type Style = (typeof STYLES)[number];
export const DEFAULT_STYLE: Style = 'cinematic';

export interface StoryPage {
  text: string;
  scene_prompt: string;
}

export interface Story {
  title: string;
  pages: StoryPage[]; // 2-6 pages, scaled to how much the dreamer remembered
}

export type DreamStatus = 'generating' | 'ready' | 'failed';

export interface Dream {
  id: string;
  user_id: string;
  dream_date: string; // YYYY-MM-DD, user's local date
  transcript: string;
  mood: Mood;
  style: Style;
  title: string | null;
  status: DreamStatus;
  is_private: boolean;
  created_at: string;
}

export interface DreamPage {
  id: string;
  dream_id: string;
  page_no: number;
  text: string;
  scene_prompt: string;
  image_key: string | null;
  redraw_count: number;
}

/** Shape returned by GET /me on the worker. */
export interface MeResponse {
  user_id: string;
  email: string | null;
  can_create_today: boolean;
  /** Today's dream, if one exists (e.g. still generating) - lets the app resume it. */
  today_dream_id: string | null;
}

export interface CreateDreamRequest {
  transcript: string;
  mood: Mood;
  style?: Style;
}

export interface DreamWithPages {
  dream: Dream;
  pages: DreamPage[];
}

export interface PageImageResponse {
  page: DreamPage;
  dream_status: DreamStatus;
}

export interface FixPageResponse extends PageImageResponse {
  /** False when the scene didn't change or the page is out of redraws (text still updated). */
  repainted: boolean;
}

/** Short dreams get fewer pages so they never feel padded; long ones get the full book. */
export function pageCountFor(transcript: string): number {
  const words = transcript.trim().split(/\s+/).filter(Boolean).length;
  if (words < 40) return 2;
  if (words < 110) return 3;
  if (words < 160) return 4;
  if (words < 220) return 5;
  return 6;
}

export const LIMITS = {
  transcriptMin: 15,
  transcriptMax: 5000,
  pagesMin: 2,
  pagesMax: 6,
  pageTextMax: 400,
  titleMax: 60,
  redrawsPerPage: 3,
} as const;

/**
 * Validates and normalises LLM output into a Story. Throws with a reason on bad shape.
 * Shared so the client can trust the same contract.
 */
export function parseStory(raw: unknown): Story {
  let obj = raw;
  if (typeof obj === 'string') obj = JSON.parse(extractJson(obj));
  if (!obj || typeof obj !== 'object') throw new Error('Story is not an object');
  const o = obj as { title?: unknown; pages?: unknown };
  const title = typeof o.title === 'string' ? o.title.trim().slice(0, LIMITS.titleMax) : '';
  if (!title) throw new Error('Story has no title');
  if (!Array.isArray(o.pages)) throw new Error('Story has no pages');
  const pages: StoryPage[] = o.pages
    .filter((p): p is { text: unknown; scene_prompt: unknown } => !!p && typeof p === 'object')
    .map((p) => ({
      text: typeof p.text === 'string' ? p.text.trim().slice(0, LIMITS.pageTextMax) : '',
      scene_prompt: typeof p.scene_prompt === 'string' ? p.scene_prompt.trim().slice(0, 600) : '',
    }))
    .filter((p) => p.text && p.scene_prompt)
    .slice(0, LIMITS.pagesMax);
  if (pages.length < LIMITS.pagesMin) throw new Error(`Story has ${pages.length} usable pages`);
  return { title, pages };
}

/** Pull the first {...} block out of text that may be wrapped in prose or ``` fences. */
export function extractJson(text: string): string {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('No JSON object in model output');
  return text.slice(start, end + 1);
}
