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

/* ------------------------------------------------------------------------- */
/* Santa phone call — the Worker dials the house via Fish Audio's agent API.  */
/* ------------------------------------------------------------------------- */

export const SANTA_CALL_URL = 'https://santa-rescue-api.roryquarrier.workers.dev/api/santa-call';

/** Poll every 3s; give the phone 60s to be answered. */
export const CALL_POLL_INTERVAL_MS = 3000;
export const CALL_RING_TIMEOUT_MS = 60_000;

export type DialStatus = 'answered' | 'busy' | 'no_answer' | 'failed' | null;

export interface SantaCallStart {
  session_id: string;
  status: string;
  reused?: boolean;
}

export interface SantaCallStatus {
  dial_status: DialStatus | string;
  status: string | null;
}

export class SantaCallError extends Error {
  code: string;
  httpStatus: number;
  constructor(code: string, httpStatus = 0) {
    super(`santa-call failed: ${code}`);
    this.code = code;
    this.httpStatus = httpStatus;
  }
}

/** Places the call. `force` bypasses the Worker's 90s double-dial guard (use on retry). */
export async function triggerSantaCall(opts: { force?: boolean; signal?: AbortSignal } = {}): Promise<SantaCallStart> {
  let res: Response;
  try {
    res = await fetch(SANTA_CALL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force: opts.force === true }),
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error)?.name === 'AbortError') throw e;
    throw new SantaCallError('network');
  }
  const data = (await res.json().catch(() => ({}))) as Partial<SantaCallStart> & { ok?: boolean; error?: string };
  if (!res.ok || !data.ok || !data.session_id) throw new SantaCallError(data.error || 'unknown', res.status);
  return { session_id: data.session_id, status: data.status || 'queued', reused: data.reused };
}

/** Returns null on a transient network/parse error so the poller just tries again. */
export async function getSantaCallStatus(sessionId: string, signal?: AbortSignal): Promise<SantaCallStatus | null> {
  try {
    const res = await fetch(`${SANTA_CALL_URL}/${encodeURIComponent(sessionId)}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<SantaCallStatus>;
    return { dial_status: data.dial_status ?? null, status: data.status ?? null };
  } catch {
    return null;
  }
}
