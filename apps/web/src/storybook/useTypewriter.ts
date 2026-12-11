import { useEffect, useState } from 'react';

const reduceMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Reveals `text` a few characters at a time. `skip()` shows it all at once. */
export function useTypewriter(text: string, msPerChar = 32, startDelay = 400) {
  const [count, setCount] = useState(() => (reduceMotion() ? text.length : 0));

  useEffect(() => {
    if (reduceMotion()) {
      setCount(text.length);
      return;
    }
    setCount(0);
    let i = 0;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i += 1;
      setCount(i);
      if (i < text.length) {
        // Small pause after punctuation feels like reading aloud.
        const ch = text[i - 1];
        timer = setTimeout(tick, /[.!?]/.test(ch) ? msPerChar * 10 : /[,;:]/.test(ch) ? msPerChar * 5 : msPerChar);
      }
    };
    timer = setTimeout(tick, startDelay);
    return () => clearTimeout(timer);
  }, [text, msPerChar, startDelay]);

  return { shown: text.slice(0, count), done: count >= text.length, skip: () => setCount(text.length) };
}
