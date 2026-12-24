// Endgame test: force dice via Math.random override so a player rolls PAST 100
// (97 + 6, as two faces 3+3), verify they land on 100 (no bounce-back), that BOTH players
// then finish on 100 and win together, and that the win → elf-video transition fires.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const CHROME = '/home/hal/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 9900 + Math.floor(Math.random() * 90);
const URL = process.argv[2] || 'http://127.0.0.1:5199/santas-christmas-rescue/';
mkdirSync('/tmp/eg-' + PORT, { recursive: true });
const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, '--window-size=390,844', '--user-data-dir=/tmp/eg-' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;
const log = (...a) => console.log(...a);

try {
  let targets;
  for (let t = 0; t < 40; t++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.length) break; } catch {} await sleep(250); }
  ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: URL });
  await sleep(1500);

  const fails = [];
  const chipSq = () => evalJs(`[...document.querySelectorAll('.player-chip__sq')].map(e => e.textContent).join(',')`);
  const curName = () => evalJs(`document.querySelector('.player-chip.is-current .player-chip__name').textContent`);
  const status = () => evalJs(`document.querySelector('.status-line').textContent`);

  await evalJs(`document.querySelector('.btn--primary').click()`); await sleep(600);

  // Two dice now: each roll consumes TWO Math.random() calls (first die, then second).
  // The queue holds individual FACES (1..6); Math.random returns (face - 1) / 6 exactly-ish.
  await evalJs(`
    window.__q = [];
    Math.random = () => { const d = window.__q.length ? window.__q.shift() : 1; return (d - 1) / 6 + 0.001; };
  `);
  log('Math.random overridden (two faces per roll). Initial:', await chipSq());

  /** playTurn([a, b]) — queue two faces; the player moves a + b. */
  const playTurn = async ([a, b]) => {
    await evalJs(`window.__q = [${a}, ${b}]`);
    const who = await curName();
    const before = await chipSq();
    await evalJs(`document.querySelector('.btn--roll').click()`);
    for (let w = 0; w < 80; w++) { await sleep(250); if (await evalJs(`!document.querySelector('.btn--roll').disabled || !!document.querySelector('.win-banner')`)) break; }
    const after = await chipSq();
    log(`  ${who} rolls ${a}+${b}=${a + b}: ${before} → ${after}  "${await status()}"`);
    return { who, before, after };
  };

  // Plan: get Clemmie to 97, then roll 6 (3+3) → 103 ≥ 100 → lands on 100 and wins (no bounce-back).
  // Totals are now 2..12, so the path is shorter; each total is written as two faces.
  // Start →(6+6)12 →(5+5)22 →(3+3)28 → candy cane 28→84 →(3+3)90 →(3+4)97.
  // Squares touched (12, 22, 28→84, 90, 97) dodge every other snake/ladder mouth.
  const clemmyPath = [[6, 6], [5, 5], [3, 3], [3, 3], [3, 4]]; // ends at 97
  // Teddy: 5 (2+3) every turn → 5, 10, 15, 20, 25 — all clean squares, so he just trails.
  for (let i = 0; i < clemmyPath.length; i++) {
    await playTurn(clemmyPath[i]);  // Clemmie
    await playTurn([2, 3]); // Teddy, so it's Clemmie's turn again
  }
  log('Clemmie should be at 97 now:', await chipSq(), '| current:', await curName());

  // Overshoot test: Clemmie at 97 rolls 6 → 103 ≥ 100 → lands on 100 and wins immediately (no bounce-back).
  const [beforeW] = (await chipSq()).split(',').map(Number);
  const whoW = await curName();
  if (beforeW !== 97) fails.push(`overshoot precondition: Clemmie not at 97 (at ${beforeW})`);
  if (whoW !== 'Clemmie') fails.push(`overshoot precondition: expected Clemmie's turn, got ${whoW}`);
  log('Win attempt: Clemmie at', beforeW, 'rolls 3+3=6 (97 + 6 = 103 ≥ 100)');
  await playTurn([3, 3]);
  // Cooperative finish: Clemmie reaches 100, Teddy jumps up to join her, and they win together.
  const [cAfter, tAfter] = (await chipSq()).split(',').map(Number);
  const bannerShown = await evalJs(`!!document.querySelector('.win-banner')`);
  const winText = await evalJs(`document.querySelector('.win-banner strong')?.textContent ?? ''`);
  if (cAfter !== 100) fails.push(`overshoot: expected Clemmie on 100, got ${cAfter} (bounced?)`);
  if (tAfter !== 100) fails.push(`win together: expected Teddy on 100 too, got ${tAfter}`);
  if (!bannerShown) fails.push('overshoot: win banner not shown after rolling past 100');
  if (winText !== 'Clemmie and Teddy win together!') fails.push(`win together: banner should read "Clemmie and Teddy win together!", got "${winText}"`);
  log((cAfter === 100 && tAfter === 100 && bannerShown ? 'OVERSHOOT WIN TOGETHER OK' : 'OVERSHOOT WIN TOGETHER FAIL'), `— ${beforeW} + 6 = 103 → Clemmie ${cAfter}, Teddy ${tAfter} | banner: "${winText}"`);

  // watch for .gate (elf video) appearing, and poll the step in localStorage
  let gateSeen = 0, lastStep = '';
  for (let w = 0; w < 60; w++) {
    await sleep(250);
    if (await evalJs(`!!document.querySelector('.gate')`)) gateSeen = 1;
    const st = await evalJs(`JSON.parse(localStorage.getItem('santas-rescue.v1')||'{}').step`);
    if (st !== lastStep) { log('  step →', st); lastStep = st; }
    if (lastStep === 'elf-video') break;
  }
  const finalStep = await evalJs(`JSON.parse(localStorage.getItem('santas-rescue.v1')||'{}').step`);
  const doneArr = await evalJs(`JSON.stringify(JSON.parse(localStorage.getItem('santas-rescue.v1')||'{}').done)`);
  const gateTitle = await evalJs(`document.querySelector('.gate h1')?.textContent`);
  if (finalStep !== 'elf-video') fails.push(`win: expected step elf-video, got ${finalStep}`);
  if (!/\bsnakes\b/.test(doneArr)) fails.push(`win: 'snakes' not in done[] → ${doneArr}`);
  if (!gateSeen) fails.push('win: elf-video gate never rendered');
  log('AFTER WIN: step=', finalStep, '| done=', doneArr, '| gate title=', gateTitle);

  // Reload: progress must persist (kids can pick up where they left off)
  await send('Page.reload'); await sleep(1500);
  const reloaded = await evalJs(`JSON.parse(localStorage.getItem('santas-rescue.v1')||'{}').step`);
  const reloadedGate = await evalJs(`!!document.querySelector('.gate')`);
  if (reloaded !== 'elf-video' || !reloadedGate) fails.push(`persistence: after reload step=${reloaded} gate=${reloadedGate}`);
  log('RELOAD: step=', reloaded, '| gate shown=', reloadedGate);

  // Trail: future dots must be locked; "Game" reachable
  const dots = await evalJs(`[...document.querySelectorAll('.trail__dot')].map(d => d.disabled).join(',')`);
  log('Trail disabled flags (intro,game,elf,wheres,parents,santa):', dots);
  if (dots !== 'false,false,false,true,true,true') fails.push(`trail lock: expected false,false,false,true,true,true got ${dots}`);

  log('FAILS:', fails.length ? fails : 'none');
  log(fails.length === 0 ? 'VERDICT: PASS' : 'VERDICT: FAIL');
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { ws?.close(); } catch {} chrome.kill('SIGKILL'); }
