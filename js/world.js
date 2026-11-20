'use strict';
// ---------- Strassengeometrie aus einer Level-Definition ----------
const LW = 3.5;      // Fahrstreifenbreite
const CW = 4.5;      // Breite Fussgaengerueberweg
const SW = 3.2;      // Gehweg

function dirAway(r, N) { return r.A === N ? r.d : { x: -r.d.x, y: -r.d.y }; }
function clearAt(r, N) { return r.A === N ? r.clA : r.clB; }

function buildWorld(def) {
  const W = {
    def, w: def.size[0], h: def.size[1], nodes: new Map(), roads: [], inters: [], lanes: [], paths: [],
    groups: [], entries: [],
  };
  for (const [id, p] of Object.entries(def.nodes)) {
    const edge = p[0] < 0 || p[1] < 0 || p[0] > W.w || p[1] > W.h;
    W.nodes.set(id, { id, x: p[0], y: p[1], edge, roads: [], inter: false, split: !!(def.split && def.split.includes(id)) });
  }
  for (const rd of def.roads) {
    const A = W.nodes.get(rd.a), B = W.nodes.get(rd.b);
    const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy);
    const d = { x: dx / L, y: dy / L }, n = { x: -d.y, y: d.x };
    const road = { A, B, d, n, L, f: rd.f, r: rd.r, nf: rd.f.length, nr: rd.r.length, speed: (rd.speed || 50) / 3.6, main: !!rd.main, clA: 0, clB: 0 };
    road.hwR = road.nf * LW; road.hwL = road.nr * LW; road.hw = Math.max(road.hwR, road.hwL);
    A.roads.push(road); B.roads.push(road); W.roads.push(road);
  }
  // Kreuzungsflaechen
  for (const N of W.nodes.values()) {
    if (N.edge || N.roads.length < 3) continue;
    N.inter = true; W.inters.push(N);
    for (const r of N.roads) {
      const dr = dirAway(r, N);
      let c = 0;
      for (const q of N.roads) {
        if (q === r) continue;
        const dq = dirAway(q, N);
        const phi = Math.acos(clamp(dr.x * dq.x + dr.y * dq.y, -1, 1));
        if (phi > 2.8) continue;
        const v = phi < 0.3 ? 30 : (q.hw + r.hw * Math.cos(phi)) / Math.sin(phi);
        c = Math.max(c, v);
      }
      if (r.A === N) r.clA = c + 1.5; else r.clB = c + 1.5;
    }
  }
  // Fahrstreifen
  for (const road of W.roads) {
    road.lanes = { f: [], r: [] };
    for (const dir of [1, -1]) {
      const moves = dir > 0 ? road.f : road.r;
      const from = dir > 0 ? road.A : road.B, to = dir > 0 ? road.B : road.A;
      const hd = dir > 0 ? road.d : { x: -road.d.x, y: -road.d.y };
      const rn = { x: -hd.y, y: hd.x };
      const n = moves.length;
      const sCl = from.inter ? clearAt(road, from) : 0;
      const eCl = to.inter ? clearAt(road, to) + CW + 0.8 : 0;
      for (let i = 0; i < n; i++) {
        const lat = (n - i - 0.5) * LW;
        const p0 = { x: from.x + hd.x * sCl + rn.x * lat, y: from.y + hd.y * sCl + rn.y * lat };
        const p1 = { x: to.x - hd.x * eCl + rn.x * lat, y: to.y - hd.y * eCl + rn.y * lat };
        const poly = makePoly([p0, p1]);
        const lane = {
          kind: 'lane', road, dir, idx: i, n, moves: moves[i], from, to, hd, rn, lat, p0, p1,
          poly, len: poly.len, vmax: road.speed, vehicles: [], paths: {}, group: null, lastOut: null,
        };
        (dir > 0 ? road.lanes.f : road.lanes.r).push(lane);
        W.lanes.push(lane);
      }
    }
  }
  // Abbiegewege und Signalgruppen
  for (const N of W.inters) buildIntersection(W, N);
  // Einfahrten
  for (const N of W.nodes.values()) {
    if (!N.edge) continue;
    const lanes = W.lanes.filter(l => l.from === N);
    if (!lanes.length) continue;
    W.entries.push({ node: N, lanes, rate: (def.rates && def.rates[N.id]) || 0, acc: 0, pending: 0, jam: 0, dir: lanes[0].hd });
  }
  return W;
}

function inLanesOf(road, N) { return road.B === N ? road.lanes.f : road.lanes.r; }
function outLanesOf(road, N) { return road.A === N ? road.lanes.f : road.lanes.r; }

