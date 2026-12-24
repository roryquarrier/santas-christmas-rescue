/**
 * Where's Elf? — answer key + pure tap maths (no React, so scripts/wheres-elf-test.mjs can
 * drive it directly under Node's TypeScript type-stripping).
 */

// ANSWER KEY — verified 2026-12-25 against wheres-elf-scene.png (1536×1024):
// Elfie stands just to the RIGHT of the snowman, lower-middle-right of the scene.
// ELFIE_TARGET: Elfie's centre as fractions of the scene's width (x) and height (y), 0..1 from top-left.
// ELFIE_TAP_RADIUS: kid-friendly hit radius as a fraction of the scene WIDTH. The vertical
// tolerance is derived from the rendered width/height, so the hit zone is a true circle on screen.
export const ELFIE_TARGET = { x: 0.63, y: 0.59 };
export const ELFIE_TAP_RADIUS = 0.1;

/** The scene PNG's natural size. */
export const SCENE_W = 1536;
export const SCENE_H = 1024;

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface Frac {
  x: number;
  y: number;
}

/**
 * Where the PICTURE is actually drawn inside the <img> box. The img uses `object-fit: cover`,
 * so if its box ever drifts from 3:2 the picture overhangs and is centred — account for it.
 */
export function drawnScene(rect: Rect): Rect {
  const scale = Math.max(rect.width / SCENE_W, rect.height / SCENE_H);
  const width = SCENE_W * scale;
  const height = SCENE_H * scale;
  return {
    left: rect.left + (rect.width - width) / 2,
    top: rect.top + (rect.height - height) / 2,
    width,
    height,
  };
}

/**
 * Client tap point → fractions of the scene (0..1 from top-left).
 * `imgRect` must be the scene <img>'s getBoundingClientRect() taken at tap time: that rect
 * already reflects the CURRENT zoom (its size), pan/scroll (its left/top going negative) and
 * any CSS transform (e.g. the miss-shake), so this is correct in every zoom/pan state.
 */
export function tapToSceneFraction(clientX: number, clientY: number, imgRect: Rect): Frac {
  const d = drawnScene(imgRect);
  return { x: (clientX - d.left) / d.width, y: (clientY - d.top) / d.height };
}

/**
 * Is a scene-fraction point inside Elfie's circle? Per-axis tolerances come from the rendered
 * size: rx is the radius as a fraction of width; ry is the SAME on-screen distance as a
 * fraction of height — so on the 1536×1024 landscape the zone stays circular.
 */
export function isElfieHit(f: Frac, imgRect: Rect, target: Frac = ELFIE_TARGET, radius = ELFIE_TAP_RADIUS): boolean {
  const d = drawnScene(imgRect);
  const rx = radius;
  const ry = (radius * d.width) / d.height;
  const nx = (f.x - target.x) / rx;
  const ny = (f.y - target.y) / ry;
  return nx * nx + ny * ny <= 1;
}
