import type { DreamWithPages } from '@dreamjar/shared';
import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Storybook } from '../storybook/Storybook';
import { fetchDream } from '../lib/dreams';
import { GeneratingView } from './GeneratingView';
import { usePainter } from './usePainter';

/** /dream/:id - finishes painting if needed, then shows the dream (storybook view comes next). */
export function DreamScreen() {
  const { id = '' } = useParams();
  const location = useLocation();
  const [data, setData] = useState<DreamWithPages | null>((location.state as DreamWithPages | null) ?? null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (data?.dream.id === id) return;
    fetchDream(id)
      .then((d) => (d ? setData(d) : setMissing(true)))
      .catch(() => setMissing(true));
  }, [id, data]);

  if (missing)
    return (
      <section className="center grow">
        <p className="lede">This dream floated away (or isn’t yours).</p>
        <Link className="btn btn-primary" to="/">Back home</Link>
      </section>
    );
  if (!data) return <section className="center grow"><p className="muted">Opening the jar…</p></section>;
  return <Painter key={id} data={data} />;
}

function Painter({ data }: { data: DreamWithPages }) {
  const navigate = useNavigate();
  const { pages, status, retry, redraw, fix } = usePainter(data.dream.id, data.pages, data.dream.status);
  const [reading, setReading] = useState(data.dream.status === 'ready');

  // When the last scene finishes painting, linger a moment on the "ready" state, then open the book.
  useEffect(() => {
    if (status !== 'ready' || reading) return;
    const t = setTimeout(() => setReading(true), 1400);
    return () => clearTimeout(t);
  }, [status, reading]);

  if (!reading)
    return <GeneratingView title={data.dream.title ?? 'Your dream'} pages={pages} onRetry={retry} />;

  return (
    <Storybook
      title={data.dream.title ?? 'Your dream'}
      pages={pages}
      onRedraw={redraw}
      onFix={fix}
      onShare={() => navigate(`/dream/${data.dream.id}/share`)}
      onDone={() => navigate('/journal')}
    />
  );
}
