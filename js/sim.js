'use strict';
// ---------- Verkehrssimulation ----------
const PATIENCE = 28;   // s bis ein Fahrer veraergert ist
const EMS_LIMIT = 6;   // s, die ein Rettungswagen hoechstens warten darf
const JAM_LIMIT = 12;  // s Rueckstau am Kartenrand bis zum Spielende
const MAX_CRASH = 3;

const VTYPES = [
  { t: 'car', p: 0.70, len: 4.4, wid: 1.8, a: 2.2, b: 3.2, T: 1.1, vf: 1.0 },
  { t: 'van', p: 0.09, len: 5.3, wid: 2.0, a: 1.7, b: 3.0, T: 1.2, vf: 0.95 },
  { t: 'taxi', p: 0.06, len: 4.8, wid: 1.85, a: 2.2, b: 3.2, T: 1.0, vf: 1.0 },
  { t: 'bus', p: 0.07, len: 12, wid: 2.55, a: 1.0, b: 2.5, T: 1.5, vf: 0.85 },
  { t: 'truck', p: 0.08, len: 10, wid: 2.5, a: 0.9, b: 2.4, T: 1.6, vf: 0.8 },
];
const EMS_TYPE = { t: 'ems', len: 6.2, wid: 2.1, a: 2.4, b: 3.5, T: 0.9, vf: 1.1 };
const CAR_COLORS = ['#e9ecef', '#1f2326', '#b3261e', '#2b5797', '#8a9199', '#c9a227', '#2e7d4f', '#6a3d8f', '#d2691e',
  '#b9c3cc', '#0f2f57', '#5c1a1a', '#4a6670', '#f2f2ea', '#7a7d80', '#3b3f44'];
const TRUCK_COLORS = ['#e8e4d8', '#4f6272', '#a3381c', '#22663f', '#d8d2c0'];

function newGame(def, endless) {
  const world = buildWorld(def);
  return {
    def, world, endless: !!endless, time: 0, vehicles: [], nextId: 1, passed: 0, crashes: 0, angry: 0,
    effects: [], over: null, emsT: def.ems ? def.ems * 0.6 : 0, rand: rng(def.seed * 977 + 3),
  };
}

// ---------- Ampeln ----------
function toggleGroup(g) {
  if (g.state === 'green') { g.state = 'yellow'; g.t = 0; }
  else if (g.state === 'red') { g.state = 'redyellow'; g.t = 0; }
  else g.queued = !g.queued;
}
function updateGroups(G, dt) {
  for (const g of G.world.groups) {
    g.t += dt;
    if (g.state === 'yellow' && g.t > 2.5) { g.state = 'red'; g.t = 0; if (g.queued) { g.queued = false; toggleGroup(g); } }
    else if (g.state === 'redyellow' && g.t > 1.2) { g.state = 'green'; g.t = 0; if (g.queued) { g.queued = false; toggleGroup(g); } }
    // laengste Wartezeit an dieser Ampel (fuer Hinweise)
    let w = 0;
    for (const l of g.lanes) { const f = l.vehicles[l.vehicles.length - 1]; if (f && !f.crashed) w = Math.max(w, f.wait); }
    g.waitMax = w;
  }
}

// ---------- Fahrzeuge ----------
function pickType(G) {
  let r = G.rand();
  for (const t of VTYPES) { r -= t.p; if (r <= 0) return t; }
  return VTYPES[0];
}

function pickMove(G, v, lane) {
  const keys = Object.keys(lane.paths);
  if (!keys.length) return null;
  const wts = keys.map(k => {
    let w = k === 'S' ? 0.5 : 0.25;
    const p = lane.paths[k];
    if (v.hops >= 2 && p.to.to.edge) w *= 4;
    return w;
  });
  let r = G.rand() * wts.reduce((a, b) => a + b, 0);
  for (let i = 0; i < keys.length; i++) { r -= wts[i]; if (r <= 0) return lane.paths[keys[i]]; }
  return lane.paths[keys[0]];
}

