'use strict';
// ---------- Darstellung ----------
const BG_M = 40; // Rand um die Karte, der mitgezeichnet wird
const C = {
  grass: '#6c9448', walk: '#cdc8bd', walkLine: 'rgba(90,85,75,0.10)', curb: '#8e8a82', asphalt: '#45474b',
  mark: '#f1f1ec', red: '#ff3b30', yellow: '#ffc400', green: '#2fd158', dark: '#1b1f24',
};

// ---------- Kreuzungsflaeche mit abgerundeten Ecken ----------
function nodeShape(ctx, N, ext) {
  const items = [];
  for (const r of N.roads) {
    const dr = dirAway(r, N), cl = clearAt(r, N);
    const p = { x: N.x + dr.x * cl, y: N.y + dr.y * cl };
    const P1 = { x: p.x + r.n.x * (r.hwR + ext), y: p.y + r.n.y * (r.hwR + ext) };
    const P2 = { x: p.x - r.n.x * (r.hwL + ext), y: p.y - r.n.y * (r.hwL + ext) };
    const B = dr.x * (P1.y - p.y) - dr.y * (P1.x - p.x) > 0 ? P1 : P2;
    items.push({ ang: Math.atan2(dr.y, dr.x), d: dr, A: B === P1 ? P2 : P1, B });
  }
  items.sort((a, b) => a.ang - b.ang);
  ctx.beginPath();
  ctx.moveTo(items[0].A.x, items[0].A.y);
  for (let i = 0; i < items.length; i++) {
    const a = items[i], b = items[(i + 1) % items.length];
    ctx.lineTo(a.B.x, a.B.y);
    const c = cornerCtrl(a.B, a.d, b.A, b.d);
    if (c) ctx.quadraticCurveTo(c.x, c.y, b.A.x, b.A.y); else ctx.lineTo(b.A.x, b.A.y);
  }
  ctx.closePath();
}
function cornerCtrl(B, dB, A, dA) {
  const rx = -dB.x, ry = -dB.y, sx = -dA.x, sy = -dA.y;
  const den = rx * sy - ry * sx;
  if (Math.abs(den) < 1e-3) return null;
  const qx = A.x - B.x, qy = A.y - B.y;
  const t = (qx * sy - qy * sx) / den, u = (qx * ry - qy * rx) / den;
  if (t <= 0 || u <= 0 || t > 60 || u > 60) return null;
  return { x: B.x + rx * t, y: B.y + ry * t };
}
function roadQuad(ctx, r, ext) {
  const R = r.hwR + ext, L = r.hwL + ext;
  ctx.beginPath();
  ctx.moveTo(r.A.x + r.n.x * R, r.A.y + r.n.y * R);
  ctx.lineTo(r.B.x + r.n.x * R, r.B.y + r.n.y * R);
  ctx.lineTo(r.B.x - r.n.x * L, r.B.y - r.n.y * L);
  ctx.lineTo(r.A.x - r.n.x * L, r.A.y - r.n.y * L);
  ctx.closePath();
}
function fillNet(ctx, W, ext, color) {
  ctx.fillStyle = color;
  for (const r of W.roads) { roadQuad(ctx, r, ext); ctx.fill(); }
  for (const N of W.inters) { nodeShape(ctx, N, ext); ctx.fill(); }
}

