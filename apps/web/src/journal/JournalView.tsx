import { motion } from 'framer-motion';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { MOOD_META } from '../capture/MoodChips';
import type { JournalEntry } from '../lib/dreams';
import { currentStreak, moodSummary, weekDays } from './stats';
import { MOODS } from '@dreamjar/shared';
import { PrivacyNotice } from '../components/PrivacyNotice';

const MOOD_LINE = {
  happy: 'Lots of happy dreams lately ☀️',
  weird: 'Your dreams have been delightfully weird 🌀',
  scary: 'A few spooky nights. You were brave in all of them 👻',
  calm: 'Calm, gentle dreams lately 🌙',
} as const;

export function JournalView({
  entries,
  covers,
  canCreateToday,
  onDelete,
}: {
  entries: JournalEntry[];
  covers: Record<string, string>;
  canCreateToday: boolean;
  onDelete: (id: string) => Promise<void>;
}) {
  const dates = useMemo(() => entries.map((e) => e.dream_date), [entries]);
  const streak = currentStreak(dates);
  const week = weekDays(dates);
  const moods = moodSummary(entries);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  return (
    <section className="journal">
      <h1>Dream journal</h1>

      <div className="card streak-card">
        <div className="streak-top">
          <span className="streak-num">{streak}</span>
          <span className="muted">{streak === 1 ? 'night in a row' : 'nights in a row'}</span>
        </div>
        <div className="week" aria-label="This week">
          {week.map((d) => (
            <div key={d.date} className={`day${d.has ? ' has' : ''}${d.isToday ? ' today' : ''}${d.future ? ' future' : ''}`} title={d.date}>
              <span className="moon" aria-hidden="true">{d.has ? '🌙' : ''}</span>
              <span className="day-label">{d.label}</span>
            </div>
          ))}
        </div>
      </div>

      {moods.total > 0 && (
        <div className="card mood-card">
          <p className="mood-line">{moods.top ? MOOD_LINE[moods.top] : ''}</p>
          <div className="mood-bar" aria-label="Moods in the last 30 days">
            {MOODS.filter((m) => moods.counts[m]).map((m) => (
              <span key={m} className={`seg seg-${m}`} style={{ flex: moods.counts[m] }} title={`${MOOD_META[m].label}: ${moods.counts[m]}`} />
            ))}
          </div>
          <div className="mood-legend">
            {MOODS.map((m) => (
              <span key={m}>
                <i className={`seg-dot seg-${m}`} /> {MOOD_META[m].label} {moods.counts[m]}
              </span>
            ))}
          </div>
          <p className="muted small">Last 30 days</p>
        </div>
      )}

      {canCreateToday && (
        <Link to="/" className="btn btn-primary btn-wide">🎙️ Catch today’s dream</Link>
      )}

      {entries.length === 0 ? (
        <p className="lede empty">Your jar is empty. Tomorrow morning, tell me what you dreamed!</p>
      ) : (
        <ul className="dream-list">
          {entries.map((e, i) => (
            <motion.li key={e.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.04 }}>
              <Link to={`/dream/${e.id}`} className="dream-item">
                <span className="cover">{covers[e.id] ? <img src={covers[e.id]} alt="" /> : <span className="tile-shimmer" />}</span>
                <span className="dream-meta">
                  <span className="dream-title">{e.title ?? 'Untitled dream'}</span>
                  <span className="muted small">
                    {new Date(`${e.dream_date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}
                    {' · '}
                    {MOOD_META[e.mood].emoji} {MOOD_META[e.mood].label}
                    {e.status !== 'ready' && ' · still painting'}
                  </span>
                </span>
              </Link>
              {confirming === e.id ? (
                <span className="confirm">
                  <button className="btn btn-ghost btn-sm" onClick={() => setConfirming(null)}>Keep</button>
                  <button
                    className="btn btn-danger btn-sm"
                    disabled={deleting === e.id}
                    onClick={async () => {
                      setDeleting(e.id);
                      try {
                        await onDelete(e.id);
                      } finally {
                        setDeleting(null);
                        setConfirming(null);
                      }
                    }}
                  >
                    {deleting === e.id ? 'Deleting…' : 'Delete forever'}
                  </button>
                </span>
              ) : (
                <button className="icon-btn small" aria-label={`Delete ${e.title ?? 'dream'}`} onClick={() => setConfirming(e.id)}>
                  🗑
                </button>
              )}
            </motion.li>
          ))}
        </ul>
      )}
      <PrivacyNotice />
    </section>
  );
}
