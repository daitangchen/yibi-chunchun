/* ============================================================
   app.js —— 页面装配与交互
   ============================================================ */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var E = window.EVENTS, P = window.POSES;

  if (/[?&]flat=1/.test(location.search)) {
    document.documentElement.classList.add('flat', 'cap');
  } else if (/[?&]cap=1/.test(location.search)) {
    document.documentElement.classList.add('cap');
  }

  /* ---------- 全局笔参数 ---------- */
  var BRUSH = { weight: 0.5, slant: 0, entry: 0.55, tail: 0.9, exit: 'flick' };
  var DEFAULT = { weight: 0.5, slant: 0, entry: 0.55, tail: 0.9 };

  function iconOpts(extra) {
    var o = {
      mode: 'brush',
      color: 'currentColor',
      entry: Math.min(0.34, 0.18 + BRUSH.entry * 0.3),
      asym: 0.15,
      tail: BRUSH.tail * 0.45,
      bow: -0.045
    };
    if (extra) for (var k in extra) o[k] = extra[k];
    return o;
  }

  function figColored(evId, o) {
    var pose = P[evId];
    if (!pose) return '';
    return FIG.figure(pose, o);
  }

  /* ============================================================
     01 封面：中心会徽 + 十二枚图标
     ============================================================ */
  function buildRadial() {
    var host = $('#radial');
    var cx = 500, cy = 500, R = 330, N = E.length;
    var s = '<svg viewBox="0 0 1000 1000">';

    // 连接线
    for (var i = 0; i < N; i++) {
      var a = (-90 + i * (360 / N)) * Math.PI / 180;
      s += '<line class="c-line" x1="' + (cx + Math.cos(a) * 190).toFixed(1) +
        '" y1="' + (cy + Math.sin(a) * 190).toFixed(1) +
        '" x2="' + (cx + Math.cos(a) * (R - 118)).toFixed(1) +
        '" y2="' + (cy + Math.sin(a) * (R - 118)).toFixed(1) + '"/>';
    }

    // 中心会徽
    s += '<g class="c-core"><image href="assets/emblem.png" x="' + (cx - 146) + '" y="' + (cy - 156) +
      '" width="292" height="312"/></g>';
    s += '<circle cx="' + cx + '" cy="' + cy + '" r="196" fill="none" stroke="rgba(150,180,220,.14)"/>';

    // 十二枚图标
    var size = 232;
    for (var j = 0; j < N; j++) {
      var ang = (-90 + j * (360 / N)) * Math.PI / 180;
      var x = cx + Math.cos(ang) * R - size / 2;
      var y = cy + Math.sin(ang) * R - size / 2;
      s += '<g class="c-icon" style="animation:boneIn .6s cubic-bezier(.2,.8,.2,1) backwards;' +
        'animation-delay:' + (240 + j * 70) + 'ms">' +
        '<svg x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" width="' + size + '" height="' + size +
        '" viewBox="0 70 910 910" preserveAspectRatio="xMidYMid meet">' +
        '<g style="color:#E2EDF9">' + figColored(E[j].id, iconOpts({ track: false, props: true, wMul: 1.16 })) + '</g>' +
        '</svg></g>';
    }
    s += '</svg>';
    host.innerHTML = s;
  }

  /* ============================================================
     02 项目网格
     ============================================================ */
  function buildCats() {
    var cats = ['全部', '冰上', '雪上', '其他'];
    var host = $('#cats');
    host.innerHTML = cats.map(function (c, i) {
      return '<button class="chip' + (i === 0 ? ' on' : '') + '" data-cat="' + c + '">' +
        c + (c === '全部' ? ' · 12' : '') + '</button>';
    }).join('');
    host.addEventListener('click', function (ev) {
      var b = ev.target.closest('.chip');
      if (!b) return;
      [].forEach.call(host.children, function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      filter(b.dataset.cat);
    });
  }

  function filter(cat) {
    [].forEach.call($('#cards').children, function (card) {
      var ok = (cat === '全部') || (card.dataset.cat === cat);
      card.style.display = ok ? '' : 'none';
    });
  }

  function buildCards() {
    var host = $('#cards');
    host.innerHTML = E.map(function (e) {
      return '<button class="card" data-id="' + e.id + '" data-cat="' + e.cat + '">' +
        '<div class="no">' + e.num + '</div>' +
        '<div class="fig-wrap"><svg viewBox="0 70 910 910" preserveAspectRatio="xMidYMid meet">' +
        FIG.figure(P[e.id], iconOpts({ track: true, wMul: 1.18, trackColor: 'rgba(120,150,190,.30)' })) +
        '</svg></div>' +
        '<h3>' + e.name + '</h3>' +
        '<div class="en">' + e.en + '</div>' +
        '<div class="bar"><span>' + e.cat + ' · ' + e.zone.replace('分赛区', '').replace('主赛区', '') + '</span>' +
        '<span><b>' + e.n + '</b> 小项</span></div>' +
        '<span class="go"></span></button>';
    }).join('');
    host.addEventListener('click', function (ev) {
      var c = ev.target.closest('.card');
      if (c) openDetail(c.dataset.id);
    });
  }

  /* ============================================================
     03 详情层
     ============================================================ */
  var detailState = { id: null, mode: 'brush', pal: null };

  function openDetail(id) {
    var e = E.filter(function (x) { return x.id === id; })[0];
    if (!e) return;
    detailState.id = id; detailState.mode = 'brush'; detailState.pal = null;

    var html =
      '<div class="d-head">' +
        '<div><h2>' + e.name + '</h2><div class="en">' + e.en + '</div></div>' +
        '<button class="d-close" id="dClose">关闭 ESC</button>' +
      '</div>' +
      '<div class="d-grid">' +
        '<div class="d-stage">' +
          '<div class="d-canvas" id="dCanvas"></div>' +
          '<div class="d-modes" id="dModes">' +
            '<button class="mode on" data-m="brush">笔画</button>' +
            '<button class="mode" data-m="bone">裸骨</button>' +
            '<button class="mode" data-m="fill">填充</button>' +
          '</div>' +
          '<div class="toggle-row">' +
            '<button class="mode" id="dJibing">吉冰 · 同一副骨架</button>' +
            '<button class="mode" id="dJixue">吉雪</button>' +
          '</div>' +
        '</div>' +
        '<div class="d-body">' +
          '<div class="d-tagline">' + e.tagline + '</div>' +
          '<p class="d-intro">' + e.intro + '</p>' +
          '<h4>KEY FIGURES</h4><div class="d-facts">' +
            e.facts.map(function (f) { return '<div><div class="k">' + f[0] + '</div><div class="v">' + f[1] + '</div></div>'; }).join('') +
          '</div>' +
          '<h4>场地与赛区</h4>' +
          '<ul class="d-list"><li>' + e.zone + ' · ' + e.venue + '</li><li>本届共 12 个大项、97 个小项；' + e.name + '设 ' + e.n + ' 个小项</li></ul>' +
          '<h4>规则要点</h4>' +
          '<ul class="d-list">' + e.rules.map(function (r) { return '<li>' + r + '</li>'; }).join('') + '</ul>' +
          '<h4>小项构成</h4><p class="d-intro" style="margin-top:0">' + e.slate + '</p>' +
          '<h4>怎么看</h4><p class="d-watch">' + e.watch + '</p>' +
        '</div>' +
      '</div>';

    $('#detailIn').innerHTML = html;
    $('#detail').classList.add('open');
    document.body.style.overflow = 'hidden';
    renderDetailCanvas();

    $('#dClose').onclick = closeDetail;
    $('#dModes').addEventListener('click', function (ev) {
      var b = ev.target.closest('.mode'); if (!b) return;
      [].forEach.call($('#dModes').children, function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      detailState.mode = b.dataset.m; detailState.pal = null;
      renderDetailCanvas();
    });
    $('#dJibing').onclick = function () { togglePal('jibing'); };
    $('#dJixue').onclick = function () { togglePal('jixue'); };
  }

  function togglePal(kind) {
    detailState.pal = (detailState.pal === kind) ? null : kind;
    $('#dJibing').classList.toggle('on', detailState.pal === 'jibing');
    $('#dJixue').classList.toggle('on', detailState.pal === 'jixue');
    renderDetailCanvas();
  }

  function renderDetailCanvas() {
    var pose = P[detailState.id];
    var host = $('#dCanvas');
    if (!host) return;
    if (detailState.pal) {
      host.innerHTML = '<svg viewBox="140 -215 720 1200" preserveAspectRatio="xMidYMid meet">' +
        FIG.mascot(detailState.pal, detailState.pal, pose, {
          skeleton: true, trackColor: 'rgba(120,150,190,.28)',
          propColor: '#F2F6FB'
        }) + '</svg>';
    } else {
      host.innerHTML = '<svg viewBox="0 70 910 910" preserveAspectRatio="xMidYMid meet">' +
        FIG.figure(pose, {
          mode: detailState.mode, color: '#E9F1FA', entry: BRUSH.entry, asym: 0.15,
          tail: BRUSH.tail * 0.55, stagger: true,
          trackColor: 'rgba(120,150,190,.32)', jointColor: '#C8323C', propColor: '#FFD172'
        }) + '</svg>';
    }
  }

  function closeDetail() {
    $('#detail').classList.remove('open');
    document.body.style.overflow = '';
    detailState.id = null;
  }

  /* ============================================================
     04 笔床 + 一致性度量
     ============================================================ */
  var ANGLE_SET = [0, 30, 45, 60, 90, 120];

  function boneStats(pose, mult) {
    var S = 1000, ink = 0, cells = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (var k in pose.j) {
      var p = pose.j[k];
      x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]);
      y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
    }
    for (var i = 0; i < pose.bones.length; i++) {
      var b = pose.bones[i], a = pose.j[b[0]], c = pose.j[b[1]];
      var len = Math.hypot(c[0] - a[0], c[1] - a[1]) * S;
      var w = b[2] * S * mult;
      var area = len * w;
      ink += area;
      var mx = (a[0] + c[0]) / 2, my = (a[1] + c[1]) / 2;
      var gx = Math.min(2, Math.max(0, Math.floor((mx - x0) / ((x1 - x0) / 3))));
      var gy = Math.min(2, Math.max(0, Math.floor((my - y0) / ((y1 - y0) / 3))));
      cells[gy * 3 + gx] += area;
    }
    var bbox = (x1 - x0) * S * (y1 - y0) * S;
    return { ink: ink, bbox: bbox, cells: cells };
  }

  function metrics() {
    var pose = P['speed-skating'];
    var mult = BRUSH.weight * 2 * (BRUSH.mode === 'fill' ? 1.62 : 1);
    var st = boneStats(pose, 1);
    var stW = boneStats(pose, mult);

    // C1 线宽方差：剖面起伏 + 起笔强度
    var ws = [], i;
    for (i = 0; i <= 40; i++) ws.push(BS.profileAt(i / 40, { entry: BRUSH.entry, exit: BRUSH.exit }));
    var mu = ws.reduce(function (a, b) { return a + b; }, 0) / ws.length;
    var sd = Math.sqrt(ws.reduce(function (a, b) { return a + (b - mu) * (b - mu); }, 0) / ws.length);
    var c1 = Math.max(0, Math.min(1, 1 - (sd / mu) * 1.65));

    // C2 端点纯度
    var types = 1 + (BRUSH.tail > 0.08 ? 1 : 0) + (BRUSH.entry > 0.85 ? 1 : 0);
    var c2 = Math.max(0, 1 - (types - 1) / 3);

    // C3 角度命中率
    var hit = ANGLE_SET.some(function (a) { return Math.abs(a - Math.abs(BRUSH.slant)) <= 3; });
    var c3 = hit ? 1 : Math.max(0.3, 1 - Math.abs(BRUSH.slant) / 26);

    // C4 留白率
    var fillRatio = stW.ink / stW.bbox;
    var c4 = 1 - Math.min(1, Math.abs(fillRatio - 0.55) / 0.55);

    // C5 视觉重量分布
    var tot = stW.cells.reduce(function (a, b) { return a + b; }, 0) || 1;
    var g = stW.cells.map(function (v) { return v / tot; });
    var gm = 1 / 9;
    var dev = g.reduce(function (a, v) { return a + Math.abs(v - gm); }, 0);
    var c5 = Math.max(0, 1 - dev / (8 * gm) * 0.85);

    var parts = [c1, c2, c3, c4, c5];
    var wts = [0.25, 0.15, 0.25, 0.20, 0.15];
    var score = 0;
    for (i = 0; i < 5; i++) score += parts[i] * wts[i];
    return { c: parts, score: Math.round(score * 100), fillRatio: fillRatio };
  }

  function buildLab() {
    var names = [['weight', '粗细', 0.15, 1.0, 0.01], ['slant', '倾斜', -14, 14, 1],
                 ['entry', '起笔', 0, 1, 0.01], ['tail', '拖尾', 0, 1.6, 0.01]];
    $('#sliders').innerHTML = names.map(function (n) {
      return '<div class="sl"><label>' + n[1] + '</label>' +
        '<input type="range" id="sl_' + n[0] + '" min="' + n[2] + '" max="' + n[3] +
        '" step="' + n[4] + '" value="' + BRUSH[n[0]] + '">' +
        '<output id="out_' + n[0] + '">' + Number(BRUSH[n[0]]).toFixed(2) + '</output></div>';
    }).join('');

    names.forEach(function (n) {
      var el = $('#sl_' + n[0]);
      el.addEventListener('input', function () {
        BRUSH[n[0]] = parseFloat(el.value);
        BRUSH.exit = BRUSH.tail > 0.06 ? 'flick' : 'taper';
        $('#out_' + n[0]).textContent = Number(BRUSH[n[0]]).toFixed(2);
        renderLab();
      });
    });

    $('#labStage').innerHTML = '<svg viewBox="0 0 800 800" id="labSvg"></svg>';
    $('#labIcons').innerHTML = E.map(function (e) {
      return '<div data-id="' + e.id + '"></div>';
    }).join('');
    renderLab();
  }

  var LAB_CURVE = null;
  function labCurve() {
    if (LAB_CURVE) return LAB_CURVE;
    LAB_CURVE = BS.bezierPts([150, 560], [300, 250], [500, 640], [680, 300], 140);
    return LAB_CURVE;
  }

  function renderLab() {
    var svg = $('#labSvg');
    if (!svg) return;
    var w = 44 * BRUSH.weight * 2;
    var d = BS.mark(labCurve(), w, {
      color: '#E9F1FA', entry: BRUSH.entry, exit: BRUSH.exit, asym: 0.15,
      tail: BRUSH.exit === 'flick' ? BRUSH.tail : 0
    });
    var sk = 'skewX(' + (-BRUSH.slant) + ')';
    svg.innerHTML = '<g transform="translate(400,400) ' + sk + ' translate(-400,-400)">' + d + '</g>' +
      '<circle cx="400" cy="400" r="330" fill="none" stroke="rgba(150,180,220,.10)"/>';

    // 十二枚小图
    [].forEach.call($('#labIcons').children, function (div) {
      div.innerHTML = '<svg viewBox="0 70 910 910" preserveAspectRatio="xMidYMid meet">' +
        '<g style="color:#B9CBE0">' +
        FIG.figure(P[div.dataset.id], iconOpts({ track: false, wMul: 1.3 })) + '</g></svg>';
    });

    // 仪表
    var m = metrics();
    $('#score').innerHTML = m.score + '<small>/100</small>';
    var labels = ['线宽方差', '端点纯度', '角度命中', '留白率', '视觉重量'];
    $('#bars').innerHTML = labels.map(function (lb, i) {
      return '<div class="bar-item"><span>' + lb + '</span>' +
        '<span class="track"><span class="fill" style="width:' + Math.round(m.c[i] * 100) +
        '%"></span></span><span class="num">' + Math.round(m.c[i] * 100) + '</span></div>';
    }).join('');
  }

  /* ============================================================
     05 伙伴
     ============================================================ */
  var palState = { id: 'speed-skating', skeleton: /[?&]skel=1/.test(location.search) };

  function buildPals() {
    $('#palSel').innerHTML = E.map(function (e) {
      return '<button data-id="' + e.id + '" class="' + (e.id === palState.id ? 'on' : '') + '">' + e.name + '</button>';
    }).join('');
    $('#palSel').addEventListener('click', function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      [].forEach.call($('#palSel').children, function (x) { x.classList.remove('on'); });
      b.classList.add('on');
      palState.id = b.dataset.id;
      renderPals();
    });
    $('#skelBtn').addEventListener('click', function () {
      palState.skeleton = !palState.skeleton;
      this.textContent = '骨架透视 · ' + (palState.skeleton ? 'ON' : 'OFF');
      this.classList.toggle('on', palState.skeleton);
      renderPals();
    });
    renderPals();
  }

  function renderPals() {
    var pose = P[palState.id];
    var o = {
      skeleton: palState.skeleton, trackColor: 'rgba(120,150,190,.26)',
      propColor: '#E9F1FA', skelColor: '#FFD172'
    };
    var vb = '140 -215 720 1200';
    $('#palJibing').innerHTML = '<svg viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet">' +
      FIG.mascot('jibing', 'jibing', pose, o) + '</svg>';
    $('#palJixue').innerHTML = '<svg viewBox="' + vb + '" preserveAspectRatio="xMidYMid meet">' +
      FIG.mascot('jixue', 'jixue', pose, o) + '</svg>';
    var e = E.filter(function (x) { return x.id === palState.id; })[0];
    $('#palNote').innerHTML = '当前姿态：' + e.name + ' · 同一组关节同时驱动图标与吉祥物' +
      (palState.skeleton ? '，<span style="color:var(--gold)">虚线即图标用的那具骨架</span>' : '');
  }

  /* ============================================================
     启动
     ============================================================ */
  function reveals() {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.12 });
    [].forEach.call(document.querySelectorAll('.reveal'), function (el) { io.observe(el); });
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape' && $('#detail').classList.contains('open')) closeDetail();
  });
  $('#detail').addEventListener('click', function (ev) {
    if (ev.target === this) closeDetail();
  });

  buildRadial();
  buildCats();
  buildCards();
  buildLab();
  buildPals();
  reveals();
  setTimeout(function () { $('.cards').classList.add('in'); }, 60);

  var mo = /[?&]open=([a-z-]+)/.exec(location.search);
  if (mo) setTimeout(function () { openDetail(mo[1]); }, 80);

  var ms = /[?&]scroll=([a-z]+)/.exec(location.search);
  if (ms) setTimeout(function () {
    var el = document.getElementById(ms[1]);
    if (el) el.scrollIntoView({ block: 'start' });
  }, 160);
})();







