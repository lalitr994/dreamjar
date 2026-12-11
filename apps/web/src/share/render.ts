/**
 * Canvas renderer for share outputs: a 9:16 story card (PNG) and a 10-second video (MediaRecorder).
 * Everything happens on-device - nothing is uploaded.
 */

export interface ShareAssets {
  title: string;
  dateLabel: string;
  moodLabel: string; // e.g. "🌀 Weird"
  pages: { text: string; image: HTMLImageElement | null }[];
}

export interface ShareOptions {
  hideText: boolean;
  coverIndex: number;
}

const C = { night: '#17142E', night2: '#2E2758', peach: '#F4B393', lavender: '#B8A6F0', text: '#F3EFFC', muted: '#A69FC4' };
const HEAD = (px: number, w = 600) => `${w} ${px}px Fraunces, Georgia, serif`;
const BODY = (px: number, w = 600) => `${w} ${px}px Nunito, system-ui, sans-serif`;

export async function loadImage(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.crossOrigin = 'anonymous'; // Supabase signed URLs send CORS headers; keeps the canvas exportable
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  return img;
}

export async function ensureFonts(): Promise<void> {
  try {
    await Promise.all([document.fonts.load(HEAD(64)), document.fonts.load(BODY(40)), document.fonts.load(BODY(40, 700))]);
  } catch {
    /* fall back to system fonts */
  }
}

// ------------------------------------------------------------------ helpers
function rand(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
}

function background(ctx: CanvasRenderingContext2D, W: number, H: number, t = 0) {
  const g = ctx.createRadialGradient(W / 2, 0, 0, W / 2, H * 0.3, H * 0.9);
  g.addColorStop(0, C.night2);
  g.addColorStop(1, C.night);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const r = rand(42);
  for (let i = 0; i < 90; i++) {
    const x = r() * W;
    const y = r() * H;
    const s = r() * 2.2 + 0.6;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 + i));
    ctx.globalAlpha = (0.25 + r() * 0.5) * tw;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, s * (W / 1080), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

/** Draws an image cover-fitted into a rounded box, with optional zoom/pan (Ken Burns). */
function sceneBox(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | null,
  x: number,
  y: number,
  size: number,
  zoom = 1,
  panX = 0,
  panY = 0,
  alpha = 1,
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRect(ctx, x, y, size, size, size * 0.07);
  ctx.clip();
  if (img) {
    const s = size * zoom;
    ctx.drawImage(img, x + (size - s) / 2 + panX * size, y + (size - s) / 2 + panY * size, s, s);
  } else {
    ctx.fillStyle = C.night2;
    ctx.fillRect(x, y, size, size);
  }
  // soft vignette
  const v = ctx.createRadialGradient(x + size / 2, y + size / 2, size * 0.35, x + size / 2, y + size / 2, size * 0.75);
  v.addColorStop(0, 'rgba(23,20,46,0)');
  v.addColorStop(1, 'rgba(23,20,46,0.55)');
  ctx.fillStyle = v;
  ctx.fillRect(x, y, size, size);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = alpha * 0.35;
  ctx.strokeStyle = C.lavender;
  ctx.lineWidth = Math.max(2, size / 300);
  roundRect(ctx, x, y, size, size, size * 0.07);
  ctx.stroke();
  ctx.restore();
}

export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function centeredLines(ctx: CanvasRenderingContext2D, lines: string[], cx: number, y: number, lh: number) {
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lh));
}

function footer(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const u = W / 1080;
  ctx.textAlign = 'center';
  ctx.fillStyle = C.lavender;
  ctx.font = HEAD(40 * u);
  ctx.fillText('Dreamjar', W / 2, H - 110 * u);
  ctx.fillStyle = C.muted;
  ctx.font = BODY(28 * u, 400);
  ctx.fillText('a little storybook of last night’s dream', W / 2, H - 66 * u);
}

function heading(ctx: CanvasRenderingContext2D, a: ShareAssets, o: ShareOptions, W: number, top: number, alpha = 1) {
  const u = W / 1080;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.fillStyle = C.muted;
  ctx.font = BODY(32 * u, 700);
  ctx.fillText(`${a.dateLabel}  ·  ${a.moodLabel}`, W / 2, top);
  ctx.fillStyle = C.peach;
  ctx.font = HEAD(76 * u);
  const title = o.hideText ? 'Last night’s dream' : a.title;
  const lines = wrapText(ctx, title, W - 160 * u).slice(0, 2);
  centeredLines(ctx, lines, W / 2, top + 100 * u, 88 * u);
  ctx.restore();
  return top + 100 * u + (lines.length - 1) * 88 * u;
}