function enterLane(G, v, lane, forced) {
  v.seg = lane;
  v.committed = false; v.cleared = false; v.wait = 0;
  v.next = forced || (lane.to.inter ? pickMove(G, v, lane) : null);
  // auf der letzten Spur zum Kartenrand: Fahrzeug hat es geschafft
  if (!v.next && lane.to.edge && !v.counted && v.hops > 0) { v.counted = true; G.passed++; }
  v.blink = v.next ? (v.next.move === 'L' ? 'L' : v.next.move === 'R' ? 'R' : null) : null;
}

function spawn(G, e, ems) {
  const free = e.lanes.filter(l => { const f = l.vehicles[0]; return !f || f.s - f.len > 6; });
  if (!free.length) return false;
  // erst die Richtung waehlen, dann eine passende Spur (Linksabbiegerspuren nicht ueberfuellen)
  const W8 = { S: 0.5, R: 0.25, L: 0.25 };
  const opts = [];
  for (const l of e.lanes) for (const k of Object.keys(l.paths)) {
    const nl = e.lanes.filter(x => x.paths[k]).length;
    if (free.includes(l)) opts.push({ l, k, w: W8[k] / nl });
  }
  let lane = free[Math.floor(G.rand() * free.length)], forced = null;
  if (opts.length) {
    let r = G.rand() * opts.reduce((a, o) => a + o.w, 0);
    for (const o of opts) { r -= o.w; if (r <= 0) { lane = o.l; forced = o.l.paths[o.k]; break; } }
    if (!forced) { lane = opts[opts.length - 1].l; forced = lane.paths[opts[opts.length - 1].k]; }
  }
  const T = ems ? EMS_TYPE : pickType(G);
  const f = lane.vehicles[0];
  const v = {
    id: G.nextId++, type: T.t, len: T.len, wid: T.wid, a: T.a * (0.9 + G.rand() * 0.2), b: T.b, T: T.T * (0.9 + G.rand() * 0.25),
    s0: 2, vf: T.vf * (0.92 + G.rand() * 0.15), ems: !!ems, s: 0, v: lane.vmax * 0.8, acc: 0, hops: 0,
    color: T.t === 'truck' ? TRUCK_COLORS[Math.floor(G.rand() * TRUCK_COLORS.length)] : CAR_COLORS[Math.floor(G.rand() * CAR_COLORS.length)],
    wait: 0, angry: false, crashed: 0, emsFailed: false, dead: false, seg: null, next: null,
  };
  if (f) v.v = Math.min(v.v, f.v);
  lane.vehicles.unshift(v);
  G.vehicles.push(v);
  enterLane(G, v, lane, forced);
  return true;
}

function spawnStep(G, dt) {
  const ramp = 1 + G.time / 180 * (G.def.ramp || 0.5);
  for (const e of G.world.entries) {
    if (!e.rate) continue;
    e.acc += e.rate * ramp / 60 * dt;
    while (e.acc >= 1) { e.acc -= 1; e.pending++; }
    if (e.pending > 0) {
      if (spawn(G, e, false)) { e.pending--; e.jam = Math.max(0, e.jam - 1); }
      else e.jam += dt;
    } else e.jam = Math.max(0, e.jam - dt * 2);
    if (e.jam > JAM_LIMIT && !G.over) G.over = { won: false, reason: 'Rückstau bis zum Stadtrand! Eine Zufahrt hatte zu lange Rot.' };
  }
  if (G.def.ems) {
    G.emsT -= dt;
    if (G.emsT <= 0) {
      const es = G.world.entries.filter(e => e.rate);
      if (spawn(G, es[Math.floor(G.rand() * es.length)], true)) G.emsT = G.def.ems * (0.7 + G.rand() * 0.6);
      else G.emsT = 1;
    }
  }
}

function idm(v, v0, gap, vl) {
  v0 = Math.max(v0, 0.5);
  const sp = v.v;
  const ss = v.s0 + Math.max(0, sp * v.T + sp * (sp - vl) / (2 * Math.sqrt(v.a * v.b)));
  const g = Math.max(gap, 0.05), r = sp / v0;
  return v.a * (1 - r * r * r * r - (ss / g) * (ss / g));
}

