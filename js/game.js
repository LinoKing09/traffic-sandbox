'use strict';
// ---------- Spielablauf, Bildschirme, Eingabe ----------
const SAVE_KEY = 'ampelmeister-v1';
const App = {
  canvas: null, ctx: null, G: null, level: null, levelIdx: -1, speed: 1, paused: true,
  view: { dpr: 1, cw: 0, ch: 0, W: 0, H: 0, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, s: 1, rot: false },
  save: { stars: {}, best: 0 },
};
const $ = (id) => document.getElementById(id);

function loadSave() {
  try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (d) App.save = Object.assign(App.save, d); } catch (e) { /* ohne Speicher */ }
}
function storeSave() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(App.save)); } catch (e) { /* ohne Speicher */ } }

// ---------- Ansicht: Karte einpassen (im Hochformat gedreht) ----------
function resize() {
  const v = App.view, cv = App.canvas;
  v.dpr = Math.min(window.devicePixelRatio || 1, 2);
  v.W = window.innerWidth; v.H = window.innerHeight;
  v.cw = Math.round(v.W * v.dpr); v.ch = Math.round(v.H * v.dpr);
  cv.width = v.cw; cv.height = v.ch;
  cv.style.width = v.W + 'px'; cv.style.height = v.H + 'px';
  fitView();
}

function fitView() {
  const v = App.view, G = App.G;
  if (!G) return;
  const top = 64, pad = 8;
  const aw = v.W - pad * 2, ah = v.H - top - pad;
  const w = G.world.w, h = G.world.h;
  const sN = Math.min(aw / w, ah / h), sR = Math.min(aw / h, ah / w);
  v.rot = sR > sN * 1.15;
  const s = v.rot ? sR : sN;
  v.s = s;
  const mw = (v.rot ? h : w) * s, mh = (v.rot ? w : h) * s;
  const ox = pad + (aw - mw) / 2, oy = top + (ah - mh) / 2;
  if (!v.rot) { v.a = s; v.b = 0; v.c = 0; v.d = s; v.e = ox; v.f = oy; }
  else { v.a = 0; v.b = s; v.c = -s; v.d = 0; v.e = ox + h * s; v.f = oy; }
}
function toScreen(x, y) { const v = App.view; return { x: v.a * x + v.c * y + v.e, y: v.b * x + v.d * y + v.f }; }

// ---------- Bildschirme ----------
function showScreen(html) {
  const el = $('screen');
  el.innerHTML = html;
  el.classList.remove('hidden');
}
function hideScreen() { $('screen').classList.add('hidden'); }

function starsHtml(n, max = 3) { let s = ''; for (let i = 0; i < max; i++) s += `<span class="${i < n ? 'on' : ''}">★</span>`; return s; }

function showMenu() {
  App.paused = true; App.G = null; $('hud').classList.add('hidden');
  const total = Object.values(App.save.stars).reduce((a, b) => a + b, 0);
  showScreen(`
    <div class="card menu">
      <div class="logo"><span class="lamp r"></span><span class="lamp y"></span><span class="lamp g"></span></div>
      <h1>Ampelmeister</h1>
      <p class="tag">Schalte die Ampeln. Halte den Verkehr am Laufen. Verhindere Unfälle.</p>
      <button class="big primary" id="mPlay">Spielen</button>
      <button class="big" id="mEndless">Endlos-Modus <small>Rekord: ${App.save.best} Autos</small></button>
      <button class="big ghost" id="mHelp">So geht's</button>
      <p class="muted">${total} von ${LEVELS.length * 3} Sternen</p>
    </div>`);
  $('mPlay').onclick = showLevels;
  $('mEndless').onclick = () => startLevel(-1);
  $('mHelp').onclick = showHelp;
}

function showHelp() {
  showScreen(`
    <div class="card">
      <h2>So geht's</h2>
      <ul class="help">
        <li><b>Tippe auf eine Ampel</b> (die runden Tasten auf der Fahrbahn), um sie umzuschalten. Grün wird über Gelb zu Rot, Rot über Rot-Gelb zu Grün.</li>
        <li><b>Unfälle vermeiden:</b> Gib nie zwei Richtungen gleichzeitig Grün, deren Wege sich kreuzen. Nach 3 Unfällen ist das Level verloren.</li>
        <li><b>Linksabbieger</b> ohne eigenen Pfeil warten von selbst auf den Gegenverkehr. Mit Pfeilampel (↰) haben sie freie Fahrt.</li>
        <li><b>Rückstau:</b> Hat eine Zufahrt zu lange Rot, staut es sich bis zum Rand. Dann ist das Spiel vorbei.</li>
        <li><b>Geduld:</b> Wer zu lange wartet, hupt und ärgert sich – das kostet Sterne.</li>
        <li><b>Blaulicht:</b> Rettungswagen dürfen nur ein paar Sekunden warten.</li>
      </ul>
      <button class="big primary" id="hBack">Verstanden</button>
    </div>`);
  $('hBack').onclick = showMenu;
}

