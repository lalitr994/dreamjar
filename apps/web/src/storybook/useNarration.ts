import { useCallback, useEffect, useRef, useState } from 'react';

const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Picks a gentle voice for the user's language, preferring natural/female-sounding ones. */
function pickVoice(): SpeechSynthesisVoice | null {
  if (!supported) return null;
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return null;
  const lang = (navigator.language || 'en-US').toLowerCase();
  const base = lang.split('-')[0];
  const sameLang = voices.filter((v) => v.lang.toLowerCase().startsWith(base));
  const pool = sameLang.length ? sameLang : voices;
  const score = (v: SpeechSynthesisVoice) =>
    (v.lang.toLowerCase() === lang ? 4 : 0) +
    (/natural|neural|premium|enhanced/i.test(v.name) ? 3 : 0) +
    (/female|samantha|serena|karen|moira|tessa|aria|jenny|libby|sonia|google uk english female|google us english/i.test(v.name) ? 2 : 0) +
    (v.localService ? 1 : 0);
  return [...pool].sort((a, b) => score(b) - score(a))[0] ?? null;
}

/**
 * Browser speechSynthesis narration (free, offline on most devices).
 * `speak(text, onDone)` reads one page; `playing` reflects the "read to me" mode.
 */
export function useNarration() {
  const [playing, setPlaying] = useState(false);
  const voice = useRef<SpeechSynthesisVoice | null>(null);
  const token = useRef(0); // ignore callbacks from cancelled utterances

  useEffect(() => {
    if (!supported) return;
    const load = () => (voice.current = pickVoice());
    load();
    speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      speechSynthesis.removeEventListener('voiceschanged', load);
      speechSynthesis.cancel();
    };
  }, []);

  const speak = useCallback((text: string, onDone?: () => void) => {
    if (!supported) return;
    const my = ++token.current;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice.current) u.voice = voice.current;
    u.lang = voice.current?.lang ?? navigator.language;
    u.rate = 0.88;
    u.pitch = 1.08;
    u.onend = () => my === token.current && onDone?.();
    u.onerror = () => my === token.current && setPlaying(false);
    // Chrome sometimes drops an utterance queued right after cancel().
    setTimeout(() => my === token.current && speechSynthesis.speak(u), 60);
  }, []);

  const stop = useCallback(() => {
    token.current++;
    if (supported) speechSynthesis.cancel();
    setPlaying(false);
  }, []);

  return { supported, playing, setPlaying, speak, stop };
}
