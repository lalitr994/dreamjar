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
  timeline: { seconds: number; draw: typeof drawVideoFrame } = { seconds: VIDEO_SECONDS, draw: drawVideoFrame },
): Promise<Blob> {
  const { seconds, draw } = timeline;
  const mime = pickVideoMime();
  if (!mime || !canvas.captureStream) throw new Error('Video export isn’t supported in this browser. Try the story card instead.');
  const ctx = canvas.getContext('2d')!;
  const stream = canvas.captureStream(30);
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob>((resolve) => (rec.onstop = () => resolve(new Blob(chunks, { type: mime.split(';')[0] }))));

  draw(ctx, a, o, 0);
  rec.start(250);
  const start = performance.now();
  await new Promise<void>((resolve) => {
    const frame = () => {
      const t = (performance.now() - start) / 1000;
      draw(ctx, a, o, Math.min(t, seconds));
      onProgress(Math.min(1, t / seconds));
      // Recorder starts a few frames late; hold the last frame briefly so the file runs full length.
      if (t < seconds + 0.5) requestAnimationFrame(frame);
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

// ------------------------------------------------------------------ dream film
/**
 * "Dream film": full-screen 9:16, ~5s per page. Each picture fills the frame over a blurred copy of
 * itself; the two layers drift in opposite directions (a cheap parallax depth), with slow zoom,
 * soft crossfades, drifting fog and dust, and subtitle-style text. Title card first, end card last.
 */
const FILM = { intro: 2.2, per: 5, outro: 2.4, fade: 1.1 };
export const filmSeconds = (pages: number) => FILM.intro + Math.max(1, pages) * FILM.per + FILM.outro;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (x: number) => { const k = clamp01(x); return k * k * (3 - 2 * k); };

/** Cover-fit an image into a W x H frame at a given zoom and pan (pan in fractions of the frame). */
function coverDraw(ctx: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number, zoom: number, px: number, py: number) {
  const scale = Math.max(W / img.width, H / img.height) * zoom;
  const w = img.width * scale;
  const h = img.height * scale;
  ctx.drawImage(img, (W - w) / 2 + px * W, (H - h) / 2 + py * H, w, h);
}

function fog(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, strength: number) {
  for (let i = 0; i < 3; i++) {
    const x = ((t * (14 + i * 9) + i * 400) % (W * 1.6)) - W * 0.3;
    const y = H * (0.55 + i * 0.14) + Math.sin(t * 0.4 + i) * H * 0.02;
    const g = ctx.createRadialGradient(x, y, 0, x, y, W * 0.75);
    g.addColorStop(0, `rgba(220,210,255,${0.10 * strength})`);
    g.addColorStop(1, 'rgba(220,210,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
}

function dust(ctx: CanvasRenderingContext2D, W: number, H: number, t: number) {
  const r = rand(7);
  ctx.fillStyle = '#fff';
  for (let i = 0; i < 46; i++) {
    const sx = r() * W;
    const speed = 8 + r() * 22;
    const y = H - ((r() * H + t * speed) % (H + 40));
    const x = sx + Math.sin(t * 0.6 + i) * 14;
    ctx.globalAlpha = (0.15 + r() * 0.45) * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 3));
    ctx.beginPath();
    ctx.arc(x, y, (0.8 + r() * 1.8) * (W / 1080) * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function letterbox(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const top = ctx.createLinearGradient(0, 0, 0, H * 0.28);
  top.addColorStop(0, 'rgba(10,8,24,0.75)');
  top.addColorStop(1, 'rgba(10,8,24,0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, W, H * 0.28);
  const bottom = ctx.createLinearGradient(0, H * 0.58, 0, H);
  bottom.addColorStop(0, 'rgba(10,8,24,0)');
  bottom.addColorStop(1, 'rgba(10,8,24,0.92)');
  ctx.fillStyle = bottom;
  ctx.fillRect(0, H * 0.58, W, H * 0.42);
}

const MOVES: [number, number, number, number][] = [
  // zoomFrom, zoomTo, panX direction, panY direction
  [1.0, 1.12, 1, -0.4],
  [1.12, 1.0, -1, 0.3],
  [1.02, 1.14, -0.6, 1],
  [1.14, 1.02, 0.8, -0.8],
];

function filmScene(ctx: CanvasRenderingContext2D, img: HTMLImageElement | null, i: number, k: number, alpha: number) {
  const { width: W, height: H } = ctx.canvas;
  if (!img || alpha <= 0) return;
  const [z0, z1, dx, dy] = MOVES[i % MOVES.length];
  const e = smooth(k);
  ctx.save();
  ctx.globalAlpha = alpha;
  // Far layer: blurred and dimmed, drifting against the near layer -> sense of depth.
  ctx.filter = 'blur(28px) brightness(0.55) saturate(1.2)';
  coverDraw(ctx, img, W, H, 1.25, -dx * 0.03 * e, -dy * 0.03 * e);
  ctx.filter = 'none';
  // Near layer: the square picture, as large as the frame width allows, slowly zooming and panning.
  const size = W * 1.0;
  const y = (H - size) / 2 - H * 0.04;
  const zoom = z0 + (z1 - z0) * e;
  ctx.beginPath();
  ctx.rect(0, y, W, size);
  ctx.clip();
  const s = size * zoom;
  ctx.drawImage(img, (W - s) / 2 + dx * 0.025 * W * e, y + (size - s) / 2 + dy * 0.025 * size * e, s, s);
  ctx.restore();
  // Feather the picture's top and bottom edges into the blurred layer.
  ctx.save();
  ctx.globalAlpha = alpha;
  const feather = H * 0.06;
  for (const [y0, dir] of [[y, 1], [y + size, -1]] as const) {
    const g = ctx.createLinearGradient(0, y0, 0, y0 + feather * dir);
    g.addColorStop(0, 'rgba(12,10,28,0.85)');
    g.addColorStop(1, 'rgba(12,10,28,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, Math.min(y0, y0 + feather * dir), W, feather);
  }
  ctx.restore();
}

export function drawFilmFrame(ctx: CanvasRenderingContext2D, a: ShareAssets, o: ShareOptions, t: number) {
  const { width: W, height: H } = ctx.canvas;
  const u = W / 1080;
  const n = Math.max(1, a.pages.length);
  const end = FILM.intro + n * FILM.per;
  ctx.fillStyle = '#0c0a1c';
  ctx.fillRect(0, 0, W, H);

  // Pages: each starts slightly before its slot so crossfades overlap.
  for (let i = 0; i < n; i++) {
    const start = FILM.intro + i * FILM.per - FILM.fade;
    const local = t - start;
    const len = FILM.per + FILM.fade * 2;
    if (local < 0 || local > len) continue;
    const fadeIn = i === 0 ? smooth(local / FILM.fade) : clamp01(local / FILM.fade);
    const fadeOut = i === n - 1 ? 1 - smooth((t - end) / FILM.fade) : clamp01((len - local) / FILM.fade);
    filmScene(ctx, a.pages[i]?.image ?? null, i, local / len, Math.min(fadeIn, fadeOut));
  }

  fog(ctx, W, H, t, 1);
  dust(ctx, W, H, t);
  letterbox(ctx, W, H);

  // Title card, then a small persistent title at the top.
  ctx.textAlign = 'center';
  const titleIn = smooth(t / 0.9) * (1 - smooth((t - FILM.intro + 0.4) / 0.8));
  if (titleIn > 0) {
    ctx.globalAlpha = titleIn;
    ctx.fillStyle = C.text;
    ctx.font = HEAD(96 * u, 600);
    centeredLines(ctx, wrapText(ctx, a.title, W - 160 * u).slice(0, 3), W / 2, H * 0.44, 110 * u);
    ctx.font = BODY(36 * u, 600);
    ctx.fillStyle = C.peach;
    ctx.fillText(`${a.dateLabel}  ·  ${a.moodLabel}`, W / 2, H * 0.44 + 190 * u);
    ctx.globalAlpha = 1;
  }
  const small = clamp01((t - FILM.intro + 0.2) / 0.8) * (1 - smooth((t - end) / 0.8));
  if (small > 0) {
    ctx.globalAlpha = small * 0.9;
    ctx.fillStyle = C.text;
    ctx.font = HEAD(44 * u, 600);
    ctx.fillText(a.title, W / 2, 130 * u);
    ctx.globalAlpha = 1;
  }

  // Subtitles: fade in after the picture settles, out before the next one.
  if (!o.hideText && t >= FILM.intro && t < end) {
    const i = Math.min(n - 1, Math.floor((t - FILM.intro) / FILM.per));
    const local = t - FILM.intro - i * FILM.per;
    const alpha = smooth((local - 0.5) / 0.8) * (1 - smooth((local - FILM.per + 0.9) / 0.6));
    if (alpha > 0 && a.pages[i]) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = C.text;
      ctx.font = BODY(44 * u, 600);
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 12 * u;
      const lines = wrapText(ctx, a.pages[i].text, W - 160 * u).slice(0, 4);
      centeredLines(ctx, lines, W / 2, H - 330 * u + (4 - lines.length) * 30 * u, 62 * u);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }

  // End card.
  const outro = smooth((t - end - 0.2) / 0.9);
  if (outro > 0) {
    ctx.globalAlpha = outro;
    ctx.fillStyle = C.lavender;
    ctx.font = HEAD(64 * u, 600);
    ctx.fillText('Dreamjar', W / 2, H * 0.48);
    ctx.font = BODY(32 * u, 600);
    ctx.fillStyle = C.muted;
    ctx.fillText('catch your dreams before they float away', W / 2, H * 0.48 + 70 * u);
    ctx.globalAlpha = 1;
  }
}
