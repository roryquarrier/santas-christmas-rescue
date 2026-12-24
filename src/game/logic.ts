/**
 * Christmas Snakes & Ladders — pure game logic.
 * Ported from esl-grammar-games/frontend/src/games/snakes/SnakesLogic.ts
 * (board geometry, boustrophedon mapping, dice, snake/ladder resolution kept;
 * airdrops / shields / questions stripped — slimmed-down brief).
 */

export const BOARD_SIZE = 100;
export const GRID = 10;

export interface Jump {
  from: number;
  to: number;
}

/** Ladders = candy canes. Snakes = "tinsel tangles" (snow-snakes). */
export interface BoardDefinition {
  id: string;
  name: string;
  ladders: Jump[];
  snakes: Jump[];
}

/** Classic 100-square layout — tuned for a ~10-minute kids' game. */
export const CHRISTMAS_BOARD: BoardDefinition = {
  id: 'christmas',
  name: "Santa's Route",
  ladders: [
    { from: 1, to: 38 },
    { from: 4, to: 14 },
    { from: 9, to: 31 },
    { from: 21, to: 42 },
    { from: 28, to: 84 },
    { from: 51, to: 67 },
    { from: 71, to: 92 },
    { from: 80, to: 100 },
  ],
  snakes: [
    { from: 16, to: 6 },
    { from: 47, to: 26 },
    { from: 49, to: 11 },
    { from: 56, to: 53 },
    { from: 62, to: 19 },
    { from: 64, to: 60 },
    { from: 87, to: 24 },
    { from: 93, to: 73 },
    { from: 95, to: 75 },
    { from: 98, to: 78 },
  ],
};

/** Square n (1..100) → grid {row, col} with row 0 at the BOTTOM, snaking left→right. */
export function squareToCoords(square: number): { row: number; col: number } {
  const s = Math.max(1, Math.min(BOARD_SIZE, square)) - 1;
  const row = Math.floor(s / GRID); // 0 = bottom row
  const col = row % 2 === 0 ? s % GRID : GRID - 1 - (s % GRID);
  return { row, col };
}

export function coordsToSquare(row: number, col: number): number {
  const c = row % 2 === 0 ? col : GRID - 1 - col;
  return row * GRID + c + 1;
}

/** A pair of dice faces, each 1..6. The move is their sum (2..12). */
export type DicePair = [number, number];

/** Roll TWO dice: first die, then second (two Math.random() calls, in that order). */
export function rollDice(): DicePair {
  const a = 1 + Math.floor(Math.random() * 6);
  const b = 1 + Math.floor(Math.random() * 6);
  return [a, b];
}

/** Total shown on a pair of dice — this is how far the player moves. */
export function diceTotal(dice: DicePair | null): number {
  return dice ? dice[0] + dice[1] : 0;
}

export type JumpKind = 'ladder' | 'snake' | null;

export interface LandResult {
  final: number;
  jump: JumpKind;
  jumpTo: number | null;
  won: boolean;
}

/**
 * Resolve a landing: apply snake/ladder, detect the win.
 * No bounce-back: any roll that reaches or passes 100 lands on 100 and wins.
 */
export function resolveLanding(start: number, roll: number, board: BoardDefinition): LandResult {
  const landed = Math.min(start + roll, BOARD_SIZE);
  const ladder = board.ladders.find((l) => l.from === landed);
  if (ladder) {
    return { final: ladder.to, jump: 'ladder', jumpTo: ladder.to, won: ladder.to === BOARD_SIZE };
  }
  const snake = board.snakes.find((s) => s.from === landed);
  if (snake) {
    return { final: snake.to, jump: 'snake', jumpTo: snake.to, won: false };
  }
  return { final: landed, jump: null, jumpTo: null, won: landed === BOARD_SIZE };
}

/** 'won-together': one player reached 100, so BOTH players go to 100 and win as a team. */
export type Phase = 'roll' | 'rolling' | 'jumping' | 'landed' | 'won-together';

export interface Player {
  name: string;
  emoji: string;
  colour: string;
  square: number;
}

export interface GameState {
  players: [Player, Player];
  current: 0 | 1;
  phase: Phase;
  dice: DicePair | null;
  /** How far the current player is moving this turn (the dice sum). */
  move: number | null;
  lastLand: LandResult | null;
  /** Who reached 100 first (the partner then joins them on 100). */
  winner: number | null;
  turns: number;
  /** True when the "Everyone wins!" button fast-forwarded the game (both glide to 100 together). */
  skipped: boolean;
}

export type Action =
  | { type: 'ROLL' }
  | { type: 'LANDED' }
  | { type: 'JOIN_TOGETHER' }
  | { type: 'SKIP_TO_WIN' }
  | { type: 'NEXT_TURN' }
  | { type: 'RESET' };

export const DEFAULT_PLAYERS: [Player, Player] = [
  { name: 'Clemmie', emoji: '🧝‍♀️', colour: '#e63946', square: 0 },
  { name: 'Teddy', emoji: '🐻', colour: '#1d6fb8', square: 0 },
];

export function initialState(players: [Player, Player] = DEFAULT_PLAYERS): GameState {
  return {
    players: [players[0], players[1]],
    current: 0,
    phase: 'roll',
    dice: null,
    move: null,
    lastLand: null,
    winner: null,
    turns: 0,
    skipped: false,
  };
}

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'ROLL': {
      if (state.phase !== 'roll') return state;
      const dice = rollDice();
      return { ...state, phase: 'rolling', dice, move: diceTotal(dice), turns: state.turns + 1 };
    }
    case 'LANDED': {
      if (state.phase !== 'rolling') return state;
      const p = state.players[state.current];
      const land = resolveLanding(p.square, state.move ?? 0, CHRISTMAS_BOARD);
      const players = state.players.map((pl, i) =>
        i === state.current ? { ...pl, square: land.final } : pl,
      ) as [Player, Player];
      // Cooperative finish: reaching 100 starts 'won-together'; the partner joins via JOIN_TOGETHER.
      return {
        ...state,
        players,
        lastLand: land,
        phase: land.won ? 'won-together' : land.jump ? 'jumping' : 'landed',
        winner: land.won ? state.current : null,
      };
    }
    case 'JOIN_TOGETHER': {
      // The partner jumps up to 100 too — both players finish on 100 and win as a team.
      if (state.phase !== 'won-together') return state;
      const players = state.players.map((pl) => ({ ...pl, square: BOARD_SIZE })) as [Player, Player];
      return { ...state, players };
    }
    case 'SKIP_TO_WIN': {
      // "Everyone wins!": from ANY phase, both players finish on 100 and win as a team.
      if (state.skipped) return state;
      const players = state.players.map((pl) => ({ ...pl, square: BOARD_SIZE })) as [Player, Player];
      return {
        ...state,
        players,
        phase: 'won-together',
        dice: null,
        move: null,
        lastLand: { final: BOARD_SIZE, jump: null, jumpTo: null, won: true },
        winner: state.current,
        skipped: true,
      };
    }
    case 'NEXT_TURN': {
      if (state.phase !== 'landed' && state.phase !== 'jumping') return state;
      return {
        ...state,
        current: state.current === 0 ? 1 : 0,
        phase: 'roll',
        dice: null,
        move: null,
        lastLand: null,
      };
    }
    case 'RESET':
      return initialState(state.players.map((p) => ({ ...p, square: 0 })) as [Player, Player]);
    default:
      return state;
  }
}
