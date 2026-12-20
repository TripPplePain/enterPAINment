'use strict';
/* =====================================================================
   game.js – Devilish-Hommage (16-Bit Breakout mit 2 Paddles)
   Aufbau:  1. DATEN (Welten, Bosse)   2. START/LEVEL   3. EINGABE
            4. UPDATE (Spiellogik)     5. ZEICHNEN      6. MENUE/HIGHSCORE
   Bei Problemen: Abschnitt-Ueberschriften suchen (Strg+F).
   ===================================================================== */

const W = 160, H = 240;                          // interne Aufloesung (2:3 Hochformat)
const cv = document.getElementById('c'); cv.width = W; cv.height = H;
const g = cv.getContext('2d');
const $ = id => document.getElementById(id);
const hit = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

/* ===================== 1. DATEN =====================
   Alle 9 Welten stehen hier. Neue Welt = neuer Eintrag. Jede Welt hat 4 Level;
   Level 4 endet mit dem Boss (pat: sweep = stuerzt herab, shoot = schiesst, both = beides).
   Level-Inhalt wird aus Welt+Level-Nummer erzeugt (immer gleich = reproduzierbar). */
const WORLDS = [
  { n:'Verfluchter Friedhof',  bg:'#14101e', br:['#6b5b95','#9a8fc0'], en:['bat','demon'],         boss:{ n:'Knochenlord',      hp:20, col:'#d8d8c0', pat:'sweep' } },
  { n:'Dämonen-Schmiede',      bg:'#2a0e08', br:['#b03a10','#e8741c'], en:['hound','demon'],       boss:{ n:'Schmiedeteufel',   hp:24, col:'#ff6a1c', pat:'shoot' } },
  { n:'Mechan. Labyrinth',     bg:'#0c1a24', br:['#4a7a9a','#8ab8d0'], en:['robot','spider'],      boss:{ n:'Zahnrad-Golem',    hp:28, col:'#9ab',    pat:'both'  } },
  { n:'Giftsumpf',             bg:'#0e2012', br:['#3a8a3a','#7ad06a'], en:['spider','bat'],        boss:{ n:'Riesenspinne',     hp:30, col:'#5c3',    pat:'sweep' } },
  { n:'Eisgruft',              bg:'#0e1a30', br:['#4a70c0','#a0c8ff'], en:['hound','bat'],         boss:{ n:'Frostbestie',      hp:32, col:'#bdf',    pat:'shoot' } },
  { n:'Blutburg',              bg:'#2a0814', br:['#a01838','#e04868'], en:['demon','bat'],         boss:{ n:'Vampirfürst',      hp:34, col:'#e24',    pat:'both'  } },
  { n:'Rostfabrik',            bg:'#241c10', br:['#8a6a2a','#c8a050'], en:['robot','hound'],       boss:{ n:'Stahlkoloss',      hp:36, col:'#ca6',    pat:'shoot' } },
  { n:'Lavahöhle',             bg:'#2c0c00', br:['#c84800','#ffb020'], en:['demon','hound'],       boss:{ n:'Magma-Drache',     hp:40, col:'#f80',    pat:'both'  } },
  { n:'Thron der Finsternis',  bg:'#10001c', br:['#7a1ab0','#c050f0'], en:['robot','demon','bat'], boss:{ n:'Maschinen-Herrscher', hp:30, col:'#f0f', pat:'both', phases:3 } }
];
const ECOL = { bat:'#a6f', hound:'#c52', spider:'#6c3', robot:'#9ab', demon:'#e33', reaper:'#74f', skull:'#c33', cybskull:'#e22', brain:'#e56' };
const HP = { skull:3, cybskull:4, brain:2, reaper:2 };           // Treffer bis zum Tod (Standard 2)
// Gegner je Welt: Todesengel (reaper), Daemonen-Schaedel (skull), Hirn (brain), Cyborg-Schaedel (cybskull) + die alten
const EN = [['bat','reaper','skull'], ['hound','demon','skull'], ['robot','cybskull','brain'], ['spider','brain','reaper'], ['hound','reaper','skull'],
            ['demon','brain','skull'], ['robot','cybskull','hound'], ['demon','skull','brain'], ['cybskull','reaper','robot','brain']];
WORLDS.forEach((w, i) => w.en = EN[i]);
const PCOL = { M:'#3c3', S:'#39f', F:'#f80', G:'#ee3', N:'#c5f' };   // Perk-Farben
// Paddle-Formationen: [x-Versatz, y-Versatz, Breite] fuer Paddle 1 und 2
const FORMS = [ [[0,-60,30],[0,0,30]],      // 0: uebereinander (weit auseinander)
                [[-17,0,30],[17,0,30]],     // 1: nebeneinander
                [[-6,-7,26],[6,0,26]] ];    // 2: eng zusammen

/* ===================== 2. START / LEVEL ===================== */
let S = { w:1, l:1, score:0, lives:3, run:false, test:false, name:'Gast',
          pad:{ x:80, y:200, form:0 }, fx:{}, balls:[], bricks:[], en:[], perks:[], bul:[], boss:null, msgT:0, bump:[], ins:[] };
let seed = 1;
const rnd = () => { seed = seed * 16807 % 2147483647; return (seed - 1) / 2147483646; };  // feste Zufallsfolge je Level
const keys = { left:0, right:0, up:0, down:0 };
const paddles = () => FORMS[S.pad.form].map(([dx, dy, w]) => ({ x:S.pad.x + dx - w/2, y:S.pad.y + dy, w, h:4 }));
const msg = t => { S.msg = t; S.msgT = 2; };

