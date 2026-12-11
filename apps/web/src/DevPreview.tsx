import type { DreamPage } from '@dreamjar/shared';
import { useEffect, useState } from 'react';
import { CaptureScreen } from './capture/CaptureScreen';
import { Stars } from './components/Stars';
import { GeneratingView } from './generate/GeneratingView';
import { Storybook } from './storybook/Storybook';
import { fakeScene } from './dev/fakeScene';
import { JournalView } from './journal/JournalView';
import { ymd } from './journal/stats';
import type { JournalEntry } from './lib/dreams';
import { ShareView } from './share/ShareView';
import type { PaintedPage } from './generate/usePainter';

/** Dev-only screen previews with fake data (no Supabase / Worker needed). */
export function DevPreview({ name }: { name: string }) {
  return (
    <main className="screen">
      <Stars />
      {name === 'capture' && <CaptureScreen userId="preview" greeting="Good morning, dreamer" onSubmit={(d) => console.log('submit', d)} />}
      {name === 'generating' && <FakeGenerating />}
      {name === 'storybook' && <FakeStorybook />}
      {name === 'journal' && <FakeJournal />}
      {name === 'share' && <ShareView input={FAKE_SHARE} onBack={() => alert('back')} />}
    </main>
  );
}

const FAKE_TEXT = [
  'You float up to a house made of clouds, soft as a pillow.',
  'Your cat clears her throat and says hello to the moon.',
  'The moon giggles and pours you a cup of starlight tea.',
  'You all fall asleep in a hammock strung between two stars.',
];

function FakeGenerating() {
  const [pages, setPages] = useState<PaintedPage[]>(() =>
    FAKE_TEXT.map((text, i) => ({
      id: String(i), dream_id: 'x', page_no: i + 1, text, scene_prompt: '', image_key: null, redraw_count: 0,
      state: 'waiting', url: null,
    }) satisfies DreamPage & PaintedPage),
  );
  useEffect(() => {
    const timers = pages.map((_, i) =>
      setTimeout(() => {
        setPages((ps) =>
          ps.map((p) =>
            p.page_no !== i + 1 ? p
              : i === 2 ? { ...p, state: 'failed', error: 'The dream painters are busy. Please try again shortly.' }
              : { ...p, state: 'done', url: `/icon.svg` },
          ),
        );
      }, 900 * (i + 1)),
    );
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <GeneratingView
      title="The Cloud House Tea Party"
      pages={pages}
      onRetry={(n) => setPages((ps) => ps.map((p) => (p.page_no === n ? { ...p, state: 'done', url: '/icon.svg' } : p)))}
    />
  );
}

function FakeStorybook() {
  const [pages, setPages] = useState<PaintedPage[]>(() =>
    FAKE_TEXT.map((text, i) => ({
      id: String(i), dream_id: 'x', page_no: i + 1, text, scene_prompt: '', image_key: 'k', redraw_count: i === 3 ? 3 : 0,
      state: 'done', url: fakeScene(i),
    })),
  );
  const set = (n: number, patch: Partial<PaintedPage>) => setPages((ps) => ps.map((p) => (p.page_no === n ? { ...p, ...patch } : p)));
  return (
    <Storybook
      title="The Cloud House Tea Party"
      pages={pages}
      onRedraw={(n) => {
        set(n, { state: 'painting' });
        setTimeout(() => set(n, { state: 'done', url: fakeScene(n + 5), redraw_count: pages[n - 1].redraw_count + 1 }), 1500);
      }}
      onFix={async (n, note) => {
        set(n, { state: 'painting' });
        await new Promise((r) => setTimeout(r, 1200));
        set(n, { state: 'done', text: `(fixed: ${note}) ${pages[n - 1].text}`, url: fakeScene(n + 9) });
        return null;
      }}
      onShare={() => alert('share')}
      onDone={() => alert('journal')}
    />
  );
}

const FAKE_SHARE = {
  title: 'The Cloud House Tea Party',
  dateLabel: 'December 11',
  moodLabel: '🌀 Weird',
  pages: FAKE_TEXT.map((text, i) => ({ text, url: fakeScene(i) })),
};

function FakeJournal() {
  const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d); };
  const moods = ['weird', 'calm', 'happy', 'weird', 'scary', 'calm'] as const;
  const [entries, setEntries] = useState<JournalEntry[]>(() =>
    [0, 1, 2, 4, 6, 9].map((n, i) => ({
      id: String(i), title: ['The Cloud House Tea Party', 'Swimming With Paper Whales', 'The Library of Jellybeans', 'Moon Bus to Grandma', 'The Shy Shadow Under the Bed', 'A Very Long Staircase'][i],
      dream_date: day(n), mood: moods[i], status: 'ready' as const, cover_key: 'k',
    })),
  );
  const covers = Object.fromEntries(entries.map((e, i) => [e.id, fakeScene(i)]));
  return (
    <JournalView
      entries={entries}
      covers={covers}
      canCreateToday={false}
      onDelete={async (id) => { await new Promise((r) => setTimeout(r, 500)); setEntries((es) => es.filter((e) => e.id !== id)); }}
    />
  );
}
