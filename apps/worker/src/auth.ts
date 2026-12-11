import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import type { Env } from './env';
import { HttpError } from './http';

export interface AuthUser {
  id: string;
  email: string | null;
}

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

/**
 * Verifies the Supabase access token sent as `Authorization: Bearer <jwt>`.
 * New Supabase projects sign with asymmetric keys (JWKS); legacy projects use
 * an HS256 shared secret - set SUPABASE_JWT_SECRET only in that case.
 */
export async function requireUser(req: Request, env: Env): Promise<AuthUser> {
  const header = req.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw new HttpError(401, 'Sign in required', 'unauthenticated');

  const issuer = `${env.SUPABASE_URL}/auth/v1`;
  let payload: JWTPayload;
  try {
    if (env.SUPABASE_JWT_SECRET) {
      const key = new TextEncoder().encode(env.SUPABASE_JWT_SECRET);
      ({ payload } = await jwtVerify(token, key, { issuer, audience: 'authenticated' }));
    } else {
      jwks ??= createRemoteJWKSet(new URL(`${issuer}/.well-known/jwks.json`));
      ({ payload } = await jwtVerify(token, jwks, { issuer, audience: 'authenticated' }));
    }
  } catch {
    throw new HttpError(401, 'Session expired, please sign in again', 'unauthenticated');
  }
  if (!payload.sub) throw new HttpError(401, 'Invalid token', 'unauthenticated');
  return { id: payload.sub, email: (payload.email as string | undefined) ?? null };
}

/** Cloudflare Turnstile check - used on the expensive generate endpoints. */
export async function requireTurnstile(req: Request, env: Env): Promise<void> {
  if (!env.TURNSTILE_SECRET_KEY) return; // not configured (local dev)
  const token = req.headers.get('X-Turnstile-Token');
  if (!token) throw new HttpError(403, 'Bot check missing', 'turnstile');
  const form = new FormData();
  form.append('secret', env.TURNSTILE_SECRET_KEY);
  form.append('response', token);
  const ip = req.headers.get('CF-Connecting-IP');
  if (ip) form.append('remoteip', ip);
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: form,
  });
  const out = (await res.json()) as { success: boolean };
  if (!out.success) throw new HttpError(403, 'Bot check failed', 'turnstile');
}
