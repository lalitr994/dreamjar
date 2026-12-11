import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

/**
 * Hold-to-talk speech capture.
 * - Primary: browser Web Speech API (free, on-device or browser vendor), live transcript.
 * - Fallback: MediaRecorder -> Worker /transcribe (Groq Whisper, then Workers AI Whisper).
 * Each hold appends to the transcript, so the user can talk in several bursts.
 */

// Minimal typings - the Web Speech API is not in lib.dom for every TS version.
interface SpeechResult { isFinal: boolean; 0: { transcript: string } }
interface SpeechEvent { results: ArrayLike<SpeechResult> }
interface Recognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;

function getRecognitionCtor(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export type CaptureMode = 'live' | 'recorder' | 'unsupported';
export type CaptureStatus = 'idle' | 'listening' | 'transcribing';

const join = (...parts: string[]) => parts.map((p) => p.trim()).filter(Boolean).join(' ');

export function useSpeechCapture(initialText = '') {
  const [mode] = useState<CaptureMode>(() =>
    getRecognitionCtor() ? 'live' : typeof MediaRecorder !== 'undefined' && navigator.mediaDevices ? 'recorder' : 'unsupported',
  );
  const [status, setStatus] = useState<CaptureStatus>('idle');
  const [committed, setCommitted] = useState(initialText); // text from finished holds
  const [interim, setInterim] = useState(''); // live text of the current hold
  const [error, setError] = useState<string | null>(null);

  const holding = useRef(false);
  const recognition = useRef<Recognition | null>(null);
  const sessionFinal = useRef(''); // finals collected across auto-restarts within one hold
  const segmentFinal = useRef(''); // finals of the current recognition segment
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);

  // ---------------------------------------------------------- Web Speech path
  const startRecognition = useCallback(() => {
    const Ctor = getRecognitionCtor()!;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = navigator.language || 'en-US';
    segmentFinal.current = '';
    rec.onresult = (e) => {
      // Rebuild from the full results list: robust to Android Chrome repeating results.
      let finals = '';
      let live = '';
      for (let i = 0; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finals = join(finals, r[0].transcript);
        else live = join(live, r[0].transcript);
      }
      segmentFinal.current = finals;
      setInterim(join(sessionFinal.current, finals, live));
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        setError('Microphone access is blocked. Allow it in your browser settings, or type your dream instead.');
        holding.current = false;
      } else if (e.error !== 'no-speech' && e.error !== 'aborted') {
        setError(`Speech recognition hiccup (${e.error}). You can keep talking or type.`);
      }
    };
    rec.onend = () => {
      sessionFinal.current = join(sessionFinal.current, segmentFinal.current);
      segmentFinal.current = '';
      if (holding.current) {
        // Browsers end recognition after a pause - restart while the button is still held.
        try {
          startRecognition();
          return;
        } catch {
          /* fall through to finish */
        }
      }
      const heard = sessionFinal.current; // read now: the state updater runs later
      sessionFinal.current = '';
      setCommitted((c) => join(c, heard));
      setInterim('');
      setStatus('idle');
      recognition.current = null;
    };
    recognition.current = rec;
    rec.start();
  }, []);

  // ------------------------------------------------------ MediaRecorder path
  const startRecorder = useCallback(async () => {
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError('Microphone access is blocked. Allow it in your browser settings, or type your dream instead.');
      setStatus('idle');
      return;
    }
    if (!holding.current) {
      // Released before permission resolved.
      stream.current.getTracks().forEach((t) => t.stop());
      setStatus('idle');
      return;
    }
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m));
    const rec = new MediaRecorder(stream.current, mime ? { mimeType: mime } : undefined);
    chunks.current = [];
    rec.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    rec.onstop = async () => {
      stream.current?.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks.current, { type: rec.mimeType || 'audio/webm' });
      if (blob.size < 2000) {
        setStatus('idle');
        return; // too short to be speech
      }
      setStatus('transcribing');
      try {
        const form = new FormData();
        form.append('audio', blob, `dream.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`);
        const { text } = await api<{ text: string }>('/transcribe', { method: 'POST', body: form });
        setCommitted((c) => join(c, text));
      } catch (e) {
        setError((e as Error).message || 'Couldn’t transcribe that. Try again or type it.');
      } finally {
        setStatus('idle');
      }
    };
    recorder.current = rec;
    rec.start(250);
  }, []);

  // ------------------------------------------------------------- public API
  const start = useCallback(() => {
    if (holding.current || status === 'transcribing' || mode === 'unsupported') return;
    setError(null);
    holding.current = true;
    setStatus('listening');
    if (mode === 'live') {
      try {
        startRecognition();
      } catch {
        holding.current = false;
        setStatus('idle');
      }
    } else {
      void startRecorder();
    }
  }, [mode, status, startRecognition, startRecorder]);

  const stop = useCallback(() => {
    if (!holding.current) return;
    holding.current = false;
    if (mode === 'live') recognition.current?.stop();
    else if (recorder.current?.state === 'recording') recorder.current.stop();
    else setStatus((s) => (s === 'listening' ? 'idle' : s));
  }, [mode]);

  // Clean up mic on unmount.
  useEffect(
    () => () => {
      holding.current = false;
      recognition.current?.abort();
      if (recorder.current?.state === 'recording') recorder.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  return {
    mode,
    status,
    /** What to show: committed text plus the live words of the current hold. */
    transcript: status === 'listening' && interim ? join(committed, interim) : committed,
    setTranscript: setCommitted,
    error,
    start,
    stop,
  };
}
