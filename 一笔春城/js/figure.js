/* ============================================================
   figure.js —— 一具骨架，三种身体
   裸骨 / 笔画 / 填充  ·  以及吉祥物（吉冰・吉雪）的同一副骨架
   ============================================================ */
window.FIG = (function () {
  'use strict';
  var S = 1000;

  function joints(pose, dy) {
    var out = {}, k;
    dy = dy || 0;
    for (k in pose.j) out[k] = [pose.j[k][0] * S, pose.j[k][1] * S + dy];
    return out;
  }

  function colOpts(color) {
    return { color: color, entry: 0.5, exit: 'taper', asym: 0.15 };
  }

  /* ---------- 赛道线 ---------- */
  function trackMarkup(pose, color, w) {
    if (!pose.track || !pose.track.length) return '';
    var pts = pose.track.map(function (p) { return [p[0] * S, p[1] * S]; });
    var sm = BS.smoothThrough(pts, 40);
    return BS.mark(sm, w || 13, { color: color, entry: 0, exit: 'taper', asym: 0, cap: false });
  }

  /* ---------- 器械 ---------- */
  function propMarkup(pose, color, scale) {
    if (!pose.props) return '';
    var s = '', i, p, a, b;
    scale = scale || 1;
    for (i = 0; i < pose.props.length; i++) {
      p = pose.props[i];
      if (p.t === 'circ') {
        s += '<circle cx="' + (p.c[0] * S) + '" cy="' + (p.c[1] * S) + '" r="' + (p.r * S * scale) +
          '" fill="none" stroke="' + color + '" stroke-width="' + (7 * scale) + '"/>' +
          '<circle cx="' + (p.c[0] * S) + '" cy="' + (p.c[1] * S) + '" r="' + (p.r * S * 0.45 * scale) +
          '" fill="' + color + '"/>';
      } else {
        a = [p.a[0] * S, p.a[1] * S]; b = [p.b[0] * S, p.b[1] * S];
        s += BS.mark(BS.limb(a, b, 0, 12), p.w * S * scale,
          { color: color, entry: 0.15, exit: 'taper', asym: 0.05, cap: false });
      }
    }
    return s;
  }

  /* ---------- 图标 / 人形 ---------- */
  function figure(pose, o) {
    o = o || {};
    var mode = o.mode || 'brush';
    var color = o.color || 'currentColor';
    var dy = o.dy || 0;
    var J = joints(pose, dy);
    var out = '';
    var i, b, a, bb, w, pts, idx = 0;

    if (o.track !== false) out += trackMarkup(pose, o.trackColor || 'rgba(128,150,180,.30)', o.trackW);

    if (mode === 'bone') {
      var g = '<g stroke="' + color + '" stroke-width="7" stroke-linecap="round" fill="none">';
      for (i = 0; i < pose.bones.length; i++) {
        b = pose.bones[i]; a = J[b[0]]; bb = J[b[1]];
        g += '<line x1="' + a[0] + '" y1="' + a[1] + '" x2="' + bb[0] + '" y2="' + bb[1] + '"/>';
      }
      g += '</g>';
      var dots = '<g fill="' + (o.jointColor || color) + '">';
      for (var k in J) dots += '<circle cx="' + J[k][0] + '" cy="' + J[k][1] + '" r="9"/>';
      dots += '</g>';
      out += g + dots;
    } else {
      var mult = mode === 'fill' ? 1.62 : 1.0;
      var entry = mode === 'fill' ? 0.18 : (o.entry == null ? 0.3 : o.entry);
      var asym = mode === 'fill' ? 0.07 : (o.asym == null ? 0.15 : o.asym);
      for (i = 0; i < pose.bones.length; i++) {
        b = pose.bones[i]; a = J[b[0]]; bb = J[b[1]]; w = b[2] * S * mult * 0.92 * (o.wMul || 1);
        if (b[0] === 'neck' && b[1] === 'head') w = Math.max(w, 0.050 * S * mult);
        var len = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
        pts = BS.limb(a, bb, len * (o.bow == null ? 0 : o.bow), 14);
        var seg = BS.mark(pts, w, {
          color: color, entry: entry, exit: 'taper', asym: asym, flat: mode !== 'fill',
          tail: (o.tail || 0) * (pose.tailBias || 1), cap: false
        });
        if (o.stagger) seg = '<g class="bone-in" style="--d:' + (idx * 42) + 'ms">' + seg + '</g>';
        idx++;
        out += seg;
      }
      /* 头：一个点，立刻读得出是「人」 */
      var hr = 36 * mult * (o.wMul || 1);
      out = '<circle cx="' + J.head[0] + '" cy="' + J.head[1] + '" r="' + hr + '" fill="' + color + '"/>' + out;
    }
    if (o.props !== false) out += propMarkup(pose, o.propColor || color, mode === 'fill' ? 1.15 : 1);
    return out;
  }

  function figureSVG(pose, o) {
    o = o || {};
    var vb = o.viewBox || '0 0 1000 1000';
    return '<svg viewBox="' + vb + '" class="fig" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      figure(pose, o) + '</svg>';
  }

  /* ============================================================
     吉祥物：与图标共用同一副骨架
     ============================================================ */
  var SKIN = {
    jibing: {
      head: '#2FA3D8', headLine: '#1B7BAB', eye: '#F6FBFF',
      torso: '#C93A2E', torsoLine: '#93251C', scarf: '#1D6FB8',
      limb: '#2FA3D8', horn: '#F6E7C4', goggle: '#15243A', lens: '#7FD3F0'
    },
    jixue: {
      head: '#EFE6D2', headLine: '#C9B98F', eye: '#3A3327',
      torso: '#E7DFCC', torsoLine: '#BFAF8C', scarf: '#2E8C8C',
      limb: '#EFE6D2', horn: '#2F8F4E', goggle: '#15243A', lens: '#BFE3C8'
    }
  };

  /* ---- 角度重定向：从运动姿态取四肢方向，混合到吉祥物自身比例上 ---- */
  function mascotAngles(pose, g) {
    var J = pose.j;
    function A(a, b) { return Math.atan2(b[1] - a[1], b[0] - a[0]); }
    function L(n, a) { return n + (a - n) * g; }
    return {
      torso: L(-Math.PI / 2, A(J.hip, J.sh)),
      armL:  L(2.05, A(J.sh, J.el)),
      foreL: L(1.92, A(J.el, J.hl)),
      armR:  L(1.09, A(J.sh, J.er)),
      foreR: L(1.22, A(J.er, J.hr)),
      legL:  L(1.78, A(J.hip, J.ka)),
      shinL: L(1.64, A(J.ka, J.aa)),
      legR:  L(1.36, A(J.hip, J.kb)),
      shinR: L(1.50, A(J.kb, J.ab))
    };
  }

  function mascot(svgId, kind, pose, o) {
    o = o || {};
    var sk = SKIN[kind] || SKIN.jibing;
    var A = mascotAngles(pose, o.gain == null ? 0.55 : o.gain);

    function D(a, l) { return [Math.cos(a) * l, Math.sin(a) * l]; }
    function P(p0, d) { return [p0[0] + d[0], p0[1] + d[1]]; }

    var lean = Math.max(-0.46, Math.min(0.46, A.torso + Math.PI / 2));
    var up = [Math.sin(lean), -Math.cos(lean)];

    var hip = [500, 668];
    var sh = P(hip, [up[0] * 226, up[1] * 226]);
    var bodyC = P(hip, [up[0] * 116, up[1] * 116]);
    var headC = P(sh, [up[0] * 116, up[1] * 116]);
    var r = 136;

    var shL = P(sh, [-94, 8]), shR = P(sh, [94, 8]);
    var elL = P(shL, D(A.armL, 116)), haL = P(elL, D(A.foreL, 102));
    var elR = P(shR, D(A.armR, 116)), haR = P(elR, D(A.foreR, 102));

    var hipL = P(hip, [-50, 0]), hipR = P(hip, [50, 0]);
    var knL = P(hipL, D(A.legL, 152)), anL = P(knL, D(A.shinL, 142));
    var knR = P(hipR, D(A.legR, 152)), anR = P(knR, D(A.shinR, 142));

    var J = { head: headC, sh: sh, hip: hip, elL: elL, haL: haL, elR: elR, haR: haR,
              knL: knL, anL: anL, knR: knR, anR: anR };

    var out = '';
    out += '<ellipse cx="500" cy="956" rx="240" ry="24" fill="rgba(0,0,0,.32)"/>';
    out += trackMarkup(pose, o.trackColor || 'rgba(128,150,180,.20)', 10);

    /* 腿 + 脚 */
    out += BS.mark(BS.limb(hip, knL, 8, 12), 104, { color: sk.limb, entry: .06, exit: 'soft', asym: .03, flat: true });
    out += BS.mark(BS.limb(knL, anL, 5, 12), 94, { color: sk.limb, entry: .06, exit: 'soft', asym: .03, flat: true });
    out += BS.mark(BS.limb(hip, knR, -8, 12), 104, { color: sk.limb, entry: .06, exit: 'soft', asym: .03, flat: true });
    out += BS.mark(BS.limb(knR, anR, -5, 12), 94, { color: sk.limb, entry: .06, exit: 'soft', asym: .03, flat: true });
    out += '<ellipse cx="' + anL[0] + '" cy="' + (anL[1] + 10) + '" rx="48" ry="18" fill="' + sk.horn + '"/>';
    out += '<ellipse cx="' + anR[0] + '" cy="' + (anR[1] + 10) + '" rx="48" ry="18" fill="' + sk.horn + '"/>';

    /* 躯干：圆角矩形，随体势微倾 */
    var deg = (lean * 180 / Math.PI).toFixed(1);
    out += '<g transform="rotate(' + deg + ' ' + bodyC[0].toFixed(1) + ' ' + bodyC[1].toFixed(1) + ')">' +
      '<rect x="' + (bodyC[0] - 137) + '" y="' + (bodyC[1] - 132) + '" width="274" height="264" rx="118" fill="' + sk.torso + '"/>' +
      '<path d="M' + (bodyC[0] - 34) + ' ' + (bodyC[1] - 54) + ' l14 26 26 -8 -12 24 22 15 -26 6 -2 27 -16 -20 -24 12 9 -25 -21 -17 26 -4z" fill="rgba(255,255,255,.55)"/>' +
      '</g>';

    /* 手臂 */
    out += BS.mark(BS.limb(shL, elL, 6, 12), 76, { color: sk.limb, entry: .08, exit: 'soft', asym: .03, flat: true });
    out += BS.mark(BS.limb(elL, haL, 5, 12), 66, { color: sk.limb, entry: .08, exit: 'soft', asym: .03, flat: true });
    out += BS.mark(BS.limb(shR, elR, -6, 12), 76, { color: sk.limb, entry: .08, exit: 'soft', asym: .03, flat: true });
    out += BS.mark(BS.limb(elR, haR, -5, 12), 66, { color: sk.limb, entry: .08, exit: 'soft', asym: .03, flat: true });

    /* 围巾 */
    out += BS.mark(BS.limb(P(sh, [-104, -6]), P(sh, [98, 10]), -18, 12), 54,
      { color: sk.scarf, entry: .06, exit: 'taper', asym: .06, flat: true });
    out += BS.mark(BS.limb(P(sh, [46, 12]), P(sh, [128, 168]), 30, 12), 40,
      { color: sk.scarf, entry: .08, exit: 'taper', asym: .1, flat: true });

    /* 头 */
    out += '<circle cx="' + headC[0].toFixed(1) + '" cy="' + headC[1].toFixed(1) + '" r="' + r + '" fill="' + sk.head + '"/>';
    out += '<circle cx="' + headC[0].toFixed(1) + '" cy="' + headC[1].toFixed(1) + '" r="' + r +
      '" fill="none" stroke="' + sk.headLine + '" stroke-width="4" opacity=".4"/>';

    /* 头顶装饰 */
    if (kind === 'jibing') {
      out += BS.mark(BS.limb(P(headC, [-58, -122]), P(headC, [-138, -248]), -38, 12), 34,
        { color: sk.horn, entry: .45, exit: 'taper', asym: .16, flat: true });
      out += BS.mark(BS.limb(P(headC, [-112, -204]), P(headC, [-206, -232]), -24, 10), 26,
        { color: sk.horn, entry: .4, exit: 'taper', asym: .16, flat: true });
      out += BS.mark(BS.limb(P(headC, [58, -122]), P(headC, [138, -248]), 38, 12), 34,
        { color: sk.horn, entry: .45, exit: 'taper', asym: .16, flat: true });
      out += BS.mark(BS.limb(P(headC, [112, -204]), P(headC, [206, -232]), 24, 10), 26,
        { color: sk.horn, entry: .4, exit: 'taper', asym: .16, flat: true });
    } else {
      var lv = [[-1, -.3], [0, -1], [1, -.3]];
      for (var q = 0; q < 3; q++) {
        var aa = -Math.PI / 2 + lv[q][0] * .68;
        out += BS.mark(BS.limb(P(headC, [lv[q][0] * 28, -r + 8]),
          P(headC, [Math.cos(aa) * 158, Math.sin(aa) * 158]), lv[q][0] * 26, 10), 30,
          { color: sk.horn, entry: .65, exit: 'taper', asym: .2, flat: true });
      }
      out += '<circle cx="' + (headC[0] - 62) + '" cy="' + (headC[1] - r + 2) + '" r="16" fill="#C0392B"/>';
      out += '<circle cx="' + (headC[0] + 56) + '" cy="' + (headC[1] - r - 8) + '" r="14" fill="#C0392B"/>';
      out += '<circle cx="' + (headC[0] + 2) + '" cy="' + (headC[1] - r - 30) + '" r="12" fill="#C0392B"/>';
    }

    /* 护目镜 */
    var gx = headC[0], gy = headC[1] + 2;
    out += '<rect x="' + (gx - 122) + '" y="' + (gy - 38) + '" width="244" height="88" rx="44" fill="' + sk.goggle + '"/>';
    out += '<rect x="' + (gx - 110) + '" y="' + (gy - 28) + '" width="220" height="68" rx="34" fill="' + sk.lens + '" opacity=".94"/>';
    out += '<ellipse cx="' + (gx - 54) + '" cy="' + (gy - 6) + '" rx="36" ry="16" fill="#fff" opacity=".55"/>';
    out += '<path d="M' + (gx - 26) + ' ' + (gy + 82) + ' q 26 22 52 0" fill="none" stroke="#15243A" ' +
      'stroke-width="7" stroke-linecap="round" opacity=".7"/>';

    /* 骨架透视 */
    if (o.skeleton) {
      var segs = [['sh', 'hip'], ['sh', 'elL'], ['elL', 'haL'], ['sh', 'elR'], ['elR', 'haR'],
                  ['hip', 'knL'], ['knL', 'anL'], ['hip', 'knR'], ['knR', 'anR'], ['sh', 'head']];
      var gs = '<g stroke="' + (o.skelColor || '#FFD172') + '" stroke-width="5" ' +
        'stroke-dasharray="14 10" fill="none" opacity=".95">';
      for (var si = 0; si < segs.length; si++) {
        var p1 = J[segs[si][0]], p2 = J[segs[si][1]];
        gs += '<line x1="' + p1[0].toFixed(1) + '" y1="' + p1[1].toFixed(1) +
          '" x2="' + p2[0].toFixed(1) + '" y2="' + p2[1].toFixed(1) + '"/>';
      }
      gs += '</g>';
      var gd = '<g fill="' + (o.skelColor || '#FFD172') + '">';
      for (var kk in J) gd += '<circle cx="' + J[kk][0].toFixed(1) + '" cy="' + J[kk][1].toFixed(1) + '" r="12"/>';
      gd += '</g>';
      out += gs + gd;
    }
    return out;
  }

  function mascotSVG(kind, pose, o) {
    return '<svg viewBox="0 0 1000 1000" class="fig" preserveAspectRatio="xMidYMid meet" aria-hidden="true">' +
      mascot(kind, kind, pose, o) + '</svg>';
  }

  return { figure: figure, figureSVG: figureSVG, mascot: mascot, mascotSVG: mascotSVG, joints: joints };
})();




