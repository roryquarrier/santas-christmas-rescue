import { useCallback, useEffect, useRef, useState } from 'react';
import SnakesGame from './components/SnakesGame';
import { loadProgress, saveProgress, resetProgress, type Progress, type StepId } from './game/progress';
import { STEP_ORDER } from './game/progress';

export default function App() {
  const [progress, setProgress] = useState<Progress>(() => loadProgress());
  const [kids, setKids] = useState<[string, string]>(() => [progress.kids[0], progress.kids[1]]);

  const go = useCallback(
    (step: StepId) => {
      setProgress((p) => {
        const idx = STEP_ORDER.indexOf(step);
        const next = { ...p, step, furthest: Math.max(p.furthest, idx) };
        saveProgress(next);
        return next;
      });
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [],
  );

  const complete = useCallback(
    (step: StepId) => {
      setProgress((p) => {
        const done = p.done.includes(step) ? p.done : [...p.done, step];
        const next = { ...p, done, furthest: Math.max(p.furthest, STEP_ORDER.indexOf(step) + 1) };
        saveProgress(next);
        return next;
      });
    },
    [],
  );

  const restart = () => {
    resetProgress();
    const fresh = loadProgress();
    setProgress(fresh);
    setKids([fresh.kids[0], fresh.kids[1]]);
  };

  const setKidNames = (a: string, b: string) => {
    setKids([a, b]);
    setProgress((p) => {
      const next = { ...p, kids: [a, b] };
      saveProgress(next);
      return next;
    });
  };

  const players = [
    { name: kids[0], emoji: '🧝‍♀️', colour: '#e63946' },
    { name: kids[1], emoji: '🐻', colour: '#1d6fb8' },
  ];

  return (
    <div className="app">
      <Snowfall />
      <Trail step={progress.step} done={progress.done} furthest={progress.furthest} go={go} />

      <main className="stage">
        {progress.step === 'intro' && (
          <Intro
            kids={kids}
            onStart={(a, b) => {
              setKidNames(a || kids[0], b || kids[1]);
              go('snakes');
            }}
          />
        )}

        {progress.step === 'snakes' && (
          <SnakesGame
            players={players}
            onWin={() => {
              complete('snakes');
              go('elf-video');
            }}
          />
        )}

        {progress.step === 'elf-video' && (
          <VideoGate
            title="A message from Tinsel the Elf"
            emoji="🧝"
            video="/santas-christmas-rescue/assets/videos/elf-intro.mp4"
            poster="/santas-christmas-rescue/assets/img/elf-poster.png"
            fallbackText="Tinsel the Elf has a very important message for you… (video coming soon)"
            cta="We're ready — where's the Elf?"
            onCta={() => {
              complete('elf-video');
              go('wheres-elf');
            }}
          />
        )}

        {progress.step === 'wheres-elf' && (
          <VideoGate
            title="Where's Elf?"
            emoji="🔍"
            video=""
            poster=""
            fallbackText="Tinsel is hiding! Find Tinsel the Elf hidden in the Christmas scene. (puzzle coming soon)"
            cta="We found Tinsel!"
            onCta={() => {
              complete('wheres-elf');
              go('parents-video');
            }}
          />
        )}

        {progress.step === 'parents-video' && (
          <VideoGate
            title="A special message for Clemmy & Teddy"
            emoji="💌"
            video="/santas-christmas-rescue/assets/videos/parents.mp4"
            poster=""
            fallbackText="A message from Rory & Mummy… (video coming soon)"
            cta="Play Father Christmas's phone call"
            onCta={() => {
              complete('parents-video');
              go('santa-call');
            }}
          />
        )}

        {progress.step === 'santa-call' && (
          <SantaCall kids={kids} onComplete={() => complete('santa-call')} />
        )}
      </main>

      <footer className="footer">
        <span>Made with ❤️ for {kids[0]} & {kids[1]}</span>
        <button className="link-btn" onClick={restart} title="Start the whole adventure again">
          Start over
        </button>
      </footer>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Snowfall() {
  const [flakes] = useState(() =>
    Array.from({ length: 28 }, (_, i) => ({
    id: i,
    left: Math.random() * 100,
    size: 4 + Math.random() * 8,
    delay: Math.random() * -12,
      dur: 8 + Math.random() * 10,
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

function Trail({ step, done, furthest, go }: { step: StepId; done: StepId[]; furthest: number; go: (s: StepId) => void }) {
  const icons: Record<StepId, string> = {
    intro: '🏠',
    snakes: '🎲',
    'elf-video': '🧝',
    'wheres-elf': '🔍',
    'parents-video': '💌',
    'santa-call': '📞',
  };
  const labels: Record<StepId, string> = {
    intro: 'Start',
    snakes: 'Game',
    'elf-video': 'Elf',
    'wheres-elf': "Where's Elf",
    'parents-video': 'Message',
    'santa-call': 'Santa',
  };
  return (
    <nav className="trail" aria-label="Adventure trail">
      {STEP_ORDER.map((s) => {
        const isDone = done.includes(s);
        const isCurrent = s === step;
        const reachable = STEP_ORDER.indexOf(s) <= furthest;
        return (
          <button
            key={s}
            className={`trail__dot ${isDone ? 'is-done' : ''} ${isCurrent ? 'is-current' : ''}`}
            onClick={() => reachable && go(s)}
            disabled={!reachable}
            title={labels[s]}
            aria-current={isCurrent ? 'step' : undefined}
          >
            <span className="trail__icon">{icons[s]}</span>
            <span className="trail__label">{labels[s]}</span>
          </button>
        );
      })}
    </nav>
  );
}

function Intro({ kids, onStart }: { kids: [string, string]; onStart: (a: string, b: string) => void }) {
  const [a, setA] = useState(kids[0]);
  const [b, setB] = useState(kids[1]);
  return (
    <section className="panel intro">
      <div className="intro__badge">🎄 North Pole Emergency 🎄</div>
      <h1>Santa's in trouble!</h1>
      <p className="intro__lead">
        Tinsel the Elf just called. Santa's sack of presents is <strong>tangled in tinsel</strong>, and
        he can't get down the chimney without it. He needs <strong>{kids[0]}</strong> and{' '}
        <strong>{kids[1]}</strong> to help — fast!
      </p>

      <div className="intro__steps">
        <div className="intro__step"><span>1</span>🎲 Play the Christmas Snakes &amp; Ladders game</div>
        <div className="intro__step"><span>2</span>🧝 Watch Tinsel's secret message</div>
        <div className="intro__step"><span>3</span>🔍 Find Tinsel in “Where's Elf?”</div>
        <div className="intro__step"><span>4</span>💌 Watch a message just for you</div>
        <div className="intro__step"><span>5</span>📞 Get a phone call from Father Christmas</div>
      </div>

      <div className="intro__names">
        <label>
          Player 1
          <input value={a} onChange={(e) => setA(e.target.value)} maxLength={14} />
        </label>
        <label>
          Player 2
          <input value={b} onChange={(e) => setB(e.target.value)} maxLength={14} />
        </label>
      </div>

      <button className="btn btn--primary btn--big" onClick={() => onStart(a.trim(), b.trim())}>
        Let's save Christmas! 🎅
      </button>
    </section>
  );
}

function VideoGate(props: {
  title: string;
  emoji: string;
  video: string;
  poster: string;
  fallbackText: string;
  cta: string;
  onCta: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const showVideo = props.video && !broken;
  return (
    <section className="panel gate">
      <div className="gate__emoji">{props.emoji}</div>
      <h1>{props.title}</h1>
      {showVideo ? (
        <video
          className="gate__video"
          controls
          preload="metadata"
          poster={props.poster || undefined}
          onError={() => setBroken(true)}
        >
          <source src={props.video} type="video/mp4" onError={() => setBroken(true)} />
        </video>
      ) : (
        <div className="gate__placeholder">
          <p>{props.fallbackText}</p>
        </div>
      )}
      <button className="btn btn--primary btn--big" onClick={props.onCta}>
        {props.cta}
      </button>
    </section>
  );
}

function SantaCall({ kids, onComplete }: { kids: [string, string]; onComplete: () => void }) {
  const [calling, setCalling] = useState(false);
  const [status, setStatus] = useState<'idle' | 'ringing' | 'connected' | 'done'>('idle');
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const hangUp = () => {
    clearTimers();
    setCalling(false);
    setStatus('idle');
  };
  return (
    <section className="panel call">
      <div className="gate__emoji">📞</div>
      <h1>Father Christmas is calling…</h1>
      <p className="intro__lead">
        Santa heard that <strong>{kids[0]}</strong> and <strong>{kids[1]}</strong> saved Christmas.
        He wants to say thank you <em>in person</em>.
      </p>

      <div className={`phone ${status === 'ringing' ? 'is-ringing' : ''}`}>
        <div className="phone__avatar">🎅</div>
        <div className="phone__status">
          {status === 'idle' && 'Phone quiet'}
          {status === 'ringing' && 'Ring ring…'}
          {status === 'connected' && 'Santa is talking…'}
          {status === 'done' && 'Call finished'}
        </div>
      </div>

      {!calling ? (
        <button
          className="btn btn--primary btn--big"
          onClick={() => {
            setCalling(true);
            setStatus('ringing');
            // Placeholder until the ElevenLabs agent is wired in step 7.
            timers.current.push(window.setTimeout(() => setStatus('connected'), 2500));
            timers.current.push(
              window.setTimeout(() => {
                setStatus('done');
                onComplete();
              }, 6000),
            );
          }}
        >
          Answer Santa's call 📞
        </button>
      ) : (
        <button
          className="btn btn--ghost"
          onClick={hangUp}
        >
          Hang up
        </button>
      )}

      {status === 'done' && (
        <div className="call__thanks">
          <p>
            Ho ho ho! Thank you <strong>{kids[0]}</strong> and <strong>{kids[1]}</strong> — you saved
            Christmas! 🎁
          </p>
        </div>
      )}
    </section>
  );
}
