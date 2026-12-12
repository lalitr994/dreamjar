import { useEffect, useRef, useState } from 'react';
import {
  canvasToBlob,
  drawCard,
  drawVideoFrame,
  VIDEO_SECONDS,
  drawFilmFrame,
  filmSeconds,
  ensureFonts,
  loadImage,
  pickVideoMime,
  recordVideo,
  shareOrDownload,
  type ShareAssets,
} from './render';

export interface ShareInput {
  title: string;
  dateLabel: string;
  moodLabel: string;
  pages: { text: string; url: string | null }[];
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'dream';

/** Share screen: live 9:16 card preview, "hide dream text", cover picker, PNG, dream film and 10s clip export. */
export function ShareView({ input, onBack }: { input: ShareInput; onBack: () => void }) {
  const cardRef = useRef<HTMLCanvasElement>(null);
  const videoCanvas = useRef<HTMLCanvasElement>(null);
  const [assets, setAssets] = useState<ShareAssets | null>(null);
  const [hideText, setHideText] = useState(false);
  const [cover, setCover] = useState(0);
  const [recordingSeconds, setRecordingSeconds] = useState(10);
  const [progress, setProgress] = useState<number | null>(null);
  const [video, setVideo] = useState<{ url: string; blob: Blob } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const canVideo = !!pickVideoMime();

  useEffect(() => {
    let alive = true;
    (async () => {
      await ensureFonts();
      const images = await Promise.all(input.pages.map((p) => (p.url ? loadImage(p.url).catch(() => null) : Promise.resolve(null))));
      if (alive)
        setAssets({
          title: input.title,
          dateLabel: input.dateLabel,
          moodLabel: input.moodLabel,
          pages: input.pages.map((p, i) => ({ text: p.text, image: images[i] })),
        });
    })();
    return () => {
      alive = false;
    };
  }, [input]);

  useEffect(() => {
    const ctx = cardRef.current?.getContext('2d');
    if (ctx && assets) drawCard(ctx, assets, { hideText, coverIndex: cover });
  }, [assets, hideText, cover]);

  // Options changed -> the old video no longer matches.
  useEffect(() => {
    setVideo((v) => {
      if (v) URL.revokeObjectURL(v.url);
      return null;
    });
  }, [hideText, cover]);

  const saveCard = async () => {
    if (!cardRef.current) return;
    setMsg(null);
    try {
      const blob = await canvasToBlob(cardRef.current);
      const how = await shareOrDownload(blob, `${slug(input.title)}-card.png`, input.title);
      setMsg(how === 'downloaded' ? 'Story card saved to your downloads.' : null);
    } catch (e) {
      setMsg((e as Error).message);
    }
  };

  const makeVideo = async (kind: 'short' | 'film') => {
    if (!videoCanvas.current || !assets) return;
    setMsg(null);
    setProgress(0);
    const timeline =
      kind === 'film' ? { seconds: filmSeconds(assets.pages.length), draw: drawFilmFrame } : { seconds: VIDEO_SECONDS, draw: drawVideoFrame };
    setRecordingSeconds(Math.round(timeline.seconds));
    try {
      const blob = await recordVideo(videoCanvas.current, assets, { hideText, coverIndex: cover }, setProgress, timeline);
      setVideo({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setProgress(null);
    }
  };

  const saveVideo = async () => {
    if (!video) return;
    const ext = video.blob.type.includes('mp4') ? 'mp4' : 'webm';
    const how = await shareOrDownload(video.blob, `${slug(input.title)}.${ext}`, input.title);
    setMsg(how === 'downloaded' ? 'Video saved to your downloads.' : null);
  };

  return (
    <section className="share">
      <h1>Share your dream</h1>
      <p className="muted small">Made on your device. Nothing is posted unless you share it.</p>

      <div className="share-stage">
        {video ? (
          <video src={video.url} className="share-preview" autoPlay loop muted playsInline controls />
        ) : (
          <canvas ref={cardRef} width={1080} height={1920} className="share-preview" aria-label="Story card preview" />
        )}
        {progress !== null && (
          <div className="share-recording">
            <span className="spinner light" /> Recording… {Math.round(progress * recordingSeconds)}s / {recordingSeconds}s
          </div>
        )}
      </div>
      {/* Off-screen recorder canvas (720x1280 keeps files small) */}
      <canvas ref={videoCanvas} width={720} height={1280} className="offscreen" aria-hidden="true" />

      <label className="toggle">
        <input type="checkbox" checked={hideText} onChange={(e) => setHideText(e.target.checked)} />
        <span className="toggle-track"><span className="toggle-thumb" /></span>
        Hide dream text
      </label>

      {input.pages.length > 1 && (
        <div className="cover-pick" role="radiogroup" aria-label="Card picture">
          {input.pages.map((p, i) => (
            <button
              key={i}
              role="radio"
              aria-checked={cover === i}
              className={`cover-thumb${cover === i ? ' on' : ''}`}
              onClick={() => setCover(i)}
              aria-label={`Use scene ${i + 1}`}
            >
              {p.url ? <img src={p.url} alt="" /> : i + 1}
            </button>
          ))}
        </div>
      )}

      <div className="share-actions">
        {video ? (
          <>
            <button className="btn btn-primary" onClick={saveVideo}>⬇︎ Save / share video</button>
            <button className="btn btn-soft" onClick={() => setVideo(null)}>Back to card</button>
          </>
        ) : (
          <>
            <button className="btn btn-primary" onClick={saveCard} disabled={!assets}>🖼️ Save story card</button>
            {canVideo && (
              <>
                <button className="btn btn-soft" onClick={() => makeVideo('film')} disabled={!assets || progress !== null}>
                  🎬 Make dream film
                </button>
                <button className="btn btn-ghost" onClick={() => makeVideo('short')} disabled={!assets || progress !== null}>
                  Quick 10s clip
                </button>
              </>
            )}
          </>
        )}
        <button className="btn btn-ghost" onClick={onBack}>Back to the story</button>
      </div>
      {msg && <p className="muted small" role="status">{msg}</p>}
    </section>
  );
}