function startLevel(w, l) {
  S.w = w; S.l = l; seed = w * 100 + l * 7 + 1;
  S.bricks = []; S.en = []; S.perks = []; S.bul = []; S.boss = null;
  S.scroll = 0; S.nextRow = 0; S.rowNo = 0; S.mopT = 0; S.d = 0; S.bump = []; S.ins = []; S.len = 300 + l * 120; S.phase = 'wall'; S.t = 0; S.inv = 0;
  S.fx = { slow:0, fire:0, glue:0, mag:0 };
  // PHASE 1: massive Wand aus Steinen
  buildWall(w, l);
  S.pad.x = 80; S.pad.y = 200; resetBall();
  msg('WELT ' + w + '-' + l + ' ' + WORLDS[w-1].n);
}
function addBrick(c, y, wall, steel) { S.bricks.push({ x:c*16, y, steel, wall:wall && !steel, hp:steel ? 999 : 1 + (S.w > 3 && rnd() < .3 ? 1 : 0), col:rnd() < .5 ? 0 : 1 }); }

// Startwand: jedes Level hat eine ANDERE Form. Stahl (unzerstoerbar) und Bumper (runde Abpraller) lenken den Ball ab.
function buildWall(w, l) {
  const mir = w % 2 === 0;                                          // gerade Welten spiegeln das Muster
  for (let r = 0; r < 7; r++) for (let c0 = 0; c0 < 10; c0++) {
    const c = mir ? 9 - c0 : c0; let on = false, steel = false;
    if (l === 1) on = r < 6 && (c + r) % 4 !== 0;                                                   // Diagonal-Streifen
    if (l === 2) on = r < 4 + Math.round(2 * Math.sin(c * .8 + w));                                 // Welle
    if (l === 3) { on = Math.abs(c - 4.5) + Math.abs(r - 3) * 1.3 < 5.4; if ((c === 1 || c === 8) && r < 6) steel = on = true; }   // Raute + Stahlsaeulen
    if (l === 4) { steel = ((c === 0 || c === 9) && r % 2 === 0) || (r === 6 && c % 3 === 1); on = steel || (c > 1 && c < 8 && r < 6 && (c + r) % 2 === 0); }   // Festung
    if (on && r >= 1 && !steel && rnd() < .08) continue;
    if (on) addBrick(c, 18 + r * 8, true, steel);
  }
  [[], [[40,112],[120,112]], [[80,120]], [[30,104],[130,104]], [[55,100],[105,100],[80,125]]][l].forEach(([x, y]) => S.bump.push({ x, y }));
}
function resetBall() { S.balls = [{ x:0, y:0, vx:0, vy:0, stuck:true, pi:1, off:15 }]; }

// PHASE 2: neue Zeile oben erzeugen (Steine + Gegner), waehrend gescrollt wird
function spawnRow() {
  const n = S.rowNo++, off = (S.w + S.l) % 10, kind = Math.floor(n / 6) % 4;
  const put = (c, steel) => { if (c >= 0 && c < 10) addBrick(c, -8, false, steel); };
  if (kind === 0) { put((n + off) % 10); put((n + off + 1) % 10); }                                   // Diagonalen
  else if (kind === 1) { put(2, true); put(7, true); if (rnd() < .5) { put(3); put(4); put(5); put(6); } }   // Stahlsaeulen
  else if (kind === 2) { const a = Math.abs(n % 10 - 5); put(a); put(9 - a); put(a + 1); put(8 - a); }       // V-Form
  else if (rnd() < .6) { const k = 2 + Math.floor(rnd() * 4), c0 = Math.floor(rnd() * (11 - k)); for (let q = 0; q < k; q++) put(c0 + q); }
  if (rnd() < .06) S.bump.push({ x:20 + rnd() * 120, y:-8 });                                         // Bumper
  if (rnd() < .2) { const k = WORLDS[S.w-1].en, t = k[Math.floor(rnd() * k.length)];
    S.en.push({ k:t, x:rnd() * 140 + 4, y:-12, vx:(rnd() < .5 ? -1 : 1) * (20 + S.w * 3), hp:HP[t] || 2, t:rnd() * 2 }); }
  if (rnd() < .1) { const side = rnd() < .5 ? 0 : 1, vy = rnd() < .5 ? 28 : -28, y0 = 30 + rnd() * 90;   // Insekt kriecht am Rand von Loch zu Loch
    S.ins.push({ side, y:y0, y0, y1:y0 + vy * 4, vy }); }
}
function spawnBoss() { const d = WORLDS[S.w-1].boss;
  S.boss = { ...d, x:60, y:26, w:40, h:22, max:d.hp, ph:0, t:0, c:0, vx:30, hit:0 }; S.phase = 'boss'; msg('BOSS: ' + d.n); }

function nextLevel() { S.l++; if (S.l > 4) { S.l = 1; S.w++; } if (S.w > 9) return endGame(true); startLevel(S.w, S.l); }

/* ===================== 3. EINGABE ===================== */
// Aktion: erst geklebte Baelle abschiessen, sonst Formation wechseln
function act() {
  initAudio();
  const st = S.balls.filter(b => b.stuck);
  if (st.length) { const P = paddles(), t = targetSpeed();
    st.forEach(b => { b.stuck = false; b.vx = (b.off / P[b.pi].w - .5) * t * .8; b.vy = -t; beep(600, .05); }); }
  else { S.pad.form = (S.pad.form + 1) % 3; beep(300, .05); }
}
const KM = { ArrowLeft:'left', ArrowRight:'right', ArrowUp:'up', ArrowDown:'down' };
addEventListener('keydown', e => { if (KM[e.key]) { keys[KM[e.key]] = 1; e.preventDefault(); }
  if ([' ', 'Enter', 'x', 'X'].includes(e.key)) { if (!e.repeat) act(); e.preventDefault(); } });
addEventListener('keyup', e => { if (KM[e.key]) keys[KM[e.key]] = 0; });
// Touch-Gamepad: reagiert direkt auf touchstart/touchend (Maus als Ersatz zum Testen)
document.querySelectorAll('#pad [data-k]').forEach(b => { const k = b.dataset.k;
  const on = e => { e.preventDefault(); k === 'act' ? act() : keys[k] = 1; };
  const off = e => { e.preventDefault(); if (k !== 'act') keys[k] = 0; };
  b.addEventListener('touchstart', on, { passive:false }); b.addEventListener('touchend', off, { passive:false });
  b.addEventListener('touchcancel', off);
  b.addEventListener('mousedown', on); b.addEventListener('mouseup', off); b.addEventListener('mouseleave', off); });

