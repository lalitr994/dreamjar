import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { getMe } from '../lib/api';
import { deleteDream, fetchJournal, type JournalEntry } from '../lib/dreams';
import { signedImageUrls } from '../lib/images';
import { JournalView } from './JournalView';

export function JournalScreen() {
  const { session } = useAuth();
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [covers, setCovers] = useState<Record<string, string>>({});
  const [canCreate, setCanCreate] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    getMe().then((m) => setCanCreate(m.can_create_today)).catch(() => {});
    fetchJournal()
      .then(async (list) => {
        setEntries(list);
        const keys = list.map((e) => e.cover_key).filter((k): k is string => !!k);
        const urls = await signedImageUrls(keys).catch(() => ({}) as Record<string, string>);
        setCovers(Object.fromEntries(list.filter((e) => e.cover_key && urls[e.cover_key]).map((e) => [e.id, urls[e.cover_key!]])));
      })
      .catch((e: Error) => setErr(e.message));
  }, []);

  if (err) return <p className="error banner">Couldn’t open your journal: {err}</p>;
  if (!entries) return <section className="center grow"><p className="muted">Opening the jar…</p></section>;
  return (
    <JournalView
      entries={entries}
      covers={covers}
      canCreateToday={canCreate}
      onDelete={async (id) => {
        await deleteDream(session!.user.id, id);
        setEntries((es) => es?.filter((e) => e.id !== id) ?? null);
        getMe().then((m) => setCanCreate(m.can_create_today)).catch(() => {});
      }}
    />
  );
}