function showLevels() {
  let html = '<div class="card wide"><h2>Level</h2><div class="levels">';
  LEVELS.forEach((L, i) => {
    const st = App.save.stars[L.id] || 0;
    const open = i === 0 || (App.save.stars[LEVELS[i - 1].id] || 0) > 0;
    html += `<button class="lvl ${open ? '' : 'locked'}" data-i="${i}" ${open ? '' : 'disabled'}>
      <span class="num">${i + 1}</span><span class="nm">${L.name}</span><span class="st">${open ? starsHtml(st) : '🔒'}</span></button>`;
  });
  html += '</div><button class="big ghost" id="lBack">Zurück</button></div>';
  showScreen(html);
  document.querySelectorAll('.lvl').forEach(b => { if (!b.disabled) b.onclick = () => startLevel(+b.dataset.i); });
  $('lBack').onclick = showMenu;
}

function startLevel(i) {
  App.levelIdx = i;
  App.level = i < 0 ? ENDLESS : LEVELS[i];
  App.G = newGame(App.level, i < 0);
  App.G.bg = renderBackground(App.G.world);
  App.paused = true; App.speed = 1;
  fitView();
  $('hud').classList.remove('hidden');
  $('hudName').textContent = i < 0 ? 'Endlos' : `${i + 1} · ${App.level.name}`;
  $('btnSpeed').textContent = '1×';
  updateHud();
  const L = App.level;
  showScreen(`
    <div class="card">
      <h2>${L.name}</h2>
      <p>${L.desc}</p>
      <p class="goal">${i < 0 ? 'Schaffe so viele Autos wie möglich.' : `Ziel: <b>${L.target} Fahrzeuge</b> sicher durchlassen.`}</p>
      <button class="big primary" id="iGo">Los geht's</button>
      <button class="big ghost" id="iBack">Zurück</button>
    </div>`);
  $('iGo').onclick = () => { hideScreen(); App.paused = false; if (L.tutorial) App.G.tutorial = 1; };
  $('iBack').onclick = i < 0 ? showMenu : showLevels;
}

function showPause() {
  if (!App.G || App.G.over) return;
  App.paused = true;
  showScreen(`
    <div class="card">
      <h2>Pause</h2>
      <button class="big primary" id="pGo">Weiter</button>
      <button class="big" id="pRe">Neu starten</button>
      <button class="big ghost" id="pOut">${App.levelIdx < 0 ? 'Hauptmenü' : 'Levelauswahl'}</button>
    </div>`);
  $('pGo').onclick = () => { hideScreen(); App.paused = false; };
  $('pRe').onclick = () => startLevel(App.levelIdx);
  $('pOut').onclick = App.levelIdx < 0 ? showMenu : showLevels;
}

function showEnd() {
  const G = App.G, L = App.level;
  App.paused = true;
  const won = G.over.won;
  let st = 0;
  if (App.levelIdx >= 0 && won) {
    st = starsFor(G);
    App.save.stars[L.id] = Math.max(App.save.stars[L.id] || 0, st);
  }
  let record = false;
  if (App.levelIdx < 0 && G.passed > App.save.best) { App.save.best = G.passed; record = true; }
  storeSave();
  const next = App.levelIdx >= 0 && App.levelIdx + 1 < LEVELS.length && won;
  const mm = Math.floor(G.time / 60), ss = String(Math.floor(G.time % 60)).padStart(2, '0');
  showScreen(`
    <div class="card">
      <h2>${App.levelIdx < 0 ? (record ? 'Neuer Rekord!' : 'Vorbei!') : won ? 'Geschafft!' : 'Verloren'}</h2>
      ${App.levelIdx >= 0 && won ? `<div class="bigstars">${starsHtml(st)}</div>` : ''}
      ${G.over.reason ? `<p class="reason">${G.over.reason}</p>` : ''}
      <div class="stats">
        <div><b>${G.passed}</b><span>Fahrzeuge</span></div>
        <div><b>${G.crashes}</b><span>Unfälle</span></div>
        <div><b>${G.angry}</b><span>verärgert</span></div>
        <div><b>${mm}:${ss}</b><span>Zeit</span></div>
      </div>
      ${won && st < 3 && App.levelIdx >= 0 ? '<p class="muted">3 Sterne: keine Unfälle und höchstens 2 verärgerte Fahrer.</p>' : ''}
      ${next ? '<button class="big primary" id="eNext">Nächstes Level</button>' : ''}
      <button class="big ${next ? '' : 'primary'}" id="eRe">Nochmal</button>
      <button class="big ghost" id="eOut">${App.levelIdx < 0 ? 'Hauptmenü' : 'Levelauswahl'}</button>
    </div>`);
  if (next) $('eNext').onclick = () => startLevel(App.levelIdx + 1);
  $('eRe').onclick = () => startLevel(App.levelIdx);
  $('eOut').onclick = App.levelIdx < 0 ? showMenu : showLevels;
}

