import { useEffect, useRef, useState } from 'react';
import Illo, { asset } from './Illo';

type CallState = 'ringing' | 'connected' | 'ended';

/** Drop the real recording here later; until then the call runs silent. */
const SANTA_AUDIO = asset('assets/audio/santa-call.mp3');

function clock(s: number) {
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function SantaCall({ kids, onComplete }: { kids: [string, string]; onComplete: () => void }) {
  const [state, setState] = useState<CallState>('ringing');
  const [secs, setSecs] = useState(0);
  const audio = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (state !== 'connected') return;
    const t = window.setInterval(() => setSecs((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [state]);

  const pickUp = () => {
    setSecs(0);
    setState('connected');
    audio.current?.play().catch(() => {
      /* no recording yet, or autoplay refused: the call stays on screen */
    });
  };

  const hangUp = () => {
    const a = audio.current;
    if (a) {
      a.pause();
      a.currentTime = 0;
    }
    setState('ended');
    onComplete();
  };

  return (
    <section className="panel call" data-call={state}>
      <h1>
        {state === 'ringing' && 'Santa is calling!'}
        {state === 'connected' && 'Santa is speaking'}
        {state === 'ended' && 'You saved Christmas!'}
      </h1>

      <div className={`phone phone--${state}`}>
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
            {state === 'ringing' && 'North Pole, ringing…'}
            {state === 'connected' && clock(secs)}
            {state === 'ended' && `Call ended ${clock(secs)}`}
          </p>
        </div>

        {state === 'connected' && (
          <p className="phone__speech">
            Ho ho ho! Hello {kids[0]}, hello {kids[1]}. Thank you for helping me tonight.
          </p>
        )}

        <audio ref={audio} src={SANTA_AUDIO} preload="none" onEnded={hangUp} />

        <div className="phone__keys">
          {state === 'ringing' && (
            <button className="btn btn--answer btn--big" onClick={pickUp}>
              Pick up
            </button>
          )}
          {state === 'connected' && (
            <button className="btn btn--hangup btn--big" onClick={hangUp}>
              Hang up
            </button>
          )}
          {state === 'ended' && (
            <button className="btn btn--ghost" onClick={() => setState('ringing')}>
              Hear Santa again
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