function firstOn(seg) { return seg.vehicles[0] || null; }

function tReach(v, D) {
  if (D <= 0) return 0;
  const a = Math.max(0.6, v.a), vv = v.v;
  return (-vv + Math.sqrt(vv * vv + 2 * a * D)) / a;
}
function mustYield(v, p) {
  // gemeinsame Ausfahrt: erst einfaedeln, wenn der Vordermann sie ganz verlassen hat
  const q = firstOn(p.to);
  if (q && q.s < q.len + 4) return true;
  for (const c of p.conf) {
    const tClear = tReach(v, c.sSelf - v.s + v.len + 1) + 1.2;
    const o = c.p;
    for (const u of o.vehicles) if (u.s < c.sOther + u.len + 1 && u.s > c.sOther - 30) return true;
    const ln = o.from, g = ln.group;
    if (g.state !== 'green' && g.state !== 'yellow') continue;
    const a = ln.vehicles;
    for (let i = a.length - 1; i >= 0 && i >= a.length - 3; i--) {
      const u = a[i];
      if (u.next !== o || u.crashed) continue;
      const d = ln.len - u.s;
      if (d > 70) break;
      // bei Gelb: nur wer nicht mehr anhalten kann, faehrt noch durch
      if (g.state === 'yellow' && !u.committed && d > u.v * u.v / 8 + 4) continue;
      if (tReach(u, d + c.sOther) < Math.max(3.5, tClear)) return true;
    }
  }
  return false;
}

function computeAcc(v) {
  if (v.crashed) { v.acc = 0; return; }
  const seg = v.seg;
  const v0 = seg.vmax * v.vf;
  let acc = v.a * (1 - Math.pow(v.v / Math.max(v0, 0.5), 4));
  const arr = seg.vehicles, i = arr.indexOf(v);
  const rem = seg.len - v.s;
  if (i + 1 < arr.length) {
    const L = arr[i + 1];
    acc = Math.min(acc, idm(v, v0, L.s - L.len - v.s, L.v));
  } else if (seg.kind === 'lane') {
    const lo = seg.lastOut;
    if (lo && !lo.dead && lo.seg.kind === 'path') acc = Math.min(acc, idm(v, v0, rem + lo.s - lo.len, lo.v));
    if (v.next) {
      const q = firstOn(v.next);
      if (q) acc = Math.min(acc, idm(v, v0, rem + q.s - q.len, q.v));
      else { const q2 = firstOn(v.next.to); if (q2) acc = Math.min(acc, idm(v, v0, rem + v.next.len + q2.s - q2.len, q2.v)); }
    }
  } else {
    const q2 = firstOn(seg.to);
    if (q2) acc = Math.min(acc, idm(v, v0, rem + q2.s - q2.len, q2.v));
  }
  if (seg.kind === 'lane' && v.next) {
    // vor dem Abbiegen bremsen
    const vt = v.next.vmax;
    if (v.v > vt) { const need = (v.v * v.v - vt * vt) / (2 * Math.max(rem - 1, 0.5)); if (need > 0.8) acc = Math.min(acc, -need); }
    // Ampel (wer an der Haltelinie steht, ist noch nicht eingefahren)
    if (v.committed && v.v < 1 && rem > 0.4) v.committed = false;
    if (!v.committed) {
      const st = seg.group.state;
      let stop = st === 'red' || st === 'redyellow';
      // nicht in die Kreuzung fahren, wenn die Ausfahrt zugestaut ist
      const q = firstOn(v.next.to);
      if (!stop && q && q.s - q.len < v.len + 1.5 && q.v < 2 && rem < 25) stop = true;
      if (st === 'yellow') { if (rem > v.v * v.v / 8 + 1.5 || v.v < 3) stop = true; else v.committed = true; }
      if (stop) acc = Math.min(acc, idm(v, v0, rem - 0.3, 0));
      else if (rem < 2 && v.v > 1.5) v.committed = true;
    }
  }
  if (seg.kind === 'path' && seg.permissive && !v.cleared) {
    const q = firstOn(seg.to);
    const blocked = q && q.s - q.len < v.len + 1.5 && q.v < 2;
    if (v.s < seg.waitS + 0.6 && (blocked || mustYield(v, seg))) acc = Math.min(acc, idm(v, v0, seg.waitS - v.s + 0.5, 0));
    else if (v.s > seg.waitS - 2) v.cleared = true;
  }
  v.acc = clamp(acc, -9, v.a);
}