function buildIntersection(W, N) {
  N.groups = [];
  N.paths = [];
  for (const road of N.roads) {
    const ins = inLanesOf(road, N);
    if (!ins.length) continue;
    const hIn = ins[0].hd, aIn = Math.atan2(hIn.y, hIn.x);
    // Zielstrassen nach Abbiegerichtung
    const targets = {};
    for (const q of N.roads) {
      if (q === road) continue;
      const outs = outLanesOf(q, N);
      if (!outs.length) continue;
      const turn = angNorm(Math.atan2(outs[0].hd.y, outs[0].hd.x) - aIn);
      const kind = Math.abs(turn) < 0.6 ? 'S' : turn > 0 ? 'R' : 'L';
      const ideal = kind === 'S' ? 0 : kind === 'R' ? Math.PI / 2 : -Math.PI / 2;
      if (!targets[kind] || Math.abs(turn - ideal) < Math.abs(targets[kind].turn - ideal)) targets[kind] = { q, outs, turn };
    }
    for (const m of ['S', 'R', 'L']) {
      const t = targets[m];
      if (!t) continue;
      const lanesM = ins.filter(l => l.moves.includes(m));
      lanesM.forEach((ln, rank) => {
        const nOut = t.outs.length;
        let oi;
        if (m === 'R') oi = Math.min(rank, nOut - 1);
        else if (m === 'L') oi = Math.max(0, nOut - 1 - (lanesM.length - 1 - rank));
        else oi = Math.min(rank, nOut - 1);
        const out = t.outs[oi];
        const p0 = ln.p1, p3 = out.p0;
        const dist = Math.hypot(p3.x - p0.x, p3.y - p0.y);
        let c1, c2;
        // Abbiegen: Bogen ueber den Schnittpunkt der beiden Fahrstreifenachsen (Linksabbieger biegen "voreinander" ab)
        const den = ln.hd.x * out.hd.y - ln.hd.y * out.hd.x;
        const tt = Math.abs(den) > 0.2 ? ((p3.x - p0.x) * out.hd.y - (p3.y - p0.y) * out.hd.x) / den : -1;
        if (m !== 'S' && tt > 0) {
          const Cx = p0.x + ln.hd.x * tt, Cy = p0.y + ln.hd.y * tt;
          c1 = { x: p0.x + (Cx - p0.x) * 0.4, y: p0.y + (Cy - p0.y) * 0.4 };
          c2 = { x: p3.x + (Cx - p3.x) * 0.4, y: p3.y + (Cy - p3.y) * 0.4 };
        } else {
          const k = dist * 0.35;
          c1 = { x: p0.x + ln.hd.x * k, y: p0.y + ln.hd.y * k }; c2 = { x: p3.x - out.hd.x * k, y: p3.y - out.hd.y * k };
        }
        const poly = cubicPoly(p0, c1, c2, p3, 20);
        const path = {
          kind: 'path', move: m, node: N, from: ln, to: out, poly, len: poly.len,
          vmax: m === 'S' ? Math.min(ln.vmax, out.vmax) : m === 'R' ? 4.5 : 6.5,
          vehicles: [], conf: [], permissive: false, waitS: 0,
        };
        ln.paths[m] = path;
        N.paths.push(path); W.paths.push(path);
      });
    }
    // Signalgruppen
    const leftOnly = ins.filter(l => l.moves === 'L');
    const groups = [];
    if (N.split && leftOnly.length && leftOnly.length < ins.length) {
      groups.push({ kind: 'main', lanes: ins.filter(l => l.moves !== 'L') });
      groups.push({ kind: 'left', lanes: leftOnly });
    } else groups.push({ kind: 'all', lanes: ins });
    for (const g of groups) {
      Object.assign(g, { node: N, road, state: 'red', t: 0, hd: hIn, rn: ins[0].rn, waitMax: 0 });
      for (const l of g.lanes) l.group = g;
      // Taste auf den Fahrstreifen vor der Haltelinie
      let bx = 0, by = 0;
      for (const l of g.lanes) { bx += l.p1.x; by += l.p1.y; }
      bx /= g.lanes.length; by /= g.lanes.length;
      // Pfeilampel-Taste weiter hinten, damit sich die Tasten nicht ueberdecken
      const bBack = g.kind === 'left' ? 19 : 9;
      g.btn = { x: bx - hIn.x * bBack, y: by - hIn.y * bBack };
      // Signalgeber am rechten Fahrbahnrand
      const stop = ins[0].p1, rightW = (ins[0].n - ins[0].idx - 0.5) * LW;
      const base = { x: stop.x - ins[0].rn.x * rightW, y: stop.y - ins[0].rn.y * rightW };
      const off = ins.length * LW + 1.7;
      const back = g.kind === 'left' ? 1.9 : 0;
      g.head = { x: base.x + ins[0].rn.x * off + hIn.x * (0.6 - back), y: base.y + ins[0].rn.y * off + hIn.y * (0.6 - back) };
      N.groups.push(g); W.groups.push(g);
    }
  }
  // freie Linksabbieger muessen dem Gegenverkehr Vorrang geben
  for (const p of N.paths) {
    if (p.move !== 'L' || p.from.group.kind === 'left') continue;
    p.permissive = true;
    let first = p.len;
    for (const o of N.paths) {
      if (o.from.road === p.from.road || o.move === 'L') continue;
      let c = null;
      if (o.to === p.to) c = { sa: p.len - 1.5, sb: o.len - 1.5 };
      else { const x = polyCross(p.poly, o.poly); if (x) c = { sa: x.sa, sb: x.sb }; }
      if (!c) continue;
      p.conf.push({ p: o, sSelf: c.sa, sOther: c.sb });
      first = Math.min(first, c.sa);
    }
    p.waitS = Math.max(1, first - 4);
  }
}
