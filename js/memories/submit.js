import { MEMORIES } from './config.js';

/**
 * Sends a finished mark to the submission endpoint, and says plainly what
 * happened. Success is only reported once the endpoint confirms that the
 * pull request exists.
 */
// https only, except a local endpoint while developing (wrangler dev).
export const available = () => /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/.test(MEMORIES.ENDPOINT);

export async function submitMark({ first, last, strokes, token }) {
  if (!available()) return { state: 'unavailable' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(MEMORIES.ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ schema: 1, first, last, strokes, consent: true, ...(token ? { token } : {}) }),
      signal: ctrl.signal,
      credentials: 'omit',
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 201 && body.ok) return { state: 'sent' };
    if (res.status === 409) return { state: 'duplicate' };
    if (res.status === 429) return { state: 'busy' };
    if (res.status === 400 || res.status === 403 || res.status === 413 || res.status === 422) return { state: 'invalid', reason: body.error };
    return { state: 'failed' };
  } catch {
    return { state: 'failed' };
  } finally {
    clearTimeout(timer);
  }
}

/** Cloudflare Turnstile, loaded only when someone is about to send a mark. */
let turnstile = null;
export function loadTurnstile() {
  if (!MEMORIES.TURNSTILE_SITE_KEY) return Promise.resolve(null);
  turnstile ??= new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    s.async = true;
    s.onload = () => resolve(window.turnstile ?? null);
    s.onerror = () => resolve(null);
    document.head.appendChild(s);
  });
  return turnstile;
}
