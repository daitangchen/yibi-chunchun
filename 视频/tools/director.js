/* ============================================================
   director.js —— 视频导演脚本（注入了站点页面的时间轴）
   页面本身不动，这里只通过公开的 DOM 接口驱动：
   滚动 / 开详情 / 切渲染模式 / 点吉祥物 / 拖滑块 / 切分类
   全部状态都是 t 的函数，所以逐帧采集是确定性的。

   成片：220 秒（3:40）· 24fps · 配乐《我们在长春相遇》
   ============================================================ */
(function () {
  'use strict';

  var TOTAL = 220;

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
    '  max-width:820px;text-align:center}',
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
    '会徽「春长」版权归长春大冬会执委会所有，此处仅作分析引用<br>' +
    '音乐：《我们在长春相遇》· 长春 2027 大冬会推广曲（bilibili @长春团团）</small>';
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
    Y.about = Math.max(0, topOf('about') - 96);
    Y.max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  }

  function yval(v) {
    if (v === 'events') return Y.events;
    if (v === 'lab') return Y.lab;
    if (v === 'pals') return Y.pals;
    if (v === 'about') return Y.about;
    return v;
  }

  /* ---------- 时间轴：滚动 ---------- */
  var SCROLL_KF = [
    [0, 0], [24, 0], [30, 'events'], [131, 'events'],
    [137, 'lab'], [178, 'lab'], [184, 'pals'], [200, 'pals'],
    [206, 'about'], [220, 'about']
  ];
  function scrollAt(t) {
    var a = SCROLL_KF[0], b = SCROLL_KF[0];
    for (var i = 0; i < SCROLL_KF.length - 1; i++) {
      if (t >= SCROLL_KF[i][0] && t <= SCROLL_KF[i + 1][0]) { a = SCROLL_KF[i]; b = SCROLL_KF[i + 1]; break; }
    }
    if (t > SCROLL_KF[SCROLL_KF.length - 1][0]) { a = b = SCROLL_KF[SCROLL_KF.length - 1]; }
    return lerp(yval(a[1]), yval(b[1]), ss(seg(t, a[0], b[0])));
  }

  /* ---------- 时间轴：详情 ---- */
  var DETAILS = [
    { id: 'speed-skating',  t0: 69.0,  t1: 92.0 },
    { id: 'curling',        t0: 93.0,  t1: 108.0 },
    { id: 'figure-skating', t0: 109.0, t1: 122.0 },
    { id: 'snowboard',      t0: 123.0, t1: 131.0 }
  ];
  function detailAt(t) {
    for (var i = 0; i < DETAILS.length; i++) if (t >= DETAILS[i].t0 && t < DETAILS[i].t1) return DETAILS[i].id;
    return null;
  }

  /* 渲染模式（仅详情层打开时生效） */
  var MODES = [
    [80, 84, 'bone'], [84, 88, 'fill'], [88, 92, 'brush'],   // 速度滑冰：三种穿法
    [126, 131, 'bone']                                        // 单板滑雪：裸骨
  ];
  function modeAt(t) {
    for (var i = 0; i < MODES.length; i++) if (t >= MODES[i][0] && t < MODES[i][1]) return MODES[i][2];
    return 'brush';
  }

  /* 吉祥物（仅详情层打开时生效） */
  var PALS = [[101, 108, 'jibing'], [118, 122, 'jixue']];
  function palAt(t) {
    for (var i = 0; i < PALS.length; i++) if (t >= PALS[i][0] && t < PALS[i][1]) return PALS[i][2];
    return null;
  }

  /* ---------- 时间轴：分类筛选 ---------- */
  function filterAt(t) {
    if (t >= 44 && t < 50) return '冰上';
    if (t >= 50 && t < 56) return '雪上';
    if (t >= 56 && t < 62) return '其他';
    return '全部';
  }

  /* ---------- 时间轴：伙伴区选项目 + 骨架透视 ---------- */
  var PAL_PICK = [[184, 192, 'speed-skating'], [192, 197, 'curling'], [197, 200, 'snowboard']];
  function palPickAt(t) {
    var cur = 'speed-skating';
    for (var i = 0; i < PAL_PICK.length; i++) if (t >= PAL_PICK[i][0] && t < PAL_PICK[i][1]) cur = PAL_PICK[i][2];
    return cur;
  }

  /* ---------- 字幕 ---------- */
  var CAPTIONS = [
    [3.0, 10.0, '一支笔，能写出多少东西？'],
    [10.5, 19.0, '长春 2027 · 第 33 届世界大学生冬季运动会'],
    [19.5, 27.0, '12 个大项 · 97 个小项 · 双赛区'],
    [31.0, 43.0, '每一项，都出自<b>同一支笔</b>'],
    [44.5, 50.0, '冰上 5 项 · 全部在长春主赛区'],
    [50.5, 56.0, '雪上 6 项 · 横跨长春与吉林市'],
    [56.5, 62.0, '其他 1 项 · 冬季越野跑'],
    [70.0, 80.0, '点开任意一项 —— 一份完整的项目介绍'],
    [80.5, 92.0, '同一具骨架，<b>三种穿法</b>'],
    [93.5, 101.0, '冰壶 · 冰上的「国际象棋」'],
    [101.5, 108.0, '连吉祥物，也是这副骨头'],
    [109.5, 118.0, '花样滑冰 · 燕式平衡'],
    [118.5, 122.0, '换个项目，还是同一支笔'],
    [123.5, 131.0, '单板滑雪 · 板上的风格之争'],
    [138.0, 148.0, '这支笔不是风格，是<b>参数</b>'],
    [148.5, 154.0, '拖一下，十二项一起变'],
    [158.5, 164.0, '角度也算分 · 命中率开始下降'],
    [168.5, 176.0, '调过头，系统会立刻告诉你'],
    [185.0, 194.0, '一副骨架，<b>两种性格</b>'],
    [194.5, 200.0, '换一个项目，两个伙伴一起换姿态'],
    [206.0, 209.0, '关于这一笔 · 从会徽到一套可生成的图形语言']
  ];

  /* ---------- 状态推进 ---------- */
  var S = { scroll: -1, detail: null, mode: null, pal: null, w: -1, tail: -1, ent: -1, sl: -1,
            skel: false, filter: null, palpick: null };

  function apply(t) {
    /* 滚动 */
    var y = scrollAt(t);
    if (Math.abs(y - S.scroll) > 0.4) { window.scrollTo(0, y); S.scroll = y; }

    /* 分类筛选 */
    var wantFilter = filterAt(t);
    if (wantFilter !== S.filter) {
      click('.chip[data-cat="' + wantFilter + '"]');
      S.filter = wantFilter;
    }

    /* 详情层 */
    var wantDetail = detailAt(t);
    if (wantDetail !== S.detail) {
      if (wantDetail) { click('.card[data-id="' + wantDetail + '"]'); }
      else if (S.detail) { click('#dClose'); }
      S.detail = wantDetail; S.mode = null; S.pal = null;
    }

    if (S.detail) {
      /* 渲染模式 */
      var mode = modeAt(t);
      if (mode !== S.mode) {
        var b = $('#dModes .mode[data-m="' + mode + '"]');
        if (b) b.click();
        S.mode = mode;
      }
      /* 吉祥物 */
      var pal = palAt(t);
      if (pal !== S.pal) {
        if (S.pal) click(S.pal === 'jibing' ? '#dJibing' : '#dJixue');
        if (pal) click(pal === 'jibing' ? '#dJibing' : '#dJixue');
        S.pal = pal;
      }
    }

    /* 伙伴区选项目 */
    var pp = palPickAt(t);
    if (pp !== S.palpick) {
      click('#palSel button[data-id="' + pp + '"]');
      S.palpick = pp;
    }

    /* 骨架透视 */
    var wantSkel = (t >= 187 && t < 200);
    if (wantSkel !== S.skel) { click('#skelBtn'); S.skel = wantSkel; }

    /* 笔参数：权重 / 倾斜 / 起笔 / 拖尾 */
    var w = 0.5, tl = 0.9, en = 0.55, sl = 0;
    if (t >= 139 && t < 148)      w = lerp(0.50, 0.97, ss(seg(t, 139, 146)));
    else if (t >= 148 && t < 154) w = lerp(0.97, 0.30, ss(seg(t, 148, 153)));
    else if (t >= 154 && t < 158) w = lerp(0.30, 0.50, ss(seg(t, 154, 157)));
    if (t >= 158 && t < 164)      sl = lerp(0, 14, ss(seg(t, 158, 163)));
    else if (t >= 164 && t < 168) sl = lerp(14, 0, ss(seg(t, 164, 167)));
    if (t >= 168 && t < 180) {
      var k = t < 174 ? ss(seg(t, 168, 172)) : 1 - ss(seg(t, 176, 179));
      tl = lerp(0.9, 1.6, k); en = lerp(0.55, 1.0, k);
    }
    if (Math.abs(w - S.w) > 1e-3) { setSlider('weight', w); S.w = w; }
    if (Math.abs(tl - S.tail) > 1e-3) { setSlider('tail', tl); S.tail = tl; }
    if (Math.abs(en - S.ent) > 1e-3) { setSlider('entry', en); S.ent = en; }
    if (Math.abs(sl - S.sl) > 1e-3) { setSlider('slant', sl); S.sl = sl; }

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
    var vis = 1;   /* 详情页也显示字幕 */
    cap.style.opacity = (txt ? vis * 0.96 : 0).toFixed(3);
    scrim.style.opacity = (txt ? vis * 1 : 0).toFixed(3);

    mark.style.opacity = clamp((t - 1.2) / 1.2, 0, 1) * 0.9 *
      (t > 209 ? Math.max(0, 1 - (t - 209) / 1.2) : 1);
    gn.style.opacity = 1;

    /* 进度条 */
    bar.style.opacity = (t > 2 && t < 218) ? '0.85' : '0';
    bar.style.width = (clamp(t / TOTAL, 0, 1) * 100).toFixed(2) + '%';

    /* 落版 */
    var o = 0;
    if (t >= 209) o = clamp((t - 209) / 1.4, 0, 1);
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
