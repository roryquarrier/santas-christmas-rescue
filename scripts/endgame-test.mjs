// Endgame test: force dice via Math.random override so a player rolls PAST 100
// (97 + 6), verify they land on 100 and win immediately (no bounce-back),
// and that the win → elf-video transition fires.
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

  // Plan: get Clemmy to 97, then roll 6 → 103 ≥ 100 → lands on 100 and wins (no bounce-back).
  // From Start: Clemmy rolls 1 → ladder to 38. Then rolls to reach 97.
  // 38 + 5 = 43, +6 = 49 (snake 49→11!) avoid. Use: 38 →(2)40 →(3)43 →(4)47 (snake 47→26!) avoid.
  // Safer path from 38: +2=40, +2=42, +2=44, +2=46, +2=48, +2=50, +3=53, +5=58, +5=63, +5=68, +5=73, +5=78, +5=83, +5=88, +5=93 (snake 93→73!) avoid.
  // Use: ...88, +3=91, +4=95 (snake 95→75) avoid. 88 → +2=90, +4=94, +4=98. Good.
  const clemmyPath = [1, 2, 2, 2, 2, 2, 2, 3, 5, 5, 5, 5, 5, 5, 5, 2, 4, 3]; // ends at 97
  // Teddy: just roll 1s (Start→1→ladder 38! → 39 → 40 ...). Fine, he'll trail.
  for (let i = 0; i < clemmyPath.length; i++) {
    await playTurn(clemmyPath[i]);  // Clemmy
    await playTurn(1); // Teddy, so it's Clemmy's turn again
  }
  log('Clemmy should be at 97 now:', await chipSq(), '| current:', await curName());

  // Overshoot test: Clemmy at 97 rolls 6 → 103 ≥ 100 → lands on 100 and wins immediately (no bounce-back).
  const [beforeW] = (await chipSq()).split(',').map(Number);
  const whoW = await curName();
  if (beforeW !== 97) fails.push(`overshoot precondition: Clemmy not at 97 (at ${beforeW})`);
  if (whoW !== 'Clemmy') fails.push(`overshoot precondition: expected Clemmy's turn, got ${whoW}`);
  log('Win attempt: Clemmy at', beforeW, 'rolls 6 (97 + 6 = 103 ≥ 100)');
  await playTurn(6);
  const [cAfter] = (await chipSq()).split(',').map(Number);
  const bannerShown = await evalJs(`!!document.querySelector('.win-banner')`);
  const winText = await evalJs(`document.querySelector('.win-banner strong')?.textContent ?? ''`);
  if (cAfter !== 100) fails.push(`overshoot: expected Clemmy on 100, got ${cAfter} (bounced?)`);
  if (!bannerShown) fails.push('overshoot: win banner not shown after rolling past 100');
  if (!/Clemmy/.test(winText)) fails.push(`overshoot: win banner should name Clemmy, got "${winText}"`);
  log((cAfter === 100 && bannerShown ? 'OVERSHOOT WIN OK' : 'OVERSHOOT WIN FAIL'), `— ${beforeW} + 6 = 103 → ${cAfter} | banner: "${winText}"`);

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
