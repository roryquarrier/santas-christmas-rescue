import { useEffect, useRef, useState } from 'react';
import Board, { HOP_MS, JUMP_LEAD_MS, JUMP_TRAVEL_MS, type JumpAnim } from './Board';
import Dice from './Dice';
import { img, hideOnError } from './Illo';
import { reducer, initialState, diceTotal, BOARD_SIZE, type GameState } from '../game/logic';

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
/** The partner glides up to 100 in a few long strides (token CSS slide), not hop-by-hop. */
const GLIDE_STRIDES = 8;
const GLIDE_STRIDE_MS = 240;
/** How long the "win together" celebration shows before moving on to the next step. */
const CELEBRATE_MS = 2200;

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
  /** Partner's glide up to 100 during the cooperative finish. */
  const [glide, setGlide] = useState<{ player: 0 | 1; square: number } | null>(null);
  /** "Everyone wins!" fast-forward: both tokens glide up to 100 side by side. */
  const [glideBoth, setGlideBoth] = useState<[number, number] | null>(null);
  /** Both players are on 100: show the "win together" banner and confetti. */
  const [together, setTogether] = useState(false);
  const timers = useRef<number[]>([]);
  const onWinRef = useRef(onWin);
  onWinRef.current = onWin;
  /** Move on to the next step exactly once (CTA tap or the celebration timer, whichever is first). */
  const wonRef = useRef(false);
  const finish = () => {
    if (wonRef.current) return;
    wonRef.current = true;
    clearTimers();
    onWinRef.current();
  };

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  const current = state.players[state.current];
  const partnerIdx: 0 | 1 = state.current === 0 ? 1 : 0;
  const partner = state.players[partnerIdx];
  const teamName = `${state.players[0].name} and ${state.players[1].name}`;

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

  const roll = () => {
    if (state.phase !== 'roll') return;
    const next = reducer(state, { type: 'ROLL' });
    if (next === state) return;
    setState(next);
    setBanner(null);
    const startSq = current.square;
    // No bounce-back: reaching or passing 100 stops on 100 (and wins).
    animateTo(startSq, Math.min(startSq + (next.move ?? 0), BOARD_SIZE), () => send({ type: 'LANDED' }));
  };

  /** Ladder climb / snake slide: show it, then settle and pass the turn. */
  useEffect(() => {
    if (state.phase !== 'jumping') return;
    const land = state.lastLand;
    if (!land) return;
    setShowJump(true);
    setBanner(
      land.jump === 'ladder'
        ? `Candy cane! ${current.name} climbs up to ${land.final}.`
        : `Elfie tangle! ${current.name} slides down to ${land.final}.`,
    );
    clearTimers();
    timers.current.push(
      window.setTimeout(() => {
        setVisualSquare(land.final);
        setShowJump(false);
        timers.current.push(window.setTimeout(() => send({ type: 'NEXT_TURN' }), 1500));
      }, JUMP_MS),
    );
  }, [state.phase, state.lastLand, current.name]);

  /**
   * Cooperative finish: the winner settles on 100 (after the climb if it came by candy cane),
   * then the partner glides up to join them, then they win together and move on as a team.
   */
  useEffect(() => {
    // The "Everyone wins!" skip runs its own two-token glide (skipToWin).
    if (state.phase !== 'won-together' || state.skipped) return;
    const land = state.lastLand;
    if (!land) return;
    const from = partner.square;
    const partnerNow = partnerIdx;
    setShowJump(true);
    setBanner(`${current.name} reached Santa! ${partner.name} jumps up too!`);
    clearTimers();
    timers.current.push(
      window.setTimeout(() => {
        setVisualSquare(BOARD_SIZE);
        setShowJump(false);
        setGlide({ player: partnerNow, square: from });
        const gap = Math.max(0, BOARD_SIZE - from);
        const strides = Math.max(1, Math.min(GLIDE_STRIDES, gap));
        for (let k = 1; k <= strides; k++) {
          const sq = from + Math.round((gap * k) / strides);
          timers.current.push(
            window.setTimeout(() => setGlide({ player: partnerNow, square: sq }), k * GLIDE_STRIDE_MS),
          );
        }
        timers.current.push(
          window.setTimeout(() => {
            send({ type: 'JOIN_TOGETHER' });
            setGlide(null);
            setTogether(true);
            setBanner(`${teamName} win together!`);
            timers.current.push(window.setTimeout(finish, CELEBRATE_MS));
          }, strides * GLIDE_STRIDE_MS + HOP_MS),
        );
      }, land.jump ? JUMP_MS : HOP_MS),
    );
  }, [state.phase, state.lastLand]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Where each token is drawn right now (mid-hop, mid-glide or resting). */
  const shownSquare = (i: 0 | 1): number => {
    if (glideBoth) return glideBoth[i];
    if (glide && glide.player === i) return glide.square;
    if (state.phase !== 'roll' && !together && state.current === i) return visualSquare;
    return state.players[i].square;
  };

  /**
   * "Everyone wins!" — works from any phase: cancel whatever is in flight, then both tokens
   * glide up to 100 together (same stride glide as the partner's join) and the team wins.
   */
  const skipToWin = () => {
    if (together || state.skipped) return;
    const from: [number, number] = [shownSquare(0), shownSquare(1)];
    clearTimers();
    setShowJump(false);
    setGlide(null);
    setGlideBoth(from);
    setVisualSquare(BOARD_SIZE);
    send({ type: 'SKIP_TO_WIN' });
    setBanner(`Everyone wins! ${teamName} race up to Santa!`);
    const gap = Math.max(...from.map((sq) => BOARD_SIZE - sq));
    const strides = Math.max(1, Math.min(GLIDE_STRIDES, gap));
    for (let k = 1; k <= strides; k++) {
      const at = (sq: number) => sq + Math.round(((BOARD_SIZE - sq) * k) / strides);
      timers.current.push(
        window.setTimeout(() => setGlideBoth([at(from[0]), at(from[1])]), k * GLIDE_STRIDE_MS),
      );
    }
    timers.current.push(
      window.setTimeout(() => {
        setGlideBoth(null);
        setTogether(true);
        setBanner(`${teamName} win together!`);
        timers.current.push(window.setTimeout(finish, CELEBRATE_MS));
      }, strides * GLIDE_STRIDE_MS + HOP_MS),
    );
  };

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
  const finishing = state.phase === 'won-together';
  const vs =
    state.phase === 'roll' || together
      ? null
      : glide ?? { player: state.current, square: visualSquare };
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
            className={`player-chip ${state.current === i && !finishing ? 'is-current' : ''}`}
            style={{ ['--c' as string]: p.colour }}
          >
            <img className="player-chip__token" src={img(players[i].token)} alt="" onError={hideOnError} />
            <span className="player-chip__name">{p.name}</span>
            <span className="player-chip__sq" aria-label="square">
              {(() => {
                const sq = glideBoth ? glideBoth[i] : vs && vs.player === i ? vs.square : p.square;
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
          glideBoth={glideBoth}
          lastLand={showJump ? state.lastLand : null}
          jump={jump}
          celebrate={together}
          current={finishing ? undefined : state.current}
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

        {!together && (
          <button
            type="button"
            className="btn btn--primary btn--skip"
            onClick={skipToWin}
            disabled={state.skipped}
          >
            <span className="btn--skip__label">Everyone wins!</span>
            <span className="btn--skip__caption">press to skip ahead</span>
          </button>
        )}

        <p className="status-line" aria-live="polite">
          {banner ?? (state.phase === 'roll' ? `${current.name}, tap the dice!` : ' ')}
        </p>
      </div>

      {together && (
        <>
          <div className="win-banner" role="status">
            <img className="win-banner__art" src={img('star-badge.png')} alt="" onError={hideOnError} />
            <div>
              <strong>{teamName} win together!</strong>
              <p>But wait. Santa looks worried…</p>
            </div>
          </div>
          <button type="button" className="btn btn--primary btn--big win-cta" onClick={finish}>
            See what's wrong →
          </button>
        </>
      )}
    </section>
  );
}
