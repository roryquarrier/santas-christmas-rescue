/**
 * Ask-parents API — the kids email Mum & Dad, then wait for the grown-ups to
 * confirm (via the link in the email) before Santa's call unlocks.
 *
 * Backend contract (served next to the site, root-relative):
 *   POST /api/ask-parents   body: { kids: [kid1, kid2] }   → 2xx on success
 *   GET  /api/ask-parents                                    → { confirmed: boolean }
 */

/** Absolute Worker URL — GitHub Pages can't serve an API, so the ask-parents
 *  backend runs on Cloudflare Workers (CORS is open on the worker). */
export const ASK_PARENTS_URL = 'https://santa-rescue-api.roryquarrier.workers.dev/api/ask-parents';

/** Poll every 5s, give up after 40 tries (~3⅓ minutes) and offer "check again". */
export const POLL_INTERVAL_MS = 5000;
export const POLL_MAX_TRIES = 40;

export interface AskParentsRequest {
  kids: [string, string];
}

export interface AskParentsStatus {
  confirmed: boolean;
}

export type AskPhase = 'idle' | 'sending' | 'sent' | 'error' | 'confirmed';

export async function sendAskParents(kids: [string, string], signal?: AbortSignal): Promise<void> {
  const body: AskParentsRequest = { kids };
  const res = await fetch(ASK_PARENTS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(`ask-parents POST failed: ${res.status}`);
}

/** Returns true once a grown-up has confirmed. Network or parse errors count as "not yet". */
export async function checkAskParents(signal?: AbortSignal): Promise<boolean> {
  try {
    const res = await fetch(ASK_PARENTS_URL, { method: 'GET', headers: { Accept: 'application/json' }, signal, cache: 'no-store' });
    if (!res.ok) return false;
    const data = (await res.json()) as Partial<AskParentsStatus>;
    return data.confirmed === true;
  } catch {
    return false;
  }
}

/* Local memory of the ask, so a reload doesn't send a second email. */
const KEY = 'santas-rescue.ask-parents.v1';

export function loadAskPhase(): AskPhase {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'sent' || v === 'confirmed' ? v : 'idle';
  } catch {
    return 'idle';
  }
}

export function saveAskPhase(phase: AskPhase) {
  try {
    if (phase === 'sent' || phase === 'confirmed') localStorage.setItem(KEY, phase);
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode — ignore */
  }
}