/* ===================== Sound (Web Audio, keine Dateien noetig) ===================== */
let ac;
function initAudio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} }
function beep(f, d = .06, type = 'square') { if (!ac) return;
  try { const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.value = f; v.gain.value = .04;
        o.connect(v); v.connect(ac.destination); o.start(); o.stop(ac.currentTime + d); } catch (e) {} }

/* ===================== 4. UPDATE (Spiellogik) ===================== */
const targetSpeed = () => (90 + S.w * 4 + S.l * 3) * (S.fx.slow > 0 ? .6 : 1);

function hurt() {                                   // Spieler getroffen (Gegner/Schuss)
  if (S.test || S.inv > 0) return;
  S.lives--; S.inv = 1.5; S.shake = .3; S.flash = .3; beep(110, .25, 'sawtooth'); if (S.lives <= 0) endGame(false);
}
function perk(x, y) { S.perks.push({ x, y, t:'MSFGN'[Math.floor(Math.random() * 5)] }); }
function takePerk(t) {
  S.score += 20; beep(880, .1);
  if (t === 'M') { const b = S.balls[0]; if (b) { const v = b.stuck ? -targetSpeed() : b.vy;           // Multiball: 3 Baelle
      S.balls.push({ x:b.x, y:b.y, vx:b.vx + 45, vy:v, stuck:false }, { x:b.x, y:b.y, vx:b.vx - 45, vy:v, stuck:false }); } }
  if (t === 'S') S.fx.slow = 10;
  if (t === 'F') S.fx.fire = 10;
  if (t === 'G') S.fx.glue = 15;
  if (t === 'N') S.fx.mag = 10;
}
function bossDown() {
  const B = S.boss;
  if (B.ph < (B.phases || 1) - 1) { B.ph++; B.max = B.hp = Math.round(B.max * 1.1); S.bul = []; msg('PHASE ' + (B.ph + 1)); beep(150, .4, 'sawtooth'); }
  else { S.score += 1000; for (let i = 0; i < 5; i++) burst(B.x + Math.random() * B.w, B.y + Math.random() * B.h, '#ff8', 12); S.shake = .8; S.boss = null; S.phase = 'mop'; S.mopT = 0; msg('BOSS BESIEGT! REST ZERSTÖREN'); beep(990, .4); }
}

