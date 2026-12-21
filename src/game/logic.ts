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
  // These match the snakes and ladders DRAWN on assets/img/board-bg.png — read the picture,
  // play the game. Single jump per landing: a ladder top that is also a snake head is safe.
  ladders: [
    { from: 5, to: 16 },
    { from: 9, to: 29 },
    { from: 19, to: 39 },
    { from: 32, to: 49 },
    { from: 44, to: 65 },
    { from: 56, to: 76 },
    { from: 61, to: 81 },
  ],
  snakes: [
    { from: 25, to: 15 },
    { from: 27, to: 13 },
    { from: 36, to: 17 },
    { from: 42, to: 23 },
    { from: 53, to: 34 },
    { from: 67, to: 54 },
    { from: 73, to: 68 },
    { from: 76, to: 57 },
    { from: 89, to: 72 },
    { from: 97, to: 78 },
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

export function rollDice(): number {
  return 1 + Math.floor(Math.random() * 6);
}

export type JumpKind = 'ladder' | 'snake' | null;

export interface LandResult {
  final: number;
  jump: JumpKind;
  jumpTo: number | null;
  won: boolean;
}

/** Resolve a landing: apply snake/ladder, detect the win (exact or overshoot → bounce). */
export function resolveLanding(start: number, roll: number, board: BoardDefinition): LandResult {
  const target = start + roll;
  // Bounce rule: overshooting 100 sends you back the extra squares.
  const landed = target > BOARD_SIZE ? BOARD_SIZE - (target - BOARD_SIZE) : target;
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

export type Phase = 'roll' | 'rolling' | 'moving' | 'jumping' | 'landed' | 'won';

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
  dice: number | null;
  lastLand: LandResult | null;
  winner: number | null;
  turns: number;
}

export type Action =
  | { type: 'ROLL' }
  | { type: 'LANDED' }
  | { type: 'NEXT_TURN' }
  | { type: 'RESET' };

export const DEFAULT_PLAYERS: [Player, Player] = [
  { name: 'Clemmy', emoji: '🧝‍♀️', colour: '#e63946', square: 0 },
  { name: 'Teddy', emoji: '🐻', colour: '#1d6fb8', square: 0 },
];

export function initialState(players: [Player, Player] = DEFAULT_PLAYERS): GameState {
  return {
    players: [players[0], players[1]],
    current: 0,
    phase: 'roll',
    dice: null,
    lastLand: null,
    winner: null,
    turns: 0,
  };
}

export function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'ROLL': {
      if (state.phase !== 'roll') return state;
      const dice = rollDice();
      return { ...state, phase: 'rolling', dice, turns: state.turns + 1 };
    }
    case 'LANDED': {
      if (state.phase !== 'rolling' && state.phase !== 'moving') return state;
      const p = state.players[state.current];
      const land = resolveLanding(p.square, state.dice ?? 0, CHRISTMAS_BOARD);
      const players = state.players.map((pl, i) =>
        i === state.current ? { ...pl, square: land.final } : pl,
      ) as [Player, Player];
      return {
        ...state,
        players,
        lastLand: land,
        phase: land.won ? 'won' : land.jump ? 'jumping' : 'landed',
        winner: land.won ? state.current : null,
      };
    }
    case 'NEXT_TURN': {
      if (state.phase !== 'landed' && state.phase !== 'jumping') return state;
      return {
        ...state,
        current: state.current === 0 ? 1 : 0,
        phase: 'roll',
        dice: null,
        lastLand: null,
      };
    }
    case 'RESET':
      return initialState(state.players.map((p) => ({ ...p, square: 0 })) as [Player, Player]);
    default:
      return state;
  }
}
