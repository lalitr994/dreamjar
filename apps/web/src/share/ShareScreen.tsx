import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { MOOD_META } from '../capture/MoodChips';
import { fetchDream } from '../lib/dreams';
import { signedImageUrls } from '../lib/images';
import { ShareView, type ShareInput } from './ShareView';

export function ShareScreen() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [input, setInput] = useState<ShareInput | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const data = await fetchDream(id);
      if (!data) throw new Error('Dream not found');
      const keys = data.pages.map((p) => p.image_key).filter((k): k is string => !!k);
      const urls = await signedImageUrls(keys);
      const mood = MOOD_META[data.dream.mood];
      setInput({
        title: data.dream.title ?? 'My dream',
        dateLabel: new Date(`${data.dream.dream_date}T12:00:00`).toLocaleDateString(undefined, { month: 'long', day: 'numeric' }),
        moodLabel: `${mood.emoji} ${mood.label}`,
        pages: data.pages.map((p) => ({ text: p.text, url: p.image_key ? urls[p.image_key] ?? null : null })),
      });
    })().catch((e: Error) => setErr(e.message));
  }, [id]);

  const memo = useMemo(() => input, [input]);
  if (err) return <p className="error banner">{err}</p>;
  if (!memo) return <section className="center grow"><p className="muted">Getting your dream ready to share…</p></section>;
  return <ShareView input={memo} onBack={() => navigate(`/dream/${id}`)} />;
}