function update(dt) {
  // --- Paddles bewegen ---
  S.pad.x += (keys.right - keys.left) * 95 * dt; S.pad.y += (keys.down - keys.up) * 95 * dt;
  S.pad.x = Math.max(15, Math.min(W - 15, S.pad.x));       // bis zur Wand (Formation darf dann teilweise ausserhalb sein) S.pad.y = Math.max(110, Math.min(H - 8, S.pad.y));
  for (const f in S.fx) S.fx[f] = Math.max(0, S.fx[f] - dt);
  S.inv = Math.max(0, S.inv - dt); S.msgT -= dt; S.shake = Math.max(0, (S.shake || 0) - dt); S.flash = Math.max(0, (S.flash || 0) - dt);
  S.pa = (S.pa || []).filter(q => { q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 120 * dt; q.l -= dt; return q.l > 0; });   // Funken bewegen
  const P = paddles(), fire = S.fx.fire > 0, T = targetSpeed();
  // Ball startet automatisch nach 2 Sekunden (ausser beim Klebe-Perk, da bestimmst du den Abschuss)
  if (S.balls.some(b => b.stuck) && S.fx.glue <= 0) { S.stuckT = (S.stuckT || 0) + dt; if (S.stuckT > 2) { S.stuckT = 0; act(); } } else S.stuckT = 0;

  // --- Level-Phasen ---
  if (S.phase === 'wall' && !S.bricks.some(b => b.wall)) S.phase = 'scroll';        // Wand durchbrochen -> Scrolling
  S.d = 0;
  if (S.phase === 'scroll') {
    const d = (12 + S.w * 2) * dt; S.d = d; S.scroll += d; S.nextRow += d;                  // Kamera laeuft nach oben
    S.bricks.forEach(b => b.y += d); S.en.forEach(e => e.y += d); S.bump.forEach(b => b.y += d);
    while (S.nextRow >= 16) { S.nextRow -= 16; spawnRow(); }
    if (S.scroll >= S.len) { if (S.l === 4) spawnBoss(); else { S.phase = 'mop'; S.mopT = 0; msg('ALLES ZERSTÖREN!'); } }
  }
  // AUFRAEUMEN: Level ist erst fertig, wenn keine zerstoerbaren Steine und keine Gegner mehr da sind (Stahl/Bumper zaehlen nicht). Notausgang nach 90 s.
  if (S.phase === 'mop') { S.mopT += dt; if ((!S.bricks.some(b => !b.steel) && !S.en.length) || S.mopT > 90) { S.phase = 'clear'; S.t = 0; msg('LEVEL GESCHAFFT!'); } }
  if (S.phase === 'clear') { S.t += dt; if (S.t > 2) return nextLevel(); }
  S.bricks = S.bricks.filter(b => b.y < H - 12); S.en = S.en.filter(e => e.y < H - 12); S.bump = S.bump.filter(b => b.y < H);

  // --- Gegner ---
  for (const e of S.en) {
    e.x += e.vx * dt; if (e.x < 2 || e.x > W - 14) e.vx = -e.vx;
    if (e.k === 'reaper') { e.t += dt; e.y += Math.sin(e.t * 3) * 25 * dt; }       // Todesengel schwebt in Wellen
    if (e.k === 'robot') { e.t -= dt; if (e.t < 0) { e.t = 2.2; S.bul.push({ x:e.x + 6, y:e.y + 10, vx:0 }); } }   // Roboter schiessen
    if (P.some(p => hit(e.x, e.y, 12, 10, p.x, p.y, p.w, p.h))) hurt();
  }
  // --- Boss ---
  const B = S.boss;
  if (B) {
    B.t += dt; B.c += dt; B.hit -= dt; const fast = 1 + B.ph * .5;
    B.x += B.vx * fast * (B.pat === 'shoot' ? .7 : 1.4) * dt;
    if (B.x < 4) { B.x = 4; B.vx = Math.abs(B.vx); } if (B.x > W - B.w - 4) { B.x = W - B.w - 4; B.vx = -Math.abs(B.vx); }
    if (B.pat !== 'shoot') B.y = 26 + (Math.sin(B.c * 1.1 * fast) + 1) * (B.pat === 'sweep' ? 40 : 22);   // Sturzflug
    if (B.pat !== 'sweep' && B.t > 1.4 / fast) { B.t = 0; S.bul.push({ x:B.x + B.w / 2, y:B.y + B.h, vx:(S.pad.x - B.x - B.w / 2) * .4 }); }  // gezielter Schuss
    if (P.some(p => hit(B.x, B.y, B.w, B.h, p.x, p.y, p.w, p.h))) hurt();
  }
  // --- Schuesse ---
  S.bul = S.bul.filter(b => { b.y += 70 * dt; b.x += b.vx * dt;
    if (P.some(p => hit(b.x - 1, b.y, 3, 5, p.x, p.y, p.w, p.h))) { hurt(); return false; } return b.y < H; });
  // --- Perks (fallen, Magnet zieht sie an) ---
  S.perks = S.perks.filter(p => { p.y += 40 * dt; if (S.fx.mag > 0) p.x += (S.pad.x - p.x) * 1.5 * dt;
    if (P.some(q => hit(p.x - 4, p.y - 4, 9, 9, q.x, q.y, q.w, q.h))) { takePerk(p.t); return false; } return p.y < H; });

  // --- Rand-Insekten kriechen von Loch zu Loch ---
  S.ins = S.ins.filter(n => { n.y += n.vy * dt + S.d; n.y0 += S.d; n.y1 += S.d; return (n.vy > 0 ? n.y < n.y1 : n.y > n.y1) && n.y < H; });
  // --- Baelle ---
  S.balls = S.balls.filter(b => {
    if (b.stuck) { const p = P[b.pi]; b.off = Math.min(b.off, p.w); b.x = Math.max(3, Math.min(W - 3, p.x + b.off)); b.y = p.y - 3; return true; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (S.fx.mag > 0 && b.vy > 0 && b.y > S.pad.y - 70) b.vx += (S.pad.x - b.x) * .8 * dt;      // Magnetismus
    if (b.x < 2) { b.x = 2; b.vx = Math.abs(b.vx); } if (b.x > W - 2) { b.x = W - 2; b.vx = -Math.abs(b.vx); }
    if (b.y < 2) { b.y = 2; b.vy = Math.abs(b.vy); }
    if (b.y > H + 4) return false;                                                               // Ball verloren
    // Paddles
    P.forEach((p, i) => { if (hit(b.x - 2, b.y - 2, 4, 4, p.x, p.y, p.w, p.h)) {
      const up = b.y < p.y + p.h / 2, o = (b.x - p.x) / p.w - .5;
      b.vx = o * T * 1.6; b.vy = (up ? -1 : 1) * Math.sqrt(Math.max(1, T * T - b.vx * b.vx));
      b.y = up ? p.y - 2.5 : p.y + p.h + 2.5;
      if (up && S.fx.glue > 0) { b.stuck = true; b.pi = i; b.off = b.x - p.x; }                  // Sticky Paddle
      beep(440, .03); } });
    // Steine
    for (let i = S.bricks.length - 1; i >= 0; i--) { const k = S.bricks[i];
      if (!hit(b.x - 2, b.y - 2, 4, 4, k.x, k.y, 16, 8)) continue;
      if (!fire || k.steel) { const dx = Math.min(b.x - k.x, k.x + 16 - b.x), dy = Math.min(b.y - k.y, k.y + 8 - b.y);   // Feuerball prallt nicht ab
        if (dx < dy) b.vx = (b.x < k.x + 8 ? -1 : 1) * Math.abs(b.vx); else b.vy = (b.y < k.y + 4 ? -1 : 1) * Math.abs(b.vy); }
      if (k.steel) { beep(900, .02); break; }                       // Stahl: nur abprallen
      k.hp -= fire ? 2 : 1; beep(220 + k.hp * 80, .03);
      if (k.hp <= 0) { S.bricks.splice(i, 1); S.score += 10; burst(k.x + 8, k.y + 4, WORLDS[S.w-1].br[k.col], 6); if (Math.random() < .14) perk(k.x + 4, k.y); }
      if (!fire) break; }
    // Gegner
    for (let i = S.en.length - 1; i >= 0; i--) { const e = S.en[i];
      if (!hit(b.x - 2, b.y - 2, 4, 4, e.x, e.y, 12, 10)) continue;
      b.vy = -b.vy; b.y += b.vy * dt * 2; e.hp -= fire ? 2 : 1; S.score += 50; beep(330, .05, 'sawtooth');   // Feuerball = doppelter Schaden
      if (e.hp <= 0) { S.en.splice(i, 1); S.score += 100; burst(e.x + 6, e.y + 5, ECOL[e.k], 16); if (Math.random() < .4) perk(e.x, e.y); }
      break; }
    // Boss
    if (B && B.hit <= 0 && hit(b.x - 2, b.y - 2, 4, 4, B.x, B.y, B.w, B.h)) {
      B.hit = .12; B.hp -= fire ? 2 : 1; S.score += 25; S.shake = .12; burst(b.x, b.y, '#ff8', 5); b.vy = (b.y < B.y + B.h / 2 ? -1 : 1) * Math.abs(b.vy); beep(160, .08, 'sawtooth');
      if (B.hp <= 0) bossDown(); }
    // Bumper: lenken den Ball in alle Richtungen ab
    for (const k of S.bump) { const dx = b.x - k.x, dy = b.y - k.y, dd = Math.hypot(dx, dy) || 1;
      if (dd < 8) { const nx = dx / dd, ny = dy / dd, dot = b.vx * nx + b.vy * ny;
        if (dot < 0) { b.vx -= 2 * dot * nx; b.vy -= 2 * dot * ny; } b.vx += (Math.random() - .5) * 30;
        b.x = k.x + nx * 8.5; b.y = k.y + ny * 8.5; S.score += 2; beep(700, .03, 'triangle'); burst(b.x, b.y, '#8af', 2); } }
    // Rand-Insekten abschiessen
    for (let q = S.ins.length - 1; q >= 0; q--) { const n = S.ins[q], x0 = n.side ? W - 8 : 0;
      if (hit(b.x - 2, b.y - 2, 4, 4, x0, n.y, 8, 7)) { b.vx = n.side ? -Math.abs(b.vx) : Math.abs(b.vx); S.score += 80; burst(x0 + 4, n.y + 3, '#a60', 8); S.ins.splice(q, 1); beep(260, .05, 'sawtooth'); break; } }
    // Tempo normalisieren (nie zu flach)
    if (Math.abs(b.vy) < T * .25) b.vy = (b.vy < 0 ? -1 : 1) * T * .25;
    const s = Math.hypot(b.vx, b.vy) || 1; b.vx *= T / s; b.vy *= T / s;
    return true; });
  if (!S.balls.length && S.run) {                    // alle Baelle verloren -> Leben weg, neuer Ball
    if (!S.test) { S.lives--; beep(110, .3, 'sawtooth'); } if (S.lives <= 0) return endGame(false); resetBall(); S.fx = { slow:0, fire:0, glue:0, mag:0 }; }
}

/* ===================== 5. ZEICHNEN (16-Bit-Look) =====================
   Sprites sind Textraster: jeder Buchstabe = eine Farbe aus der Palette ('.' = durchsichtig).
   Neue/andere Monster: einfach Raster und Farben unten aendern. */
function mkSprite(rows, pal) { const c = document.createElement('canvas'); c.width = rows[0].length; c.height = rows.length;
  const x = c.getContext('2d'); rows.forEach((r, j) => [...r].forEach((ch, i) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(i, j, 1, 1); } })); return c; }
