/* ============================================================
   brush.js —— 「春长笔」核心渲染引擎
   中心线 + 宽度剖面 + 起收笔  ->  书法笔画路径
   ============================================================ */
window.BS = (function () {
  'use strict';

  function ss(x) { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }
  function fx(v) { return Math.round(v * 10) / 10; }
  function pt(p) { return fx(p[0]) + ',' + fx(p[1]); }

  /* ---------- 曲线 ---------- */
  function bezierPts(p0, p1, p2, p3, n) {
    var out = [], i, t, u;
    for (i = 0; i <= n; i++) {
      t = i / n; u = 1 - t;
      out.push([
        u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
        u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]
      ]);
    }
    return out;
  }

  /* 两点之间带弧度的肢段 */
  function limb(a, b, bow, n) {
    bow = bow || 0;
    n = n || 14;
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var len = Math.hypot(dx, dy) || 1;
    var nx = -dy / len, ny = dx / len;
    return bezierPts(
      a,
      [a[0] + dx * 0.34 + nx * bow, a[1] + dy * 0.34 + ny * bow],
      [a[0] + dx * 0.68 + nx * bow, a[1] + dy * 0.68 + ny * bow],
      b, n
    );
  }

  /* 折线平滑（Catmull-Rom，用于赛道线） */
  function smoothThrough(pts, n) {
    if (pts.length < 2) return pts.slice();
    n = n || 26;
    var out = [], i, t, segs = pts.length - 1;
    var per = Math.max(2, Math.round(n / segs));
    for (i = 0; i < segs; i++) {
      var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1],
          p3 = pts[Math.min(segs, i + 2)];
      for (t = 0; t < per; t++) {
        var k = t / per, k2 = k * k, k3 = k2 * k;
        out.push([
          0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * k +
            (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * k2 +
            (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * k3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * k +
            (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * k2 +
            (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * k3)
        ]);
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }

  /* ---------- 宽度剖面 ---------- */
  function profileAt(t, o) {
    var entry = o.entry == null ? 0.5 : o.entry;
    var exit = o.exit || 'taper';
    if (o.flat) {
      /* 肢体剖面：近等宽 + 起笔微鼓 + 末端轻收，像一支马克笔 */
      var fw = 0.97 - 0.09 * ss(t);
      fw += 0.20 * entry * (1 - ss(t / 0.14));
      fw *= 1 - 0.52 * ss((t - 0.76) / 0.24);
      return Math.max(fw, 0.06);
    }
    var w = 0.88 + 0.12 * Math.cos(t * Math.PI * 1.15);
    w += 0.62 * entry * (1 - ss(t / 0.10));
    if (exit === 'taper') {
      w *= 1 - 0.72 * ss((t - 0.52) / 0.48);
    } else if (exit === 'soft') {
      w *= 1 - 0.55 * ss((t - 0.70) / 0.30);
    }
    return Math.max(w, 0.04);
  }

  /* ---------- 笔画：中心线 -> 闭合轮廓 ---------- */
  function outline(pts, W, o) {
    o = o || {};
    var asym = o.asym == null ? 0.16 : o.asym;
    var n = pts.length, L = [], R = [], hw = [], i;
    for (i = 0; i < n; i++) {
      var t = n > 1 ? i / (n - 1) : 0;
      hw[i] = W * profileAt(t, o) / 2;
      var dx, dy;
      if (i === 0) { dx = pts[1][0] - pts[0][0]; dy = pts[1][1] - pts[0][1]; }
      else if (i === n - 1) { dx = pts[n - 1][0] - pts[n - 2][0]; dy = pts[n - 1][1] - pts[n - 2][1]; }
      else { dx = pts[i + 1][0] - pts[i - 1][0]; dy = pts[i + 1][1] - pts[i - 1][1]; }
      var l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l;
      L.push([pts[i][0] + nx * hw[i] * (1 + asym), pts[i][1] + ny * hw[i] * (1 + asym)]);
      R.push([pts[i][0] - nx * hw[i] * (1 - asym), pts[i][1] - ny * hw[i] * (1 - asym)]);
    }
    var d = 'M' + pt(L[0]);
    for (i = 1; i < n; i++) d += 'L' + pt(L[i]);
    for (i = n - 1; i >= 0; i--) d += 'L' + pt(R[i]);
    return { d: d + 'Z', hw0: hw[0], hwLast: hw[n - 1] };
  }

  /* 笔画 -> SVG 片段 */
  function mark(pts, W, o) {
    o = o || {};
    var color = o.color || '#0A1626';
    var res = outline(pts, W, o);
    var s = '<path d="' + res.d + '" fill="' + color + '"/>';
    if ((o.entry == null ? 0.5 : o.entry) > 0.22 && res.hw0 > 0.6 && o.cap !== false) {
      s += '<circle cx="' + fx(pts[0][0]) + '" cy="' + fx(pts[0][1]) +
        '" r="' + fx(res.hw0 * 1.02) + '" fill="' + color + '"/>';
    }
    if (o.tail > 0) s += tail(pts, W, o);
    return s;
  }

  /* 收笔的「挑」：从末端甩出的一段锥形 */
  function tail(pts, W, o) {
    var n = pts.length;
    var a = pts[n - 2], b = pts[n - 1];
    var dx = b[0] - a[0], dy = b[1] - a[1];
    var len = Math.hypot(dx, dy) || 1;
    var ang = Math.atan2(dy, dx) + (o.tailAngle == null ? -0.55 : o.tailAngle);
    var L = W * (o.tail || 1) * 1.15;
    var end = [b[0] + Math.cos(ang) * L, b[1] + Math.sin(ang) * L];
    var mid = [b[0] + Math.cos(ang) * L * 0.5, b[1] + Math.sin(ang) * L * 0.5];
    var c = bezierPts(b, [mid[0] - dy * 0.12, mid[1] + dx * 0.12], mid, end, 10);
    return '<path d="' + outline(c, W * 0.42, { entry: 0.1, exit: 'taper', asym: 0.05 }).d +
      '" fill="' + (o.color || '#0A1626') + '"/>';
  }

  return {
    ss: ss, fx: fx, pt: pt,
    bezierPts: bezierPts, limb: limb, smoothThrough: smoothThrough,
    profileAt: profileAt, outline: outline, mark: mark, tail: tail
  };
})();

