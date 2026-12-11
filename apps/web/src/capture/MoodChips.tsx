import { MOODS, type Mood } from '@dreamjar/shared';

export const MOOD_META: Record<Mood, { label: string; emoji: string }> = {
  happy: { label: 'Happy', emoji: '😊' },
  weird: { label: 'Weird', emoji: '🌀' },
  scary: { label: 'Scary', emoji: '👻' },
  calm: { label: 'Calm', emoji: '🌙' },
};

export function MoodChips({ value, onChange }: { value: Mood | null; onChange: (m: Mood) => void }) {
  return (
    <div className="chips" role="radiogroup" aria-label="How did the dream feel?">
      {MOODS.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={value === m}
          className={`chip chip-${m}${value === m ? ' selected' : ''}`}
          onClick={() => onChange(m)}
        >
          <span aria-hidden="true">{MOOD_META[m].emoji}</span> {MOOD_META[m].label}
        </button>
      ))}
    </div>
  );
}