function removeFrom(seg, v) { const i = seg.vehicles.indexOf(v); if (i >= 0) seg.vehicles.splice(i, 1); }

function integrate(G, v, dt) {
  if (v.crashed) return;
  v.v = Math.max(0, v.v + v.acc * dt);
  v.s += v.v * dt;
  if (v.v < 0.4) v.wait += dt;
  if (!v.angry && v.wait > PATIENCE && !v.ems) { v.angry = true; G.angry++; G.effects.push({ type: 'honk', v, t: G.time }); }
  if (v.ems && !v.emsFailed && v.wait > EMS_LIMIT) {
    v.emsFailed = true; G.crashes++;
    const p = pose(v);
    G.effects.push({ type: 'ems', x: p.x, y: p.y, t: G.time });
    if (G.crashes >= MAX_CRASH && !G.over) G.over = { won: false, reason: 'Der Rettungswagen kam nicht durch.' };
  }
  while (v.s >= v.seg.len) {
    const seg = v.seg, over = v.s - seg.len;
    removeFrom(seg, v);
    if (seg.kind === 'lane') {
      if (!v.next) { v.dead = true; if (!v.counted) { v.counted = true; G.passed++; } return; }
      seg.lastOut = v;
      v.prevSeg = seg;
      v.seg = v.next; v.s = over; v.next.vehicles.push(v); v.cleared = false;
    } else {
      const lane = seg.to;
      v.prevSeg = seg;
      v.hops++;
      v.s = over; lane.vehicles.unshift(v);
      enterLane(G, v, lane);
    }
  }
}

// ---------- Unfaelle ----------
const _p = {}, _q1 = {}, _q2 = {};
// Punkt auf dem gefahrenen Weg, 'back' Meter hinter der Fahrzeugfront
function bodyPoint(v, back, out) {
  const s = v.s - back;
  if (s >= 0 || !v.prevSeg) return polyAt(v.seg.poly, s, out);
  return polyAt(v.prevSeg.poly, v.prevSeg.len + s, out);
}
function pose(v, out) {
  out = out || {};
  const f = bodyPoint(v, 0.4, _q1), r = bodyPoint(v, v.len - 0.4, _q2);
  let hx = f.x - r.x, hy = f.y - r.y; const l = Math.hypot(hx, hy);
  if (l < 0.1) { hx = f.hx; hy = f.hy; } else { hx /= l; hy /= l; }
  out.x = (f.x + r.x) / 2; out.y = (f.y + r.y) / 2; out.hx = hx; out.hy = hy;
  return out;
}

function boxOf(v) {
  const pts = [];
  const n = Math.max(2, Math.ceil((v.len - 1) / 2.2) + 1);
  for (let i = 0; i < n; i++) { const q = bodyPoint(v, 0.5 + (v.len - 1) * i / (n - 1), {}); pts.push(q.x, q.y); }
  const c = pose(v, {});
  return { x: c.x, y: c.y, pts, r: v.wid / 2 - 0.1 };
}

function boxesOverlap(A, B) {
  const axes = [[A.hx, A.hy], [-A.hy, A.hx], [B.hx, B.hy], [-B.hy, B.hx]];
  const dx = B.x - A.x, dy = B.y - A.y;
  for (const [ax, ay] of axes) {
    const rA = A.l * Math.abs(A.hx * ax + A.hy * ay) + A.w * Math.abs(-A.hy * ax + A.hx * ay);
    const rB = B.l * Math.abs(B.hx * ax + B.hy * ay) + B.w * Math.abs(-B.hy * ax + B.hx * ay);
    if (Math.abs(dx * ax + dy * ay) > rA + rB) return false;
  }
  return true;
}

