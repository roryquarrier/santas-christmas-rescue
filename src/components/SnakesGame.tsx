import { useEffect, useRef, useState } from 'react';
import Board from '../components/Board';
import { reducer, initialState, type GameState } from '../game/logic';

export type Stage = 'start' | 'game' | 'won';

interface Props {
  players: { name: string; emoji: string; colour: string }[];
  onWin: () => void;
}

const STEP_MS = 260;
const JUMP_MS = 900;

export default function SnakesGame({ players, onWin }: Props) {
  const [state, setState] = useState<GameState>(() =>
    initialState([
      { ...players[0], square: 0 },
      { ...players[1], square: 0 },
    ]),
  );
  const send = (action: Parameters<typeof reducer>[1]) => setState((s) => reducer(s, action));
  const [visualSquare, setVisualSquare] = useState<number>(0);
  const [showJump, setShowJump] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const current = state.players[state.current];

  /** Animate the token hop-by-hop to the target square, then dispatch LANDED. */
  const animateTo = (fromSq: number, toSq: number, done: () => void) => {
    clearTimers();
    setVisualSquare(fromSq);
    const step = toSq > fromSq ? 1 : -1;
    const total = Math.abs(toSq - fromSq);
    for (let i = 1; i <= total; i++) {
      const target = fromSq + step * i;
      timers.current.push(
        window.setTimeout(() => setVisualSquare(target), i * STEP_MS),
      );
    }
    timers.current.push(window.setTimeout(done, total * STEP_MS + 80));
  };

  const roll = () => {
    if (state.phase !== 'roll') return;
    const next = reducer(state, { type: 'ROLL' });
    setState(next);
    const dice = next.dice ?? 1;
    setBanner(null);
    const startSq = current.square;
    const targetRaw = startSq + dice;
    // Bounce if overshooting 100 — animate forward then back.
    if (targetRaw > 100) {
      const back = 100 - (targetRaw - 100);
      animateTo(startSq, 100, () => {
        timers.current.push(
          window.setTimeout(() => animateTo(100, back, () => send({ type: 'LANDED' })), 150),
        );
      });
      return;
    }
    animateTo(startSq, targetRaw, () => send({ type: 'LANDED' }));
  };

  /** When LANDED resolves a snake/ladder, animate the slide/climb then settle. */
  useEffect(() => {
    if (state.phase !== 'jumping' && state.phase !== 'won') return;
    const land = state.lastLand;
    if (!land) return;
    setShowJump(true);
    setBanner(
      land.won
        ? `🎅 ${current.name} reached Santa!`
        : land.jump === 'ladder'
          ? `🍭 Candy cane! ${current.name} climbs to ${land.final}!`
          : `🐍 Tinsel tangle! ${current.name} slides down to ${land.final}…`,
    );
    clearTimers();
    timers.current.push(
      window.setTimeout(() => {
        setVisualSquare(land.final);
        setShowJump(false);
        if (land.won) {
          timers.current.push(window.setTimeout(onWin, 1400));
        } else {
          timers.current.push(window.setTimeout(() => send({ type: 'NEXT_TURN' }), 1500));
        }
      }, JUMP_MS),
    );
  }, [state.phase, state.lastLand, current.name, onWin]);

  // Landed with no jump → short pause then next turn
  useEffect(() => {
    if (state.phase !== 'landed') return;
    setBanner(`${current.name} landed on ${state.lastLand?.final}.`);
    const t = window.setTimeout(() => send({ type: 'NEXT_TURN' }), 1100);
    return () => window.clearTimeout(t);
  }, [state.phase, state.lastLand, current.name]);

  // Keep visual in sync on turn change / reset
  useEffect(() => {
    if (state.phase === 'roll') setVisualSquare(current.square);
  }, [state.phase, current.square]);

  const sameSquare = state.players[0].square === state.players[1].square;
  const vs = state.phase === 'roll' ? null : { player: state.current, square: visualSquare };

  return (
    <div className="game">
      <header className="game__hud">
        <div className="hud__player">
          {state.players.map((p, i) => (
            <div
              key={i}
              className={`player-chip ${state.current === i && state.phase !== 'won' ? 'is-current' : ''}`}
              style={{ ['--c' as string]: p.colour }}
            >
              <span className="player-chip__emoji">{p.emoji}</span>
              <span className="player-chip__name">{p.name}</span>
              <span className="player-chip__sq">{(() => { const sq = i === state.current && vs ? vs.square : p.square; return sq === 0 ? '•' : sq; })()}</span>
            </div>
          ))}
        </div>
      </header>

      <div className="game__board-wrap">
        <Board
          players={state.players}
          visualSquare={vs}
          lastLand={showJump ? state.lastLand : null}
        />
        {sameSquare && state.phase === 'roll' && !showJump && (
          <div className="board-note">
            {state.players[0].square === 0
              ? `${current.name} goes first!`
              : `Both on ${state.players[0].square}!`}
          </div>
        )}
      </div>

      <div className="game__controls">
        <button
          className={`btn btn--roll ${state.phase === 'roll' ? 'is-ready' : ''}`}
          onClick={roll}
          disabled={state.phase !== 'roll'}
          aria-label="Roll the dice"
        >
          <span className="dice" aria-hidden="true">
            {state.dice ? DICE_FACES[state.dice] : '🎲'}
          </span>
          <span className="btn__label">
            {state.phase === 'roll' ? `Roll for ${current.name}` : state.dice ? `Rolled ${state.dice}` : '…'}
          </span>
        </button>

        <div className="status-line" aria-live="polite">
          {banner ?? (state.phase === 'roll' ? `${current.name}, tap to roll!` : '\u00A0')}
        </div>

        {state.phase === 'won' && (
          <div className="win-banner">
            <div className="win-banner__emoji">🎉</div>
            <div>
              <strong>{state.players[state.winner ?? 0].name} reached Santa!</strong>
              <p>But wait — Santa looks worried…</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const DICE_FACES: Record<number, string> = {
  1: '⚀', 2: '⚁', 3: '⚂', 4: '⚃', 5: '⚄', 6: '⚅',
};
