// Headless screenshot via Playwright's cached Chromium + raw CDP (no npm dep).
// usage: node shot.mjs <url> <out.png> [width] [height] [clickSelector] [waitMs]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const [url, out, w = '390', h = '844', clickSel = '', waitMs = '800'] = process.argv.slice(2);
const CHROME = process.env.CHROME_BIN || '/home/hal/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome';
const PORT = 9400 + Math.floor(Math.random() * 400);
mkdirSync(dirname(out), { recursive: true });

const chrome = spawn(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  `--remote-debugging-port=${PORT}`, `--window-size=${w},${h}`,
  '--user-data-dir=/tmp/shot-' + PORT, 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0;
const pending = new Map();
function send(method, params = {}, sessionId) {
  return new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, { res, rej });
    ws.send(JSON.stringify({ id: i, method, params, sessionId }));
  });
}

try {
  let targets;
  for (let t = 0; t < 40; t++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json`);
      targets = await r.json();
      if (targets.length) break;
    } catch {}
    await sleep(250);
  }
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result);
    }
  };
  const S = undefined; // flat session (page-level ws)
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: +w, height: +h, deviceScaleFactor: 2, mobile: +w < 600 });
  await send('Page.navigate', { url });
  await sleep(+waitMs);
  if (clickSel) {
    await send('Runtime.evaluate', { expression: `document.querySelector(${JSON.stringify(clickSel)})?.click()` });
    await sleep(900);
  }
  const shot = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  writeFileSync(out, Buffer.from(shot.data, 'base64'));
  // also dump any console errors + page text summary
  const txt = await send('Runtime.evaluate', { expression: 'document.body.innerText.slice(0,600)', returnByValue: true });
  console.log('TEXT>>', txt.result.value.replace(/\n+/g, ' | '));
  console.log('SAVED', out);
} catch (e) {
  console.error('ERR', e.message);
  process.exitCode = 1;
} finally {
  try { ws?.close(); } catch {}
  chrome.kill('SIGKILL');
}
