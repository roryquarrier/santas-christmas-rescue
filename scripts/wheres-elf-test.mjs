// Where's Elf maths test — drives the pure helpers in src/game/wheresElf.ts directly
// (Node 22.6+/24 strips the TypeScript types). Run: node scripts/wheres-elf-test.mjs
import {
  ELFIE_TARGET,
  ELFIE_TAP_RADIUS,
  tapToSceneFraction,
  isElfieHit,
} from '../src/game/wheresElf.ts';

const fails = [];
const near = (a, b) => Math.abs(a - b) < 1e-9;
const check = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) fails.push(msg); };

// 1. Answer key constants (verified 2026-12-25, Elfie right of the snowman).
check(ELFIE_TARGET.x === 0.63 && ELFIE_TARGET.y === 0.59, `ELFIE_TARGET is {0.63, 0.59} (got ${JSON.stringify(ELFIE_TARGET)})`);
check(ELFIE_TAP_RADIUS === 0.1, `ELFIE_TAP_RADIUS is 0.10 (got ${ELFIE_TAP_RADIUS})`);

// A 390px phone: the viewport window is 360×240 at client (15, 200).
// At zoom z the image is (360z)×(240z); scrolling by (sl, st) moves its rect to (15-sl, 200-st).
const VP = { left: 15, top: 200, w: 360, h: 240 };
const imgRect = (zoom, sl, st) => ({ left: VP.left - sl, top: VP.top - st, width: VP.w * zoom, height: VP.h * zoom });
const elfieOnScreen = (r) => [r.left + ELFIE_TARGET.x * r.width, r.top + ELFIE_TARGET.y * r.height];

const cases = [
  ['no zoom', imgRect(1, 0, 0)],
  ['zoom 2x, centred', imgRect(2, (720 - 360) / 2, (480 - 240) / 2)],
  ['zoom 2x, panned down-right', imgRect(2, 720 - 360, 480 - 240)],
];
for (const [name, r] of cases) {
  const [cx, cy] = elfieOnScreen(r);
  const f = tapToSceneFraction(cx, cy, r);
  check(near(f.x, ELFIE_TARGET.x) && near(f.y, ELFIE_TARGET.y), `${name}: tap ON Elfie at client (${cx.toFixed(1)}, ${cy.toFixed(1)}) → (${f.x.toFixed(3)}, ${f.y.toFixed(3)})`);
  check(isElfieHit(f, r), `${name}: tap on Elfie is a HIT`);
  // Circle is circular on screen: same pixel distance inside on both axes, outside on both axes.
  const px = ELFIE_TAP_RADIUS * r.width;
  check(isElfieHit(tapToSceneFraction(cx + px * 0.9, cy, r), r), `${name}: 0.9R to the right is a hit`);
  check(isElfieHit(tapToSceneFraction(cx, cy + px * 0.9, r), r), `${name}: 0.9R below (same px) is a hit`);
  check(!isElfieHit(tapToSceneFraction(cx + px * 1.1, cy, r), r), `${name}: 1.1R to the right is a miss`);
  check(!isElfieHit(tapToSceneFraction(cx, cy + px * 1.1, r), r), `${name}: 1.1R below (same px) is a miss`);
}

// object-fit: cover — a box that's slightly too tall crops the picture's sides; maths must follow.
{
  const r = { left: 0, top: 0, width: 300, height: 240 }; // 5:4 box, picture drawn 360×240, 30px overhang each side
  const f = tapToSceneFraction(-30 + 0.63 * 360, 0.59 * 240, r);
  check(near(f.x, 0.63) && near(f.y, 0.59), `cover crop: overhang corrected → (${f.x.toFixed(3)}, ${f.y.toFixed(3)})`);
}

console.log('FAILS:', fails.length ? fails : 'none');
console.log(fails.length === 0 ? 'VERDICT: PASS' : 'VERDICT: FAIL');
if (fails.length) process.exitCode = 1;
