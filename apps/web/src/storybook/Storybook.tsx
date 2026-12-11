import { LIMITS } from '@dreamjar/shared';
import { AnimatePresence, motion, type PanInfo, type Variants } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import type { PaintedPage } from '../generate/usePainter';
import { FixSheet } from './FixSheet';
import { useNarration } from './useNarration';
import { useTypewriter } from './useTypewriter';

/** Slow zoom/pan ("Ken Burns") presets, one per page so every scene moves differently. */
const KEN_BURNS = [
  { from: { scale: 1.06, x: '2%', y: '2%' }, to: { scale: 1.24, x: '-3%', y: '-3%' } },
  { from: { scale: 1.22, x: '-3%', y: '0%' }, to: { scale: 1.08, x: '3%', y: '-2%' } },
  { from: { scale: 1.08, x: '-2%', y: '-3%' }, to: { scale: 1.26, x: '2%', y: '3%' } },
  { from: { scale: 1.2, x: '3%', y: '-2%' }, to: { scale: 1.06, x: '-2%', y: '2%' } },
];
const reduceMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export interface StorybookProps {
  title: string;
  pages: PaintedPage[];
  onRedraw: (pageNo: number) => void;
  /** Returns an info message to show (e.g. "text updated, no redraws left"), or throws. */
  onFix: (pageNo: number, note: string) => Promise<string | null>;
  onShare: () => void;
  onDone: () => void;
}

export function Storybook({ title, pages, onRedraw, onFix, onShare, onDone }: StorybookProps) {
  const [index, setIndex] = useState(0); // pages.length = "The End"
  const [dir, setDir] = useState(1);
  const [fixing, setFixing] = useState(false);
  const narration = useNarration();
  const atEnd = index >= pages.length;
  const page = pages[Math.min(index, pages.length - 1)];

  const go = useCallback(
    (to: number) => {
      const next = Math.max(0, Math.min(pages.length, to));
      setDir(next >= index ? 1 : -1);
      setIndex(next);
    },
    [index, pages.length],
  );

  // "Read to me": narrate the current page, then turn the page automatically.
  useEffect(() => {
    if (!narration.playing) return;
    if (atEnd) {
      narration.stop();
      return;
    }
    narration.speak(page.text, () => {
      setTimeout(() => go(index + 1), 900);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [narration.playing, index, page?.text]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (fixing || (e.target as HTMLElement).tagName === 'TEXTAREA') return;
      if (e.key === 'ArrowRight') go(index + 1);
      if (e.key === 'ArrowLeft') go(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, index, fixing]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60 || info.velocity.x < -400) go(index + 1);
    else if (info.offset.x > 60 || info.velocity.x > 400) go(index - 1);
  };

  const togglePlay = () => {
    if (narration.playing) narration.stop();
    else {
      if (atEnd) go(0);
      narration.setPlaying(true);
    }
  };

  return (
    <section className="book" aria-roledescription="storybook">
      <header className="book-head">
        <h2 className="book-title">{title}</h2>
        <div className="dots" aria-hidden="true">
          {pages.map((p, i) => (
            <span key={p.page_no} className={i === index ? 'on' : i < index ? 'past' : ''} />
          ))}
        </div>
      </header>

      <div className="book-stage">
        <AnimatePresence mode="popLayout" custom={dir} initial={false}>
          {atEnd ? (
            <motion.div
              key="end"
              className="book-page the-end"
              custom={dir}
              variants={pageVariants}
              initial="enter"
              animate="center"
              exit="exit"
            >
              <p className="the-end-title">The End</p>
              <p className="muted">Sweet dreams, and see you tomorrow night.</p>
              <div className="the-end-actions">
                <button className="btn btn-primary" onClick={onShare}>Share this dream</button>
                <button className="btn btn-soft" onClick={() => go(0)}>Read again</button>
                <button className="btn btn-ghost" onClick={onDone}>Go to my journal</button>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={page.page_no}
              className="book-page"
              custom={dir}
              variants={pageVariants}
              initial="enter"
              animate="center"
              exit="exit"
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.25}
              onDragEnd={onDragEnd}
            >
              <Scene page={page} index={index} />
              <PageText key={`${page.page_no}-${page.text}`} text={page.text} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <nav className="book-controls" aria-label="Storybook controls">
        <button className="icon-btn" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous page">
          ‹
        </button>
        {narration.supported && (
          <button className="icon-btn play" onClick={togglePlay} aria-label={narration.playing ? 'Pause narration' : 'Read it to me'}>
            {narration.playing ? '❚❚' : '▶'}
          </button>
        )}
        <button className="icon-btn" onClick={() => go(index + 1)} disabled={atEnd} aria-label="Next page">
          ›
        </button>
      </nav>

      {!atEnd && (
        <div className="book-actions">
          <button className="btn btn-soft btn-sm" onClick={() => { narration.stop(); setFixing(true); }} disabled={page.state === 'painting'}>
            ✏️ Fix details
          </button>
          <button
            className="btn btn-soft btn-sm"
            onClick={() => onRedraw(page.page_no)}
            disabled={page.state === 'painting' || page.redraw_count >= LIMITS.redrawsPerPage}
            title={`${LIMITS.redrawsPerPage - page.redraw_count} redraws left`}
          >
            🎨 Redraw scene{' '}
            <span className="muted">({Math.max(0, LIMITS.redrawsPerPage - page.redraw_count)})</span>
          </button>
        </div>
      )}
      {!atEnd && page.state === 'failed' && page.error && <p className="error small center">{page.error}</p>}

      {fixing && !atEnd && (
        <FixSheet
          pageNo={page.page_no}
          text={page.text}
          onClose={() => setFixing(false)}
          onSubmit={(note) => onFix(page.page_no, note)}
        />
      )}
    </section>
  );
}

const pageVariants: Variants = {
  enter: (dir: number) => ({ opacity: 0, x: reduceMotion ? 0 : dir * 60, rotateY: reduceMotion ? 0 : dir * 8 }),
  center: { opacity: 1, x: 0, rotateY: 0, transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const } },
  exit: (dir: number) => ({ opacity: 0, x: reduceMotion ? 0 : dir * -60, rotateY: reduceMotion ? 0 : dir * -8, transition: { duration: 0.4 } }),
};

function Scene({ page, index }: { page: PaintedPage; index: number }) {
  const kb = KEN_BURNS[index % KEN_BURNS.length];
  return (
    <div className="scene">
      {page.url ? (
        <motion.img
          key={page.url}
          src={page.url}
          alt=""
          draggable={false}
          initial={reduceMotion ? false : { ...kb.from, opacity: 0 }}
          animate={reduceMotion ? { opacity: 1 } : { ...kb.to, opacity: 1 }}
          transition={{
            default: { duration: 16, ease: 'linear', repeat: Infinity, repeatType: 'mirror' },
            opacity: { duration: 1.2 },
          }}
        />
      ) : (
        <span className="tile-shimmer" />
      )}
      {page.state === 'painting' && (
        <div className="scene-busy">
          <span className="spinner light" /> Repainting…
        </div>
      )}
      <div className="scene-vignette" />
    </div>
  );
}

function PageText({ text }: { text: string }) {
  const { shown, done, skip } = useTypewriter(text);
  return (
    <p className="page-text" onClick={skip} aria-label={text}>
      <span aria-hidden="true">
        {shown}
        {!done && <span className="caret" />}
        {/* reserve final height to avoid layout jump */}
        <span className="ghost">{text.slice(shown.length)}</span>
      </span>
    </p>
  );
}
