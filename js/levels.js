'use strict';
// ---------- Levels ----------
// Knoten ausserhalb von [0,w]x[0,h] sind Ein-/Ausfahrten am Kartenrand.
// Strasse: f = Fahrstreifen a->b (von rechts nach links, je mit erlaubten Richtungen am Ziel),
//          r = Fahrstreifen b->a. S = geradeaus, R = rechts, L = links.
// split: Kreuzungen mit eigenem Pfeilsignal fuer reine Linksabbiegerspuren.

const ONE = ['SRL'], OUT1 = ['S'], TWO = ['SR', 'SL'], OUT2 = ['S', 'S'];

function crossing4(f, r) {
  return {
    nodes: { X: [65, 40], W: [-30, 40], E: [160, 40], N: [65, -30], S: [65, 110] },
    roads: [
      { a: 'W', b: 'X', f: f.we || ONE, r: r.we || OUT1 },
      { a: 'E', b: 'X', f: f.we || ONE, r: r.we || OUT1 },
      { a: 'N', b: 'X', f: f.ns || ONE, r: r.ns || OUT1 },
      { a: 'S', b: 'X', f: f.ns || ONE, r: r.ns || OUT1 },
    ],
  };
}

function grid(h, v, splitAll) {
  // h: horizontale Strassen {f, r, in, out}, v: vertikale
  const nodes = {
    X1: [60, 45], X2: [150, 45], X3: [60, 110], X4: [150, 110],
    W1: [-30, 45], E1: [240, 45], W2: [-30, 110], E2: [240, 110],
    N1: [60, -30], N2: [150, -30], S1: [60, 185], S2: [150, 185],
  };
  const roads = [];
  for (const [a, b] of [['W1', 'X1'], ['E1', 'X2'], ['W2', 'X3'], ['E2', 'X4']]) roads.push({ a, b, f: h.in, r: h.out, main: true });
  for (const [a, b] of [['X1', 'X2'], ['X3', 'X4']]) roads.push({ a, b, f: h.mid, r: h.mid, main: true });
  for (const [a, b] of [['N1', 'X1'], ['N2', 'X2'], ['S1', 'X3'], ['S2', 'X4']]) roads.push({ a, b, f: v.in, r: v.out });
  for (const [a, b] of [['X1', 'X3'], ['X2', 'X4']]) roads.push({ a, b, f: v.mid, r: v.mid });
  return { size: [210, 155], nodes, roads, split: splitAll ? ['X1', 'X2', 'X3', 'X4'] : [] };
}

const LEVELS = [
  Object.assign({
    id: 'l1', name: 'Erste Ampel', desc: 'Eine einfache Kreuzung. Tippe auf die Ampeln, um sie umzuschalten – lass nie zwei Richtungen gleichzeitig fahren, die sich kreuzen.',
    size: [130, 80], target: 20, rates: { W: 6, E: 6, N: 4, S: 4 }, ramp: 0.4, seed: 11,
    tutorial: true,
  }, crossing4({}, {})),
  {
    id: 'l2', name: 'Einmündung', desc: 'Eine T-Kreuzung. Linksabbieger warten auf den Gegenverkehr – aber nicht auf Querverkehr!',
    size: [130, 80], target: 25, rates: { W: 8, E: 8, S: 6 }, ramp: 0.5, seed: 12,
    nodes: { X: [65, 34], W: [-30, 34], E: [160, 34], S: [65, 110] },
    roads: [
      { a: 'W', b: 'X', f: ONE, r: OUT1, main: true }, { a: 'E', b: 'X', f: ONE, r: OUT1, main: true },
      { a: 'S', b: 'X', f: ONE, r: OUT1 },
    ],
  },
  Object.assign({
    id: 'l3', name: 'Hauptstraße', desc: 'Auf der Hauptstraße ist viel los. Gib ihr mehr Grün – aber vergiss die Nebenstraßen nicht.',
    size: [130, 80], target: 35, rates: { W: 12, E: 12, N: 4, S: 4 }, ramp: 0.6, seed: 13,
  }, crossing4({ we: TWO }, { we: OUT2 })),
  Object.assign({
    id: 'l4', name: 'Abbiegespuren', desc: 'Jede Zufahrt hat eine eigene Linksabbiegespur mit Pfeilampel. Linksabbieger von gegenüber kreuzen sich nicht.',
    size: [130, 80], target: 35, rates: { W: 7, E: 7, N: 6, S: 6 }, ramp: 0.6, seed: 14, split: ['X'],
  }, crossing4({ we: ['SR', 'L'], ns: ['SR', 'L'] }, {})),
  {
    id: 'l5', name: 'Grüne Welle', desc: 'Zwei Kreuzungen hintereinander. Schalte sie so, dass die Hauptstraße durchfließt.',
    size: [200, 90], target: 50, rates: { W: 11, E: 11, N1: 4, S1: 4, N2: 4, S2: 4 }, ramp: 0.6, seed: 15,
    nodes: { X1: [60, 45], X2: [140, 45], W: [-30, 45], E: [230, 45], N1: [60, -30], S1: [60, 120], N2: [140, -30], S2: [140, 120] },
    roads: [
      { a: 'W', b: 'X1', f: TWO, r: OUT2, main: true }, { a: 'X1', b: 'X2', f: TWO, r: TWO, main: true }, { a: 'E', b: 'X2', f: TWO, r: OUT2, main: true },
      { a: 'N1', b: 'X1', f: ONE, r: OUT1 }, { a: 'S1', b: 'X1', f: ONE, r: OUT1 },
      { a: 'N2', b: 'X2', f: ONE, r: OUT1 }, { a: 'S2', b: 'X2', f: ONE, r: OUT1 },
    ],
  },
  Object.assign({
    id: 'l6', name: 'Blaulicht', desc: 'Rettungswagen sind unterwegs! Lass sie nicht länger als ein paar Sekunden an der roten Ampel warten.',
    size: [130, 80], target: 40, rates: { W: 11, E: 11, N: 5, S: 5 }, ramp: 0.6, seed: 16, ems: 30,
  }, crossing4({ we: TWO }, { we: OUT2 })),
  Object.assign({
    id: 'l7', name: 'Innenstadt', desc: 'Vier Kreuzungen auf engem Raum. Behalte alle im Blick!',
    target: 60, rates: { W1: 4, E1: 4, W2: 4, E2: 4, N1: 4, N2: 4, S1: 4, S2: 4 }, ramp: 0.6, seed: 17,
  }, grid({ in: ONE, out: OUT1, mid: ONE }, { in: ONE, out: OUT1, mid: ONE })),
  Object.assign({
    id: 'l8', name: 'Feierabendverkehr', desc: 'Volle Hauptstraßen mit Abbiegespuren und Rettungswagen. Die Meisterprüfung.',
    target: 80, rates: { W1: 8, E1: 8, W2: 8, E2: 8, N1: 4, N2: 4, S1: 4, S2: 4 }, ramp: 0.8, seed: 18, ems: 45,
  }, grid({ in: ['SR', 'L'], out: OUT1, mid: ['SR', 'L'] }, { in: ONE, out: OUT1, mid: ONE }, true)),
];

const ENDLESS = Object.assign({
  id: 'endless', name: 'Endlos', desc: 'Der Verkehr wird immer dichter. Wie viele Autos schaffst du?',
  target: 0, rates: { W1: 4, E1: 4, W2: 4, E2: 4, N1: 3, N2: 3, S1: 3, S2: 3 }, ramp: 1.4, seed: 19, ems: 60,
}, grid({ in: ONE, out: OUT1, mid: ONE }, { in: ONE, out: OUT1, mid: ONE }));
