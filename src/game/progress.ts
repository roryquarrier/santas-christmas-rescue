/**
 * Adventure progress — localStorage so the kids can close the tab and pick up
 * where they left off on the night.
 */
export type StepId = 'intro' | 'snakes' | 'elf-video' | 'wheres-elf' | 'parents-video' | 'santa-call';

export const STEP_ORDER: StepId[] = [
  'intro',
  'snakes',
  'elf-video',
  'wheres-elf',
  'parents-video',
  'santa-call',
];

const KEY = 'santas-rescue.v1';

export interface Progress {
  step: StepId;
  done: StepId[];
  /** Highest step index ever unlocked — never goes down on navigation. */
  furthest: number;
  kids: string[];
}

const DEFAULT: Progress = { step: 'intro', done: [], furthest: 0, kids: ['Clemmie', 'Teddy'] };

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT;
    const p = JSON.parse(raw) as Partial<Progress>;
    return {
      step: STEP_ORDER.includes(p.step as StepId) ? (p.step as StepId) : 'intro',
      done: Array.isArray(p.done) ? p.done.filter((d) => STEP_ORDER.includes(d)) : [],
      furthest: typeof p.furthest === 'number' ? Math.min(STEP_ORDER.length - 1, Math.max(0, p.furthest)) : 0,
      kids: Array.isArray(p.kids) && p.kids.length === 2 ? p.kids : DEFAULT.kids,
    };
  } catch {
    return DEFAULT;
  }
}

export function saveProgress(p: Progress) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* private mode — ignore */
  }
}

export function resetProgress() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
