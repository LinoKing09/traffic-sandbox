'use strict';
// ---------- Hilfsfunktionen ----------
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

function angNorm(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function segIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax, ry = by - ay, sx = dx - cx, sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
}

// Polylinie mit Bogenlaenge
function makePoly(pts) {
  const n = pts.length;
  const xs = new Float32Array(n), ys = new Float32Array(n), cum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    xs[i] = pts[i].x; ys[i] = pts[i].y;
    if (i) cum[i] = cum[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  }
  return { xs, ys, cum, len: Math.max(cum[n - 1], 0.01) };
}

function cubicPoly(p0, c1, c2, p3, n) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, m = 1 - t;
    pts.push({
      x: m * m * m * p0.x + 3 * m * m * t * c1.x + 3 * m * t * t * c2.x + t * t * t * p3.x,
      y: m * m * m * p0.y + 3 * m * m * t * c1.y + 3 * m * t * t * c2.y + t * t * t * p3.y,
    });
  }
  return makePoly(pts);
}

// Position und Richtung auf einer Polylinie bei Bogenlaenge s
function polyAt(P, s, out) {
  const n = P.xs.length;
  if (s <= 0) {
    const hx = P.xs[1] - P.xs[0], hy = P.ys[1] - P.ys[0], l = Math.hypot(hx, hy) || 1;
    out.x = P.xs[0] + hx / l * s; out.y = P.ys[0] + hy / l * s; out.hx = hx / l; out.hy = hy / l;
    return out;
  }
  let lo = 0, hi = n - 1;
  if (s >= P.cum[hi]) { lo = n - 2; }
  else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P.cum[m] <= s) lo = m; else hi = m; } }
  const seg = (P.cum[lo + 1] - P.cum[lo]) || 1;
  const f = (s - P.cum[lo]) / seg;
  let hx = P.xs[lo + 1] - P.xs[lo], hy = P.ys[lo + 1] - P.ys[lo];
  const l = Math.hypot(hx, hy) || 1; hx /= l; hy /= l;
  out.x = P.xs[lo] + (P.xs[lo + 1] - P.xs[lo]) * f;
  out.y = P.ys[lo] + (P.ys[lo + 1] - P.ys[lo]) * f;
  out.hx = hx; out.hy = hy;
  return out;
}

function polyCross(A, B) {
  for (let i = 0; i < A.xs.length - 1; i++) for (let j = 0; j < B.xs.length - 1; j++) {
    const r = segIntersect(A.xs[i], A.ys[i], A.xs[i + 1], A.ys[i + 1], B.xs[j], B.ys[j], B.xs[j + 1], B.ys[j + 1]);
    if (r) return { sa: A.cum[i] + r.t * (A.cum[i + 1] - A.cum[i]), sb: B.cum[j] + r.u * (B.cum[j + 1] - B.cum[j]) };
  }
  return null;
}

function roundRectPath(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
