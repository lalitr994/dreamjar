import { useCallback, useEffect, useRef } from 'react';

declare global {
  interface Window {
    turnstile?: {
      render(el: HTMLElement, opts: Record<string, unknown>): string;
      reset(id: string): void;
      remove(id: string): void;
    };
  }
}

const SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error('Could not load the bot check'));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/**
 * Cloudflare Turnstile (free). Renders invisibly unless the user needs to interact.
 * `getToken()` waits for a fresh single-use token. Without a site key it resolves to ''.
 */
export function useTurnstile() {
  const container = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | null>(null);
  const token = useRef<string | null>(null);
  const waiters = useRef<((t: string) => void)[]>([]);

  useEffect(() => {
    if (!SITE_KEY) return;
    let cancelled = false;
    loadScript()
      .then(() => {
        if (cancelled || !container.current || !window.turnstile) return;
        widgetId.current = window.turnstile.render(container.current, {
          sitekey: SITE_KEY,
          appearance: 'interaction-only',
          theme: 'dark',
          callback: (t: string) => {
            token.current = t;
            waiters.current.splice(0).forEach((w) => w(t));
          },
          'expired-callback': () => (token.current = null),
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
    };
  }, []);

  const getToken = useCallback(async (): Promise<string> => {
    if (!SITE_KEY) return '';
    const t =
      token.current ??
      (await new Promise<string>((resolve, reject) => {
        waiters.current.push(resolve);
        setTimeout(() => reject(new Error('Bot check timed out - please try again')), 30_000);
      }));
    // Tokens are single-use: get a fresh one ready for the next call.
    token.current = null;
    if (widgetId.current) window.turnstile?.reset(widgetId.current);
    return t;
  }, []);

  const Widget = useCallback(() => <div ref={container} className="turnstile" />, []);
  return { Widget, getToken };
}
