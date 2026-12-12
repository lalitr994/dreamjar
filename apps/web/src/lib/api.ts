import type { CreateDreamRequest, DreamPage, DreamWithPages, FixPageResponse, MeResponse, PageImageResponse } from '@dreamjar/shared';
import { supabase } from './supabase';

const API = (import.meta.env.VITE_API_URL as string) ?? 'http://localhost:8787';

export class ApiError extends Error {
  constructor(public status: number, message: string, public code: string) {
    super(message);
  }
}

/** Calls the Worker with the user's Supabase access token. AI keys never touch the browser. */
export async function api<T>(
  path: string,
  init: RequestInit & { turnstileToken?: string } = {},
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.turnstileToken) headers.set('X-Turnstile-Token', init.turnstileToken);
  if (init.body && !(init.body instanceof FormData) && !(init.body instanceof Blob) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${API}${path}`, { ...init, headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'Request failed', body.code ?? 'error');
  return body as T;
}

export const getMe = () => api<MeResponse>('/me');

export const createDream = (body: CreateDreamRequest, turnstileToken: string) =>
  api<DreamWithPages>('/dreams', { method: 'POST', body: JSON.stringify(body), turnstileToken });

export const paintPage = (dreamId: string, pageNo: number, redraw = false) =>
  api<PageImageResponse>(`/dreams/${dreamId}/pages/${pageNo}/image`, {
    method: 'POST',
    body: JSON.stringify({ redraw }),
  });

export const fixPage = (dreamId: string, pageNo: number, note: string) =>
  api<FixPageResponse>(`/dreams/${dreamId}/pages/${pageNo}/fix`, { method: 'POST', body: JSON.stringify({ note }) });

/** Sends the small re-encoded copy of a page's picture; the Worker swaps it in for the original. */
export const compactPage = (dreamId: string, pageNo: number, image: Blob) =>
  api<{ page: DreamPage }>(`/dreams/${dreamId}/pages/${pageNo}/compact`, {
    method: 'POST',
    body: image,
    headers: { 'Content-Type': image.type },
  });