function originLane(v) {
  if (v.seg.kind === 'path') return v.seg.from;
  if (v.prevSeg && v.prevSeg.kind === 'path' && v.s < v.len + 3) return v.prevSeg.from;
  return v.seg;
}
function checkCrashes(G) {
  const cand = [];
  for (const v of G.vehicles) {
    if (v.dead) continue;
    if (v.seg.kind === 'path' || v.seg.len - v.s < v.len + 4 || v.s < v.len + 2) cand.push({ v, b: boxOf(v) });
  }
  for (let i = 0; i < cand.length; i++) for (let j = i + 1; j < cand.length; j++) {
    const A = cand[i], B = cand[j];
    if (A.v.seg === B.v.seg) continue;
    if (A.v.crashed && B.v.crashed) continue;
    if (Math.abs(A.b.x - B.b.x) > 16 || Math.abs(A.b.y - B.b.y) > 16) continue;
    // hintereinander auf demselben Weg (gerade gewechselt) ist kein Unfall
    if (A.v.prevSeg === B.v.seg || B.v.prevSeg === A.v.seg) continue;
    // aus derselben Spur gekommen (Abbieger und Hintermann) ist kein Unfall
    if (originLane(A.v) === originLane(B.v)) continue;
    let hit = false;
    const rr = A.b.r + B.b.r;
    for (let a = 0; a < A.b.pts.length && !hit; a += 2) for (let c = 0; c < B.b.pts.length; c += 2) {
      if (Math.hypot(A.b.pts[a] - B.b.pts[c], A.b.pts[a + 1] - B.b.pts[c + 1]) < rr) { hit = true; break; }
    }
    if (!hit) continue;
    const x = (A.b.x + B.b.x) / 2, y = (A.b.y + B.b.y) / 2;
    const recent = G.effects.some(e => e.type === 'crash' && G.time - e.t < 4 && Math.hypot(e.x - x, e.y - y) < 10);
    for (const v of [A.v, B.v]) if (!v.crashed) { v.crashed = G.time; v.v = 0; }
    if (!recent) {
      G.crashes++;
      G.effects.push({ type: 'crash', x, y, t: G.time });
      if (G.crashes >= MAX_CRASH && !G.over) G.over = { won: false, reason: 'Zu viele Unfälle!' };
    }
  }
}

function sortSegs(G) {
  for (const s of G.world.lanes.concat(G.world.paths)) {
    const a = s.vehicles;
    for (let i = 1; i < a.length; i++) { const x = a[i]; let j = i - 1; while (j >= 0 && a[j].s > x.s) { a[j + 1] = a[j]; j--; } a[j + 1] = x; }
  }
}

function step(G, dt) {
  if (G.over) return;
  G.time += dt;
  updateGroups(G, dt);
  spawnStep(G, dt);
  sortSegs(G);
  for (const v of G.vehicles) if (!v.dead) computeAcc(v);
  for (const v of G.vehicles) if (!v.dead) integrate(G, v, dt);
  checkCrashes(G);
  // Unfallwagen werden abgeschleppt
  for (const v of G.vehicles) if (v.crashed && !v.dead && G.time - v.crashed > 3.2) { removeFrom(v.seg, v); v.dead = true; }
  G.vehicles = G.vehicles.filter(v => !v.dead);
  G.effects = G.effects.filter(e => G.time - e.t < 6);
  if (!G.endless && G.passed >= G.def.target && !G.over) G.over = { won: true };
}

function starsFor(G) {
  if (!G.over || !G.over.won) return 0;
  if (G.crashes === 0 && G.angry <= 2) return 3;
  if (G.crashes <= 1 && G.angry <= 6) return 2;
  return 1;
}
