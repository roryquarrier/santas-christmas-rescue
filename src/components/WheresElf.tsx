import { useEffect, useRef, useState } from 'react';
import Illo, { img } from './Illo';

// ANSWER KEY — set from verified image analysis of wheres-elf-scene.png (2026-12-25):
// Elfie sits lower-middle, slightly right of centre, among the decoy elves.
// ELFIE_TARGET: Elfie's centre as fractions of the scene's width (x) and height (y), 0..1 from top-left.
// ELFIE_TAP_RADIUS: hit radius as a fraction of the scene WIDTH. Vertical distance is
// aspect-corrected, so the hit zone (and the hint circles) are true circles on screen.
export const ELFIE_TARGET = { x: 0.62, y: 0.56 };
export const ELFIE_TAP_RADIUS = 0.06;

/** Scene is 1536×1024. */
const SCENE_ASPECT = 3 / 2;
const ZOOMS = [1, 2, 3] as const;
const HINT_AFTER_MISSES = 5;
/** Each hint: circle radius (fraction of width) and how far its centre sits off Elfie (fraction of that radius). */
const HINTS = [
  { r: 0.3, off: 0.55 },
  { r: 0.18, off: 0.45 },
  { r: 0.1, off: 0.3 },
  { r: ELFIE_TAP_RADIUS * 1.15, off: 0 },
];
/** Fixed nudge direction so the hint circle doesn't sit dead-centre on him straight away. */
const HINT_DIR = { x: -0.6, y: 0.8 };

