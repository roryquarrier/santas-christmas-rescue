import { useEffect, useState } from 'react';
import { GRID, squareToCoords, type LandResult, type Player } from '../game/logic';
import { img } from './Illo';

/** Token art per player slot: player 1 is the elf, player 2 the bear. */
const TOKENS = ['token-elf.png', 'token-bear.png'] as const;

/**
 * Where the player token sits inside a square (percent of square size),
 * nudged so two tokens on the same square don't overlap.
 */
function tokenOffset(idx: number, sameSquare: boolean) {
  if (!sameSquare) return { x: 50, y: 50 };
  return idx === 0 ? { x: 32, y: 50 } : { x: 68, y: 50 };
}

export interface BoardProps {
  players: [Player, Player];
  /** Square the moving token is animating to (visual only). */
  visualSquare: { player: 0 | 1; square: number } | null;
  /** Last land, for highlighting the jump. */
  lastLand: LandResult | null;
  /** Whose turn it is, for the lifted token. */
  current?: 0 | 1;
  cell?: number;
}

/**
 * The board is a painting (board-bg.png: 10×10, 1 bottom-left, snaking up to 100).
 * This component only places the two tokens on it via squareToCoords.
 */
export default function Board({ players, visualSquare, lastLand, current, cell = 60 }: BoardProps) {
  const size = GRID * cell;
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (lastLand) setTick((t) => t + 1);
  }, [lastLand]);

  const tokenSquare = (idx: 0 | 1) => {
    if (visualSquare && visualSquare.player === idx) return visualSquare.square;
    return players[idx].square;
  };
  const sameSquare = tokenSquare(0) === tokenSquare(1);

  const ringSquare = lastLand?.jump ? lastLand.final : null;
  const ring = ringSquare ? squareToCoords(ringSquare) : null;

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="board-svg"
      role="img"
      aria-label="Christmas snakes and ladders board, 100 squares"
    >
      <defs>
        {/* token art is a ringed disc on a square cream sheet: keep the disc, drop the corners */}
        <clipPath id="tokenClip" clipPathUnits="objectBoundingBox">
          <circle cx={0.5} cy={0.5} r={0.455} />
        </clipPath>
      </defs>
      <rect className="board-svg__base" x={0} y={0} width={size} height={size} />
      <image
        href={img('board-bg.png')}
        x={0}
        y={0}
        width={size}
        height={size}
        preserveAspectRatio="xMidYMid slice"
      />

      {ring && (
        <rect
          key={tick}
          x={ring.col * cell + 2}
          y={(GRID - 1 - ring.row) * cell + 2}
          width={cell - 4}
          height={cell - 4}
          rx={cell * 0.16}
          className="pulse-ring"
        />
      )}

      {players.map((_p, idx) => {
        const sq = tokenSquare(idx as 0 | 1);
        const pos = sq === 0 ? { row: 0, col: 0 } : squareToCoords(sq);
        const off = tokenOffset(idx, sameSquare);
        const cx = pos.col * cell + (off.x / 100) * cell;
        const cy = (GRID - 1 - pos.row) * cell + (off.y / 100) * cell;
        const startNudge = sq === 0 ? cell * 0.18 : 0;
        const r = cell * 0.42;
        return (
          <g
            key={idx}
            transform={`translate(${cx} ${cy + startNudge})`}
            className={`token ${current === idx ? 'is-current' : ''}`}
          >
            <circle className="token__shadow" cy={cell * 0.08} r={r} />
            <image
              className="token__img"
              href={img(TOKENS[idx])}
              x={-r}
              y={-r}
              width={r * 2}
              height={r * 2}
              preserveAspectRatio="xMidYMid meet"
            />
          </g>
        );
      })}
    </svg>
  );
}
