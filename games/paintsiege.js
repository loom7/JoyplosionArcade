"use strict";
// Paint Siege: Tower Defense mit Farbe. Farbdosen verschießen Kugeln, jede färbt ein Feld um. Tore vervielfachen Kugeln, Karten kosten Farbe.
// Stufe geschafft, wenn alle Gegnerdosen platt sind; Ende, wenn der eigene Haupteimer leer ist.
(function () {
  const W = 720, C = 13, R = 24, N = C * R, HOME = 7, MID = C / 2;
  // Perspektive: Feldkoordinaten (gx 0..C, gy 0 vorn .. R hinten) → Bild
  const YN = 1270, YT = 262, K = 0.45, S_FAR = 1 / (1 + K), YH = (YT - S_FAR * YN) / (1 - S_FAR), CW = 52.6, CX = 360;
  const scaleAt = gy => 1 / (1 + K * gy / R);
  const px = (gx, gy) => CX + (gx - C / 2) * CW * scaleAt(gy), py = gy => YH + (YN - YH) * scaleAt(gy);
  const gyOf = y => { const s = Math.max(0.3, (y - YH) / (YN - YH)); return (1 / s - 1) * R / K; };
  const gxOf = (x, gy) => (x - CX) / (CW * scaleAt(gy)) + C / 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  const ME = { a: "#14c9bb", b: "#12bbae", side: "#0a7d77", ball: "#a4fff5", dark: "#07514d" };
  const FOES = [
    { name: "AMBER", a: "#f4a636", b: "#e99a2a", side: "#a4610f", ball: "#ffe3a8", dark: "#5e3503" },
    { name: "TOMATO", a: "#f0583c", b: "#e34c31", side: "#982a17", ball: "#ffc0ae", dark: "#571207" },
    { name: "VIOLET", a: "#9160f4", b: "#8453ea", side: "#512a9e", ball: "#dccaff", dark: "#2c1262" },
    { name: "GRAPHITE", a: "#667084", b: "#5b6578", side: "#343b49", ball: "#dfe6f2", dark: "#1a1f29" },
    { name: "PINK", a: "#ff62b1", b: "#f653a5", side: "#ae2570", ball: "#ffd5e9", dark: "#64093b" },
    { name: "GOLD", a: "#f7c91c", b: "#eabc10", side: "#9f7a00", ball: "#fff5bd", dark: "#5a4400" },
    { name: "MIDNIGHT", a: "#4352c8", b: "#3947b9", side: "#1f2872", ball: "#c5ceff", dark: "#0d1340" }
  ];
  const WHITE = "#ffffff", INK = "#241536", YELLOW = "#ffd84a", RED = "#ff4d5e";
  const FONT = "sans-serif", F = {}; const font = n => F[n] || (F[n] = "bold " + n + "px " + FONT);

  // Karten: Dose, Sprüher, Tore, Bombe, Frost, Walze, Turbo, Schild
  const CAN = 0, SPRAY = 1, X2 = 2, X3 = 3, X5 = 4, BOMB = 5, FROST = 6, ROLL = 7, TURBO = 8, SHIELD = 9;
  const COST = [2, 3, 2, 3, 5, 3, 3, 3, 3, 2], WEIGHT = [22, 14, 16, 13, 6, 11, 8, 12, 8, 9], MULT = [0, 0, 2, 3, 5, 0, 0, 0, 0, 0], USES = [0, 0, 60, 45, 30, 0, 0, 0, 0, 0];
  const FROM = [1, 2, 1, 1, 4, 1, 3, 2, 4, 3], WIDE = [2, 2, 4, 4, 4, 0, 0, 3, 0, 5];      // ab welcher Stufe, Breite in Feldern
  const TIP = ["", "", "", "", "", "BOOM", "FREEZE!", "ROLL!", "TURBO!", ""];
  // Gegner: 1 Dose, 2 Sprüher, 3 Chef, 4 Mörser, 5 Läufer, 6 Spalter, 7 Splitter
  const FIELDS = ["", "BLOCKS", "BUMPERS", "HOURGLASS", "WIND", "PORTALS"];
  // Bosse, je Gegnerfarbe einer; ab Stufe 8 kommen sie schneller und zäher wieder
  const BOSS = ["QUEEN BUZZ", "SIR SQUEEZE", "CAULDRA", "TIN TITAN", "BUBBLE BELLA", "GOLDFANG", "INKY NIGHT"];
  const BUZZ = 0, SQUEEZE = 1, HOCUS = 2, TITAN = 3, BELLA = 4, DRAKE = 5, INKY = 6;
  const PACE = 1.25;                               // Grundtempo: beschleunigt beide Seiten gleich, Balance bleibt
  const E_MAX = 10, GATE_W = 4;
  const CARD_X = [140, 332, 524], CARD_W = 178, CARD_T = 1346, CARD_B = 1572;

  // ---------- Zustand ----------
  let host = null, foe = FOES[0], level = 1, phase = 0, phaseT = 0, time = 0, levelT = 0, floodRow = 0;      // phase: 0 Aufbau, 1 Spiel, 2 geschafft, 3 verloren
  let field = 0, lastField = 0, windDir = 1, frostT = 0, turboT = 0, crateCd = 5, combo = 0, comboT = 0, known = 0, newT = [0, 0, 0];
  const bumpers = [], portals = [], rollers = [], lobs = []; for (let i = 0; i < 5; i++) bumpers.push({ on: false, x: 0, y: 0, hit: 0 }); for (let i = 0; i < 2; i++) portals.push({ on: false, x: 0, y: 0 });
  for (let i = 0; i < 3; i++) rollers.push({ on: false, c: 0, y: 0 }); for (let i = 0; i < 6; i++) lobs.push({ on: false, x0: 0, y0: 0, x: 0, y: 0, t: 0 }); const crate = { on: false, x: 0, y: 0, v: 0, hp: 0, hit: 0 };
  // Boss: t = Figur, id, cd = Zeit bis zur Fähigkeit, mode/mt = laufende Fähigkeit, air = Sprung, shots = Schusszähler
  const B = { t: null, id: 0, cd: 0, mode: 0, mt: 0, air: 0, ax: 0, ay: 0, lane: 0, laneY: 0, spin: 0, split: 0, gun: 0, pose: 0 }; let inkT = 0;
  const bees = []; for (let i = 0; i < 8; i++) bees.push({ on: false, x: 0, y: 0, hp: 0, seed: 0 });
  // own: 0 eigen, 1 Gegner, 2 Hindernis
  const own = new Uint8Array(N), seen = new Uint8Array(N), pop = new Float32Array(N), occ = new Uint8Array(N);
  const mark = new Int32Array(N), markT = new Int32Array(N); let tick = 0;
  const BM = 900, SIDE_MAX = 430;
  const bx = new Float32Array(BM), by = new Float32Array(BM), vx = new Float32Array(BM), vy = new Float32Array(BM), life = new Float32Array(BM);
  const bs = new Int8Array(BM), pw = new Uint8Array(BM), mask = new Int32Array(BM); let bn = 0; const count = [0, 0];
  const things = [];                              // Dosen: { on, side, kind (0 Eimer, 1 Dose, 2 Sprüher, 3 Chef), c, r, n, hp, max, cd, ang, kick, hurt, drop, seed }
  for (let i = 0; i < 40; i++) things.push({ on: false, side: 0, kind: 0, c: 0, r: 0, n: 2, hp: 0, max: 0, cd: 0, ang: 0, kick: 0, hurt: 0, drop: 0, seed: 0, mv: 0, dir: 1, gx: 0 });
  const gates = []; for (let i = 0; i < 12; i++) gates.push({ on: false, side: 0, c: 0, r: 0, m: 2, w: 4, uses: 0, max: 1, t: 0, hit: 0 });
  const bombs = []; for (let i = 0; i < 4; i++) bombs.push({ on: false, x: 0, y: 0, t: 0 });
  const PN = 120, qx = new Float32Array(PN), qy = new Float32Array(PN), qu = new Float32Array(PN), qv = new Float32Array(PN), qt = new Float32Array(PN), qs = new Int8Array(PN); let qi = 0;
  let core = null, energy = 5, hand = [CAN, X2, CAN], nextCard = SPRAY, cardT = [0, 0, 0], sel = -1, dragId = -1, dragX = 0, dragY = 0, moved = false, aimId = -1;
  let aimX = MID, aimY = 13, aimed = false, usedCard = false, reserve = 0, foeCd = 0, foeGateCd = 0, danger = 0, lastPlink = 0, lastPlop = 0, lastHit = 0, bad = 0, overSent = false, kills = 0;

  const rnd = () => host.rnd.nextFloat();
  const cellOf = (x, y) => (y | 0) * C + (x | 0);

  function addThing(side, kind, c, r, n, hp) {
    const k = things.findIndex(t => !t.on); if (k < 0) return null; const t = things[k];
    t.on = true; t.side = side; t.kind = kind; t.c = c; t.r = r; t.n = n; t.hp = t.max = hp; t.cd = 0.5 + rnd() * 0.6; t.ang = side ? -Math.PI / 2 : Math.PI / 2; t.kick = 0; t.hurt = 0; t.drop = 0.45; t.seed = rnd() * 6.28; t.mv = 0.6; t.dir = rnd() < 0.5 ? -1 : 1; t.gx = 0;
    for (let y = r; y < r + n; y++) for (let x = c; x < c + n; x++) { occ[y * C + x] = k + 1; own[y * C + x] = side; }
    return t;
  }
  function freeThing(t) { t.on = false; const k = things.indexOf(t) + 1; for (let y = t.r; y < t.r + t.n; y++) for (let x = t.c; x < t.c + t.n; x++) if (occ[y * C + x] === k) occ[y * C + x] = 0; }
  const midX = t => t.c + t.n / 2 + t.gx, midY = t => t.r + t.n / 2;
  const fits = (side, c, r, n) => { if (c < 0 || r < 0 || c + n > C || r + n > R) return false; for (let y = r; y < r + n; y++) for (let x = c; x < c + n; x++) if (own[y * C + x] !== side || occ[y * C + x]) return false; return true; };
  const alive = side => { let n = 0; for (const t of things) if (t.on && t.side === side) n++; return n; };

  function capture(i, side) {
    if (own[i] === side || own[i] === 2) return; own[i] = side; pop[i] = 0.28;
    if (side === 0 && !seen[i]) { seen[i] = 1; host.addScore(1); }
  }
  function splash(x, y, rad, side) {
    for (let r = Math.max(0, Math.floor(y - rad)); r <= Math.min(R - 1, y + rad); r++) for (let c = Math.max(0, Math.floor(x - rad)); c <= Math.min(C - 1, x + rad); c++) {
      const dx = c + 0.5 - x, dy = r + 0.5 - y; if (dx * dx + dy * dy <= rad * rad && !occ[r * C + c]) capture(r * C + c, side);
    }
  }
  function drops(x, y, n, side) {
    for (let k = 0; k < n; k++) { const a = rnd() * 6.283, v = 40 + rnd() * 190; qx[qi] = x; qy[qi] = y; qu[qi] = Math.cos(a) * v; qv[qi] = Math.sin(a) * v - 150; qt[qi] = 0.35 + rnd() * 0.3; qs[qi] = side; qi = (qi + 1) % PN; }
  }

  function shoot(side, x, y, ang, v, power, m) {
    if (bn >= BM || count[side] >= SIDE_MAX || x < 0 || y < 0 || x >= C || y >= R) return false;
    const i = bn++; bx[i] = x; by[i] = y; vx[i] = Math.cos(ang) * v; vy[i] = Math.sin(ang) * v; bs[i] = side; pw[i] = power; mask[i] = m; life[i] = 5.5; count[side]++; return true;
  }
  function dropBall(i) { count[bs[i]]--; const j = --bn; if (i !== j) { bx[i] = bx[j]; by[i] = by[j]; vx[i] = vx[j]; vy[i] = vy[j]; bs[i] = bs[j]; pw[i] = pw[j]; mask[i] = mask[j]; life[i] = life[j]; } }

  // ---------- Stufen ----------
  const foeHp = () => 3 + 2.8 * level + time * 0.08, bossHp = () => (6 + 7.5 * level + time * 0.25) * [1, 1, 0.85, 0.75, 1, 1.15, 1][(level - 1) % 7];
  const block = (c, r, w, h) => { for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) own[y * C + x] = 2; };
  function buildField() {
    let f = 0; if (level > 1) do f = 1 + Math.floor(rnd() * 5); while (f === lastField); field = lastField = f; windDir = rnd() < 0.5 ? -1 : 1;
    if (f === 1) { const m = rnd() < 0.5; block(m ? 1 : 9, 9, 3, 1); block(5, 12, 3, 1); block(m ? 9 : 1, 15, 3, 1); }
    else if (f === 2) [[3, 10.5], [10, 10.5], [6.5, 13.5], [2.5, 16], [10.5, 16]].forEach((q, i) => { const b = bumpers[i]; b.on = true; b.x = q[0]; b.y = q[1]; b.hit = 0; });
    else if (f === 3) { block(0, 10, 3, 3); block(10, 10, 3, 3); block(3, 11, 1, 1); block(9, 11, 1, 1); }
    else if (f === 5) { const m = rnd() < 0.5; portals[0].on = portals[1].on = true; portals[0].x = m ? 2.5 : 10.5; portals[0].y = 9.5; portals[1].x = m ? 10.5 : 2.5; portals[1].y = 16.5; }
  }
  function startLevel(l) {
    level = l; foe = FOES[(l - 1) % FOES.length]; sprites = null; phase = 0; phaseT = 0; levelT = 0; floodRow = R; bn = 0; count[0] = count[1] = 0; danger = 0; frostT = 0;
    for (const g of gates) g.on = false; for (const b of bumpers) b.on = false; for (const q of portals) q.on = false; for (const b of lobs) b.on = false; for (const b of rollers) b.on = false; crate.on = false; crateCd = 3.5;
    for (const t of things) if (t.on && t !== core) { if (t.side === 0 && t.r + t.n <= HOME) t.hp = Math.min(t.max, t.hp + 6); else { if (t.side === 0) energy = Math.min(E_MAX, energy + 1); freeThing(t); } }
    seen.fill(0); for (let i = 0; i < N; i++) if (i < HOME * C) { if (own[i]) own[i] = 0; seen[i] = 1; } else if (own[i] === 2) own[i] = 0;
    if (l === 1) own.fill(1, HOME * C);
    buildField(); reserve = l === 1 ? 0 : Math.min(5, l >> 1); B.t = null; inkT = 0; for (const b of bees) b.on = false; foeCd = 5; foeGateCd = 4;
  }
  const pickFoe = () => { const v = rnd(); if (level >= 5 && v < 0.2) return 6; if (level >= 4 && v < 0.4) return 4; if (level >= 2 && v < 0.65) return 5; if (level >= 3 && v < 0.82) return 2; return 1; };
  const ALL_SPOTS = [[1, 16], [10, 16], [5, 14], [1, 21], [10, 21], [5, 16]];
  function dropFoes() {
    B.t = addThing(1, 3, 5, 19, 3, bossHp()); B.id = (level - 1) % 7; B.cd = 1.7; B.mode = 0; B.mt = 0; B.air = 0; B.spin = 0; B.split = 0; B.gun = 0.8; B.pose = 0;
    const n = Math.min(3, 1 + (level >> 2)), first = Math.floor(rnd() * 2);
    for (let k = 0, put = 0; k < 6 && put < n; k++) { const q = ALL_SPOTS[(k + first) % 6]; if (!fits(1, q[0], q[1], 2)) continue; put++; addThing(1, k === 0 && level === 2 ? 5 : k === 0 && level === 4 ? 4 : k === 0 && level === 5 ? 6 : pickFoe(), q[0], q[1], 2, foeHp()); }
    host.sfx(12); host.sfx(24);
  }

  function reset() {
    host = game.host; own.fill(1); own.fill(0, 0, HOME * C); occ.fill(0); pop.fill(0); mark.fill(0); markT.fill(-9); tick = 0;
    for (const t of things) t.on = false; for (const b of bombs) b.on = false; lastField = 0; turboT = 0; combo = 0; comboT = 0; known = 0b101101; newT.fill(0); hand[0] = hand[1] = hand[2] = -1; level = 1; qt.fill(0);
    time = 0; energy = 6; hand[0] = CAN; hand[1] = X2; hand[2] = BOMB; nextCard = CAN; cardT.fill(0); sel = -1; dragId = aimId = -1; aimX = MID; aimY = 13; aimed = usedCard = overSent = false; bad = 0; kills = 0; lastPlink = lastPlop = lastHit = -9;
    core = addThing(0, 0, 5, 1, 3, 20); core.drop = 0; startLevel(1); own.fill(1, HOME * C); floodRow = HOME; phaseT = 0.4;
  }

  // ---------- Karten ----------
  function draw1() {
    const cans = hand.filter(h => h === CAN || h === SPRAY).length, full = alive(0) >= 8;      // Hand darf nie nur aus Dosen bestehen
    for (let tries = 0; tries < 12; tries++) {
      let s = 0; for (const w of WEIGHT) s += w; let v = rnd() * s, k = 0; while (k < 9 && (v -= WEIGHT[k]) >= 0) k++;
      if (FROM[k] > level) continue; if (level > 1 && !(known >> k & 1) && hand.indexOf(k) < 0) return k;
      if (k <= SPRAY && (cans >= 2 || full && cans >= 1)) continue;
      if (hand.filter(h => h === k).length < (k >= FROST ? 1 : 2)) return k;                      // Frost, Walze, Turbo, Schild nie doppelt
    }
    return X2;
  }
  /** Bester gültiger Platz nahe am Finger; schreibt nach spot. */
  const spot = { ok: false, c: 0, r: 0 };
  function findSpot(card, gx, gy) {
    spot.ok = false; let best = 1e9;
    if (card === BOMB) { spot.ok = gx > -0.5 && gx < C + 0.5 && gy > 0 && gy < R + 0.5; spot.c = clamp(gx, 0.5, C - 0.5); spot.r = clamp(gy, 0.5, R - 0.5); return spot.ok; }
    if (card === FROST || card === TURBO) { spot.ok = gy > 0.3 && gy < R + 2; return spot.ok; }
    if (card === ROLL) { spot.ok = gy > 0.3 && gy < R + 2; spot.c = clamp(Math.round(gx - 1.5), 0, C - 3); spot.r = 0; return spot.ok; }
    const gate = MULT[card] > 0 || card === SHIELD, w = WIDE[card], h = gate ? 1 : 2; if (gy < -1.5 || gx < -1.5 || gx > C + 1.5) { spot.c = clamp(Math.round(gx - w / 2), 0, C - w); spot.r = 0; return false; }
    const c0 = Math.round(gx - w / 2), r0 = Math.round(gy - h / 2); spot.c = clamp(c0, 0, C - w); spot.r = clamp(r0, 0, R - h);
    for (let dr = -3; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
      const c = c0 + dc, r = r0 + dr, d = dc * dc + dr * dr; if (d >= best) continue;
      let ok; if (gate) { ok = c >= 0 && r >= 4 && c + w <= C && r < R; for (let x = c; ok && x < c + w; x++) ok = own[r * C + x] === 0 && !occ[r * C + x]; for (const g of gates) if (ok && g.on && g.side === 0 && Math.abs(g.r - r) < 2 && Math.abs(g.c + g.w / 2 - c - w / 2) < (g.w + w) / 2) ok = false; } else ok = fits(0, c, r, 2);
      if (ok) { best = d; spot.ok = true; spot.c = c; spot.r = r; }
    }
    return spot.ok;
  }
  function play(slot, gx, gy) {
    const card = hand[slot]; if (energy < COST[card] || phase === 3) { bad = 0.35; host.sfx(3); return false; }
    if (!findSpot(card, gx, gy)) { bad = 0.35; host.sfx(3); return false; }
    if (card === BOMB) { const b = bombs.find(b => !b.on); if (!b) return false; b.on = true; b.x = spot.c; b.y = spot.r; b.t = 0.45; }
    else if (card === FROST) { frostT = 4; host.sfx(15); host.popup(W / 2, 560, "FREEZE!", "#c8f4ff"); }
    else if (card === TURBO) { turboT = 6; host.sfx(16); host.popup(W / 2, 560, "TURBO!", YELLOW); }
    else if (card === ROLL) { const b = rollers.find(b => !b.on); if (!b) return false; b.on = true; b.c = spot.c; b.y = 0.5; host.sfx(17); }
    else if (MULT[card] || card === SHIELD) { const g = gates.find(g => !g.on); if (!g) return false; g.on = true; g.side = 0; g.c = spot.c; g.r = spot.r; g.w = WIDE[card]; g.m = MULT[card]; g.uses = g.max = card === SHIELD ? 26 : USES[card]; g.t = 0; g.hit = 0; host.sfx(2); }
    else { if (alive(0) >= 9) { bad = 0.35; host.sfx(3); return false; } addThing(0, card === CAN ? 1 : 2, spot.c, spot.r, 2, card === CAN ? 15 : 13); host.sfx(1); }
    energy -= COST[card]; hand[slot] = nextCard; nextCard = -1; nextCard = draw1(); cardT[slot] = 0.35; const nc = hand[slot]; newT[slot] = known >> nc & 1 ? 0 : 5; known |= 1 << nc; usedCard = true; return true;
  }

  // ---------- Eingabe ----------
  const cardAt = (x, y) => { if (y < CARD_T - 24) return -1; for (let i = 0; i < 3; i++) if (x >= CARD_X[i] - 7 && x < CARD_X[i] + CARD_W + 7) return i; return -1; };
  const LIFT = 70;                                  // gezogene Karte liegt über dem Finger, damit man den Platz sieht
  function setAim(x, y) { const gy = gyOf(y); aimY = clamp(gy, -2, R + 6); aimX = gxOf(x, clamp(gy, 0, R)); aimed = true; }
  function touchDown(id, x, y) {
    if (phase === 3) return; const k = cardAt(x, y);
    if (k >= 0) { if (dragId >= 0) return; dragId = id; moved = false; dragX = x; dragY = y; if (sel === k) { sel = -1; dragId = -1; } else { sel = k; host.sfx(0); } return; }
    if (y > CARD_T - 24) return;
    if (sel >= 0 && dragId < 0) { const gy = gyOf(y); if (play(sel, gxOf(x, gy), gy)) sel = -1; return; }
    if (aimId < 0) { aimId = id; setAim(x, y); }
  }
  function touchMove(id, x, y) {
    if (id === dragId) { if (!moved && Math.abs(x - dragX) + Math.abs(y - dragY) > 26) moved = true; if (moved) { dragX = x; dragY = y; } } else if (id === aimId) setAim(x, Math.min(y, CARD_T - 30));
  }
  function touchUp(id, x, y) {
    if (id === aimId) { aimId = -1; return; }
    if (id !== dragId) return; dragId = -1;
    if (moved && sel >= 0) { if (y < CARD_T - 10) { const gy = gyOf(y - LIFT); play(sel, gxOf(x, gy), gy); } sel = -1; }
  }

  // ---------- Ablauf ----------
  function nearestFoe(x, y) { let best = null, d = 1e9; for (const t of things) if (t.on && t.side === 1) { const e = (midX(t) - x) ** 2 + (midY(t) - y) ** 2; if (e < d) { d = e; best = t; } } return best; }
  function fire(t, dt) {
    if (t.kind === 3) { bossAct(t, dt); return; } if (t.drop > 0 || t.side === 1 && frostT > 0) return; t.cd -= dt * (t.side === 0 && turboT > 0 ? 2 : 1); const x = midX(t), y = midY(t); let want = t.ang;
    if (t === core) { want = Math.atan2(aimY - y, aimX - x); }
    else if (t.side === 0) { const f = nearestFoe(x, y); want = f ? Math.atan2(midY(f) - y, midX(f) - x) : Math.PI / 2; }
    else { let tx = MID, ty = 2.5; if (t.seed > 3) { let d = 1e9; for (const o of things) if (o.on && o.side === 0 && o !== core) { const e = Math.abs(midX(o) - x) + Math.abs(midY(o) - y); if (e < d) { d = e; tx = midX(o); ty = midY(o); } } } want = Math.atan2(ty - y, tx - x) + Math.sin(time * 0.8 + t.seed) * (t.kind === 3 ? 0.42 : 0.5); }
    let da = want - t.ang; while (da > Math.PI) da -= 6.2832; while (da < -Math.PI) da += 6.2832; t.ang += clamp(da, -dt * (t === core ? 16 : 5), dt * (t === core ? 16 : 5));
    if (t.cd > 0) return; if (t.kind === 4) { t.cd += 3.4 / (0.9 + levelT * 0.02); lob(t); t.kick = 1; return; } const L = t.n * 0.5 + 0.55, cx = Math.cos(t.ang), sy = Math.sin(t.ang), ramp = 0.9 + levelT * 0.05 + time * 0.016, big = level >= 4 && rnd() < (level - 3) * 0.1 ? 2 : 1, tp = turboT > 0 ? 2 : 1;
    if (t === core) { t.cd += 0.115; shoot(0, x + cx * L, y + sy * L, t.ang + (rnd() - 0.5) * 0.07, 13, tp, 0); }
    else if (t.side === 0) {
      if (t.kind === 1) { t.cd += 0.4; shoot(0, x + cx * L, y + sy * L, t.ang + (rnd() - 0.5) * 0.12, 12, tp, 0); }
      else { t.cd += 1.3; for (let k = -2; k <= 2; k++) shoot(0, x + cx * L, y + sy * L, t.ang + k * 0.2, 11.5, tp, 0); }
    } else {
      const v = 9 + Math.min(4, level * 0.35);
      if (t.kind === 7) { t.cd += 1.3 / ramp; shoot(1, x + cx * L, y + sy * L, t.ang + (rnd() - 0.5) * 0.4, v, 1, 0); }
      else if (t.kind === 2) { t.cd += 1.5 / ramp; const m = level > 3 ? 2 : 1; for (let k = -m; k <= m; k++) shoot(1, x + cx * L, y + sy * L, t.ang + k * 0.2, v, big, 0); }
      else { t.cd += 1 / ((1.2 + 0.58 * level) * ramp); shoot(1, x + cx * L, y + sy * L, t.ang + (rnd() - 0.5) * 0.16, v, big, 0); }
    }
    t.kick = 1;
  }
  // ---------- Bosse ----------
  const bossTier = () => (1 + 0.3 * ((level - 1) / 7 | 0)) * (B.t && B.t.hp < B.t.max * 0.4 ? 1.3 : 1) * (0.8 + level * 0.07 + levelT * 0.012 + time * 0.004 + Math.max(0, levelT - 14) * 0.2);      // ab 14 s wird der Boss wütend: kein endloses Patt
  const mineAt = () => { const l = things.filter(o => o.on && o.side === 0); return l[Math.floor(rnd() * l.length)] || core; };
  /** Freier Platz für den Boss (3×3); eigene Dosen darunter werden beim Landen zerquetscht. */
  function bossSpot(rMin, rMax) {
    for (let k = 0; k < 40; k++) { const c = Math.floor(rnd() * (C - 2)), r = rMin + Math.floor(rnd() * (rMax - rMin + 1)); if (Math.abs(c - B.t.c) + Math.abs(r - B.t.r) < 4) continue; let ok = true; const me = things.indexOf(B.t) + 1;
      for (let y = r; ok && y < r + 3; y++) for (let x = c; x < c + 3; x++) { const o = occ[y * C + x]; if (own[y * C + x] === 2 || o && o !== me && things[o - 1].side === 1) ok = false; } if (ok) return [c, r]; }
    return null;
  }
  function bossLift() { const t = B.t, k = things.indexOf(t) + 1; for (let y = t.r; y < t.r + 3; y++) for (let x = t.c; x < t.c + 3; x++) if (occ[y * C + x] === k) occ[y * C + x] = 0; }
  function bossPut(c, r, rad) {
    const t = B.t, k = things.indexOf(t) + 1; for (const o of things) if (o.on && o.side === 0 && o !== core && o.c < c + 3 && o.c + o.n > c && o.r < r + 3 && o.r + o.n > r) hurt(o, 99, 1);
    t.c = c; t.r = r; t.gx = 0; splash(c + 1.5, r + 1.5, rad, 1); for (let y = r; y < r + 3; y++) for (let x = c; x < c + 3; x++) { occ[y * C + x] = k; own[y * C + x] = 1; }
  }
  const ring = (x, y, n, a0, v, pow) => { for (let k = 0; k < n; k++) { const a = a0 + k * 6.2832 / n; shoot(1, clamp(x + Math.cos(a) * 1.9, 0, C - 0.01), clamp(y + Math.sin(a) * 1.9, 0, R - 0.01), a, v, pow, 0); } };
  function bossAct(t, dt) {
    B.pose += dt; if (t.drop > 0 || frostT > 0) return; const sp = bossTier(), v = 9 + Math.min(4, level * 0.3), x = midX(t), y = midY(t); B.gun -= dt * sp; B.mt = Math.max(0, B.mt - dt);
    const fan = (n, gap, pow) => { const o = mineAt(), a = Math.atan2(midY(o) - y, midX(o) - x); t.ang = a; for (let k = 0; k < n; k++) { const q = a + (k - (n - 1) / 2) * gap; shoot(1, x + Math.cos(q) * 2, y + Math.sin(q) * 2, q, v, pow, 0); } t.kick = 1; };
    if (B.mode === 0) B.cd -= dt * sp;
    if (B.id === BUZZ) {                             // Bienenkönigin: fliegt hin und her, schickt Bienen, die man abschießen kann
      run(t, dt * 1.25); if (B.gun <= 0) { B.gun = 1.15; fan(3, 0.2, 1); }
      if (B.cd <= 0) { B.cd = 4.2; for (let k = 0; k < Math.min(5, 2 + (level / 5 | 0)); k++) { const b = bees.find(b => !b.on); if (!b) break; b.on = true; b.x = clamp(x + (k - 1) * 1.4, 0.5, C - 0.5); b.y = y - 2; b.hp = 2 + (level >> 3); b.seed = rnd() * 6; } host.sfx(23); }
    } else if (B.id === SQUEEZE) {                   // Ketchupritter: markiert eine Bahn und spritzt sie bis nach vorn voll
      if (B.mode === 0 && B.gun <= 0) { B.gun = 1.5; fan(3, 0.24, 1); }
      if (B.mode === 0 && B.cd <= 0) { B.mode = 1; B.mt = 1.15; B.lane = clamp(Math.round(midX(mineAt()) - 1.5), 0, C - 3); host.sfx(18); }
      else if (B.mode === 1 && B.mt <= 0) { B.mode = 2; B.laneY = t.r; host.sfx(22); host.shake(0.3); }
      else if (B.mode === 2) {
        const from = B.laneY; B.laneY -= dt * 24; const shield = gates.find(g => g.on && g.side === 0 && g.m === 0 && g.r + 0.5 <= from && g.r + 0.5 > B.laneY && g.c < B.lane + 3 && g.c + g.w > B.lane); if (shield) { shield.uses -= 9; shield.hit = 1; if (shield.uses <= 0) shield.on = false; B.laneY = shield.r + 0.5; }
        for (let r = Math.max(0, Math.floor(B.laneY)); r <= Math.min(R - 1, Math.floor(from)); r++) for (let c = B.lane; c < B.lane + 3; c++) if (!occ[r * C + c]) capture(r * C + c, 1);
        for (const o of things) if (o.on && o.side === 0 && o.c < B.lane + 3 && o.c + o.n > B.lane && midY(o) <= from && midY(o) > B.laneY) hurt(o, o === core ? 3 : 7, 1); if (phase !== 1) return;
        if (B.laneY <= 0 || shield) { B.mode = 3; B.mt = 0.45; } t.kick = 1;
      } else if (B.mode === 3 && B.mt <= 0) { B.mode = 0; B.cd = 3.4; }
    } else if (B.id === HOCUS) {                     // Hexe im Kessel: zaubert sich weg und verhext Tore
      if (B.gun <= 0) { B.gun = 1.2; fan(4, 0.16, 1); }
      if (B.cd <= 0) { B.cd = 3.6; const q = bossSpot(14, 20); if (q) { drops(px(x, y), py(y) - 40, 22, 1); host.burst(px(x, y), py(y) - 40, foe.ball, 26); bossLift(); bossPut(q[0], q[1], 2.4); host.sfx(20); B.mt = 0.35; }
        const g = gates.filter(g => g.on && g.side === 0 && g.m > 0)[0]; if (g) { g.side = 1; g.hit = 1; for (let c = g.c; c < g.c + g.w; c++) if (!occ[g.r * C + c]) capture(g.r * C + c, 1); host.popup(px(g.c + 2, g.r), py(g.r) - 60, "HEX!", foe.ball); } else ring(midX(t), midY(t), 10, rnd() * 6, v * 0.8, 1); }
    } else if (B.id === TITAN) {                     // Roboter: Panzer zu = unverwundbar, Panzer auf = schweres Geschütz
      if (B.mode === 0 && B.cd <= 0) { B.mode = 1; B.mt = 2.8; B.gun = 0.35; host.sfx(21); } else if (B.mode === 1 && B.mt <= 0) { B.mode = 0; B.cd = 1.9; host.sfx(21); }
      if (B.mode === 1 && B.gun <= 0) { B.gun = 0.5; fan(1, 0, 3 + (level >> 3)); } else if (B.mode === 0 && B.gun <= 0) { B.gun = 0.9; fan(2, 0.5, 1); }
    } else if (B.id === BELLA) {                     // Kaugummi: springt durchs Feld und klebt dabei Ableger ab
      if (B.air > 0) { B.air -= dt; if (B.air <= 0) { B.air = 0; bossPut(B.lane, B.laneY, 2.7); if (phase !== 1) return; host.shake(0.55); host.sfx(9); drops(px(midX(t), midY(t)), py(midY(t)), 26, 1); ring(midX(t), midY(t), 5 + Math.min(7, level >> 1), 0.2, v * 0.75, 1); } return; }
      if (B.gun <= 0) { B.gun = 1; fan(2, 0.3, 1); }
      if (B.cd <= 0) { B.cd = 3.4; const q = bossSpot(12, 19); if (q) { B.ax = x; B.ay = y; B.lane = q[0]; B.laneY = q[1]; bossLift(); B.air = 0.95; host.sfx(18); } }
      if (B.split < 2 && t.hp < t.max * (B.split ? 0.35 : 0.7)) { B.split++; for (const q of [-2.2, 2.2]) { const c = clamp(Math.floor(x + q), 0, C - 1), r = clamp(Math.floor(y), 0, R - 1); if (!occ[r * C + c] && own[r * C + c] !== 2) { splash(c + 0.5, r + 0.5, 1.2, 1); const m = addThing(1, 7, c, r, 1, 5 + level); if (m) m.drop = 0.2; } } host.popup(px(x, y), py(y) - 120, "SPLIT!", foe.ball); }
    } else if (B.id === DRAKE) {                     // Golddrache: Feueratem schwenkt übers Feld; Treffer lassen Münzen regnen (siehe hurt)
      if (B.mode === 0 && B.gun <= 0) { B.gun = 1.6; fan(3, 0.3, 1); }
      if (B.mode === 0 && B.cd <= 0) { B.mode = 1; B.mt = 0.7; B.spin = rnd() < 0.5 ? 1 : -1; host.sfx(24); } else if (B.mode === 1 && B.mt <= 0) { B.mode = 2; B.mt = 2; B.gun = 0; host.sfx(22); }
      else if (B.mode === 2) { t.ang = -Math.PI / 2 + B.spin * (B.mt - 1) * 0.85; t.kick = 1; if (B.gun <= 0) { B.gun = 0.07; const a = t.ang + (rnd() - 0.5) * 0.16; shoot(1, x + Math.cos(a) * 2, y + Math.sin(a) * 2, a, v * 1.15, 1, 0); } if (B.mt <= 0) { B.mode = 0; B.cd = 3; B.gun = 1; } }
    } else {                                        // Nachtkrake: Spiralfeuer und Tintenwolke, die das Feld verdunkelt
      B.spin += dt * 0.9; if (B.gun <= 0) { B.gun = 0.42; for (let k = 0; k < 5; k++) { const a = B.spin + k * 1.2566; if (Math.sin(a) < 0.35) shoot(1, x + Math.cos(a) * 2, y + Math.sin(a) * 2, a, v * 0.8, 1, 0); } t.kick = 0.6; }
      if (B.cd <= 0) { B.cd = 6.5; inkT = 3.6; host.sfx(20); drops(px(x, y), py(y) - 40, 30, 1); }
    }
  }
  function beesFly(dt) {
    for (const b of bees) if (b.on) {
      if (frostT > 0) continue; let o = core, d = 1e9; for (const t of things) if (t.on && t.side === 0) { const e = Math.hypot(midX(t) - b.x, midY(t) - b.y); if (e < d) { d = e; o = t; } } const a = Math.atan2(midY(o) - b.y, midX(o) - b.x) + Math.sin(time * 7 + b.seed) * 0.8;
      b.x = clamp(b.x + Math.cos(a) * 3.6 * dt, 0.3, C - 0.3); b.y = clamp(b.y + Math.sin(a) * 3.6 * dt, 0.3, R - 0.3); if (d < 1.1 + o.n * 0.2) { b.on = false; splash(b.x, b.y, 1.5, 1); drops(px(b.x, b.y), py(b.y) - 20, 8, 1); hurt(o, o === core ? 2 : 5, 1); if (phase !== 1) return; }
    }
  }
  /** Boss besiegt: Rest der Truppe platzt mit, Stufe geschafft. */
  function bossDown(x, y) {
    B.t = null; reserve = 0; inkT = 0; host.sfx(25); for (const b of bees) if (b.on) { b.on = false; host.addScore(5); drops(px(b.x, b.y), py(b.y), 6, 1); } for (const b of lobs) b.on = false;
    for (const t of things) if (t.on && t.side === 1) { t.drop = 0; hurt(t, 9999, 0); }
  }

  /** Mörser: Farbklumpen in hohem Bogen auf eigenes Gebiet; der Einschlag ist vorher markiert. */
  function lob(t) {
    const b = lobs.find(b => !b.on); if (!b) return; const mine = things.filter(o => o.on && o.side === 0), o = mine[Math.floor(rnd() * mine.length)]; b.on = true; b.x0 = midX(t); b.y0 = midY(t); b.t = 1.5;
    b.x = clamp(midX(o) + (rnd() - 0.5) * 3, 1, C - 1); b.y = clamp(midY(o) + (rnd() - 0.2) * 3, 1, R - 1); host.sfx(18);
  }
  function lobLands(b) {
    splash(b.x, b.y, 1.9, 1); host.sfx(9); host.shake(0.25); drops(px(b.x, b.y), py(b.y), 18, 1);
    for (const t of things) if (t.on && t.side === 0 && Math.hypot(midX(t) - b.x, midY(t) - b.y) < 1.5 + t.n / 2) hurt(t, t === core ? 2 : 6, 1);
  }
  /** Läufer rückt feldweise zur Seite; wendet an Rand, Hindernis und Nachbarn. */
  function run(t, dt) {
    t.gx -= Math.sign(t.gx) * Math.min(Math.abs(t.gx), dt * 3); if (t.drop > 0 || frostT > 0 || (t.mv -= dt) > 0) return; t.mv = 0.36; const k = things.indexOf(t) + 1, c = t.dir > 0 ? t.c + t.n : t.c - 1; let ok = c >= 0 && c < C;
    for (let y = t.r; ok && y < t.r + t.n; y++) if (occ[y * C + c] || own[y * C + c] === 2) ok = false; if (!ok) { t.dir = -t.dir; return; }
    const old = t.dir > 0 ? t.c : t.c + t.n - 1; for (let y = t.r; y < t.r + t.n; y++) { occ[y * C + old] = 0; occ[y * C + c] = k; own[y * C + c] = 1; } t.c += t.dir; t.gx = -t.dir;
  }
  function openCrate() {
    const X = px(crate.x, crate.y), Y = py(crate.y) - 60, k = Math.floor(rnd() * 5); crate.on = false; host.addScore(25); host.sfx(19); host.burst(X, Y, YELLOW, 40); let txt = "";
    if (k === 0) { energy = Math.min(E_MAX, energy + 5); txt = "+5"; } else if (k === 1) { core.hp = Math.min(core.max, core.hp + 7); txt = "REPAIR +7"; } else if (k === 2) { turboT = 6; txt = "TURBO!"; }
    else if (k === 3) { splash(crate.x, crate.y, 4.5, 0); txt = "SPLASH!"; host.shake(0.4); } else { for (let a = 0; a < 28; a++) shoot(0, clamp(crate.x, 0.2, C - 0.2), crate.y, a * 0.2244, 12, 2, 0); txt = "FIREWORK!"; }
    host.popup(X, Y - 20, txt, YELLOW);
  }
  function hurt(t, d, from) {
    if (!t.on || t.drop > 0.3) return;
    if (t.kind === 3 && t.side === 1) {
      if (B.air > 0) return; if (B.id === TITAN && B.mode === 0) { t.hurt = 0.35; if (time - lastHit > 0.12) { lastHit = time; host.sfx(21); } if (d < 10) return; d *= 0.4; }   // Panzer zu
      if (B.id === DRAKE) { host.addScore(2); if (rnd() < 0.4) drops(px(midX(t), midY(t)), py(midY(t)) - 60, 1, 1); }
    }
    t.hp -= d; t.hurt = 1;
    if (t === core) { danger = Math.min(1, danger + 0.25 * d); if (time - lastHit > 0.14) { lastHit = time; host.sfx(8); host.shake(0.22); } if (t.hp <= 0 && phase !== 3) { t.hp = 0; phase = 3; phaseT = 0; sel = dragId = aimId = -1; host.sfx(10); host.shake(1); drops(px(MID, 2.5), py(2.5), 40, 0); } return; }
    if (t.hp > 0) { if (t.side === 1 && time - lastHit > 0.09) { lastHit = time; host.sfx(4); } return; }
    const x = midX(t), y = midY(t), sx = px(x, y), sy = py(y); freeThing(t); splash(x, y, t.kind === 3 ? 4.2 : 2.6, from); drops(sx, sy - 30, 26, t.side);
    if (t.side === 1) {
      if (t.kind === 6) for (const q of [-1.3, 1.3]) { const c = clamp(Math.floor(x + q - 0.5), 0, C - 1), r = Math.floor(y); if (!occ[r * C + c] && own[r * C + c] !== 2) { splash(c + 0.5, r + 0.5, 1.2, 1); const m = addThing(1, 7, c, r, 1, 4 + level); if (m) m.drop = 0.2; } }
      combo = comboT > 0 ? combo + 1 : 1; comboT = 2.2; if (combo > 1) { host.addScore(20 * combo); host.popup(W / 2, 480, "COMBO ×" + combo, WHITE); }
      const boss = t.kind === 3, pts = boss ? 60 + 30 * level : t.kind === 7 ? 10 : 20 + 10 * level; kills++; host.addScore(pts); host.popup(sx, sy - 50, "+" + pts, YELLOW); host.sfx(5); host.shake(boss ? 0.6 : 0.3); host.burst(sx, sy - 30, foe.a, boss ? 60 : 26); energy = Math.min(E_MAX, energy + (boss ? 4 : t.kind === 7 ? 0.5 : 1.5)); if (boss) bossDown(x, y);
    } else { host.sfx(11); host.shake(0.35); host.burst(sx, sy - 30, ME.a, 24); }
  }
  function blast(b) {
    const x = b.x, y = b.y; splash(x, y, 3.3, 0); host.sfx(9); host.shake(0.45); host.burst(px(x, y), py(y), ME.ball, 36); drops(px(x, y), py(y), 24, 0);
    for (let i = bn - 1; i >= 0; i--) if (bs[i] === 1 && (bx[i] - x) ** 2 + (by[i] - y) ** 2 < 12) dropBall(i);
    for (const t of things) if (t.on && t.side === 1 && (midX(t) - x) ** 2 + (midY(t) - y) ** 2 < (3 + t.n / 2) ** 2) hurt(t, 13, 0);
  }

  function balls(dt) {
    tick++;
    for (let i = bn - 1; i >= 0; i--) {
      if (i >= bn) continue; const s = bs[i], y0 = by[i]; let x = bx[i] + vx[i] * dt, y = y0 + vy[i] * dt; life[i] -= dt;
      if (life[i] <= 0) { dropBall(i); continue; }
      if (x < 0) { x = -x; vx[i] = -vx[i]; } else if (x >= C) { x = 2 * C - x - 0.001; vx[i] = -vx[i]; }
      if (y < 0) { y = -y; vy[i] = -vy[i]; } else if (y >= R) { y = 2 * R - y - 0.001; vy[i] = -vy[i]; }
      x = clamp(x, 0, C - 0.001); y = clamp(y, 0, R - 0.001);
      if (own[cellOf(x, y)] === 2) { const cx = bx[i] | 0, cy = y0 | 0; let turned = false; if ((x | 0) !== cx && (own[cy * C + (x | 0)] === 2 || (y | 0) === cy)) { vx[i] = -vx[i]; turned = true; } if ((y | 0) !== cy && (own[(y | 0) * C + cx] === 2 || !turned)) { vy[i] = -vy[i]; turned = true; } if (!turned) vy[i] = -vy[i]; x = bx[i]; y = y0; if (own[cellOf(x, y)] === 2) { dropBall(i); continue; } }
      if (field === 4 && y > 8.5 && y < 15.5) { const v = Math.hypot(vx[i], vy[i]); vx[i] += windDir * 11 * dt; const w = v / Math.hypot(vx[i], vy[i]); vx[i] *= w; vy[i] *= w; }
      else if (field === 2) for (let k = 0; k < 5; k++) { const b = bumpers[k]; if (!b.on) continue; const dx = x - b.x, dy = y - b.y, d = Math.hypot(dx, dy); if (d < 0.95) { const nx = dx / (d || 1), ny = dy / (d || 1), dot = vx[i] * nx + vy[i] * ny; if (dot < 0) { vx[i] -= 2 * dot * nx; vy[i] -= 2 * dot * ny; b.hit = 1; if (!(mask[i] >> (16 + k) & 1)) { mask[i] |= 1 << (16 + k); if (s === 0) shoot(0, x, y, Math.atan2(vy[i], vx[i]) + 0.5, 12, pw[i], mask[i]); } if (s === 0 && time - lastPlink > 0.12) { lastPlink = time; host.sfx(6); } } } }
      else if (field === 5 && !(mask[i] >> 22 & 1)) for (let k = 0; k < 2; k++) if ((x - portals[k].x) ** 2 + (y - portals[k].y) ** 2 < 0.85) { x = portals[1 - k].x; y = portals[1 - k].y; mask[i] |= 1 << 22; break; }
      if (s === 0 && B.id === BUZZ && B.t) { let hit = false; for (const b of bees) if (b.on && (b.x - x) ** 2 + (b.y - y) ** 2 < 0.6) { hit = true; if ((b.hp -= pw[i]) <= 0) { b.on = false; host.addScore(10); drops(px(b.x, b.y), py(b.y) - 20, 8, 1); host.sfx(4); } break; } if (hit) { dropBall(i); continue; } }
      bx[i] = x; by[i] = y; if (s === 0 && crate.on && (x - crate.x) ** 2 + (y - crate.y) ** 2 < 1.1) { crate.hit = 1; crate.hp -= pw[i]; dropBall(i); if (crate.hp <= 0) openCrate(); continue; }
      const at = cellOf(x, y), o = occ[at];
      if (o) { const t = things[o - 1]; if (t.side !== s) { drops(px(x, y), py(y) - 14, 2, s); const p = pw[i]; dropBall(i); hurt(t, p, s); continue; } }
      // Kugel gegen Kugel: im selben Feld heben sie sich auf
      if (markT[at] >= tick - 1 && mark[at] < bn && mark[at] !== i) { const j = mark[at]; if (bs[j] !== s && cellOf(bx[j], by[j]) === at) { const a = pw[i], b = pw[j]; drops(px(x, y), py(y) - 10, 2, s); if (a > b) { pw[i] = a - b; pw[j] = 0; } else { pw[j] = b - a; pw[i] = 0; } if (pw[j] === 0) { life[j] = 0; markT[at] = -9; } if (pw[i] === 0) { dropBall(i); continue; } } }
      mark[at] = i; markT[at] = tick;
      if (own[at] !== s) { capture(at, s); if (time - lastPlop > 0.11) { lastPlop = time; if (s === 0) host.sfx(13); } if (--pw[i] <= 0) { dropBall(i); continue; } }
      for (let k = 0; k < gates.length; k++) {
        const g = gates[k]; if (!g.on || x < g.c || x >= g.c + g.w) continue; const line = g.r + 0.5;
        if (g.m === 0) { if (g.side !== s && (y0 > line) !== (y > line)) { g.uses -= pw[i]; g.hit = 1; drops(px(x, y), py(y) - 20, 2, s); dropBall(i); if (g.uses <= 0) { g.on = false; drops(px(g.c + 2.5, g.r), py(g.r) - 20, 14, g.side); } break; } continue; }
        if (g.side !== s || (mask[i] >> k & 1)) continue;
        if (s === 0 ? !(y0 < line && y >= line) : !(y0 > line && y <= line)) continue;
        mask[i] |= 1 << k; g.uses--; g.hit = 1; const v = Math.hypot(vx[i], vy[i]), a = Math.atan2(vy[i], vx[i]);
        for (let q = 1; q < g.m; q++) { const off = (q & 1 ? 1 : -1) * ((q + 1) >> 1) * 0.11; if (!shoot(s, x, y, a + off, v, pw[i], mask[i]) && pw[i] < 9) pw[i]++; }
        if (s === 0 && time - lastPlink > 0.12) { lastPlink = time; host.sfx(6); }
        if (g.uses <= 0) { g.on = false; drops(px(g.c + 2, g.r + 0.5), py(g.r + 0.5) - 20, 10, s); }
      }
    }
  }
  function foePlan(dt) {
    foeCd -= dt; foeGateCd -= dt;
    if (foeCd <= 0) {
      foeCd = Math.max(2.2, 4.6 - level * 0.25);
      // Nachschub fällt vom Himmel und bringt seinen Farbklecks mit, auch mitten in eigenes Gebiet der hinteren Hälfte
      if (reserve > 0) for (let k = 0; k < 40; k++) { const c = Math.floor(rnd() * (C - 1)), r = 13 + Math.floor(rnd() * 9); let ok = r + 2 <= R; for (let y = r - 1; ok && y < Math.min(R, r + 3); y++) for (let x = Math.max(0, c - 1); x < Math.min(C, c + 3); x++) if (occ[y * C + x] || own[y * C + x] === 2) ok = false; for (const b of bumpers) if (b.on && Math.hypot(b.x - c - 1, b.y - r - 1) < 2.1) ok = false; for (const b of portals) if (b.on && Math.hypot(b.x - c - 1, b.y - r - 1) < 2) ok = false; if (!ok) continue; splash(c + 1, r + 1, 3, 1); addThing(1, pickFoe(), c, r, 2, foeHp()); drops(px(c + 1, r + 1), py(r + 1), 16, 1); reserve--; break; }
    }
    if (level >= 2 && foeGateCd <= 0) {
      foeGateCd = Math.max(4, 10 - level * 0.5);
      const list = things.filter(t => t.on && t.side === 1); if (!list.length) return; const t = list[Math.floor(rnd() * list.length)], c = clamp(Math.round(midX(t) - GATE_W / 2), 0, C - GATE_W), r = t.r - 2; let ok = r > 4;
      for (let x = c; ok && x < c + GATE_W; x++) ok = own[r * C + x] === 1 && !occ[r * C + x]; for (const g of gates) if (g.on && g.side === 1 && Math.abs(g.r - r) < 2 && Math.abs(g.c - c) < GATE_W) ok = false;
      const g = gates.find(g => !g.on); if (ok && g) { g.on = true; g.side = 1; g.w = GATE_W; g.c = c; g.r = r; g.m = level >= 5 && rnd() < 0.5 ? 3 : 2; g.uses = g.max = 18 + 3 * level; g.t = 0; g.hit = 0; }
    }
  }

  function update(dt) {
    dt *= PACE;
    time += dt; phaseT += dt; bad = Math.max(0, bad - dt); danger = Math.max(0, danger - dt * 0.35);
    for (let i = 0; i < N; i++) if (pop[i] > 0) pop[i] -= dt;
    for (let i = 0; i < PN; i++) if (qt[i] > 0) { qt[i] -= dt; qx[i] += qu[i] * dt; qy[i] += qv[i] * dt; qv[i] += 720 * dt; }
    for (let i = 0; i < 3; i++) { cardT[i] = Math.max(0, cardT[i] - dt); newT[i] = Math.max(0, newT[i] - dt); }
    frostT = Math.max(0, frostT - dt); turboT = Math.max(0, turboT - dt); comboT = Math.max(0, comboT - dt); for (const b of bumpers) b.hit = Math.max(0, b.hit - dt * 5); crate.hit = Math.max(0, crate.hit - dt * 6);
    for (const t of things) if (t.on) { t.kick = Math.max(0, t.kick - dt * 7); t.hurt = Math.max(0, t.hurt - dt * 6); if (t.drop > 0) { t.drop -= dt; if (t.drop <= 0) { t.drop = 0; host.shake(0.12); } } }
    for (const g of gates) if (g.on) { g.t += dt; g.hit = Math.max(0, g.hit - dt * 5); }
    if (phase === 3) {
      const rows = Math.floor(phaseT * 20); for (let r = 0; r < Math.min(R, rows); r++) for (let c = 0; c < C; c++) capture(r * C + c, 1); balls(dt * 0.4);
      if (phaseT > 1.2 && !overSent) { overSent = true; host.gameOver(); } return;
    }
    if (energy < E_MAX) { energy = Math.min(E_MAX, energy + dt * 1.15); if (energy >= E_MAX) host.sfx(14); }
    for (const b of bombs) if (b.on && (b.t -= dt) <= 0) { b.on = false; blast(b); if (phase === 3) return; }
    if (phase === 0) {
      while (floodRow > HOME && floodRow > R - phaseT * 52) { floodRow--; for (let c = 0; c < C; c++) if (!occ[floodRow * C + c] && own[floodRow * C + c] === 0) { own[floodRow * C + c] = 1; pop[floodRow * C + c] = 0.28; } }
      if (phaseT > 0.5) { phase = 1; phaseT = 0; dropFoes(); } return;
    }
    if (phase === 2) {
      const r = Math.floor(phaseT * 44); for (let q = 0; q < Math.min(R, r); q++) for (let c = 0; c < C; c++) capture(q * C + c, 0); balls(dt);
      if (phaseT > 0.75) startLevel(level + 1); return;
    }
    levelT += dt; foePlan(dt);
    for (const b of lobs) if (b.on && (b.t -= dt) <= 0) { b.on = false; lobLands(b); if (phase !== 1) return; }
    for (const b of rollers) if (b.on) {               // Walze: drei Spuren breit bis zum hinteren Rand
      const r0 = Math.floor(b.y); b.y += dt * 13; for (let r = r0; r <= Math.min(R - 1, Math.floor(b.y)); r++) for (let c = b.c; c < b.c + 3; c++) if (!occ[r * C + c]) capture(r * C + c, 0);
      for (let i = bn - 1; i >= 0; i--) if (bs[i] === 1 && bx[i] >= b.c && bx[i] < b.c + 3 && Math.abs(by[i] - b.y) < 1) dropBall(i);
      for (const t of things) if (t.on && t.side === 1 && t.c < b.c + 3 && t.c + t.n > b.c && b.y >= t.r && b.y - dt * 13 < t.r) hurt(t, 12, 0); if (b.y >= R) b.on = false;
    }
    if (crate.on) { crate.x += crate.v * dt; if (crate.x < -1.5 || crate.x > C + 1.5) crate.on = false; } else if ((crateCd -= dt) <= 0) { crateCd = 9; crate.on = true; crate.v = rnd() < 0.5 ? 1.9 : -1.9; crate.x = crate.v > 0 ? -1.2 : C + 1.2; crate.y = 9 + rnd() * 6; crate.hp = 5 + level; crate.hit = 0; }
    beesFly(dt); if (phase !== 1) return; inkT = Math.max(0, inkT - dt);
    for (const t of things) if (t.on && t.kind === 5) run(t, dt);
    for (const t of things) if (t.on) { fire(t, dt); if (phase !== 1) return; if (t.side === 0 && t !== core && t.drop <= 0 && (t.hp -= dt * 0.45) <= 0) { drops(px(midX(t), midY(t)), py(midY(t)), 8, 0); freeThing(t); } }
    balls(dt); if (phase !== 1) return;
    for (const g of gates) if (g.on) { let n = 0; for (let x = g.c; x < g.c + g.w; x++) if (own[g.r * C + x] === g.side) n++; if (n <= 1) { g.on = false; drops(px(g.c + 2, g.r + 0.5), py(g.r + 0.5) - 20, 10, g.side); } }
    if (!alive(1) && reserve > 0 && foeCd > 0.5) foeCd = 0.5;
    if (!alive(1) && reserve <= 0) {
      phase = 2; phaseT = 0; const bonus = 75 * level + Math.max(0, Math.round((18 - levelT) * 8)); host.addScore(bonus); host.popup(W / 2, 640, "CLEAR! +" + bonus, YELLOW); host.sfx(7); core.hp = Math.min(core.max, core.hp + 4); energy = Math.min(E_MAX, energy + 2);
      for (let i = bn - 1; i >= 0; i--) if (bs[i] === 1) dropBall(i); for (const g of gates) if (g.side === 1) g.on = false;
    }
  }

  // ---------- Zeichnen ----------
  const cornerX = new Float32Array((C + 1) * (R + 1)), rowY = new Float32Array(R + 1), rowS = new Float32Array(R + 1);
  for (let r = 0; r <= R; r++) { rowY[r] = py(r); rowS[r] = scaleAt(r); for (let c = 0; c <= C; c++) cornerX[r * (C + 1) + c] = px(c, r); }
  const HAS_OC = typeof OffscreenCanvas !== "undefined"; let backdrop = null, sprites = null;

  function paintBackdrop(x) {
    const g = x.createLinearGradient(0, 0, 0, 1600); g.addColorStop(0, "#3a1d5c"); g.addColorStop(0.55, "#28143f"); g.addColorStop(1, "#1a0c2b"); x.fillStyle = g; x.fillRect(0, 0, 720, 1600);
    let s = 7; const q = () => (s = (s * 16807) % 2147483647) / 2147483647, cols = ["#ff62b1", "#f7c91c", "#14c9bb", "#9160f4", "#f0583c"];
    for (let k = 0; k < 22; k++) {                 // Farbkleckse auf dem Ateliertisch
      const cx = q() < 0.5 ? q() * 130 : 590 + q() * 130, cy = q() * 1600, r = 14 + q() * 40; x.globalAlpha = 0.16; x.fillStyle = cols[k % 5]; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill();
      for (let j = 0; j < 6; j++) { const a = q() * 6.28, d = r * (1 + q() * 0.7), e = r * (0.12 + q() * 0.22); x.beginPath(); x.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, e, 0, 6.2832); x.fill(); }
    }
    x.globalAlpha = 1;
    // Rahmen (Leinwand auf Holz)
    const quad = (m, b, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(px(-m, -m), py(-m) + b); x.lineTo(px(C + m, -m), py(-m) + b); x.lineTo(px(C + m, R + m), py(R + m)); x.lineTo(px(-m, R + m), py(R + m)); x.closePath(); x.fill(); };
    quad(0.42, 26, "#a7774a"); quad(0.42, 0, "#f3e7d3"); quad(0.12, 0, "#1a1029");
  }
  function ballSprite(col, side) {
    const o = new OffscreenCanvas(40, 40), x = o.getContext("2d"), g = x.createRadialGradient(15, 13, 2, 20, 20, 19); g.addColorStop(0, "#ffffff"); g.addColorStop(0.35, col); g.addColorStop(1, side); x.fillStyle = g; x.beginPath(); x.arc(20, 20, 18, 0, 6.2832); x.fill(); return o;
  }
  function rr(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
  function label(x, s, cx, y, size, col, edge) { x.font = font(size); x.textAlign = "center"; if (edge) { x.lineJoin = "round"; x.strokeStyle = edge; x.lineWidth = size * 0.22; x.strokeText(s, cx, y); } x.fillStyle = col; x.fillText(s, cx, y); }

  function tiles(x) {
    const p = [ME, foe], g = 0.045;
    for (let side = 0; side < 2; side++) for (let sh = 0; sh < 2; sh++) {
      x.beginPath(); let any = false;
      for (let r = 0; r < R; r++) {
        const y0 = rowY[r] - (rowY[r] - rowY[r + 1]) * g, y1 = rowY[r + 1] + (rowY[r] - rowY[r + 1]) * g, a = CW * rowS[r] * g, b = r * (C + 1);
        for (let c = (r + sh) & 1; c < C; c += 2) { const i = r * C + c; if (own[i] !== side || pop[i] > 0) continue; any = true; x.moveTo(cornerX[b + c] + a, y0); x.lineTo(cornerX[b + c + 1] - a, y0); x.lineTo(cornerX[b + C + 1 + c + 1] - a, y1); x.lineTo(cornerX[b + C + 1 + c] + a, y1); x.closePath(); }
      }
      if (any) { x.fillStyle = sh ? p[side].b : p[side].a; x.fill(); }
    }
    // Gerade umgefärbte Felder springen als Würfel hoch
    for (let r = R - 1; r >= 0; r--) for (let side = 0; side < 2; side++) {
      let any = false; const b = r * (C + 1), u = CW * rowS[r];
      for (let pass = 0; pass < 2; pass++) {
        if (pass && !any) break; x.beginPath();
        for (let c = 0; c < C; c++) {
          const i = r * C + c; if (pop[i] <= 0 || own[i] !== side) continue; any = true; const h = Math.sin(clamp(pop[i] / 0.28, 0, 1) * Math.PI) * u * 0.62, l = cornerX[b + c] + 1, q = cornerX[b + c + 1] - 1;
          if (pass === 0) { x.moveTo(l, rowY[r]); x.lineTo(q, rowY[r]); x.lineTo(q, rowY[r] - h); x.lineTo(l, rowY[r] - h); x.closePath(); }
          else { x.moveTo(l, rowY[r] - h); x.lineTo(q, rowY[r] - h); x.lineTo(cornerX[b + C + 2 + c] - 1, rowY[r + 1] - h); x.lineTo(cornerX[b + C + 1 + c] + 1, rowY[r + 1] - h); x.closePath(); }
        }
        if (any) { x.fillStyle = pass ? p[side].ball : p[side].side; x.fill(); }
      }
    }
  }
  function drawBalls(x) {
    const q = host.quality === undefined ? 2 : host.quality;
    if (HAS_OC && !sprites) sprites = [ballSprite(ME.ball, ME.a), ballSprite(foe.ball, foe.a)];
    for (let s = 0; s < 2; s++) {
      const p = s ? foe : ME;
      if (q > 0) { x.beginPath(); for (let i = 0; i < bn; i++) if (bs[i] === s) { const k = scaleAt(by[i]), y = py(by[i]) - 13 * k; x.moveTo(px(bx[i], by[i]), y); const gy = by[i] - vy[i] * 0.075, gx = bx[i] - vx[i] * 0.075; x.lineTo(px(gx, gy), py(gy) - 13 * k); } x.strokeStyle = p.ball; x.globalAlpha = 0.34; x.lineWidth = 11; x.lineCap = "round"; x.stroke(); x.globalAlpha = 1; }
      if (HAS_OC) { for (let i = 0; i < bn; i++) if (bs[i] === s) { const k = scaleAt(by[i]), d = (17 + Math.min(12, (pw[i] - 1) * 3)) * k; x.drawImage(sprites[s], px(bx[i], by[i]) - d / 2, py(by[i]) - 13 * k - d / 2, d, d); } }
      else { x.beginPath(); for (let i = 0; i < bn; i++) if (bs[i] === s) { const k = scaleAt(by[i]), X = px(bx[i], by[i]), Y = py(by[i]) - 13 * k, d = (8.5 + Math.min(6, (pw[i] - 1) * 1.5)) * k; x.moveTo(X + d, Y); x.arc(X, Y, d, 0, 6.2832); } x.fillStyle = p.ball; x.fill(); x.strokeStyle = p.a; x.lineWidth = 2; x.stroke(); }
    }
  }
  /** Farbdose: (x, y) = Mitte des Bodens, w = Breite; dx/dy = Schussrichtung im Bild. kind 0 Eimer, 1 Dose, 2 Sprüher, 3 Chef */
  function can(c, x, y, w, kind, p, dx, dy, kick, hurtK, face, blink) {
    const h = w * (kind === 0 ? 0.74 : 0.98), e = w * 0.17, hw = w / 2, top = y - h, back = dy < 0, bw = kind === 2 ? w * 0.2 : w * 0.34, len = w * 0.82 - kick * w * 0.16, ox = x, oy = y - h * 0.6;
    c.fillStyle = "rgba(10,4,20,0.35)"; c.beginPath(); c.ellipse(x + w * 0.08, y + e * 0.35, hw * 1.2, e * 1.25, 0, 0, 6.2832); c.fill();
    const barrel = () => {
      if (kind === 2) { const a = Math.atan2(dy, dx); for (const q of [-0.52, 0.52, 0]) pipe(Math.cos(a + q), Math.sin(a + q)); } else pipe(dx, dy);
    };
    const pipe = (dx, dy) => {
      c.lineCap = "butt"; c.strokeStyle = p.dark; c.lineWidth = bw + w * 0.07; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + dx * len, oy + dy * len); c.stroke();
      c.strokeStyle = p.side; c.lineWidth = bw; c.beginPath(); c.moveTo(ox, oy); c.lineTo(ox + dx * (len - w * 0.03), oy + dy * (len - w * 0.03)); c.stroke();
      c.strokeStyle = WHITE; c.lineWidth = bw * 1.22; c.beginPath(); c.moveTo(ox + dx * (len - w * 0.17), oy + dy * (len - w * 0.17)); c.lineTo(ox + dx * len, oy + dy * len); c.stroke();
      c.fillStyle = p.ball; c.beginPath(); c.arc(ox + dx * len, oy + dy * len, bw * (0.34 + kick * 0.2), 0, 6.2832); c.fill();
    };
    if (back) barrel();
    const body = (l, t, r, b) => { c.beginPath(); c.moveTo(l, t); c.lineTo(l, b); c.ellipse((l + r) / 2, b, (r - l) / 2, e, 0, Math.PI, 0, true); c.lineTo(r, t); c.closePath(); };
    body(x - hw, top, x + hw, y); c.fillStyle = "#dfe5ef"; c.fill();
    c.fillStyle = "rgba(60,50,90,0.28)"; c.beginPath(); c.moveTo(x + hw * 0.45, top); c.lineTo(x + hw * 0.45, y + e * 0.88); c.quadraticCurveTo(x + hw, y + e * 0.55, x + hw, y); c.lineTo(x + hw, top); c.closePath(); c.fill();
    // Etikett in der Farbe der Partei
    c.fillStyle = p.a; c.beginPath(); c.moveTo(x - hw, top + h * 0.34); c.ellipse(x, top + h * 0.34, hw, e, 0, Math.PI, 0, true); c.lineTo(x + hw, y - h * 0.1); c.ellipse(x, y - h * 0.1, hw, e, 0, 0, Math.PI, false); c.closePath(); c.fill();
    // Rand, Farbe, Tropfen
    c.fillStyle = "#b9c2d3"; c.beginPath(); c.ellipse(x, top, hw * 1.07, e * 1.12, 0, 0, 6.2832); c.fill(); c.fillStyle = p.ball; c.beginPath(); c.ellipse(x, top, hw * 0.9, e * 0.86, 0, 0, 6.2832); c.fill();
    c.fillStyle = p.ball; for (let k = 0; k < 3; k++) { const X = x + hw * (-0.62 + k * 0.52), Y = top + e * (k === 1 ? 1 : 0.72), l = h * (k === 0 ? 0.2 : k === 1 ? 0.13 : 0.26), z = w * 0.055; c.beginPath(); c.moveTo(X - z, Y - z); c.lineTo(X + z, Y - z); c.lineTo(X + z, Y + l); c.arc(X, Y + l, z, 0, Math.PI); c.closePath(); c.fill(); }
    if (kind === 0) { c.strokeStyle = "#8d97ab"; c.lineWidth = w * 0.045; c.beginPath(); c.ellipse(x, top + e * 0.2, hw * 1.12, h * 0.62, 0, Math.PI * 0.06, Math.PI * 0.94); c.stroke(); }
    if (kind === 5) for (const q of [-0.6, 0.6]) { c.fillStyle = INK; c.beginPath(); c.arc(x + hw * q, y + e * 1.05, w * 0.17, 0, 6.2832); c.fill(); c.fillStyle = p.ball; c.beginPath(); c.arc(x + hw * q, y + e * 1.05, w * 0.07, 0, 6.2832); c.fill(); }
    if (kind === 6) { c.strokeStyle = INK; c.lineWidth = w * 0.05; c.lineJoin = "miter"; c.beginPath(); c.moveTo(x, top + e); for (let k = 1; k < 6; k++) c.lineTo(x + (k & 1 ? 0.07 : -0.07) * w, top + e + (h - e * 0.4) * k / 5); c.stroke(); }
    if (kind === 4) { const q = w * 0.27; c.fillStyle = p.dark; c.beginPath(); c.moveTo(x - q, top - h * 0.36); c.lineTo(x + q, top - h * 0.36); c.lineTo(x + q * 0.86, top + e * 0.4); c.lineTo(x - q * 0.86, top + e * 0.4); c.closePath(); c.fill(); c.fillStyle = WHITE; c.beginPath(); c.ellipse(x, top - h * 0.36, q * 1.12, e * 0.6, 0, 0, 6.2832); c.fill(); c.fillStyle = kick > 0.3 ? p.ball : p.side; c.beginPath(); c.ellipse(x, top - h * 0.36, q * 0.8, e * 0.4, 0, 0, 6.2832); c.fill(); }
    else if (!back) barrel();
    // Gesicht
    const ey = y - h * (back ? 0.32 : 0.36) - (back ? 0 : h * 0.1), ex = hw * 0.42, er = w * 0.125;
    if (face === 1) {
      c.fillStyle = WHITE; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * ex, ey, er, 0, 6.2832); c.fill(); }
      c.fillStyle = INK; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * ex + dx * er * 0.35, ey + dy * er * 0.35, er * 0.5, 0, 6.2832); c.fill(); }
      c.strokeStyle = INK; c.lineWidth = w * 0.06; c.lineCap = "round"; c.beginPath(); c.moveTo(x - ex - er, ey - er * 1.5); c.lineTo(x - ex + er * 0.9, ey - er * 0.7); c.moveTo(x + ex + er, ey - er * 1.5); c.lineTo(x + ex - er * 0.9, ey - er * 0.7); c.stroke();
    } else if (face === 2) {
      c.strokeStyle = INK; c.lineWidth = w * 0.055; c.lineCap = "round"; if (blink) { c.beginPath(); for (const s of [-1, 1]) { c.moveTo(x + s * ex - er * 0.7, ey); c.lineTo(x + s * ex + er * 0.7, ey); } c.stroke(); } else { c.fillStyle = INK; for (const s of [-1, 1]) { c.beginPath(); c.arc(x + s * ex, ey, er * 0.55, 0, 6.2832); c.fill(); } }
      c.beginPath(); c.arc(x, ey + er * 0.35, er * 0.9, 0.35, Math.PI - 0.35); c.stroke();
    }
    if (hurtK > 0) { c.globalAlpha = 0.6 * hurtK; body(x - hw, top, x + hw, y); c.fillStyle = WHITE; c.fill(); c.globalAlpha = 1; }
  }
  function drawThing(x, t) {
    const gx = midX(t), gy = t.r + t.n * 0.36, s = scaleAt(gy), X = px(gx, gy), u = CW * s, w = u * t.n * 0.86, drop = t.drop > 0 ? (t.drop / 0.45) ** 2 * 260 : 0, a = t.ang; let dx = Math.cos(a), dy = -Math.sin(a) * 0.98; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    if (t.kind === 3) { bossView(x, t, X, py(gy) - drop, u * 3.45, dx, dy); return; }
    const p = t.side ? foe : ME, Y = py(gy) - drop; can(x, X, Y, w, t.kind, p, dx, dy, t.kick, t.hurt, t.side ? 1 : 2, (time + t.seed) % 3.4 < 0.12);
    if (t.side === 1 && frostT > 0 && drop === 0) { x.globalAlpha = Math.min(0.62, frostT); x.fillStyle = "#c4f3ff"; rr(x, X - w * 0.6, Y - w * 1.12, w * 1.2, w * 1.3, w * 0.2); x.fill(); x.globalAlpha = Math.min(1, frostT); x.strokeStyle = WHITE; x.lineWidth = 3; x.stroke(); x.globalAlpha = 1; }
    if (t.kind === 0) { const f = t.hp / t.max; bar(x, X, py(t.r) + 12, u * 3, f, f > 0.35 ? ME.ball : RED); label(x, String(Math.ceil(t.hp)), X, py(t.r) + 21, 26, WHITE, INK); }
    else if (t.hp < t.max) bar(x, X, Y - w * (t.kind === 4 ? 1.55 : 1.32), w * 0.95, t.hp / t.max, p.ball);
  }
  /** Boss an seinen Platz setzen: Sprungbogen, Eis, Trefferblitz. Gezeichnet wird in Einheiten von 1/100 Breite, Nullpunkt = Bodenmitte. */
  function bossView(x, t, X, Y, w, dx, dy) {
    let S = 1, sq = 1; if (B.air > 0) { const f = 1 - B.air / 0.95, gx = B.ax + (B.lane + 1.5 - B.ax) * f, gy = B.ay - 0.4 + (B.laneY + 1.1 - B.ay + 0.4) * f; S = scaleAt(gy) / scaleAt(t.r + 1.08); X = px(gx, gy); Y = py(gy); x.fillStyle = "rgba(10,4,20,0.4)"; x.beginPath(); x.ellipse(X, Y, w * S * 0.4, w * S * 0.2, 0, 0, 6.2832); x.fill(); Y -= Math.sin(f * Math.PI) * 170; sq = 1.12; }
    x.save(); x.translate(X + (t.hurt > 0.5 ? Math.sin(time * 90) * 3 : 0), Y); x.scale(w * S / 100 / Math.sqrt(sq), w * S / 100 * sq); x.lineJoin = "round"; x.lineCap = "round"; if (HOCUS === B.id && B.mt > 0) x.scale(1 - B.mt * 1.6, 1 + B.mt); drawBoss(x, B.id, foe, B.pose, dx, dy, t.kick, B.mode, B.mt, t.hp / t.max);
    if (t.hurt > 0) { x.globalAlpha = 0.42 * t.hurt; x.fillStyle = WHITE; x.beginPath(); x.ellipse(0, -50, 44, 48, 0, 0, 6.2832); x.fill(); x.globalAlpha = 1; }
    if (frostT > 0) { x.globalAlpha = Math.min(0.55, frostT); x.fillStyle = "#c4f3ff"; rr(x, -58, -118, 116, 126, 18); x.fill(); x.globalAlpha = Math.min(1, frostT); x.strokeStyle = WHITE; x.lineWidth = 3; x.stroke(); x.globalAlpha = 1; }
    x.restore();
  }
  function drawBoss(c, id, p, T, dx, dy, kick, mode, mt, hp) {
    const el = (x, y, a, b, col, line, rot) => { c.beginPath(); c.ellipse(x, y, Math.max(0, a), Math.max(0, b), rot || 0, 0, 6.2832); if (col) { c.fillStyle = col; c.fill(); } if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); } };
    const poly = (q, col, line) => { c.beginPath(); c.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.closePath(); if (col) { c.fillStyle = col; c.fill(); } if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); } };
    const box = (l, t, w, h, r, col, line) => { rr(c, l, t, w, h, r); c.fillStyle = col; c.fill(); if (line) { c.strokeStyle = INK; c.lineWidth = line; c.stroke(); } };
    const ln = (q, col, w) => { c.beginPath(); c.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) c.lineTo(q[i], q[i + 1]); c.strokeStyle = col; c.lineWidth = w; c.stroke(); };
    const eyes = (y, gap, r, white, pupil, brow) => { for (const s of [-1, 1]) { el(s * gap, y, r, r * 1.08, white, 2.5); el(s * gap + dx * r * 0.4, y + dy * r * 0.4, r * 0.48, r * 0.52, pupil); } if (brow) { ln([-gap - r, y - r * 1.5, -gap + r * 0.9, y - r * 0.75], INK, 5); ln([gap + r, y - r * 1.5, gap - r * 0.9, y - r * 0.75], INK, 5); } };
    if (id !== BUZZ) el(4, 3, 50, 13, "rgba(10,4,20,0.4)"); else el(4, 4, 34, 9, "rgba(10,4,20,0.35)");
    if (id === BUZZ) {
      c.save(); c.translate(0, -20 + Math.sin(T * 5) * 5); const f = Math.sin(T * 38) * 0.35;
      for (const s of [-1, 1]) { el(s * 52, -66, 30, 15, "rgba(255,255,255,0.75)", 2.5, s * (-0.5 + f)); el(s * 46, -42, 21, 10, "rgba(255,255,255,0.6)", 2.5, s * (0.35 - f)); }
      poly([-9, -8, 9, -8, 0, 14], INK); el(0, -48, 42, 44, p.a, 3.5); c.save(); c.beginPath(); c.ellipse(0, -48, 40, 42, 0, 0, 6.2832); c.clip(); c.fillStyle = INK; c.fillRect(-45, -40, 90, 11); c.fillRect(-45, -19, 90, 11); c.restore();
      ln([-14, -88, -24, -106], INK, 4); ln([14, -88, 24, -106], INK, 4); el(-25, -108, 6, 6, YELLOW, 2.5); el(25, -108, 6, 6, YELLOW, 2.5);
      poly([-20, -86, -22, -106, -10, -97, 0, -112, 10, -97, 22, -106, 20, -86], "#ffe14a", 3); el(0, -98, 3.5, 3.5, "#ff4d5e"); eyes(-62, 16, 10.5, WHITE, INK, true); c.strokeStyle = INK; c.lineWidth = 3.5; c.beginPath(); c.arc(0, -44, 7, 3.5, 5.9); c.stroke(); c.restore();
    } else if (id === SQUEEZE) {
      const sh = mode === 1 ? Math.sin(T * 60) * 2.5 : 0, q = mode === 2 ? 5 : 0; c.save(); c.translate(sh, -6);
      ln([-36, -58, -56, -44], p.side, 9); ln([36, -58, 56, -46], p.side, 9); ln([56, -40, 64, -86], "#dfe5ef", 7); ln([47, -52, 67, -47], "#a7774a", 6);      // Schwertarm
      el(-58, -42, 17, 20, WHITE, 3); el(-58, -42, 9, 11, p.a);
      c.beginPath(); c.moveTo(-36 + q, -100); c.lineTo(36 - q, -100); c.quadraticCurveTo(44 - q * 2, -64, 34, -34); c.lineTo(12, -16); c.lineTo(-12, -16); c.lineTo(-34, -34); c.quadraticCurveTo(-44 + q * 2, -64, -36 + q, -100); c.closePath(); c.fillStyle = p.a; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke();
      poly([-11, -17, 11, -17, 5, 2, -5, 2], "#fff3e0", 3); if (kick > 0.2 || mode === 1) el(0, 4, 5 + kick * 4, 5 + kick * 3, p.ball);
      c.fillStyle = "rgba(255,255,255,0.35)"; rr(c, -29, -94, 8, 48, 4); c.fill(); el(0, -58, 25, 21, "#fff3e0", 2.5); eyes(-61, 10, 7.5, WHITE, INK, true); ln([-7, -46, 7, -46], INK, 3);
      c.beginPath(); c.moveTo(-40, -96); c.quadraticCurveTo(-38, -124, 0, -124); c.quadraticCurveTo(38, -124, 40, -96); c.closePath(); c.fillStyle = "#c7d0de"; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke(); for (let k = -2; k <= 2; k++) ln([k * 11, -112, k * 11, -102], INK, 3.5);
      c.beginPath(); c.moveTo(0, -122); c.quadraticCurveTo(-4, -150 + Math.sin(T * 6) * 3, -34, -138); c.quadraticCurveTo(-14, -136, -10, -122); c.closePath(); c.fillStyle = "#3bc46a"; c.fill(); c.lineWidth = 3; c.stroke(); c.restore();
    } else if (id === HOCUS) {
      for (let k = 0; k < 3; k++) el(-22 + k * 22, 2 - Math.abs(Math.sin(T * 9 + k)) * 5, 8, 11, k & 1 ? YELLOW : "#ff8a2e");      // Feuer unter dem Kessel
      el(0, -34, 47, 35, "#3b2a52", 3.5); c.fillStyle = "rgba(255,255,255,0.14)"; c.beginPath(); c.ellipse(-24, -40, 9, 18, 0.35, 0, 6.2832); c.fill(); el(-49, -40, 7, 9, null, 4); el(49, -40, 7, 9, null, 4);
      el(0, -62, 45, 13, "#5a447a", 3.5); el(0, -63, 38, 9.5, p.ball); for (let k = 0; k < 4; k++) { const f = (T * 0.8 + k * 0.27) % 1; el(-27 + k * 18, -64 - f * 26, 5 * (1 - f) + 2, 5 * (1 - f) + 2, p.a, 1.5); }
      eyes(-34, 17, 11, "#d8ff7a", INK, true); c.strokeStyle = "#d8ff7a"; c.lineWidth = 3.5; c.beginPath(); c.moveTo(-15, -14); c.lineTo(-7, -9); c.lineTo(0, -14); c.lineTo(7, -9); c.lineTo(15, -14); c.stroke();
      c.save(); c.translate(0, -78 + Math.sin(T * 3) * 4); c.rotate(Math.sin(T * 2) * 0.07); c.beginPath(); c.moveTo(-27, 0); c.lineTo(-6, -46); c.quadraticCurveTo(4, -62, 27, -56); c.quadraticCurveTo(12, -48, 14, -34); c.lineTo(27, 0); c.closePath(); c.fillStyle = p.side; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke(); poly([-24, -7, 24, -7, 21, -17, -20, -17], p.a, 2.5); box(-7, -18, 14, 12, 2, YELLOW, 2.5); el(0, 1, 46, 9, p.side, 3.5); c.restore();
      for (let k = 0; k < 3; k++) { const a = T * 2 + k * 2.09, X = Math.cos(a) * 58, Y = -58 + Math.sin(a) * 18; c.fillStyle = YELLOW; c.beginPath(); for (let j = 0; j < 8; j++) { const r = j & 1 ? 2.6 : 7, q = j * 0.7854 + T; c.lineTo(X + Math.cos(q) * r, Y + Math.sin(q) * r); } c.closePath(); c.fill(); }
    } else if (id === TITAN) {
      const open = mode === 1; for (const s of [-1, 1]) { box(s * 34 - 14, -18, 28, 20, 9, "#20242e", 3); for (let k = 0; k < 3; k++) el(s * 34 - 8 + k * 8, -8, 3.2, 3.2, "#8f9bb0"); }
      for (const s of [-1, 1]) { ln([s * 44, -62, s * 60, -48 + Math.sin(T * 4) * 3, s * 56, -30], "#8f9bb0", 10); el(s * 56, -26, 9, 9, p.a, 3); }
      box(-44, -80, 88, 66, 9, "#aab4c6", 3.5); c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(-38, -76, 76, 5); for (const q of [[-38, -20], [38, -20], [-38, -72], [38, -72]]) el(q[0], q[1], 2.6, 2.6, "#5b6578");
      if (open) { el(0, -46, 26, 26, "#20242e", 3); el(0, -46, 20 + Math.sin(T * 14) * 2, 20 + Math.sin(T * 14) * 2, "#ff8a2e"); el(0, -46, 12, 12, "#fff1a8"); poly([-40, -76, -30, -76, -34, -16, -40, -16], YELLOW, 2.5); poly([40, -76, 30, -76, 34, -16, 40, -16], YELLOW, 2.5); el(dx * 14, -46 + dy * 14, 9, 9, "#20242e", 2.5); el(dx * 16, -46 + dy * 16, 5 + kick * 3, 5 + kick * 3, p.ball); }
      else { box(-30, -72, 60, 54, 4, "#7d899d", 3); c.save(); c.beginPath(); c.rect(-28, -70, 56, 50); c.clip(); for (let k = -3; k < 5; k++) poly([k * 16, -20, k * 16 + 8, -20, k * 16 + 30, -70, k * 16 + 22, -70], k & 1 ? YELLOW : "#2b2f3a"); c.restore(); ln([0, -71, 0, -19], INK, 3.5); el(0, -45, 8, 8, RED, 3); }
      box(-26, -108, 52, 30, 12, "#c7d0de", 3.5); box(-19, -101, 38, 14, 6, "#20242e", 2); const e = open ? "#7dff9a" : "#ff4d5e"; el(-9 + dx * 3, -94, 5, 5, e); el(9 + dx * 3, -94, 5, 5, e); ln([0, -108, 0, -122], INK, 3.5); el(0, -126, 6, 6, Math.sin(T * 8) > 0 ? e : "#7a2630", 2.5);
    } else if (id === BELLA) {
      const b = Math.sin(T * 5) * 0.05; c.save(); c.scale(1 + b, 1 - b); c.beginPath(); c.moveTo(-48, -2); c.bezierCurveTo(-58, -40, -40, -88, 0, -90); c.bezierCurveTo(40, -88, 58, -40, 48, -2); c.quadraticCurveTo(36, 8, 25, -1); c.quadraticCurveTo(12, 9, 0, 0); c.quadraticCurveTo(-12, 9, -25, -1); c.quadraticCurveTo(-36, 8, -48, -2); c.closePath(); c.fillStyle = p.a; c.fill(); c.strokeStyle = INK; c.lineWidth = 3.5; c.stroke();
      el(-25, -64, 8, 14, "rgba(255,255,255,0.55)", 0, 0.5); el(-31, -42, 4, 6, "rgba(255,255,255,0.5)"); el(-29, -26, 8, 5, "rgba(255,40,110,0.45)"); el(29, -26, 8, 5, "rgba(255,40,110,0.45)");
      eyes(-46, 17, 12, WHITE, INK, false); for (const s of [-1, 1]) for (let k = 0; k < 3; k++) ln([s * (17 + 5 * (k - 0.4)), -58, s * (20 + 7 * k), -66 + k * 2], INK, 3); const g = 7 + 13 * ((T * 0.45) % 1); el(0, -26 + g * 0.35, g, g, "rgba(255,190,225,0.85)", 2.5); el(-g * 0.35, -26, g * 0.22, g * 0.3, WHITE);
      poly([0, -90, -26, -106, -24, -78], "#7fe3ff", 3); poly([0, -90, 26, -106, 24, -78], "#7fe3ff", 3); el(0, -91, 7, 7, WHITE, 3); c.restore();
    } else if (id === DRAKE) {
      const f = Math.sin(T * 7) * 9, hot = mode > 0; for (const s of [-1, 1]) poly([s * 24, -58, s * 50, -108 - f, s * 76, -92 - f, s * 70, -70 - f * 0.5, s * 58, -66, s * 52, -48, s * 38, -52, s * 28, -36], "#e8792a", 3.5);
      ln([30, -10, 54, -6, 62, -22], p.b, 11); poly([56, -22, 70, -24, 63, -38], "#e8792a", 3);
      for (const q of [[-38, 0], [-22, 4], [24, 4], [40, 0], [-30, -6], [32, -6]]) el(q[0], q[1], 8, 4.5, "#ffe873", 2);
      el(0, -34, 36, 36, p.a, 3.5); el(0, -27, 22, 26, "#fff0b0", 2); for (let k = 0; k < 4; k++) ln([-17 + k, -42 + k * 10, 17 - k, -42 + k * 10], "#d9a514", 2.5);
      poly([-23, -98, -34, -122, -12, -106], "#fff3e0", 3); poly([23, -98, 34, -122, 12, -106], "#fff3e0", 3); el(0, -84, 30, 24, p.a, 3.5); for (let k = -1; k <= 1; k++) poly([k * 9 - 5, -106, k * 9 + 5, -106, k * 9, -117], "#e8792a", 2);
      eyes(-91, 13, 8.5, hot ? "#ffb1a0" : WHITE, INK, true); el(0, -72, 21, 13, "#ffdf6b", 3); el(-7, -77, 2.8, 2.8, INK); el(7, -77, 2.8, 2.8, INK);
      if (hot) { const g = mode === 1 ? 1 - mt / 0.7 : 1; el(0, -66, 12, 5 + 5 * g, "#7a1c06", 2.5); el(dx * 5, -62 + dy * 5, 9 * g + Math.sin(T * 40) * 2, 9 * g, "#ff6a1f"); el(dx * 6, -61 + dy * 6, 5 * g, 5 * g, YELLOW); } else { ln([-11, -67, 11, -67], INK, 3); poly([-9, -67, -4, -67, -6.5, -61], WHITE); poly([9, -67, 4, -67, 6.5, -61], WHITE); }
    } else {
      for (let pass = 0; pass < 2; pass++) for (let k = 0; k < 6; k++) { const s = k < 3 ? -1 : 1, j = k % 3, X = s * (12 + j * 14), w = Math.sin(T * 3.5 + k * 1.3) * 7; c.beginPath(); c.moveTo(X * 0.7, -34); c.bezierCurveTo(X, -14, X + s * (14 + j * 5) + w, -20 + j * 2, X + s * (10 + j * 8) + w, 3 - j * 5); c.strokeStyle = pass ? p.a : INK; c.lineWidth = pass ? 11 : 17; c.stroke(); if (pass) for (let q = 0; q < 2; q++) el(X * 0.92 + s * (6 + q * 6 + j * 3) + w * 0.6, -14 + q * 8 - j * 2, 2.4, 2.4, p.ball); }
      el(0, -68, 42, 40, p.a, 3.5); el(0, -40, 34, 16, p.a); el(-20, -88, 8, 12, "rgba(255,255,255,0.35)", 0, 0.6); for (let k = 0; k < 7; k++) { const a = k * 2.4; el(Math.cos(a) * (12 + k * 3.4), -80 + Math.sin(a) * (7 + k * 2), 1.6 + Math.sin(T * 4 + k) * 0.8, 1.6 + Math.sin(T * 4 + k) * 0.8, "#fff5bd"); }
      eyes(-56, 17, 13, "#ffe873", INK, true); el(0, -35, 6 + kick * 4, 5 + kick * 5, INK); el(0, -35, 3, 2.5 + kick * 2, p.ball);
      c.save(); c.translate(6, -112); c.rotate(-0.35 + Math.sin(T * 2) * 0.08); c.beginPath(); c.arc(0, 0, 17, 0.9, 5.4); c.quadraticCurveTo(-3, 0, 17 * Math.cos(0.9), 17 * Math.sin(0.9)); c.closePath(); c.fillStyle = "#ffe873"; c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke(); c.restore();
    }
  }
  function drawBee(x, b) { const S = scaleAt(b.y), u = CW * S, X = px(b.x, b.y), Y = py(b.y) - u * 0.8 + Math.sin(time * 9 + b.seed) * 5, f = Math.sin(time * 45 + b.seed) * 0.4; x.fillStyle = "rgba(10,4,20,0.3)"; x.beginPath(); x.ellipse(X, py(b.y), u * 0.3, u * 0.15, 0, 0, 6.2832); x.fill(); x.fillStyle = "rgba(255,255,255,0.8)"; for (const s of [-1, 1]) { x.beginPath(); x.ellipse(X + s * u * 0.26, Y - u * 0.3, u * 0.3, u * 0.14, s * (-0.6 + f), 0, 6.2832); x.fill(); } x.fillStyle = INK; x.beginPath(); x.ellipse(X, Y, u * 0.42, u * 0.36, 0, 0, 6.2832); x.fill(); x.fillStyle = YELLOW; x.beginPath(); x.ellipse(X, Y, u * 0.36, u * 0.3, 0, 0, 6.2832); x.fill(); x.fillStyle = INK; x.fillRect(X - u * 0.04, Y - u * 0.29, u * 0.1, u * 0.58); x.fillRect(X + u * 0.16, Y - u * 0.22, u * 0.08, u * 0.44); x.fillStyle = WHITE; x.beginPath(); x.arc(X - u * 0.18, Y - u * 0.06, u * 0.1, 0, 6.2832); x.fill(); x.fillStyle = INK; x.beginPath(); x.arc(X - u * 0.19, Y - u * 0.04, u * 0.05, 0, 6.2832); x.fill(); }
  /** Lebensleiste des Bosses über dem Feld */
  function bossBar(x) { const t = B.t; if (!t || !t.on || phase !== 1) return; const w = 400, l = 160, y = 176, f = clamp(t.hp / t.max, 0, 1); rr(x, l - 5, y - 5, w + 10, 28, 14); x.fillStyle = INK; x.fill(); if (f > 0.02) { rr(x, l, y, Math.max(18, w * f), 18, 9); x.fillStyle = f < 0.4 ? RED : foe.a; x.fill(); } label(x, BOSS[B.id] + (levelT > 14 ? " !!" : ""), 360, y - 13, 26, levelT > 14 && (time * 4) % 1 < 0.5 ? RED : foe.ball, INK); }
  /** Tinte: Feld wird dunkel, nur um Eimer und Zielpunkt bleibt es hell; Gegneraugen leuchten. */
  function drawInk(x) {
    if (inkT <= 0) return; const a = Math.min(1, inkT * 2, (3.6 - inkT) * 3), ay = clamp(aimY, 0, R), ax = clamp(aimX, 0, C); x.save(); x.beginPath(); x.rect(0, 205, 720, 1113); x.clip(); x.globalAlpha = 0.9 * a; x.fillStyle = "#060a2c"; x.beginPath(); x.rect(0, 205, 720, 1113); x.moveTo(360 + 210, py(3)); x.arc(360, py(3), 210, 0, 6.2832, true); x.moveTo(px(ax, ay) + 105, py(ay)); x.arc(px(ax, ay), py(ay), 105, 0, 6.2832, true); x.fill("evenodd");
    x.globalAlpha = a; x.fillStyle = "#ffe873"; x.beginPath(); for (const t of things) if (t.on && t.side === 1) { const u = CW * scaleAt(midY(t)) * t.n * 0.13, X = px(midX(t), midY(t)), Y = py(midY(t)) - u * 3; for (const s of [-1.5, 1.5]) { x.moveTo(X + s * u + u, Y); x.arc(X + s * u, Y, u, 0, 6.2832); } } x.fill(); x.restore();
  }
  function bar(x, cx, y, w, f, col) { rr(x, cx - w / 2 - 3, y - 7, w + 6, 14, 7); x.fillStyle = INK; x.fill(); if (f > 0.03) { rr(x, cx - w / 2, y - 4, Math.max(8, w * f), 8, 4); x.fillStyle = col; x.fill(); } }
  function drawGate(x, c, r, m, p, f, alpha, hit, gw) {
    if (m === 0) {                                  // Schild aus Farbdeckeln
      x.globalAlpha = alpha; const S = scaleAt(r + 0.5), u = CW * S, Y = py(r + 0.5);
      for (let k = 0; k < 5; k++) { const X = px(c + 0.5 + k, r + 0.5); x.fillStyle = p.dark; x.beginPath(); x.ellipse(X + 3, Y - u * 0.42, u * 0.52, u * 0.6, 0, 0, 6.2832); x.fill(); x.fillStyle = k & 1 ? "#e8edf6" : p.ball; x.beginPath(); x.ellipse(X, Y - u * 0.46, u * 0.5, u * 0.58, 0, 0, 6.2832); x.fill(); x.fillStyle = hit > 0 ? WHITE : p.a; x.beginPath(); x.ellipse(X, Y - u * 0.46, u * 0.32, u * 0.38, 0, 0, 6.2832); x.fill(); }
      x.globalAlpha = 1; bar(x, px(c + 2.5, r + 0.5), Y - u * 1.25, u * 3, f, p.ball); return;
    }
    const y = py(r + 0.5), s = scaleAt(r + 0.5), l = px(c + 0.1, r + 0.5), q = px(c + (gw || GATE_W) - 0.1, r + 0.5), h = CW * s * 1.25, z = CW * s * 0.17;
    x.globalAlpha = alpha * (0.42 + 0.35 * hit); x.fillStyle = p.ball; x.fillRect(l, y - h, q - l, h * 0.86); x.globalAlpha = alpha;
    x.fillStyle = p.side; x.fillRect(l, y - h, (q - l), h * 0.09); x.fillStyle = WHITE; x.fillRect(l, y - h, (q - l) * f, h * 0.09);
    for (const X of [l, q]) { x.fillStyle = p.dark; x.fillRect(X - z, y - h * 1.16, z * 2, h * 1.2); x.fillStyle = p.a; x.fillRect(X - z * 0.7, y - h * 1.1, z * 1.1, h * 1.1); x.fillStyle = WHITE; x.beginPath(); x.arc(X, y - h * 1.18, z * 1.15, 0, 6.2832); x.fill(); }
    label(x, "×" + m, (l + q) / 2, y - h * 0.24, Math.round(CW * s * (0.86 + hit * 0.14)), WHITE, p.dark); x.globalAlpha = 1;
  }
  function drawBomb(x, X, Y, w, p, tilt) { x.save(); x.translate(X, Y); x.rotate(tilt); can(x, 0, w * 0.5, w, 9, p, 0, -1, 0, 0, 0, false); x.restore(); }
  function flake(x, X, Y, r, w, col) { x.strokeStyle = col; x.lineWidth = w; x.lineCap = "round"; x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + 0.52, c = Math.cos(a), s = Math.sin(a); x.moveTo(X, Y); x.lineTo(X + c * r, Y + s * r); for (const q of [-0.6, 0.6]) { x.moveTo(X + c * r * 0.6, Y + s * r * 0.6); x.lineTo(X + c * r * 0.6 + Math.cos(a + q) * r * 0.32, Y + s * r * 0.6 + Math.sin(a + q) * r * 0.32); } } x.stroke(); }
  function bolt(x, X, Y, z, col) { x.fillStyle = col; x.beginPath(); x.moveTo(X + z * 0.18, Y - z); x.lineTo(X - z * 0.55, Y + z * 0.12); x.lineTo(X - z * 0.05, Y + z * 0.12); x.lineTo(X - z * 0.2, Y + z); x.lineTo(X + z * 0.55, Y - z * 0.22); x.lineTo(X + z * 0.04, Y - z * 0.22); x.closePath(); x.fill(); }
  function roller(x, X, Y, w, h, a) { x.strokeStyle = "#8d97ab"; x.lineWidth = h * 0.16; x.lineCap = "round"; x.beginPath(); x.moveTo(X + w * 0.52, Y); x.lineTo(X + w * 0.6, Y); x.lineTo(X + w * 0.6, Y + h * 0.9); x.lineTo(X, Y + h * 0.9); x.lineTo(X, Y + h * 1.3); x.stroke(); x.strokeStyle = "#a7774a"; x.lineWidth = h * 0.3; x.beginPath(); x.moveTo(X, Y + h * 1.4); x.lineTo(X, Y + h * 1.95); x.stroke(); rr(x, X - w / 2, Y - h / 2, w, h, h * 0.32); x.fillStyle = ME.a; x.fill(); x.save(); x.clip(); x.fillStyle = ME.ball; for (let k = 0; k < 4; k++) { const y = Y - h / 2 + ((k / 4 + a) % 1) * h; x.fillRect(X - w / 2, y, w, h * 0.09); } x.restore(); }
  function icon(x, card, X, Y, z) {
    if (card === FROST) { x.fillStyle = "#4fc3f0"; x.beginPath(); x.arc(X, Y + z * 0.08, z * 0.62, 0, 6.2832); x.fill(); flake(x, X, Y + z * 0.08, z * 0.5, z * 0.09, WHITE); return; }
    if (card === TURBO) { x.fillStyle = "#ff8a2e"; x.beginPath(); x.arc(X, Y + z * 0.08, z * 0.62, 0, 6.2832); x.fill(); bolt(x, X, Y + z * 0.08, z * 0.52, YELLOW); return; }
    if (card === ROLL) { roller(x, X - z * 0.06, Y - z * 0.34, z * 1.2, z * 0.42, (time * 0.5) % 1); return; }
    if (card === SHIELD) { for (let k = 0; k < 3; k++) { const q = X + (k - 1) * z * 0.5; x.fillStyle = ME.dark; x.beginPath(); x.ellipse(q + 3, Y + z * 0.12, z * 0.32, z * 0.4, 0, 0, 6.2832); x.fill(); x.fillStyle = k & 1 ? "#e8edf6" : ME.ball; x.beginPath(); x.ellipse(q, Y + z * 0.08, z * 0.31, z * 0.39, 0, 0, 6.2832); x.fill(); x.fillStyle = ME.a; x.beginPath(); x.ellipse(q, Y + z * 0.08, z * 0.19, z * 0.25, 0, 0, 6.2832); x.fill(); } return; }
    if (card === CAN || card === SPRAY) can(x, X, Y + z * 0.5, z * 0.86, card === CAN ? 1 : 2, ME, 0.5, -0.86, 0, 0, 2, false);
    else if (card === BOMB) { x.fillStyle = ME.a; x.beginPath(); for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = z * (k & 1 ? 0.5 : 0.78); x.lineTo(X + Math.cos(a) * r, Y + z * 0.12 + Math.sin(a) * r * 0.8); } x.closePath(); x.fill(); x.fillStyle = INK; x.beginPath(); x.arc(X, Y + z * 0.12, z * 0.4, 0, 6.2832); x.fill(); x.strokeStyle = "#8d97ab"; x.lineWidth = z * 0.09; x.beginPath(); x.moveTo(X + z * 0.2, Y - z * 0.22); x.quadraticCurveTo(X + z * 0.36, Y - z * 0.56, X + z * 0.58, Y - z * 0.5); x.stroke(); x.fillStyle = YELLOW; x.beginPath(); x.arc(X + z * 0.6, Y - z * 0.5, z * 0.12, 0, 6.2832); x.fill(); x.fillStyle = ME.ball; x.beginPath(); x.arc(X - z * 0.13, Y - z * 0.02, z * 0.1, 0, 6.2832); x.fill(); }
    else { const l = X - z * 0.78, h = z * 0.8, t = Y - z * 0.34; x.fillStyle = ME.a; x.fillRect(l, t, z * 1.56, h); for (const q of [l, l + z * 1.56]) { x.fillStyle = ME.dark; x.fillRect(q - z * 0.09, t - z * 0.12, z * 0.18, h + z * 0.24); x.fillStyle = WHITE; x.beginPath(); x.arc(q, t - z * 0.14, z * 0.12, 0, 6.2832); x.fill(); } label(x, "×" + MULT[card], X, t + h * 0.76, Math.round(z * 0.72), WHITE, ME.dark); }
  }
  function drop1(x, X, Y, r, col) { x.fillStyle = col; x.beginPath(); x.moveTo(X, Y - r * 1.5); x.quadraticCurveTo(X + r * 1.1, Y - r * 0.2, X + r * 0.86, Y + r * 0.35); x.arc(X, Y + r * 0.2, r * 0.88, 0.17, Math.PI - 0.17); x.quadraticCurveTo(X - r * 1.1, Y - r * 0.2, X, Y - r * 1.5); x.closePath(); x.fill(); }

  function panel(x) {
    x.fillStyle = "#1a0c2b"; x.fillRect(0, 1318, 720, 282); x.fillStyle = "#4a2a72"; x.fillRect(0, 1318, 720, 5);
    // Farbtank
    rr(x, 26, 1346, 92, 226, 22); x.fillStyle = "#0d0618"; x.fill(); x.save(); rr(x, 32, 1352, 80, 214, 17); x.clip(); const h = 214 * energy / E_MAX, y = 1566 - h; x.fillStyle = ME.a; x.fillRect(32, y, 80, h + 2); x.fillStyle = ME.ball; x.beginPath(); x.ellipse(72, y, 46, 7 + 3 * Math.sin(time * 5), Math.sin(time * 3.1) * 0.08, 0, 6.2832); x.fill(); x.fillStyle = "rgba(255,255,255,0.25)"; for (let k = 1; k < 10; k++) x.fillRect(32, 1566 - k * 21.4 - 1, k === 5 ? 34 : 16, 2); x.restore();
    x.strokeStyle = "#8f7bb0"; x.lineWidth = 4; rr(x, 28, 1348, 88, 222, 20); x.stroke(); label(x, String(Math.floor(energy)), 72, 1476, 46, WHITE, INK);
    for (let i = 0; i < 3; i++) {
      const c = hand[i], can1 = energy >= COST[c], up = (sel === i ? 26 : 0) - cardT[i] * 260, l = CARD_X[i], t = CARD_T - up, X = l + CARD_W / 2; if (sel === i && dragId >= 0 && moved) x.globalAlpha = 0.45;
      rr(x, l, t, CARD_W, 226, 22); x.fillStyle = sel === i ? YELLOW : can1 ? "#fff6e6" : "#6d6180"; x.fill(); rr(x, l + 8, t + 8, CARD_W - 16, 210, 16); x.fillStyle = can1 ? "#d9f6f1" : "#564b69"; x.fill();
      if (!can1) x.globalAlpha *= 0.55; icon(x, c, X, t + 92, 96); x.globalAlpha = sel === i && dragId >= 0 && moved ? 0.45 : 1;
      if (!can1) { const f = energy / COST[c]; x.fillStyle = "rgba(20,201,187,0.35)"; x.fillRect(l + 8, t + 8 + 210 * (1 - f), CARD_W - 16, 210 * f); }
      if (newT[i] > 0 && (time * 3) % 1 < 0.7) { rr(x, l + CARD_W - 82, t - 14, 84, 36, 18); x.fillStyle = RED; x.fill(); label(x, "NEW!", l + CARD_W - 40, t + 12, 24, WHITE, null); }
      drop1(x, X, t + 186, 30, can1 ? ME.side : "#3a3050"); label(x, String(COST[c]), X, t + 205, 34, WHITE, null); x.globalAlpha = 1;
    }
  }
  function ghost(x) {
    if (sel < 0 || dragId < 0 || !moved || dragY > CARD_T - 10) return; const c = hand[sel], gy = gyOf(dragY - LIFT), gx = gxOf(dragX, gy), ok = findSpot(c, gx, gy) && energy >= COST[c], col = ok ? "rgba(255,255,255,0.75)" : "rgba(255,77,94,0.75)"; x.lineWidth = 5; x.strokeStyle = col;
    if (c === BOMB) { x.beginPath(); x.ellipse(px(spot.c, spot.r), py(spot.r), 3.3 * CW * scaleAt(spot.r), 3.3 * (rowY[0] - rowY[1]) * scaleAt(spot.r) ** 2, 0, 0, 6.2832); x.stroke(); icon(x, c, dragX, dragY - LIFT, 60); return; }
    if (c === FROST || c === TURBO) { icon(x, c, dragX, dragY - LIFT, 90); return; }
    if (c === ROLL) { x.beginPath(); x.moveTo(px(spot.c, 0), py(0)); x.lineTo(px(spot.c + 3, 0), py(0)); x.lineTo(px(spot.c + 3, R), py(R)); x.lineTo(px(spot.c, R), py(R)); x.closePath(); x.fillStyle = ok ? "rgba(255,255,255,0.3)" : "rgba(255,77,94,0.3)"; x.fill(); x.stroke(); icon(x, c, dragX, dragY - LIFT, 70); return; }
    const gate = MULT[c] > 0 || c === SHIELD, w = WIDE[c], h = gate ? 1 : 2; x.beginPath(); x.moveTo(px(spot.c, spot.r), py(spot.r)); x.lineTo(px(spot.c + w, spot.r), py(spot.r)); x.lineTo(px(spot.c + w, spot.r + h), py(spot.r + h)); x.lineTo(px(spot.c, spot.r + h), py(spot.r + h)); x.closePath(); x.fillStyle = ok ? "rgba(255,255,255,0.3)" : "rgba(255,77,94,0.3)"; x.fill(); x.stroke();
    if (gate) drawGate(x, spot.c, spot.r, MULT[c], ok ? ME : foe, 1, 0.8, 0, w); else { const q = scaleAt(spot.r + 0.7); x.globalAlpha = 0.8; can(x, px(spot.c + 1, spot.r + 0.7), py(spot.r + 0.7), CW * q * 1.72, c === CAN ? 1 : 2, ok ? ME : foe, 0, -1, 0, 0, 2, false); x.globalAlpha = 1; }
  }
  function hints(x) {
    if (level > 1 || phase === 3) return; const k = 0.5 + 0.5 * Math.sin(time * 6);
    if (!aimed && time < 14) { const X = 360 + Math.sin(time * 1.7) * 190, Y = 700; x.strokeStyle = WHITE; x.lineWidth = 6; x.globalAlpha = 0.9; x.beginPath(); x.arc(X, Y, 36 + 8 * k, 0, 6.2832); x.stroke(); x.fillStyle = "rgba(255,255,255,0.35)"; x.beginPath(); x.arc(X, Y, 26, 0, 6.2832); x.fill(); x.globalAlpha = 1; }
    if (!usedCard && time > 3.5) {                  // Pfeil von der ersten bezahlbaren Karte zum Feld
      let i = 0; while (i < 3 && energy < COST[hand[i]]) i++; if (i === 3 || sel >= 0) return; const X = CARD_X[i] + CARD_W / 2, f = (time * 0.7) % 1, Y = 1400 - f * 270; x.fillStyle = YELLOW; x.globalAlpha = f < 0.8 ? 1 : (1 - f) * 5; x.beginPath(); x.moveTo(X, Y - 40); x.lineTo(X + 34, Y + 4); x.lineTo(X + 13, Y + 4); x.lineTo(X + 13, Y + 44); x.lineTo(X - 13, Y + 44); x.lineTo(X - 13, Y + 4); x.lineTo(X - 34, Y + 4); x.closePath(); x.fill(); x.lineWidth = 4; x.strokeStyle = INK; x.stroke(); x.globalAlpha = 1;
    }
  }

  function ground(x) {                              // flach auf dem Feld: Wind, Portale, Zielmarken der Mörser
    if (field === 4 && phase < 2) { x.fillStyle = "rgba(255,255,255,0.2)"; x.beginPath(); for (let r = 9; r < 15; r++) for (let k = 0; k < 5; k++) { const q = ((k * 2.6 + (r & 1) * 1.3 + time * 3.2 * windDir) % C + C) % C, d = 0.45 * windDir; if (q < 0.6 || q > C - 0.6) continue; x.moveTo(px(q - d, r + 0.2), py(r + 0.2)); x.lineTo(px(q + d, r + 0.5), py(r + 0.5)); x.lineTo(px(q - d, r + 0.8), py(r + 0.8)); x.lineTo(px(q - d * 0.4, r + 0.5), py(r + 0.5)); x.closePath(); } x.fill(); }
    if (field === 5 && phase < 2) for (let k = 0; k < 2; k++) { const q = portals[k], S = scaleAt(q.y), X = px(q.x, q.y), Y = py(q.y), u = CW * S; for (let j = 0; j < 4; j++) { x.fillStyle = j & 1 ? "#ffffff" : k ? "#ff9d2e" : "#7a5cff"; const m = 1.25 - j * 0.3 + 0.07 * Math.sin(time * 5 + j); x.beginPath(); x.ellipse(X, Y, u * m, u * m * 0.72, 0, 0, 6.2832); x.fill(); } x.strokeStyle = INK; x.lineWidth = 4; x.beginPath(); for (let j = 0; j < 3; j++) { const a = time * 4 * (k ? -1 : 1) + j * 2.09; x.moveTo(X, Y); x.quadraticCurveTo(X + Math.cos(a) * u * 0.5, Y + Math.sin(a) * u * 0.36, X + Math.cos(a + 0.9) * u * 0.95, Y + Math.sin(a + 0.9) * u * 0.68); } x.stroke(); }
    if (B.t && B.id === SQUEEZE && B.mode > 0) {
      const y1 = B.t.r + 0.5, y0 = B.mode === 1 ? 0 : Math.max(0, B.laneY), lane = (m, col, al) => { x.globalAlpha = al; x.fillStyle = col; x.beginPath(); x.moveTo(px(B.lane + m, y0), py(y0)); x.lineTo(px(B.lane + 3 - m, y0), py(y0)); x.lineTo(px(B.lane + 3 - m, y1), py(y1)); x.lineTo(px(B.lane + m, y1), py(y1)); x.closePath(); x.fill(); x.globalAlpha = 1; };
      if (B.mode === 1) lane(0, RED, 0.25 + 0.25 * Math.sin(time * 24)); else { const f = B.mode === 3 ? B.mt / 0.45 : 1; lane(0.2, foe.side, f); lane(0.55 + 0.12 * Math.sin(time * 40), foe.a, f); lane(1.1, foe.ball, f); }
    }
    if (B.t && B.air > 0) { const gx = B.lane + 1.5, gy = B.laneY + 1.5, u = CW * scaleAt(gy), f = B.air / 0.95; x.strokeStyle = RED; x.lineWidth = 7; x.globalAlpha = 0.6 + 0.4 * Math.sin(time * 20); for (const q of [2.7, 2.7 * f]) { x.beginPath(); x.ellipse(px(gx, gy), py(gy), u * q, u * q * 0.75, 0, 0, 6.2832); x.stroke(); } x.globalAlpha = 1; }
    for (const b of lobs) if (b.on) { const S = scaleAt(b.y), u = CW * S, f = b.t / 1.5; x.strokeStyle = RED; x.lineWidth = 6; x.globalAlpha = 0.55 + 0.45 * Math.sin(time * 18); x.beginPath(); x.ellipse(px(b.x, b.y), py(b.y), u * 1.9, u * 1.45, 0, 0, 6.2832); x.stroke(); x.beginPath(); x.ellipse(px(b.x, b.y), py(b.y), u * 1.9 * f, u * 1.45 * f, 0, 0, 6.2832); x.stroke(); x.globalAlpha = 1; }
  }
  function wallRow(x, r) {
    let any = false; const b = r * (C + 1), h = CW * rowS[r] * 0.55; for (let c = 0; c < C && !any; c++) any = own[r * C + c] === 2; if (!any) return;
    for (let pass = 0; pass < 2; pass++) { x.beginPath(); for (let c = 0; c < C; c++) { if (own[r * C + c] !== 2) continue; const l = cornerX[b + c], q = cornerX[b + c + 1]; if (!pass) { x.moveTo(l, rowY[r]); x.lineTo(q, rowY[r]); x.lineTo(q, rowY[r] - h); x.lineTo(l, rowY[r] - h); } else { x.moveTo(l, rowY[r] - h); x.lineTo(q, rowY[r] - h); x.lineTo(cornerX[b + C + 2 + c], rowY[r + 1] - h); x.lineTo(cornerX[b + C + 1 + c], rowY[r + 1] - h); } x.closePath(); } x.fillStyle = pass ? "#e6c795" : "#94683a"; x.fill(); x.strokeStyle = "#5c3d1c"; x.lineWidth = 2; x.stroke(); }
  }
  function drawBumper(x, b) { const S = scaleAt(b.y), u = CW * S * (1 + b.hit * 0.18), X = px(b.x, b.y), Y = py(b.y); x.fillStyle = "rgba(10,4,20,0.35)"; x.beginPath(); x.ellipse(X + 5, Y + 4, u * 0.95, u * 0.62, 0, 0, 6.2832); x.fill(); x.fillStyle = "#c9417f"; x.beginPath(); x.ellipse(X, Y, u * 0.82, u * 0.56, 0, 0, 6.2832); x.fill(); x.fillStyle = WHITE; x.beginPath(); x.ellipse(X, Y - u * 0.3, u * 0.86, u * 0.58, 0, 0, 6.2832); x.fill(); x.fillStyle = b.hit > 0.2 ? YELLOW : "#ff5f9e"; x.beginPath(); x.ellipse(X, Y - u * 0.36, u * 0.66, u * 0.44, 0, 0, 6.2832); x.fill(); x.fillStyle = WHITE; x.beginPath(); x.ellipse(X, Y - u * 0.4, u * 0.3, u * 0.2, 0, 0, 6.2832); x.fill(); }
  function drawCrate(x) {
    const S = scaleAt(crate.y), u = CW * S, X = px(crate.x, crate.y), G = py(crate.y), Y = G - u * 1.2 + Math.sin(time * 4) * 5, z = u * (0.62 + crate.hit * 0.08); x.fillStyle = "rgba(10,4,20,0.35)"; x.beginPath(); x.ellipse(X, G, u * 0.7, u * 0.4, 0, 0, 6.2832); x.fill();
    x.strokeStyle = WHITE; x.lineWidth = 3; x.beginPath(); x.moveTo(X, Y - z); x.lineTo(X, Y - z * 2.1); x.stroke(); x.fillStyle = "#ff5f9e"; x.beginPath(); x.ellipse(X, Y - z * 2.9, z * 0.78, z * 0.95, 0, 0, 6.2832); x.fill(); x.fillStyle = "rgba(255,255,255,0.6)"; x.beginPath(); x.ellipse(X - z * 0.28, Y - z * 3.2, z * 0.16, z * 0.26, 0.4, 0, 6.2832); x.fill();
    x.fillStyle = crate.hit > 0.4 ? WHITE : YELLOW; x.fillRect(X - z, Y - z, z * 2, z * 1.9); x.fillStyle = "#e0402f"; x.fillRect(X - z * 0.2, Y - z, z * 0.4, z * 1.9); x.fillRect(X - z, Y - z * 0.25, z * 2, z * 0.38); x.beginPath(); x.ellipse(X - z * 0.4, Y - z * 1.16, z * 0.38, z * 0.2, 0.4, 0, 6.2832); x.ellipse(X + z * 0.4, Y - z * 1.16, z * 0.38, z * 0.2, -0.4, 0, 6.2832); x.fill(); label(x, "?", X, Y + z * 0.6, Math.round(z * 1.25), WHITE, INK);
  }

  function render(x) {
    if (HAS_OC) { if (!backdrop) { backdrop = new OffscreenCanvas(720, 1600); paintBackdrop(backdrop.getContext("2d")); } x.drawImage(backdrop, 0, 0); } else paintBackdrop(x);
    tiles(x); ground(x);
    // Ziellinie
    if (core && phase !== 3) { const a = core.ang, cx = MID, cy = 2.5; x.fillStyle = turboT > 0 ? YELLOW : WHITE; for (let k = 0; k < 9; k++) { const d = 3 + k * 1.5 + (time * 3) % 1.5, X = cx + Math.cos(a) * d, Y = cy + Math.sin(a) * d; if (X < 0 || X > C || Y < 0 || Y > R) break; x.globalAlpha = 0.5 * (1 - k / 9); x.beginPath(); x.arc(px(X, Y), py(Y) - 6, 5 * scaleAt(Y), 0, 6.2832); x.fill(); } x.globalAlpha = 1; }
    drawBalls(x);
    for (let r = R - 1; r >= 0; r--) { if (r >= HOME) wallRow(x, r); if (field === 2 && phase < 2) for (const b of bumpers) if (b.on && (b.y | 0) === r) drawBumper(x, b); for (const b of rollers) if (b.on && (b.y | 0) === r) roller(x, px(b.c + 1.5, b.y), py(b.y) - 16, CW * scaleAt(b.y) * 3, CW * scaleAt(b.y) * 1.1, (time * 2) % 1); for (const g of gates) if (g.on && g.r === r) drawGate(x, g.c, g.r, g.m, g.side ? foe : ME, g.uses / g.max, Math.min(1, g.t * 5), g.hit, g.w); for (const t of things) if (t.on && t.r === r) drawThing(x, t); }
    for (const b of bees) if (b.on) drawBee(x, b);
    if (crate.on) drawCrate(x);
    for (const b of lobs) if (b.on) { const f = 1 - b.t / 1.5, gx = b.x0 + (b.x - b.x0) * f, gy = b.y0 + (b.y - b.y0) * f, S = scaleAt(gy); x.fillStyle = foe.side; x.beginPath(); x.arc(px(gx, gy), py(gy) - 40 - Math.sin(f * Math.PI) * 330, 26 * S, 0, 6.2832); x.fill(); x.fillStyle = foe.ball; x.beginPath(); x.arc(px(gx, gy) - 5 * S, py(gy) - 46 - Math.sin(f * Math.PI) * 330, 17 * S, 0, 6.2832); x.fill(); }
    for (const b of bombs) if (b.on) { const s = scaleAt(b.y); x.fillStyle = "rgba(10,4,20,0.4)"; x.beginPath(); x.ellipse(px(b.x, b.y), py(b.y), 40 * s, 24 * s, 0, 0, 6.2832); x.fill(); icon(x, BOMB, px(b.x, b.y), py(b.y) - b.t * 1500 - 20, 56 * s); }
    for (let s = 0; s < 2; s++) { x.beginPath(); for (let i = 0; i < PN; i++) if (qt[i] > 0 && qs[i] === s) { const r = 3 + qt[i] * 12; x.moveTo(qx[i] + r, qy[i]); x.arc(qx[i], qy[i], r, 0, 6.2832); } x.fillStyle = s ? foe.ball : ME.ball; x.fill(); }
    drawInk(x); bossBar(x);
    if (danger > 0.02) { x.globalAlpha = danger * 0.45; x.fillStyle = RED; x.fillRect(0, 230, 12, 1088); x.fillRect(708, 230, 12, 1088); x.fillRect(0, 1300, 720, 18); x.globalAlpha = 1; }
    if (frostT > 0 || turboT > 0) { const cold = frostT > 0; x.globalAlpha = Math.min(0.5, (cold ? frostT : turboT) * 0.5); x.strokeStyle = cold ? "#a8ecff" : YELLOW; x.lineWidth = 14; x.strokeRect(7, 160, 706, 1152); x.globalAlpha = 1; }
    // Kopf: Stufe, Farbfolge, verbleibende Gegner
    x.textAlign = "left"; x.font = font(30); x.fillStyle = WHITE; x.fillText("LEVEL " + level, 28, 58);
    for (let k = 0; k < 7; k++) { const on = (level - 1) % 7; x.fillStyle = FOES[k].a; x.globalAlpha = k <= on ? 1 : 0.35; x.beginPath(); x.arc(40 + k * 27, 88, k === on ? 12 : 8, 0, 6.2832); x.fill(); if (k === on) { x.strokeStyle = WHITE; x.lineWidth = 3; x.stroke(); } } x.globalAlpha = 1;
    if (phase === 1) { const n = alive(1) + reserve; for (let k = 0; k < Math.min(12, n); k++) { const X = 40 + k * 26; rr(x, X - 9, 120, 18, 20, 4); x.fillStyle = foe.a; x.fill(); x.fillStyle = "#dfe5ef"; x.fillRect(X - 9, 120, 18, 5); } }
    if (phase === 0 && level > 1 || phase === 1 && levelT < 0.9) { const a = clamp(phase === 0 ? phaseT * 5 : (0.9 - levelT) * 4, 0, 1); x.globalAlpha = a; label(x, BOSS[(level - 1) % 7], 360, 700, 78, foe.ball, INK); label(x, "LEVEL " + level + " · " + foe.name, 360, 610, 40, WHITE, INK); if (FIELDS[field]) label(x, FIELDS[field], 360, 775, 46, YELLOW, INK); x.globalAlpha = 1; }
    panel(x); ghost(x); hints(x);
    if (sel >= 0 && dragId < 0) { x.globalAlpha = 0.2 + 0.15 * Math.sin(time * 7); x.fillStyle = WHITE; x.beginPath(); for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) if (own[r * C + c] === 0 && !occ[r * C + c] || hand[sel] >= BOMB && hand[sel] !== SHIELD) { const b = r * (C + 1); x.moveTo(cornerX[b + c], rowY[r]); x.lineTo(cornerX[b + c + 1], rowY[r]); x.lineTo(cornerX[b + C + 2 + c], rowY[r + 1]); x.lineTo(cornerX[b + C + 1 + c], rowY[r + 1]); x.closePath(); } x.fill(); x.globalAlpha = 1; }
    if (bad > 0) { x.globalAlpha = bad * 1.6; x.strokeStyle = RED; x.lineWidth = 8; rr(x, 12, 1330, 696, 256, 26); x.stroke(); x.globalAlpha = 1; }
  }
  const intensity = () => clamp((level - 1) / 6 + (core ? (1 - core.hp / core.max) * 0.25 : 0), 0, 1);

  // Eigene Musik: D-dorischer Funk, 16 Takte, Frage und Antwort
  const song = {
    bpm: 118, bpmMax: 154, root: 50, scale: Scales.DORIAN, progression: [0, 3, 0, 3, 0, 3, 2, 6, 2, 6, 0, 3, 2, 6, 3, 4],
    leadWave: Wave.PULSE25, bassWave: Wave.PULSE50, arpWave: Wave.PULSE12, drums: Drums.BREAK, bassStyle: BassStyle.OCTAVE, swing: 0.12, density: 0.55, leadOctave: 1, echo: 0.18, vibrato: 0.3, seed: 37,
    tune: {
      lead: `
        d5 . . f5 . g5 . a5 . . - . a5 . c6 . |
        b5 . . g5 . d5 . g5 . . - . - . - . |
        d5 . . f5 . g5 . a5 . . - . c6 . d6 . |
        b5 . . d6 . b5 . g5 . . - . - . c5 . |
        d5 . . f5 . g5 . a5 . . - . a5 . c6 . |
        b5 . . g5 . d5 . g5 . . - . b5 . c6 . |
        c6 . . a5 . f5 . a5 . . c6 . a5 . . . |
        g5 . . e5 . c5 . e5 . . - . g5 . - . |
        a5 . . . c6 . . . f6 . . e6 . . c6 . |
        g5 . . . c6 . . . e6 . . d6 . . c6 . |
        d6 . . . a5 . . . f5 . g5 . a5 . . . |
        b5 . . . g5 . a5 . b5 . . . d6 . - . |
        a5 . . . c6 . . . f6 . . g6 . . f6 . |
        e6 . . . c6 . . . g5 . . e5 . . g5 . |
        b5 . d6 . g6 . d6 . b5 . d6 . g5 . b5 . |
        c6 . a5 . e5 . a5 . c6 . e6 . - . - .`,
      harmony: `
        - . . . . . . . - . f4 . - . f4 . |
        - . . . . . . . - . g4 . b4 . - . |
        - . . . . . . . - . f4 . - . a4 . |
        - . . . . . . . - . g4 . b4 . d5 . |
        - . a4 . - . a4 . - . f4 . - . f4 . |
        - . b4 . - . b4 . - . g4 . - . g4 . |
        - . a4 . - . a4 . - . c5 . - . c5 . |
        - . g4 . - . g4 . - . c5 . e5 . - . |
        f4 . . . . . . . a4 . . . c5 . . . |
        e4 . . . . . . . g4 . . . c5 . . . |
        f4 . . . . . . . a4 . . . d5 . . . |
        d4 . . . . . . . g4 . . . b4 . . . |
        f4 . . . . . . . a4 . . . c5 . . . |
        e4 . . . . . . . g4 . . . c5 . . . |
        g4 . - . b4 . - . g4 . - . b4 . - . |
        a4 . - . c5 . - . e5 . g5 . - . - .`,
      bassA: "x . . X . . x . X . . x . 5 X .", bassB: "x . X . . x X . x . X . 5 . X .",
      stabs: "..........x..x.. | ....x.....x..... | ..........x..x.. | ....x.....x..... | ..........x..x.. | ....x.....x..... | ..x...x...x..... | ..x...x......... | x............... | x............... | x............... | x............... | x............... | x............... | x...x...x...x... | x...x...x.......",
      kick: "x.....x...x..x..", snare: "....x..x.x..x...", hat: "x.xxx.xox.xxx.xo",
      harmonyWave: Wave.TRI, bassOctave: 1, bassGain: 0.66, leadGain: 1.2, sparkle: true
    }
  };
  const sfx = [
    { wave: Wave.TRI, f0: 520, f1: 780, dur: 0.06, vol: 0.18 },                                       // 0 Karte gewählt
    { wave: Wave.PULSE25, f0: 260, f1: 520, dur: 0.18, vol: 0.24, arp: [0, 7, 12] },                  // 1 Dose aufgestellt
    { wave: Wave.PULSE12, f0: 660, f1: 660, dur: 0.24, vol: 0.22, arp: [0, 4, 7, 12] },               // 2 Tor gebaut
    { wave: Wave.SAW, f0: 200, f1: 130, dur: 0.16, vol: 0.2, crush: 0.4 },                            // 3 geht nicht
    { wave: Wave.TRI, f0: 330, f1: 210, dur: 0.05, vol: 0.18, noise: 0.25 },                          // 4 Gegnerdose getroffen
    { wave: Wave.NOISE, f0: 3600, f1: 260, dur: 0.42, vol: 0.34, noise: 1, crush: 0.3 },              // 5 Gegnerdose platzt
    { wave: Wave.SINE, f0: 1050, f1: 1500, dur: 0.07, vol: 0.13, arp: [0, 7] },                       // 6 Tor vervielfacht
    { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.75, vol: 0.28, arp: [0, 4, 7, 12, 7, 12, 16, 19, 24] },   // 7 Stufe geschafft
    { wave: Wave.PULSE50, f0: 240, f1: 120, dur: 0.12, vol: 0.24, crush: 0.5 },                       // 8 Eimer getroffen
    { wave: Wave.SAW, f0: 190, f1: 42, dur: 0.5, vol: 0.34, noise: 0.7 },                             // 9 Farbbombe
    { wave: Wave.SAW, f0: 420, f1: 50, dur: 1.1, vol: 0.32, noise: 0.25, vibrato: 0.5 },              // 10 Ende
    { wave: Wave.TRI, f0: 500, f1: 90, dur: 0.38, vol: 0.28, noise: 0.3 },                            // 11 eigene Dose verloren
    { wave: Wave.PULSE50, f0: 294, f1: 294, dur: 0.42, vol: 0.22, arp: [0, 3, 7, 10, 12] },           // 12 Gegner landen
    { wave: Wave.SINE, f0: 420, f1: 720, dur: 0.045, vol: 0.09 },                                     // 13 Feld eingefärbt
    { wave: Wave.SINE, f0: 880, f1: 1320, dur: 0.14, vol: 0.13, arp: [0, 5] },                        // 14 Tank voll
    { wave: Wave.SINE, f0: 1900, f1: 700, dur: 0.5, vol: 0.2, arp: [0, 7, 12, 19], vibrato: 0.4 },    // 15 Frost
    { wave: Wave.SAW, f0: 220, f1: 880, dur: 0.4, vol: 0.22, arp: [0, 7, 12] },                       // 16 Turbo
    { wave: Wave.NOISE, f0: 700, f1: 2600, dur: 0.6, vol: 0.22, noise: 1 },                           // 17 Walze
    { wave: Wave.TRI, f0: 180, f1: 620, dur: 0.3, vol: 0.2, noise: 0.2 },                             // 18 Mörser
    { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.4, vol: 0.24, arp: [0, 4, 7, 12, 16] },            // 19 Geschenk
    { wave: Wave.SINE, f0: 1400, f1: 300, dur: 0.35, vol: 0.22, arp: [0, 6, 11, 6], vibrato: 0.6 },   // 20 Zauber, Tinte
    { wave: Wave.PULSE12, f0: 1250, f1: 900, dur: 0.09, vol: 0.18, noise: 0.35, crush: 0.5 },         // 21 Blech
    { wave: Wave.NOISE, f0: 1800, f1: 500, dur: 0.7, vol: 0.28, noise: 1 },                           // 22 Strahl, Feuer
    { wave: Wave.SAW, f0: 230, f1: 260, dur: 0.45, vol: 0.18, vibrato: 0.9 },                         // 23 Bienen
    { wave: Wave.SAW, f0: 150, f1: 70, dur: 0.6, vol: 0.3, noise: 0.35, vibrato: 0.5 },               // 24 Bossgebrüll
    { wave: Wave.PULSE25, f0: 392, f1: 392, dur: 0.6, vol: 0.28, arp: [0, 4, 7, 12, 16, 19, 24] }     // 25 Boss besiegt
  ];

  const game = {
    info: {
      id: 29, key: "paintsiege", title: "Paint Siege", inspiredBy: "Color Clash",
      howToDe: "Zielen: übers Feld ziehen. Karten auf deine Farbe ziehen: Dosen schießen, Tore vermehren Kugeln.",
      howToEn: "Aim: drag across the board. Drag cards onto your color: cans shoot, gates multiply paintballs."
    },
    theme: { bg: "#22103a", panel: "rgba(66,30,112,0.8)", text: "#ffffff", accent: "#2fe8d8", accent2: "#ffd84a", font: "bold sans-serif" },
    portrait: true, song: song, sfx: sfx, host: null,
    reset: reset, update: update, render: render, touchDown: touchDown, touchMove: touchMove, touchUp: touchUp, intensity: intensity,
    debug() { return { B, bees, inkT, BOSS, drawBoss, FOES, field, crate, frostT, turboT, WIDE, level, phase, time, levelT, energy, hand, things, gates, own, occ, core, bn, count, kills, reserve, C, R, HOME, COST, MULT, px, py, CARD_X, CARD_W, CARD_T, LIFT, findSpot, spot, bx, by, vx, vy, bs, sel }; }
  };
  Arcade.register(game);
})();
