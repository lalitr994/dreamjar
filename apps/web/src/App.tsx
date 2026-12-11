import type { MeResponse } from '@dreamjar/shared';
import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { LoginScreen } from './auth/LoginScreen';
import { useAuth } from './auth/AuthProvider';
import { CaptureScreen, clearDraft, type DreamDraft } from './capture/CaptureScreen';
import { Stars } from './components/Stars';
import { DreamScreen } from './generate/DreamScreen';
import { JournalScreen } from './journal/JournalScreen';
import { ShareScreen } from './share/ShareScreen';
import { DevPreview } from './DevPreview';
import { ApiError, createDream, getMe } from './lib/api';
import { useTurnstile } from './lib/turnstile';

export function App() {
  const { session, loading } = useAuth();
  // Dev-only: preview screens without a Supabase project, e.g. /?preview=capture
  const preview = import.meta.env.DEV ? new URLSearchParams(location.search).get('preview') : null;
  if (preview) return <DevPreview name={preview} />;

  if (loading) return <main className="screen center"><Stars /><p className="muted">Opening the jar…</p></main>;
  if (!session) return <LoginScreen />;
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/dream/:id" element={<DreamScreen />} />
        <Route path="/dream/:id/share" element={<ShareScreen />} />
        <Route path="/journal" element={<JournalScreen />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const { signOut } = useAuth();
  return (
    <main className="screen">
      <Stars />
      <header className="topbar">
        <Link to="/" className="brand">Dreamjar</Link>
        <nav className="topnav">
          <NavLink to="/" end>Today</NavLink>
          <NavLink to="/journal">Journal</NavLink>
          <button className="btn btn-ghost btn-sm" onClick={signOut}>Sign out</button>
        </nav>
      </header>
      {children}
    </main>
  );
}

export function greetingFor(name: string): string {
  const h = new Date().getHours();
  const part = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  return `${part}, ${name}`;
}

function Home() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const turnstile = useTurnstile();
  const [me, setMe] = useState<MeResponse | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const userId = session!.user.id;
  const name = (session?.user.user_metadata.full_name as string | undefined)?.split(' ')[0] ?? 'dreamer';

  useEffect(() => {
    getMe().then(setMe).catch((e: Error) => setErr(`Couldn’t reach the dream server: ${e.message}`));
  }, []);

  const submit = async (draft: DreamDraft) => {
    setSubmitting(true);
    setErr(null);
    try {
      const token = await turnstile.getToken();
      const created = await createDream(draft, token);
      clearDraft(userId);
      navigate(`/dream/${created.dream.id}`, { state: created });
    } catch (e) {
      setErr((e as Error).message);
      if (e instanceof ApiError && e.code === 'already_today') getMe().then(setMe).catch(() => {});
      setSubmitting(false);
    }
  };

  if (me && !me.can_create_today)
    return (
      <section className="center grow">
        <h1>{greetingFor(name)}</h1>
        <p className="lede">You’ve already caught today’s dream. See you tomorrow night! 🌙</p>
        {me.today_dream_id && <Link className="btn btn-primary" to={`/dream/${me.today_dream_id}`}>Open today’s dream</Link>}
        <Link className="btn btn-ghost" to="/journal">See my journal</Link>
      </section>
    );

  return (
    <>
      <CaptureScreen userId={userId} greeting={greetingFor(name)} onSubmit={submit} submitting={submitting} />
      {err && <p className="error small banner" role="alert">{err}</p>}
      <turnstile.Widget />
    </>
  );
}
