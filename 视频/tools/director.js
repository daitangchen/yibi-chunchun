/* ============================================================
   director.js —— 视频导演脚本（注入了站点页面的时间轴）
   页面本身不动，这里只通过公开的 DOM 接口驱动：
   滚动 / 开详情 / 切渲染模式 / 点吉祥物 / 拖滑块
   全部状态都是 t 的函数，所以逐帧采集是确定性的。
   ============================================================ */
(function () {
  'use strict';

  /* ---------- 视频模式样式 ---------- */
  var css = document.createElement('style');
  css.textContent = [
    'html.cap .wrap{max-width:1640px;padding:0 64px}',
    'html.cap .hero{padding:92px 0 30px;min-height:100vh}',
    'html.cap .sec{padding:74px 0 0}',
    'html.cap .sec-head{margin-bottom:38px;padding-bottom:18px}',
    'html.cap .cards{gap:14px}',
    'html.cap .card{padding:16px 18px 14px}',
    'html.cap .lab-stage{aspect-ratio:auto;height:424px}',
    'html.cap .lab{gap:40px}',
    'html.cap .card .fig-wrap{height:118px;margin-bottom:8px}',
    'html.cap .d-grid{gap:56px}',
    'html.cap .detail{background:rgba(4,9,16,.985)}',
    'html.cap .top{display:none}',
    'html.cap .scroll-cue{display:none}',
    'html.cap .hero .lede{max-width:520px;font-size:17px}',
    'html.cap .foot{margin-top:60px}',
    '#vcap{position:fixed;left:0;right:0;bottom:60px;z-index:900;text-align:center;',
    '  font:700 42px/1.4 "PingFang SC","Microsoft YaHei",sans-serif;color:#fff;',
    '  letter-spacing:.045em;text-shadow:0 3px 28px rgba(0,0,0,.95),0 0 2px rgba(0,0,0,.9);',
    '  pointer-events:none;opacity:0;transition:none}',
    '#vcap b{color:#FFD172;font-weight:700}',
    '#vmark{position:fixed;left:44px;top:30px;z-index:900;font:600 15px/1 "PingFang SC",sans-serif;',
    '  letter-spacing:.22em;color:rgba(233,241,250,.55);pointer-events:none;opacity:0}',
    '#vmark i{font-style:normal;color:#C8323C}',
    '#vbar{position:fixed;left:0;bottom:0;height:3px;width:0;background:linear-gradient(90deg,#C8323C,#FFD172);',
    '  z-index:901;opacity:0;pointer-events:none}',
    '#vout{position:fixed;inset:0;z-index:950;background:#050A12;opacity:0;pointer-events:none;',
    '  display:flex;flex-direction:column;align-items:center;justify-content:center;gap:0}',
    '#vout img{width:150px;margin-bottom:34px;opacity:.92}',
    '#vout h1{font:800 88px/1 "PingFang SC","Microsoft YaHei",sans-serif;color:#E9F1FA;letter-spacing:.06em}',
    '#vout h1 em{font-style:normal;color:#C8323C}',
    '#vout p{font:500 15px/2 "PingFang SC",sans-serif;color:#7D95B5;letter-spacing:.16em;margin-top:26px}',
    '#vout small{font:400 13px/2 "PingFang SC",sans-serif;color:#43597A;letter-spacing:.05em;margin-top:16px;',
    '  max-width:760px;text-align:center}',
    '#vscrim{position:fixed;left:0;right:0;bottom:0;height:262px;z-index:895;pointer-events:none;',
    '  background:linear-gradient(to top,rgba(4,9,16,.94) 0%,rgba(4,9,16,.72) 42%,rgba(4,9,16,0) 100%);opacity:0}',
    '#vgn{position:fixed;inset:0;z-index:890;pointer-events:none;opacity:0;',
    '  box-shadow:inset 0 0 260px 40px rgba(0,0,0,.55)}'
  ].join('\n');
  document.head.appendChild(css);

  /* ---------- 覆盖层 ---------- */
  var cap = document.createElement('div'); cap.id = 'vcap'; document.body.appendChild(cap);
  var mark = document.createElement('div'); mark.id = 'vmark';
  mark.innerHTML = '<i>一笔</i>春城 &nbsp;·&nbsp; CHANGCHUN 2027'; document.body.appendChild(mark);
  var bar = document.createElement('div'); bar.id = 'vbar'; document.body.appendChild(bar);
  var gn = document.createElement('div'); gn.id = 'vgn'; document.body.appendChild(gn);
  var scrim = document.createElement('div'); scrim.id = 'vscrim'; document.body.appendChild(scrim);

  var out = document.createElement('div'); out.id = 'vout';
  out.innerHTML = '<img src="assets/emblem.png" alt="">' +
    '<h1><em>一笔</em>春城</h1>' +
    '<p>用会徽的一笔，写十二项冰雪，画两个伙伴</p>' +
    '<small>非官方概念设计 · 吉林大学《AI 与社会》课程作业<br>' +
    '会徽「春长」版权归长春大冬会执委会所有，此处仅作分析引用</small>';
  document.body.appendChild(out);

  document.documentElement.style.scrollBehavior = 'auto';

  /* ---------- 工具 ---------- */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, k) { return a + (b - a) * k; }
  function ss(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }
  function seg(t, a, b) { return clamp((t - a) / (b - a), 0, 1); }

  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return [].slice.call(document.querySelectorAll(s)); };
  function topOf(id) {
    var e = document.getElementById(id);
    return e ? e.getBoundingClientRect().top + window.pageYOffset : 0;
  }
  function click(sel) { var e = $(sel); if (e) e.click(); return !!e; }
  function setSlider(k, v) {
    var e = $('#sl_' + k); if (!e) return;
    e.value = v;
    e.dispatchEvent(new Event('input', { bubbles: true }));
  }

  /* ---------- 位置 ---------- */
  var Y = {};
  function measure() {
    Y.events = Math.max(0, topOf('events') - 118);
    Y.lab = Math.max(0, topOf('lab') - 132);
    Y.pals = Math.max(0, topOf('pals') - 150);
    Y.max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  /* ---------- 时间轴 ---------- */
  var SCROLL_KF = [
    [0, 0], [11.0, 0], [16.6, 'events'], [24, 'events'], [49.5, 'events'],
    [54.4, 'lab'], [57, 'lab'], [75, 'lab'], [79.6, 'pals'], [90, 'pals']
  ];
  function scrollAt(t) {
    var a = SCROLL_KF[0], b = SCROLL_KF[0];
    for (var i = 0; i < SCROLL_KF.length - 1; i++) {
      if (t >= SCROLL_KF[i][0] && t <= SCROLL_KF[i + 1][0]) { a = SCROLL_KF[i]; b = SCROLL_KF[i + 1]; break; }
    }
    if (t > SCROLL_KF[SCROLL_KF.length - 1][0]) { a = b = SCROLL_KF[SCROLL_KF.length - 1]; }
    var ya = a[1] === 'events' ? Y.events : a[1] === 'lab' ? Y.lab : a[1] === 'pals' ? Y.pals : a[1];
    var yb = b[1] === 'events' ? Y.events : b[1] === 'lab' ? Y.lab : b[1] === 'pals' ? Y.pals : b[1];
    return lerp(ya, yb, ss(seg(t, a[0], b[0])));
  }

  var CAPTIONS = [
    [0.4, 5.6, '一支笔，能写多少东西？'],
    [6.0, 11.0, '长春 2027 · 第 33 届世界大学生冬季运动会'],
    [11.6, 17.6, '12 个大项 · 97 个小项 · 双赛区'],
    [18.2, 24.0, '每一项，都出自<b>同一支笔</b>'],
    [24.6, 30.6, '点开任意一项，是一份完整的项目介绍'],
    [31.4, 40.8, '同一具骨架，<b>三种穿法</b>'],
    [41.4, 49.0, '连吉祥物，也是这副骨头'],
    [49.8, 56.8, '这支笔不是风格，是<b>参数</b>'],
    [57.4, 66.8, '拖一下，十二项一起变'],
    [67.4, 74.6, '调过头，系统会立刻告诉你'],
    [79.8, 84.2, '一副骨架，两种性格'],
    [84.4, 84.7, '']
  ];

  /* ---------- 状态推进 ---------- */
  var S = { scroll: -1, detail: null, mode: null, pal: null, w: -1, tail: -1, ent: -1, skel: false };

  function apply(t) {
    /* 滚动 */
    var y = scrollAt(t);
    if (Math.abs(y - S.scroll) > 0.4) { window.scrollTo(0, y); S.scroll = y; }

    /* 详情层 */
    var wantDetail = (t >= 25.4 && t < 49.6) ? 'speed-skating' : null;
    if (wantDetail !== S.detail) {
      if (wantDetail) { click('.card[data-id="' + wantDetail + '"]'); }
      else if (S.detail) { click('#dClose'); }
      S.detail = wantDetail; S.mode = null; S.pal = null;
    }

    /* 渲染模式 */
    if (S.detail) {
      var mode = 'brush';
      if (t >= 32.2 && t < 35.4) mode = 'bone';
      else if (t >= 35.4 && t < 38.6) mode = 'fill';
      if (mode !== S.mode) {
        var b = $('#dModes .mode[data-m="' + mode + '"]');
        if (b) b.click();
        S.mode = mode;
      }
      /* 吉祥物 */
      var pal = null;
      if (t >= 42.2 && t < 45.0) pal = 'jibing';
      else if (t >= 45.0 && t < 48.0) pal = 'jixue';
      if (pal !== S.pal) {
        if (S.pal) click(S.pal === 'jibing' ? '#dJibing' : '#dJixue');   // 关掉旧的
        if (pal) click(pal === 'jibing' ? '#dJibing' : '#dJixue');        // 开新的
        S.pal = pal;
      }
    }

    /* 骨架透视 */
    var wantSkel = (t >= 81.4 && t < 84.4);
    if (wantSkel !== S.skel) { click('#skelBtn'); S.skel = wantSkel; }

    /* 笔参数 */
    var w = 0.5, tl = 0.9, en = 0.55;
    if (t >= 58.0 && t < 63.4) { w = lerp(0.5, 0.97, ss(seg(t, 58.4, 62.6))); }
    else if (t >= 63.4 && t < 67.0) { w = lerp(0.97, 0.28, ss(seg(t, 63.4, 66.4))); }
    else if (t >= 67.0 && t < 76.0) {
      w = lerp(0.28, 0.5, ss(seg(t, 67.0, 69.2)));
      var k = t < 71.0 ? ss(seg(t, 68.6, 70.6)) : 1 - ss(seg(t, 72.0, 74.2));
      tl = lerp(0.9, 1.6, k); en = lerp(0.55, 1.0, k);
    }
    if (Math.abs(w - S.w) > 1e-3) { setSlider('weight', w); S.w = w; }
    if (Math.abs(tl - S.tail) > 1e-3) { setSlider('tail', tl); S.tail = tl; }
    if (Math.abs(en - S.ent) > 1e-3) { setSlider('entry', en); S.ent = en; }

    /* 封面图标入场 */
    var icons = $$('.radial .c-icon');
    for (var i = 0; i < icons.length; i++) {
      var st = 0.35 + i * 0.13;
      icons[i].style.opacity = t < st ? 0 : clamp((t - st) / 0.55, 0, 1);
    }

    /* 字幕 */
    var txt = '';
    for (var c = 0; c < CAPTIONS.length; c++) {
      if (t >= CAPTIONS[c][0] && t <= CAPTIONS[c][1]) { txt = CAPTIONS[c][2]; break; }
    }
    if (cap.innerHTML !== txt) cap.innerHTML = txt;
    var vis = $('.detail.open') ? 0 : 1;
    cap.style.opacity = (txt ? vis * 0.96 : 0).toFixed(3);
    scrim.style.opacity = (txt ? vis * 1 : 0).toFixed(3);

    mark.style.opacity = clamp((t - 1.2) / 1.2, 0, 1) * 0.9 * (t > 84.4 ? Math.max(0, 1 - (t - 84.4) / 1.2) : 1);
    gn.style.opacity = 1;

    /* 进度条 */
    bar.style.opacity = (t > 2 && t < 88) ? '0.85' : '0';
    bar.style.width = (clamp(t / 90, 0, 1) * 100).toFixed(2) + '%';

    /* 落版 */
    var o = 0;
    if (t >= 84.6) o = clamp((t - 84.6) / 1.4, 0, 1);
    out.style.opacity = o.toFixed(3);
  }

  /* ---------- 对外接口 ---------- */
  window.__measure = function () { measure(); return Y; };
  window.__render = function (t) {
    apply(t);
    return new Promise(function (res) {
      requestAnimationFrame(function () { requestAnimationFrame(function () { res(1); }); });
    });
  };
})();




