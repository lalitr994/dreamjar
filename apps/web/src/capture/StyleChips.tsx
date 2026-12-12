import { STYLES, type Style } from '@dreamjar/shared';

export const STYLE_META: Record<Style, { label: string; hint: string }> = {
  cinematic: { label: 'Cinematic', hint: 'Realistic, like a film still' },
  painterly: { label: 'Painterly', hint: 'Oil painting, fine-art' },
  storybook: { label: 'Storybook', hint: 'Soft, cute picture book' },
};

export function StyleChips({ value, onChange }: { value: Style; onChange: (s: Style) => void }) {
  return (
    <div className="style-chips" role="radiogroup" aria-label="Picture style">
      {STYLES.map((s) => (
        <button
          key={s}
          type="button"
          role="radio"
          aria-checked={value === s}
          className={`style-chip style-${s}${value === s ? ' selected' : ''}`}
          onClick={() => onChange(s)}
        >
          <span className="style-name">{STYLE_META[s].label}</span>
          <span className="style-hint">{STYLE_META[s].hint}</span>
        </button>
      ))}
    </div>
  );
}
