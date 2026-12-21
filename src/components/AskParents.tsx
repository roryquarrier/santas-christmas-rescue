import { useEffect, useRef, useState } from 'react';
import Illo from './Illo';
import {
  POLL_INTERVAL_MS,
  POLL_MAX_TRIES,
  checkAskParents,
  loadAskPhase,
  saveAskPhase,
  sendAskParents,
  type AskPhase,
} from '../game/api';

/**
 * The kids email Mum & Dad; once a grown-up confirms, Santa's call unlocks.
 * idle → sending → sent (polling) → confirmed, with error → retry.
 */
export default function AskParents({ kids, onAnswer }: { kids: [string, string]; onAnswer: () => void }) {
  const [phase, setPhase] = useState<AskPhase>(() => loadAskPhase());
  const [tries, setTries] = useState(0);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);

  const send = async () => {
    abort.current?.abort();
    const ctl = new AbortController();
    abort.current = ctl;
    setPhase('sending');
    try {
      await sendAskParents(kids, ctl.signal);
      setTries(0);
      setPhase('sent');
      saveAskPhase('sent');
    } catch {
      if (ctl.signal.aborted) return;
      setPhase('error');
      saveAskPhase('error');
    }
  };

  // Poll for the grown-ups' answer while the email is out.
  useEffect(() => {
    if (phase !== 'sent' || tries >= POLL_MAX_TRIES) return;
    const ctl = new AbortController();
    const t = window.setTimeout(async () => {
      const ok = await checkAskParents(ctl.signal);
      if (ctl.signal.aborted) return;
      if (ok) {
        setPhase('confirmed');
        saveAskPhase('confirmed');
      } else {
        setTries((n) => n + 1);
      }
    }, tries === 0 ? 0 : POLL_INTERVAL_MS);
    return () => {
      ctl.abort();
      window.clearTimeout(t);
    };
  }, [phase, tries]);

  const waitedOut = phase === 'sent' && tries >= POLL_MAX_TRIES;

  return (
    <section className="panel ask" data-phase={phase}>
      <Illo
        name="envelope.png"
        alt="A cream envelope tied with gold ribbon and a red wax seal, on a windowsill at night"
        className="panel__scene"
        ratio="3 / 2"
        eager
      />

      {phase === 'confirmed' ? (
        <>
          <h1>Mum &amp; Dad said yes!</h1>
          <p className="lead">You've been good. Santa is ringing right now.</p>
          <button className="btn btn--primary btn--big btn--go" onClick={onAnswer}>
            Answer Santa's call
          </button>
        </>
      ) : (
        <>
          <h1>Ask Mum &amp; Dad</h1>
          {phase === 'idle' && (
            <p className="lead">
              Santa only calls good children. Send Mummy and Daddy an email so they can tell him.
            </p>
          )}
          {phase === 'sending' && <p className="lead">Sending your email…</p>}
          {phase === 'sent' && (
            <p className="lead">
              Mum &amp; Dad got the email! When they say you've been good, Santa will call.
            </p>
          )}
          {phase === 'error' && (
            <p className="lead lead--oops" role="alert">
              Hmm, that didn't send. Ask a grown-up to tap again.
            </p>
          )}

          {(phase === 'idle' || phase === 'sending') && (
            <button
              className="btn btn--primary btn--big"
              onClick={send}
              disabled={phase === 'sending'}
              aria-busy={phase === 'sending'}
            >
              Send an email to Mum &amp; Dad
            </button>
          )}

          {phase === 'error' && (
            <button className="btn btn--primary btn--big" onClick={send}>
              Try again
            </button>
          )}

          {phase === 'sent' && !waitedOut && (
            <p className="waiting" aria-live="polite">
              <span className="waiting__bells" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              Waiting for a grown-up
            </p>
          )}

          {waitedOut && (
            <button className="btn btn--ghost" onClick={() => setTries(0)}>
              Check again
            </button>
          )}
        </>
      )}
    </section>
  );
}
