/* ============================================================
   capture.js —— 逐帧采集器
   启动一个 headless Chrome，注入导演脚本，按 1/fps 的时间刻度
   逐帧驱动并截图，输出 frame00001.jpg ...
   用法： node capture.js <fps> <seconds> <outDir> [from] [to]
   ============================================================ */
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

const CHROME = 'C:/Users/53123/AppData/Local/Google/Chrome/Application/chrome.exe';
const SITE = (process.env.TEMP + '/siteprev/index.html').replace(/\\/g, '/');
const DIRECTOR = 'D:/JLU_subjects/AI and society/视频/tools/director.js';
const PORT = 9334;

const FPS = Number(process.argv[2] || 24);
const SECS = Number(process.argv[3] || 90);
const OUT = process.argv[4] || (process.env.TEMP + '/frames');
const FROM = Number(process.argv[5] || 0);
const TO = Number(process.argv[6] || SECS);

const sleep = ms => new Promise(r => setTimeout(r, ms));
function httpGet(url) {
  return new Promise((res, rej) => {
    http.get(url, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(d)); }).on('error', rej);
  });
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const prof = path.join(process.env.TEMP, 'cdp-prof-' + Date.now());
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=' + PORT,
    '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check',
    '--disable-gpu', '--hide-scrollbars', '--disable-background-networking',
    '--disable-lcd-text', '--force-color-profile=srgb',
    '--window-size=1920,1080', 'about:blank'
  ], { stdio: 'ignore' });

  let target = null;
  for (let i = 0; i < 80; i++) {
    try {
      const j = JSON.parse(await httpGet(`http://127.0.0.1:${PORT}/json/list`));
      const pg = j.find(x => x.type === 'page');
      if (pg && pg.webSocketDebuggerUrl) { target = pg; break; }
    } catch (e) { }
    await sleep(150);
  }
  if (!target) { console.log('FAIL: no target'); chrome.kill(); process.exit(1); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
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
      if (m.error) p.rej(new Error(JSON.stringify(m.error))); else p.res(m.result);
    }
  };

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false
  });

  await send('Page.navigate', { url: 'file:///' + SITE + '?cap=1' });
  await sleep(2200);

  // 注入导演脚本
  const code = fs.readFileSync(DIRECTOR, 'utf8');
  const inj = await send('Runtime.evaluate', { expression: code, returnByValue: true });
  if (inj.exceptionDetails) { console.log('INJECT ERR', JSON.stringify(inj.exceptionDetails).slice(0, 400)); }

  // 预热：跑一遍时间轴，让所有状态节点都被创建过
  await send('Runtime.evaluate', { expression: 'window.__measure()', returnByValue: true, awaitPromise: true });
  const Y = (await send('Runtime.evaluate', { expression: 'JSON.stringify(window.__measure())', returnByValue: true })).result.value;
  console.log('scroll anchors:', Y);
  await send('Runtime.evaluate', { expression: 'window.__render(0)', awaitPromise: true });
  await send('Runtime.evaluate', { expression: 'window.__render(90)', awaitPromise: true });
  await send('Runtime.evaluate', { expression: 'window.__render(0)', awaitPromise: true });
  await sleep(300);

  const f0 = Math.round(FROM * FPS), f1 = Math.round(TO * FPS);
  const t0 = Date.now();
  let n = 0;

  for (let f = f0; f < f1; f++) {
    const t = f / FPS;
    await send('Runtime.evaluate', {
      expression: 'window.__render(' + t.toFixed(5) + ')', awaitPromise: true
    });
    const shot = await send('Page.captureScreenshot', {
      format: 'jpeg', quality: 94, captureBeyondViewport: false
    });
    const file = path.join(OUT, 'f' + String(f + 1).padStart(5, '0') + '.jpg');
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    n++;
    if (n % 120 === 0) {
      const el = (Date.now() - t0) / 1000;
      console.log(`  ${n}/${f1 - f0}  ${el.toFixed(1)}s  ${(n / el).toFixed(1)} fps  t=${t.toFixed(1)}`);
    }
  }

  console.log(`done: ${n} frames -> ${OUT}  in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  ws.close(); chrome.kill();
  setTimeout(() => process.exit(0), 300);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });

