/* CDP 探针：验证能否连上 headless Chrome 并截一张图 */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const CHROME = 'C:/Users/53123/AppData/Local/Google/Chrome/Application/chrome.exe';
const PORT = 9333;
const OUT = process.env.TEMP + '/cdp-probe.png';

function get(url) {
  return new Promise((res, rej) => {
    http.get(url, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(d)); }).on('error', rej);
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const prof = path.join(process.env.TEMP, 'cdp-profile-' + Date.now());
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--hide-scrollbars', '--disable-background-networking',
    '--window-size=1920,1080', 'about:blank'
  ], { stdio: 'ignore' });

  let list = null;
  for (let i = 0; i < 60; i++) {
    try {
      const j = JSON.parse(await get(`http://127.0.0.1:${PORT}/json/list`));
      const pg = j.find(x => x.type === 'page');
      if (pg && pg.webSocketDebuggerUrl) { list = pg; break; }
    } catch (e) { /* retry */ }
    await sleep(200);
  }
  if (!list) { console.log('FAIL: no debug target'); chrome.kill(); process.exit(1); }
  console.log('target ok:', list.webSocketDebuggerUrl.slice(0, 60) + '...');

  const ws = new WebSocket(list.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  const send = (method, params) => new Promise((res, rej) => {
    const mid = ++id; pending.set(mid, { res, rej });
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const p = pending.get(m.id); pending.delete(m.id);
      m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result);
    }
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false
  });

  const url = 'file:///' + (process.env.TEMP + '/siteprev/index.html?cap=1').replace(/\\/g, '/');
  await send('Page.navigate', { url });
  await sleep(2500);

  const r = await send('Runtime.evaluate', { expression: 'document.title + " | icons=" + document.querySelectorAll(".c-icon").length', returnByValue: true });
  console.log('page:', r.result.value);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
  console.log('saved', OUT, fs.statSync(OUT).size, 'bytes');

  ws.close(); chrome.kill();
  process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