const WHITE = '#e8e0c8';
const SPR = {
  demon: mkSprite(['wk..........kw','wwk.kkkkkk.kww','.kkkmmmmmmkkk.','kmmmmmmmmmmmmk','kmleemmmmeelmk','kmmeemmmmeemmk','kmmmmmddmmmmmk','.kmmwkddkwmmk.','.kmmwwddwwmmk.','..kmmwwwwmmk..','..kdmmkkmmdk..','...kkd..dkk...'],
    { k:'#1a0008', d:'#5a0010', m:'#b01020', l:'#ff4a3a', w:WHITE, e:'#ffe040' }),
  bat: mkSprite(['k............k','kk....kk....kk','kmk..kmmk..kmk','kmmkkkmmkkkmmk','kdmmmmmmmmmmdk','.kdmmeemmeemdk','..kdmmwmmwmdk.','...kdmmmmmmk..','....kkdmmdkk..','.....kkkkkk...'],
    { k:'#0e0818', d:'#2a1040', m:'#5a2a8a', w:WHITE, e:'#ff2030' }),
  hound: mkSprite(['........kk.kk.','.......kmmkmmk','.kk...kmmmmmmk','kmmkkkmmeemmwk','kmmmmmmmmmmmwk','kmlmmmmmmmmkk.','.kmmmmmmmmmk..','.kdk.kdk.kdk..','.kdk.kdk.kdk..','.kkk.kkk.kkk..'],
    { k:'#100500', d:'#3a1000', m:'#8a2a10', l:'#ff6a20', w:WHITE, e:'#ffe040' }),
  spider: mkSprite(['kk..........kk','.kk..kkkk..kk.','..kkkmmmmkkk..','kkkmmmmmmmmkkk','..kmeemmeemk..','kkkmmwmmwmmkkk','..kdmmmmmmdk..','.kk.kdmmdk.kk.','kk...kkkk...kk','k............k'],
    { k:'#02100a', d:'#0c3a1a', m:'#2a8a30', w:'#d8f0a0', e:'#ff2030' }),
  robot: mkSprite(['.....kkkk.....','.....kllk.....','..kkkkmmkkkk..','.kllmmmmmmmmdk','.kmkkkkkkkkmdk','.kmkeeeeeekmdk','.kmkkkkkkkkmdk','.kllmmmmmmmmdk','kkkkmmrrmmkkkk','kllkmmmmmmkllk','kddkkkkkkkkddk','.kk........kk.'],
    { k:'#0a0e14', d:'#3a4a5a', m:'#7a8a9a', l:'#b8c8d8', r:'#c0a020', e:'#ff2020' })
};
const SKULL = ['...kkkkkkkk...','..kwwwwwwwsk..','.kwwwwwwwwwsk.','.kwwrwwwwrwsk.','.kwkkkwwkkkwk.','.kwkeekwkeekwk','.kwwwkwwkwwwk.','..kwwwkkkkwwk.','..kwkwkwkwkwk.','..kwkrkwkrkwk.','...kkrkkkkrk..','....r..rr..r..'];
Object.assign(SPR, {
  skull: mkSprite(SKULL, { k:'#1a0000', w:'#d8d0b8', s:'#8a806a', r:'#b00010', e:'#ff2020' }),                       // blutiger Daemonen-Schaedel
  cybskull: mkSprite(SKULL, { k:'#0a0e14', w:'#c0ccdc', s:'#6a7888', r:'#ff2020', e:'#ff3030' }),                     // Terminator-Schaedel aus Chrom
  reaper: mkSprite(['....kkkkkk....','...kddddddk...','..kddkkkkddk..','..kdkeekeekdk.','..kdkkkkkkdk..','.kddddddddddk.','kddmddddddmddk','kddddddddddddk','kdmddddddddmdk','kdd.kdddd.kddk','kd...kddk...dk','k.....kk.....k'],
    { k:'#000000', d:'#14101c', m:'#3a2a5a', e:'#ff2030' }),                                                          // Todesengel: schwarzer Schleier
  brain: mkSprite(['...kkkkkkkk...','..kppppppppk..','.kpqpppqpppqpk','kppqpppqpppqpk','kpqpppqpppqppk','kppppqpppqpppk','.kppeppppeppk.','.kdppppppppdk.','..kdrrdddrrdk.','...krkkrkkrk..'],
    { k:'#2a0010', p:'#e0708a', q:'#a03050', d:'#7a1a30', r:'#c00018', e:'#ffe040' }),                               // Hirn aus blutiger Masse
  ins: mkSprite(['k..kk..k','.kkmmkk.','k.kmmk.k','..kmmk..','k.kddk.k','.kkddkk.','k..kk..k'], { k:'#0a0a00', m:'#7a5a20', d:'#3a2a10' })   // Ameise vom Rand
});
// Dunkle Raender (Vignette) fuer gruselige Stimmung – einmal vorberechnet
const VIG = (() => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  const r = x.createRadialGradient(W/2, H/2, H*.28, W/2, H/2, H*.75); r.addColorStop(0, 'rgba(0,0,0,0)'); r.addColorStop(1, 'rgba(0,0,0,.6)');
  x.fillStyle = r; x.fillRect(0, 0, W, H); return c; })();

