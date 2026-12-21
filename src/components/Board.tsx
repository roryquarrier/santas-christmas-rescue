import { useEffect, useState } from 'react';
import {
  CHRISTMAS_BOARD,
  GRID,
  squareToCoords,
  type LandResult,
  type Player,
} from '../game/logic';

/**
 * Where the player token sits inside a square (percent of square size),
 * nudged so two tokens on the same square don't overlap.
 */
function tokenOffset(idx: number, sameSquare: boolean) {
  if (!sameSquare) return { x: 50, y: 50 };
  return idx === 0 ? { x: 32, y: 50 } : { x: 68, y: 50 };
}

/** Candy-cane ladder: two rails + rungs, drawn in the board's cell space. */
function Ladder({ from, to, cell }: { from: number; to: number; cell: number }) {
  const a = squareToCoords(from);
  const b = squareToCoords(to);
  // Centre of each square in viewBox units (row 0 = bottom → y flipped)
  const ax = (a.col + 0.5) * cell;
  const ay = (GRID - 1 - a.row + 0.5) * cell;
  const bx = (b.col + 0.5) * cell;
  const by = (GRID - 1 - b.row + 0.5) * cell;
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy);
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  const railGap = cell * 0.22;
  const rungs = Math.max(3, Math.round(len / (cell * 0.45)));

  return (
    <g transform={`translate(${ax} ${ay}) rotate(${angle})`} className="ladder">
      {/* drop shadow */}
      <rect x={-4} y={railGap / 2 + 3} width={len + 8} height={4} rx={2} fill="#000" opacity={0.18} />
      {/* rails — candy cane stripes via dashed stroke */}
      <line
        x1={0} y1={-railGap / 2} x2={len} y2={-railGap / 2}
        stroke="#e63946" strokeWidth={cell * 0.07} strokeLinecap="round"
      />
      <line
        x1={0} y1={-railGap / 2} x2={len} y2={-railGap / 2}
        stroke="#fff" strokeWidth={cell * 0.07} strokeLinecap="round"
        strokeDasharray={`${cell * 0.12} ${cell * 0.14}`}
      />
      <line
        x1={0} y1={railGap / 2} x2={len} y2={railGap / 2}
        stroke="#e63946" strokeWidth={cell * 0.07} strokeLinecap="round"
      />
      <line
        x1={0} y1={railGap / 2} x2={len} y2={railGap / 2}
        stroke="#fff" strokeWidth={cell * 0.07} strokeLinecap="round"
        strokeDasharray={`${cell * 0.12} ${cell * 0.14}`}
      />
      {/* rungs */}
      {Array.from({ length: rungs }).map((_, i) => {
        const x = ((i + 0.5) / rungs) * len;
        return (
          <line
            key={i} x1={x} y1={-railGap / 2} x2={x} y2={railGap / 2}
            stroke="#f4e9d8" strokeWidth={cell * 0.05} strokeLinecap="round"
          />
        );
      })}
    </g>
  );
}

/**
 * Tinsel "snow-snake": a wavy green/gold path from head (top) to tail.
 * Drawn as a thick stroked S-curve so it reads as a snake, not a line.
 */
function TinselSnake({ from, to, cell }: { from: number; to: number; cell: number }) {
  const a = squareToCoords(from);
  const b = squareToCoords(to);
  const ax = (a.col + 0.5) * cell;
  const ay = (GRID - 1 - a.row + 0.5) * cell;
  const bx = (b.col + 0.5) * cell;
  const by = (GRID - 1 - b.row + 0.5) * cell;
  // Perpendicular offset for a visible S-bend
  const dx = bx - ax;
  const dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const bend = Math.min(cell * 1.4, len * 0.25);
  const c1x = ax + dx * 0.3 + nx * bend;
  const c1y = ay + dy * 0.3 + ny * bend;
  const c2x = ax + dx * 0.7 - nx * bend;
  const c2y = ay + dy * 0.7 - ny * bend;
  const d = `M ${ax} ${ay} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${bx} ${by}`;

  return (
    <g className="snake">
      {/* shadow */}
      <path d={d} fill="none" stroke="#000" strokeOpacity={0.18} strokeWidth={cell * 0.19} strokeLinecap="round" transform="translate(3 4)" />
      {/* body */}
      <path d={d} fill="none" stroke="#2a9d3f" strokeWidth={cell * 0.17} strokeLinecap="round" />
      {/* tinsel glint */}
      <path d={d} fill="none" stroke="#ffd166" strokeWidth={cell * 0.06} strokeLinecap="round" strokeDasharray={`${cell * 0.1} ${cell * 0.22}`} />
      {/* head */}
      <circle cx={ax} cy={ay} r={cell * 0.15} fill="#2a9d3f" stroke="#1b6e2d" strokeWidth={2} />
      <circle cx={ax - cell * 0.06} cy={ay - cell * 0.05} r={cell * 0.035} fill="#fff" />
      <circle cx={ax + cell * 0.06} cy={ay - cell * 0.05} r={cell * 0.035} fill="#fff" />
      <circle cx={ax - cell * 0.06} cy={ay - cell * 0.05} r={cell * 0.018} fill="#0b1d3a" />
      <circle cx={ax + cell * 0.06} cy={ay - cell * 0.05} r={cell * 0.018} fill="#0b1d3a" />
      {/* santa hat on the head — it's a CHRISTMAS snake */}
      <path
        d={`M ${ax - cell * 0.16} ${ay - cell * 0.12} Q ${ax} ${ay - cell * 0.42} ${ax + cell * 0.16} ${ay - cell * 0.12} Z`}
        fill="#e63946"
      />
      <circle cx={ax + cell * 0.05} cy={ay - cell * 0.4} r={cell * 0.05} fill="#fff" />
    </g>
  );
}

