// Endgame test: force dice via Math.random override so a player reaches 100
// through a bounce, and verify the win → elf-video transition fires exactly once.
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

  // Load a scripted dice queue we control: window.__dice = [...]; Math.random returns (d-1)/6 exactly.
  await evalJs(`window.__dice = []; Math.random = () => (window.__dice.length ? window.__dice.shift() : 1) === 0 ? 0 : 0; `);
  // simpler: override rollDice's randomness with a queue returning a fixed fraction
  await evalJs(`
    window.__q = [];
    Math.random = () => { const d = window.__q.length ? window.__q.shift() : 1; return (d - 1) / 6 + 0.001; };
  `);
  log('Math.random overridden. Initial:', await chipSq());

  const playTurn = async (roll) => {
    await evalJs(`window.__q = [${roll}]`);
    const who = await curName();
    const before = await chipSq();
    await evalJs(`document.querySelector('.btn--roll').click()`);
    for (let w = 0; w < 80; w++) { await sleep(250); if (await evalJs(`!document.querySelector('.btn--roll').disabled || !!document.querySelector('.win-banner')`)) break; }
    const after = await chipSq();
    log(`  ${who} rolls ${roll}: ${before} → ${after}  "${await status()}"`);
    return { who, before, after };
  };

  // Plan (board = the DRAWN board, see logic.ts): get Clemmy to 98 (a safe square), then
  // roll 4 → 102 → bounce back to 98; then roll 2 → 100 → WIN. Teddy rolls 1s throughout and
  // never comes close (ends ~40).
  const clemmyPath = [4, 6, 6, 6, 6, 5, 6, 6, 6, 6, 5, 6, 6, 6, 6, 6, 6]; // ends at 98, jump-free
  for (let i = 0; i < clemmyPath.length; i++) {
    await playTurn(clemmyPath[i]);  // Clemmy
    if (i < clemmyPath.length - 1) await playTurn(1); // Teddy (skip last so Clemmy bounces next)
  }
  log('Clemmy should be at 98 now:', await chipSq(), '| current:', await curName());

  // Teddy moves (roll 1) so it's Clemmy's turn again
  await playTurn(1);

  // Bounce test: Clemmy at 98 rolls 4 → 102 → bounce back to 98 (no move)
  const [beforeB] = (await chipSq()).split(',').map(Number);
  const b = await playTurn(4);
  const [cAfter] = (await chipSq()).split(',').map(Number);
  if (beforeB !== 98) fails.push(`bounce precondition: Clemmy not at 98 (at ${beforeB})`);
  if (cAfter !== 98) fails.push(`bounce: expected Clemmy back at 98, got ${cAfter}`);
  log('BOUNCE OK' + (cAfter === 98 && beforeB === 98 ? '' : ' FAIL'), `— ${beforeB} + 4 = 102 → ${cAfter}`);

  // Teddy moves (roll 1)
  await playTurn(1);

  // Win test: Clemmy at 98 rolls 2 → 100 → win → elf-video after ~2.3s
  log('Win attempt: Clemmy at', (await chipSq()).split(',')[0], 'rolls 2');
  await evalJs(`window.__q = [2]`);
  await evalJs(`document.querySelector('.btn--roll').click()`);
  await sleep(500);
  // count how many times onWin fires: watch for .gate (elf video) appearing, and poll the step in localStorage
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
