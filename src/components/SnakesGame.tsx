import { useEffect, useRef, useState } from 'react';
import Board, { HOP_MS, JUMP_LEAD_MS, JUMP_TRAVEL_MS, type JumpAnim } from './Board';
import Dice from './Dice';
import { img, hideOnError } from './Illo';
import { reducer, initialState, diceTotal, type GameState } from '../game/logic';

export interface GamePlayer {
  name: string;
  colour: string;
  token: string;
}

interface Props {
  players: GamePlayer[];
  onWin: () => void;
}

/** One hop per square: the hop itself takes HOP_MS, plus a breath before the next. */
const STEP_MS = HOP_MS + 20;
/** Ladder climb / snake slide, plus a beat to settle (wobble / sparkle) before moving on. */
const JUMP_MS = JUMP_LEAD_MS + JUMP_TRAVEL_MS + 120;
/** How far the small "Jump ahead" button moves the current player. */
const JUMP_AHEAD = 10;

export default function SnakesGame({ players, onWin }: Props) {
  const [state, setState] = useState<GameState>(() =>
    initialState([
      { name: players[0].name, colour: players[0].colour, emoji: '', square: 0 },
      { name: players[1].name, colour: players[1].colour, emoji: '', square: 0 },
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

  /** Animate the token hop-by-hop to the target square, then call done. */
  const animateTo = (fromSq: number, toSq: number, done: () => void) => {
    clearTimers();
    setVisualSquare(fromSq);
    const step = toSq > fromSq ? 1 : -1;
    const total = Math.abs(toSq - fromSq);
    for (let i = 1; i <= total; i++) {
      const target = fromSq + step * i;
      timers.current.push(window.setTimeout(() => setVisualSquare(target), i * STEP_MS));
    }
    timers.current.push(window.setTimeout(done, total * STEP_MS + 80));
  };

  /** Shared tail of a roll / jump-ahead: hop to the target, then resolve the landing. */
  const startMove = (next: GameState) => {
    if (next === state) return;
    setState(next);
    setBanner(null);
    const startSq = current.square;
    // No bounce-back: reaching or passing 100 stops on 100 (and wins).
    animateTo(startSq, Math.min(startSq + (next.move ?? 0), 100), () => send({ type: 'LANDED' }));
  };

  const roll = () => {
    if (state.phase !== 'roll') return;
    startMove(reducer(state, { type: 'ROLL' }));
  };

  const jumpAhead = () => {
    if (state.phase !== 'roll') return;
    startMove(reducer(state, { type: 'JUMP_AHEAD', amount: JUMP_AHEAD }));
  };

  /** When LANDED resolves a snake/ladder, show the slide/climb then settle. */
  useEffect(() => {
    if (state.phase !== 'jumping' && state.phase !== 'won') return;
    const land = state.lastLand;
    if (!land) return;
    setShowJump(true);
    setBanner(
      land.won
        ? `${current.name} reached Santa!`
        : land.jump === 'ladder'
          ? `Candy cane! ${current.name} climbs up to ${land.final}.`
          : `Tinsel tangle! ${current.name} slides down to ${land.final}.`,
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
  const won = state.phase === 'won';
  const land = state.lastLand;
  const jump: JumpAnim | null =
    showJump && land?.jump
      ? { player: state.current, from: visualSquare, to: land.final, kind: land.jump }
      : null;

  return (
    <section className="game" aria-label="Christmas snakes and ladders">
      <h1 className="sr-only">Race to Santa</h1>
      <div className="hud">
        {state.players.map((p, i) => (
          <div
            key={i}
            className={`player-chip ${state.current === i && !won ? 'is-current' : ''}`}
            style={{ ['--c' as string]: p.colour }}
          >
            <img className="player-chip__token" src={img(players[i].token)} alt="" onError={hideOnError} />
            <span className="player-chip__name">{p.name}</span>
            <span className="player-chip__sq" aria-label="square">
              {(() => {
                const sq = i === state.current && vs ? vs.square : p.square;
                return sq === 0 ? '•' : sq;
              })()}
            </span>
          </div>
        ))}
      </div>

      <div className="board-wrap">
        <Board
          players={state.players}
          visualSquare={vs}
          lastLand={showJump ? state.lastLand : null}
          jump={jump}
          celebrate={won}
          current={won ? undefined : state.current}
          tokenImages={players.map((p) => `${import.meta.env.BASE_URL}assets/img/board/${p.token.replace('.png', '-round.png')}`)}
        />
        {sameSquare && state.phase === 'roll' && !showJump && (
          <div className="board-note">
            {state.players[0].square === 0
              ? `${current.name} goes first!`
              : `Both on ${state.players[0].square}!`}
          </div>
        )}
      </div>

      <div className="controls">
        <button
          className={`btn btn--roll ${state.phase === 'roll' ? 'is-ready' : ''}`}
          onClick={roll}
          disabled={state.phase !== 'roll'}
          aria-label="Roll the dice"
        >
          <span className="dice-pair">
            <Dice value={state.dice ? state.dice[0] : null} rolling={state.phase === 'rolling'} />
            <Dice value={state.dice ? state.dice[1] : null} rolling={state.phase === 'rolling'} />
          </span>
          <span className="btn__label">
            {state.phase === 'roll'
              ? `Roll for ${current.name}`
              : state.dice
                ? `Rolled ${diceTotal(state.dice)}`
                : 'Rolling'}
          </span>
        </button>

        <button
          className="btn btn--jump"
          onClick={jumpAhead}
          disabled={state.phase !== 'roll'}
          aria-label={`Jump ahead ${JUMP_AHEAD} squares`}
        >
          {`Jump ahead +${JUMP_AHEAD}`}
        </button>

        <p className="status-line" aria-live="polite">
          {banner ?? (state.phase === 'roll' ? `${current.name}, tap the dice!` : ' ')}
        </p>
      </div>

      {won && (
        <div className="win-banner" role="status">
          <img className="win-banner__art" src={img('star-badge.png')} alt="" onError={hideOnError} />
          <div>
            <strong>{state.players[state.winner ?? 0].name} reached Santa!</strong>
            <p>But wait. Santa looks worried…</p>
          </div>
        </div>
      )}
    </section>
  );
}