/** Soft radial highlight so the board isn't a flat fill. */
function SquareCell({ n, cell }: { n: number; cell: number }) {
  const { row, col } = squareToCoords(n);
  const x = col * cell;
  const y = (GRID - 1 - row) * cell;
  const isSpecial = n === 1 || n === 100;
  const tint = isSpecial ? '#ffe08a' : (row + col) % 2 === 0 ? '#fbf3e4' : '#f1e3c8';
  const showNumber = true;
  return (
    <g>
      <rect
        x={x + 1} y={y + 1} width={cell - 2} height={cell - 2} rx={cell * 0.12}
        fill={tint} stroke="#c9a96e" strokeWidth={1}
      />
      {showNumber && (
        <text
          x={x + cell * 0.12} y={y + cell * 0.3}
          fontSize={cell * 0.22} fontWeight={700} fill="#7a5a2b" fontFamily="system-ui, sans-serif"
        >
          {n}
        </text>
      )}
      {n === 1 && (
        <text x={x + cell / 2} y={y + cell * 0.72} fontSize={cell * 0.3} textAnchor="middle">🏠</text>
      )}
      {n === 100 && (
        <text x={x + cell / 2} y={y + cell * 0.78} fontSize={cell * 0.42} textAnchor="middle">🎅</text>
      )}
    </g>
  );
}

export interface BoardProps {
  players: [Player, Player];
  /** Square the moving token is animating to (visual only). */
  visualSquare: { player: 0 | 1; square: number } | null;
  /** Last land, for highlighting the jump. */
  lastLand: LandResult | null;
  current?: 0 | 1;
  cell?: number;
}

export default function Board({ players, visualSquare, lastLand, cell = 60 }: BoardProps) {
  const size = GRID * cell;
  const [tick, setTick] = useState(0);

  // Gentle pulse on the jump highlight, CSS-driven; this just forces re-render on land.
  useEffect(() => {
    if (lastLand) setTick((t) => t + 1);
  }, [lastLand]);

  const tokenSquare = (idx: 0 | 1) => {
    if (visualSquare && visualSquare.player === idx) return visualSquare.square;
    return players[idx].square;
  };
  const sameSquare = tokenSquare(0) === tokenSquare(1);

  return (
    <svg
      viewBox={`0 0 ${size} ${size}`}
      className="board-svg"
      role="img"
      aria-label="Christmas snakes and ladders board, 100 squares"
    >
      <defs>
        <radialGradient id="boardGlow" cx="50%" cy="40%" r="70%">
          <stop offset="0%" stopColor="#fff8ea" />
          <stop offset="100%" stopColor="#f3e2c4" />
        </radialGradient>
        <filter id="tokenShadow" x="-50%" y="-50%" width="200%" height="200%">
          <feDropShadow dx="0" dy={cell * 0.08} stdDeviation={cell * 0.06} floodColor="#000" floodOpacity={0.35} />
        </filter>
      </defs>

      {/* frame */}
      <rect x={-8} y={-8} width={size + 16} height={size + 16} rx={18} fill="#0b1d3a" />
      <rect x={0} y={0} width={size} height={size} rx={10} fill="url(#boardGlow)" />

      {/* squares */}
      {Array.from({ length: 100 }, (_, i) => (
        <SquareCell key={i + 1} n={i + 1} cell={cell} />
      ))}

      {/* highlight landed square */}
      {lastLand && lastLand.jump && (
        <rect
          key={tick}
          x={squareToCoords(lastLand.jump ? (lastLand.jump === 'ladder' ? lastLand.final : lastLand.jumpTo ?? lastLand.final) : lastLand.final).col * cell + 1}
          y={(GRID - 1 - squareToCoords(lastLand.jump === 'ladder' ? lastLand.final : lastLand.jumpTo ?? lastLand.final).row) * cell + 1}
          width={cell - 2} height={cell - 2} rx={cell * 0.12}
          fill="none" stroke="#e63946" strokeWidth={4}
          className="pulse-ring"
        />
      )}

      {/* ladders then snakes on top */}
      {CHRISTMAS_BOARD.ladders.map((l) => (
        <Ladder key={`l${l.from}`} from={l.from} to={l.to} cell={cell} />
      ))}
      {CHRISTMAS_BOARD.snakes.map((s) => (
        <TinselSnake key={`s${s.from}`} from={s.from} to={s.to} cell={cell} />
      ))}

      {/* tokens */}
      {players.map((p, idx) => {
        const sq = tokenSquare(idx as 0 | 1);
        const pos = sq === 0 ? { row: 0, col: 0 } : squareToCoords(sq);
        const off = tokenOffset(idx, sameSquare);
        const cx = pos.col * cell + (off.x / 100) * cell;
        const cy = (GRID - 1 - pos.row) * cell + (off.y / 100) * cell;
        const startNudge = sq === 0 ? cell * 0.18 : 0;
        const isCurrent = false; // current player ring drawn by parent via class
        return (
          <g key={idx} transform={`translate(${cx} ${cy + startNudge})`} filter="url(#tokenShadow)" className="token">
            <circle r={cell * 0.40} fill={p.colour} stroke="#fff" strokeWidth={cell * 0.06} />
            <text x={0} y={cell * 0.15} fontSize={cell * 0.44} textAnchor="middle">{p.emoji}</text>
            {isCurrent && <circle r={cell * 0.42} fill="none" stroke="#ffd166" strokeWidth={3} />}
          </g>
        );
      })}
    </svg>
  );
}

