import { AnimatePresence, motion } from 'framer-motion';
import type { PaintedPage } from './usePainter';

const LINES = ['Mixing moonlight paint…', 'Sketching the clouds…', 'Adding a little sparkle…', 'Almost there…'];

/** Shown while scenes are being painted: title, a tile per page that fills in as images arrive. */
export function GeneratingView({ title, pages, onRetry }: { title: string; pages: PaintedPage[]; onRetry: (pageNo: number) => void }) {
  const done = pages.filter((p) => p.state === 'done').length;
  return (
    <section className="generating">
      <motion.h1 initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }}>
        {title}
      </motion.h1>
      <p className="lede" aria-live="polite">
        {done < pages.length ? LINES[Math.min(done, LINES.length - 1)] : 'Your storybook is ready!'}
      </p>
      <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={pages.length} aria-valuenow={done}>
        <motion.div className="progress-fill" animate={{ width: `${(done / Math.max(pages.length, 1)) * 100}%` }} />
      </div>
      <div className="tiles">
        {pages.map((p) => (
          <div key={p.page_no} className={`tile tile-${p.state}`}>
            <AnimatePresence mode="wait">
              {p.url ? (
                <motion.img
                  key="img"
                  src={p.url}
                  alt={`Scene ${p.page_no}`}
                  initial={{ opacity: 0, scale: 1.08 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.9 }}
                />
              ) : p.state === 'failed' ? (
                <motion.button key="retry" className="tile-retry" onClick={() => onRetry(p.page_no)} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                  ↻ Try again
                </motion.button>
              ) : (
                <motion.span key="wait" className="tile-shimmer" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
              )}
            </AnimatePresence>
            <span className="tile-no">{p.page_no}</span>
          </div>
        ))}
      </div>
      {pages.some((p) => p.state === 'failed') && (
        <p className="error small">{pages.find((p) => p.state === 'failed')?.error ?? 'A scene didn’t paint.'}</p>
      )}
    </section>
  );
}