const CONFETTI_COLOURS = ['var(--red)', 'var(--green)', 'var(--gold)', 'var(--snow)', 'var(--blue)'];
const CONFETTI = Array.from({ length: 22 }, (_, i) => {
  const a = (i / 22) * Math.PI * 2 + (i % 3) * 0.2;
  const dist = 60 + (i % 4) * 22;
  return {
    dx: Math.round(Math.cos(a) * dist),
    dy: Math.round(Math.sin(a) * dist),
    rot: (i % 2 ? 1 : -1) * (180 + i * 23),
    colour: CONFETTI_COLOURS[i % CONFETTI_COLOURS.length],
    round: i % 3 === 0,
  };
});

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export default function WheresElf({ onDone }: { onDone: () => void }) {
  const [broken, setBroken] = useState(false);
  const [zoomIdx, setZoomIdx] = useState(0);
  const [misses, setMisses] = useState(0);
  const [hint, setHint] = useState(0);
  const [found, setFound] = useState<{ x: number; y: number } | null>(null);
  const [shake, setShake] = useState(0);
  const [toast, setToast] = useState(0);
  const viewport = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<number>();
  const pendingCentre = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  const zoom = ZOOMS[zoomIdx];

  // Keep the same spot in the middle of the window when zooming in or out.
  const setZoom = (next: number) => {
    const vp = viewport.current;
    if (vp) {
      pendingCentre.current = {
        x: (vp.scrollLeft + vp.clientWidth / 2) / vp.scrollWidth,
        y: (vp.scrollTop + vp.clientHeight / 2) / vp.scrollHeight,
      };
    }
    setZoomIdx(clamp(next, 0, ZOOMS.length - 1));
  };
  useEffect(() => {
    const vp = viewport.current;
    const c = pendingCentre.current;
    if (!vp || !c) return;
    pendingCentre.current = null;
    vp.scrollLeft = c.x * vp.scrollWidth - vp.clientWidth / 2;
    vp.scrollTop = c.y * vp.scrollHeight - vp.clientHeight / 2;
  }, [zoomIdx]);

  const onTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (found || !canvas.current) return;
    // The canvas rect already reflects zoom + scroll, so this is correct in every pan/zoom state.
    const rect = canvas.current.getBoundingClientRect();
    const fx = (e.clientX - rect.left) / rect.width;
    const fy = (e.clientY - rect.top) / rect.height;
    const dx = fx - ELFIE_TARGET.x;
    const dy = (fy - ELFIE_TARGET.y) / SCENE_ASPECT; // height-fraction → width-fraction
    if (Math.hypot(dx, dy) <= ELFIE_TAP_RADIUS) {
      setFound({ x: fx, y: fy });
      return;
    }
    setMisses((m) => m + 1);
    setShake((s) => s + 1);
    setToast((t) => t + 1);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(0), 1600);
  };

  if (broken) {
    return (
      <section className="panel gate gate--scene">
        <Illo
          name="magnifier.png"
          alt="A magnifying glass on a snowy windowsill, showing a green elf hat poking out of the snow"
          className="panel__scene"
          ratio="3 / 2"
          eager
        />
        <h1>Where's Elf?</h1>
        <p className="lead gate__note">
          Elfie is hiding somewhere in the Christmas scene. Can you spot the pointy green hat?
        </p>
        <button className="btn btn--primary btn--big" onClick={onDone}>
          We found Elfie!
        </button>
      </section>
    );
  }

  // Two identical keyframes, alternated, restart the shake without remounting (keeps the pan).
  const shakeClass = shake ? (shake % 2 ? 'is-shaking-a' : 'is-shaking-b') : '';
  const h = hint > 0 ? HINTS[Math.min(hint, HINTS.length) - 1] : null;
  const hintCircle = h && {
    x: clamp(ELFIE_TARGET.x + HINT_DIR.x * h.r * h.off, h.r * 0.5, 1 - h.r * 0.5),
    y: clamp(ELFIE_TARGET.y + HINT_DIR.y * h.r * h.off * SCENE_ASPECT, 0.05, 0.95),
    r: h.r,
  };

  return (
    <section className="panel gate wf">
      <h1>Where's Elf?</h1>
      <p className="lead">
        Elfie is hiding in the crowd! Look for his <strong>red-and-white stripy tights</strong> and the{' '}
        <strong>red pom-pom</strong> on his hat, then tap him.
      </p>

      <div className="wf__frame">
        <div
          ref={viewport}
          className={`wf__viewport ${shakeClass} ${zoom > 1 ? 'is-zoomed' : ''}`}
        >
          <div
            ref={canvas}
            className="wf__canvas"
            style={{ width: `${zoom * 100}%` }}
            onClick={onTap}
            role="button"
            aria-label="The Christmas crowd. Tap where you think Elfie is hiding."
          >
            <img
              className="wf__img"
              src={img('wheres-elf-scene.png')}
              alt="A crowded snowy Christmas fair full of snowmen, gingerbread people, toy soldiers, reindeer, penguins, children and lots of elves"
              draggable={false}
              decoding="async"
              onError={() => setBroken(true)}
            />
            {hintCircle && !found && (
              <span
                key={hint}
                className="wf__hint"
                aria-hidden="true"
                style={{
                  left: `${hintCircle.x * 100}%`,
                  top: `${hintCircle.y * 100}%`,
                  width: `${hintCircle.r * 200}%`,
                }}
              />
            )}
            {found && (
              <span
                className="wf__found"
                aria-hidden="true"
                style={{ left: `${found.x * 100}%`, top: `${found.y * 100}%` }}
              >
                <span className="wf__ring" />
                {CONFETTI.map((p, i) => (
                  <span
                    key={i}
                    className={`wf__confetti ${p.round ? 'is-round' : ''}`}
                    style={
                      {
                        background: p.colour,
                        '--dx': `${p.dx}px`,
                        '--dy': `${p.dy}px`,
                        '--rot': `${p.rot}deg`,
                      } as React.CSSProperties
                    }
                  />
                ))}
              </span>
            )}
          </div>
        </div>

        <div className="wf__zoom" role="group" aria-label="Magnify">
          <button
            type="button"
            className="wf__zoom-btn"
            onClick={() => setZoom(zoomIdx + 1)}
            disabled={zoomIdx === ZOOMS.length - 1}
            aria-label="Zoom in"
          >
            +
          </button>
          <button
            type="button"
            className="wf__zoom-btn"
            onClick={() => setZoom(zoomIdx - 1)}
            disabled={zoomIdx === 0}
            aria-label="Zoom out"
          >
            −
          </button>
        </div>

        <div className="wf__toast" role="status" aria-live="polite">
          {toast > 0 && !found && (
            <span key={toast} className="wf__toast-msg">
              Keep looking!
            </span>
          )}
        </div>
      </div>

      {zoom > 1 && !found && <p className="wf__tip">Swipe the picture to look around.</p>}

      {found ? (
        <>
          <p className="wf__win" role="status">
            You found Elfie!
          </p>
          <button className="btn btn--primary btn--big" onClick={onDone}>
            We found Elfie!
          </button>
        </>
      ) : (
        misses >= HINT_AFTER_MISSES &&
        hint < HINTS.length && (
          <button type="button" className="btn btn--ghost wf__hint-btn" onClick={() => setHint((n) => n + 1)}>
            {hint === 0 ? 'Need a hint?' : 'Another hint?'}
          </button>
        )
      )}
    </section>
  );
}
