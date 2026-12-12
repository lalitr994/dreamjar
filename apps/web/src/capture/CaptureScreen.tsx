import { DEFAULT_STYLE, STYLES, type Mood, type Style } from '@dreamjar/shared';
import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';
import { HoldToTalk } from './HoldToTalk';
import { MoodChips } from './MoodChips';
import { StyleChips } from './StyleChips';
import { useSpeechCapture } from './useSpeechCapture';

export interface DreamDraft {
  transcript: string;
  mood: Mood;
  style: Style;
}

const MIN_CHARS = 15;
const STYLE_KEY = 'dreamjar:style';

/** The picked style sticks across days (it's a taste, not part of one dream). */
function loadStyle(): Style {
  const saved = localStorage.getItem(STYLE_KEY);
  return saved && (STYLES as readonly string[]).includes(saved) ? (saved as Style) : DEFAULT_STYLE;
}

function loadDraft(key: string): { transcript: string; mood: Mood | null } {
  try {
    return { transcript: '', mood: null, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
  } catch {
    return { transcript: '', mood: null };
  }
}

/** Morning capture: hold to talk, live transcript (editable), pick a mood, submit. */
export function CaptureScreen({
  userId,
  greeting,
  onSubmit,
  submitting = false,
}: {
  userId: string;
  greeting: string;
  onSubmit: (draft: DreamDraft) => void;
  submitting?: boolean;
}) {
  const draftKey = `dreamjar:draft:${userId}`;
  const initial = useRef(loadDraft(draftKey)).current;
  const speech = useSpeechCapture(initial.transcript);
  const [mood, setMood] = useState<Mood | null>(initial.mood);
  const [style, setStyle] = useState<Style>(loadStyle);

  useEffect(() => localStorage.setItem(STYLE_KEY, style), [style]);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const listening = speech.status === 'listening';

  // Autosave so a refresh or closed tab doesn't lose the dream (stays on this device only).
  useEffect(() => {
    if (listening) return;
    localStorage.setItem(draftKey, JSON.stringify({ transcript: speech.transcript, mood }));
  }, [draftKey, speech.transcript, mood, listening]);

  // Keep the newest words in view while talking.
  useEffect(() => {
    const el = textRef.current;
    if (el && listening) el.scrollTop = el.scrollHeight;
  }, [speech.transcript, listening]);

  const ready = speech.transcript.trim().length >= MIN_CHARS && mood !== null && !listening;

  return (
    <section className="capture">
      <motion.h1 initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>{greeting}</motion.h1>
      <p className="lede">What did you dream last night? Catch it before it floats away.</p>

      {speech.mode !== 'unsupported' ? (
        <HoldToTalk status={speech.status} disabled={submitting} onStart={speech.start} onStop={speech.stop} />
      ) : (
        <p className="muted small">Voice isn’t available in this browser, so type your dream below.</p>
      )}

      <label className="field">
        <span className="field-label">
          {listening ? 'Listening…' : speech.status === 'transcribing' ? 'Turning your voice into words…' : 'Your dream'}
        </span>
        <textarea
          ref={textRef}
          className={`transcript${listening ? ' live' : ''}`}
          value={speech.transcript}
          readOnly={listening || speech.status === 'transcribing'}
          onChange={(e) => speech.setTranscript(e.target.value)}
          placeholder="I was in a house made of clouds, and my cat could talk…"
          rows={5}
          maxLength={5000}
        />
      </label>
      {speech.error && <p className="error small" role="alert">{speech.error}</p>}

      <p className="field-label">How did it feel?</p>
      <MoodChips value={mood} onChange={setMood} />

      <p className="field-label">Picture style</p>
      <StyleChips value={style} onChange={setStyle} />

      <button
        className="btn btn-primary btn-wide"
        disabled={!ready || submitting}
        onClick={() => {
          if (!mood) return;
          onSubmit({ transcript: speech.transcript.trim(), mood, style });
        }}
      >
        {submitting ? 'Making your storybook…' : '✨ Make my storybook'}
      </button>
      {!ready && !listening && speech.transcript.trim().length < MIN_CHARS && (
        <p className="muted small hint">Tell me a little more, then pick a mood.</p>
      )}
    </section>
  );
}

export function clearDraft(userId: string) {
  localStorage.removeItem(`dreamjar:draft:${userId}`);
}
