/* 读取时间轴上的关键数值：一致性分、滑块值、详情 id
   用于核对"分数随参数变化"的叙事是否与画面一致 */
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const path = require('path');

const CHROME = 'C:/Users/53123/AppData/Local/Google/Chrome/Application/chrome.exe';
const SITE = (process.env.TEMP + '/siteprev/index.html').replace(/\\/g, '/');
const DIRECTOR = 'D:/JLU_subjects/AI and society/视频/tools/director.js';
const PORT = 9335;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const httpGet = u => new Promise((res, rej) => { http.get(u, r => { let d=''; r.on('data', c=>d+=c); r.on('end', ()=>res(d)); }).on('error', rej); });

(async () => {
  const prof = path.join(process.env.TEMP, 'cdp-probe-' + Date.now());
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=' + PORT, '--user-data-dir=' + prof,
    '--no-first-run', '--disable-gpu', '--window-size=1920,1080', 'about:blank'], { stdio: 'ignore' });
  let target = null;
  for (let i = 0; i < 80; i++) {
    try { const j = JSON.parse(await httpGet(`http://127.0.0.1:${PORT}/json/list`)); const pg = j.find(x => x.type === 'page'); if (pg) { target = pg; break; } } catch (e) {}
    await sleep(150);
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  let id = 0; const pend = new Map();
  const send = (m, p) => new Promise((res, rej) => { const i = ++id; pend.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method: m, params: p || {} })); });
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.id && pend.has(m.id)) { const p = pend.get(m.id); pend.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'file:///' + SITE + '?cap=1' });
  await sleep(2200);
  await send('Runtime.evaluate', { expression: fs.readFileSync(DIRECTOR, 'utf8') });
  await send('Runtime.evaluate', { expression: 'window.__measure()', returnByValue: true });
  const times = process.argv.slice(2).map(Number);
  for (const t of times) {
    await send('Runtime.evaluate', { expression: `window.__render(${t})`, awaitPromise: true });
    const r = await send('Runtime.evaluate', { expression:
      `JSON.stringify({score: document.getElementById('score').textContent, w: document.getElementById('sl_weight')?.value, sl: document.getElementById('sl_slant')?.value, tail: document.getElementById('sl_tail')?.value, en: document.getElementById('sl_entry')?.value, detail: !!document.querySelector('.detail.open')})`,
      returnByValue: true });
    console.log(t.toFixed(1).padStart(5), r.result.value);
  }
  ws.close(); chrome.kill(); setTimeout(() => process.exit(0), 200);
})();