// ---------- Hintergrund vorrendern ----------
function renderBackground(W) {
  const w = W.w + BG_M * 2, h = W.h + BG_M * 2;
  const res = Math.min(16, 4096 / Math.max(w, h));
  const cv = document.createElement('canvas');
  cv.width = Math.round(w * res); cv.height = Math.round(h * res);
  const ctx = cv.getContext('2d');
  ctx.setTransform(res, 0, 0, res, BG_M * res, BG_M * res);
  const R = rng(W.def.seed || 1);
  // Wiese
  ctx.fillStyle = C.grass; ctx.fillRect(-BG_M, -BG_M, w, h);
  for (let i = 0; i < 1400; i++) {
    const x = -BG_M + R() * w, y = -BG_M + R() * h, rr = 1 + R() * 9;
    ctx.fillStyle = R() < 0.5 ? `rgba(40,70,25,${0.03 + R() * 0.05})` : `rgba(170,200,110,${0.03 + R() * 0.05})`;
    ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill();
  }
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = R() < 0.5 ? 'rgba(30,60,20,0.18)' : 'rgba(190,215,140,0.16)';
    ctx.fillRect(-BG_M + R() * w, -BG_M + R() * h, 0.25, 0.25);
  }
  // Gehwege, Bordstein, Asphalt
  fillNet(ctx, W, SW, C.walk);
  ctx.save();
  ctx.beginPath();
  for (const r of W.roads) { roadQuad(ctx, r, SW); }
  ctx.clip();
  ctx.strokeStyle = C.walkLine; ctx.lineWidth = 0.06;
  for (let x = -BG_M; x < W.w + BG_M; x += 1.2) { ctx.beginPath(); ctx.moveTo(x, -BG_M); ctx.lineTo(x, W.h + BG_M); ctx.stroke(); }
  for (let y = -BG_M; y < W.h + BG_M; y += 1.2) { ctx.beginPath(); ctx.moveTo(-BG_M, y); ctx.lineTo(W.w + BG_M, y); ctx.stroke(); }
  ctx.restore();
  fillNet(ctx, W, 0.3, C.curb);
  fillNet(ctx, W, 0, C.asphalt);
  // Asphaltstruktur und Fahrspuren
  ctx.save();
  ctx.beginPath();
  for (const r of W.roads) roadQuad(ctx, r, 0);
  for (const N of W.inters) { nodeShape(ctx, N, 0); }
  ctx.clip('nonzero');
  for (let i = 0; i < 26000; i++) {
    const g = 40 + R() * 60 | 0;
    ctx.fillStyle = `rgba(${g},${g},${g + 4},0.35)`;
    ctx.fillRect(-BG_M + R() * w, -BG_M + R() * h, 0.18, 0.18);
  }
  ctx.strokeStyle = 'rgba(20,20,22,0.13)'; ctx.lineWidth = 0.7;
  for (const l of W.lanes) {
    for (const o of [-0.85, 0.85]) {
      ctx.beginPath();
      const ext = l.from.inter ? 0 : 10;
      ctx.moveTo(l.p0.x + l.rn.x * o - l.hd.x * ext, l.p0.y + l.rn.y * o - l.hd.y * ext);
      ctx.lineTo(l.p1.x + l.rn.x * o, l.p1.y + l.rn.y * o);
      ctx.stroke();
    }
  }
  for (let i = 0; i < 18; i++) {
    const x = R() * W.w, y = R() * W.h;
    ctx.fillStyle = 'rgba(25,25,28,0.18)';
    ctx.beginPath(); ctx.ellipse(x, y, 2 + R() * 5, 1 + R() * 3, R() * 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
  drawMarkings(ctx, W);
  // Kanaldeckel
  for (const l of W.lanes) {
    if (R() < 0.5) continue;
    const t = 0.3 + R() * 0.4;
    const x = lerp(l.p0.x, l.p1.x, t), y = lerp(l.p0.y, l.p1.y, t);
    ctx.fillStyle = '#3a3c40'; ctx.beginPath(); ctx.arc(x, y, 0.45, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5a5d62'; ctx.lineWidth = 0.08; ctx.stroke();
  }
  placeScenery(ctx, W, R);
  return { cv, x: -BG_M, y: -BG_M, w, h };
}

// ---------- Markierungen ----------
function drawMarkings(ctx, W) {
  ctx.fillStyle = C.mark; ctx.strokeStyle = C.mark;
  const line = (r, u0, u1, lat, dash, wdt) => {
    if (u1 - u0 < 0.3) return;
    ctx.lineWidth = wdt || 0.15;
    ctx.setLineDash(dash || []);
    ctx.beginPath();
    ctx.moveTo(r.A.x + r.d.x * u0 + r.n.x * lat, r.A.y + r.d.y * u0 + r.n.y * lat);
    ctx.lineTo(r.A.x + r.d.x * u1 + r.n.x * lat, r.A.y + r.d.y * u1 + r.n.y * lat);
    ctx.stroke();
  };
  for (const r of W.roads) {
    const L = r.L;
    const uA = r.A.inter ? r.clA + CW : -BG_M, uB = r.B.inter ? L - r.clB - CW : L + BG_M;
    const sA = r.A.inter ? r.clA + CW + 0.8 : null, sB = r.B.inter ? L - r.clB - CW - 0.8 : null;
    const DASH = [3, 6], SOLID = 18;
    // Mittellinie
    if (r.nf && r.nr) {
      if (r.nf >= 2 || r.nr >= 2) { line(r, uA, uB, 0, [], 0.3); }
      else {
        const a = sA !== null ? sA + SOLID : uA, b = sB !== null ? sB - SOLID : uB;
        line(r, a, b, 0, DASH);
        if (sA !== null) line(r, uA, a, 0, []);
        if (sB !== null) line(r, b, uB, 0, []);
      }
    }
    // Spurtrenner
    for (let i = 1; i < r.nf; i++) {
      const lat = (r.nf - i) * LW;
      const b = sB !== null ? sB - 22 : uB;
      line(r, uA, b, lat, DASH); if (sB !== null) line(r, b, uB, lat, [], 0.15);
    }
    for (let i = 1; i < r.nr; i++) {
      const lat = -(r.nr - i) * LW;
      const a = sA !== null ? sA + 22 : uA;
      line(r, a, uB, lat, DASH); if (sA !== null) line(r, uA, a, lat, [], 0.15);
    }
    ctx.setLineDash([]);
    // Haltelinien, Zebrastreifen, Pfeile
    for (const end of ['A', 'B']) {
      const N = r[end];
      if (!N.inter) continue;
      const cl = end === 'A' ? r.clA : r.clB;
      const u0 = end === 'A' ? cl : L - cl - CW;
      // Zebrastreifen
      for (let lat = -r.hwL + 0.5; lat <= r.hwR - 0.5; lat += 1.0) {
        ctx.save();
        ctx.translate(r.A.x + r.d.x * (u0 + 0.4) + r.n.x * lat, r.A.y + r.d.y * (u0 + 0.4) + r.n.y * lat);
        ctx.transform(r.d.x, r.d.y, r.n.x, r.n.y, 0, 0);
        ctx.fillRect(0, -0.25, CW - 0.8, 0.5);
        ctx.restore();
      }
      // Haltelinie auf der Zufahrtsseite
      const s = end === 'B' ? sB : sA;
      const lat0 = end === 'B' ? 0 : -r.hwL, lat1 = end === 'B' ? r.hwR : 0;
      if ((end === 'B' && r.nf) || (end === 'A' && r.nr)) {
        ctx.save();
        ctx.translate(r.A.x + r.d.x * s, r.A.y + r.d.y * s);
        ctx.transform(r.d.x, r.d.y, r.n.x, r.n.y, 0, 0);
        ctx.fillRect(-0.25, lat0, 0.5, lat1 - lat0);
        ctx.restore();
      }
    }
  }
  for (const l of W.lanes) {
    if (!l.to.inter) continue;
    const p = { x: l.p1.x - l.hd.x * 9, y: l.p1.y - l.hd.y * 9 };
    let mask = '';
    for (const k of Object.keys(l.paths)) mask += k;
    drawArrow(ctx, p.x, p.y, l.hd.x, l.hd.y, mask);
  }
}

function drawArrow(ctx, x, y, hx, hy, mask) {
  ctx.save();
  ctx.translate(x, y); ctx.transform(hx, hy, -hy, hx, 0, 0);
  ctx.strokeStyle = C.mark; ctx.fillStyle = C.mark; ctx.lineWidth = 0.32; ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
  ctx.beginPath(); ctx.moveTo(-3.2, 0); ctx.lineTo(0, 0); ctx.stroke();
  if (mask.includes('S')) {
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(1.8, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(3.1, 0); ctx.lineTo(1.6, -0.6); ctx.lineTo(1.6, 0.6); ctx.closePath(); ctx.fill();
  }
  for (const [k, sg] of [['R', 1], ['L', -1]]) {
    if (!mask.includes(k)) continue;
    ctx.beginPath(); ctx.moveTo(-0.9, 0); ctx.quadraticCurveTo(0.6, 0, 0.6, 1.0 * sg); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0.6, 2.1 * sg); ctx.lineTo(0, 0.9 * sg); ctx.lineTo(1.2, 0.9 * sg); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---------- Haeuser und Baeume ----------
function corridorHit(W, x, y, pad) {
  for (const r of W.roads) {
    const px = x - r.A.x, py = y - r.A.y;
    const u = px * r.d.x + py * r.d.y, lat = px * r.n.x + py * r.n.y;
    if (u < -8 || u > r.L + 8) continue;
    if (lat >= 0 ? lat < r.hwR + SW + pad : -lat < r.hwL + SW + pad) return true;
  }
  for (const N of W.inters) {
    let m = 0;
    for (const r of N.roads) m = Math.max(m, clearAt(r, N));
    if (Math.hypot(x - N.x, y - N.y) < m + SW + pad) return true;
  }
  return false;
}

function placeScenery(ctx, W, R) {
  const houses = [];
  const x0 = -BG_M + 2, y0 = -BG_M + 2, x1 = W.w + BG_M - 2, y1 = W.h + BG_M - 2;
  for (let i = 0; i < 1600 && houses.length < 160; i++) {
    const hw = 8 + R() * 13, hh = 7 + R() * 9;
    const rot = R() < 0.5;
    const w = rot ? hh : hw, h = rot ? hw : hh;
    const x = x0 + R() * (x1 - x0 - w), y = y0 + R() * (y1 - y0 - h);
    let bad = false;
    for (let a = 0; a <= 2 && !bad; a++) for (let b = 0; b <= 2 && !bad; b++) if (corridorHit(W, x + w * a / 2, y + h * b / 2, 1.5)) bad = true;
    if (bad) continue;
    if (houses.some(o => x < o.x + o.w + 2.5 && x + w + 2.5 > o.x && y < o.y + o.h + 2.5 && y + h + 2.5 > o.y)) continue;
    houses.push({ x, y, w, h, style: R(), tone: R(), rot });
  }
  // Schatten
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  for (const o of houses) { ctx.fillRect(o.x + 1.4, o.y + 1.6, o.w, o.h); }
  for (const o of houses) drawHouse(ctx, o, R);
  // Strassenbaeume und freie Baeume
  const trees = [];
  for (const r of W.roads) {
    for (const side of [1, -1]) {
      const lat = side > 0 ? r.hwR + SW - 0.9 : -(r.hwL + SW - 0.9);
      for (let u = 8 + R() * 6; u < r.L - 4; u += 13 + R() * 5) {
        const x = r.A.x + r.d.x * u + r.n.x * lat, y = r.A.y + r.d.y * u + r.n.y * lat;
        if (W.inters.some(N => Math.hypot(N.x - x, N.y - y) < 26)) continue;
        if (x < -BG_M || y < -BG_M || x > W.w + BG_M || y > W.h + BG_M) continue;
        if (houses.some(o => x > o.x - 2 && x < o.x + o.w + 2 && y > o.y - 2 && y < o.y + o.h + 2)) continue;
        trees.push({ x, y, r: 2.2 + R() * 0.8 });
      }
    }
  }
  for (let i = 0; i < 500 && trees.length < 220; i++) {
    const x = x0 + R() * (x1 - x0), y = y0 + R() * (y1 - y0), r = 2 + R() * 2.4;
    if (corridorHit(W, x, y, r)) continue;
    if (houses.some(o => x > o.x - r && x < o.x + o.w + r && y > o.y - r && y < o.y + o.h + r)) continue;
    trees.push({ x, y, r });
  }
  for (const t of trees) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.arc(t.x + 1.1, t.y + 1.3, t.r, 0, TAU); ctx.fill(); }
  for (const t of trees) drawTree(ctx, t, R);
}

function drawHouse(ctx, o, R) {
  const tiles = ['#a4483a', '#8f3f33', '#b25a3c', '#6b4a3b', '#5b5f66', '#7a3a32'];
  const flat = o.style < 0.28;
  if (flat) {
    ctx.fillStyle = ['#9da2a6', '#b5b2aa', '#8f969b'][Math.floor(o.tone * 3)];
    ctx.fillRect(o.x, o.y, o.w, o.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 0.4; ctx.strokeRect(o.x + 0.4, o.y + 0.4, o.w - 0.8, o.h - 0.8);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 2; i++) ctx.fillRect(o.x + 1.5 + R() * (o.w - 4), o.y + 1.5 + R() * (o.h - 4), 1.6, 1.2);
    ctx.fillStyle = '#d7d9db'; ctx.fillRect(o.x + o.w * 0.6, o.y + o.h * 0.3, 1.4, 1.0);
    return;
  }
  const col = tiles[Math.floor(o.tone * tiles.length)];
  const horiz = o.w >= o.h;
  ctx.fillStyle = col; ctx.fillRect(o.x, o.y, o.w, o.h);
  // Dachhaelften: eine Seite im Licht, eine im Schatten
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  if (horiz) ctx.fillRect(o.x, o.y + o.h / 2, o.w, o.h / 2); else ctx.fillRect(o.x + o.w / 2, o.y, o.w / 2, o.h);
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  if (horiz) ctx.fillRect(o.x, o.y, o.w, o.h / 2); else ctx.fillRect(o.x, o.y, o.w / 2, o.h);
  // Ziegelreihen
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.08;
  if (horiz) for (let y = o.y + 0.6; y < o.y + o.h; y += 0.6) { ctx.beginPath(); ctx.moveTo(o.x, y); ctx.lineTo(o.x + o.w, y); ctx.stroke(); }
  else for (let x = o.x + 0.6; x < o.x + o.w; x += 0.6) { ctx.beginPath(); ctx.moveTo(x, o.y); ctx.lineTo(x, o.y + o.h); ctx.stroke(); }
  // First
  ctx.strokeStyle = 'rgba(40,20,15,0.55)'; ctx.lineWidth = 0.3;
  ctx.beginPath();
  if (horiz) { ctx.moveTo(o.x + 0.3, o.y + o.h / 2); ctx.lineTo(o.x + o.w - 0.3, o.y + o.h / 2); }
  else { ctx.moveTo(o.x + o.w / 2, o.y + 0.3); ctx.lineTo(o.x + o.w / 2, o.y + o.h - 0.3); }
  ctx.stroke();
  // Schornstein / Dachfenster
  ctx.fillStyle = '#6d5a50'; ctx.fillRect(o.x + o.w * 0.25, o.y + o.h * 0.2, 0.9, 0.9);
  if (o.style > 0.6) { ctx.fillStyle = '#2f3b45'; ctx.fillRect(o.x + o.w * 0.65, o.y + o.h * (horiz ? 0.62 : 0.4), 1.3, 1.0); }
}

function drawTree(ctx, t, R) {
  const g = ctx.createRadialGradient(t.x - t.r * 0.35, t.y - t.r * 0.35, t.r * 0.1, t.x, t.y, t.r);
  const k = R();
  g.addColorStop(0, k < 0.5 ? '#7fae4e' : '#86b85a');
  g.addColorStop(1, k < 0.5 ? '#2f5a26' : '#3b6a2c');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(t.x + (R() - 0.6) * t.r, t.y + (R() - 0.6) * t.r, t.r * 0.35, 0, TAU); ctx.fill(); }
}

// ---------- Ampeln ----------
function lampColors(state) {
  return {
    r: state === 'red' || state === 'redyellow', y: state === 'yellow' || state === 'redyellow', g: state === 'green',
  };
}
function drawSignalHead(ctx, g, time) {
  const { x, y } = g.head, hx = g.hd.x, hy = g.hd.y;
  ctx.save();
  ctx.translate(x, y);
  // Mast
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.arc(0.25, 0.3, 0.32, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5c636b'; ctx.beginPath(); ctx.arc(0, 0, 0.28, 0, TAU); ctx.fill();
  ctx.transform(-hy, hx, -hx, -hy, 0, 0); // lokale x-Achse quer zur Fahrbahn
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRectPath(ctx, -1.15, -0.25, 2.5, 1.0, 0.25); ctx.fill();
  ctx.fillStyle = C.dark; roundRectPath(ctx, -1.3, -0.5, 2.6, 1.0, 0.3); ctx.fill();
  const L = lampColors(g.state);
  const lamps = [[-0.82, L.r, C.red, '#4a1512'], [0, L.y, C.yellow, '#4a3a0a'], [0.82, L.g, C.green, '#0f3a1a']];
  for (const [lx, on, col, off] of lamps) {
    if (on) {
      const gl = ctx.createRadialGradient(lx, 0, 0.05, lx, 0, 1.4);
      gl.addColorStop(0, col); gl.addColorStop(0.35, col + 'aa'); gl.addColorStop(1, col + '00');
      ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(lx, 0, 1.4, 0, TAU); ctx.fill();
    }
    ctx.fillStyle = on ? col : off;
    if (g.kind === 'left') {
      ctx.beginPath(); ctx.arc(lx, 0, 0.34, 0, TAU); ctx.fillStyle = off; ctx.fill();
      if (on) {
        // Pfeil nach links (lokale -x-Achse = links in Fahrtrichtung)
        ctx.fillStyle = col;
        ctx.save(); ctx.translate(lx, 0);
        ctx.beginPath(); ctx.moveTo(-0.3, 0); ctx.lineTo(0.05, -0.3); ctx.lineTo(0.05, -0.1); ctx.lineTo(0.3, -0.1); ctx.lineTo(0.3, 0.1); ctx.lineTo(0.05, 0.1); ctx.lineTo(0.05, 0.3); ctx.closePath();
        ctx.fill(); ctx.restore();
      }
    } else { ctx.beginPath(); ctx.arc(lx, 0, 0.34, 0, TAU); ctx.fill(); }
  }
  ctx.restore();
}

// ---------- Fahrzeuge ----------
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  r = clamp(Math.round(r * k), 0, 255); g = clamp(Math.round(g * k), 0, 255); b = clamp(Math.round(b * k), 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawVehicle(ctx, v, time) {
  const p = pose(v, _p);
  const L = v.len, Wd = v.wid;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.transform(p.hx, p.hy, -p.hy, p.hx, 0, 0);
  const blinkOn = (time * 1.6 % 1) < 0.5;
  const braking = v.acc < -1 || (v.v < 0.5 && !v.crashed);
  if (v.type === 'bus') drawBus(ctx, v, L, Wd);
  else if (v.type === 'truck') drawTruck(ctx, v, L, Wd);
  else drawCar(ctx, v, L, Wd);
  // Lichter
  ctx.fillStyle = '#fff4cc';
  ctx.fillRect(L / 2 - 0.25, -Wd / 2 + 0.15, 0.22, 0.42); ctx.fillRect(L / 2 - 0.25, Wd / 2 - 0.57, 0.22, 0.42);
  ctx.fillStyle = braking ? '#ff2a2a' : '#8e1515';
  ctx.fillRect(-L / 2 + 0.02, -Wd / 2 + 0.15, 0.2, 0.42); ctx.fillRect(-L / 2 + 0.02, Wd / 2 - 0.57, 0.2, 0.42);
  if (braking) {
    ctx.fillStyle = 'rgba(255,40,40,0.25)';
    ctx.beginPath(); ctx.arc(-L / 2 - 0.2, -Wd / 2 + 0.36, 0.6, 0, TAU); ctx.arc(-L / 2 - 0.2, Wd / 2 - 0.36, 0.6, 0, TAU); ctx.fill();
  }
  if (v.blink && blinkOn && !v.crashed) {
    const sy = v.blink === 'L' ? -1 : 1;
    ctx.fillStyle = '#ffb000';
    ctx.fillRect(L / 2 - 0.45, sy * (Wd / 2 - 0.12) - 0.13, 0.4, 0.26);
    ctx.fillRect(-L / 2 + 0.05, sy * (Wd / 2 - 0.12) - 0.13, 0.4, 0.26);
    ctx.fillStyle = 'rgba(255,176,0,0.3)';
    ctx.beginPath(); ctx.arc(L / 2, sy * Wd / 2, 0.7, 0, TAU); ctx.arc(-L / 2, sy * Wd / 2, 0.7, 0, TAU); ctx.fill();
  }
  if (v.ems) {
    const ph = (time * 4) % 1 < 0.5;
    ctx.fillStyle = ph ? '#3d8bff' : '#1a3d8a'; ctx.fillRect(0.6, -0.8, 0.5, 0.7);
    ctx.fillStyle = !ph ? '#3d8bff' : '#1a3d8a'; ctx.fillRect(0.6, 0.1, 0.5, 0.7);
    const gl = ctx.createRadialGradient(0.85, ph ? -0.45 : 0.45, 0.1, 0.85, ph ? -0.45 : 0.45, 3);
    gl.addColorStop(0, 'rgba(80,150,255,0.55)'); gl.addColorStop(1, 'rgba(80,150,255,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0.85, ph ? -0.45 : 0.45, 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

function drawCar(ctx, v, L, Wd) {
  const col = v.type === 'taxi' ? '#efe3be' : v.ems ? '#f4f4f0' : v.color;
  roundRectPath(ctx, -L / 2, -Wd / 2, L, Wd, 0.65); ctx.fillStyle = col; ctx.fill();
  // seitliche Schattierung
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  roundRectPath(ctx, -L / 2, -Wd / 2, L, 0.32, 0.15); ctx.fill();
  roundRectPath(ctx, -L / 2, Wd / 2 - 0.32, L, 0.32, 0.15); ctx.fill();
  if (v.ems) {
    ctx.fillStyle = '#e8481c'; ctx.fillRect(-L / 2 + 0.2, -Wd / 2 + 0.05, L - 0.6, 0.25); ctx.fillRect(-L / 2 + 0.2, Wd / 2 - 0.3, L - 0.6, 0.25);
  }
  const vanLike = v.type === 'van' || v.ems;
  // Frontscheibe, Dach, Heckscheibe
  const fs = vanLike ? L * 0.26 : L * 0.12, fe = vanLike ? L * 0.36 : L * 0.3;
  ctx.fillStyle = '#1d2a36';
  ctx.beginPath(); ctx.moveTo(fs, -Wd / 2 + 0.28); ctx.lineTo(fe, -Wd / 2 + 0.2); ctx.lineTo(fe, Wd / 2 - 0.2); ctx.lineTo(fs, Wd / 2 - 0.28); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(160,190,215,0.35)';
  ctx.beginPath(); ctx.moveTo(fs + 0.1, -Wd / 2 + 0.38); ctx.lineTo(fs + 0.35, -Wd / 2 + 0.36); ctx.lineTo(fs + 0.2, Wd / 2 - 0.5); ctx.lineTo(fs + 0.05, Wd / 2 - 0.45); ctx.closePath(); ctx.fill();
  const rs = vanLike ? -L / 2 + 0.25 : -L * 0.36, re = vanLike ? -L / 2 + 0.6 : -L * 0.22;
  ctx.fillStyle = '#1d2a36';
  ctx.beginPath(); ctx.moveTo(rs, -Wd / 2 + 0.3); ctx.lineTo(re, -Wd / 2 + 0.24); ctx.lineTo(re, Wd / 2 - 0.24); ctx.lineTo(rs, Wd / 2 - 0.3); ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(col.startsWith('#') ? col : '#888888', 1.08);
  roundRectPath(ctx, re + 0.05, -Wd / 2 + 0.28, fs - re - 0.1, Wd - 0.56, 0.35); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.13)';
  roundRectPath(ctx, re + 0.25, -Wd / 2 + 0.45, fs - re - 0.5, (Wd - 0.9) * 0.45, 0.2); ctx.fill();
  // Spiegel
  ctx.fillStyle = shade(col.startsWith('#') ? col : '#888888', 0.8);
  ctx.fillRect(fs - 0.05, -Wd / 2 - 0.16, 0.28, 0.18); ctx.fillRect(fs - 0.05, Wd / 2 - 0.02, 0.28, 0.18);
  if (v.type === 'taxi') {
    ctx.fillStyle = '#ffd400'; roundRectPath(ctx, -0.35, -0.38, 0.7, 0.76, 0.12); ctx.fill();
    ctx.fillStyle = '#222'; ctx.font = 'bold 0.32px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.save(); ctx.rotate(Math.PI / 2); ctx.fillText('TAXI', 0, 0.02); ctx.restore();
  }
}

function drawBus(ctx, v, L, Wd) {
  roundRectPath(ctx, -L / 2, -Wd / 2, L, Wd, 0.5); ctx.fillStyle = '#f1efe6'; ctx.fill();
  ctx.fillStyle = '#c62828'; ctx.fillRect(-L / 2 + 0.2, -Wd / 2, L - 0.4, 0.22); ctx.fillRect(-L / 2 + 0.2, Wd / 2 - 0.22, L - 0.4, 0.22);
  ctx.fillStyle = '#1d2a36'; ctx.fillRect(L / 2 - 0.55, -Wd / 2 + 0.2, 0.45, Wd - 0.4);
  ctx.fillStyle = '#d9d6cc';
  ctx.fillRect(-L / 2 + 1.2, -0.75, 2.4, 1.5); ctx.fillRect(0.6, -0.75, 2.0, 1.5);
  ctx.fillStyle = 'rgba(0,0,0,0.12)';
  for (let x = -L / 2 + 4.2; x < L / 2 - 1.5; x += 1.6) ctx.fillRect(x, -Wd / 2 + 0.3, 0.08, Wd - 0.6);
}

function drawTruck(ctx, v, L, Wd) {
  const cab = 2.3;
  roundRectPath(ctx, -L / 2, -Wd / 2, L - cab - 0.2, Wd, 0.25); ctx.fillStyle = '#d9dbdd'; ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 0.06;
  for (let y = -Wd / 2 + 0.4; y < Wd / 2; y += 0.4) { ctx.beginPath(); ctx.moveTo(-L / 2 + 0.2, y); ctx.lineTo(L / 2 - cab - 0.4, y); ctx.stroke(); }
  roundRectPath(ctx, L / 2 - cab, -Wd / 2 + 0.05, cab, Wd - 0.1, 0.45); ctx.fillStyle = v.color; ctx.fill();
  ctx.fillStyle = '#1d2a36'; ctx.fillRect(L / 2 - 0.6, -Wd / 2 + 0.25, 0.4, Wd - 0.5);
}

// ---------- Effekte ----------
function drawEffects(ctx, G) {
  for (const e of G.effects) {
    const a = G.time - e.t;
    if (e.type === 'crash') {
      if (a < 0.8) {
        ctx.strokeStyle = `rgba(255,140,0,${1 - a / 0.8})`; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.arc(e.x, e.y, 2 + a * 12, 0, TAU); ctx.stroke();
      }
      for (let i = 0; i < 7; i++) {
        const ang = i * 0.9 + e.t, r = 1 + a * (1.5 + i * 0.3);
        const al = clamp(0.5 - a / 8, 0, 0.5);
        ctx.fillStyle = `rgba(90,90,95,${al})`;
        ctx.beginPath(); ctx.arc(e.x + Math.cos(ang) * r, e.y + Math.sin(ang) * r - a * 1.2, 1.2 + a * 0.6, 0, TAU); ctx.fill();
      }
    }
  }
}

// ---------- Hauptzeichnung ----------
function drawGame(ctx, G, view) {
  const { dpr } = view;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#5d8240'; ctx.fillRect(0, 0, view.cw, view.ch);
  ctx.setTransform(dpr * view.a, dpr * view.b, dpr * view.c, dpr * view.d, dpr * view.e, dpr * view.f);
  const bg = G.bg;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(bg.cv, bg.x, bg.y, bg.w, bg.h);
  // Fahrzeugschatten
  for (const v of G.vehicles) {
    const p = pose(v, _p);
    ctx.save(); ctx.translate(p.x + 0.35, p.y + 0.5); ctx.transform(p.hx, p.hy, -p.hy, p.hx, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; roundRectPath(ctx, -v.len / 2, -v.wid / 2, v.len, v.wid, 0.6); ctx.fill();
    ctx.restore();
  }
  for (const v of G.vehicles) drawVehicle(ctx, v, G.time);
  drawEffects(ctx, G);
  for (const g of G.world.groups) drawSignalHead(ctx, g, G.time);
}
