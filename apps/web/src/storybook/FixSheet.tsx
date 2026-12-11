import { motion } from 'framer-motion';
import { useEffect, useRef, useState } from 'react';

/** Bottom sheet: "What should be different?" -> AI rewrites the page and repaints it. */
export function FixSheet({
  pageNo,
  text,
  onClose,
  onSubmit,
}: {
  pageNo: number;
  text: string;
  onClose: () => void;
  onSubmit: (note: string) => Promise<string | null>;
}) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = async () => {
    setBusy(true);
    setErr(null);
    try {
      const info = await onSubmit(note.trim());
      if (info) setMsg(info);
      else onClose();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="sheet-backdrop" onClick={() => !busy && onClose()}>
      <motion.div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="fix-title"
        onClick={(e) => e.stopPropagation()}
        initial={{ y: '100%' }}
        animate={{ y: 0 }}
        transition={{ type: 'spring', stiffness: 260, damping: 30 }}
      >
        <h3 id="fix-title">Fix page {pageNo}</h3>
        <p className="muted small sheet-quote">“{text}”</p>
        {msg ? (
          <>
            <p>{msg}</p>
            <button className="btn btn-primary btn-wide" onClick={onClose}>Done</button>
          </>
        ) : (
          <>
            <label className="field">
              <span className="field-label">What should be different?</span>
              <textarea
                ref={ref}
                className="transcript"
                rows={3}
                maxLength={500}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="My cat was orange, and we were on a boat, not a cloud."
                disabled={busy}
              />
            </label>
            {err && <p className="error small" role="alert">{err}</p>}
            <div className="sheet-actions">
              <button className="btn btn-ghost" onClick={onClose} disabled={busy}>Cancel</button>
              <button className="btn btn-primary" onClick={submit} disabled={busy || note.trim().length < 3}>
                {busy ? 'Rewriting & repainting…' : 'Fix it'}
              </button>
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
