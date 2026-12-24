import { useCallback, useEffect, useRef, useState } from 'react';
import Illo from './Illo';
import {
  CALL_POLL_INTERVAL_MS,
  CALL_RING_TIMEOUT_MS,
  SantaCallError,
  getSantaCallStatus,
  triggerSantaCall,
} from '../game/api';

/**
 * Santa's real phone call. Pressing the button asks the Worker to dial the
 * house through Fish Audio; we then poll the session every 3s:
 *   dial_status null      → ringing (up to 60s)
 *   dial_status answered  → Father Christmas is on the line
 *   status terminal       → call finished
 *   busy / no_answer / failed / timeout → friendly error + retry
 */
type Phase = 'idle' | 'dialing' | 'ringing' | 'connected' | 'ended' | 'error';
type ErrorKind = 'not_configured' | 'busy' | 'no_answer' | 'failed' | 'network';

const TERMINAL = new Set([
  'completed', 'complete', 'ended', 'finished', 'done', 'closed',
  'hangup', 'hung_up', 'cancelled', 'canceled', 'failed', 'error',
]);

const ERROR_TEXT: Record<ErrorKind, string> = {
  not_configured: "Father Christmas's magic telephone isn't switched on yet. Ask a grown-up to help!",
  busy: 'Oh! The phone was busy. Let’s try Father Christmas again.',
  no_answer: 'Nobody picked up the phone in time. Get ready by the phone and try again!',
  failed: 'Oh dear, the line to the North Pole went crackly. Let’s try again.',
  network: 'We couldn’t reach the North Pole just now. Let’s try again.',
};

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function toErrorKind(e: unknown): ErrorKind {
  if (e instanceof SantaCallError) {
    if (e.code === 'not_configured') return 'not_configured';
    if (e.code === 'network') return 'network';
  }
  return 'failed';
}

export default function SantaCall({ kids, onComplete }: { kids: [string, string]; onComplete: () => void }) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [error, setError] = useState<ErrorKind>('failed');
  const [secs, setSecs] = useState(0);
  const busy = useRef(false);
  const completed = useRef(false);
  const startAbort = useRef<AbortController | null>(null);

  const finish = useCallback(() => {
    setPhase('ended');
    if (!completed.current) {
      completed.current = true;
      onComplete();
    }
  }, [onComplete]);

  const fail = (kind: ErrorKind) => {
    setError(kind);
    setPhase('error');
  };

  const call = async (force: boolean) => {
    if (busy.current) return; // no double-dial while a request is in flight
    busy.current = true;
    setPhase('dialing');
    setSecs(0);
    setSessionId(null);
    const ctrl = new AbortController();
    startAbort.current = ctrl;
    try {
      const r = await triggerSantaCall({ force, signal: ctrl.signal });
      setSessionId(r.session_id);
      setPhase('ringing');
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') fail(toErrorKind(e));
    } finally {
      busy.current = false;
    }
  };

  useEffect(() => () => startAbort.current?.abort(), []);

  // Poll the session while it rings / while Father Christmas is talking.
  useEffect(() => {
    if (!sessionId || (phase !== 'ringing' && phase !== 'connected')) return;
    const ctrl = new AbortController();
    const ringStarted = Date.now();
    let inFlight = false;

    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      const s = await getSantaCallStatus(sessionId, ctrl.signal);
      inFlight = false;
      if (ctrl.signal.aborted) return;

      const dial = s?.dial_status ?? null;
      const status = (s?.status || '').toLowerCase();

      if (phase === 'ringing') {
        if (dial === 'answered') return setPhase('connected');
        if (dial === 'busy') return fail('busy');
        if (dial === 'no_answer') return fail('no_answer');
        if (dial === 'failed' || (dial == null && TERMINAL.has(status))) return fail('failed');
        if (Date.now() - ringStarted >= CALL_RING_TIMEOUT_MS) return fail('no_answer');
      } else if (TERMINAL.has(status)) {
        finish();
      }
    };

    void tick();
    const t = window.setInterval(tick, CALL_POLL_INTERVAL_MS);
    return () => {
      ctrl.abort();
      window.clearInterval(t);
    };
  }, [sessionId, phase, finish]);

  useEffect(() => {
    if (phase !== 'connected') return;
    const t = window.setInterval(() => setSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [phase]);

  const ringingLook = phase === 'idle' || phase === 'dialing' || phase === 'ringing';
  const phoneClass = ringingLook ? 'ringing' : phase === 'connected' ? 'connected' : 'ended';

  return (
    <section className="panel call" data-call={phase}>
      <h1>
        {phase === 'idle' && 'Call Father Christmas!'}
        {phase === 'dialing' && 'Calling the North Pole…'}
        {phase === 'ringing' && 'Ring ring!'}
        {phase === 'connected' && 'Father Christmas is on the line!'}
        {phase === 'ended' && 'You saved Christmas!'}
        {phase === 'error' && 'Hmm, the call didn’t work'}
      </h1>

      <div className={`phone phone--${phoneClass}`}>
        <div className="phone__caller">
          <Illo
            name="santa-phone.png"
            alt="Santa laughing into a red telephone by the fire, his list on his lap"
            className="phone__art"
            ratio="3 / 2"
            eager
          />
          <p className="phone__who">Father Christmas</p>
          <p className="phone__status" aria-live="polite">
            {phase === 'idle' && 'North Pole, waiting by the phone'}
            {phase === 'dialing' && 'Dialling…'}
            {phase === 'ringing' && 'Ringing…'}
            {phase === 'connected' && clock(secs)}
            {phase === 'ended' && `Call finished${secs ? ` · ${clock(secs)}` : ''}`}
            {phase === 'error' && 'Not connected'}
          </p>
        </div>

        <p className="phone__speech" aria-live="polite">
          {phase === 'idle' && `${kids[0]} and ${kids[1]}, press the button and Father Christmas will ring your phone!`}
          {phase === 'dialing' && 'Connecting to the North Pole…'}
          {phase === 'ringing' && 'Ringing the phone now — pick up to talk to Father Christmas!'}
          {phase === 'connected' && `Say hello to Father Christmas, ${kids[0]} and ${kids[1]}!`}
          {phase === 'ended' && 'Call finished. Ho ho ho — Merry Christmas!'}
          {phase === 'error' && ERROR_TEXT[error]}
        </p>

        <div className="phone__keys" style={{ flexWrap: 'wrap', gap: 12 }}>
          {(phase === 'idle' || phase === 'dialing') && (
            <button
              className="btn btn--answer btn--big"
              onClick={() => call(false)}
              disabled={phase === 'dialing'}
              aria-busy={phase === 'dialing'}
            >
              {phase === 'dialing' ? 'Calling…' : 'Call Father Christmas'}
            </button>
          )}
          {phase === 'ringing' && (
            <button className="btn btn--answer btn--big" disabled aria-busy>
              Ringing…
            </button>
          )}
          {phase === 'connected' && (
            <button className="btn btn--hangup btn--big" onClick={finish}>
              We’ve said goodbye
            </button>
          )}
          {phase === 'ended' && (
            <button className="btn btn--ghost" onClick={() => call(true)}>
              Call Father Christmas again
            </button>
          )}
          {phase === 'error' && (
            <>
              <button className="btn btn--answer btn--big" onClick={() => call(true)}>
                Try again
              </button>
              <button className="btn btn--ghost" onClick={finish}>
                Carry on without the call
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