function updateHud() {
  const G = App.G;
  if (!G) return;
  const L = App.level;
  if (G.endless) { $('hudProg').style.width = '100%'; $('hudTxt').textContent = `${G.passed} 🚗`; }
  else { $('hudProg').style.width = Math.min(100, G.passed / L.target * 100) + '%'; $('hudTxt').textContent = `${G.passed} / ${L.target}`; }
  let lives = '';
  for (let i = 0; i < MAX_CRASH; i++) lives += `<span class="${i < MAX_CRASH - G.crashes ? 'on' : ''}">●</span>`;
  $('hudLives').innerHTML = lives;
  $('hudAngry').textContent = G.angry ? `😠 ${G.angry}` : '';
}

// ---------- Eingabe: Ampel antippen ----------
function buttonRadius() { return clamp(App.view.s * 3.0, 19, 40); }

function onPointer(e) {
  if (!App.G || App.paused || App.G.over) return;
  e.preventDefault();
  const r = App.canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  let best = null, bd = buttonRadius() * 1.35;
  for (const g of App.G.world.groups) {
    const p = toScreen(g.btn.x, g.btn.y);
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bd) { bd = d; best = g; }
  }
  if (best) {
    toggleGroup(best);
    best.pressT = performance.now();
    if (App.G.tutorial === 1) App.G.tutorial = 2;
  }
}