// Funken/Splitter bei Treffern
function burst(x, y, col, n) { S.pa = S.pa || []; for (let i = 0; i < n; i++) S.pa.push({ x, y, vx:(Math.random() - .5) * 90, vy:(Math.random() - .9) * 70, l:.5 + Math.random() * .4, c:col }); }
function glow(x, y, r, col, a) { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, col); q.addColorStop(1, 'rgba(0,0,0,0)');   // weiches Leuchten
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
function txt(s, x, y, col, al) { g.textAlign = al || 'left'; g.fillStyle = '#000'; g.fillText(s, x + 1, y + 1); g.fillStyle = col; g.fillText(s, x, y); }

function drawBG(Wd, tt) {
  g.fillStyle = Wd.bg; g.fillRect(0, 0, W, H);
  let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.globalAlpha = .22; gr = g.createLinearGradient(0, H * .5, 0, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, Wd.br[S.l % 2]);   // Hoellenglut unten
  g.fillStyle = gr; g.fillRect(0, H * .5, W, H * .5); g.globalAlpha = 1;
  g.fillStyle = 'rgba(0,0,0,.5)'; const v = S.l;                                                                                    // Silhouette: pro Level anders
  for (let i = 0; i < 16; i++) { const h = 14 + ((i * 37 + S.w * 11) % 5) * 7;
    if (v === 1) { g.beginPath(); g.moveTo(i * 10, H); g.lineTo(i * 10 + 5, H - h); g.lineTo(i * 10 + 10, H); g.fill(); }                          // Spitzen / Grabsteine
    else if (v === 2) { g.fillRect(i * 10 + 2, H - h, 6, h); g.fillRect(i * 10 + 1, H - h - 2, 8, 3); }                                           // Saeulen / Ruinen
    else if (v === 3) { g.beginPath(); g.arc(i * 10 + 5, H + 6, h * .6, Math.PI, 0); g.fill(); g.fillRect(i * 10 + 5, 0, 1, 20 + (i * 13) % 40); }   // Huegel + Ketten
    else { g.beginPath(); g.moveTo(i * 10, 0); g.lineTo(i * 10 + 5, h * .7); g.lineTo(i * 10 + 10, 0); g.fill(); g.beginPath(); g.moveTo(i * 10, H); g.lineTo(i * 10 + 5, H - h); g.lineTo(i * 10 + 10, H); g.fill(); } }   // Zaehne oben + unten
  g.fillStyle = ['rgba(0,0,0,0)', 'rgba(90,0,0,.12)', 'rgba(0,40,90,.14)', 'rgba(110,0,50,.2)'][v - 1]; g.fillRect(0, 0, W, H);                  // Farbstich je Level
  g.fillStyle = 'rgba(255,255,255,.04)'; for (let k = 0; k < 4; k++) g.fillRect(0, ((S.scroll || 0) * .6 + k * 70 + tt * 4) % H, W, 12);   // Nebelschwaden
  g.fillStyle = Wd.br[1]; for (let i = 0; i < 28; i++) { g.globalAlpha = .25 + (i % 4) * .15;                                      // aufsteigende Glut
    g.fillRect(Math.round((i * 53) % W + Math.sin(tt + i) * 4), Math.round(H - ((tt * (10 + i % 5 * 6) + i * 37) % H)), 1 + i % 2, 1 + i % 2); } g.globalAlpha = 1;
}
function drawEnemy(e, tt) {
  const sp = SPR[e.k], cx = Math.round(e.x + 6), cy = Math.round(e.y + 5), bob = Math.round(Math.sin(tt * 6 + e.x * .1));
  glow(cx, cy, 11, ECOL[e.k], .22 + .1 * Math.sin(tt * 5 + e.x));                    // pulsierende Aura
  g.save(); g.translate(cx, cy); if (e.vx < 0) g.scale(-1, 1); g.drawImage(sp, -sp.width / 2, -sp.height / 2 + bob); g.restore();
  // Zubehoer je Welt: Cyborg-Helm (3,7,9), Hoellenkrone (2,6,8), Eishoerner (5), Moos (4)
  if (S.w === 3 || S.w === 7 || S.w === 9) { g.fillStyle = '#9aa8b8'; g.fillRect(cx - 5, cy - 6, 10, 2); g.fillStyle = '#5a6878'; g.fillRect(cx - 5, cy - 4, 2, 3); g.fillRect(cx + 3, cy - 4, 2, 3); g.fillStyle = '#ff2020'; g.fillRect(cx - 1, cy - 4, 2, 1); }
  else if (S.w === 2 || S.w === 6 || S.w === 8) { g.fillStyle = '#d0a020'; for (let q = -1; q <= 1; q++) g.fillRect(cx + q * 3 - 1, cy - 8 + (q ? 1 : 0), 2, 3); }
  else if (S.w === 5) { g.fillStyle = '#cfe8ff'; g.fillRect(cx - 5, cy - 7, 2, 3); g.fillRect(cx + 3, cy - 7, 2, 3); }
  else if (S.w === 4) { g.fillStyle = '#4a8a30'; g.fillRect(cx - 4, cy - 6, 8, 2); }
}
function drawBoss(B, tt) {
  const x = B.x | 0, y = B.y | 0, w = B.w, h = B.h, fl = B.hit > 0, cx = x + w / 2, cy = y + h / 2;
  glow(cx, cy, 34, B.col, .28 + .08 * Math.sin(tt * 4));                              // Flammenaura
  g.fillStyle = WHITE; [-1, 1].forEach(d => { g.beginPath(); g.moveTo(cx + d * (w / 2 - 4), y + 6); g.lineTo(cx + d * (w / 2 + 10), y - 14); g.lineTo(cx + d * (w / 2 - 12), y); g.fill(); });   // Hoerner
  const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, fl ? '#fff' : B.col); gr.addColorStop(1, '#100008');
  g.fillStyle = '#000'; g.fillRect(x - 1, y - 1, w + 2, h + 2); g.fillStyle = gr; g.fillRect(x, y, w, h);       // Koerper mit Verlauf + Kontur
  g.fillStyle = '#000'; g.fillRect(x + 7, y + 5, 10, 6); g.fillRect(x + w - 17, y + 5, 10, 6);                 // Augenhoehlen
  const p = Math.sin(tt * 6) > 0 ? '#ff2020' : '#ffa020'; g.fillStyle = p; g.fillRect(x + 9, y + 7, 6, 3); g.fillRect(x + w - 15, y + 7, 6, 3);
  glow(x + 12, y + 8, 6, p, .5); glow(x + w - 12, y + 8, 6, p, .5);
  g.fillStyle = '#200010'; g.fillRect(x + 3, y + h - 9, w - 6, 6);                                              // Maul + Zaehne
  g.fillStyle = WHITE; for (let i = 0; i < 8; i++) { const a = x + 4 + i * 4.4; g.beginPath(); g.moveTo(a, y + h - 9); g.lineTo(a + 4, y + h - 9); g.lineTo(a + 2, y + h - 4); g.fill(); }
  if (B.ph > 0) { g.fillStyle = '#000'; g.fillRect(x + 18, y, 1, 8); g.fillRect(x + 19, y + 8, 1, 4); }       // Risse in spaeteren Phasen
}
function draw() {
  const Wd = WORLDS[S.w - 1], tt = performance.now() / 1000;
  g.save(); if (S.shake > 0) g.translate(Math.round((Math.random() - .5) * S.shake * 10), Math.round((Math.random() - .5) * S.shake * 10));   // Wackeln
  drawBG(Wd, tt);
  S.bricks.forEach(b => { if (b.steel) { g.fillStyle = '#6a7888'; g.fillRect(b.x, b.y, 15, 7); g.fillStyle = '#c0ccdc'; g.fillRect(b.x, b.y, 15, 1); g.fillRect(b.x, b.y, 1, 7); g.fillStyle = '#242c38'; g.fillRect(b.x, b.y + 6, 15, 1); g.fillRect(b.x + 14, b.y, 1, 7); g.fillStyle = '#e0e8f0'; g.fillRect(b.x + 2, b.y + 2, 1, 1); g.fillRect(b.x + 12, b.y + 4, 1, 1); return; }
    g.fillStyle = Wd.br[b.col]; g.fillRect(b.x, b.y, 15, 7);                                // Steine mit Licht und Schatten
    g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(b.x, b.y, 15, 1); g.fillRect(b.x, b.y, 1, 7);
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(b.x, b.y + 6, 15, 1); g.fillRect(b.x + 14, b.y, 1, 7);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(b.x + 3, b.y + 2, 4, 1); g.fillRect(b.x + 9, b.y + 4, 3, 1);
    if (b.hp > 1) { g.fillStyle = 'rgba(255,255,255,.85)'; g.fillRect(b.x + 5, b.y + 1, 5, 4); g.fillStyle = '#000'; g.fillRect(b.x + 6, b.y + 2, 1, 1); g.fillRect(b.x + 8, b.y + 2, 1, 1); g.fillRect(b.x + 7, b.y + 4, 1, 1); } });   // Totenkopf = 2 Treffer
  S.bump.forEach(k => { const pu = 1 + Math.sin(tt * 5 + k.x) * .2; glow(k.x, k.y, 12 * pu, '#5af', .35);                                       // Bumper
    const r = g.createRadialGradient(k.x - 2, k.y - 2, 1, k.x, k.y, 6); r.addColorStop(0, '#fff'); r.addColorStop(.5, '#58c'); r.addColorStop(1, '#123');
    g.fillStyle = r; g.beginPath(); g.arc(k.x, k.y, 6, 0, 6.3); g.fill(); });
  S.ins.forEach(n => { const x = n.side ? W - 8 : 0;                                                                                            // Insekten + Ameisenloecher
    [n.y0, n.y1].forEach(hy => { g.fillStyle = '#000'; g.fillRect(n.side ? W - 4 : 0, hy - 1, 4, 9); g.fillStyle = '#5a3a18'; g.fillRect(n.side ? W - 5 : 4, hy - 1, 1, 9); });
    g.save(); g.translate(x + 4, Math.round(n.y) + 3); if (n.vy < 0) g.scale(1, -1); g.drawImage(SPR.ins, -4, -3); g.restore(); });
  S.en.forEach(e => drawEnemy(e, tt));
  if (S.boss) { drawBoss(S.boss, tt); g.fillStyle = '#000'; g.fillRect(9, 11, 142, 5); g.fillStyle = '#400'; g.fillRect(10, 12, 140, 3); g.fillStyle = '#e33'; g.fillRect(10, 12, 140 * Math.max(0, S.boss.hp) / S.boss.max, 3); }
  S.bul.forEach(b => { glow(b.x, b.y + 2, 5, '#f40', .5); g.fillStyle = '#ffd060'; g.fillRect(b.x - 1, b.y, 3, 5); });      // Feuerkugeln
  g.font = '7px monospace';
  S.perks.forEach(p => { const r = g.createRadialGradient(p.x - 1, p.y - 1, 1, p.x, p.y, 5); r.addColorStop(0, '#fff'); r.addColorStop(.5, PCOL[p.t]); r.addColorStop(1, '#000');
    g.fillStyle = r; g.beginPath(); g.arc(p.x, p.y, 5, 0, 6.3); g.fill(); glow(p.x, p.y, 8, PCOL[p.t], .3); g.textAlign = 'center'; g.fillStyle = '#000'; g.fillText(p.t, p.x, p.y + 2.5); });
  if (!(S.inv > 0 && ((performance.now() / 100) | 0) % 2)) paddles().forEach(p => {                                  // Chrom-Paddles mit Glut
    glow(p.x + p.w / 2, p.y + 2, p.w / 2 + 2, '#c050f0', .18);
    const r = g.createLinearGradient(0, p.y, 0, p.y + p.h); r.addColorStop(0, '#fff'); r.addColorStop(.5, '#9aa0b8'); r.addColorStop(1, '#3a3050');
    g.fillStyle = r; g.fillRect(p.x, p.y, p.w, p.h); g.fillStyle = '#c050f0'; g.fillRect(p.x, p.y, 2, p.h); g.fillRect(p.x + p.w - 2, p.y, 2, p.h); });
  paddles().forEach(p => { if (p.x < 0 || p.x + p.w > W) { const L = p.x < 0;                                                                // Warnung: Paddle ragt ueber den Rand
    g.fillStyle = 'rgba(255,40,40,' + (.45 + .3 * Math.sin(tt * 10)) + ')'; g.fillRect(L ? 0 : W - 3, p.y - 2, 3, p.h + 4); g.font = '7px monospace';
    txt(L ? '◀!' : '!▶', L ? 4 : W - 4, p.y + 5, '#f44', L ? 'left' : 'right'); } });
  S.balls.forEach(b => { b.tr = b.tr || []; b.tr.push([b.x, b.y]); if (b.tr.length > 6) b.tr.shift(); const f = S.fx.fire > 0;   // Ball mit Schweif
    b.tr.forEach((q, i) => { g.globalAlpha = i / 12; g.fillStyle = f ? '#f60' : '#9cf'; g.fillRect(Math.round(q[0]) - 1, Math.round(q[1]) - 1, 3, 3); }); g.globalAlpha = 1;
    glow(b.x, b.y, 6, f ? '#f80' : '#8af', .4); g.fillStyle = f ? '#ffe080' : '#fff'; g.fillRect(b.x - 2, b.y - 2, 4, 4); g.fillStyle = f ? '#fff' : '#9cf'; g.fillRect(b.x - 1, b.y - 1, 1, 1); });
  (S.pa || []).forEach(p => { g.globalAlpha = Math.min(1, p.l * 2); g.fillStyle = p.c; g.fillRect(p.x, p.y, 2, 2); }); g.globalAlpha = 1;      // Funken
  g.restore();
  g.drawImage(VIG, 0, 0);
  if (S.flash > 0) { g.fillStyle = 'rgba(255,0,0,' + S.flash * .8 + ')'; g.fillRect(0, 0, W, H); }
  // HUD
  g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, H - 11, W, 11); g.font = '8px monospace';
  txt('W' + S.w + '-' + S.l + ' ' + S.score, 3, H - 2, '#fff'); txt('♥'.repeat(Math.max(0, S.lives)), W - 3, H - 2, '#f33', 'right');
  let fx = ''; for (const k in S.fx) if (S.fx[k] > 0) fx += { slow:'S', fire:'F', glue:'G', mag:'N' }[k]; txt(fx, 68, H - 2, '#ff0');
  if (S.run && S.balls.some(b => b.stuck)) txt('LEERTASTE = START', W / 2, H / 2 + 14, '#fff', 'center');
  if (S.msgT > 0) txt(S.msg, W / 2, H / 2, '#ff0', 'center');
}

