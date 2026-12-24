// Gameplay test: drive the real built site through several turns via CDP and
// verify the reducer + animation chain advances correctly.
// Two dice now: each roll shows two faces (1..6) and moves their sum (2..12), so
// where a roll is forced the Math.random override must supply two faces per roll
// (first die, then second). This test rolls for real, so it only checks invariants.
import { spawn } from 'node:child_process';
import { mkdirSync, cpSync } from 'node:fs';

const CHROME = '/home/hal/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 9800 + Math.floor(Math.random() * 100);
const URL = process.argv[2] || 'http://127.0.0.1:5199/santas-christmas-rescue/';
mkdirSync('/tmp/gp-' + PORT, { recursive: true });

const chrome = spawn(CHROME, ['--headless=new', '--no-sandbox', '--disable-gpu', `--remote-debugging-port=${PORT}`, '--window-size=390,844', '--user-data-dir=/tmp/gp-' + PORT, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params })); });
const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true })).result.value;

try {
  let targets;
  for (let t = 0; t < 40; t++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.length) break; } catch {} await sleep(250); }
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); } };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: URL });
  await sleep(1500);

  const errors = [];
  ws.addEventListener('message', (ev) => { try { const m = JSON.parse(ev.data); if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || '')); } catch {} });

  const log = (...a) => console.log(...a);

  // 1. Intro → game
  await evalJs(`document.querySelector('.btn--primary').click()`);
  await sleep(800);
  log('STEP intro→game:', await evalJs(`!!document.querySelector('.btn--roll') ? 'OK roll button present' : 'FAIL'`));
  log('DICE in roll button:', await evalJs(`document.querySelectorAll('.btn--roll .dice').length`), '(expect 2)');

  const chipState = () => evalJs(`[...document.querySelectorAll('.player-chip')].map(c => c.querySelector('.player-chip__name').textContent + ':' + c.querySelector('.player-chip__sq').textContent + (c.classList.contains('is-current') ? '*' : '')).join(' | ')`);
  const noteText = () => evalJs(`document.querySelector('.board-note')?.textContent ?? '(no note)'`);

  log('INITIAL:', await chipState(), '|| note:', await noteText());

  // 2. Play several turns: click roll, wait for the button to be re-enabled (next player's turn)
  let turns = 0, stuck = 0;
  const fails = [];
  let lastCurrent = -1;
  const parseChips = (s) => s.split(' | ').map((c) => { const [name, rest] = c.split(':'); return { name, sq: rest.replace('*', ''), cur: rest.endsWith('*') }; });

  // 1b. Two dice must render side by side inside the roll button.
  const diceCount = await evalJs(`document.querySelectorAll('.btn--roll .dice').length`);
  if (diceCount !== 2) fails.push(`expected 2 dice in the roll button, got ${diceCount}`);

  // 1c. "Jump ahead +10": small secondary button, same landing pipeline, ends the turn.
  if (!(await evalJs(`!!document.querySelector('.btn--jump')`))) {
    fails.push('jump-ahead button missing');
  } else {
    const jLabel = await evalJs(`document.querySelector('.btn--jump').textContent`);
    const jAria = await evalJs(`document.querySelector('.btn--jump').getAttribute('aria-label')`);
    const beforeJump = await chipState();
    const jIdx = parseChips(beforeJump).findIndex((c) => c.cur);
    await evalJs(`document.querySelector('.btn--jump').click()`);
    await sleep(300);
    const disabledMid = await evalJs(`document.querySelector('.btn--jump').disabled`);
    for (let w = 0; w < 60; w++) { await sleep(250); if (await evalJs(`!document.querySelector('.btn--roll').disabled`)) break; }
    const afterJump = await chipState();
    const jChips = parseChips(afterJump);
    log(`JUMP AHEAD ("${jLabel}" / aria="${jAria}"): ${beforeJump}  →  ${afterJump}`);
    const disabledAfter = await evalJs(`document.querySelector('.btn--jump').disabled`);
    if (jAria !== 'Jump ahead 10 squares') fails.push(`jump ahead: aria-label is "${jAria}"`);
    if (!/Jump ahead \+10/.test(jLabel)) fails.push(`jump ahead: label is "${jLabel}"`);
    if (!disabledMid) fails.push('jump ahead: button stayed enabled during the move');
    if (jChips[jIdx].sq !== '10') fails.push(`jump ahead: expected square 10 from Start, got "${jChips[jIdx].sq}"`);
    if (jChips.findIndex((c) => c.cur) === jIdx) fails.push('jump ahead: turn should pass to the other player');
    if (disabledAfter) fails.push('jump ahead: button should be enabled for the next player');
  }

  for (let i = 0; i < 30; i++) {
    const enabled = await evalJs(`!document.querySelector('.btn--roll').disabled`);
    if (!enabled) { log(`  turn ${i}: roll button disabled unexpectedly — waiting`); await sleep(1500); }
    const before = await chipState();
    const curIdx = parseChips(before).findIndex((c) => c.cur);
    // record the roll from the status line after the move
    await evalJs(`document.querySelector('.btn--roll').click()`);
    await sleep(350);
    const rolledTxt = await evalJs(`document.querySelector('.btn__label').textContent`);
    const rolled = parseInt((rolledTxt.match(/\d+/) || [])[0] || '0', 10);
    let ok = false;
    for (let w = 0; w < 60; w++) { await sleep(250); if (await evalJs(`!document.querySelector('.btn--roll').disabled || !!document.querySelector('.win-banner')`)) { ok = true; break; } }
    const after = await chipState();
    const status = await evalJs(`document.querySelector('.status-line').textContent`);
    turns++;
    log(`TURN ${turns}: ${before}  →  ${after}   rolled=${rolled} status="${status}"  ${ok ? '' : '⚠️ STUCK?'}`);

    // ---- invariants ----
    const chips = parseChips(after);
    for (const c of chips) {
      if (c.sq !== '•' && c.sq !== 'Start') {
        const n = Number(c.sq);
        if (!Number.isInteger(n) || n < 1 || n > 100) fails.push(`turn ${turns}: ${c.name} at non-integer square "${c.sq}"`);
      }
    }
    if (/NaN/.test(after) || /NaN/.test(status)) fails.push(`turn ${turns}: NaN in UI`);
    // turn must alternate (unless won)
    const nowCur = chips.findIndex((c) => c.cur);
    if (!(await evalJs(`!!document.querySelector('.win-banner')`))) {
      if (nowCur === curIdx) fails.push(`turn ${turns}: current player did not alternate (${curIdx} → ${nowCur})`);
      if (lastCurrent !== -1 && nowCur === lastCurrent) fails.push(`turn ${turns}: same player twice`);
    }
    lastCurrent = nowCur;
    // sum of two dice is always 2..12
    if (rolled < 2 || rolled > 12) fails.push(`turn ${turns}: roll total ${rolled} outside 2..12`);
    // The mover's square must change — no bounce-back, so every roll moves you — unless a
    // tinsel tangle drops them back onto the square they started from (e.g. 6 +10 → 16 → 6).
    const moverBefore = Number(parseChips(before)[curIdx].sq === '•' || parseChips(before)[curIdx].sq === 'Start' ? 0 : parseChips(before)[curIdx].sq);
    const moverAfter = chips[curIdx].sq === '•' || chips[curIdx].sq === 'Start' ? 0 : Number(chips[curIdx].sq);
    if (moverAfter === moverBefore && !/[Tt]insel tangle/.test(status)) fails.push(`turn ${turns}: ${chips[curIdx].name} didn't move (roll ${rolled}, ${moverBefore}→${moverAfter})`);

    if (!ok) stuck++;
    if (await evalJs(`!!document.querySelector('.win-banner')`)) { log('WIN reached at turn', turns); break; }
  }

  // 3. Token positions match reducer positions (sample the SVG token transforms)
  const tokens = await evalJs(`[...document.querySelectorAll('.token text')].map(t => t.textContent).join(',')`);
  log('TOKENS on board:', tokens);

  // 4. Progress persisted?
  log('localStorage:', await evalJs(`localStorage.getItem('santas-rescue.v1')`));

  // 5. Trail reachability: tap "Start" then verify Game still reachable
  await evalJs(`document.querySelector('.trail__dot').click()`); await sleep(400);
  log('After tapping Start: intro shown?', await evalJs(`!!document.querySelector('.intro')`), '| game dot disabled?', await evalJs(`document.querySelectorAll('.trail__dot')[1].disabled`));
  await evalJs(`document.querySelectorAll('.trail__dot')[1].click()`); await sleep(400);
  log('Back to game via trail:', await evalJs(`!!document.querySelector('.btn--roll') ? 'OK' : 'FAIL — game not reachable'`));

  log('RUNTIME ERRORS:', errors.length ? errors : 'none');
  log('INVARIANT FAILS:', fails.length ? fails : 'none');
  log(stuck === 0 && errors.length === 0 && fails.length === 0 ? 'VERDICT: PASS' : `VERDICT: FAIL (stuck=${stuck}, errors=${errors.length}, fails=${fails.length})`);
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
finally { try { ws?.close(); } catch {} chrome.kill('SIGKILL'); }
