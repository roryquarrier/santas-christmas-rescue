import { useCallback, useState } from 'react';
import SnakesGame, { type GamePlayer } from './components/SnakesGame';
import AskParents from './components/AskParents';
import SantaCall from './components/SantaCall';
import SantaTracker from './components/SantaTracker';
import Illo, { asset, img, hideOnError } from './components/Illo';
import { saveAskPhase } from './game/api';
import {
  loadProgress,
  saveProgress,
  resetProgress,
  STEP_ORDER,
  type Progress,
  type StepId,
} from './game/progress';

export default function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  const [kids, setKids] = useState<[string, string]>(() => [progress.kids[0], progress.kids[1]]);
  const [onCall, setOnCall] = useState(false);

  const go = useCallback((step: StepId) => {
    setProgress((p) => {
      const idx = STEP_ORDER.indexOf(step);
      const next = { ...p, step, furthest: Math.max(p.furthest, idx) };
      saveProgress(next);
      return next;
    });
    setOnCall(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const complete = useCallback((step: StepId) => {
    setProgress((p) => {
      const done = p.done.includes(step) ? p.done : [...p.done, step];
      const next = { ...p, done, furthest: Math.max(p.furthest, STEP_ORDER.indexOf(step) + 1) };
      saveProgress(next);
      return next;
    });
  }, []);

  const restart = () => {
    resetProgress();
    saveAskPhase('idle');
    const fresh = loadProgress();
    setProgress(fresh);
    setKids([fresh.kids[0], fresh.kids[1]]);
    setOnCall(false);
  };

  const setKidNames = (a: string, b: string) => {
    setKids([a, b]);
    setProgress((p) => {
      const next = { ...p, kids: [a, b] };
      saveProgress(next);
      return next;
    });
  };

  const players: GamePlayer[] = [
    { name: kids[0], colour: 'var(--p1)', token: 'token-elf.png' },
    { name: kids[1], colour: 'var(--p2)', token: 'token-bear.png' },
  ];

  const step = progress.step;

  return (
    <div className="app">
      <Snowfall />
      <Trail step={step} done={progress.done} furthest={progress.furthest} go={go} />

      <main className="stage">
        {step === 'intro' && (
          <Intro
            kids={kids}
            onStart={(a, b) => {
              setKidNames(a || kids[0], b || kids[1]);
              go('snakes');
            }}
          />
        )}

        {step === 'snakes' && (
          <SnakesGame
            players={players}
            onWin={() => {
              complete('snakes');
              go('elf-video');
            }}
          />
        )}

        {step === 'elf-video' && (
          <VideoGate
            key="elf"
            art={{ name: 'tinsel-elf.png', alt: 'Tinsel the Elf, waving hello', kind: 'figure' }}
            title="A message from Tinsel the Elf"
            video="assets/videos/elf-intro.mp4"
            fallbackText="Tinsel has a very important message. The video is on its way."
            cta="We're ready. Where's Tinsel?"
            onCta={() => {
              complete('elf-video');
              go('wheres-elf');
            }}
          />
        )}

        {step === 'wheres-elf' && (
          <VideoGate
            key="find"
            art={{
              name: 'magnifier.png',
              alt: 'A magnifying glass on a snowy windowsill, showing a green elf hat poking out of the snow',
              kind: 'scene',
            }}
            title="Where's Elf?"
            fallbackText="Tinsel is hiding somewhere in the Christmas scene. Can you spot the pointy green hat?"
            cta="We found Tinsel!"
            onCta={() => {
              complete('wheres-elf');
              go('parents-video');
            }}
          />
        )}

        {step === 'parents-video' && (
          <VideoGate
            key="parents"
            title="A message from Rory & Nhi"
            video="assets/videos/parents.mp4"
            fallbackText={`A message just for ${kids[0]} and ${kids[1]}. The video is on its way.`}
            cta="Next: ask Mum & Dad"
            onCta={() => {
              complete('parents-video');
              go('santa-call');
            }}
          />
        )}

        {step === 'santa-call' &&
          (onCall ? (
            <SantaCall kids={kids} onComplete={() => complete('santa-call')} />
          ) : (
            <AskParents kids={kids} onAnswer={() => setOnCall(true)} />
          ))}
      </main>

      <footer className="footer">
        <span>
          Made for {kids[0]} &amp; {kids[1]}
        </span>
        <button className="link-btn" onClick={restart}>
          Start over
        </button>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Snowfall() {
  const [flakes] = useState(() =>
    Array.from({ length: 22 }, (_, i) => ({
      id: i,
      left: Math.random() * 100,
      size: 3 + Math.random() * 6,
      delay: Math.random() * -14,
      dur: 10 + Math.random() * 10,
    })),
  );
  return (
    <div className="snowfall" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={f.id}
          className="flake"
          style={{
            left: `${f.left}%`,
            width: f.size,
            height: f.size,
            animationDelay: `${f.delay}s`,
            animationDuration: `${f.dur}s`,
          }}
        />
      ))}
    </div>
  );
}

const TRAIL_LABELS: Record<StepId, string> = {
  intro: 'Start',
  snakes: 'Game',
  'elf-video': 'Tinsel',
  'wheres-elf': 'Find',
  'parents-video': 'Letter',
  'santa-call': 'Santa',
};

function Trail({
  step,
  done,
  furthest,
  go,
}: {
  step: StepId;
  done: StepId[];
  furthest: number;
  go: (s: StepId) => void;
}) {
  return (
    <nav className="trail" aria-label="Adventure trail">
      <SantaTracker furthest={furthest} arrived={done.includes('santa-call')}>
      <ol className="trail__list">
        {STEP_ORDER.map((s, i) => {
          const isDone = done.includes(s);
          const isCurrent = s === step;
          const reachable = i <= furthest;
          return (
            <li key={s} className="trail__item">
              <button
                className={`trail__dot ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
                onClick={() => reachable && go(s)}
                disabled={!reachable}
                aria-current={isCurrent ? 'step' : undefined}
                aria-label={`${TRAIL_LABELS[s]}${isDone ? ', done' : ''}`}
              >
                <span className="trail__stamp">
                  {isDone ? (
                    <img src={img('star-badge.png')} alt="" onError={hideOnError} />
                  ) : (
                    <span className="trail__num">{i + 1}</span>
                  )}
                </span>
                <span className="trail__label">{TRAIL_LABELS[s]}</span>
              </button>
            </li>
          );
        })}
      </ol>
      </SantaTracker>
    </nav>
  );
}

function Intro({ kids, onStart }: { kids: [string, string]; onStart: (a: string, b: string) => void }) {
  const [a, setA] = useState(kids[0]);
  const [b, setB] = useState(kids[1]);
  return (
    <section className="intro">
      <Illo
        name="hero-north-pole.png"
        alt="The North Pole at night: elves, reindeer and Santa's sleigh under the northern lights"
        className="intro__hero"
        ratio="3 / 2"
        eager
      />
      <div className="panel intro__card">
        <h1>Santa's in trouble!</h1>
        <p className="lead">
          His sack is stuck in tinsel. Only <strong>{kids[0]}</strong> and <strong>{kids[1]}</strong> can
          help.
        </p>

        <div className="names">
          <label className="names__field">
            <img className="names__token" src={img('token-elf.png')} alt="" onError={hideOnError} />
            <span className="names__label">Player 1</span>
            <input value={a} onChange={(e) => setA(e.target.value)} maxLength={14} autoComplete="off" />
          </label>
          <label className="names__field">
            <img className="names__token" src={img('token-bear.png')} alt="" onError={hideOnError} />
            <span className="names__label">Player 2</span>
            <input value={b} onChange={(e) => setB(e.target.value)} maxLength={14} autoComplete="off" />
          </label>
        </div>

        <button className="btn btn--primary btn--big" onClick={() => onStart(a.trim(), b.trim())}>
          Let's save Christmas
        </button>
      </div>
    </section>
  );
}

function VideoGate(props: {
  /** scene = a 3:2 painting across the top of the page; figure = a standing character beside the title. */
  art?: { name: string; alt: string; kind: 'scene' | 'figure' };
  title: string;
  video?: string;
  fallbackText: string;
  cta: string;
  onCta: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const showVideo = !!props.video && !broken;
  const { art } = props;
  return (
    <section className={`panel gate ${art ? `gate--${art.kind}` : ''}`}>
      {art?.kind === 'scene' && (
        <Illo name={art.name} alt={art.alt} className="panel__scene" ratio="3 / 2" eager />
      )}
      {art?.kind === 'figure' ? (
        <div className="gate__head">
          <Illo name={art.name} alt={art.alt} className="gate__figure" ratio="2 / 3" eager />
          <h1>{props.title}</h1>
        </div>
      ) : (
        <h1>{props.title}</h1>
      )}
      {showVideo ? (
        <video className="gate__video" controls playsInline preload="metadata" onError={() => setBroken(true)}>
          <source src={asset(props.video!)} type="video/mp4" onError={() => setBroken(true)} />
        </video>
      ) : (
        <p className="lead gate__note">{props.fallbackText}</p>
      )}
      <button className="btn btn--primary btn--big" onClick={props.onCta}>
        {props.cta}
      </button>
    </section>
  );
}
