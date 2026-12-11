import { motion } from 'framer-motion';
import type { CaptureStatus } from './useSpeechCapture';

interface Props {
  status: CaptureStatus;
  disabled?: boolean;
  onStart: () => void;
  onStop: () => void;
}

/** Big round button: press and hold (mouse, touch, or Space/Enter) to talk. */
export function HoldToTalk({ status, disabled, onStart, onStop }: Props) {
  const listening = status === 'listening';
  const label =
    status === 'transcribing' ? 'Listening back…' : listening ? 'Let go when you’re done' : 'Hold to tell your dream';

  return (
    <div className="talk">
      <div className="talk-ring-wrap">
          {listening &&
            [0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="talk-ring"
                initial={{ scale: 1, opacity: 0.5 }}
                animate={{ scale: 1.9, opacity: 0 }}
                transition={{ duration: 2, repeat: Infinity, delay: i * 0.66, ease: 'easeOut' }}
              />
            ))}
        <motion.button
          type="button"
          className={`talk-btn${listening ? ' on' : ''}`}
          aria-label={label}
          aria-pressed={listening}
          disabled={disabled || status === 'transcribing'}
          animate={{ scale: listening ? 1.08 : 1 }}
          transition={{ type: 'spring', stiffness: 300, damping: 18 }}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            onStart();
          }}
          onPointerUp={onStop}
          onPointerCancel={onStop}
          onLostPointerCapture={onStop}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
              e.preventDefault();
              onStart();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') onStop();
          }}
          onBlur={onStop}
        >
          {status === 'transcribing' ? <span className="spinner" /> : <MicIcon />}
        </motion.button>
      </div>
      <p className="talk-label" aria-live="polite">{label}</p>
    </div>
  );
}

function MicIcon() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}