// ---------------------------------------------------------------- story card
export function drawCard(ctx: CanvasRenderingContext2D, a: ShareAssets, o: ShareOptions) {
  const { width: W, height: H } = ctx.canvas;
  const u = W / 1080;
  background(ctx, W, H);
  const afterTitle = heading(ctx, a, o, W, 190 * u);
  const size = W - 140 * u;
  const imgY = afterTitle + 70 * u;
  const page = a.pages[Math.min(o.coverIndex, a.pages.length - 1)];
  sceneBox(ctx, page?.image ?? null, 70 * u, imgY, size, 1.04);
  if (!o.hideText && page) {
    ctx.textAlign = 'center';
    ctx.fillStyle = C.text;
    ctx.font = BODY(42 * u, 600);
    const lines = wrapText(ctx, page.text, W - 180 * u).slice(0, 5);
    centeredLines(ctx, lines, W / 2, imgY + size + 100 * u, 60 * u);
  }
  footer(ctx, W, H);
}

// --------------------------------------------------------------- video frames
export const VIDEO_SECONDS = 10;
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

/**
 * 10s timeline: title (0-1.2s) then the pages share the rest; each page zooms/pans
 * slowly and crossfades into the next, with typewriter text unless hidden.
 */
export function drawVideoFrame(ctx: CanvasRenderingContext2D, a: ShareAssets, o: ShareOptions, t: number) {
  const { width: W, height: H } = ctx.canvas;
  const u = W / 1080;
  background(ctx, W, H, t);
  const intro = 1.2;
  const n = Math.max(1, a.pages.length);
  const per = (VIDEO_SECONDS - intro) / n;
  const fade = 0.5;

  const afterTitle = heading(ctx, a, o, W, 190 * u, Math.min(1, t / 0.6));
  const size = W - 140 * u;
  const imgY = afterTitle + 70 * u;

  const local = Math.max(0, t - intro);
  const idx = Math.min(n - 1, Math.floor(local / per));
  const pt = local - idx * per; // time within page
  const presets = [
    [1.05, 1.2, 0.02, -0.02, 0.02, -0.02],
    [1.2, 1.06, -0.03, 0.02, 0, -0.02],
    [1.06, 1.22, -0.02, 0.02, -0.02, 0.03],
    [1.18, 1.05, 0.03, -0.02, -0.02, 0.02],
  ];
  const drawPage = (i: number, time: number, alpha: number) => {
    const [z0, z1, x0, x1, y0, y1] = presets[i % presets.length];
    const k = ease(Math.min(1, Math.max(0, time / (per + fade))));
    sceneBox(ctx, a.pages[i]?.image ?? null, 70 * u, imgY, size, z0 + (z1 - z0) * k, x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, alpha);
  };

  const appear = t < intro ? Math.max(0, (t - 0.3) / (intro - 0.3)) : 1;
  drawPage(idx, pt, appear);
  if (idx < n - 1 && pt > per - fade) drawPage(idx + 1, pt - per, (pt - (per - fade)) / fade);

  if (!o.hideText && t >= intro && a.pages[idx]) {
    const text = a.pages[idx].text;
    const chars = Math.floor(Math.min(1, pt / (per * 0.75)) * text.length);
    ctx.textAlign = 'center';
    ctx.fillStyle = C.text;
    ctx.font = BODY(42 * u, 600);
    const all = wrapText(ctx, text, W - 180 * u).slice(0, 5);
    let left = chars;
    all.forEach((line, li) => {
      const shown = line.slice(0, Math.max(0, left));
      left -= line.length + 1;
      // draw left-aligned within the centered line's box so letters don't shift while typing
      const full = ctx.measureText(line).width;
      ctx.textAlign = 'left';
      ctx.fillText(shown, W / 2 - full / 2, imgY + size + 100 * u + li * 60 * u);
    });
  }
  footer(ctx, W, H);
}

export function pickVideoMime(): string | null {
  if (typeof MediaRecorder === 'undefined') return null;
  return (
    ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((m) =>
      MediaRecorder.isTypeSupported(m),
    ) ?? null
  );
}

/** Renders the timeline in real time into a MediaRecorder. Resolves with the video blob. */
export async function recordVideo(
  canvas: HTMLCanvasElement,
  a: ShareAssets,
  o: ShareOptions,
  onProgress: (p: number) => void,
): Promise<Blob> {
  const mime = pickVideoMime();
  if (!mime || !canvas.captureStream) throw new Error('Video export isn’t supported in this browser. Try the story card instead.');
  const ctx = canvas.getContext('2d')!;
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((resolve) => (rec.onstop = () => resolve(new Blob(chunks, { type: mime.split(';')[0] }))));

  drawVideoFrame(ctx, a, o, 0);
  rec.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const frame = () => {
      const t = (performance.now() - start) / 1000;
      drawVideoFrame(ctx, a, o, Math.min(t, VIDEO_SECONDS));
      onProgress(Math.min(1, t / VIDEO_SECONDS));
      // Recorder starts a few frames late; hold the last frame briefly so the file is a full 10s.
      if (t < VIDEO_SECONDS + 0.5) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
  rec.stop();
  stream.getTracks().forEach((tr) => tr.stop());
  return done;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Export failed'))), 'image/png'));
}

/** Native share sheet when available (mobile), otherwise a download. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