// ---------- Overlay in Bildschirmkoordinaten ----------
const STATE_COL = { red: '#ff3b30', yellow: '#ffc400', green: '#2fd158', redyellow: '#ff8a00' };
function drawOverlay(ctx) {
  const G = App.G, v = App.view;
  ctx.setTransform(v.dpr, 0, 0, v.dpr, 0, 0);
  const R = buttonRadius();
  const now = performance.now();
  for (const g of G.world.groups) {
    const p = toScreen(g.btn.x, g.btn.y);
    const urgent = g.state !== 'green' && g.waitMax > 14;
    if (urgent) {
      const k = (now / 600) % 1;
      ctx.strokeStyle = `rgba(255,59,48,${0.8 * (1 - k)})`; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(p.x, p.y, R + 4 + k * 14, 0, TAU); ctx.stroke();
    }
    const press = g.pressT && now - g.pressT < 180 ? 0.9 : 1;
    ctx.fillStyle = 'rgba(14,18,24,0.62)';
    ctx.beginPath(); ctx.arc(p.x, p.y, R * press, 0, TAU); ctx.fill();
    ctx.strokeStyle = STATE_COL[g.state]; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(p.x, p.y, R * press - 2, 0, TAU); ctx.stroke();
    // kleine Ampel im Knopf
    const lw = R * 0.42, lh = R * 1.05;
    ctx.fillStyle = '#0b0e12';
    roundRectPath(ctx, p.x - lw / 2, p.y - lh / 2, lw, lh, lw * 0.3); ctx.fill();
    const L = lampColors(g.state);
    const lamps = [[L.r, STATE_COL.red], [L.y, STATE_COL.yellow], [L.g, STATE_COL.green]];
    lamps.forEach(([on, col], i) => {
      ctx.fillStyle = on ? col : 'rgba(255,255,255,0.08)';
      ctx.beginPath(); ctx.arc(p.x, p.y - lh / 2 + lh * (i + 0.5) / 3, lw * 0.32, 0, TAU); ctx.fill();
    });
    if (g.kind === 'left') {
      ctx.fillStyle = '#fff'; ctx.font = `bold ${Math.round(R * 0.55)}px system-ui, sans-serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('↰', p.x - R * 0.55, p.y - R * 0.5);
    }
    if (g.queued) { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x + R * 0.6, p.y - R * 0.6, 4, 0, TAU); ctx.fill(); }
  }
  // Rueckstau-Warnung an den Zufahrten
  for (const e of G.world.entries) {
    if (e.jam < 2) continue;
    const pt = { x: clamp(e.node.x, 5, G.world.w - 5), y: clamp(e.node.y, 5, G.world.h - 5) };
    const lane = e.lanes[0];
    const q = toScreen(pt.x + lane.rn.x * lane.lat, pt.y + lane.rn.y * lane.lat);
    const k = e.jam / JAM_LIMIT;
    ctx.fillStyle = 'rgba(200,30,20,0.85)';
    ctx.beginPath(); ctx.arc(q.x, q.y, 20, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(q.x, q.y, 20, -Math.PI / 2, -Math.PI / 2 + TAU * k); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 15px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('+' + e.pending, q.x, q.y + 1);
  }
  // Hupen und Hinweise
  for (const ef of G.effects) {
    const a = G.time - ef.t;
    if (ef.type === 'honk' && !ef.v.dead && a < 2.5) {
      const p = pose(ef.v, {});
      const q = toScreen(p.x, p.y);
      ctx.globalAlpha = clamp(2.5 - a, 0, 1);
      ctx.fillStyle = '#fff'; roundRectPath(ctx, q.x - 22, q.y - 34, 44, 20, 8); ctx.fill();
      ctx.fillStyle = '#c62828'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('HUP!', q.x, q.y - 24);
      ctx.globalAlpha = 1;
    }
    if ((ef.type === 'crash' || ef.type === 'ems') && a < 3) {
      const q = toScreen(ef.x, ef.y);
      ctx.globalAlpha = clamp(3 - a, 0, 1);
      ctx.fillStyle = ef.type === 'crash' ? '#ff3b30' : '#1f6fff';
      ctx.beginPath(); ctx.moveTo(q.x, q.y - 40); ctx.lineTo(q.x + 15, q.y - 14); ctx.lineTo(q.x - 15, q.y - 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = 'bold 16px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', q.x, q.y - 22);
      ctx.font = 'bold 13px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,0.7)'; roundRectPath(ctx, q.x - 55, q.y - 66, 110, 22, 8); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(ef.type === 'crash' ? 'Unfall!' : 'Rettungswagen!', q.x, q.y - 55);
      ctx.globalAlpha = 1;
    }
  }
  // Einfuehrung im ersten Level
  if (G.tutorial === 1) {
    const g = G.world.groups[0];
    const p = toScreen(g.btn.x, g.btn.y);
    const k = (now / 700) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${1 - k})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(p.x, p.y, R + 6 + k * 18, 0, TAU); ctx.stroke();
    const tx = clamp(p.x, 120, v.W - 120), ty = clamp(p.y - R - 46, 80, v.H - 40);
    ctx.fillStyle = 'rgba(14,18,24,0.88)'; roundRectPath(ctx, tx - 115, ty - 20, 230, 40, 12); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = '600 14px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('Tippe, um die Ampel zu schalten', tx, ty);
  }
}

// ---------- Hauptschleife ----------
let lastT = performance.now(), acc = 0, hudT = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - lastT) / 1000);
  lastT = now;
  const G = App.G;
  if (G) {
    if (!App.paused && !G.over) {
      acc += dt * App.speed;
      let n = 0;
      while (acc >= 1 / 60 && n < 12) { step(G, 1 / 60); acc -= 1 / 60; n++; }
      if (n >= 12) acc = 0;
      if (G.over) setTimeout(showEnd, G.over.won ? 400 : 1200);
    }
    drawGame(App.ctx, G, App.view);
    drawOverlay(App.ctx);
    hudT += dt;
    if (hudT > 0.2) { hudT = 0; updateHud(); }
  } else {
    App.ctx.setTransform(1, 0, 0, 1, 0, 0);
    App.ctx.fillStyle = '#1a2230'; App.ctx.fillRect(0, 0, App.view.cw, App.view.ch);
  }
  requestAnimationFrame(frame);
}

window.addEventListener('load', () => {
  App.canvas = $('c');
  App.ctx = App.canvas.getContext('2d');
  loadSave();
  resize();
  window.addEventListener('resize', resize);
  App.canvas.addEventListener('pointerdown', onPointer);
  App.canvas.addEventListener('contextmenu', e => e.preventDefault());
  document.addEventListener('gesturestart', e => e.preventDefault());
  $('btnPause').onclick = showPause;
  $('btnSpeed').onclick = () => { App.speed = App.speed === 1 ? 2 : 1; $('btnSpeed').textContent = App.speed + '×'; };
  document.addEventListener('visibilitychange', () => { if (document.hidden) showPause(); });
  showMenu();
  requestAnimationFrame(frame);
});
