"use strict";
// Cakeworld – feste Runde von 42,5 s: Wellen, Kuchenschlange, Kreuzfeuer, Ringe, Kuchenregen, Riesentorten zum Zerschneiden und das große Cakeplosion-Finale
(function () {
  const PI = Math.PI, TAU = PI * 2, RAD = PI / 180, W = 1600, H = 720, U = 720;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, smooth = k => k * k * (3 - 2 * k), fl = Math.floor;
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + (b || 0) * 311.7) * 43758.5453; return s - fl(s); };
  let host = null;

  // ---------- Sorten ----------
  const CUP = 0, TORTE = 1, BERRY = 2, DONUT = 3, MACARON = 4, ROLL = 5, GOLD = 6, ICE = 7, ROCKET = 8, BURNT = 9;
  const VARS = [4, 4, 1, 4, 4, 2, 1, 1, 1, 1], RAD0 = [0.084, 0.09, 0.07, 0.082, 0.074, 0.08, 0.08, 0.088, 0.088, 0.086].map(v => v * U);
  const COL = ["#ff8fc0", "#7fe0c0", "#b99cff", "#ffe79a", "#7a4430", "#fff6e6", "#f0304e", "#7cc8ff", "#ffc93c", "#3a2a28", "#ffffff", "#ff9d5c"];
  const SPLAT = [[0, 1, 2, 3], [0, 4, 1, 3], [6], [0, 4, 5, 7], [0, 1, 2, 11], [6, 4], [8], [7], [8], [9]];

  // ---------- Ablauf ----------
  const END = 42.5, LAST = 41.75, FINALE = 32.3;
  const cakes = Array.from({ length: 110 }, () => ({ on: false, t: 0, v: 0, r: 1, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, m: 0, age: 0, p0: 0, p1: 0, p2: 0, p3: 0, p4: 0, p5: 0, free: false, seen: false, zap: 0, hot: 0, calm: 0 }));
  const halves = Array.from({ length: 120 }, () => ({ on: false, t: 0, v: 0, r: 1, x: 0, y: 0, vx: 0, vy: 0, a: 0, va: 0, q: 0, s: 0, age: 0 })); let halfI = 0;
  const bits = Array.from({ length: 320 }, () => ({ t: 0, x: 0, y: 0, vx: 0, vy: 0, z: 1, c: 0 })); let bitI = 0;
  const splats = Array.from({ length: 34 }, () => ({ t: 0, x: 0, y: 0, z: 1, a: 0, c: 0 })); let splatI = 0;
  const slashes = Array.from({ length: 24 }, () => ({ t: 0, x: 0, y: 0, a: 0, l: 1 })); let slashI = 0;
  const waves = Array.from({ length: 8 }, () => ({ t: 9, x: 0, y: 0, z: 1 })); let waveI = 0;
  const smoke = Array.from({ length: 40 }, () => ({ t: 0, d: 1, x: 0, y: 0, vx: 0, vy: 0, z: 1 })); let smokeI = 0;
  const bigs = Array.from({ length: 3 }, () => ({ on: false, x: 0, y: 0, ty: 0, r: 1, art: 0, age: 0, hang: 0, cuts: 0, need: 1, base: 0, burnt: 0, fuse: 0, wob: 0, lines: Array.from({ length: 26 }, () => ({ a: 0, o: 0 })), cool: 0, last: false }));
  const FN = 10, TN = 18, fing = Array.from({ length: FN }, () => ({ on: false, x: 0, y: 0, acc: 0, n: 0, h: 0, tx: new Float32Array(TN), ty: new Float32Array(TN), tt: new Float32Array(TN) }));
  const plan = []; let planI = 0;
  let T = 0, clock = 0, over = false, dead = 0, lives = 3, heat = 0, mult = 1, multPop = 0, heartPop = 0, combo = 0, comboT = 0, comboX = 0, comboY = 0, comboPop = 0, slowT = 0, boom = 0, speed = 1, flash = 0, flashC = 0, rays = 0, rayX = 0, rayY = 0, ice = 0, zoom = 0, night = 0, cutSfx = 0, swoosh = 0, missGlow = 0, lastTick = 0, hype = 0, stars = 0, safe = 0, ember = 0;
  const stat = { cut: 0, miss: 0, burnt: 0, big: 0, maxCombo: 0, bonus: 0, sent: 0, bounce: 0 };
  const R0 = () => host.rnd.nextFloat(), R1 = () => R0() * 2 - 1, RI = n => host.rnd.nextInt(n), G = 1.75 * U;
  const GAP = 175, LEVEL = [0, 14, 36, 66, 104];

  const at = (t, fn, a, b) => plan.push({ t, fn, a, b });
  function reset() {
    host = game.host; for (const L of [cakes, halves, bigs]) for (const o of L) o.on = false; for (const L of [bits, splats, slashes, smoke]) for (const o of L) o.t = 0; for (const o of waves) o.t = 9; for (const f of fing) { f.on = false; f.n = 0; }
    T = clock = 0; over = false; dead = 0; lives = 3; heat = 0; mult = 1; multPop = heartPop = combo = comboT = comboPop = slowT = boom = flash = rays = ice = zoom = night = cutSfx = swoosh = missGlow = lastTick = hype = stars = safe = ember = 0; speed = 1;
    for (const k in stat) stat[k] = 0;
    plan.length = 0; planI = 0;
    at(0.35, toss, 1); at(1.15, toss, 2); at(2.15, toss, 3); at(3.35, fan, 5);
    const ev = [snake, cross, ringsUp, rain]; for (let i = 3; i > 0; i--) { const j = RI(i + 1), q = ev[i]; ev[i] = ev[j]; ev[j] = q; }
    at(4.9, ev[0]); at(8.5, toss, 5, ICE); at(10.3, bigOne); at(15.7, ev[1]); at(19.3, trio); at(23.6, ev[2]); at(27.1, toss, 8, ROCKET); at(29, ev[3]); at(FINALE, () => { host.sfx(11); hype = 1; }); at(FINALE + 0.5, finale);
    plan.sort((a, b) => a.t - b.t); buildArt();
  }

  // ---------- Kuchen ins Spiel bringen ----------
  function put(t, x, y, m, k) { let o = null; for (const q of cakes) if (!q.on) { o = q; break; } if (!o) return null; o.on = true; o.t = t; o.v = RI(VARS[t]); o.r = RAD0[t] * (k || 1); o.x = x; o.y = y; o.vx = o.vy = 0; o.a = R1() * 20; o.va = (R0() < 0.5 ? -1 : 1) * (25 + R0() * 90); o.m = m; o.age = 0; o.free = false; o.seen = false; o.zap = 0; o.hot = t === BURNT && T < ember ? 2 : 0; o.calm = 0; if (t !== BURNT) stat.sent++; return o; }
  const any = () => RI(6);
  function throwUp(t, x, peak, tx, k) { const o = put(t, x, H + 90, 0, k); if (!o) return o; o.vy = -Math.sqrt(2 * G * (o.y - peak)); o.vx = (tx - x) / (-o.vy / G); return o; }
  const later = (d, fn) => { const q = { t: T + d, fn }; let i = planI; while (i < plan.length && plan[i].t <= q.t) i++; plan.splice(i, 0, q); };
  /** Welle aus n Kuchen; mit Sonderkuchen kommen Verbrannte dazu */
  function toss(n, special) {
    const list = Array.from({ length: n }, any); if (special !== undefined) { list.splice(1 + RI(2), 0, special); list.push(BURNT); if (special === ROCKET) list.splice(3, 0, BURNT); }
    const x0 = W * (0.16 + R0() * 0.12), dx = (W * 0.62) / Math.max(1, list.length - 1), rev = R0() < 0.5;
    list.forEach((t, i) => later(i * (special === ROCKET ? 0.05 : 0.11), () => { let x = list.length < 2 ? W * (0.35 + R0() * 0.3) : x0 + dx * i + R1() * 30; if (rev) x = W - x; throwUp(t, x, H * (0.2 + R0() * 0.2), lerp(x, W / 2, 0.15 + R0() * 0.3)); host.sfx(5); }));
  }
  /** Fächer: alle erreichen gleichzeitig denselben Bogen, ein Wisch reicht */
  function fan(n) { const t = any(), up = R0() < 0.5; for (let i = 0; i < n; i++) { const k = i / (n - 1) - 0.5; throwUp(t, W / 2 + k * 240, H * (0.26 + (up ? 1 : -1) * (k * k * 0.5 - 0.06)), W / 2 + k * 900); } host.sfx(5); }
  /** Kuchenschlange: einzeln oder als Zopf aus beiden Richtungen, am Ende Gold */
  function snake() {
    const two = R0() < 0.5, dir = R0() < 0.5 ? 1 : -1, n = two ? 9 : 17, t = RI(2) ? MACARON : DONUT, t2 = [CUP, TORTE, BERRY, ROLL][RI(4)], w = two ? 1 : 1.3 + R0() * 0.5, ph = R0() * TAU;
    for (let s = 0; s < (two ? 2 : 1); s++) for (let i = 0; i < n; i++) { const o = put(i === n - 1 ? GOLD : i % 2 ? t : t2, -200, -200, 2, 0.92); if (!o) return; o.p0 = -i * (two ? 0.085 : 0.066); o.p1 = s ? -dir : dir; o.p2 = w; o.p3 = s ? ph + PI : ph; o.p4 = two ? 0.19 : 0.23; }
    host.sfx(13);
  }
  /** Kreuzfeuer: aus beiden Seiten, dazwischen Verbrannte */
  function cross() { for (let i = 0; i < 18; i++) later(i * 0.15, () => { const d = i % 2 ? 1 : -1, t = i % 6 === 4 ? BURNT : i === 17 ? GOLD : i % 3 ? DONUT : any(), y = H * (0.34 + 0.4 * R0()), o = put(t, d > 0 ? -90 : W + 90, y, 0); if (!o) return; o.vx = d * (620 + R0() * 260); o.vy = -(430 + R0() * 200); o.va = d * (200 + R0() * 200); o.free = false; host.sfx(5); }); }
  /** Ringe: sechs Kuchen um einen Verbrannten, zuletzt Gold im Kreis von Verbrannten */
  function ringsUp() { const f = R0() < 0.5 ? 0.3 : 0.7; [f, 1 - f, 0.5].forEach((fx, k) => later([0, 1, 2.3][k], () => { const t = any(), last = k === 2, n = last ? 4 : 7, vy = -Math.sqrt(2 * G * 0.72 * (H * 0.86)), a0 = R0() * TAU, w = (R0() < 0.5 ? -1 : 1) * (last ? 1.3 : 1.9); for (let i = 0; i <= n; i++) { const mid = i === n, o = put(last ? mid ? GOLD : BURNT : mid ? BURNT : t, W * fx, H + 250, 3, last && !mid ? 0.9 : 1); if (!o) return; o.p0 = W * fx; o.p1 = vy; o.p2 = mid ? 0 : last ? 172 : 165; o.p3 = a0 + i / n * TAU; o.p4 = w; o.p5 = (0.5 - fx) * 200; } host.sfx(13); })); }
  /** Kuchenregen an Papierschirmchen, als schräger Vorhang */
  function rain() { const d = R0() < 0.5, n = 20, bad = RI(3); for (let i = 0; i < n; i++) { const c = i % 10, row = fl(i / 10), o = put(i % 7 === 3 + bad ? BURNT : i === n - 1 ? GOLD : any(), W * (0.1 + 0.8 * c / 9), -100 - (d ? c : 9 - c) * 38 - row * 430, 4, 0.95); if (!o) return; o.p0 = o.x; o.p1 = 330; o.p2 = R0() * TAU; o.va = 0; o.a = 0; } host.sfx(13); }

  // ---------- Riesentorten ----------
  function big(i, x, y, r, art, need, hang, base, burnt, last) { const b = bigs[i]; b.on = true; b.x = x; b.ty = y; b.y = H + r * 1.6; b.r = r; b.art = art; b.age = 0; b.hang = hang; b.cuts = 0; b.need = need; b.base = base; b.burnt = burnt; b.fuse = 0; b.wob = 0; b.cool = 0; b.last = !!last; host.sfx(12); }
  function bigOne() { big(0, W / 2, H * 0.52, 172, RI(2), 11, 2.9, 12, 3); }
  function trio() { [0.2, 0.5, 0.8].sort(() => R0() - 0.5).forEach((f, i) => later(i * 0.3, () => big(i, W * f, H * (f === 0.5 ? 0.44 : 0.56), 104, i % 2, 4, 2.5 - i * 0.15, 4, i === 1 ? 1 : 0))); }
  function finale() { big(0, W / 2, H * 0.5, 205, 2, 24, 4.1, 16, 0, true); }
  function bigCut(b, x, y, ang) {
    const l = b.lines[b.cuts % b.lines.length]; l.a = ang; l.o = clamp((x - b.x) * -Math.sin(ang) + (y - b.y) * Math.cos(ang), -b.r * 0.6, b.r * 0.6) / b.r; b.cuts++; b.wob = 1; b.cool = 0.065; stat.big++; host.addScore(15 * mult); gain(0.5);
    host.sfx(b.cuts % 2 ? 14 : 15); host.shake(0.12 + 0.2 * b.cuts / b.need); slash(x, y, ang, b.r * 1.9);
    for (let i = 0; i < 9; i++) bit(x, y, Math.cos(ang) * (R0() * 500) + R1() * 300, Math.sin(ang) * (R0() * 500) + R1() * 300 - 160, 0.7 + R0() * 0.7, [0, 5, 6, 8][i % 4], 0.7); if (b.cuts % 3 === 0) splat(x + R1() * 200, y + R1() * 120, 0.8 + R0() * 0.6, b.art === 1 ? 4 : 5);
    if (b.cuts >= b.need && !b.fuse) { b.fuse = 0.42; host.sfx(16); }
  }
  /** Cakeplosion: je mehr Schnitte, desto mehr Kuchen; sie schweben kurz über das ganze Bild und fallen dann */
  function explode(b) {
    b.on = false; const full = b.cuts >= b.need, small = b.r < 150, n = Math.round(b.base + b.cuts * (b.last ? 1.25 : small ? 1 : 1)), A = small ? 330 : 690, B = small ? 210 : 265, off = R0() * TAU, bad = [], k = b.last ? 0.78 : 0.86;
    for (let i = 0; i < n; i++) { const q = Math.sqrt((i + 0.7) / n), a = off + i * 2.39996, t = i < b.burnt ? BURNT : full && (i === n - 1 || b.last && i >= n - 4) ? GOLD : any(), o = put(t, b.x, b.y, 1, t === BURNT ? 0.9 : k); if (!o) break; o.p0 = b.x; o.p1 = b.y; o.p2 = clamp(b.x + Math.cos(a) * A * q + R1() * 22, 75, W - 75); o.p3 = clamp((small ? b.y : H * 0.5) + Math.sin(a) * B * q + R1() * 18, H * 0.16, H * 0.88); o.p4 = 0.55 + R0() * 0.35 + (b.last ? 0.25 : 0); o.va *= 2;
      if (i < b.burnt) { const w = off + i / b.burnt * TAU; o.p2 = clamp(b.x + Math.cos(w) * A * 0.98, 90, W - 90); o.p3 = clamp((small ? b.y : H * 0.5) + Math.sin(w) * B * 0.98, H * 0.2, H * 0.84); o.p4 = 0.5; bad.push(o); }
      else for (const z of bad) { const dx = o.p2 - z.p2, dy = o.p3 - z.p3, d = Math.hypot(dx, dy) || 1; if (d < GAP) { o.p2 = clamp(z.p2 + dx / d * GAP, 60, W - 60); o.p3 = clamp(z.p3 + dy / d * GAP, H * 0.14, H * 0.9); } } }
    for (let i = 0; i < (small ? 24 : 70); i++) { const a = R0() * TAU, s = 300 + R0() * (small ? 700 : 1300); bit(b.x, b.y, Math.cos(a) * s, Math.sin(a) * s - 200, 0.7 + R0() * 1.3, RI(12), 1.1); } for (let i = 0; i < (small ? 3 : 9); i++) splat(b.x + R1() * b.r * 3.2, b.y + R1() * b.r * 1.5, 1.2 + R0() * 1.2, [0, 5, 3, 1][i % 4]);
    wave(b.x, b.y, small ? 0.8 : 1.7); rays = small ? Math.max(rays, 0.5) : 1; rayX = b.x; rayY = b.y; flash = small ? 0.3 : 0.6; flashC = 0; host.shake(small ? 0.55 : 1); host.sfx(small ? 18 : 17); boom = small ? Math.max(boom, 0.35) : 1;
    if (small) for (const o of bigs) if (o.on && o.age > 0.5 && !o.fuse) { o.cuts++; o.wob = 1; if (o.cuts >= o.need) o.fuse = 0.28; }
  }

  // ---------- Wirkung ----------
  const bit = (x, y, vx, vy, t, c, z) => { const b = bits[bitI = (bitI + 1) % bits.length]; b.x = x; b.y = y; b.vx = vx; b.vy = vy; b.t = t; b.c = c; b.z = z * (0.5 + R0()); };
  const splat = (x, y, z, c) => { const s = splats[splatI = (splatI + 1) % splats.length]; s.x = x; s.y = y; s.z = z; s.c = c; s.a = R0() * TAU; s.t = 1; };
  const slash = (x, y, a, l) => { const s = slashes[slashI = (slashI + 1) % slashes.length]; s.x = x; s.y = y; s.a = a; s.l = l; s.t = 1; };
  const wave = (x, y, z) => { const w = waves[waveI = (waveI + 1) % waves.length]; w.x = x; w.y = y; w.z = z; w.t = 0; };
  const puff = (x, y, n, z) => { for (let i = 0; i < n; i++) { const s = smoke[smokeI = (smokeI + 1) % smoke.length], a = R0() * TAU, v = 60 + R0() * 340 * z; s.x = x; s.y = y; s.vx = Math.cos(a) * v; s.vy = Math.sin(a) * v - 60; s.d = s.t = 0.7 + R0() * 0.9 * z; s.z = (50 + R0() * 90) * z; } };
  function gain(n) { heat = Math.min(125, heat + n); let m = 1; while (m < 5 && heat >= LEVEL[m]) m++; if (m > mult) { multPop = 1; host.sfx(6); } mult = m; }
  function drop(n) { heat = Math.max(0, heat - n); let m = 1; while (m < 5 && heat >= LEVEL[m]) m++; if (m < mult) multPop = -1; mult = m; }
  function cut(o, ang) {
    const t = o.t; if (t !== BURNT || o.hot) o.on = false;
    if (t === BURNT && !o.hot) { bounce(o, ang); return; }
    if (t === BURNT) { stat.burnt++; lives--; heartPop = 1; combo = 0; safe = 1; drop(Math.max(8, heat - LEVEL[Math.max(0, mult - 2)])); flash = 0.4; flashC = 1; host.shake(0.9); host.sfx(4); puff(o.x, o.y, 12, 0.9); for (let i = 0; i < 14; i++) { const a = R0() * TAU, s = 200 + R0() * 600; bit(o.x, o.y, Math.cos(a) * s, Math.sin(a) * s, 0.8, i % 2 ? 9 : 11, 1); } if (lives <= 0) die(); return; }
    stat.cut++; gain(1); host.addScore((t === GOLD ? 50 : 10) * mult); const c = SPLAT[t][o.v % SPLAT[t].length];
    slash(o.x, o.y, ang, o.r * 3.6); const many = combo > 8 ? 5 : 9; for (let i = 0; i < many; i++) { const a = ang + R1() * 0.9 + (i % 2 ? PI : 0), s = 140 + R0() * 520; bit(o.x, o.y, Math.cos(a) * s + o.vx * 0.3, Math.sin(a) * s - 120, 0.45 + R0() * 0.5, i % 3 ? c : (c + i) % 12, 0.8); } splat(o.x, o.y, o.r / 62 * (0.8 + R0() * 0.5), c);
    // Schnitt entlang der nächstgelegenen Achse des Kuchens: Hälften sind Ausschnitte desselben Bildes
    let rel = ang - o.a * RAD, q = Math.round(rel / (PI / 4)), snap = ang - q * PI / 4; q = ((q % 4) + 4) % 4; const nx = -Math.sin(ang), ny = Math.cos(ang);
    for (let s = -1; s < 2; s += 2) { const p = halves[halfI = (halfI + 1) % halves.length]; p.on = true; p.t = t; p.v = o.v; p.r = o.r; p.x = o.x + nx * s * 4; p.y = o.y + ny * s * 4; p.vx = o.vx * 0.5 + nx * s * 230; p.vy = Math.min(o.vy * 0.4, 0) + ny * s * 230 - 110; p.a = ang; p.q = q; p.s = s; p.va = s * (2 + R0() * 3); p.age = 0; }
    combo++; comboT = 0.27; comboX = o.x; comboY = o.y; comboPop = 1; stat.maxCombo = Math.max(stat.maxCombo, combo);
    if (t === GOLD) { host.sfx(7); host.popup(o.x, o.y - 50, "+" + 50 * mult, "#e09a00"); wave(o.x, o.y, 0.45); for (let i = 0; i < 16; i++) { const a = R0() * TAU, s = 200 + R0() * 500; bit(o.x, o.y, Math.cos(a) * s, Math.sin(a) * s, 0.9, 8, 0.9); } }
    else if (t === ICE) { slowT = 2.6; host.sfx(8); wave(o.x, o.y, 1.1); flash = 0.35; flashC = 2; }
    else if (t === ROCKET) { host.sfx(9); wave(o.x, o.y, 1.4); rays = 0.8; rayX = o.x; rayY = o.y; flash = 0.45; flashC = 0; stars = 1; let k = 0; for (const p of cakes) if (p.on && !p.zap && p.y < H + 20) p.zap = 0.05 + 0.045 * k++; }
    else if (clock - cutSfx > 0.034) { cutSfx = clock; host.sfx([1, 2, 3, 19, 20, 21][Math.min(5, fl((combo - 1) / 2))]); }
  }
  /** Harte Kruste: der erste Treffer prallt ab. Der Verbrannte fliegt quer aus der Wischbahn, glüht auf und ist ab dann scharf. */
  function bounce(o, ang) {
    stat.bounce++; drop(5); const nx = -Math.sin(ang), ny = Math.cos(ang), side = nx * (o.x - W / 2) + ny * (o.y - H / 2) >= 0 ? 1 : -1; o.hot = 1; o.calm = 0.3; o.m = 0; o.free = true; o.vx = nx * side * 300 + Math.cos(ang) * 120; o.vy = Math.min(-450, ny * side * 160 - 760); o.va = (o.vx > 0 ? 1 : -1) * 420;
    ember = T + 3;   // Glut springt 3 s lang auf alle anderen Verbrannten über: der erste Fehler warnt, der zweite kostet
    for (const p of cakes) if (p.on && p.t === BURNT && !p.hot) { p.hot = 2; p.calm = Math.max(p.calm, 0.35); for (let i = 1; i < 9; i++) { const k = i / 9; bit(lerp(o.x, p.x, k), lerp(o.y, p.y, k), (p.x - o.x) * 1.2, (p.y - o.y) * 1.2 - 60, 0.35 + 0.3 * k, i % 2 ? 11 : 8, 0.7); } }
    endCombo(); host.sfx(26); host.shake(0.25); wave(o.x, o.y, 0.28); for (let i = 0; i < 12; i++) { const a = R0() * TAU, s = 220 + R0() * 480; bit(o.x, o.y, Math.cos(a) * s, Math.sin(a) * s - 80, 0.4 + R0() * 0.3, i % 3 ? 11 : 8, 0.55); }
  }
  function endCombo() { if (combo >= 3) { const b = Math.round(combo * Math.min(combo, 25) * 0.3) * 5; stat.bonus += b; host.addScore(b); host.popup(clamp(comboX, 120, W - 120), clamp(comboY - 70, 130, H - 60), "+" + b, "#ff3d8f"); if (combo >= 5) { host.sfx(10); wave(comboX, comboY, 0.5); } } combo = 0; }
  function die() { dead = 1.3; endCombo(); host.sfx(22); }

  // ---------- Bewegung ----------
  function update(dt) {
    if (over) return; clock += dt; T += dt;
    safe = Math.max(0, safe - dt); boom = Math.max(0, boom - dt / 1.15); slowT = Math.max(0, slowT - dt); ice += ((slowT > 0 ? 1 : 0) - ice) * Math.min(1, dt * 7);
    const want = (dead ? 0.35 : 1) * (slowT > 0 ? 0.42 : 1) * (1 - 0.62 * smooth(boom)); speed += (want - speed) * Math.min(1, dt * 14); const sd = dt * speed;
    multPop = Math.abs(multPop) < 0.02 ? 0 : multPop * Math.exp(-dt * 4); heartPop = Math.max(0, heartPop - dt * 1.4); comboPop = Math.max(0, comboPop - dt * 6); flash = Math.max(0, flash - dt * 2.6); rays = Math.max(0, rays - dt * 0.75); missGlow = Math.max(0, missGlow - dt * 2); stars = Math.max(0, stars - dt); night += ((T > FINALE - 0.6 ? 1 : 0) - night) * Math.min(1, dt * 2.2);
    if (dead) { dead -= dt; fx(dt, sd); if (dead <= 0) { over = true; host.gameOver(); } return; }
    while (planI < plan.length && plan[planI].t <= T) { const q = plan[planI++]; q.fn(q.a, q.b); }
    // Schon alles erwischt? Dann gibt es sofort Nachschub statt Leerlauf
    if (T > 4 && !bigs.some(b => b.on) && !cakes.some(o => o.on && o.t !== BURNT)) { if (planI < plan.length) { if (plan[planI].t - T > 0.8) toss(3); } else if (T > FINALE + 2 && LAST - T > 1.35) { toss(7); } }
    let z = 0;
    for (const b of bigs) if (b.on) {
      b.age += dt; b.cool -= dt; b.wob = Math.max(0, b.wob - dt * 4); const k = clamp(b.age / 0.5, 0, 1), back = 1 + 1.7 * Math.pow(k - 1, 3) + 0.7 * Math.pow(k - 1, 2); b.y = lerp(H + b.r * 1.6, b.ty, back) + Math.sin(b.age * 2.6) * 7; z = Math.max(z, b.r < 150 ? 0.15 : 0.3 + 0.7 * b.cuts / b.need);
      if (b.fuse) { b.fuse -= dt; if (b.fuse <= 0) explode(b); } else if (b.age > b.hang) { b.fuse = 0.42; host.sfx(16); }
    }
    zoom += (z - zoom) * Math.min(1, dt * 5);
    for (const o of cakes) if (o.on) {
      const x0 = o.x, y0 = o.y; o.age += sd; o.a += o.va * sd; o.calm = Math.max(0, o.calm - dt); if (o.hot === 2 && T > ember) o.hot = 0; let gone = false;
      if (o.zap > 0) { o.zap -= dt; if (o.zap <= 0) { if (o.t === BURNT) { o.on = false; puff(o.x, o.y, 5, 0.6); } else cut(o, R0() * PI); continue; } }
      switch (o.m) {
        case 0: o.vy += G * sd; o.x += o.vx * sd; o.y += o.vy * sd; if (o.hot === 1) { if (o.y < 62 && o.vy < 0) { o.y = 62; o.vy *= -0.15; } if (o.x < 70 && o.vx < 0 || o.x > W - 70 && o.vx > 0) o.vx *= -0.7; } gone = o.vy > 0 && o.y > H + o.r * 1.3; break;
        case 1: { const k = 1 - Math.exp(-o.age * 5.5); o.x = lerp(o.p0, o.p2, k); o.y = lerp(o.p1, o.p3, k) + Math.sin(o.age * 3 + o.p2) * 5; if (o.age > o.p4) { o.m = 0; o.vx = (o.p2 - W / 2) * 0.12; o.vy = -60; o.free = true; } break; }
        case 2: { const q = o.p0 + o.age * 0.5, X = -0.08 + 1.16 * q; o.x = (o.p1 > 0 ? X : 1 - X) * W; o.y = H * (0.5 + o.p4 * Math.sin(q * o.p2 * TAU + o.p3)); gone = X > 1.1; break; }
        case 3: { const t = o.age * 0.85; o.p3 += o.p4 * sd; o.x = o.p0 + o.p5 * t + Math.cos(o.p3) * o.p2; const cy = H + 190 + o.p1 * t + G * 0.36 * t * t; o.y = cy + Math.sin(o.p3) * o.p2; gone = t > 1 && cy > H + 260; break; }
        case 4: o.y += o.p1 * sd * (o.y < 0 ? 1.5 : 1); o.x = o.p0 + Math.sin(o.age * 2.2 + o.p2) * 26; o.a = Math.cos(o.age * 2.2 + o.p2) * 12; gone = o.y > H + o.r * 1.3; break;
      }
      if (o.m && sd > 0) { o.vx = (o.x - x0) / sd; o.vy = (o.y - y0) / sd; if (Math.abs(o.vx) > 1500) o.vx = 0; if (Math.abs(o.vy) > 1500) o.vy = 0; }
      if (gone) { o.on = false; if (o.t !== BURNT) { stat.miss++; if (!o.free) { drop(2); missGlow = 1; if (clock - swoosh > 0.1) { swoosh = clock; host.sfx(23); } } } }
    }
    for (const b of cakes) if (b.on && b.t === BURNT) for (const o of cakes) if (o.on && o.t !== BURNT && o.m === 0) { const dx = o.x - b.x, dy = o.y - b.y, d = Math.hypot(dx, dy) || 1; if (d < GAP) { const k = (GAP - d) / GAP * 420 * sd / d; o.x += dx * k; o.y += dy * k; if (b.m === 0) { b.x -= dx * k * 0.6; b.y -= dy * k * 0.6; } } }
    fx(dt, sd); if (combo > 0) { comboT -= dt; if (comboT <= 0) endCombo(); }
    // Schluss: letzte fünf Sekunden ticken, dann geht alles hoch und jedes übrige Leben zählt
    const left = Math.ceil(LAST - T); if (left <= 5 && left > 0 && left !== lastTick) { lastTick = left; host.sfx(24); }
    if (T >= LAST && lastTick !== -1) { lastTick = -1; for (const b of bigs) if (b.on) explode(b); endCombo(); for (const o of cakes) if (o.on) { o.on = false; puff(o.x, o.y, 1, 0.5); bit(o.x, o.y, 0, -300, 0.7, 8, 1); } if (stat.cut > 15 && lives > 0) { host.addScore(40 * mult * lives); host.popup(140, 165, "+" + 40 * mult * lives, "#ff3d8f"); } rays = 1; rayX = W / 2; rayY = H / 2; flash = 0.5; flashC = 0; stars = 1; host.sfx(25); wave(W / 2, H / 2, 1.8); for (let i = 0; i < 70; i++) { const a = R0() * TAU, s = 200 + R0() * 1200; bit(W / 2, H * 0.55, Math.cos(a) * s, Math.sin(a) * s - 300, 1.2, RI(9), 1); } }
    if (T >= END) { over = true; host.gameOver(); }
  }
  function fx(dt, sd) {
    for (const p of halves) if (p.on) { p.age += sd; p.vy += G * sd; p.x += p.vx * sd; p.y += p.vy * sd; p.a += p.va * sd; if (p.y > H + p.r * 2) p.on = false; }
    for (const b of bits) if (b.t > 0) { b.t -= sd; b.vy += 1100 * sd; b.vx *= 1 - 1.2 * sd; b.x += b.vx * sd; b.y += b.vy * sd; }
    for (const s of splats) if (s.t > 0) { s.t -= dt * 0.55; s.y += dt * 16 * (1 - s.t); } for (const s of slashes) if (s.t > 0) s.t -= dt * 5; for (const w of waves) if (w.t < 9) w.t += dt;
    for (const s of smoke) if (s.t > 0) { s.t -= dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 1 - 2.2 * dt; s.vy = s.vy * (1 - 2.2 * dt) - 40 * dt; }
  }

  // ---------- Finger ----------
  function trail(f, x, y) { f.h = (f.h + 1) % TN; f.tx[f.h] = x; f.ty[f.h] = y; f.tt[f.h] = clock; if (f.n < TN) f.n++; }
  function touchDown(id, x, y) { const f = fing[id]; if (!f || dead) return; f.on = true; f.x = x; f.y = y; f.acc = 0; f.n = 0; trail(f, x, y); }
  function touchMove(id, x, y) {
    const f = fing[id]; if (!f || !f.on || dead || over || T >= LAST) return; const dx = x - f.x, dy = y - f.y, L = Math.hypot(dx, dy); if (L < 8) return; trail(f, x, y);
    if (L > 34 && clock - swoosh > 0.24) { swoosh = clock; host.sfx(0); }
    const near = (X, Y) => { const k = clamp(((X - f.x) * dx + (Y - f.y) * dy) / (L * L), 0, 1); return Math.hypot(f.x + dx * k - X, f.y + dy * k - Y); }, ang = Math.atan2(dy, dx);
    for (const b of bigs) if (b.on && b.age > 0.3 && b.cuts < b.need) { if (near(b.x, b.y) < b.r * 1.02) { f.acc += Math.min(L, b.r); if (f.acc > b.r * 0.85 && b.cool <= 0) { f.acc = 0; bigCut(b, clamp(x, b.x - b.r * 0.7, b.x + b.r * 0.7), clamp(y, b.y - b.r * 0.7, b.y + b.r * 0.7), ang); } } }
    for (const o of cakes) if (o.on && !(o.m === 1 && o.age < 0.16) && !(o.t === BURNT && (safe > 0 || o.calm > 0)) && near(o.x, o.y) < o.r * (o.t === BURNT ? 0.66 : 1.12)) { cut(o, ang); if (dead) return; }
    f.x = x; f.y = y;
  }
  function touchUp(id) { const f = fing[id]; if (f) f.on = false; }

  // ---------- Bilder: alles einmal vorab gezeichnet, im Spiel nur noch kopiert ----------
  const OC = typeof OffscreenCanvas !== "undefined"; let atlas = null, slotOf = [], tints = null, bigArt = [], scenes = [], glows = null; const CELL = 256, AR = 82, COLS = 8;
  const ell = (c, x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }, disc = (c, x, y, r, f) => ell(c, x, y, r, r, f);
  const grad = (c, x0, y0, x1, y1, ...s) => { const g = c.createLinearGradient(x0, y0, x1, y1); s.forEach((v, i) => g.addColorStop(i / (s.length - 1), v)); return g; };
  const rgrad = (c, x, y, r0, r, ...s) => { const g = c.createRadialGradient(x, y, r0, x, y, r); s.forEach((v, i) => g.addColorStop(i / (s.length - 1), v)); return g; };
  function rr(c, x, y, w, h, q) { q = Math.min(q, w / 2, h / 2); c.beginPath(); c.moveTo(x + q, y); c.arcTo(x + w, y, x + w, y + h, q); c.arcTo(x + w, y + h, x, y + h, q); c.arcTo(x, y + h, x, y, q); c.arcTo(x, y, x + w, y, q); c.closePath(); }
  const sprink = (c, x, y, a, l, f) => { c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = f; rr(c, -l, -l * 0.34, l * 2, l * 0.68, l * 0.34); c.fill(); c.restore(); };
  const SPR = ["#ff3b6b", "#35c6f4", "#ffe14d", "#6be07a", "#b66bff", "#ffffff"];
  const PAL = [["#ffc2de", "#ff86bb", "#e85f9c"], ["#c6f6e6", "#84e2c6", "#4fbf9f"], ["#e0d0ff", "#b898ff", "#8d6be0"], ["#fff6cf", "#ffe28c", "#eebb4a"]], CHO = ["#a86a48", "#7b4630", "#55291b"];
  const cherry = (c, x, y, r) => { c.strokeStyle = "#4a8c3c"; c.lineWidth = r * 0.3; c.beginPath(); c.moveTo(x, y - r * 0.6); c.quadraticCurveTo(x + r * 0.3, y - r * 1.9, x + r * 1.3, y - r * 2.1); c.stroke(); disc(c, x, y, r, rgrad(c, x - r * 0.35, y - r * 0.4, 0, r * 1.3, "#ff8a98", "#ee2f4c", "#a8152f")); ell(c, x - r * 0.35, y - r * 0.4, r * 0.26, r * 0.18, "rgba(255,255,255,.85)"); };
  /** Kuchen am Ursprung mit Radius r */
  function drawCake(c, t, v, r) {
    c.lineCap = c.lineJoin = "round";
    switch (t) {
      case CUP: case GOLD: {
        const g = t === GOLD, p = g ? ["#fffbe0", "#ffd95e", "#e29a14"] : PAL[v], w = g ? ["#ffcf4a", "#c97d0a"] : [["#8ee4f5", "#3fa9cf"], ["#ffd977", "#e59a34"], ["#ffb3c8", "#e0678e"], ["#cdb2ff", "#8a63d8"]][v];
        c.beginPath(); c.moveTo(-r * 0.74, 0); c.lineTo(r * 0.74, 0); c.lineTo(r * 0.5, r * 0.92); c.quadraticCurveTo(0, r * 1.02, -r * 0.5, r * 0.92); c.closePath(); c.fillStyle = grad(c, -r * 0.7, 0, r * 0.7, 0, w[0], w[0], w[1]); c.fill();
        c.strokeStyle = "rgba(255,255,255,.45)"; c.lineWidth = r * 0.06; for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(k * r * 0.2, r * 0.14); c.lineTo(k * r * 0.14, r * 0.9); c.stroke(); }
        for (const [y, a, b] of [[0.02, 0.92, 0.3], [-0.28, 0.72, 0.28], [-0.54, 0.48, 0.24], [-0.76, 0.24, 0.18]]) { ell(c, 0, y * r + r * 0.05, a * r, b * r, p[2]); ell(c, 0, y * r, a * r, b * r, grad(c, -a * r, -b * r, a * r, b * r, p[0], p[1], p[1], p[2])); ell(c, -a * r * 0.35, (y - b * 0.35) * r, a * r * 0.38, b * r * 0.24, "rgba(255,255,255,.55)"); }
        for (let i = 0; i < 9; i++) sprink(c, (hash(i, v) * 1.3 - 0.65) * r * (1 - (i % 3) * 0.25), (0.05 - (i % 3) * 0.28) * r, hash(i, 5) * 3, r * 0.085, g ? "#ffffff" : SPR[i % 6]); if (g) { c.fillStyle = "#fff8d0"; c.strokeStyle = "#e09a00"; c.lineWidth = r * 0.05; star(c, 0, -r * 1.02, r * 0.3, r * 0.13); c.fill(); c.stroke(); } else cherry(c, 0, -r * 0.94, r * 0.17); break;
      }
      case TORTE: case ICE: case ROCKET: {
        const p = t === ICE ? ["#f4fdff", "#a8e2ff", "#4ea6e8"] : t === ROCKET ? ["#8d7bff", "#5b3fd6", "#35208f"] : v === 1 ? CHO : PAL[v], top = t === ICE ? "#ffffff" : t === ROCKET ? "#ffe14d" : v === 1 ? "#4b2216" : "#fff8ec";
        ell(c, 0, r * 0.62, r * 0.96, r * 0.27, "#ffffff"); ell(c, 0, r * 0.58, r * 0.9, r * 0.24, p[2]); c.fillStyle = grad(c, -r * 0.9, 0, r * 0.9, 0, p[0], p[1], p[2]); c.fillRect(-r * 0.9, -r * 0.32, r * 1.8, r * 0.9); c.fillStyle = "rgba(255,255,255,.9)"; c.fillRect(-r * 0.9, r * 0.1, r * 1.8, r * 0.1); ell(c, 0, r * 0.58, r * 0.9, r * 0.24, p[1]); c.fillStyle = grad(c, -r * 0.9, 0, r * 0.9, 0, p[0], p[1], p[2]); c.fillRect(-r * 0.9, r * 0.2, r * 1.8, r * 0.38);
        c.fillStyle = top; for (let i = 0; i < 7; i++) { const x = (-0.78 + i * 0.26) * r, l = (0.22 + 0.22 * hash(i, v + 3)) * r; rr(c, x - r * 0.1, -r * 0.34, r * 0.2, l + r * 0.1, r * 0.1); c.fill(); } ell(c, 0, -r * 0.32, r * 0.92, r * 0.25, top); ell(c, -r * 0.2, -r * 0.37, r * 0.55, r * 0.1, v === 1 && t === TORTE ? "rgba(255,255,255,.2)" : "rgba(255,255,255,.75)");
        if (t === ICE) { c.strokeStyle = "#3d9be8"; c.lineWidth = r * 0.1; for (let i = 0; i < 3; i++) { const a = i * PI / 3 + PI / 6, x = Math.cos(a) * r * 0.42, y = Math.sin(a) * r * 0.42; c.beginPath(); c.moveTo(-x, r * 0.2 - y); c.lineTo(x, r * 0.2 + y); c.stroke(); } disc(c, 0, r * 0.2, r * 0.12, "#ffffff"); for (let i = 0; i < 5; i++) { const x = (-0.5 + i * 0.25) * r; c.fillStyle = grad(c, 0, -r * 1.1, 0, -r * 0.3, "#ffffff", "#7cccff"); c.beginPath(); c.moveTo(x - r * 0.13, -r * 0.32); c.lineTo(x + r * 0.02, -r * (0.72 + 0.34 * hash(i, 9))); c.lineTo(x + r * 0.13, -r * 0.32); c.fill(); } }
        else if (t === ROCKET) { c.fillStyle = "#ffe14d"; star(c, 0, r * 0.26, r * 0.33, r * 0.14); c.fill(); for (let i = -1; i < 2; i++) { const x = i * r * 0.42; c.strokeStyle = "#fff"; c.lineWidth = r * 0.07; c.beginPath(); c.moveTo(x, -r * 0.35); c.lineTo(x, -r * 0.8); c.stroke(); disc(c, x, -r * 0.88, r * 0.24, rgrad(c, x, -r * 0.88, 0, r * 0.24, "#ffffff", "#ffd23c", "rgba(255,120,30,0)")); } }
        else for (let i = 0; i < 3; i++) { const x = (i - 1) * r * 0.48, y = -r * (i === 1 ? 0.36 : 0.44); ell(c, x, y, r * 0.2, r * 0.13, "#ffffff"); cherry(c, x, y - r * 0.14, r * 0.15); } break;
      }
      case BERRY: { const P = () => { c.beginPath(); c.moveTo(0, r * 0.98); c.bezierCurveTo(-r * 1.1, r * 0.3, -r * 0.95, -r * 0.75, 0, -r * 0.6); c.bezierCurveTo(r * 0.95, -r * 0.75, r * 1.1, r * 0.3, 0, r * 0.98); c.closePath(); }; P(); c.fillStyle = rgrad(c, -r * 0.3, -r * 0.3, 0, r * 1.4, "#ff8b95", "#f4324d", "#b0132f"); c.fill(); for (let i = 0; i < 15; i++) { const y = -0.35 + fl(i / 4) * 0.3, x = (-0.48 + (i % 4) * 0.32 + (fl(i / 4) % 2) * 0.12) * (1 - Math.max(0, y) * 0.75); ell(c, x * r, y * r, r * 0.05, r * 0.075, "#ffe89a"); } ell(c, -r * 0.42, -r * 0.3, r * 0.16, r * 0.1, "rgba(255,255,255,.6)"); c.fillStyle = "#46b85a"; for (let i = 0; i < 6; i++) { const a = -PI / 2 + (i - 2.5) * 0.62; c.beginPath(); c.moveTo(-r * 0.12, -r * 0.62); c.quadraticCurveTo(Math.cos(a) * r * 0.4, -r * 0.62 + Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.66, -r * 0.5 + Math.sin(a) * r * 0.2); c.quadraticCurveTo(Math.cos(a) * r * 0.3, -r * 0.5, r * 0.12, -r * 0.55); c.fill(); } break; }
      case DONUT: { const p = v === 1 ? CHO : [PAL[0], 0, ["#ffffff", "#f7efff", "#d9c8f0"], ["#c9efff", "#86d2ff", "#4ca2e0"]][v]; c.beginPath(); c.arc(0, 0, r * 0.95, 0, TAU); c.arc(0, 0, r * 0.3, 0, TAU, true); c.fillStyle = rgrad(c, 0, 0, r * 0.3, r * 0.95, "#c98a48", "#f0b66c", "#d08f4a"); c.fill(); c.beginPath(); for (let i = 0; i <= 40; i++) { const a = i / 40 * TAU, q = r * (0.79 + 0.05 * Math.sin(a * 7) + 0.03 * Math.sin(a * 4 + 1)); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); c.arc(0, 0, r * 0.37, 0, TAU, true); c.fillStyle = rgrad(c, -r * 0.3, -r * 0.3, r * 0.1, r * 1.2, p[0], p[1], p[2]); c.fill(); c.strokeStyle = "rgba(255,255,255,.55)"; c.lineWidth = r * 0.09; c.beginPath(); c.arc(0, 0, r * 0.6, PI * 1.05, PI * 1.45); c.stroke(); for (let i = 0; i < 16; i++) { const a = i * 2.4 + v, d = r * (0.48 + 0.24 * hash(i, 2)); sprink(c, Math.cos(a) * d, Math.sin(a) * d, hash(i, 7) * 3, r * 0.085, SPR[(i + v) % (v === 2 ? 5 : 6)]); } break; }
      case MACARON: { const p = [PAL[0], PAL[1], PAL[2], ["#ffd9b0", "#ffa565", "#dd7433"]][v]; ell(c, 0, r * 0.06, r * 0.86, r * 0.3, "#fff6e6"); ell(c, 0, r * 0.1, r * 0.84, r * 0.22, ["#f0304e", "#7a4430", "#fff", "#ffe79a"][v]); for (const s of [1, -1]) { for (let i = 0; i < 11; i++) disc(c, (-0.84 + i * 0.168) * r, s * r * 0.2, r * 0.1, p[2]); c.beginPath(); c.moveTo(-r * 0.93, s * r * 0.24); c.bezierCurveTo(-r * 0.9, s * r * 0.98, r * 0.9, s * r * 0.98, r * 0.93, s * r * 0.24); c.closePath(); c.fillStyle = grad(c, -r, -r * 0.8, r * 0.6, r * 0.8, p[0], p[1], p[2]); c.fill(); } ell(c, -r * 0.3, -r * 0.56, r * 0.32, r * 0.09, "rgba(255,255,255,.65)"); break; }
      case ROLL: { const p = v ? ["#6fc08a", "#fff8ec"] : ["#8a4b30", "#ffdbe8"]; disc(c, 0, 0, r * 0.95, grad(c, -r, -r, r, r, v ? "#a8e6b4" : "#b87850", p[0])); disc(c, 0, 0, r * 0.84, p[1]); c.strokeStyle = p[0]; c.lineWidth = r * 0.17; c.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU * 2.2, q = r * (0.74 - 0.66 * i / 60); c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.stroke(); c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = r * 0.07; c.beginPath(); c.arc(0, 0, r * 0.88, PI * 1.05, PI * 1.5); c.stroke(); break; }
      default: { // verbrannt: schwarz, glühende Risse, Rauchfahne
        ell(c, 0, r * 0.58, r * 0.92, r * 0.26, "#140b0a"); c.fillStyle = grad(c, -r * 0.9, 0, r * 0.9, 0, "#4a3430", "#2a1a18", "#120a09"); c.fillRect(-r * 0.88, -r * 0.3, r * 1.76, r * 0.88); ell(c, 0, -r * 0.3, r * 0.88, r * 0.26, "#3c2924"); for (const [w, f] of [[0.17, "rgba(255,70,10,.6)"], [0.08, "#ffc84a"]]) { c.strokeStyle = f; c.lineWidth = r * w; c.beginPath(); c.moveTo(-r * 0.7, -r * 0.08); c.lineTo(-r * 0.4, r * 0.2); c.lineTo(-r * 0.5, r * 0.5); c.moveTo(-r * 0.4, r * 0.2); c.lineTo(-r * 0.05, r * 0.08); c.lineTo(r * 0.12, r * 0.46); c.moveTo(r * 0.25, -r * 0.12); c.lineTo(r * 0.5, r * 0.2); c.lineTo(r * 0.38, r * 0.5); c.moveTo(-r * 0.3, -r * 0.34); c.lineTo(r * 0.1, -r * 0.26); c.lineTo(r * 0.4, -r * 0.36); c.stroke(); }
        // Totenkopf-freies Warnzeichen: rotes Kreuz aus Glut auf der Oberseite, Brandlöcher
        disc(c, r * 0.62, r * 0.34, r * 0.1, "#0a0505"); disc(c, -r * 0.72, r * 0.3, r * 0.08, "#0a0505"); }
    }
  }
  function star(c, x, y, a, b) { c.beginPath(); for (let i = 0; i < 10; i++) { const q = i % 2 ? b : a, w = -PI / 2 + i * PI / 5; c.lineTo(x + Math.cos(w) * q, y + Math.sin(w) * q); } c.closePath(); }
  /** Riesentorte: Stockwerke [Breite, Höhe, Farbsatz, Guss] von unten nach oben, Einheitsradius r, Mitte am Ursprung */
  function drawBig(c, art, r) {
    const L = art === 2 ? [[1, 0.56, ["#ffffff", "#ffeaf3", "#e7b9d4"], "#ff8fbd"], [0.74, 0.5, ["#ffd7ea", "#ffa6cd", "#d9689f"], "#ffffff"], [0.48, 0.46, ["#ffffff", "#fff3d6", "#e8c487"], "#ffc93c"]] : art === 1 ? [[0.98, 0.72, CHO, "#3d1a10"], [0.66, 0.6, ["#ffe9c9", "#f7c98a", "#c98c4a"], "#6b3420"]] : [[0.98, 0.72, PAL[0], "#fff8ec"], [0.66, 0.6, PAL[1], "#ff8fc0"]];
    let y = art === 2 ? 0.86 : 0.8; ell(c, 0, (y + 0.06) * r, 1.16 * r, 0.25 * r, "#f0d6e6"); ell(c, 0, y * r, 1.16 * r, 0.24 * r, "#ffffff");
    L.forEach(([w, h, p, g], n) => { const e = w * 0.2, body = grad(c, -w * r, 0, w * r, 0, p[0], p[1], p[2]); ell(c, 0, y * r, w * r, e * r, body); c.fillStyle = body; c.fillRect(-w * r, (y - h) * r, 2 * w * r, h * r); c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.ellipse(0, (y - h * 0.45) * r, w * r, e * r, 0, 0, PI); c.ellipse(0, (y - h * 0.58) * r, w * r, e * r, 0, PI, 0, true); c.fill();
      for (let i = 0; i < 17; i++) { const a = PI * i / 16; disc(c, Math.cos(a) * w * r, (y + Math.sin(a) * e) * r, 0.055 * r, i % 2 ? "#ffffff" : g); }
      c.fillStyle = g; for (let i = 0; i < 13; i++) { const a = PI * (0.02 + 0.96 * i / 12), X = Math.cos(a) * w * r, Y = (y - h + Math.sin(a) * e) * r, l = (0.1 + 0.2 * hash(i, n + art * 3)) * r; rr(c, X - 0.055 * r, Y - 0.05 * r, 0.11 * r, l + 0.05 * r, 0.055 * r); c.fill(); } ell(c, 0, (y - h) * r, w * r, e * r, g); ell(c, -w * 0.2 * r, (y - h - 0.02) * r, w * 0.55 * r, e * 0.45 * r, "rgba(255,255,255,.35)");
      if (art === 2) for (let i = 0; i < 7; i++) { const a = PI * (0.1 + 0.8 * i / 6), X = Math.cos(a) * w * 0.97 * r, Y = (y - h * 0.32 + Math.sin(a) * e) * r; c.fillStyle = "#ffc93c"; star(c, X, Y, 0.05 * r, 0.022 * r); c.fill(); }
      y -= h; if (n < L.length - 1) { const q = L[n + 1][0]; for (let i = 0; i < 9; i++) { const a = PI * (0.03 + 0.94 * i / 8); cherry(c, Math.cos(a) * (w + q) * 0.5 * r, (y + Math.sin(a) * (w + q) * 0.1) * r, 0.05 * r); } } });
    const w = L[L.length - 1][0]; if (art === 2) for (let i = 0; i < 5; i++) { const x = (i - 2) * w * 0.36 * r, Y = (y + (i % 2 ? 0.03 : -0.02)) * r; c.fillStyle = grad(c, x - 0.03 * r, 0, x + 0.03 * r, 0, SPR[i], "#ffffff", SPR[i]); rr(c, x - 0.026 * r, Y - 0.25 * r, 0.052 * r, 0.27 * r, 0.02 * r); c.fill(); }
    else { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; ell(c, Math.cos(a) * w * 0.62 * r, (y + Math.sin(a) * w * 0.11) * r, 0.1 * r, 0.075 * r, "#ffffff"); } cherry(c, 0, (y - 0.12) * r, 0.13 * r); }
  }
  /** Landschaft: Tag (0) oder Abend (1) */
  function drawScene(c, n) {
    c.fillStyle = n ? grad(c, 0, 0, 0, H, "#2a1250", "#7a2f86", "#ff7fa6", "#ffc08a") : grad(c, 0, 0, 0, H, "#ffb7d8", "#ffd6e8", "#ffeede", "#fff6dc"); c.fillRect(0, 0, W, H);
    if (n) for (let i = 0; i < 90; i++) { c.globalAlpha = 0.3 + 0.7 * hash(i, 3); disc(c, hash(i, 1) * W, hash(i, 2) * H * 0.45, 1 + 2 * hash(i, 4), "#fff6d8"); } c.globalAlpha = 1;
    disc(c, 1290, 190, 260, rgrad(c, 1290, 190, 30, 260, n ? "rgba(255,230,190,.55)" : "rgba(255,255,240,.9)", "rgba(255,255,255,0)")); disc(c, 1290, 190, 62, n ? "#fff0c8" : "#fffbe8");
    for (const [x, y, s] of [[180, 170, 1], [560, 110, 0.7], [980, 205, 0.85], [1480, 330, 0.7], [380, 300, 0.55]]) { c.fillStyle = n ? "rgba(255,170,210,.28)" : "rgba(255,255,255,.75)"; c.beginPath(); for (const [a, b, q] of [[-90, 10, 40], [-45, -18, 52], [15, -30, 60], [70, -6, 46], [108, 14, 32]]) { c.moveTo(x + a * s + q * s, y + b * s); c.arc(x + a * s, y + b * s, q * s, 0, TAU); } c.fill(); }
    const hill = (y0, am, f, w, ph) => { c.fillStyle = f; c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= W; x += 20) c.lineTo(x, y0 - am * Math.sin(x / w + ph) - am * 0.4 * Math.sin(x / w * 2.3 + ph * 2)); c.lineTo(W, H); c.fill(); };
    const far = (f, list) => { if (!OC) return; const o = new OffscreenCanvas(W, H), e = o.getContext("2d"); if (!e) return; for (const [x, y, s, a] of list) { e.save(); e.translate(x, y); if (a < 2) drawBig(e, a, s); else { e.fillStyle = "#000"; e.fillRect(-4, 0, 8, 90); disc(e, 0, -s * 0.3, s, "#000"); } e.restore(); } e.globalCompositeOperation = "source-in"; e.fillStyle = f; e.fillRect(0, 0, W, H); c.drawImage(o, 0, 0); };
    far(n ? "#8a4796" : "#ffc3da", [[150, 405, 92, 0], [420, 440, 54, 1], [735, 392, 78, 1], [1010, 440, 50, 0], [1190, 380, 104, 0], [1480, 415, 72, 1]]); hill(470, 34, n ? "#a84f9c" : "#ffbbd6", 230, 0.4);
    far(n ? "#9c4797" : "#ffb2d1", [[300, 478, 30, 2], [560, 500, 24, 2], [905, 492, 32, 2], [1370, 484, 28, 2], [40, 492, 30, 2]]); hill(540, 26, n ? "#8d3b8e" : "#ffaccd", 170, 2.1);
    hill(604, 14, n ? "#c05a9c" : "#ffd9e9", 120, 1); c.fillStyle = n ? "#6b2a6e" : "#f58fbb"; c.fillRect(0, 648, W, 80); c.fillStyle = n ? "#ffe0ee" : "#fff8f2"; c.beginPath(); c.moveTo(0, 626); c.lineTo(W, 626); c.lineTo(W, 650); for (let i = 20; i > 0; i--) { const x = i * 80, l = 22 + 34 * hash(i, 8); c.lineTo(x, 650); c.bezierCurveTo(x - 6, 650 + l * 1.3, x - 62, 650 + l * 1.3, x - 68, 650); } c.lineTo(0, 650); c.fill(); for (let i = 0; i < 110; i++) sprink(c, hash(i, 11) * W, 634 + hash(i, 12) * 84, hash(i, 13) * PI, 8, SPR[i % 6]);
    if (n) for (let k = 0; k < 2; k++) { c.strokeStyle = "rgba(40,10,50,.6)"; c.lineWidth = 3; for (let s = 0; s < 4; s++) { const x0 = s * 400 - k * 200, P = q => [x0 + 400 * q, 20 + k * 26 + 190 * q * (1 - q)]; c.beginPath(); for (let i = 0; i <= 16; i++) c.lineTo(...P(i / 16)); c.stroke(); for (let i = 1; i < 8; i++) { const [x, y] = P(i / 8), f = SPR[(i + s) % 5]; c.globalAlpha = 0.45; disc(c, x, y + 8, 26, rgrad(c, x, y + 8, 2, 26, f, "rgba(255,255,255,0)")); c.globalAlpha = 1; ell(c, x, y + 8, 6, 8, f); ell(c, x - 1, y + 6, 2.4, 3.4, "#fff"); } } }
  }
  const CUTF = [["#f7d79c", "#ffb7d2"], ["#f7d79c", "#ffffff"], ["#ffc2c8", "#ffffff"], ["#f6d3a0", "#fff0d0"], ["#ffe6c8", "#ff8fc0"], ["#ffe6ee", "#c98a60"], ["#fff3b0", "#ffc93c"], ["#dff6ff", "#7ccfff"], ["#d6ccff", "#ffe14d"], ["#ff6a1a", "#ffd23c"]];
  function buildArt() {
    if (atlas || !OC) return; const mk = (w, h, f) => { const o = new OffscreenCanvas(w, h), c = o.getContext("2d"); if (!c) return null; f(c); return o; }; let n = 0; const list = []; for (let t = 0; t < 10; t++) { slotOf[t] = list.length; for (let v = 0; v < VARS[t]; v++) for (let q = 0; q < (t === BURNT ? 1 : 2); q++) list.push([t, v, q]); }
    const one = mk(CELL, CELL, () => {}); if (!one) return; const oc = one.getContext("2d");
    atlas = mk(COLS * CELL, Math.ceil(list.length / COLS) * CELL, c => { for (const [t, v, q] of list) { const x = (n % COLS) * CELL, y = fl(n / COLS) * CELL; n++;
      oc.setTransform(1, 0, 0, 1, 0, 0); oc.clearRect(0, 0, CELL, CELL); oc.translate(CELL / 2, CELL / 2); oc.rotate(q * PI / 4); drawCake(oc, t, v, AR);
      // heller Rand (verbrannt: glühend rot) hebt jeden Kuchen vom Hintergrund ab
      const edge = mk(CELL, CELL, e => { for (let i = 0; i < 20; i++) e.drawImage(one, Math.cos(i / 20 * TAU) * (t === BURNT ? 7 : 5), Math.sin(i / 20 * TAU) * (t === BURNT ? 7 : 5)); e.globalCompositeOperation = "source-in"; e.fillStyle = t === BURNT ? "#ff3a1c" : t === GOLD ? "#fff6b8" : "#ffffff"; e.fillRect(0, 0, CELL, CELL); }); c.drawImage(edge, x, y); c.drawImage(one, x, y); } });
    // Kleinteile: 12 Farben × (Klecks, Kugel), dazu Leuchten, Rauch, Schirmchen
    tints = mk(12 * 128, 256, c => { COL.forEach((f, i) => { const x = i * 128 + 64; c.fillStyle = f; c.beginPath(); c.arc(x, 64, 27, 0, TAU); c.fill(); for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + hash(k, i), d = 27 + 24 * hash(k, i + 3), q = 4 + 7 * hash(k, i + 5); c.strokeStyle = f; c.lineWidth = q * 1.1; c.lineCap = "round"; c.beginPath(); c.moveTo(x, 64); c.lineTo(x + Math.cos(a) * d * 0.9, 64 + Math.sin(a) * d * 0.9); c.stroke(); c.fillStyle = f; c.beginPath(); c.arc(x + Math.cos(a) * d * 0.92, 64 + Math.sin(a) * d * 0.92, q, 0, TAU); c.fill(); } c.globalAlpha = 0.45; c.fillStyle = "#fff"; c.beginPath(); c.ellipse(x - 9, 54, 11, 6, -0.5, 0, TAU); c.fill(); c.globalAlpha = 1; disc(c, x, 192, 40, f); ell(c, x - 12, 178, 11, 8, "rgba(255,255,255,.55)"); }); });
    glows = mk(4 * 256, 256, c => { ["rgba(255,40,20,.85)", "rgba(255,226,120,.95)", "rgba(255,255,255,.95)", "rgba(74,52,60,.85)"].forEach((f, i) => { c.fillStyle = rgrad(c, i * 256 + 128, 128, i === 3 ? 30 : 8, 126, f, f.replace(/[\d.]+\)$/, i === 3 ? ".5)" : ".35)"), f.replace(/[\d.]+\)$/, "0)")); c.fillRect(i * 256, 0, 256, 256); }); });
    bigArt = [0, 1, 2].map(a => mk(720, 720, c => { c.translate(360, a === 2 ? 400 : 360); drawBig(c, a, a === 2 ? 250 : 250); })); scenes = [0, 1].map(n => mk(W, H, c => drawScene(c, n)));
  }

  // ---------- Zeichnen ----------
  const HEART = [0, 1, 2], NUM = ["", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], MULT = ["", "×1", "×2", "×3", "×4", "×5"], MCOL = ["", "#b9819c", "#2fb8a0", "#3d8df0", "#a24df0", "#ff3d6e"];
  const dot = (c, k, x, y, z, a, row) => { if (tints) { if (a) { c.save(); c.translate(x, y); c.rotate(a); c.drawImage(tints, k * 128, row * 128, 128, 128, -z, -z, z * 2, z * 2); c.restore(); } else c.drawImage(tints, k * 128, row * 128, 128, 128, x - z, y - z, z * 2, z * 2); } else { c.fillStyle = COL[k]; c.beginPath(); c.arc(x, y, z * 0.6, 0, TAU); c.fill(); } };
  const glow = (c, k, x, y, z) => { if (glows) c.drawImage(glows, k * 256, 0, 256, 256, x - z, y - z, z * 2, z * 2); };
  function cake(c, t, v, r) { if (!atlas) { drawCake(c, t, v, r); return; } const n = slotOf[t] + v * (t === BURNT ? 1 : 2), z = r * CELL / 2 / AR; c.drawImage(atlas, (n % COLS) * CELL, fl(n / COLS) * CELL, CELL, CELL, -z, -z, z * 2, z * 2); }
  function half(c, p) {
    const z = p.r * CELL / 2 / AR, s = p.s; c.save(); c.translate(p.x, p.y); c.rotate(p.a);                      // x = Schnittrichtung, y·s = Seite dieser Hälfte
    if (atlas) { const odd = p.q & 1, n = slotOf[p.t] + p.v * 2 + odd, k = p.q >> 1, sx = (n % COLS) * CELL, sy = fl(n / COLS) * CELL, h = CELL / 2; c.save(); c.rotate(-(k + 0) * PI / 2 - (odd ? PI / 2 : 0)); let q = ((s > 0 ? 1 : 3) + k + (odd ? 1 : 0)) % 4;   // Seite im Kuchenbild: 0 rechts, 1 unten, 2 links, 3 oben
      q = (4 + q) % 4; if (q === 0) c.drawImage(atlas, sx + h, sy, h, CELL, 0, -z, z, z * 2); else if (q === 1) c.drawImage(atlas, sx, sy + h, CELL, h, -z, 0, z * 2, z); else if (q === 2) c.drawImage(atlas, sx, sy, h, CELL, -z, -z, z, z * 2); else c.drawImage(atlas, sx, sy, CELL, h, -z, -z, z * 2, z); c.restore(); }
    const f = CUTF[p.t]; c.lineCap = "round"; c.strokeStyle = f[0]; c.lineWidth = p.r * 0.2; c.beginPath(); c.moveTo(-p.r * 0.68, 0); c.lineTo(p.r * 0.68, 0); c.stroke(); c.strokeStyle = f[1]; c.lineWidth = p.r * 0.07; c.beginPath(); c.moveTo(-p.r * 0.62, 0); c.lineTo(p.r * 0.62, 0); c.stroke(); c.restore();
  }
  function lens(c, x, y, a, l, w) { const X = Math.cos(a), Y = Math.sin(a); c.beginPath(); c.moveTo(x - X * l, y - Y * l); c.quadraticCurveTo(x - Y * w, y + X * w, x + X * l, y + Y * l); c.quadraticCurveTo(x + Y * w, y - X * w, x - X * l, y - Y * l); c.fill(); }
  function drawBigCake(c, b) {
    const k = b.cuts / b.need, f = b.fuse ? 1 - b.fuse / 0.42 : 0, z = b.r * (1 + 0.13 * k + 0.16 * f * f), w = b.wob * Math.sin(b.age * 40) * 0.05 + 0.02 * Math.sin(b.age * 5), sh = (k * 3 + f * 12), x = b.x + Math.sin(b.age * 71) * sh, y = b.y + Math.cos(b.age * 83) * sh;
    c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = 0.25 + 0.55 * Math.max(k, f); glow(c, 1, x, y, z * (2.1 + 0.15 * Math.sin(b.age * 9) + f)); c.restore();
    c.save(); c.translate(x, y); c.scale(1 + w + 0.1 * f, 1 - w); const im = bigArt[b.art], q = z / 250; if (im) c.drawImage(im, -360 * q, -(b.art === 2 ? 400 : 360) * q, 720 * q, 720 * q); else drawBig(c, b.art, z);
    for (let i = 0; i < Math.min(b.cuts, b.lines.length); i++) { const l = b.lines[i], X = -Math.sin(l.a) * l.o * z, Y = Math.cos(l.a) * l.o * z, L = Math.sqrt(1 - l.o * l.o) * z * 0.84; c.fillStyle = "rgba(110,30,50,.5)"; lens(c, X + 2, Y + 3, l.a, L, z * 0.085); c.fillStyle = f ? "#ffffff" : b.art === 1 ? "#fff0d0" : "#fffbe8"; lens(c, X, Y, l.a, L, z * (0.05 + 0.05 * f)); }
    if (b.art === 2) for (let i = 0; i < 5; i++) { const X = (i - 2) * 0.173 * z, Y = -0.95 * z + (i % 2 ? 0.03 : -0.02) * z, h = 1 + 0.25 * Math.sin(clock * 17 + i * 2); ell(c, X, Y, 0.032 * z, 0.06 * z * h, "#ff9a2e"); ell(c, X, Y + 0.014 * z, 0.016 * z, 0.032 * z * h, "#fff6c0"); } c.restore();
    if (f) { c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = f * f; glow(c, 2, x, y, z * 1.5); c.restore(); }
  }
  function render(c) {
    const q = host.quality === undefined ? 2 : host.quality; c.save(); c.lineCap = c.lineJoin = "round"; c.globalAlpha = 1;
    if (scenes[0]) { if (night < 0.99) c.drawImage(scenes[0], 0, 0); if (night > 0.01) { c.globalAlpha = Math.min(1, night); c.drawImage(scenes[1], 0, 0); c.globalAlpha = 1; } } else { c.fillStyle = "#ffe3ee"; c.fillRect(0, 0, W, H); }
    if (zoom > 0.01) { const z = 1 + 0.05 * zoom; c.translate(W / 2, H / 2); c.scale(z, z); c.translate(-W / 2, -H / 2); c.globalAlpha = 0.28 * zoom; c.fillStyle = "#3a0d3c"; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    if (rays > 0) { c.globalAlpha = Math.min(0.5, rays * 0.55); c.fillStyle = "#fffbe0"; c.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + clock * 0.7; c.moveTo(rayX, rayY); c.lineTo(rayX + Math.cos(a) * 1900, rayY + Math.sin(a) * 1900); c.lineTo(rayX + Math.cos(a + 0.2) * 1900, rayY + Math.sin(a + 0.2) * 1900); } c.fill(); c.globalAlpha = 1; }
    for (const s of splats) if (s.t > 0) { c.globalAlpha = Math.min(0.85, s.t * 1.6); dot(c, s.c, s.x, s.y, 78 * s.z * (1.08 - 0.08 * s.t), s.a, 0); } c.globalAlpha = 1;
    for (const p of halves) if (p.on) half(c, p);
    for (const b of bigs) if (b.on) drawBigCake(c, b);
    drawCakes(c, q, false);
    for (const s of slashes) if (s.t > 0) { c.globalAlpha = Math.min(1, s.t * 1.5); c.fillStyle = "#ffffff"; lens(c, s.x, s.y, s.a, s.l * (1.25 - 0.45 * s.t) * 0.62, 15 * s.t + 1); } c.globalAlpha = 1;
    for (let i = 0; i < bits.length; i += q > 0 ? 1 : 2) { const b = bits[i]; if (b.t > 0) { const z = 13 * b.z * Math.min(1, b.t * 3.5); if (z > 0.6) dot(c, b.c, b.x, b.y, z * 1.6, 0, 1); } }
    c.strokeStyle = "#ffffff"; for (const w of waves) if (w.t < 0.55) { const k = w.t / 0.55; c.globalAlpha = (1 - k) * 0.85; c.lineWidth = 34 * (1 - k) * w.z + 1; c.beginPath(); c.arc(w.x, w.y, (40 + 620 * (1 - (1 - k) * (1 - k))) * w.z, 0, TAU); c.stroke(); } c.globalAlpha = 1;
    drawCakes(c, q, true); for (const f of fing) if (f.n > 1) blade(c, f);
    for (const s of smoke) if (s.t > 0) { const k = s.t / s.d; c.globalAlpha = Math.min(1, k * 1.5) * 0.6; glow(c, 3, s.x, s.y, s.z * (1.9 - 0.9 * k)); } c.globalAlpha = 1;
    if (stars > 0 && q > 0) { c.fillStyle = "#fffbe0"; for (let i = 0; i < 26; i++) { const k = (1 - stars) * 1.1 - hash(i, 2) * 0.35; if (k < 0 || k > 0.75) continue; c.globalAlpha = 1 - k / 0.75; star(c, hash(i, 5) * W, (0.1 + 0.6 * hash(i, 6)) * H, 34 * (0.4 + hash(i, 7)) * (0.5 + k), 9 * (0.5 + k)); c.fill(); } c.globalAlpha = 1; }
    c.restore(); c.save(); hud(c); c.restore();
  }
  function drawCakes(c, q, burnt) {
    for (const o of cakes) if (o.on && (o.t === BURNT) === burnt && o.x > -130 && o.x < W + 130 && o.y > -130) {
      if (o.t === BURNT) { if (o.hot) { const z = 0.5 + 0.5 * Math.sin(clock * 30); glow(c, 0, o.x, o.y, o.r * 2.5); c.globalAlpha = 0.45 + 0.5 * z; glow(c, 1, o.x, o.y, o.r * 1.9); c.globalAlpha = 1; } else glow(c, 0, o.x, o.y, o.r * (1.75 + 0.2 * Math.sin(clock * 11))); if (q > 1 && R0() < 0.25 && !o.zap) { const s = smoke[smokeI = (smokeI + 1) % smoke.length]; if (s.t <= 0) { s.x = o.x + R1() * 16; s.y = o.y - o.r * 0.4; s.vx = R1() * 30; s.vy = -90; s.t = 0.45; s.d = 1.5; s.z = 26; } } } else if (o.t >= GOLD) glow(c, o.t === ICE ? 2 : 1, o.x, o.y, o.r * (1.7 + 0.15 * Math.sin(clock * 8)));
      c.save(); c.translate(o.x, o.y); if (o.m === 4) umbrella(c, o); c.rotate(o.a * RAD); if (o.m === 1 && o.age < 0.3) { const z = 0.35 + 0.65 * o.age / 0.3; c.scale(z, z); } cake(c, o.t, o.v, o.r); c.restore();
    }
  }
  function umbrella(c, o) {
    const r = o.r, top = -r * 2.5, rim = -r * 1.45, w = r * 1.25; c.strokeStyle = "#a9794a"; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -r * 0.8); c.lineTo(0, top - 8); c.stroke(); const f = o.t === BURNT ? "#54403c" : COL[(o.v + (o.p0 | 0)) % 4];
    c.beginPath(); c.moveTo(-w, rim); c.bezierCurveTo(-w * 0.9, rim - r * 0.9, -w * 0.35, top, 0, top); c.bezierCurveTo(w * 0.35, top, w * 0.9, rim - r * 0.9, w, rim); for (let i = 0; i < 4; i++) c.quadraticCurveTo(w - (i + 0.5) * w / 2, rim - r * 0.28, w - (i + 1) * w / 2, rim); c.fillStyle = f; c.fill(); c.strokeStyle = "#ffffff"; c.lineWidth = 4; c.stroke();
    c.fillStyle = "rgba(255,255,255,.55)"; c.beginPath(); c.moveTo(0, top); c.quadraticCurveTo(-w * 0.5, rim - r * 0.7, -w * 0.5, rim); c.quadraticCurveTo(-w * 0.25, rim - r * 0.28, 0, rim); c.fill();
  }
  function blade(c, f) {
    let i = f.h, px = f.tx[i], py = f.ty[i], n = 1; const col = heat > 104 ? "#ff3d6e" : MCOL[mult]; for (let pass = 0; pass < 2; pass++) { i = f.h; px = f.tx[i]; py = f.ty[i]; c.strokeStyle = pass ? "#ffffff" : col; for (n = 1; n < f.n; n++) { const j = (f.h - n + TN) % TN, age = clock - f.tt[j]; if (age > 0.17) break; const k = (1 - age / 0.17) * (1 - n / TN); c.globalAlpha = pass ? 1 : 0.6; c.lineWidth = (pass ? 11 : 27) * k + 1; c.beginPath(); c.moveTo(px, py); c.lineTo(f.tx[j], f.ty[j]); c.stroke(); px = f.tx[j]; py = f.ty[j]; } } c.globalAlpha = 1;
  }
  function txt(c, s, x, y, z, f, line) { c.font = "bold " + Math.round(z) + "px cursive"; c.textAlign = "center"; c.lineJoin = "round"; if (line) { c.strokeStyle = line; c.lineWidth = z * 0.17; c.strokeText(s, x, y); } c.fillStyle = f; c.fillText(s, x, y); }
  function hud(c) {
    const left = clamp(1 - T / LAST, 0, 1), rest = LAST - T;
    if (ice > 0.02) { c.globalAlpha = ice * 0.9; if (!hud.g || hud.c !== c) { hud.c = c; hud.g = c.createRadialGradient(W / 2, H / 2, 330, W / 2, H / 2, 930); hud.g.addColorStop(0, "rgba(150,215,255,0)"); hud.g.addColorStop(0.6, "rgba(150,215,255,.35)"); hud.g.addColorStop(1, "rgba(225,246,255,.95)"); } c.fillStyle = hud.g; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    if (flash > 0) { c.globalAlpha = Math.min(0.85, flash); c.fillStyle = flashC === 1 ? "#ff3020" : flashC === 2 ? "#dff4ff" : "#fffdf0"; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    if (missGlow > 0) { c.globalAlpha = missGlow * 0.3; c.fillStyle = "#e8304a"; c.fillRect(0, H - 46, W, 46); c.globalAlpha = 1; }
    if (night > 0.05) { c.globalAlpha = night * 0.72; c.fillStyle = "#fff4f8"; rr(c, W / 2 - 110, 20, 220, 68, 34); c.fill(); c.globalAlpha = 1; }
    // Zeit: eine Wunderkerze brennt am oberen Rand ab
    c.strokeStyle = "rgba(90,20,60,.28)"; c.lineWidth = 9; c.beginPath(); c.moveTo(0, 7); c.lineTo(W, 7); c.stroke(); c.strokeStyle = rest < 5 ? "#ff3d5e" : "#ffb020"; c.beginPath(); c.moveTo(0, 7); c.lineTo(W * left, 7); c.stroke(); if (left > 0 && left < 1) { glow(c, 1, W * left, 8, 40 + 9 * Math.sin(clock * 31)); c.strokeStyle = "#fffbe0"; c.lineWidth = 2.5; c.beginPath(); for (let i = 0; i < 7; i++) { const a = clock * 9 + i * 0.9 + Math.sin(clock * 40 + i), l = 13 + 13 * hash(i, fl(clock * 24)); c.moveTo(W * left, 8); c.lineTo(W * left + Math.cos(a) * l, 8 + Math.sin(a) * l); } c.stroke(); }
    if (rest < 5 && rest > 0 && !dead) { const k = rest - fl(rest); c.globalAlpha = 0.5 * k + 0.12; txt(c, NUM[Math.ceil(rest)], W / 2, H * 0.66, 300 + 90 * k, "#ffffff"); c.globalAlpha = 1; }
    for (const i of HEART) { const x = 66 + i * 74, gone = i >= lives, z = i === lives && heartPop > 0 ? 1 + heartPop : 1; c.save(); c.translate(x, 72 + (gone ? 0 : Math.sin(clock * 4 + i) * 3)); c.globalAlpha = gone ? 0.25 + 0.75 * (i === lives ? heartPop : 0) : 1; c.scale(z, z); cake(c, gone ? BURNT : CUP, gone ? 0 : i, 27); c.restore(); }
    { const x = W - 196, y = 78, lo = LEVEL[mult - 1], hi = mult < 5 ? LEVEL[mult] : 125, k = mult < 5 ? clamp((heat - lo) / (hi - lo), 0, 1) : 1; c.fillStyle = "rgba(255,255,255,.72)"; c.beginPath(); c.arc(x, y, 50, 0, TAU); c.fill(); c.lineWidth = 9; c.strokeStyle = "rgba(90,20,60,.15)"; c.beginPath(); c.arc(x, y, 50, 0, TAU); c.stroke(); c.strokeStyle = MCOL[mult]; if (k > 0) { c.beginPath(); c.arc(x, y, 50, -PI / 2, -PI / 2 + TAU * k); c.stroke(); } const z = multPop > 0 ? 1 + multPop * 0.9 : 1 + multPop * 0.35; txt(c, MULT[mult], x, y + 17 * z, 48 * z, MCOL[mult], multPop > 0.1 ? "#ffffff" : null); }
    if (combo >= 3) txt(c, String(combo), clamp(comboX, 120, W - 120), clamp(comboY - 46, 150, H - 40), 54 + Math.min(40, combo * 2.5) + 22 * comboPop, "#ffffff", MCOL[Math.min(5, 1 + fl(combo / 3))]);
  }

  const P5 = [0, 2, 4, 7, 9, 12], snip = k => ({ wave: Wave.SINE, f0: 620 * Math.pow(2, P5[k] / 12), f1: 260 * Math.pow(2, P5[k] / 12), dur: 0.13, vol: 0.26, noise: 0.35 });
  const game = {
    info: { id: 13, key: "cakeworld", title: "Cakeworld", inspiredBy: "Fruit Ninja (2010)", howToDe: "Wische über die Kuchen, nie über verbrannte! Riesentorten ganz oft zerschneiden.", howToEn: "Swipe across the cakes, never the burnt ones! Slash giant cakes as often as you can." },
    theme: { bg: "#ffe3ee", panel: "rgba(255,244,248,0.902)", text: "#7a2e4a", accent: "#ff4f9a", accent2: "#2fb8a0", font: "bold cursive" }, portrait: false,
    song: { bpm: 152, bpmMax: 192, root: 60, scale: Scales.MAJOR, progression: [0, 4, 4, 0, 0, 3, 4, 0], leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.SINE, drums: Drums.ROCK, bassStyle: BassStyle.OOMPAH, swing: 0, density: 0.7, leadOctave: 1, echo: 0.05, vibrato: 0.15, seed: 21 },
    sfx: [
      { wave: Wave.NOISE, f0: 3200, f1: 900, dur: 0.14, vol: 0.15, noise: 1 }, snip(0), snip(1), snip(2),                                                       // 0 Wisch, 1–3 Schnitt
      { wave: Wave.NOISE, f0: 900, f1: 40, dur: 0.9, vol: 0.42, noise: 1, crush: 0.6 }, { wave: Wave.TRI, f0: 180, f1: 420, dur: 0.12, vol: 0.1 },               // 4 verbrannt, 5 Abschuss
      { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.3, vol: 0.2, arp: [0, 4, 7, 12] }, { wave: Wave.SINE, f0: 1046, f1: 1046, dur: 0.5, vol: 0.28, arp: [0, 7, 12, 19, 24], vibrato: 0.3 }, // 6 Faktor, 7 Gold
      { wave: Wave.SINE, f0: 1760, f1: 440, dur: 0.9, vol: 0.28, arp: [0, -5, -12, -17], vibrato: 0.5 }, { wave: Wave.PULSE12, f0: 300, f1: 2400, dur: 0.55, vol: 0.24, noise: 0.35 },     // 8 Eis, 9 Rakete
      { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.42, vol: 0.24, arp: [0, 4, 7, 12, 16, 19] }, { wave: Wave.SAW, f0: 55, f1: 220, dur: 1.1, vol: 0.2, noise: 0.25 },                   // 10 Folge, 11 Abend
      { wave: Wave.TRI, f0: 90, f1: 300, dur: 0.5, vol: 0.34 }, { wave: Wave.PULSE25, f0: 392, f1: 784, dur: 0.35, vol: 0.18, arp: [0, 7, 12] },                                       // 12 Riesentorte, 13 Ereignis
      { wave: Wave.SINE, f0: 380, f1: 120, dur: 0.14, vol: 0.34, noise: 0.5 }, { wave: Wave.SINE, f0: 460, f1: 140, dur: 0.14, vol: 0.34, noise: 0.5 },                                 // 14, 15 Riesenschnitt
      { wave: Wave.SAW, f0: 180, f1: 1400, dur: 0.44, vol: 0.24, noise: 0.3, vibrato: 0.5 }, { wave: Wave.NOISE, f0: 1400, f1: 30, dur: 1.1, vol: 0.5, noise: 0.8 },                    // 16 Zünden, 17 Cakeplosion
      { wave: Wave.NOISE, f0: 1600, f1: 60, dur: 0.5, vol: 0.38, noise: 0.8 }, snip(3), snip(4), snip(5),                                                                              // 18 kleine Explosion, 19–21 Schnitt
      { wave: Wave.PULSE12, f0: 330, f1: 82, dur: 0.8, vol: 0.3, arp: [7, 4, 0, -5] }, { wave: Wave.SINE, f0: 240, f1: 90, dur: 0.18, vol: 0.2 },                                       // 22 Ende, 23 verfehlt
      { wave: Wave.PULSE50, f0: 880, f1: 880, dur: 0.09, vol: 0.2 }, { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 1, vol: 0.28, arp: [0, 4, 7, 12, 16, 19, 24], echo: 0.3 },           // 24 Ticken, 25 Schluss
      { wave: Wave.PULSE12, f0: 1500, f1: 620, dur: 0.16, vol: 0.26, noise: 0.25, arp: [0, 7] }                                                                                         // 26 Abpraller
    ],
    host: null, reset, update, render, touchDown, touchMove, touchUp, intensity: () => clamp(0.1 + T / END * 0.55 + hype * 0.35, 0, 1),
    debug: () => ({ cakes, bigs, stat, LEVEL, get T() { return T; }, set T(v) { T = v; while (planI < plan.length && plan[planI].t < v) planI++; }, get mult() { return mult; }, get lives() { return lives; }, get speed() { return speed; }, BURNT, GOLD, ICE, ROCKET, events: { snake, cross, ringsUp, rain, bigOne, trio, finale, toss, fan } })
  };
  Arcade.register(game);
})();