/* ===================== 6. MENUE / HIGHSCORE / HAUPTSCHLEIFE ===================== */
// Highscore: "lokal" = im Browser des Zuschauers (localStorage). Wenn Twitch den Speicher sperrt, laeuft das Spiel trotzdem.
function showHS() { let a = []; try { a = JSON.parse(localStorage.getItem('dv_hs') || '[]'); } catch (e) {}
  $('hs').innerHTML = '<b>Top 5</b><br>' + a.map((x, i) => (i + 1) + '. ' + x.n + ' ' + x.s).join('<br>'); }
function saveHS() { if (S.test) return; try { const a = JSON.parse(localStorage.getItem('dv_hs') || '[]');
  a.push({ n:S.name, s:S.score }); a.sort((x, y) => y.s - x.s); localStorage.setItem('dv_hs', JSON.stringify(a.slice(0, 5))); } catch (e) {} }
function endGame(win) { S.run = false; saveHS(); showHS();
  $('info').textContent = (win ? 'GEWONNEN! ' : 'GAME OVER. ') + S.score + ' Punkte'; $('menu').style.display = 'block'; }

// Level-Auswahl (zum Testen aller Welten und Bosse)
WORLDS.forEach((w, i) => $('w').add(new Option((i + 1) + ' ' + w.n, i + 1)));
for (let l = 1; l <= 4; l++) $('l').add(new Option(l === 4 ? l + ' (BOSS)' : l, l));
$('go').onclick = () => { initAudio(); S.score = 0; S.lives = 3; S.test = $('test').checked; S.run = true;
  $('menu').style.display = 'none'; startLevel(+$('w').value, +$('l').value); };

// Twitch-Anbindung (laeuft auch ohne Twitch, dann heisst der Spieler "Gast")
try { window.Twitch && Twitch.ext && Twitch.ext.onAuthorized(a => { S.name = 'Z-' + String(a.userId).slice(1, 5); }); } catch (e) {}

let last = performance.now();
(function loop(now) { const dt = Math.min(.05, (now - last) / 1000); last = now;
  requestAnimationFrame(loop); if (S.run) update(dt); draw(); })(last);
startLevel(1, 1); showHS();
