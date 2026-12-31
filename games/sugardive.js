"use strict";
// Sugar Dive: Der Keksmann rutscht den Zuckerberg hinunter, springt von der Klippe und fliegt durch die Süßigkeitenwelt.
// Steuerung: Finger ziehen, der Keksmann folgt unmittelbar. Jeder Treffer kostet Arm oder Bein, ohne Glieder zerbröselt er. Feste Strecke für alle.
(function () {
  const PI = Math.PI, TAU = PI * 2, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, L = (de, en) => host && host.lang === "en" ? en : de;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };
  let host = null;

  // ---------- Flugbahn: Mittellinie mit Blickrichtung f, rechts r, oben u je 2 m ----------
  const DS = 2, T = { n: 0, p: [], f: [], r: [], u: [] }, cur = { x: 0, y: 437, z: 0, psi: 0, th: 0 };
  function put() { const c = cur, sp = Math.sin(c.psi), cp = Math.cos(c.psi), st = Math.sin(c.th), ct = Math.cos(c.th), f = [sp * ct, st, -cp * ct]; T.p.push(c.x, c.y, c.z); T.f.push(f[0], f[1], f[2]); T.r.push(cp, 0, sp); T.u.push(-sp * st, ct, cp * st); T.n++; c.x += f[0] * DS; c.y += f[1] * DS; c.z += f[2] * DS; }
  const here = () => T.n * DS;
  /** Stück der Länge len: Kurve in Grad (rechts positiv), Endneigung in Grad (weicher Übergang) */
  function go(len, turn, pitch) { const n = Math.round(len / DS), a = (turn || 0) * PI / 180, t0 = cur.th, t1 = pitch === undefined ? t0 : pitch * PI / 180; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n; cur.psi += a * (1 - Math.cos(TAU * k)) / n; cur.th = lerp(t0, t1, k * k * (3 - 2 * k)); put(); } }
  const Q = { p: [0, 0, 0], f: [0, 0, 0], u: [0, 0, 0], r: [0, 0, 0] };
  function at(s, o) { o = o || Q; const v = clamp(s / DS, 0, T.n - 1.001), i = v | 0, t = v - i, a = i * 3, b = a + 3; for (let k = 0; k < 3; k++) { o.p[k] = lerp(T.p[a + k], T.p[b + k], t); o.f[k] = lerp(T.f[a + k], T.f[b + k], t); o.r[k] = lerp(T.r[a + k], T.r[b + k], t); o.u[k] = lerp(T.u[a + k], T.u[b + k], t); } return o; }
  const pos = (s, x, y, o) => { const q = at(s, FQ); o = o || [0, 0, 0]; for (let k = 0; k < 3; k++) o[k] = q.p[k] + q.r[k] * x + q.u[k] * y; return o; };
  const frame = () => ({ p: [0, 0, 0], f: [0, 0, 0], u: [0, 0, 0], r: [0, 0, 0] }), FQ = frame();

  // ---------- Strecke ----------
  // Abschnitte (Beginn in m) und Dinge darauf. Alles Bewegte hängt am Weg des Keksmanns, nicht an der Uhr: für alle gleich.
  let CLIFF = 0, WOOD = 0, RIVER = 0, ROLL = 0, ROLLEND = 0, GUM = 0, DIVE = 0, FIN = 0;
  const O = [], rings = [], drops = [], heals = [], pads = [];
  const ob = (k, s, o) => { O.push(Object.assign({ k, s, x: 0, y: 0, r: 1, amp: 0, w: 1, ph: 0, hit: 0, near: 0 }, o)); };
  const post = (s, x) => ob("post", s, { x, r: 0.62 }), rock = (s, x, r) => ob("rock", s, { x, y: r * 0.45, r }), prali = (s, x, y, r, o) => ob("prali", s, Object.assign({ x, y, r }, o)), lolli = (s, x, y, r) => ob("lolli", s, { x, y, r });
  const wafer = (s, y) => ob("wafer", s, { y, r: 0.75 }), wall = (s, x, y, r) => ob("wall", s, { x, y, r }), rotor = (s, n, w, ph, o) => ob("rotor", s, Object.assign({ n, w, ph, r: 0.6, len: 11 }, o)), geyser = (s, x) => ob("geyser", s, { x, r: 1.45 });
  const ring = (s, x, y) => rings.push({ s, x, y, t: 0, hit: 0 });
  /** Reihe Zuckerperlen von (x0,y0) nach (x1,y1), b = Bauch der Kurve */
  function row(s0, s1, x0, y0, x1, y1, b) { const n = Math.max(2, Math.round((s1 - s0) / 7)); for (let i = 0; i <= n; i++) { const t = i / n, m = Math.sin(PI * t) * (b || 0); drops.push({ s: s0 + (s1 - s0) * t, x: lerp(x0, x1, t) + m, y: lerp(y0, y1, t), t: 0, c: (drops.length / 3 | 0) % 5 }); } }
  const heal = (s, x, y) => heals.push({ s, x, y, t: 0 });

  function buildTrack() {
    let a;
    // 1 Zuckerberg: Rutschpartie im Slalom
    go(40, 0, -20); go(90, 34, -29); go(100, -58, -24); go(100, 52, -31); go(100, -34, -22); go(50, 0, -10); go(26, 0, 7); CLIFF = here();
    row(26, 60, 0, 0, 3, 0); a = 74; post(a, -1.6); post(a, 7); rock(a + 30, 4, 2); rock(a + 30, -5.5, 2.2); row(a + 4, a + 44, -3, 0, -0.5, 0); post(a + 58, -2.5); post(a + 58, 2.5); row(a + 54, a + 86, 5.6, 0, 5.6, 0); rock(a + 84, -1, 2.6);
    a = 196; rock(a, 0, 2.8); rock(a, 6.5, 2); row(a - 14, a + 22, -4.8, 0, -4.8, 0); ob("rock", a + 34, { x: 0, y: 0.8, r: 1.8, amp: 5.5, w: 1.6, ph: 0, roll: 1 }); post(a + 68, -6); post(a + 68, -1.5); post(a + 68, 7); row(a + 58, a + 84, 2.8, 0, 2.8, 0);
    a = 298; ob("rock", a, { x: 0, y: 0.8, r: 2, amp: 5.5, w: 2, ph: 2, roll: 1 }); post(a + 31, 1.4); post(a + 31, 5.8); rock(a + 31, -7, 2); row(a + 22, a + 44, -2.4, 0, -2.4, 0); rock(a + 58, -3.5, 2.6); rock(a + 58, 7, 1.8); row(a + 52, a + 72, 2, 0, 2, 0); post(a + 84, 2.6); post(a + 84, -2.6); row(a + 78, a + 96, 0, 0, 0, 0);
    a = 408; ob("rock", a, { x: 0, y: 0.8, r: 2, amp: 6, w: 2.4, ph: 1, roll: 1 }); post(a + 28, -4.4); post(a + 28, 0); post(a + 28, 4.4); row(a + 20, a + 40, 2.2, 0, 2.2, 0); row(a + 46, CLIFF, 2.2, 0, 0, 0); pads.push({ s: CLIFF - 34, x: 0 });
    // 2 Absprung und Sturzflug durch die Zuckerwattewolken
    go(50, 0, 4); go(90, 0, -54); go(150, 40, -52); go(110, -10, -4);
    a = CLIFF; ring(a + 40, 0, 1); row(a + 48, a + 90, 0, 1, 4, 3); ring(a + 96, 5, 3); prali(a + 122, 0, 0, 2.6); prali(a + 128, 7, -2, 2); ring(a + 146, -5, 2); prali(a + 172, -5, -3, 2.4); prali(a + 172, 3.5, 3.5, 2.4); ring(a + 194, 2, -3); prali(a + 220, 1, -4, 2.2, { amp: 5, w: 1.6 }); prali(a + 226, -3, 3, 2.2, { amp: 5, w: 1.6, ph: PI }); ring(a + 250, -4, 0); row(a + 262, a + 300, -4, 0, 2, 2); prali(a + 280, 5, -1, 2.6); prali(a + 306, -4, 2, 2.4); ring(a + 326, 3, -1); prali(a + 350, 2, 3, 2.4); prali(a + 350, -5, -3, 2.4); ring(a + 372, 6, -2);
    // 3 Lolliwald
    WOOD = here(); go(120, 50, -3); go(130, -72, 0); go(120, 44, -3); a = WOOD + 14;
    lolli(a, -3, 1, 3); post(a, 6); ring(a + 26, 1.5, -2); post(a + 40, -2); post(a + 40, 4.5); lolli(a + 62, 3, 2, 3.2); post(a + 62, -6.5); ring(a + 84, -3, 2); lolli(a + 102, -3, -2.5, 3); post(a + 104, 3); row(a + 96, a + 126, -3, 3.5, 0.5, -1); lolli(a + 136, 5, -1, 3); lolli(a + 140, -4, 3, 3); ring(a + 158, 2.9, -2); post(a + 180, 0); post(a + 180, 5.8); post(a + 180, -5.8); row(a + 172, a + 200, 2.9, 0, 2.9, 0); lolli(a + 212, 2, 0, 3.4); heal(a + 226, -6, 2); lolli(a + 248, 4.5, 0, 3); post(a + 250, -1.6); ring(a + 268, -4.5, 1); lolli(a + 288, 5, 2, 3); post(a + 290, -1); lolli(a + 322, -2, -2, 3.4); post(a + 324, 5.5); ring(a + 344, -5, 3);
    // 4 Schokofluss: Waffelbrücken und Schokofontänen
    go(90, 0, -13); go(60, 0, 0); RIVER = here(); go(130, -62, 0); go(120, 58, 0); go(150, -40, 0); go(60, 0, 9); a = RIVER - 110;
    ring(a, 0, -1); wafer(a + 32, 1.5); row(a + 24, a + 46, 0, -3, 0, -3); wafer(a + 72, -2.2); ring(a + 72, 0, 3); geyser(a + 104, -2); geyser(a + 108, 6); row(a + 96, a + 120, 2, -1, 2, -1); wafer(a + 138, 0); ring(a + 138, -4, -4); geyser(a + 166, 0); geyser(a + 170, -7); ring(a + 184, 4.5, 2); wafer(a + 206, 2.4); wafer(a + 206, -4.6); row(a + 196, a + 220, 0, -1, 0, -1); geyser(a + 234, 3); geyser(a + 238, -3.5); ring(a + 252, 0, 0); wafer(a + 274, -1); geyser(a + 304, -5); geyser(a + 304, 0.4); ring(a + 304, 5.4, 0); wafer(a + 330, 1); wafer(a + 330, -5.6); row(a + 322, a + 344, 4, -2.4, 4, -2.4); geyser(a + 360, 5.5); geyser(a + 364, -1.5); ring(a + 384, 2, 3); wafer(a + 408, -2); geyser(a + 434, 0); row(a + 458, a + 500, 5, 0, 0, 0);
    // 5 Biskuitrolle: Tunnel mit Sahnewänden und Zuckerstangen-Drehkreuzen
    go(40, 0, 6); ROLL = here(); go(130, 64, 4); go(120, -70, 8); go(120, 50, 3); ROLLEND = here(); go(30, 0, 3); a = ROLL + 24;
    ring(a, 0, 0); wall(a + 30, 0, 2.5, 3.3); rotor(a + 66, 1, 1.5, 0); row(a + 76, a + 96, 0, 0, -4, -1); wall(a + 104, -4.5, -1, 3.2); ring(a + 126, 0, 3); rotor(a + 146, 2, 1.2, 0.4); wall(a + 184, 4.5, 1.5, 3.1); row(a + 192, a + 212, 4, 1, 0, -2); rotor(a + 222, 1, -2.2, 1); ring(a + 240, -3, -2); wall(a + 262, 0, -3, 3); rotor(a + 298, 2, -1.5, 0); wall(a + 334, -3, 2.5, 2.9); ring(a + 334, -3, 2.5);
    // 6 Kaugummihagel: Kugeln schießen quer über die Bahn
    GUM = here(); go(110, -50, 21); go(130, 60, 25); go(110, -36, 18); a = GUM + 10; const gum = (s, y, dir, r, ph) => ob("gum", s, { y, dir, r: r || 1.9, ph: ph || 0 });
    ring(a, 3, 0); gum(a + 26, 0, 1); gum(a + 32, 4, -1); gum(a + 38, -4, 1); ring(a + 54, -4, 2); gum(a + 76, 2, -1, 2.4); gum(a + 82, -3, 1, 2.4); row(a + 88, a + 112, 0, -1, 5, -3); gum(a + 122, -1, 1); gum(a + 126, -1, -1, 1.9, 5); gum(a + 130, 4.5, 1); ring(a + 146, 5, -3); gum(a + 168, 3, 1, 2.6); gum(a + 174, -2, -1, 2.6); gum(a + 180, 1, 1, 2, 4); ring(a + 200, -2, 3); heal(a + 212, 6, 3); gum(a + 226, 0, -1); gum(a + 230, 0, 1, 1.9, 7); gum(a + 236, -5, -1); gum(a + 242, 4, 1); ring(a + 262, 0, -3); gum(a + 284, 2, 1, 2.8); gum(a + 290, -3, -1, 2.8); row(a + 298, a + 326, -5, 2, 0, 0);
    // 7 Kopfsprung in den Kakaobecher
    DIVE = here(); go(66, 0, -8); go(74, 0, -62); go(130, 0, -72); FIN = here(); go(30, 0, -80); a = DIVE;
    ring(a + 50, 0, 2); ring(a + 100, -4, 0); prali(a + 124, 0, 0, 2.6); ring(a + 146, 4, 2); prali(a + 168, 4, -3, 2.4); prali(a + 168, -4, 3, 2.4); ring(a + 190, -3, -2); row(a + 200, a + 240, -3, -2, 3, 1);
    for (const k of ["p", "f", "r", "u"]) T[k] = new Float32Array(T[k]); O.sort((p, q) => p.s - q.s);
  }
  buildTrack();
  const TX = 3, TY = 1.4;                                              // Mitte des Kirschtörtchens im Becher

  // ---------- Bewegte Dinge: Lage aus dem Weg des Keksmanns ----------
  const BX = 8.6, BY = 6.2, VR = 46;                                  // Flugfenster (halbe Breite/Höhe); 46 m Weg = 1 s
  const OP = { x: 0, y: 0, a: 0, h: 0 };
  function where(o, s) {
    const c = (s - o.s) / VR; OP.x = o.x; OP.y = o.y; OP.a = 0; OP.h = 0; OP.b = 0;
    if (o.amp) OP.x = o.x + o.amp * Math.sin(c * o.w * 2 + o.ph); if (o.k === "rotor") OP.a = o.ph + c * o.w; if (o.k === "gum") OP.x = o.ph * 0.6 * o.dir + o.dir * c * 17;
    if (o.k === "geyser") { const k = clamp((s - o.s + 135) / 35, 0, 1); OP.h = k * k * (3 - 2 * k); OP.b = clamp((s - o.s + 185) / 45, 0, 1); } return OP;
  }
  /** Abstand des Keksmanns (Radius 0) zur Oberfläche des Hindernisses in der Querschnittsebene; negativ = drin */
  function gapTo(o, s, x, y) {
    const w = where(o, s), dx = x - w.x, dy = y - w.y; switch (o.k) {
      case "post": return Math.abs(dx) - o.r; case "rock": return Math.hypot(dx, dy) - o.r; case "prali": case "gum": return Math.hypot(dx, dy) - o.r;
      case "lolli": return Math.min(Math.hypot(dx, dy) - o.r, dy < 0 ? Math.abs(dx) - 0.4 : 9); case "wafer": return Math.abs(dy) - o.r; case "wall": return o.r - Math.hypot(dx, dy);
      case "geyser": return w.h < 0.4 ? 9 : Math.abs(dx) - o.r; case "rotor": { let m = 9; const c = Math.cos(w.a), z = Math.sin(w.a); m = Math.min(m, Math.abs(-dx * z + dy * c)); if (o.n > 1) m = Math.min(m, Math.abs(dx * c + dy * z)); return m - o.r; } } return 9;
  }
  const DEEP = { post: 0.6, rock: 1.4, prali: 1.4, lolli: 0.6, wafer: 1, wall: 0.8, geyser: 1.1, rotor: 0.6, gum: 1.2 }, BODY = 0.62;

  // ---------- Spiel ----------
  const READY = 0, RUN = 1, SPLASH = 2, CRUMB = 3; let phase = 0, wait = 0, shown = 0, over = false;
  const me = { s: 0, x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, v: 0, limbs: [1, 1, 1, 1], inv: 0, boost: 0, lean: 0, rise: 0 };
  let chain = 0, combo = 0, dropT = 0, dropN = 0, dist = 0, ringBest = 0, st = null, land = 0, hurtT = 0, slow = 0;
  const speedAt = s => s < 40 ? lerp(12, 30, s / 40) : s < CLIFF ? lerp(30, 41, (s - 40) / (CLIFF - 40)) : s < CLIFF + 60 ? 42 : s < WOOD - 60 ? 58 : s < WOOD + 40 ? 48 : s < RIVER - 60 ? 45 : s < ROLL ? 48 : s < GUM ? 46 : s < DIVE ? 49 : s < DIVE + 90 ? 52 : 62;
  const flying = s => s > CLIFF, STEERY = CLIFF - 36; // ab hier zählt der Finger auch hoch/runter, wirksam ab der Kante
  // Finger: relative Bewegung, 1:1 ohne Totzone
  let pid = -1, fx = 0, fy = 0; const GAIN = 0.027;
  function touchDown(id, x, y) { if (phase === CRUMB && cT > 0.9 && !cSkip) cSkip = cT < CUT2 ? CUT2 + 0.05 : cT > CUT2 + 0.3 ? REND : 0; pid = id; fx = x; fy = y; }
  function touchMove(id, x, y) { if (pid < 0) { pid = id; fx = x; fy = y; } if (id !== pid) return; const k = GAIN * 720 / host.u; me.tx = clamp(me.tx + (x - fx) * k, -BX, BX); if (me.s > STEERY) me.ty = clamp(me.ty - (y - fy) * k, -BY, BY); fx = x; fy = y; }
  function touchUp(id) { if (id === pid) pid = -1; }

  // Krümel, Zucker und abgebrochene Glieder
  const bits = []; for (let i = 0; i < 340; i++) bits.push({ t: 0, p: [0, 0, 0], v: [0, 0, 0], c: 0, z: 0.2, g: 12 }); let bitI = 0;
  function bit(p, v, t, c, z, g) { const b = bits[bitI = (bitI + 1) % bits.length]; b.t = t; for (let k = 0; k < 3; k++) { b.p[k] = p[k]; b.v[k] = v[k]; } b.c = c; b.z = z; b.g = g === undefined ? 12 : g; }
  const R1 = () => host.rnd.nextFloat() - 0.5, R0 = () => host.rnd.nextFloat();
  function spray(s, x, y, n, c, pow, fwd, z) { const q = at(s, FQ), p = pos(s, x, y); for (let i = 0; i < n; i++) { const v = [0, 0, 0], a = R0() * TAU, e = pow * (0.4 + R0()); for (let k = 0; k < 3; k++) v[k] = q.f[k] * me.v * fwd + q.r[k] * Math.cos(a) * e + q.u[k] * (Math.sin(a) * e + pow * 0.3); bit(p, v, 0.45 + R0() * 0.5, typeof c === "number" ? c : c[i % c.length], z || 0.16); } }
  const P2 = { x: 0, y: 0, z: 0 };
  function say(txt, c, dy) { proj(pos(me.s, me.x, me.y + (dy || 1.9)), P2); host.popup(P2.x, P2.y, txt, c); }

  // ---------- Bruchstücke, Druckwellen, Kleckse ----------
  const frags = [], waves = [], splats = [], WK = { white: [1, 1, 1], gold: [1, 0.86, 0.35], mint: [0.55, 1, 0.8], choc: [0.36, 0.17, 0.1], pink: [1, 0.5, 0.7], red: [1, 0.25, 0.35] };
  /** Bruchstück: Netz m, Ort p, Geschwindigkeit v, Achsen q, Größe z, Dauer d, Fall g */
  function frag(m, p, v, q, z, d, g) { if (frags.length > 60) frags.shift(); frags.push({ m, p: p.slice(), v, r: q.r.slice(), u: q.u.slice(), f: q.f.slice(), k: unit([R1(), R1(), R1() + 0.01]), a: 0, w: 4 + R0() * 7, z, t: d || 1.4, g: g === undefined ? 20 : g }); }
  function wave(p, q, c, z, d) { if (waves.length > 14) waves.shift(); waves.push({ p: p.slice(), r: q.r.slice(), u: q.u.slice(), f: q.f.slice(), c: WK[c], z, t: 0, d: d || 0.45 }); }
  /** Klecks auf der Linse, am Bildrand, läuft herunter */
  function splat(c, n) { for (let i = 0; i < n; i++) { if (splats.length > 9) splats.shift(); splats.push({ x: host.w / 2 + (i & 1 ? 1 : -1) * (500 + R0() * 230), y: host.h * (0.12 + 0.76 * ((i >> 1) + R0()) / Math.ceil(n / 2)), r: 46 + R0() * 46, c, n: i % 3, t: 1.5 + R0() * 0.5, y0: 0 }); } }
  const out = (q, fwd, a, side, up) => [0, 1, 2].map(k => q.f[k] * me.v * fwd + q.r[k] * Math.cos(a) * side + q.u[k] * (Math.sin(a) * side + (up || 0)));
  /** Jedes Hindernis zerbricht auf seine Art */
  function smash(o) {
    const q = at(o.s, frame()), W = where(o, me.s), x = W.x, y = W.y, P = pos(o.s, x, y), H = pos(me.s, me.x, me.y), dx = me.x - x, sd = dx < 0 ? 1 : -1; o.brk = 0.001; o.by = me.y; o.bx = me.x;
    switch (o.k) {
      case "post": { const fly = flying(o.s), h = fly ? me.y : 1; frag(fly ? "caneT" : "caneU", pos(o.s, x, h), out(q, 0.45, 0, sd * 7, 5), q, 1, 1.7, 15); for (let i = 0; i < 5; i++) frag("shard", H, out(q, 0.5, R0() * TAU, 8, 3), q, 0.6 + R0() * 0.5, 1.1); spray(me.s, me.x, me.y, 16, [7, 0], 8, 0.6, 0.2); host.sfx(20); break; }
      case "lolli": if (Math.hypot(me.x - x, me.y - y) < o.r + 0.8) { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; frag("wedge", pos(o.s, x + Math.cos(a) * o.r * 0.4, y + Math.sin(a) * o.r * 0.4), out(q, 0.55 + R0() * 0.2, a, 9, 3), { r: mix2(q.r, Math.cos(a), q.u, Math.sin(a)), u: mix2(q.u, Math.cos(a), q.r, -Math.sin(a)), f: q.f }, o.r / 3, 1.6, 16); } } else { o.brk = 0; for (let i = 0; i < 4; i++) frag("shard", H, out(q, 0.5, R0() * TAU, 8, 3), q, 0.6, 1.1); } spray(me.s, me.x, me.y, 22, [7, 0], 10, 0.6, 0.22); host.sfx(20); break;
      case "wafer": for (let i = 0; i < 9; i++) frag("chunk", H, out(q, 0.35 + R0() * 0.4, R0() * TAU, 9, 4), q, 0.7 + R0() * 0.7, 1.4); spray(me.s, me.x, me.y, 18, [8, 2, 0], 9, 0.5, 0.22); host.sfx(21); break;
      case "wall": for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; frag("chunk", pos(o.s, me.x + Math.cos(a) * 1.4, me.y + Math.sin(a) * 1.4), out(q, 0.6 + R0() * 0.5, a, 6 + R0() * 6, 2), q, 0.8 + R0() * 1.1, 1.3); } spray(me.s, me.x, me.y, 24, [8, 3], 11, 0.8, 0.24); host.sfx(21); break;
      case "rock": case "prali": { for (const e of [-1, 1]) frag("half", P, out(q, 0.5, 0, e * 9, 5), { r: mix2(q.u, 1, q.r, 0), u: mix2(q.r, e, q.r, 0), f: q.f }, o.r, 1.5, 17); for (let i = 0; i < 6; i++) frag("chunk", P, out(q, 0.5 + R0() * 0.4, R0() * TAU, 10, 4), q, 0.5 + R0() * 0.6, 1.2); spray(o.s, x, y, 26, [8, 9, 0], 11, 0.6, 0.24); host.sfx(21); break; }
      case "gum": wave(P, q, "red", o.r * 2.2, 0.4); wave(P, q, "pink", o.r * 3.4, 0.6); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; frag("rag", P, out(q, 0.75, a, 13, 0), { r: mix2(q.r, Math.cos(a), q.u, Math.sin(a)), u: mix2(q.u, Math.cos(a), q.r, -Math.sin(a)), f: q.f }, o.r * 0.6, 0.9, 6); } spray(o.s, x, y, 30, [7, 4, 0], 14, 0.75, 0.24); splat("#ff7fa8", 4); host.sfx(22); break;
      case "geyser": o.brk = 0; me.coat = 3.2; spray(me.s, me.x, me.y, 46, [8, 3], 13, 0.7, 0.34); for (let i = 0; i < 9; i++) frag("blob", H, out(q, 0.6 + R0() * 0.3, R0() * TAU, 9, 4), q, 0.3 + R0() * 0.4, 1.2, 18); splat("#6b3420", 6); host.sfx(23); break;
      case "rotor": for (let i = 0; i < o.n * 2; i++) { const a = W.a + i * PI / o.n; frag("bar", pos(o.s, 0, 0), out(q, 0.5, a + 1.2, 9, 3), { r: mix2(q.r, Math.cos(a), q.u, Math.sin(a)), u: mix2(q.u, Math.cos(a), q.r, -Math.sin(a)), f: q.f }, 1, 1.5, 14); } spray(me.s, me.x, me.y, 20, [7, 0], 10, 0.6, 0.22); host.sfx(20); break;
    }
  }
  const mix2 = (a, x, b, y) => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
  function hurt(o) {
    const i = [0, 1, 2, 3].filter(k => me.limbs[k]), w = where(o, me.s), dx = o.k === "wafer" || o.k === "rotor" || o.k === "wall" ? -me.x : me.x - w.x, dy = me.y - w.y, l = Math.hypot(dx, dy) || 1, q = at(me.s, frame()), P = pos(me.s, me.x, me.y); me.inv = 1.6; slow = 0.55; hurtT = 0.5; hitT = 0.32; chain = 0; st.hits++; host.shake(0.4); host.sfx(3);
    // Rückstoß weg vom Hindernis, Taumeln, Sternchen
    me.kx = dx / l * 0.35; me.ky = flying(me.s) ? dy / l * 0.35 : 0.15; me.tum = 0.5; me.tdir = dx < 0 ? -1 : 1; me.dizzy = 1.5; hitP = P.slice(); smash(o); wave(P, q, "white", 5.5, 0.35); spray(me.s, me.x, me.y, 16, [2, 2, 3], 7, 0.6, 0.2);
    if (!i.length) { phase = CRUMB; cT = 0; An = null; st.dead = 1; st.end = me.s; chain = 0; me.boost = 0; host.sfx(4); spray(me.s, me.x, me.y, 30, [2, 3, 2, 0], 9, 0.4, 0.22); return; }
    const k = i[st.hits * 7 % i.length]; me.limbs[k] = 0; frag(k < 2 ? "arm" : "leg", P, out(q, 0.72, k & 1 ? 0 : PI, 8, 8), q, SCALE, 1.7, 15);
  }
  const SCALE = 0.88; let hitT = 0, hitP = null;
  /** Stimmung je Abschnitt: Zuckerschnee, Streusel, Krümel, Konfetti treiben vorbei */
  function ambient() {
    const s = me.s + 34 + R0() * 40, a = R0() * TAU, d = 5 + R0() * 15, Z = me.s, q = at(Math.min(s, FIN - 2), FQ), slowv = [R1() * 2, -1.5, R1() * 2]; if (s > FIN - 2) return; let c = 0, z = 0.12, g = 0.4; if (Z < CLIFF) { c = 0; z = 0.1 + R0() * 0.1; slowv[1] = -4; } else if (Z < WOOD) { c = R0() < 0.6 ? 0 : 4; z = 0.16; slowv[1] = 3; } else if (Z < RIVER) { c = 4 + fl(R0() * 3); } else if (Z < ROLL) { c = R0() < 0.5 ? 6 : 1; slowv[1] = 2.5; g = 0; } else if (Z < GUM) { c = R0() < 0.6 ? 2 : 0; z = 0.1; } else { c = [7, 6, 5, 4, 0][fl(R0() * 5)]; z = 0.2; g = 2; }
    bit(pos(s, Math.cos(a) * d, (Z < CLIFF ? Math.abs(Math.sin(a)) * d * 0.7 + 1 : Math.sin(a) * d * 0.7)), slowv, 1.9, c, z, g);
  }
  function reset() {
    host = game.host; if (typeof GameAudio !== "undefined" && GameAudio.prepare) GameAudio.prepare(sfx); phase = READY; wait = 1.5; over = false; Object.assign(me, { s: 14, x: 0, y: 0, tx: 0, ty: 0, vx: 0, vy: 0, v: 0, inv: 0, boost: 0, lean: 0, rise: 0 }); Object.assign(me, { kx: 0, ky: 0, tum: 0, tdir: 1, dizzy: 0, coat: 0, glow: 0, grow: [1, 1, 1, 1] }); frags.length = waves.length = splats.length = trail.length = 0; hitT = cT = cSkip = 0; An = null; me.limbs = [1, 1, 1, 1]; chain = dropN = dist = ringBest = land = 0; dropT = hurtT = slow = 0; pid = -1;
    for (const l of [rings, drops, heals]) for (const o of l) { o.t = 0; o.hit = 0; } for (const o of O) { o.hit = o.near = o.brk = 0; o.min = 99; } for (const p of pads) p.t = 0; for (const b of bits) b.t = 0; st = { end: 0, hits: 0, rings: 0, drops: 0, near: 0, heal: 0, dead: 0, done: 0, land: 0, time: 0, where: [] }; camSnap = true; camera(0.016);
  }
  const trail = []; let trT = 0;
  function update(dt) {
    if (over) return; shown += dt; if (hitT > 0) hitT -= dt; for (const o of O) if (o.brk) o.brk += dt;
    for (let i = frags.length - 1; i >= 0; i--) { const j = frags[i]; j.t -= dt; if (j.t <= 0) { frags.splice(i, 1); continue; } j.a += j.w * dt; j.v[1] -= j.g * dt; for (let k = 0; k < 3; k++) j.p[k] += j.v[k] * dt; }
    for (let i = waves.length - 1; i >= 0; i--) if ((waves[i].t += dt) > waves[i].d) waves.splice(i, 1); for (let i = splats.length - 1; i >= 0; i--) { const q = splats[i]; q.t -= dt; q.y0 += dt * 34; if (q.t <= 0) splats.splice(i, 1); }
    { const e = Math.exp(-dt * 15); me.kx *= e; me.ky *= e; me.tum = Math.max(0, me.tum - dt); me.dizzy = Math.max(0, me.dizzy - dt); me.coat = Math.max(0, me.coat - dt); me.glow = Math.max(0, me.glow - dt * 2.2); for (let i = 0; i < 4; i++) me.grow[i] = Math.min(1, me.grow[i] + dt * (phase === RUN ? 2.2 : 5)); } for (const b of bits) if (b.t > 0) { b.t -= dt; b.v[1] -= b.g * dt; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; }
    if (hurtT > 0) hurtT -= dt; if (dropT > 0) dropT -= dt; for (const l of [rings, drops, heals]) for (const o of l) if (o.t > 0) o.t += dt;
    if (phase === READY) { wait -= dt; me.v = 0; if (wait <= 0) { phase = RUN; host.sfx(5); } camera(dt); return; }
    if (phase === CRUMB) { cine(dt); return; }
    if (phase === SPLASH) { const w0 = wait; wait -= dt; me.v *= 1 - dt * 2.5; for (const j of trail) j.w *= Math.exp(-dt * 14); if (wait < 3.05) trail.length = 0;
      if (w0 >= 2.7 && wait < 2.7) { me.coat = me.dizzy = me.tum = me.inv = 0; frags.length = 0; for (const j of splats) j.t = Math.min(j.t, 0.4); wave(pos(FIN - 1.2, TX, TY), at(FIN, frame()), "gold", 6, 0.5); host.sfx(16); }
      for (let i = 0; i < 4; i++) { const t = 2.15 - i * 0.12; if (w0 >= t && wait < t && !me.limbs[i]) { me.limbs[i] = 1; me.grow[i] = 0; me.glow = 0.6; host.sfx(9 + i * 2); spray(FIN - 2.4, TX + (i & 1 ? 1 : -1), TY + (i < 2 ? 0.6 : -1), 9, [5, 6, 0], 5, 0, 0.13); } } if (phase === SPLASH && wait > 2.4 && fl(shown * 20) % 3 === 0) spray(FIN, R1() * 12, R1() * 8, 1, [0, 4, 5], 8, 0, 0.22); if (wait <= 0) { over = true; host.gameOver(); } camera(dt); return; }
    st.time += dt; if (me.inv > 0) me.inv -= dt; if (me.boost > 0) me.boost -= dt; slow = Math.max(0, slow - dt * 0.7);
    const want = speedAt(me.s) * (1 - slow * 0.6) * (me.boost > 0 ? 1.14 : 1); me.v += (want - me.v) * Math.min(1, dt * 3.5); const s0 = me.s; me.s += me.v * dt;
    // unmittelbar dem Finger nach
    if (me.s <= STEERY) me.ty = 0; const k = 1 - Math.exp(-dt * 22), x0 = me.x, y0 = me.y; me.x += (me.tx - me.x) * k; me.y += (me.ty * clamp((me.s - CLIFF) / 10, 0, 1) - me.y) * k; me.vx = (me.x - x0) / dt; me.vy = (me.y - y0) / dt; me.lean += (clamp(me.vx * 0.05, -0.95, 0.95) - me.lean) * Math.min(1, dt * 11); me.rise += (clamp(me.vy * 0.045, -0.7, 0.7) - me.rise) * Math.min(1, dt * 11);
    if (s0 <= CLIFF && me.s > CLIFF) { host.sfx(6); spray(CLIFF, me.x, 0, 60, 0, 13, 0.6, 0.26); wave(pos(CLIFF, me.x, 0.4), at(CLIFF, frame()), "white", 9, 0.6); wave(pos(CLIFF, me.x, 0.4), at(CLIFF, frame()), "pink", 14, 0.9); host.shake(0.3); }
    dist += me.s - s0; while (dist >= 2) { dist -= 2; host.addScore(1); }
    if (!flying(me.s)) { if (R0() < 0.85) spray(me.s - 1, me.x + R1(), 0.1, 1, 0, 3.4 + Math.abs(me.vx) * 0.12, 0.35, 0.13); } else if (R0() < 0.5) { const q = at(me.s, FQ); bit(pos(me.s - 1.2, me.x + R1() * 1.2, me.y), [q.f[0] * me.v * 0.7, q.f[1] * me.v * 0.7, q.f[2] * me.v * 0.7], 0.6, chain > 2 ? 4 + fl(R0() * 3) : 0, 0.09, 2); }
    if (host.quality !== 0 && R0() < dt * 46) ambient(); if (me.coat > 0 && R0() < 0.5) spray(me.s - 0.8, me.x, me.y - 0.4, 1, 8, 2, 0.75, 0.16);
    // Kielwasser über dem Schokofluss, Leuchtspur ab der zweiten Serie
    if (me.s > RIVER - 90 && me.s < ROLL - 40 && me.y < -1.5) for (const e of [-1, 1]) { const p = pos(me.s - 2, me.x + e * 0.7, 0), q = at(me.s, FQ); p[1] = 0.3; bit(p, [q.r[0] * e * 5 + q.f[0] * 14, 4 + (-1.5 - me.y) * 1.5 + R0() * 3, q.r[2] * e * 5 + q.f[2] * 14], 0.6, R0() < 0.5 ? 3 : 1, 0.26, 16); }
    trT -= dt; if (trT <= 0) { trT = 0.022; const q = at(me.s, FQ); trail.unshift({ p: pos(me.s - 0.6, me.x + me.kx, me.y + me.ky), r: q.r.slice(), u: q.u.slice(), w: flying(me.s) ? clamp((chain - 1) * 0.3, me.boost > 0 ? 0.35 : 0, 1) : me.boost > 0 ? 0.6 : 0 }); if (trail.length > 24) trail.pop(); }
    // Einsammeln
    for (const o of drops) { const d = o.s - me.s; if (d > 6) { if (d > 400) break; continue; } if (o.t || o.hit) continue; if (d < -1.5) { o.hit = 1; continue; } if (Math.hypot(o.x - me.x, o.y - me.y) < 1.75 && Math.abs(d) < 1.6) { o.t = 0.01; dropN = dropT > 0 ? Math.min(dropN + 1, 7) : 0; dropT = 0.55; st.drops++; host.sfx(8 + dropN); host.addScore(10); spray(o.s, o.x, o.y, 4, 4 + o.c % 3, 4, 0.9, 0.12); } }
    for (const o of rings) { if (o.t || o.hit || o.s > me.s || o.s < s0 - 0.01) continue; if (Math.hypot(o.x - me.x, o.y - me.y) < 2.75) { o.t = 0.01; chain++; ringBest = Math.max(ringBest, chain); st.rings++; me.boost = 0.7; const n = 50 * Math.min(chain, 8); host.addScore(n); host.sfx(1); say((chain > 1 ? "×" + Math.min(chain, 8) + "  " : "") + "+" + n, "#ffe27a"); spray(o.s, o.x, o.y, 26, [4, 5, 6, 0], 10, 1, 0.19); me.glow = Math.max(me.glow, 0.5); wave(pos(o.s, o.x, o.y), at(o.s, frame()), chain > 3 ? "gold" : "pink", 6 + Math.min(chain, 8) * 0.6, 0.5); } else { o.hit = 1; if (chain > 1) host.sfx(16); chain = 0; } }
    for (const o of heals) if (!o.t && Math.abs(o.s - me.s) < 1.8 && Math.hypot(o.x - me.x, o.y - me.y) < 2.2) { o.t = 0.01; st.heal++; const i = me.limbs.indexOf(0); host.sfx(7); spray(o.s, o.x, o.y, 20, [0, 4], 7, 1, 0.16); me.glow = 1; wave(pos(o.s, o.x, o.y), at(o.s, frame()), "mint", 7, 0.6); if (i >= 0) { me.limbs[i] = 1; me.grow[i] = 0; } else { host.addScore(150); say("+150", "#b8ffe0"); } }
    for (const p of pads) if (!p.t && Math.abs(p.s - me.s) < 2 && Math.abs(me.x - p.x) < 4) { p.t = 1; me.boost = 1.6; host.sfx(6); }
    // Hindernisse
    for (const o of O) { const d = o.s - me.s; if (d > 3) break; if (o.hit || d < -4) continue; if (Math.abs(d) > DEEP[o.k] + 0.3) { if (d < -DEEP[o.k] - 0.3 && !o.near) { o.near = 1; if (o.min < 0.95) { st.near++; host.addScore(20); say("+20", "#ffffff", 2.4); host.sfx(17); const q = at(me.s, frame()); wave(pos(me.s, me.x, me.y), q, "white", 2.6, 0.25); } } continue; } const e = gapTo(o, me.s, me.x, me.y) - BODY; if (!o.near) o.min = Math.min(o.min, e); if (e < 0 && me.inv <= 0) { o.hit = 1; st.where.push(o.k + "@" + fl(o.s)); hurt(o); if (phase !== RUN) break; } }
    if (me.s >= FIN && phase === RUN) { phase = SPLASH; wait = 3.4; st.done = 1; { const q = at(FIN, frame()), P = pos(FIN, me.x, me.y); for (let i = 0; i < 20; i++) { const a = i / 20 * TAU, z = 7 + (i & 1) * 5; frag("blob", P, [0, 1, 2].map(k => q.r[k] * Math.cos(a) * z + q.u[k] * Math.sin(a) * z - q.f[k] * (13 + R0() * 9)), q, 0.4 + R0() * 0.7, 2, 20); } for (const [z, d] of [[7, 0.6], [13, 1.1], [19, 1.7]]) wave(pos(FIN - 1.4, me.x, me.y), q, "white", z, d); splat("#6b3420", 7); } host.shake(0.7); host.sfx(18); host.sfx(19); const e = Math.hypot(me.x - TX, me.y - TY), n = e < 1.8 ? 500 : e < 3.4 ? 250 : 100, m = me.limbs.reduce((a, b) => a + b, 0) * 200; land = n; st.land = n; host.addScore(n + m); spray(FIN - 1, me.x, me.y, 80, [3, 3, 0], 16, -0.12, 0.42); host.popup(host.w / 2, host.h * 0.3, "+" + n, "#ffe27a"); host.popup(host.w / 2, host.h * 0.42, "+" + m, "#b8ffe0"); }
    camera(dt);
  }
  const fl = Math.floor;

  // ---------- Schluss, wenn alles ab ist: Die Zuckerguss-Kutsche sammelt den Keksmann ein ----------
  // Einstellung 1 (bis CUT) am Unfallort, 2 (bis CUT2) Kutsche fährt vor und er wächst nach, 3 (bis REND) Flug in den Himmel
  const CUT = 0.22, PICK = 0.68, CUT2 = 1.32, REND = 2.47, SKY = 2400, CF = frame(); let cT = 0, cSkip = 0, An = null; // cSkip: ein Tipp springt eine Einstellung weiter
  /** Stelle und Achsen der Kutsche zur Zeit t */
  function coachAt(t) {
    if (t < CUT2) { const k = clamp((t - CUT) / 0.42, 0, 1), e = Math.pow(1 - k, 2.2), z = -46 * e + (t > 0.98 ? gallop(t - 0.98, 1.8, 10, 150) : 0), s = clamp(An.s + z, 1, FIN - 4), q = at(s, CF), b = t > PICK ? -0.55 * Math.exp((PICK - t) * 6) * Math.sin((t - PICK) * 22) : 0; return { p: pos(s, An.x * (1 - e * 0.3), An.y + 4 * e + b), r: q.r.slice(), u: q.u.slice(), f: q.f.slice() }; }
    const P = skyPath(t), N = skyPath(t + 0.03), f = unit([N[0] - P[0], N[1] - P[1], N[2] - P[2]]), bank = 0.35 * Math.sin((t - CUT2) * 3.6) * clamp(REND - t, 0, 1), r0 = unit([-f[2], 0, f[0]]), u0 = [r0[1] * f[2] - r0[2] * f[1], r0[2] * f[0] - r0[0] * f[2], r0[0] * f[1] - r0[1] * f[0]], cb = Math.cos(bank), sb = Math.sin(bank); return { p: P, f, r: [0, 1, 2].map(k => r0[k] * cb + u0[k] * sb), u: [0, 1, 2].map(k => u0[k] * cb - r0[k] * sb) };
  }
  /** Weg nach t Sekunden bei exponentiell wachsendem Tempo v0·e^(kt), gedeckelt auf vm. Quer zur Kamera 150 m/s (2,5 m je Bild bei 60 Bildern/s), genau vom Betrachter weg 340 m/s: dort wandert im Bild fast nichts, die Kutsche wird nur kleiner */
  const gallop = (t, v0, k, vm) => { if (t <= 0) return t * v0; const T = Math.log(vm / v0) / k, e = Math.min(t, T); return v0 / k * (Math.exp(k * e) - 1) + Math.max(0, t - T) * vm; };
  function skyPath(t) { const d = 9 + gallop(t - CUT2, 12, 4.6, 340), L = 8 * Math.exp((9 - d) / 26) * Math.cos((d - 9) * 0.055), h = -4.2 + d * An.up * (0.3 + 0.7 * smooth(clamp((d - 9) / 110, 0, 1))); return [0, 1, 2].map(i => An.c[i] + An.h[i] * d + An.w[i] * L + (i === 1 ? h : 0)); }
  function cine(dt) {
    const a = cT; cT = cSkip || cT + dt; cSkip = 0; const hit = t => a < t && cT >= t; if (cT >= REND) { over = true; host.gameOver(); return; }
    if (cT < CUT) { me.v *= 1 - dt * 2.5; me.s = Math.min(FIN - 30, me.s + me.v * dt * 0.4); camera(dt); return; }
    if (hit(CUT)) { const s = clamp(me.s, 50, FIN - 46), roll = s > ROLL - 60 && s < ROLLEND + 60; An = { s, q: at(s, frame()), x: clamp(me.x, roll ? -3 : -6, roll ? 3 : 6), y: flying(s) ? clamp(me.y - 3, -6, roll ? -2.5 : 1) : 0 }; An.side = An.x > 0 ? -1 : 1; me.v = 0; trail.length = 0; splats.length = 0; me.dizzy = me.tum = me.coat = 0; host.sfx(24); }
    if (hit(PICK)) { const q = at(An.s, frame()), P = pos(An.s, An.x, An.y + 2.6); wave(P, q, "gold", 7, 0.5); wave(P, q, "white", 4.5, 0.35); spray(An.s, An.x, An.y + 2.6, 34, [0, 4, 6], 8, 0, 0.2); host.sfx(16); host.shake(0.15); }
    for (let i = 0; i < 4; i++) if (hit(PICK + 0.04 + i * 0.06)) { me.limbs[i] = 1; me.grow[i] = 0; me.glow = 0.7; host.sfx(9 + i * 2); spray(An.s, An.x + (i & 1 ? 1 : -1), An.y + (i < 2 ? 4 : 3), 8, [5, 6, 0], 5, 0, 0.14); }
    if (hit(0.95)) { host.sfx(7); host.sfx(24); }
    if (hit(CUT2)) { me.s = SKY; frags.length = waves.length = trail.length = 0; for (const o of bits) o.t = 0; sun(SKY); const l = Math.hypot(SD[0], SD[2]), h = [SD[0] / l, 0, SD[2] / l], p = pos(SKY, 0, 0); An.h = h; An.w = [-h[2], 0, h[0]]; An.c = [p[0], p[1] + 45, p[2]]; An.up = SD[1] / l; host.sfx(6); trT = 0; }
    if (cT >= CUT2) { const K = coachAt(cT); trT -= dt; if (trT <= 0) { trT = 0.036; trail.unshift({ p: [0, 1, 2].map(k => K.p[k] - K.f[k] * 2.4 + K.u[k]), r: K.r, u: K.u, w: 1.15 }); if (trail.length > 24) trail.pop(); } if (trail[0]) { const j = trail[0]; for (let k = 0; k < 3; k++) j.p[k] = K.p[k] - K.f[k] * 2.4 + K.u[k]; j.r = K.r; j.u = K.u; } if (R0() < 0.75) bit([0, 1, 2].map(k => K.p[k] - K.f[k] * 2 + R1() * 1.6), [R1() * 2, -1 + R1(), R1() * 2], 1.1, [0, 6, 4, 5][fl(R0() * 4)], 0.16, 3); for (const t of [1.6, 1.95]) if (hit(t)) host.sfx(24); if (hit(CUT2 + 0.62)) host.sfx(15); }
    else { const K = coachAt(cT); if (R0() < 0.7) bit([0, 1, 2].map(k => K.p[k] - K.f[k] * 2 + R1() * 1.8), [R1() * 2, 1 + R0() * 2, R1() * 2], 0.8, R0() < 0.6 ? 0 : 4, 0.2, 5); }
    cineCam();
  }
  function cineCam() {
    if (cT < CUT2) { const k = clamp((cT - CUT) / (CUT2 - CUT), 0, 1), q = An.q, W = (x, y, z) => [0, 1, 2].map(i => q.p[i] + q.r[i] * x + q.u[i] * y + q.f[i] * z), P = W(An.x + An.side * lerp(7.4, 5.6, k), An.y + lerp(5.4, 4.6, k), lerp(11.5, 10, k)), T0 = W(An.x - An.side * 0.6, An.y + lerp(4.6, 3.2, Math.min(1, k * 1.6)), 0); for (let i = 0; i < 3; i++) { cam.p[i] = P[i]; cam.f[i] = T0[i] - P[i]; cam.u[i] = q.u[i]; } unit(cam.f); cam.fov = lerp(0.86, 0.76, k); return; }
    const K = skyPath(cT), k = (cT - CUT2) / (REND - CUT2), D = unit([K[0] - An.c[0], K[1] + 2 - An.c[1], K[2] - An.c[2]]); for (let i = 0; i < 3; i++) { cam.p[i] = An.c[i]; cam.f[i] = lerp(D[i] * 0.72 + An.h[i] * 0.28, SD[i], 0.85 * smooth(clamp(k * 1.25, 0, 1))); cam.u[i] = i === 1 ? 1 : 0; } unit(cam.f); cam.fov = lerp(0.98, 0.7, smooth(clamp(k, 0, 1)));
  }

  // ---------- Kamera ----------
  const cam = { p: [0, 0, 0], f: [0, 0, -1], u: [0, 1, 0], fov: 1.1, x: 0, y: 0 }; let camSnap = true; const CQ = frame(), CA = frame();
  function camera(dt) {
    const fly = clamp((me.s - CLIFF) / 40, 0, 1), near = phase === SPLASH ? smooth(clamp((3.1 - wait) / 0.9, 0, 1)) : 0, k = camSnap ? 1 : 1 - Math.exp(-dt * (near ? 7 : 11)); cam.x += (lerp(me.x * 0.74, TX, near) - cam.x) * k; cam.y += (lerp(me.y * 0.74, TY, near) - cam.y) * k; const intro = phase === READY ? clamp(wait / 1.5, 0, 1) : 0, back = 8.4 - intro * 1.8 + (phase === SPLASH ? 1.6 * smooth(clamp((3.4 - wait) / 0.5, 0, 1)) - near * 0.6 : 0), s = Math.min(me.s, FIN) - back;
    const q = at(Math.max(0, s), CQ), a = at(Math.min(me.s, FIN - 6) + 12, CA), high = lerp(lerp(4.1, 3.0, fly), 0.6, near); for (let i = 0; i < 3; i++) { cam.p[i] = q.p[i] + q.r[i] * cam.x + q.u[i] * (cam.y + high); cam.f[i] = lerp(q.f[i], a.f[i], 0.6) - q.u[i] * lerp(0.2, 0.15, fly); cam.u[i] = q.u[i] + q.r[i] * me.lean * 0.1; } unit(cam.f); unit(cam.u);
    const fov = 1.04 + clamp((me.v - 25) / 60, 0, 1) * 0.3 + (me.boost > 0 ? 0.05 : 0); cam.fov += (fov - cam.fov) * (camSnap ? 1 : Math.min(1, dt * 4)); camSnap = false;
  }

  // ---------- Netzbau: Dreiecke mit Farbe, Normale und Glanz; das Licht rechnet der Shader ----------
  const CC = {}, col = h => CC[h] || (CC[h] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  let V = [], K = [], N3 = [], M = { p: [0, 0, 0], r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1] }; const ID = M;
  let seed = 20261229; const rs = () => (seed = (seed * 16807) % 2147483647) / 2147483647, ri = n => fl(rs() * n);
  // Feste Welt: Sonne, Grundlicht und Glanz werden beim Laden eingerechnet, je Ort mit der Tageszeit, zu der man dort vorbeikommt
  let BAKE = false, bakeS = -1; const BT = [];
  function dayAt(s) { const i = clamp(Math.round(s / 6), 0, 520); if (!BT[i]) { sun(i * 6); const q = at(clamp(i * 6, 0, DIVE), frame()); BT[i] = { d: SD.slice(), u: SU.slice(), a: AM.slice(), h: unit([SD[0] - q.f[0], SD[1] + 0.35, SD[2] - q.f[2]]) }; } return BT[i]; }
  /** Bahnstelle, die einen Ort prägt: weich gemittelt über nahe Wegpunkte, damit nirgends Lichtkanten entstehen */
  const GS = new Map(), GD = 44;
  function wayNode(i, j) { const k = i * 4096 + j; let v = GS.get(k); if (v === undefined) { let a = 0, w = 0; const x = i * GD, z = j * GD; for (let n = 0; n < WAY.length; n += 2) { const p = WAY[n], d = (x - p[0]) ** 2 + (z - p[2]) ** 2 + 900, q = 1 / (d * d); let s = p[3]; if (s > ROLL - 20 && s < ROLLEND + 30) s = s < (ROLL + ROLLEND) / 2 ? ROLL - 20 : ROLLEND + 30; a += s * q; w += q; } GS.set(k, v = a / w); } return v; }
  function wayAt(x, z) { const X = x / GD, Z = z / GD, i = Math.floor(X), j = Math.floor(Z), a = X - i, e = Z - j; const s = lerp(lerp(wayNode(i, j), wayNode(i + 1, j), a), lerp(wayNode(i, j + 1), wayNode(i + 1, j + 1), a), e); return s > ROLL - 20 && s < ROLLEND + 30 ? (s < (ROLL + ROLLEND) / 2 ? ROLL - 20 : ROLLEND + 30) : s; }
  function baked(C, n, gl) { const o = V.length - 3, D = dayAt(bakeS >= 0 ? bakeS : wayAt(V[o], V[o + 2])), l = 0.5 + 0.5 * dot(n, D.d), sp = gl ? Math.pow(Math.max(0, dot(n, D.h)), 22) * 215 * gl : 0, t = (1 - l) * C[2] / 255; return [0, 1, 2].map(k => clamp(C[k] * (D.a[k] + D.u[k] * l) + (k === 0 ? 14 : k === 2 ? 20 : 0) * t + sp * D.u[k], 0, 255)); }
  /** Ecke in örtlichen Achsen (x rechts, y oben, z vorn) mit Normale; gl = Glanz 0–1 */
  function vx(x, y, z, a, b, c, h, gl, flag) {
    const C = typeof h === "string" ? col(h) : h, n = [0, 0, 0]; for (let k = 0; k < 3; k++) { V.push(M.p[k] + M.r[k] * x + M.u[k] * y + M.f[k] * z); n[k] = M.r[k] * a + M.u[k] * b + M.f[k] * c; } unit(n);
    const E = BAKE ? baked(C, n, gl) : C; K.push(E[0], E[1], E[2], flag || 0); N3.push(n[0] * 127, n[1] * 127, n[2] * 127, (gl || 0) * 127);
  }
  /** Ebenes Dreieck, Normale weg von m (Mitte des Körpers) */
  function tri(a, b, c, h, m, gl, flag) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2]; let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const e = m ? nx * (a[0] - m[0]) + ny * (a[1] - m[1]) + nz * (a[2] - m[2]) : ny; if (e < 0) { nx = -nx; ny = -ny; nz = -nz; } for (const q of [a, b, c]) vx(q[0], q[1], q[2], nx, ny, nz, h, gl, flag); }
  const quad = (a, b, c, d, h, m, gl, flag) => { tri(a, b, c, h, m, gl, flag); tri(a, c, d, h, m, gl, flag); };
  function box(x, y, z, w, h, d, side, top) { const a = w / 2, b = d / 2, m = [x, y + h / 2, z], P = (i, j, k) => [x + a * i, y + h * j, z + b * k]; quad(P(-1, 0, -1), P(1, 0, -1), P(1, 1, -1), P(-1, 1, -1), side, m); quad(P(-1, 0, 1), P(1, 0, 1), P(1, 1, 1), P(-1, 1, 1), side, m); quad(P(-1, 0, -1), P(-1, 0, 1), P(-1, 1, 1), P(-1, 1, -1), side, m); quad(P(1, 0, -1), P(1, 0, 1), P(1, 1, 1), P(1, 1, -1), side, m); quad(P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), top || side, m); quad(P(-1, 0, -1), P(1, 0, -1), P(1, 0, 1), P(-1, 0, 1), side, m); }
  /** Rundkörper aus Punkten; N liefert Lage+Normale für (i,j) */
  function patch(ni, nj, F, cf, gl, flag) { for (let i = 0; i < ni; i++) for (let j = 0; j < nj; j++) { const a = F(i, j), b = F(i + 1, j), c = F(i + 1, j + 1), d = F(i, j + 1), h = typeof cf === "function" ? cf(i, j) : cf; for (const q of [a, b, c, a, c, d]) vx(q[0], q[1], q[2], q[3], q[4], q[5], h, gl, flag); } }
  function sph(x, y, z, rx, ry, rz, n, m, cf, gl, from, to) { from = from === undefined ? -0.5 : from; to = to === undefined ? 0.5 : to; patch(n, m, (i, j) => { const a = i / n * TAU, b = lerp(from, to, j / m) * PI, X = Math.cos(a) * Math.cos(b), Y = Math.sin(b), Z = Math.sin(a) * Math.cos(b); return [x + X * rx, y + Y * ry, z + Z * rz, X / rx, Y / ry, Z / rz]; }, cf, gl === undefined ? 0.7 : gl); }
  /** Drehkörper um die Hochachse aus Profilpunkten [Radius, Höhe] */
  function lathe(x, y, z, pr, n, cf, gl) { const m = pr.length - 1; patch(n, m, (i, j) => { const a = i / n * TAU, p = pr[j], q0 = pr[Math.max(0, j - 1)], q1 = pr[Math.min(m, j + 1)], dr = q1[0] - q0[0], dy = q1[1] - q0[1], l = Math.hypot(dr, dy) || 1; return [x + Math.cos(a) * p[0], y + p[1], z + Math.sin(a) * p[0], Math.cos(a) * dy / l, -dr / l, Math.sin(a) * dy / l]; }, cf, gl === undefined ? 0.5 : gl); }
  /** Schlauch entlang von Punkten */
  function tube(pts, r, n, cf, gl) { const m = pts.length - 1, fr = pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(m, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), h = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], s = unit([t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]]); return [s, [s[1] * t[2] - s[2] * t[1], s[2] * t[0] - s[0] * t[2], s[0] * t[1] - s[1] * t[0]]]; }); patch(n, m, (i, j) => { const a = i / n * TAU, p = pts[j], [s, w] = fr[j], c = Math.cos(a), e = Math.sin(a), nx = s[0] * c + w[0] * e, ny = s[1] * c + w[1] * e, nz = s[2] * c + w[2] * e, R = typeof r === "function" ? r(j / m) : r; return [p[0] + nx * R, p[1] + ny * R, p[2] + nz * R, nx, ny, nz]; }, cf, gl === undefined ? 0.6 : gl); }
  const line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => [0, 1, 2].map(k => lerp(a[k], b[k], i / n)));
  const RED = "#f0304a", WHITE = "#fffaf4", DARK = "#5a2c1c", MILK = "#8f5230", CREAM = "#fff0d8", stripe = n => (i, j) => (i + j) % n < n / 2 ? RED : WHITE;
  function torus(x, y, z, R, r, n, m, cf, gl) { patch(n, m, (i, j) => { const a = i / n * TAU, b = j / m * TAU, c = Math.cos(a), s = Math.sin(a), q = R + r * Math.cos(b); return [x + c * q, y + s * q, z + r * Math.sin(b), c * Math.cos(b), s * Math.cos(b), Math.sin(b)]; }, cf, gl); }
  function plate(x, y, z, R, d, n, cf, edge) { for (const s of [-1, 1]) patch(n, 3, (i, j) => { const a = i / n * TAU + j * 0.5, r = R * j / 3; return [x + Math.cos(a) * r, y + Math.sin(a) * r, z + s * d * (1 - 0.35 * j / 3), Math.cos(a) * j * 0.12, Math.sin(a) * j * 0.12, s]; }, cf, 0.6); torus(x, y, z, R, d * 0.75, n, 5, edge, 0.7); }
  function pack() { const n = V.length / 3, b = new ArrayBuffer(n * 20), f = new Float32Array(b), u = new Uint8Array(b), g = new Int8Array(b); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) f[i * 5 + k] = V[i * 3 + k]; for (let k = 0; k < 4; k++) { u[i * 20 + 12 + k] = K[i * 4 + k]; g[i * 20 + 16 + k] = N3[i * 4 + k]; } } V = []; K = []; N3 = []; M = ID; return { b, n, st: 20 }; }
  /** Netz ohne Beleuchtung (Normale 0) */
  const flat = fn => mesh1(() => { fn(); N3.fill(0); });
  const mesh1 = fn => { V = []; K = []; N3 = []; M = ID; fn(); return pack(); };
  function packCells(size) {
    const n = V.length / 9, m = new Map(); for (let i = 0; i < n; i++) { const o = i * 9, k = fl((V[o] + V[o + 3] + V[o + 6]) / 3 / size) + "," + fl((V[o + 2] + V[o + 5] + V[o + 8]) / 3 / size); let q = m.get(k); if (!q) m.set(k, q = { t: [], a: [1e9, 1e9, 1e9], b: [-1e9, -1e9, -1e9] }); q.t.push(i); for (let e = 0; e < 9; e++) { q.a[e % 3] = Math.min(q.a[e % 3], V[o + e]); q.b[e % 3] = Math.max(q.b[e % 3], V[o + e]); } }
    const V2 = [], K2 = [], M2 = [], cells = []; for (const q of m.values()) { const from = V2.length / 3; for (const i of q.t) { for (let e = 0; e < 9; e++) V2.push(V[i * 9 + e]); for (let e = 0; e < 12; e++) { K2.push(K[i * 12 + e]); M2.push(N3[i * 12 + e]); } } cells.push({ from, n: q.t.length * 3, c: [0, 1, 2].map(k => (q.a[k] + q.b[k]) / 2), r: Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) / 2 }); } V = V2; K = K2; N3 = M2; const o = pack(); o.cells = cells; return o;
  }
  /** Örtliche Achsen auf der Bahn bei s (x rechts, y oben, z voraus) */
  function on(s, x, y) { const q = at(s, frame()); q.p = pos(s, x || 0, y || 0); M = q; }
  const stand = (x, y, z, a, k) => { const c = Math.cos(a || 0) * (k || 1), s = Math.sin(a || 0) * (k || 1); M = { p: [x, y, z], r: [c, 0, s], u: [0, k || 1, 0], f: [-s, 0, c] }; };

  // ---------- Gelände ----------
  const smooth = t => t * t * (3 - 2 * t), hash = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return q - Math.floor(q); };
  function noise(x, z) { const i = Math.floor(x), j = Math.floor(z), a = smooth(x - i), b = smooth(z - j); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); }
  let WAY = [];
  const LD = { h: 0, d: 0 };
  function land0(x, z) {
    let h = 5 + noise(x / 90, z / 90) * 26 + noise(x / 38 + 9, z / 38) * 8, cap = 1e9, near = 1e9, nb = 1e9, ny = 0; for (const w of WAY) { const d = Math.hypot(x - w[0], z - w[2]); if (d < near) near = d; if (w[3] < CLIFF - 8 && d < nb) { nb = d; ny = w[1]; } } h = Math.max(h, ny - 17 - Math.max(0, nb - 24) * 0.82 - Math.max(0, nb - 90) * 0.4);
    for (const w of WAY) { if (w[3] < CLIFF + 6) continue; const d = Math.hypot(x - w[0], z - w[2]); if (d > 130) continue; if (w[3] > RIVER - 130 && w[3] < ROLL - 30) { const e = -6 + Math.max(0, d - 26) * 0.7; if (e < cap) cap = e; } const e = w[1] - 15 + Math.max(0, d - 26) * (w[3] < WOOD ? 2.6 : 1.1); if (e < cap) cap = e; } LD.d = near; LD.h = Math.min(h, cap); return LD.h;
  }
  const MINT = "#9fe8c4", PINK = "#ffb4d2", LILA = "#cdb0f4", LEMON = "#ffe89a", SKYB = "#a4dcf8", PEACH = "#ffcfa4", PASTEL = [MINT, PINK, LILA, LEMON, SKYB, PEACH];
  let GX = null, LAKE = null;
  /** Schokosee mit Wellen: eigenes Netz, weil er als einzige große Fläche je Bildpunkt glitzert */
  function lake() { M = ID; const W = 60, [x0, z0, x1, z1] = LAKE; for (let X = x0; X < x1; X += W) for (let Z = z0; Z < z1; Z += W) quad([X, 0, Z], [X + W, 0, Z], [X + W, 0, Z + W], [X, 0, Z + W], (fl(X / W) + fl(Z / W)) & 1 ? "#8a4a2a" : "#83452a", null, 0, 100); }
  /** Höhe des Geländenetzes (nicht der glatten Formel) */
  function ground(x, z) { const [x0, z0, nx, nz, D, H] = GX, X = clamp((x - x0) / D, 0, nx - 0.001), Z = clamp((z - z0) / D, 0, nz - 0.001), i = fl(X), j = fl(Z), a = X - i, e = Z - j, J = (i, j) => H[j * (nx + 1) + i], A = J(i, j), C = J(i + 1, j + 1); return a > e ? A + (J(i + 1, j) - A) * a + (C - J(i + 1, j)) * e : A + (C - J(i, j + 1)) * a + (J(i, j + 1) - A) * e; }
  /** Weicher Schlagschatten, vorab berechnet: liegt auf dem Gelände, von der Sonne weg gestreckt */
  const CASTS = []; function shadows() { M = ID; for (const [x, z, r, h] of CASTS) { const D = dayAt(wayAt(x, z)).d, l = Math.hypot(D[0], D[2]) || 1, dx = -D[0] / l, dz = -D[2] / l, len = Math.min(h * l / Math.max(0.2, D[1]), 34), P = (i, j) => { const a = i / 12 * TAU, k = j / 3, u = Math.cos(a) * k, v = Math.sin(a) * k, w = u > 0 ? r + len : r, X = x + dx * u * w - dz * v * r * (u > 0 ? 1 - u * 0.35 : 1), Z = z + dz * u * w + dx * v * r * (u > 0 ? 1 - u * 0.35 : 1); return [X, Math.max(ground(X, Z), 0.3) + 0.35, Z, 0, 1, 0]; }; patch(12, 3, P, [58, 30, 78], 0); } N3.fill(0); }
  function terrain() {
    let a = [1e9, 1e9], b = [-1e9, -1e9]; for (const w of WAY) { a = [Math.min(a[0], w[0]), Math.min(a[1], w[2])]; b = [Math.max(b[0], w[0]), Math.max(b[1], w[2])]; } const D = 22, x0 = a[0] - 400, z0 = a[1] - 400, nx = Math.ceil((b[0] - x0 + 400) / D), nz = Math.ceil((b[1] - z0 + 400) / D), H = new Float32Array((nx + 1) * (nz + 1)), J = (i, j) => (j * (nx + 1) + i); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[J(i, j)] = land0(x0 + i * D, z0 + j * D);
    M = ID; const hue = (x, y, z, sl) => y > 95 ? (sl < 0.5 ? "#c98a66" : sl < 0.62 ? "#f6dcc8" : WHITE) : sl < 0.5 ? "#b97a58" : y < 3 ? "#e9bd92" : noise(x / 120 + 40, z / 120) > 0.55 ? (noise(x / 30, z / 30) > 0.5 ? "#ffc4dc" : "#ffb2d0") : noise(x / 30, z / 30) > 0.5 ? "#b4efcf" : "#9fe4c0";
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const X = x0 + i * D, Z = z0 + j * D, P = [[X, H[J(i, j)], Z], [X + D, H[J(i + 1, j)], Z], [X + D, H[J(i + 1, j + 1)], Z + D], [X, H[J(i, j + 1)], Z + D]]; if (Math.max(P[0][1], P[1][1], P[2][1], P[3][1]) < -1) continue; for (const t of [[0, 1, 2], [0, 2, 3]]) { const A = P[t[0]], B = P[t[1]], C = P[t[2]], n = unit([(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0])]); tri(A, B, C, hue(X, (A[1] + B[1] + C[1]) / 3, Z, Math.abs(n[1]))); } }
    GX = [x0, z0, nx, nz, D, H]; LAKE = [x0, z0, b[0] + 400, b[1] + 400];
  }

  // ---------- Süßes am Rand (Pastell, nie im Weg) ----------
  const DECO = {
    lolly(k) { const a = PASTEL[k % 6], b = WHITE; tube(line([0, -2, 0], [0, 13, 0], 6), 0.5, 5, WHITE); plate(0, 17, 0, 5.4, 0.9, 16, (i, j) => (i + j * 2) % 4 < 2 ? a : b, a); },
    cane(k) { const a = PASTEL[k % 6], p = []; for (let i = 0; i <= 6; i++) p.push([0, -2 + i * 2.4, 0]); for (let i = 1; i <= 6; i++) { const t = i / 6 * PI; p.push([3 - Math.cos(t) * 3, 12.4 + Math.sin(t) * 3, 0]); } tube(p, 0.9, 6, (i, j) => (i + j) % 3 ? WHITE : a); },
    drop(k) { const a = PASTEL[k % 6]; lathe(0, -1, 0, [[5.4, 0], [5.2, 2.4], [4.4, 5], [2.8, 6.8], [0, 7.4]], 12, a, 0.9); },
    cup(k) { lathe(0, -1, 0, [[4, 0], [5.8, 5]], 14, (i) => i & 1 ? PASTEL[(k + 1) % 6] : WHITE, 0.2); lathe(0, 4, 0, [[6.2, 0], [6.6, 1.2], [5.4, 3], [5, 3.6], [4.4, 5.4], [3.4, 6], [2.6, 7.6], [0, 9.4]], 10, PASTEL[k % 6], 0.6); sph(0, 14, 0, 1.3, 1.3, 1.3, 8, 6, "#ff7a90", 1); },
    ice(k) { lathe(0, -3, 0, [[0.2, 0], [5, 14]], 12, (i, j) => i & 1 ? "#e8ae6a" : "#d99a56", 0.1); sph(0, 13, 0, 5.6, 5.2, 5.6, 10, 6, PASTEL[k % 6], 0.5); sph(0, 19.6, 0, 4.4, 4.2, 4.4, 10, 6, PASTEL[(k + 2) % 6], 0.5); },
    donut(k) { const m = M; M = { p: [m.p[0], m.p[1], m.p[2]], r: m.r, u: m.u, f: m.f }; torus(0, 5, 0, 5, 2.6, 15, 8, (i, j) => j > 0 && j < 5 ? (i * 7 + j * 3) % 11 === 0 ? PASTEL[i % 6] : PASTEL[k % 6] : "#e0a468", 0.6); },
    house(k) { box(0, -2, 0, 11, 10, 9, "#c9834a"); const m = [0, 9, 0]; quad([-6.4, 7.4, -5.4], [0, 13.4, -5.4], [0, 13.4, 5.4], [-6.4, 7.4, 5.4], WHITE, m, 0.3); quad([6.4, 7.4, -5.4], [0, 13.4, -5.4], [0, 13.4, 5.4], [6.4, 7.4, 5.4], WHITE, m, 0.3); for (const s of [-1, 1]) { tri([-5.5, 8, 4.5 * s], [5.5, 8, 4.5 * s], [0, 13, 4.5 * s], "#c9834a", m); box(0, -2, 4.6 * s, 2.6, 5.6, 0.3, "#8f5230"); for (const x of [-3.4, 3.4]) box(x, 3, 4.6 * s, 2, 2.2, 0.3, LEMON); for (let i = 0; i < 5; i++) sph(-4.8 + i * 2.4, 7.6 + (2 - Math.abs(i - 2)) * 2.3, 5 * s, 0.6, 0.6, 0.6, 6, 4, PASTEL[(i + k) % 6], 1); } },
    cake(k) { const a = PASTEL[k % 6]; for (let i = 0; i < 3; i++) { const r = 11 - i * 3.2, y = -2 + i * 6; lathe(0, y, 0, [[r, 0], [r, 2.4]], 16, "#f3cf94", 0.1); lathe(0, y + 2.4, 0, [[r + 0.1, 0], [r + 0.1, 0.8]], 16, "#ff9fb8", 0.3); lathe(0, y + 3.2, 0, [[r, 0], [r, 1.6], [r + 0.6, 1.8], [r + 0.5, 2.8], [0, 3]], 16, (q, j) => j === 0 ? (q % 3 ? "#f3cf94" : a) : a, 0.5); } tube(line([0, 16, 0], [0, 21, 0], 4), 0.5, 5, (i, j) => (i + j) & 1 ? WHITE : LEMON); sph(0, 22, 0, 0.7, 1.2, 0.7, 6, 5, "#ffd040", 1); },
    bear(k) { const a = PASTEL[k % 6]; sph(0, 3.6, 0, 3.6, 4.4, 3, 10, 8, a, 1); sph(0, 9.6, 0, 2.9, 2.7, 2.6, 10, 7, a, 1); for (const s of [-1, 1]) { sph(s * 2.1, 12, 0, 1.1, 1.1, 0.8, 7, 5, a, 1); sph(s * 3.4, 5.4, 1.2, 1.2, 1.9, 1.2, 7, 5, a, 1); sph(s * 1.9, 0.4, 1.8, 1.5, 1.4, 1.9, 7, 5, a, 1); } }
  }, DK = Object.keys(DECO), SHW = { lolly: [3.4, 17], cane: [2.6, 13], drop: [5, 6], cup: [5.6, 10], ice: [4.6, 18], donut: [5, 8], house: [7, 11], cake: [10, 14], bear: [4.4, 11] };
  function wattle(x, y, z, k, c) { stand(x, y, z, rs() * 6, k); sph(0, 0, 0, 9, 5.4, 7, 8, 5, c, 0); sph(8, -1, 2, 6, 4, 5, 7, 4, c, 0); sph(-8, -1.4, -1, 6.4, 3.8, 5, 7, 4, c, 0); sph(2, 3.6, -1, 5.4, 4, 5, 7, 4, c, 0); }

  function slope() { // Rutschbahn: Zuckerdecke mit Streifen, hochgezogene Ränder
    const X = [-34, -20, -13, -9.6, -5, 0, 5, 9.6, 13, 20, 34], Y = [-30, -7, 1.5, 0.4, 0, 0, 0, 0.4, 1.5, -7, -30], N = CLIFF / 4 | 0; let a = null;
    for (let i = -6; i <= N; i++) { const s = clamp(i * 4, 0, CLIFF), q = at(s, frame()), back = i < 0 ? i * 4 : 0, b = X.map((x, k) => [0, 1, 2].map(e => q.p[e] + q.f[e] * back + q.r[e] * x + q.u[e] * (Y[k] - 0.05) + (e === 1 ? -Math.abs(back) * 0 : 0))); M = ID; if (a) for (let k = 0; k < X.length - 1; k++) { const edge = k === 2 || k === 7, out = k < 2 || k > 7; quad(a[k], a[k + 1], b[k + 1], b[k], out ? (k === 0 || k === 9 ? "#c98a66" : "#fff6ee") : edge ? (i & 1 ? "#ff9cc0" : WHITE) : (i >> 1) & 1 ? "#fff4f2" : k === 4 || k === 5 ? "#ffd3e2" : "#ffdbe7", null, edge ? 0.5 : 0); } a = b; }
    // Klippe: angeschnittene Torte unter der Kante
    on(CLIFF, 0, 0); M = { p: M.p, r: M.r, u: [0, 1, 0], f: unit([M.f[0], 0, M.f[2]]) }; const R = 40; let y = 0; for (const [d, c] of [[1.4, WHITE], [7, "#f0c98a"], [2, "#ff8fb0"], [7, "#f0c98a"], [2.2, CREAM], [9, "#7a4028"], [2.2, CREAM], [9, "#7a4028"], [2, "#ff8fb0"], [22, "#f0c98a"], [3, CREAM], [40, "#7a4028"]]) { patch(14, 1, (i, j) => { const t = (i / 14 - 0.5) * 2.5; return [Math.sin(t) * R, y - j * d - 0.1, Math.cos(t) * 16 - 16.2, Math.sin(t), 0.1, Math.cos(t)]; }, c, 0.15); y -= d; }
    for (let i = 0; i < 11; i++) { const t = (i / 10 - 0.5) * 2.3, l = 3 + hash(i, 3) * 6; tube(line([Math.sin(t) * (R + 0.2), 0, Math.cos(t) * 16 - 15.8], [Math.sin(t) * (R + 0.2), -l, Math.cos(t) * 16 - 15.8], 2), 1.5, 6, WHITE, 0.5); sph(Math.sin(t) * (R + 0.2), -l, Math.cos(t) * 16 - 15.8, 1.5, 1.7, 1.5, 6, 5, WHITE, 0.5); }
    for (let s = 16; s < CLIFF - 8; s += 22) for (const e of [-1, 1]) { on(s, e * 13.4, 1.4); tube(line([0, -1, 0], [0, 4, 0], 4), 0.28, 5, WHITE); sph(0, 4.6, 0, 0.8, 0.8, 0.8, 7, 5, PASTEL[(s / 22 | 0) % 6], 1); }
  }
  function cane(len0, len1, r) { tube(line([0, len0, 0], [0, len1, 0], Math.max(2, Math.round((len1 - len0) / 1.3))), r, 8, stripe(4), 0.8); }
  function truffle(r) { sph(0, 0, 0, r, r, r, 12, 9, (i, j) => j >= 7 || j === 6 && i % 3 ? "#ffeedd" : DARK, 0.9); }
  function solids() { // feste Hindernisse: Rot-Weiß oder dunkle Schokolade
    for (const o of O) { if (o.k !== "wafer") continue; switch (o.k) {
      case "wafer": on(o.s, 0, o.y); for (const e of [-1, 1]) { tube(line([e * 21, -30, 0], [e * 21, 6, 0], 5), 1.5, 7, MILK, 0.6); } break;
    } }
  }
  const wallMesh = o => mesh1(() => { const n = 24; patch(n, 1, (i, j) => { const a = i / n * TAU, c = Math.cos(a), s = Math.sin(a); return j ? [c * 14, s * 12.4, 0, 0, 0, -1] : [o.x + c * o.r, o.y + s * o.r, 0, 0, 0, -1]; }, i => i & 1 ? DARK : "#673421", 0.2); torus(o.x, o.y, 0, o.r + 0.3, 0.42, 24, 7, (i) => (i % 4) < 2 ? RED : WHITE, 0.8); });
  function tunnel() { // Biskuitrolle
    const n = 16, st = 8, N = Math.ceil((ROLLEND - ROLL) / st), RX = 13.6, RY = 11.8; let a = null, oa = null; M = ID; for (let i = 0; i <= N; i++) { const q = at(ROLL + i * st, frame()), mk = (rx, ry) => Array.from({ length: n + 1 }, (_, j) => { const t = j / n * TAU, c = Math.cos(t), s = Math.sin(t), v = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 3; k++) { v[k] = q.p[k] + q.r[k] * c * rx + q.u[k] * s * ry; v[k + 3] = -(q.r[k] * c + q.u[k] * s); } return v; }), b = mk(RX, RY), ob = mk(44, 40);
      if (a) for (let j = 0; j < n; j++) { bakeS = ROLL + (i - 0.5) * st; const h = (j + i) % 8 === 0 ? "#ff8fb0" : (j + i) % 8 === 1 ? CREAM : i & 1 ? "#f6d194" : "#eec384"; for (const [p, s, w] of [[a[j], 1], [b[j], 1], [b[j + 1], 1], [a[j], 1], [b[j + 1], 1], [a[j + 1], 1]]) vx(p[0], p[1], p[2], p[3], p[4] + 0.35, p[5], h, 0.1); bakeS = i < N / 2 ? ROLL - 20 : ROLLEND + 30; for (const p of [oa[j], ob[j], ob[j + 1], oa[j], ob[j + 1], oa[j + 1]]) vx(p[0], p[1], p[2], -p[3], -p[4], -p[5], j & 1 ? "#a45f3a" : "#b06a42", 0.4); } a = b; oa = ob; }
    bakeS = -1; for (const [s, e] of [[ROLL, -1], [ROLLEND, 1]]) { on(s, 0, 0); patch(28, 8, (i, j) => { const t = i / 28 * TAU, k = clamp((j + i / 28 - 0.5) / 7.6, 0, 1), r = 0.02 + k; return [Math.cos(t) * lerp(RX, 44, r), Math.sin(t) * lerp(RY, 40, r), e * 0.3, 0, 0.3, e]; }, (i, j) => j === 0 ? CREAM : j % 3 === 0 ? CREAM : j % 3 === 1 ? "#ff8fb0" : "#f3cb8c", 0.15); }
  }
  let MUG = null;
  function mug() { const c = pos(FIN, 0, 0); MUG = c; stand(c[0], c[1], c[2], 0); const R = 19; lathe(0, -34, 0, [[14, 0], [17, 3], [R + 1, 12], [R + 1.4, 38], [R + 2.4, 39.6], [R + 1.2, 40.6], [R - 0.2, 39.4], [R - 0.4, 33]], 26, (i, j) => j === 2 ? (i % 4 < 2 ? "#ffd3e2" : "#ff9cc0") : WHITE, 0.6); tube(Array.from({ length: 11 }, (_, i) => { const t = -PI / 2 + i / 10 * PI; return [R + 0.6 + Math.cos(t) * 11, -12 + Math.sin(t) * 11, 0]; }), 2.4, 8, "#ff9cc0", 0.6);
    patch(26, 4, (i, j) => { const t = i / 26 * TAU, r = (R - 0.3) * j / 4; return [Math.cos(t) * r, -0.9, Math.sin(t) * r, 0, 1, 0]; }, (i, j) => (i + j * 3) % 9 === 0 ? "#b87a50" : "#96562f", 0); const q = pos(FIN, TX, TY); for (const [x, z, r] of [[-9, 6, 2.2], [8, -9, 2.4], [-6, -10, 2.1], [10, 9, 2.2], [-13, -2, 1.9]]) if (Math.hypot(x - q[0] + c[0], z - q[2] + c[2]) > 8.5) lathe(x, -1.6, z, [[r, 0], [r, 1.6], [r * 0.9, 2], [0, 2.05]], 14, "#fff2f4", 0.2);
    for (const [x, z, r] of [[-3, 13, 2], [-14, 5, 1.6], [2, -14, 1.7]]) if (Math.hypot(x - q[0] + c[0], z - q[2] + c[2]) > 8) { lathe(x, -1.3, z, [[r, 0], [r * 1.04, 0.4], [r * 0.9, 0.7], [0, 0.78]], 14, "#d9994f", 0.1); for (let i = 0; i < 6; i++) sph(x + Math.cos(i * 2.4) * r * 0.62 * (0.4 + (i % 3) * 0.3), -0.56, z + Math.sin(i * 2.4) * r * 0.62 * (0.4 + (i % 3) * 0.3), 0.2, 0.12, 0.2, 6, 4, DARK, 0.6); }
    tart(q[0] - c[0], q[2] - c[2]);
  }
  /** Landeplatz: ein Kirschtörtchen. Die Ringe der Wertung ergeben sich aus dem Belag: Kirschen auf Sahnetupfen (außen, 3,4 m), Bonbons (1,8 m), Sahnekissen mit Erdbeergelee (Mitte) */
  function tart(x, z) {
    const o = M, at0 = (r, t, y) => [x + Math.cos(t) * r, y, z + Math.sin(t) * r];
    lathe(x, -1.2, z, [[4.7, 0], [5.3, 0.5], [5.2, 1], [4.6, 1.12]], 28, i => i & 1 ? "#e0a458" : "#d49548", 0.15); for (let i = 0; i < 22; i++) { const [X, , Z] = at0(5.15, i / 22 * TAU, 0); sph(X, -0.35, Z, 0.62, 0.5, 0.62, 7, 5, i & 1 ? "#edb86c" : "#dfa258", 0.2); }
    lathe(x, -0.1, z, [[4.75, 0], [4.7, 0.14], [0, 0.18]], 28, "#ffaccf", 0.35); // rosa Zuckerguss
    for (let i = 0; i < 26; i++) { const [X, Y, Z] = at0(4.45 - (i % 3) * 0.12, i / 26 * TAU + 0.1, 0.1); sph(X, Y, Z, 0.13, 0.08, 0.13, 5, 3, ["#fff07a", "#8fe8c8", "#b9a2ff", WHITE][i % 4], 0.6); }
    for (let i = 0; i < 12; i++) { const t = i / 12 * TAU, [X, , Z] = at0(3.6, t, 0); lathe(X, 0.02, Z, [[0.86, 0], [0.88, 0.22], [0.62, 0.42], [0.66, 0.55], [0.3, 0.74], [0, 0.8]], 9, (i, j) => (i + j) & 1 ? WHITE : "#fff0f6", 0.4); sph(X, 1.12, Z, 0.52, 0.5, 0.52, 10, 7, "#e3203f", 1); tube([[X, 1.55, Z], [X + Math.cos(t) * 0.18, 1.95, Z + Math.sin(t) * 0.18], [X + Math.cos(t) * 0.5, 2.2, Z + Math.sin(t) * 0.5]], 0.05, 4, "#5fae5a", 0.3);
      const [G, , H] = at0(3.6, t + TAU / 24, 0); sph(G, 0.2, H, 0.3, 0.09, 0.3, 6, 4, "#86dfae", 0.4); }
    lathe(x, 0.02, z, [[1.95, 0], [2, 0.3], [1.75, 0.52], [0, 0.56]], 22, WHITE, 0.4); // Sahnekissen
    for (let i = 0; i < 9; i++) { const t = i / 9 * TAU, h = ["#ffd23e", "#7fe0c0", "#b48cff"][i % 3], [X, , Z] = at0(2.42, t, 0), tx = -Math.sin(t), tz = Math.cos(t); sph(X, 0.42, Z, 0.36, 0.34, 0.36, 9, 6, h, 1); for (const s of [-1, 1]) { const A = [X + tx * s * 0.3, 0.42, Z + tz * s * 0.3], E = [X + tx * s * 0.74, 0.42, Z + tz * s * 0.74], n = [Math.cos(t) * 0.26, 0, Math.sin(t) * 0.26], m = [X, -1, Z]; tri(A, [E[0] + n[0], 0.5, E[2] + n[2]], [E[0] - n[0], 0.5, E[2] - n[2]], h, m, 0.8); tri(A, [E[0], 0.72, E[2]], [E[0], 0.16, E[2]], "#fff6fb", m, 0.8); } }
    tube(Array.from({ length: 40 }, (_, i) => { const t = i / 39 * TAU * 2.2, r = 1.6 - i / 39 * 0.75; return at0(r, t, 0.58); }), 0.09, 5, "#ffc4de", 0.5);
    sph(x, 0.5, z, 0.8, 0.34, 0.8, 14, 6, "#ff4f74", 1, 0, 0.5); M = o;
  }
  function world() {
    V = []; K = []; N3 = []; CASTS.length = 0; GS.clear(); BT.length = 0; BAKE = true; bakeS = -1; WAY = []; for (let s = 0; s < T.n * DS; s += 10) { const q = at(s); WAY.push([q.p[0], q.p[1], q.p[2], s]); } terrain(); slope(); solids(); tunnel(); mug();
    // Verstreutes: entlang der Bahn, mit Abstand
    const free = (x, z, top, r) => { for (const w of WAY) { const d = Math.hypot(x - w[0], z - w[2]); if (d < r + 15 && top > w[1] - 12) return false; if (w[3] > ROLL - 20 && w[3] < ROLLEND + 20 && d < 60) return false; } return Math.hypot(x - MUG[0], z - MUG[2]) > 34; };
    let n = 0; for (let i = 0; i < 1500 && n < 190; i++) { const s = CLIFF + 60 + rs() * (FIN - CLIFF - 60), q = at(s), d = (rs() < 0.5 ? -1 : 1) * (17 + Math.pow(rs(), 1.6) * 190), x = q.p[0] + q.r[0] * d, z = q.p[2] + q.r[2] * d, h = land0(x, z); if (h < 1.5) continue; const k = 0.7 + rs() * 0.9, w = DK[ri(DK.length)]; if (!free(x, z, h + 22 * k, 8 * k)) continue; stand(x, h - 0.5, z, rs() * TAU, k); DECO[w](ri(6)); if (h > 2) CASTS.push([x, z, SHW[w][0] * k, SHW[w][1] * k]); n++; }
    for (let i = 0; i < 26; i++) { const s = 10 + rs() * (CLIFF - 40), q = at(s), d = (rs() < 0.5 ? -1 : 1) * (17 + rs() * 20), x = q.p[0] + q.r[0] * d, z = q.p[2] + q.r[2] * d; stand(x, land0(x, z), z, rs() * TAU, 0.5 + rs() * 0.4); DECO[["lolly", "cane", "drop", "bear"][ri(4)]](ri(6)); }
    for (let i = 0; i < 100; i++) { const s = rs() * FIN, q = at(s), a = rs() * TAU, d = 34 + rs() * 130, x = q.p[0] + q.r[0] * Math.cos(a) * d, y = q.p[1] + Math.sin(a) * d * 0.7 + 10, z = q.p[2] + q.r[2] * Math.cos(a) * d; if (y < 55 || y < land0(x, z) + 16) continue; let ok = true; for (const w of WAY) if (Math.hypot(x - w[0], y - w[1], z - w[2]) < 28) { ok = false; break; } if (ok) wattle(x, y, z, 0.8 + rs() * 1.3, ["#ffd6e8", "#fff0f6", "#e6dcff", "#d8f2ff"][ri(4)]); }
    const w = packCells(200); BAKE = false; lake(); const l = packCells(200); shadows(); const s = packCells(200); return { w, l, s };
  }

  /** Kugelhälfte mit heller Füllung */
  function half() { patch(12, 5, (i, j) => { const a = i / 12 * TAU, b = j / 5 * PI / 2, c = Math.cos(b); return [Math.cos(a) * c, Math.sin(b), Math.sin(a) * c, Math.cos(a) * c, Math.sin(b), Math.sin(a) * c]; }, DARK, 0.9); patch(12, 2, (i, j) => { const a = i / 12 * TAU; return [Math.cos(a) * j / 2, 0, Math.sin(a) * j / 2, 0, -1, 0]; }, (i, j) => j ? "#8f5230" : "#ffd9a0", 0.2); }
  // ---------- Keksmann ----------
  const COOK = "#cf8a45", EDGE = "#9a5b2a", ICE = "#fffaf0";
  function slab(p, t, gl) { const n = p.length, cx = p.reduce((a, q) => a + q[0], 0) / n, cy = p.reduce((a, q) => a + q[1], 0) / n; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], z = s * t; for (const [q, e] of [[[cx, cy], 0], [a, 1], [b, 1]]) vx(q[0], q[1], z * (e ? 0.8 : 1), e * (q[0] - cx) * 0.5, e * (q[1] - cy) * 0.5, s, COOK, 0.12); } patch(n, 1, (i, j) => { const q = p[i % n]; return [q[0] * 1 + 0, q[1], (j ? 1 : -1) * t * 0.8, q[0] - cx, q[1] - cy, 0]; }, EDGE, 0); }
  const caps = (x0, y0, x1, y1, r, n) => { const a = Math.atan2(y1 - y0, x1 - x0), o = []; for (let i = 0; i <= n; i++) { const t = a - PI / 2 + i / n * PI; o.push([x1 + Math.cos(t) * r, y1 + Math.sin(t) * r]); } for (let i = 0; i <= n; i++) { const t = a + PI / 2 + i / n * PI; o.push([x0 + Math.cos(t) * r, y0 + Math.sin(t) * r]); } return o; }, circ = (x, y, r, n) => Array.from({ length: n }, (_, i) => [x + Math.cos(i / n * TAU) * r, y + Math.sin(i / n * TAU) * r]);
  const TH = 0.2; function ice(pts, w, c, sides) { for (const s of sides || [-1, 1]) tube(pts.map(p => [p[0], p[1], s * (TH + 0.01)]), w || 0.05, 5, c || ICE, 0.7); }
  const zig = (x0, y0, x1, y1, n, h) => Array.from({ length: n * 2 + 1 }, (_, i) => { const t = i / (n * 2), dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy), e = (i & 1 ? 1 : -1) * h; return [x0 + dx * t - dy / l * e, y0 + dy * t + dx / l * e]; });
  function bodyMesh() { return mesh1(() => { 
    slab(caps(0, 0.5, 0, 1.22, 0.55, 8), TH); slab(circ(0, 2.02, 0.66, 20), TH * 1.02); ice(circ(0, 2.02, 0.55, 20).concat([[0.55, 2.02]]).filter((p, i) => i < 21), 0.045);
    for (const y of [0.55, 0.92, 1.29]) for (const s of [-1, 1]) sph(0, y, s * TH, 0.1, 0.1, 0.09, 8, 5, y > 0.8 && y < 1 ? "#7fe0b0" : "#ff5a7c", 1); ice(zig(-0.42, 0.18, 0.42, 0.18, 4, 0.05), 0.04);
    for (const s of [-1, 1]) { sph(s * 0.22, 2.14, TH, 0.085, 0.11, 0.06, 7, 5, "#3a2014", 1); sph(s * 0.36, 1.92, TH, 0.09, 0.07, 0.03, 7, 4, "#ff9cae", 0); } ice(Array.from({ length: 8 }, (_, i) => { const t = PI * (1.15 + 0.7 * i / 7); return [Math.cos(t) * 0.27, 2.0 + Math.sin(t) * 0.24]; }), 0.04, ICE, [1]);
    ice(Array.from({ length: 15 }, (_, i) => { const t = i / 14 * TAU; return [0.2 * Math.pow(Math.sin(t), 3) * 1.25, 2.03 + (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16 * 0.24]; }), 0.045, "#ff5a7c", [-1]);
    M = { p: [0, 1.5, 0], r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0] }; torus(0, 0, 0, 0.42, 0.13, 14, 6, (i) => i & 1 ? RED : "#ff6a7e", 0.8); }); }
  const armMesh = () => mesh1(() => { slab(caps(0, 0, 0.86, 0, 0.27, 7), TH); ice(zig(0.72, -0.24, 0.72, 0.24, 3, 0.05), 0.04); }), legMesh = () => mesh1(() => { slab(caps(0, 0, 0, -0.86, 0.32, 7), TH); ice(zig(-0.28, -0.72, 0.28, -0.72, 3, 0.05), 0.04); });
  const tailMesh = () => mesh1(() => { for (let i = 0; i < 4; i++) box(0, 0.02, i * 0.36 + 0.18, 0.24, 0.07, 0.36, i & 1 ? RED : "#ff7f90"); });
  const boardMesh = () => mesh1(() => { const p = caps(0, -1.35, 0, 1.35, 0.55, 7).map(q => [q[0], q[1]]); M = { p: [0, 0, 0], r: [1, 0, 0], u: [0, 0, 1], f: [0, 1, 0] }; const n = p.length; for (const s of [0, 1]) for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], bend = y => Math.max(0, Math.abs(y) - 1) ** 2 * 0.5; for (const q of [[0, 0], a, b]) vx(q[0], q[1], s * 0.13 + bend(q[1]), 0, 0, 1, s ? "#ffb4d2" : "#e59ab8", 0.4); } patch(n, 1, (i, j) => { const q = p[i % n]; return [q[0], q[1], j * 0.13 + Math.max(0, Math.abs(q[1]) - 1) ** 2 * 0.5, q[0], q[1], 0]; }, WHITE, 0.3); });
  const DROPC = ["#ff6f91", "#5fd8a8", "#ffd23e", "#b48cff", "#5cc4ff"];
  function meshes() {
    const G0 = world(), g = { world: G0.w, lake: G0.l, casts: G0.s }; g.body = bodyMesh(); g.arm = armMesh(); g.leg = legMesh(); g.tail = tailMesh(); g.board = boardMesh();
    g.sky = mesh1(() => { patch(36, 18, (i, j) => { const a = i / 36 * TAU, b = lerp(-0.5, 0.5, j / 18) * PI, r = 900; return [Math.cos(a) * Math.cos(b) * r, Math.sin(b) * r, Math.sin(a) * Math.cos(b) * r, 0, 1, 0]; }, "#ffffff"); for (let i = 0; i < V.length / 3; i++) { K[i * 4] = clamp((V[i * 3 + 1] / 900 + 0.05) * 1.7, 0, 1) * 255; K[i * 4 + 1] = K[i * 4 + 2] = 0; } });
    g.sun = flat(() => patch(28, 1, (i, j) => { const a = i / 28 * TAU; return [Math.cos(a) * j, Math.sin(a) * j, 0, 0, 0, 1]; }, "#ffffff", 0));
    // Zuckerguss-Kutsche: offene Schale mit Muschellehne, Donuträder, zwei Zuckerwatte-Einhörner
    const GOLD = "#ffd76a", ROSE = "#ff9cc8", oval = (y, x, z, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * TAU; return [Math.cos(t) * x, y, Math.sin(t) * z]; });
    g.coach = mesh1(() => { sph(0, 2.35, 0, 1.85, 1.65, 2.35, 18, 6, (i, j) => i % 3 === 0 ? "#ffe3f0" : WHITE, 0.9, -0.5, 0); lathe(0, 1.62, 0, [[1.5, 0], [0, 0.02]], 14, ROSE, 0.1); tube(oval(2.38, 1.88, 2.38, 26), 0.2, 7, ROSE, 1); tube(oval(1.15, 1.32, 1.7, 22), 0.1, 6, GOLD, 1);
      for (let i = 0; i < 18; i++) { const t = i / 18 * TAU, l = 0.25 + hash(i, 7) * 0.55, X = Math.cos(t) * 1.95, Z = Math.sin(t) * 2.45; tube([[X, 2.35, Z], [X * 0.99, 2.35 - l, Z * 0.99]], 0.15, 5, ROSE, 1); sph(X * 0.99, 2.35 - l, Z * 0.99, 0.18, 0.2, 0.18, 6, 5, ROSE, 1); }
      for (let i = 0; i < 7; i++) { const t = (i / 6 - 0.5) * 2.3, X = Math.sin(t) * 1.65, Y = 2.9 + Math.cos(t) * 1.75; sph(X * 0.72, lerp(2.6, Y, 0.72), -2.15, 0.52, 0.95, 0.3, 8, 6, i & 1 ? WHITE : "#ffc4de", 0.9); sph(X * 1.12, Y + 0.15, -2.2, 0.24, 0.24, 0.24, 7, 5, GOLD, 1); }
      for (const s of [-1, 1]) { tube(Array.from({ length: 14 }, (_, i) => { const t = i / 13 * 4.6, r = 0.95 - i * 0.055; return [s * 1.25, 1.95 + Math.sin(t) * r, 2.5 + Math.cos(t + 2.6) * r * 0.8]; }), 0.12, 6, GOLD, 1); tube([[s * 1.75, 2.4, 1.5], [s * 2, 3.5, 1.7]], 0.07, 5, GOLD, 1); sph(s * 2.02, 3.75, 1.72, 0.27, 0.33, 0.27, 8, 6, "#fff3b0", 1); for (const z of [-1.55, 1.55]) tube([[0, 1, z], [s * 2, 1, z]], 0.1, 5, GOLD, 0.6); tube([[s * 0.55, 1.35, 2.2], [s * 0.5, 1.9, 4.6]], 0.08, 5, GOLD, 0.8); } });
    g.wheel = mesh1(() => { torus(0, 0, 0, 0.82, 0.25, 18, 7, (i, j) => (i * 5 + j * 3) % 11 === 0 ? ["#7fe0ff", "#fff07a", "#ffffff"][i % 3] : ROSE, 0.9); for (let i = 0; i < 3; i++) { const t = i / 3 * PI; tube([[-Math.cos(t) * 0.8, -Math.sin(t) * 0.8, 0], [Math.cos(t) * 0.8, Math.sin(t) * 0.8, 0]], 0.08, 5, GOLD, 0.8); } sph(0, 0, 0, 0.24, 0.24, 0.24, 7, 5, GOLD, 1); });
    g.pony = mesh1(() => { const W0 = "#fff6fb", MN = ["#ffb0d4", "#c9b0ff", "#a8e6ff"]; sph(0, 1.75, 0, 0.56, 0.6, 1.08, 12, 8, W0, 0.6); tube([[0, 1.95, 0.7], [0, 2.5, 1.12], [0, 3, 1.35]], j => 0.42 - j * 0.12, 8, W0, 0.6); sph(0, 3.16, 1.5, 0.34, 0.36, 0.5, 10, 7, W0, 0.6); sph(0, 3, 1.95, 0.24, 0.23, 0.3, 8, 6, "#ffd9e8", 0.6);
      for (const s of [-1, 1]) { sph(s * 0.3, 3.24, 1.68, 0.06, 0.09, 0.08, 6, 5, "#3a2014", 1); lathe(s * 0.2, 3.42, 1.32, [[0.11, 0], [0, 0.32]], 6, "#ffd9e8", 0.2); } lathe(0, 3.42, 1.62, [[0.11, 0], [0.09, 0.3], [0, 0.85]], 7, (i, j) => j ? "#fff3b0" : GOLD, 1); for (let i = 0; i < 7; i++) sph((i & 1 ? 0.1 : -0.1), 3.45 - i * 0.24, 1.2 - i * 0.14, 0.24, 0.24, 0.26, 7, 5, MN[i % 3], 0.2); for (let i = 0; i < 6; i++) sph(Math.sin(i) * 0.1, 2.05 - i * i * 0.05, -1.1 - i * 0.24, 0.26 - i * 0.02, 0.26, 0.28, 7, 5, MN[i % 3], 0.2); tube(oval(1.8, 0.6, 0.02, 12).map((p, i) => { const t = i / 12 * TAU; return [Math.cos(t) * 0.6, 1.75 + Math.sin(t) * 0.64, 0.35]; }), 0.07, 5, GOLD, 1); });
    g.hoof = mesh1(() => { tube([[0, 0, 0], [0, -0.55, 0.04], [0, -1.05, 0]], 0.15, 6, "#fff6fb", 0.5); lathe(0, -1.3, 0, [[0.2, 0], [0.16, 0.28]], 7, GOLD, 1); });
    g.wing = mesh1(() => { for (let i = 0; i < 5; i++) { const l = 2.5 - i * 0.38; sph(l * 0.5, 0, -i * 0.3, l * 0.55, 0.06, 0.26, 8, 5, i & 1 ? "#ffe3f0" : WHITE, 0.6); } });
    g.ring = mesh1(() => torus(0, 0, 0, 3.15, 0.62, 26, 9, (i, j) => j >= 2 && j <= 6 ? (i * 5 + j * 3) % 13 === 0 ? ["#ffffff", "#7fe0ff", "#fff07a"][i % 3] : "#ff7fb4" : "#f0b060", 0.8));
    O.forEach(o => { if (o.k === "wall") g["w" + o.s] = wallMesh(o); }); DROPC.forEach((c, i) => g["d" + i] = mesh1(() => lathe(0, -0.45, 0, [[0.5, 0], [0.54, 0.25], [0.42, 0.65], [0.2, 0.86], [0, 0.9]], 9, c, 1)));
    g.heal = mesh1(() => { sph(0, 0, 0, 0.95, 0.95, 0.95, 12, 9, WHITE, 1); tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12 * TAU; return [Math.cos(t) * 1.02, Math.sin(t) * 1.02, 0]; }), 0.16, 6, "#5fd8a8"); box(0, -0.6, -1, 0.34, 1.2, 0.16, "#38c890"); box(0, -0.17, -1, 1.2, 0.34, 0.16, "#38c890"); });
    g.caneL = mesh1(() => cane(-36, 0, 0.62)); g.caneT = mesh1(() => { cane(0, 13, 0.62); sph(0, 13.4, 0, 1.3, 1.3, 1.3, 8, 6, RED, 1); }); g.caneS = mesh1(() => cane(-1.6, 1, 0.62)); g.caneU = mesh1(() => { cane(0, 4.4, 0.62); sph(0, 4.8, 0, 0.95, 0.95, 0.95, 8, 6, RED, 1); });
    g.disc = mesh1(() => plate(0, 0, 0, 2.75, 0.5, 18, (i, j) => (i + j * 2) % 6 < 3 ? RED : WHITE, RED)); g.stick = mesh1(() => cane(-40, 0.2, 0.4)); g.wedge = mesh1(() => { const P = [[-0.9, -0.5], [1.6, -0.62], [1.6, 0.62]]; for (const z of [-0.35, 0.35]) tri([P[0][0], P[0][1] + 0.5, z], [P[1][0], P[1][1], z], [P[2][0], P[2][1], z], RED, [0, 0, 0], 0.8); for (const z of [-0.37, 0.37]) tri([-0.2, 0, z], [1.2, -0.3, z], [1.2, 0.3, z], WHITE, [0, 0, 0], 0.8); quad([1.6, -0.62, -0.35], [1.6, 0.62, -0.35], [1.6, 0.62, 0.35], [1.6, -0.62, 0.35], WHITE, [0, 0, 0]); quad([-0.9, 0, -0.35], [1.6, -0.62, -0.35], [1.6, -0.62, 0.35], [-0.9, 0, 0.35], RED, [0.5, 0, 0]); quad([-0.9, 0, -0.35], [1.6, 0.62, -0.35], [1.6, 0.62, 0.35], [-0.9, 0, 0.35], RED, [0.5, 0, 0]); });
    g.beam = mesh1(() => { box(11.5, -0.75, 0, 23, 1.5, 1.7, DARK, MILK); for (let x = 1; x < 23; x += 2) box(x, -0.8, 0, 0.9, 1.6, 1.9, x % 4 === 1 ? RED : WHITE); }); g.bar = mesh1(() => tube(line([0.4, 0, 0], [13, 0, 0], 11), 0.6, 8, stripe(4), 0.8));
    g.half = mesh1(half); g.chunk = mesh1(() => { const p = [[-0.5, -0.4, -0.3], [0.45, -0.5, -0.2], [0.5, 0.35, -0.35], [-0.35, 0.5, -0.25], [-0.4, -0.3, 0.35], [0.5, -0.35, 0.3], [0.35, 0.5, 0.35], [-0.5, 0.3, 0.3]], m = [0, 0, 0]; for (const [a, b, c, d, h] of [[0, 1, 2, 3, DARK], [4, 5, 6, 7, DARK], [0, 1, 5, 4, MILK], [2, 3, 7, 6, "#6e3823"], [1, 2, 6, 5, DARK], [0, 3, 7, 4, MILK]]) quad(p[a], p[b], p[c], p[d], h, m, 0.6); });
    g.crumb = mesh1(() => { slab([[-0.6, -0.4], [0.3, -0.6], [0.65, 0.1], [0.2, 0.6], [-0.5, 0.45]], TH); }); g.head = mesh1(() => { slab(circ(0, 0, 0.66, 18), TH); for (const e of [-1, 1]) for (const z of [-1, 1]) { sph(e * 0.22, 0.12, z * TH, 0.085, 0.11, 0.06, 7, 5, "#3a2014", 1); } ice(Array.from({ length: 8 }, (_, i) => { const a = PI * (0.15 + 0.7 * i / 7); return [Math.cos(a) * 0.27, -0.3 + Math.sin(a) * 0.2]; }), 0.04); });
    g.shard = mesh1(() => tube(line([-0.5, 0, 0], [0.5, 0, 0], 3), 0.34, 6, stripe(3), 0.8)); g.blob = mesh1(() => sph(0, 0, 0, 1, 1, 1, 8, 6, "#6b3420", 1)); g.rag = mesh1(() => { for (const z of [0, 0.06]) quad([0, -0.5, z], [1.5, -0.8, z + 0.3], [1.9, 0.5, z + 0.4], [0.2, 0.7, z], z ? "#ff6f8c" : RED, [0, 0, -1], 0.8); });
    g.star = mesh1(() => { const p = Array.from({ length: 10 }, (_, i) => { const a = i / 10 * TAU + PI / 2, r = i & 1 ? 0.42 : 1; return [Math.cos(a) * r, Math.sin(a) * r]; }); for (const z of [-0.12, 0.12]) for (let i = 0; i < 10; i++) { const a = p[i], b = p[(i + 1) % 10]; tri([0, 0, z * 2.4], [a[0], a[1], z], [b[0], b[1], z], i & 1 ? "#ffd23e" : "#ffe98a", [0, 0, 0], 0.6); } });
    g.stump = mesh1(() => { sph(0, 0, 0, 0.25, 0.25, 0.17, 8, 6, "#f0c080", 0); for (let i = 0; i < 5; i++) sph(Math.cos(i * 1.3) * 0.17, Math.sin(i * 1.3) * 0.17, 0, 0.1, 0.1, 0.12, 5, 4, "#d9a060", 0); }); g.wave = flat(() => patch(30, 1, (i, j) => { const a = i / 30 * TAU, r = j ? 1 : 0.8; return [Math.cos(a) * r, Math.sin(a) * r, 0, 0, 0, 1]; }, "#ffffff", 0));
    g.ball = mesh1(() => truffle(1)); g.gum = mesh1(() => { sph(0, 0, 0, 1, 1, 1, 14, 10, (i, j) => j === 4 || j === 5 ? WHITE : RED, 1); });
    g.rotor = mesh1(() => { tube(line([-13, 0, 0], [13, 0, 0], 22), 0.6, 8, stripe(4), 0.8); sph(0, 0, 0, 1.1, 1.1, 1.1, 10, 8, RED, 1); });
    // Schokovulkan: kleiner Kegel mit Karamellbächen und glühendem Krater; darüber Strahl (Einheitshöhe), Krone und Tropfen. Fließendes trägt Kennung 200, der Shader bewegt es.
    const wob = (a, n) => 1 + 0.09 * Math.sin(a * 3 + 1) + 0.06 * Math.sin(a * 7 + n), VP = [[4.1, -1.2], [3.3, 0.1], [2.7, 0.9], [2.15, 1.7], [1.75, 2.2], [1.45, 2.42], [1.18, 2.3], [1.02, 1.8]], cone = (a, j) => { const w = lerp(wob(a, j < 5 ? j * 0.5 : 2.5), 1, j > 4 ? 0.5 : 0); return [Math.cos(a) * VP[j][0] * w, VP[j][1] + (j === 5 ? 0.14 * Math.sin(a * 5) : 0), Math.sin(a) * VP[j][0] * w]; };
    g.volc = mesh1(() => { patch(18, 7, (i, j) => { const A = i / 18 * TAU, p = cone(A, j), u = VP[Math.max(0, j - 1)], v = VP[Math.min(7, j + 1)], dr = v[0] - u[0], dy = v[1] - u[1], l = Math.hypot(dr, dy); return [p[0], p[1], p[2], Math.cos(A) * dy / l, -dr / l, Math.sin(A) * dy / l]; }, (i, j) => j > 4 ? "#a8683c" : ["#66341c", "#6b3820", "#61311b"][i % 3], 0.6);
      for (let q = 0; q < 6; q++) { const A = q / 6 * TAU + 0.3, L = 3 + q % 3; tube(Array.from({ length: 9 }, (_, e) => { const v = 5 - e / 8 * L, j = Math.min(6, fl(v)), k = v - j, B = A + Math.sin(e * 0.9 + q) * 0.09, m = cone(B, j), n = cone(B, j + 1); return [lerp(m[0], n[0], k) * 1.02, lerp(m[1], n[1], k) + 0.05, lerp(m[2], n[2], k) * 1.02]; }), 0.17, 4, "#f0a03a", 1); const B = A + Math.sin(7.2 + q) * 0.09, v = 5 - L, m = cone(B, v); sph(m[0] * 1.02, m[1] + 0.05, m[2] * 1.02, 0.26, 0.24, 0.26, 7, 5, "#f0a03a", 1); }
      for (let q = 0; q < 22; q++) { const A = q / 22 * TAU, r = 3.5 + 0.25 * Math.sin(q * 2.3); sph(Math.cos(A) * r, 0.02, Math.sin(A) * r, 0.42 + 0.12 * (q % 3), 0.2, 0.42, 6, 2, q & 1 ? "#c48a5c" : "#b0744a", 0.5); } });
    g.lava = flat(() => patch(14, 2, (i, j) => { const A = i / 14 * TAU; return [Math.cos(A) * j * 0.56, 2.02 + (j ? 0 : 0.12), Math.sin(A) * j * 0.56, 0, 1, 0]; }, (i, j) => j ? "#ff9a2e" : "#ffd76a", 0));
    // Strahl: glatte, senkrecht laufende Stränge, unten breit, in der Mitte schlank, oben sanft aufgehend
    const FL = ["#85491f", "#a05e2e", "#7a411c", "#925226", "#814620"], RV = v => 1.0 + 0.45 * Math.pow(1 - v, 5) - 0.2 * Math.sin(v * PI) + 0.75 * Math.pow(v, 5);
    g.stem = mesh1(() => patch(20, 16, (i, j) => { const A = i / 20 * TAU, v = j / 16, tw = A + v * 0.9, r = RV(v) * (1 + 0.1 * Math.cos(tw * 4) + 0.05 * Math.cos(tw * 7 + 1)), n = A + 0.38 * Math.sin(tw * 4); return [Math.cos(A) * r, v, Math.sin(A) * r, Math.cos(n), 0, Math.sin(n)]; }, i => FL[i % 5], 1, 200));
    // Kuppe: weiche Schokoladenwolke statt Schirm
    g.crown = mesh1(() => { sph(0, 0.1, 0, 1.75, 1.15, 1.75, 16, 9, i => FL[i % 5], 1); for (let q = 0; q < 7; q++) { const A = q / 7 * TAU + hash(q, 1) * 0.6, r = 1.25 + 0.35 * hash(q, 2), z = 0.6 + 0.4 * hash(q, 4); sph(Math.cos(A) * r, 0.25 + 0.7 * hash(q, 3), Math.sin(A) * r, z, z * 0.9, z, 10, 7, FL[q % 5], 1); } sph(0.2, 1.15, -0.1, 0.95, 0.8, 0.95, 10, 7, FL[1], 1); sph(-0.3, 1.8, 0.2, 0.42, 0.5, 0.42, 8, 6, FL[3], 1); });
    // Wurfkranz: Tropfen verschiedener Größe mit nachgezogenem Schweif, wird beim Fallen weiter
    g.burst = mesh1(() => { for (let q = 0; q < 8; q++) { const A = q / 8 * TAU + hash(q, 7) * 0.7, r = 0.75 + 0.4 * hash(q, 8), z = 0.075 + 0.08 * hash(q, 9), y = (hash(q, 6) - 0.5) * 1.5, X = Math.cos(A) * r, Z = Math.sin(A) * r; sph(X, y, Z, z, z * 2.6, z, 6, 4, FL[q % 5], 1); sph(X * 0.93, y + z * 4.4, Z * 0.93, z * 0.5, z * 1.7, z * 0.5, 4, 3, FL[q % 5], 1); } });
    g.shadow = flat(() => patch(14, 1, (i, j) => { const a = i / 14 * TAU; return [Math.cos(a) * j, 0, Math.sin(a) * j, 0, 1, 0]; }, [70, 40, 80], 0)); g.pad = mesh1(() => { for (let i = 0; i < 3; i++) for (const s of [-1, 1]) quad([0, 0.12, i * 2.4 + 1.6], [s * 3.4, 0.12, i * 2.4 - 1], [s * 3.4, 0.12, i * 2.4 - 2], [0, 0.12, i * 2.4 + 0.6], i & 1 ? "#ffffff" : "#38c890"); }); return g;
  }

  // ---------- WebGL ----------
  let gl = null, glc = null, loc = null, mesh = null, dyn = null, dynF = null, dynU = null, rib = null, ribF = null, ribU = null, glBad = false, geo = null;
  // Gemischtes Licht. BAKED: feste Welt und Himmel, Sonne ist eingebacken, nur Punktlichter und Wolkenschatten je Ecke.
  // FULL: bewegte Dinge und Schokosee, je Bildpunkt. ECO: dasselbe je Ecke für schwächere Geräte.
  const LN = 5, LIGHT = n => `uniform float t;uniform float k;uniform vec3 fc;uniform vec3 sc;uniform vec4 tn;uniform vec3 sd;uniform vec3 su;uniform vec3 am;uniform vec4 lp[${n}];uniform vec3 lc[${n}];
vec3 shade(vec4 C,vec4 Nn,vec4 P,vec3 W){vec3 c=C.rgb;
if(k>0.5){float g=max(dot(normalize(P.xyz),sd),0.0);return mix(fc,sc,c.r)+su*(pow(g,8.0)*0.26+pow(g,90.0)*0.28);}
if(dot(Nn.xyz,Nn.xyz)>0.1){vec3 n=normalize(Nn.xyz),v=normalize(-P.xyz);float g=C.a;
if(W.z>0.5){float a=0.16*(1.0-smoothstep(50.0,260.0,length(P.xyz)));n=normalize(vec3(a*(sin(W.x*0.5+t*1.7)+sin(W.y*0.83+W.x*0.31-t*1.3)),1.0,a*(sin(W.y*0.56-t*1.5)+sin(W.x*0.77-W.y*0.27+t*1.1))));g=0.75;}
float cl=smoothstep(0.2,1.0,sin(W.x*0.021+t*0.22)+sin(W.y*0.024-t*0.17+W.x*0.008));vec3 S=su*(1.0-0.24*cl);float l=0.5+0.5*dot(n,sd);
vec3 o=c*(am+S*l)+(1.0-l)*vec3(0.055,0.0,0.08)*c.b+S*g*0.95*pow(max(dot(n,normalize(sd+v)),0.0),26.0);
for(int i=0;i<${n};i++){vec3 d=lp[i].xyz-P.xyz;float q=max(0.0,1.0-dot(d,d)*lp[i].w);if(q>0.0){vec3 e=normalize(d);o+=lc[i]*q*q*(c*(0.3+0.7*max(dot(n,e),0.0))+g*0.8*pow(max(dot(n,normalize(e+v)),0.0),18.0));}}c=o;}
return mix(mix(c,fc,P.w),tn.rgb,tn.a);}`;
  const VSH = (n, pix) => `precision highp float;attribute vec3 p;attribute vec4 c;attribute vec4 nr;uniform mat4 m;uniform mat4 w;uniform vec3 e;${pix ? "uniform float t;uniform float k;varying vec4 vc;varying vec4 vn;varying vec4 vp;varying vec3 vw;" : LIGHT(n) + "varying vec3 v;"}void main(){vec4 q=w*vec4(p,1.0);float s=step(0.2,c.a)*step(c.a,0.6)*(1.0-k);q.y+=s*(sin(t*1.3+q.x*0.06+q.z*0.05)*0.3-0.25);float fl=step(0.7,c.a)*step(0.1,dot(nr.xyz,nr.xyz))*(1.0-k);vec2 dd=q.xz-w[3].xz;float fa=atan(dd.y,dd.x+0.0001),f1=q.y*1.5-t*12.0+fa*2.0;q.xz+=fl*(dd*(0.09*sin(f1)+0.05*sin(q.y*3.1-t*19.0-fa*3.0))+vec2(sin(t*2.3+q.y*0.3),cos(t*1.9+q.y*0.27))*0.018*q.y);vec3 r=q.xyz-e*(1.0-k);vec4 C=vec4(c.rgb,max(nr.w,0.0)),N=vec4(mat3(w[0].xyz,w[1].xyz,w[2].xyz)*nr.xyz,0.0),P=vec4(r,smoothstep(80.0,640.0,length(r)));N.xyz=dot(nr.xyz,nr.xyz)>0.1?normalize(normalize(N.xyz)+vec3(0.0,fl*0.4*cos(f1),0.0)):vec3(0.0);vec3 W=vec3(q.xz,s);${pix ? "vc=C;vn=N;vp=P;vw=W;" : "v=shade(C,N,P,W);"}gl_Position=m*q;}`;
  const FSH = (n, pix) => pix ? `precision highp float;${LIGHT(n)}uniform float a;varying vec4 vc;varying vec4 vn;varying vec4 vp;varying vec3 vw;void main(){gl_FragColor=vec4(shade(vc,vn,vp,vw)*a,a);}` : "precision mediump float;varying vec3 v;uniform float a;void main(){gl_FragColor=vec4(v*a,a);}";
  const VSB = n => (s => n ? s : s.replace(/uniform vec4 lp.*?;uniform vec3 lc.*?;/, "").replace(/\nfor\(.*\n/, "\n"))(`precision highp float;attribute vec3 p;attribute vec4 c;attribute vec4 nr;uniform mat4 m;uniform vec3 e;uniform float t;uniform float k;uniform vec3 fc;uniform vec3 sc;uniform vec3 sd;uniform vec3 su;uniform vec4 lp[${n}];uniform vec3 lc[${n}];varying vec3 v;void main(){
if(k>0.5){float g=max(dot(normalize(p),sd),0.0);v=mix(fc,sc,c.r)+su*(pow(g,8.0)*0.26+pow(g,90.0)*0.2);}else{vec3 r=p-e;float cl=smoothstep(0.2,1.0,sin(p.x*0.021+t*0.22)+sin(p.z*0.024-t*0.17+p.x*0.008));vec3 o=c.rgb*(1.0-0.11*cl);
for(int i=0;i<${n};i++){vec3 d=lp[i].xyz-r;float q=max(0.0,1.0-dot(d,d)*lp[i].w);o+=1.3*lc[i]*q*q*c.rgb*(0.3+0.7*max(dot(nr.xyz,normalize(d)),0.0));}
v=mix(o,fc,smoothstep(80.0,640.0,length(r)));}gl_Position=m*vec4(p,1.0);}`);
  const VSL = "precision highp float;attribute vec3 p;attribute vec4 c;uniform mat4 m;uniform vec3 e;uniform float t;uniform vec3 su;uniform vec3 am;uniform vec3 sd;varying vec3 b;varying vec4 r;varying vec2 w;void main(){vec3 q=p;q.y+=sin(t*1.3+q.x*0.06+q.z*0.05)*0.3-0.25;r=vec4(q-e,0.0);r.w=smoothstep(80.0,640.0,length(r.xyz));b=c.rgb*(am+su*(0.5+0.5*sd.y));w=p.xz;gl_Position=m*vec4(q,1.0);}";
  const FSL = "precision highp float;uniform float t;uniform float a;uniform vec3 fc;uniform vec3 sd;uniform vec3 su;uniform vec4 lp[1];uniform vec3 lc[1];varying vec3 b;varying vec4 r;varying vec2 w;void main(){float n=0.16*(1.0-smoothstep(50.0,260.0,length(r.xyz)));vec2 g=n*vec2(sin(w.x*0.5+t*1.7)+sin(w.y*0.83+w.x*0.31-t*1.3),sin(w.y*0.56-t*1.5)+sin(w.x*0.77-w.y*0.27+t*1.1));vec3 N=normalize(vec3(g.x,1.0,g.y)),v=normalize(-r.xyz),h=normalize(sd+v);float s=max(dot(N,h),0.0);s*=s;s*=s;s*=s;s*=s*s;vec3 o=b*(1.0+0.7*dot(g,sd.xz))+su*0.7*s;vec3 d=lp[0].xyz-r.xyz;float q=max(0.0,1.0-dot(d,d)*lp[0].w);o+=lc[0]*q*q*(b*1.1+0.25*max(dot(N,normalize(normalize(d)+v)),0.0));gl_FragColor=vec4(mix(o,fc,r.w)*a,a);}";
  let progs = null;
  function program(n, pix, bake, src) {
    const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; }, prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, src ? src[0] : bake ? VSB(n) : VSH(n, pix))); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, src ? src[1] : FSH(n, pix))); gl.bindAttribLocation(prog, 0, "p"); gl.bindAttribLocation(prog, 1, "c"); gl.bindAttribLocation(prog, 2, "nr"); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
    const l = { prog, n, frame: -1 }; for (const k of ["m", "w", "e", "t", "a", "k", "fc", "sc", "tn", "sd", "su", "am", "lp", "lc"]) l[k] = gl.getUniformLocation(prog, k); return l;
  }
  function startGL(w, h) {
    try {
      glc = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : typeof document !== "undefined" ? document.createElement("canvas") : null; if (!glc) { glBad = true; return; } glc.width = w; glc.height = h;
      gl = glc.getContext("webgl", { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: "high-performance" }); if (!gl) { glBad = true; return; }
      const hp = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT), base = program(LN, false, true), plain = program(0, false, true), eco = program(3, false), full = hp && hp.precision > 0 ? program(LN, true) : null; if (!eco || !base || !plain) { gl = null; glBad = true; return; } progs = [eco, full || eco, base, full && program(1, true, false, [VSL, FSL]) || eco, plain];
      if (!geo) geo = meshes(); mesh = {}; for (const k in geo) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, geo[k].b, gl.STATIC_DRAW); mesh[k] = { b, n: geo[k].n, st: 20, cells: geo[k].cells }; }
      const n = bits.length * 3, ab = new ArrayBuffer(n * 16); dynF = new Float32Array(ab); dynU = new Uint8Array(ab); ribF = new Float32Array(23 * 18 * 4); ribU = new Uint8Array(ribF.buffer); rib = { b: gl.createBuffer(), n: 0 }; gl.bindBuffer(gl.ARRAY_BUFFER, rib.b); gl.bufferData(gl.ARRAY_BUFFER, ribU, gl.DYNAMIC_DRAW); dyn = { b: gl.createBuffer(), n }; gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b); gl.bufferData(gl.ARRAY_BUFFER, dynU, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); nOn = false; gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      // alle Netze einmal unsichtbar (Größe 0) zeichnen, damit sie vor dem Spiel auf der Grafikkarte liegen und nicht erst beim ersten Aufprall
      { const Z = new Float32Array(16); Z[15] = 1; for (const l of new Set(progs)) { loc = l; gl.useProgram(l.prog); gl.uniform1f(loc.a, 1); for (const k in mesh) if (k !== "world") draw(mesh[k], Z); draw(mesh.wave, Z, 0.5); } }
    } catch (x) { gl = null; glBad = true; }
  }
  const MVP = new Float32Array(16), WM = new Float32Array(16), ONE = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function view(asp, eye) {
    const f = cam.f, r = unit([f[1] * cam.u[2] - f[2] * cam.u[1], f[2] * cam.u[0] - f[0] * cam.u[2], f[0] * cam.u[1] - f[1] * cam.u[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], k = 1 / Math.tan(cam.fov / 2), N = 0.8, Fa = 2400, A = -(Fa + N) / (Fa - N), B = -2 * Fa * N / (Fa - N), R = [r, u, [-f[0], -f[1], -f[2]]], tr = R.map(q => -dot(q, eye));
    for (let c = 0; c < 4; c++) { const X = c < 3 ? R[0][c] : tr[0], Y = c < 3 ? R[1][c] : tr[1], Zz = c < 3 ? R[2][c] : tr[2]; MVP[c * 4] = X * k / asp; MVP[c * 4 + 1] = Y * k; MVP[c * 4 + 2] = Zz * A + (c === 3 ? B : 0); MVP[c * 4 + 3] = -Zz; }
  }
  /** Weltpunkt → Spielkoordinaten (z = Abstand nach vorn) */
  function proj(p, o) { view(host.w / host.h, cam.p); const X = MVP[0] * p[0] + MVP[4] * p[1] + MVP[8] * p[2] + MVP[12], Y = MVP[1] * p[0] + MVP[5] * p[1] + MVP[9] * p[2] + MVP[13], w = MVP[3] * p[0] + MVP[7] * p[1] + MVP[11] * p[2] + MVP[15]; o.z = w; o.x = (X / Math.max(0.1, w) * 0.5 + 0.5) * host.w; o.y = (0.5 - Y / Math.max(0.1, w) * 0.5) * host.h; return o; }
  let nOn = false;
  /** Eckendaten; Teilchen und Leuchtspur haben keine Normale und bleiben unbeleuchtet */
  function bind(q) { const n = q.st || 16; gl.vertexAttribPointer(0, 3, gl.FLOAT, false, n, 0); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, n, 12); if (n === 20) { if (!nOn) { gl.enableVertexAttribArray(2); nOn = true; } gl.vertexAttribPointer(2, 4, gl.BYTE, true, 20, 16); } else if (nOn) { gl.disableVertexAttribArray(2); gl.vertexAttrib4f(2, 0, 0, 0, 0); nOn = false; } }
  function draw(q, w, alpha) { gl.bindBuffer(gl.ARRAY_BUFFER, q.b); bind(q); gl.uniformMatrix4fv(loc.w, false, w); if (alpha !== undefined) { gl.enable(gl.BLEND); gl.uniform1f(loc.a, alpha); } gl.drawArrays(gl.TRIANGLES, 0, q.n); if (alpha !== undefined) { gl.disable(gl.BLEND); gl.uniform1f(loc.a, 1); } }
  let tris = 0;
  let frameNo = 0;
  /** Programm wählen; Szenenwerte je Bild nur einmal übertragen */
  function use(l) { if (loc !== l) { loc = l; gl.useProgram(l.prog); } if (l.frame !== frameNo) { l.frame = frameNo; gl.uniform1f(l.a, 1); gl.uniform1f(l.k, 0); gl.uniform4f(l.tn, 1, 1, 1, 0); gl.uniform1f(l.t, shown); gl.uniform3f(l.e, cam.p[0], cam.p[1], cam.p[2]); gl.uniform3f(l.fc, FC[0], FC[1], FC[2]); gl.uniform3f(l.sc, SK[0], SK[1], SK[2]); gl.uniform3f(l.sd, SD[0], SD[1], SD[2]); gl.uniform3f(l.su, SU[0], SU[1], SU[2]); gl.uniform3f(l.am, AM[0], AM[1], AM[2]); if (l.n) { gl.uniform4fv(l.lp, LP.subarray(0, l.n * 4)); gl.uniform3fv(l.lc, LC.subarray(0, l.n * 3)); } } gl.uniformMatrix4fv(l.m, false, MVP); }
  function drawWorld(asp, q, part) { const half = Math.atan(Math.tan(cam.fov / 2) * Math.hypot(1, asp)), sn = Math.sin(half), cs = Math.cos(half), far = host.quality === 0 ? 420 : 640; gl.bindBuffer(gl.ARRAY_BUFFER, q.b); bind(q); gl.uniformMatrix4fv(loc.w, false, ONE); if (q === mesh.world && part !== 2) tris = 0; for (const e of q.cells) { const x = e.c[0] - cam.p[0], y = e.c[1] - cam.p[1], z = e.c[2] - cam.p[2], d = Math.hypot(x, y, z); if (d - e.r > far || part && part === 1 !== (d - e.r < 95)) continue; const a = x * cam.f[0] + y * cam.f[1] + z * cam.f[2]; if (d > e.r && Math.sqrt(Math.max(0, d * d - a * a)) * cs - a * sn > e.r) continue; gl.drawArrays(gl.TRIANGLES, e.from, e.n); tris += e.n / 3; } }
  function mat(r, u, f, p, a, b, c) { a = a === undefined ? 1 : a; b = b === undefined ? a : b; c = c === undefined ? a : c; for (let k = 0; k < 3; k++) { WM[k] = r[k] * a; WM[4 + k] = u[k] * b; WM[8 + k] = f[k] * c; WM[12 + k] = p[k]; } WM[15] = 1; return WM; }
  const mix = (a, x, b, y) => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y], off = (p, a, x, b, y, c, z) => [p[0] + a[0] * x + b[0] * y + c[0] * z, p[1] + a[1] * x + b[1] * y + c[1] * z, p[2] + a[2] * x + b[2] * y + c[2] * z];

  const tint = (c, a) => gl.uniform4f(loc.tn, c[0], c[1], c[2], a);
  const rot = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = dot(v, k) * (1 - c); return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d]; };
  const SC = 0.88;
  /** Ein Glied: Ansatz (px,py) am Körper, Drehung a in der Keksebene, b nach vorn/hinten */
  function limb(m, X, Y, Z, O0, px, py, a, b, mirror) { const c = Math.cos(a), s = Math.sin(a), A = mix(X, c * mirror, Y, s * mirror), B = mix(X, -s, Y, c), p = off(O0, X, px * SC, Y, py * SC, Z, 0); if (m === mesh.arm) { const A2 = mix(A, Math.cos(b), Z, Math.sin(b)), Z2 = mix(Z, Math.cos(b), A, -Math.sin(b)); draw(m, mat(A2, B, Z2, p, SC)); } else { const B2 = mix(B, Math.cos(b), Z, -Math.sin(b)), Z2 = mix(Z, Math.cos(b), B, Math.sin(b)); draw(m, mat(A, B2, Z2, p, SC)); } }
  function hero() {
    if (phase === CRUMB && cT >= CUT) { rescue(); return; } if (phase === SPLASH) { // taucht auf dem Törtchen wieder auf, wird ganz und winkt
      if (wait > 2.7) return; const q = at(FIN, CA), k = smooth(clamp((2.7 - wait) / 0.45, 0, 1)), b = Math.sin(shown * 3) * 0.12, Z = mix(q.f, -1, q.f, 0), a = Math.sin(shown * 2) * 0.08, X = mix(q.r, Math.cos(a), q.u, Math.sin(a)), Y = mix(q.u, Math.cos(a), q.r, -Math.sin(a)), O0 = off(pos(FIN, TX, TY), Y, -1.15 * SC, Z, lerp(-1.6, 1.7 + b, k) + Math.sin(k * PI) * 2.6, X, 0); draw(mesh.body, mat(X, Y, Z, O0, SC)); { const j = smooth(clamp((1.7 - wait) / 0.2, 0, 1)), w = Math.sin(shown * 14) * 0.38 * j; limbs(X, Y, Z, O0, [lerp(0.35, 1, j) + w, lerp(0.35, 1, j) - w], [0.15, 0.15], [0.3, 0.3], [0, 0]); } return; }
    const q = at(me.s, CA), P = pos(me.s, me.x + me.kx, me.y + me.ky), fly = me.s > CLIFF, t = shown; let X, Y, Z;
    if (!fly) { // auf der Rutsche: steht auf dem Zuckerbrett
      const yaw = phase === READY ? PI * smooth(clamp((wait - 0.15) / 0.5, 0, 1)) : 0, ln = me.lean * 0.55, R = mix(q.r, Math.cos(ln), q.u, -Math.sin(ln)), U = mix(q.u, Math.cos(ln), q.r, Math.sin(ln)), st0 = clamp(me.vx * 0.022, -0.6, 0.6); X = mix(R, Math.cos(yaw), q.f, Math.sin(yaw)); Z = mix(q.f, Math.cos(yaw), R, -Math.sin(yaw)); Y = mix(U, 1, q.f, 0); const cr = phase === RUN ? 0.12 + Math.abs(me.lean) * 0.2 : 0, bob = Math.sin(t * 17) * 0.03 * me.v / 40; draw(mesh.shadow, mat(q.r, q.u, q.f, off(P, q.u, 0.09, q.r, 0, q.f, 0), 1.25, 1, 1.7), 0.32); draw(mesh.board, mat(mix(R, Math.cos(st0), q.f, -Math.sin(st0)), U, mix(q.f, Math.cos(st0), R, Math.sin(st0)), off(P, q.u, 0.14 + bob, q.r, 0, q.f, 0), 1.05));
      Y = unit(mix(Y, 1, q.f, 0.22 * (phase === RUN ? 1 : 0))); Z = unit([X[1] * Y[2] - X[2] * Y[1], X[2] * Y[0] - X[0] * Y[2], X[0] * Y[1] - X[1] * Y[0]]); if (dot(Z, q.f) * Math.cos(yaw) < 0) Z = mix(Z, -1, Z, 0); let O0 = off(P, U, 0.98 - cr * 0.6 + bob, q.r, 0, q.f, 0); if (me.tum > 0) { const a = wobble(), C = off(O0, Y, 1.15 * SC, X, 0, Z, 0); X = rot(X, q.f, a); Y = rot(Y, q.f, a); Z = rot(Z, q.f, a); O0 = off(C, Y, -1.15 * SC, X, 0, Z, 0); } draw(mesh.body, mat(X, Y, Z, O0, SC)); dizzy(O0, X, Y, Z); const wave = phase === READY && wait > 0.55; limbs(X, Y, Z, O0, wave ? [2.3 + Math.sin(t * 15) * 0.4, 0.35] : [0.25 + me.lean * 0.6 + Math.sin(t * 9) * 0.08, 0.25 - me.lean * 0.6 - Math.sin(t * 9) * 0.08], [0.1, 0.1], [0.14 + cr, 0.14 + cr], [0.25 + cr, -0.2 - cr * 0.4]); tail(O0, Y, mix(q.f, -1, q.f, 0), q.u, X);
    } else {
      const F0 = unit(mix(mix(q.f, 1, q.r, me.lean * 0.42), 1, q.u, 0.42 * (1 - clamp((me.s - DIVE - 60) / 60, 0, 1) * 0.6) + me.rise * 0.75 + 1.7 * (1 - smooth(clamp((me.s - CLIFF) / 20, 0, 1))))), a = me.lean * 1.05, R0b = unit(mix(q.r, 1, F0, -dot(q.r, F0))), U0 = [R0b[1] * F0[2] - R0b[2] * F0[1], R0b[2] * F0[0] - R0b[0] * F0[2], R0b[0] * F0[1] - R0b[1] * F0[0]], Ua = dot(U0, q.u) < 0 ? mix(U0, -1, U0, 0) : U0; X = mix(R0b, Math.cos(a), Ua, -Math.sin(a)); let U = mix(Ua, Math.cos(a), R0b, Math.sin(a)), F = F0; if (me.tum > 0) { const a = wobble(); X = rot(X, q.f, a); U = rot(U, q.f, a); F = rot(F, q.f, a); } Y = F; Z = mix(U, -1, U, 0); const O0 = off(P, F, -1.15 * SC, U, 0, X, 0); draw(mesh.body, mat(X, Y, Z, O0, SC)); dizzy(O0, X, Y, Z);
      const fl0 = Math.sin(t * (me.tum > 0 ? 30 : 13)) * (me.tum > 0 ? 0.35 : 0.12), dive = clamp((me.s - DIVE - 60) / 60, 0, 1); limbs(X, Y, Z, O0, [lerp(0.5, 1.35, dive) + fl0 + me.lean * 0.3, lerp(0.5, 1.35, dive) - fl0 - me.lean * 0.3], [-0.15 - fl0, -0.15 + fl0], [0.3 + fl0 * 0.6, 0.3 - fl0 * 0.6], [Math.sin(t * 10) * 0.22, -Math.sin(t * 10) * 0.22]); tail(O0, Y, mix(F, -1, F, 0), U, X);
    }
  }
  function rescue() {
    if (!An || over) return; tint([1, 1, 1], 0); const K = coachAt(cT), t = cT, { p, r, u, f } = K, run = t * 13; draw(mesh.coach, mat(r, u, f, p));
    for (const s of [-1, 1]) for (const z of [-1.55, 1.55]) { const a = -t * 9; draw(mesh.wheel, mat(mix(f, Math.cos(a), u, Math.sin(a)), mix(u, Math.cos(a), f, -Math.sin(a)), r, off(p, r, s * 2.08, u, 1.05, f, z))); }
    for (const s of [-1, 1]) { const b = run + (s > 0 ? 0.8 : 0), a = Math.sin(b) * 0.09, F = mix(f, Math.cos(a), u, Math.sin(a)), U = mix(u, Math.cos(a), f, -Math.sin(a)), O = off(p, r, s * 1.05, u, 0.25 + Math.abs(Math.sin(b * 0.5)) * 0.35, f, 5.4); draw(mesh.pony, mat(r, U, F, O));
      for (let i = 0; i < 4; i++) { const g = Math.sin(b + (i < 2 ? 0 : 2.4) + (i & 1) * 0.7) * 0.75, A = mix(U, Math.cos(g), F, Math.sin(g)); draw(mesh.hoof, mat(r, A, mix(F, Math.cos(g), U, -Math.sin(g)), off(O, r, i & 1 ? 0.33 : -0.33, U, 1.4, F, i < 2 ? 0.72 : -0.72))); }
      for (const e of [-1, 1]) { const w = 0.35 + Math.sin(run * 0.9 + s) * 0.6, X = mix(r, e * Math.cos(w), U, Math.sin(w)); draw(mesh.wing, mat(X, mix(U, Math.cos(w), r, -e * Math.sin(w)), F, off(O, r, e * 0.42, U, 2.1, F, 0.35), e * s > 0 ? 1 : 0.62)); } }
    // Keksmann: schwebt, plumpst auf den Sitz, wächst nach, jubelt; im Flug winkt er zurück
    const back = t >= CUT2 ? -1 : 1, k = clamp((t - CUT) / (PICK - CUT), 0, 1); let X = mix(r, -back, r, 0), Y = u, Z = mix(f, back, f, 0), O0;
    if (t < PICK) { const q = An.q, rise = smooth(clamp(k / 0.55, 0, 1)), drop = Math.pow(clamp((k - 0.55) / 0.45, 0, 1), 2), y = An.y + 3.6 + rise * 2.4 - drop * 3.25, a = TAU * smooth(k); X = mix(mix(q.r, -1, q.r, 0), Math.cos(a), q.u, Math.sin(a)); Y = mix(q.u, Math.cos(a), q.r, Math.sin(a)); Z = q.f; O0 = off([0, 1, 2].map(i => q.p[i] + q.r[i] * An.x + q.u[i] * (y + 1)), Y, -1, X, 0, Z, 0); }
    else O0 = off(p, u, (back < 0 ? 3.5 : 2.75) + Math.abs(Math.sin(t * 8)) * (t > 0.95 ? 0.3 : 0), f, -0.35, r, 0);
    if (me.glow > 0) tint([1, 0.95, 0.6], me.glow * 0.45); draw(mesh.body, mat(X, Y, Z, O0, SC)); const j = t > 0.95 ? 1 : 0, w = Math.sin(t * 15) * 0.4; limbs(X, Y, Z, O0, [lerp(0.4, 1, j) + w * j, lerp(0.4, 1, j) - w * j], [0.1, 0.1], [0.2, 0.2], [0.05, -0.05]); tint([1, 1, 1], 0);
  }
  function limbs(X, Y, Z, O0, aa, ab, la, lb) {
    const J = [[-0.4, 1.36], [0.4, 1.36], [-0.27, 0.42], [0.27, 0.42]]; for (let i = 0; i < 4; i++) { const [px, py] = J[i]; if (!me.limbs[i]) { draw(mesh.stump, mat(X, Y, Z, off(O0, X, px * SC * 1.12, Y, py * SC, Z, 0), SC)); continue; } const k = me.grow[i], z = k >= 1 ? 1 : k * (1 + Math.sin(k * PI) * 0.7), A = mix(X, z, X, 0), B = mix(Y, z, Y, 0); if (i < 2) limb(mesh.arm, A, Y, Z, O0, z ? px / Math.max(0.05, z) : 0, py, i ? aa[1] : -aa[0], ab[i], i ? 1 : -1); else limb(mesh.leg, X, B, Z, O0, px, z ? py / Math.max(0.05, z) : 0, i === 3 ? la[1] : -la[0], lb[i - 2], 1); }
  }
  /** Kurzes, abklingendes Wackeln nach einem Treffer; Neigung und Lage folgen weiter dem Finger */
  const wobble = () => { const t = 0.5 - me.tum; return -me.tdir * 0.6 * Math.exp(-t * 6) * Math.cos(t * 24); };
  function dizzy(O0, X, Y, Z) { if (me.dizzy <= 0) return; const k = Math.min(1, me.dizzy * 3), H = off(O0, Y, 2.95 * SC, X, 0, Z, 0); for (let i = 0; i < 4; i++) { const a = shown * 7 + i * PI / 2, b = shown * 5 + i; draw(mesh.star, mat(mix(cam.u, Math.sin(b), CR(), Math.cos(b)), mix(cam.u, Math.cos(b), CR(), -Math.sin(b)), cam.f, off(H, X, Math.cos(a) * 0.95, Z, Math.sin(a) * 0.95, Y, 0.1 * Math.sin(a * 2)), 0.24 * k)); } }
  const CR = () => unit([cam.f[1] * cam.u[2] - cam.f[2] * cam.u[1], cam.f[2] * cam.u[0] - cam.f[0] * cam.u[2], cam.f[0] * cam.u[1] - cam.f[1] * cam.u[0]]);
  function tail(O0, Y, back, up, X) { if (phase === READY) return; const n = off(O0, Y, 1.5 * SC, up, 0.12, back, 0.2); for (const s of [-1, 1]) { const w = Math.sin(shown * 14 + s) * 0.22, D = unit(mix(mix(back, 1, X, s * 0.22 + w * 0.6 - me.lean * 0.4), 1, up, 0.25 + Math.sin(shown * 11 + s * 2) * 0.22)); draw(mesh.tail, mat(X, up, D, n, 0.95)); } }

  // Farbstimmung je Abschnitt: Dunst und Himmel
  let MOOD = null; const FC = [0, 0, 0], SK = [0, 0, 0];
  function mood(s) { if (!MOOD) MOOD = [[0, "#ffe3ec", "#8fb8ff"], [CLIFF, "#ffdce8", "#86b4ff"], [WOOD, "#ffd9ec", "#a8a8ff"], [RIVER, "#ffd8b8", "#ff9fc0"], [ROLL - 20, "#ffd8b8", "#ff9fc0"], [ROLL + 30, "#f0b478", "#d08a5a"], [ROLLEND - 40, "#f0b478", "#d08a5a"], [ROLLEND + 40, "#ffe0f0", "#8f9cff"], [GUM + 200, "#ffd0e0", "#9a86f0"], [DIVE + 60, "#ffc8a8", "#8a6ae0"], [FIN, "#ffc8a8", "#8a6ae0"]].map(q => [q[0], col(q[1]), col(q[2])]); let i = 0; while (i < MOOD.length - 2 && s > MOOD[i + 1][0]) i++; const a = MOOD[i], b = MOOD[i + 1], t = clamp((s - a[0]) / (b[0] - a[0]), 0, 1); for (let k = 0; k < 3; k++) { FC[k] = lerp(a[1][k], b[1][k], t) / 255; SK[k] = lerp(a[2][k], b[2][k], t) / 255; } }
  // Tageslauf: Sonnenhöhe, Winkel zur Flugrichtung, Sonnenfarbe, Grundlicht (Mittag am Berg, Abendrot am Schokofluss, dunkle Rolle, Dämmerung)
  const DAY = [[0, 42, 25, "#fff6ec", 0.44, "#fbf6ff", 0.6], [CLIFF, 42, 20, "#fff8ec", 0.5, "#fff8ff", 0.58], [WOOD, 36, 25, "#fff0d4", 0.56, "#f8f2ff", 0.6], [RIVER, 20, 30, "#ffd6a0", 0.68, "#ffeaee", 0.56], [ROLL - 20, 13, 20, "#ffc088", 0.72, "#ffe2e8", 0.54], [ROLL + 40, 13, 20, "#ffb070", 0.16, "#ecc098", 0.55], [ROLLEND - 40, 13, 20, "#ffb070", 0.16, "#ecc098", 0.55], [ROLLEND + 30, 30, 40, "#ffe6d8", 0.54, "#f6f0ff", 0.6], [DIVE, 26, 25, "#ffdcb4", 0.62, "#fbeeff", 0.64], [FIN, 24, 15, "#ffd0a4", 0.62, "#fbeeff", 0.64]];
  const SD = [0, 1, 0], SU = [0, 0, 0], AM = [0, 0, 0], LP = new Float32Array(LN * 4), LC = new Float32Array(LN * 3);
  function sun(s) { let i = 0; while (i < DAY.length - 2 && s > DAY[i + 1][0]) i++; if (!DAY.az) { let v = 0; DAY.az = DAY.map((e, j) => { const f = at(Math.min(e[0], DIVE), FA).f; let a = Math.atan2(f[0], f[2]) + (18 + e[2]) * PI / 180; if (j) while (a - v > PI) a -= TAU; if (j) while (a - v < -PI) a += TAU; return v = a; }); } const a = DAY[i], b = DAY[i + 1], k = smooth(clamp((s - a[0]) / (b[0] - a[0]), 0, 1)), el = lerp(a[1], b[1], k) * PI / 180, az = lerp(DAY.az[i], DAY.az[i + 1], k), A = col(a[3]), B = col(b[3]), C = col(a[5]), D = col(b[5]), p = lerp(a[4], b[4], k) / 255, q = lerp(a[6], b[6], k) / 255; SD[0] = Math.cos(el) * Math.sin(az); SD[1] = Math.sin(el); SD[2] = Math.cos(el) * Math.cos(az); for (let e = 0; e < 3; e++) { SU[e] = lerp(A[e], B[e], k) * p; AM[e] = lerp(C[e], D[e], k) * q; } }
  /** Punktlichter: Keksmann, Aufprallblitz, dazu die nächsten Ringe, Heilkekse und Schubfelder */
  let lampN = 0; function lamp(p, r, c, z) { if (lampN >= LN || z <= 0.004) return; const i = lampN++; for (let k = 0; k < 3; k++) { LP[i * 4 + k] = p[k] - cam.p[k]; LC[i * 3 + k] = c[k] * z; } LP[i * 4 + 3] = 1 / (r * r); }
  const near = [], LCOL = { ring: [1, 0.5, 0.72], heal: [0.35, 1, 0.65], pad: [1, 0.85, 0.35], hero: [1, 0.82, 0.6], hit: [1, 0.72, 0.36] };
  function lamps(LM) {
    lampN = 0; LC.fill(0); LP.fill(0); const s = me.s, q = at(Math.min(s, FIN), FA), dark = smooth(clamp((s - ROLL + 10) / 40, 0, 1)) * smooth(clamp((ROLLEND + 10 - s) / 40, 0, 1)); if (hitT > 0 && hitP) lamp(hitP, 22, LCOL.hit, hitT / 0.32 * (0.95 - dark * 0.35));
    if (phase === CRUMB && cT >= CUT) { if (An) lamp(off(coachAt(cT).p, cam.f, -3, cam.u, 5, cam.f, 0), 15 + dark * 9, LCOL.pad, 0.3 + (cT < CUT2 ? dark * 0.7 : 0)); return; }
    const H = off(pos(Math.min(s, FIN), phase === SPLASH && wait < 2.7 ? TX : me.x, phase === SPLASH && wait < 2.7 ? TY : me.y), q.u, 2.2, q.f, -2.4, q.r, 0), rb = Math.min(1, trail.length / 8) * (chain > 1 || me.boost > 0 ? 1 : 0), h = shown * 3; LCH[0] = lerp(LCOL.hero[0], 0.82 + 0.24 * Math.sin(h), rb); LCH[1] = lerp(LCOL.hero[1], 0.82 + 0.24 * Math.sin(h + 2.1), rb); LCH[2] = lerp(LCOL.hero[2], 0.82 + 0.24 * Math.sin(h + 4.2), rb); lamp(H, 13 + dark * 15 + rb * 4, LCH, (s < CLIFF ? 0.1 : 0.2) + dark * 0.75 + rb * 0.16 + me.glow * 0.5);
    near.length = 0; const add = (l, k, r, z) => { for (const o of l) { const d = o.s - s; if (d < -10) continue; if (d > 130) break; if (o.t > 0.3 || (k !== "pad" && o.hit && !o.t)) continue; near.push([d < 0 ? -d * 6 : d, o, k, r, o.t ? z * (1 + 3 * Math.sin(Math.min(1, o.t / 0.3) * PI)) : z]); } }; add(rings, "ring", 17, 0.75); add(heals, "heal", 15, 1); add(pads, "pad", 14, 0.7); near.sort((a, b) => a[0] - b[0]); const free = LM - lampN, end = near.length > free ? near[free][0] : 130; for (let i = 0; i < near.length && i < free; i++) { const [d, o, k, r, z] = near[i], e = at(o.s, FA); lamp(off(e.p, e.r, o.x || 0, e.u, k === "pad" ? 1.5 : o.y, e.f, k === "ring" ? 0 : -1.4), r, LCOL[k], z * clamp((end - d) / 25, 0, 1)); }
  }
  const LCH = [1, 1, 1];
  const BITC = [[255, 255, 255], [240, 170, 120], [207, 138, 69], [110, 60, 38], [255, 111, 145], [110, 230, 180], [255, 214, 80], [240, 48, 74], [90, 44, 28], [255, 217, 160]];
  function dynBits() { let any = false; for (let i = 0; i < bits.length; i++) { const b = bits[i], z = b.t > 0 ? b.z * Math.min(1, b.t * 4) * clamp(((b.p[0] - cam.p[0]) * cam.f[0] + (b.p[1] - cam.p[1]) * cam.f[1] + (b.p[2] - cam.p[2]) * cam.f[2] - 2.5) / 4, 0, 1) : 0; if (z) any = true; for (let k = 0; k < 3; k++) { const a = b.t * 9 + k * 2.094, o = i * 3 + k; dynF[o * 4] = b.p[0] + Math.cos(a) * z; dynF[o * 4 + 1] = b.p[1] + Math.sin(a) * z; dynF[o * 4 + 2] = b.p[2] + Math.sin(a * 1.3) * z; const c = BITC[b.c], u = o * 16 + 12; dynU[u] = c[0]; dynU[u + 1] = c[1]; dynU[u + 2] = c[2]; dynU[u + 3] = 0; } } return any; }
  /** Leuchtspur: drei Farbbänder hinter dem Keksmann */
  const RC = [[255, 111, 160], [255, 226, 122], [110, 230, 200]];
  function ribbon() { let n = 0; const V3 = (p, r, x, c, u0) => { const o = n++; ribF[o * 4] = p[0] + r[0] * x + u0[0] * 0.1; ribF[o * 4 + 1] = p[1] + r[1] * x + u0[1] * 0.1; ribF[o * 4 + 2] = p[2] + r[2] * x + u0[2] * 0.1; const e = o * 16 + 12; ribU[e] = c[0]; ribU[e + 1] = c[1]; ribU[e + 2] = c[2]; ribU[e + 3] = 0; }; for (let i = 0; i + 1 < trail.length; i++) { const a = trail[i], b = trail[i + 1], N = trail.length, wa = a.w * (1 - i / N) * 1.15, wb = b.w * (1 - (i + 1) / N) * 1.15; if (wa < 0.02 && wb < 0.02) continue; for (let k = 0; k < 3; k++) { const l = (k - 1.5) * 0.62, h = l + 0.62, c = RC[k]; V3(a.p, a.r, l * wa, c, a.u); V3(a.p, a.r, h * wa, c, a.u); V3(b.p, b.r, h * wb, c, b.u); V3(a.p, a.r, l * wa, c, a.u); V3(b.p, b.r, h * wb, c, b.u); V3(b.p, b.r, l * wb, c, b.u); } } rib.n = n; if (n) { gl.bindBuffer(gl.ARRAY_BUFFER, rib.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, ribU); draw(rib, ONE, 0.62); } }
  const FA = frame(), UP = [0, 1, 0], XA = [1, 0, 0], ZA = [0, 0, 1];
  function scene(w, h) {
    frameNo++; const moving = progs[host.quality === undefined || host.quality >= 2 ? 1 : 0], base = progs[2]; mood(me.s); sun(me.s); lamps(moving.n); gl.viewport(0, 0, w, h); gl.clearColor(FC[0], FC[1], FC[2], 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // Himmel mit Sonnenscheibe, dann die feste Welt mit eingebackenem Licht
    view(w / h, [0, 0, 0]); use(base); gl.uniform1f(loc.k, 1); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); draw(mesh.sky, ONE); gl.uniform1f(loc.k, 0); const up = smooth(clamp((me.s - ROLL) / 30, 0, 1)) * smooth(clamp((ROLLEND - me.s) / 30, 0, 1)) < 0.5; if (up) { use(progs[0]); tint([1, 0.985, 0.93], 1); const A = CR(), P = [SD[0] * 600, SD[1] * 600, SD[2] * 600]; for (const [z, a] of [[92, 0.07], [74, 0.1], [58, 0.14], [46, 0.22], [36, 1]]) draw(mesh.sun, mat(A, cam.u, cam.f, P, z), a); tint([1, 1, 1], 0); }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); view(w / h, cam.p); use(base); drawWorld(w / h, mesh.world, 1); use(progs[4]); drawWorld(w / h, mesh.world, 2);
    use(moving === progs[0] ? moving : progs[3]); drawWorld(w / h, mesh.lake); use(progs[4]); gl.enable(gl.BLEND); gl.depthMask(false); gl.uniform1f(loc.a, 0.24); drawWorld(w / h, mesh.casts); gl.uniform1f(loc.a, 1); gl.disable(gl.BLEND); gl.depthMask(true); use(moving); const far = d => use(d > 95 ? progs[0] : moving);
    const s = me.s, t = shown;
    const gone = d => phase === CRUMB && cT >= CUT && (cT >= CUT2 || d < 70);
    for (const o of rings) { const d = o.s - s; if (gone(d) || d < (o.t || o.hit ? -3.5 : -14) || d > 330 || o.t > 0.25) continue; far(d); const q = at(o.s, FA), a = t * 1.2 + o.s, k = o.t ? 1 + o.t * 1.6 : o.hit ? 1 : 1 + 0.03 * Math.sin(t * 5 + o.s); draw(mesh.ring, mat(mix(q.r, Math.cos(a), q.u, Math.sin(a)), mix(q.u, Math.cos(a), q.r, -Math.sin(a)), q.f, off(q.p, q.r, o.x, q.u, o.y, q.f, 0), k), o.t ? 0.6 - o.t * 2.4 : o.hit ? 0.35 : undefined); }
    for (const o of drops) { const d = o.s - s; if (d > 170) break; if (gone(d) || d < -3 || o.t) continue; far(d * 2); const q = at(o.s, FA), a = t * 3 + o.s; draw(mesh["d" + o.c], mat(mix(q.r, Math.cos(a), q.f, Math.sin(a)), q.u, mix(q.f, Math.cos(a), q.r, -Math.sin(a)), off(q.p, q.r, o.x, q.u, o.y + (o.s < CLIFF ? 0.75 : 0) + Math.sin(t * 4 + o.s) * 0.1, q.f, 0), 1.15)); }
    for (const o of heals) { const d = o.s - s; if (gone(d) || d < -5 || d > 260 || o.t) continue; far(d); const q = at(o.s, FA), a = Math.sin(t * 2.4) * 0.5; draw(mesh.heal, mat(mix(q.r, Math.cos(a), q.f, Math.sin(a)), q.u, mix(q.f, Math.cos(a), q.r, -Math.sin(a)), off(q.p, q.r, o.x, q.u, o.y, q.f, 0), 1.25 + 0.1 * Math.sin(t * 6))); }
    for (const o of pads) if (!gone(o.s - s) && Math.abs(o.s - s) < 200) { far(o.s - s); const q = at(o.s, FA); draw(mesh.pad, mat(q.r, q.u, q.f, off(q.p, q.r, o.x, q.u, 0.05, q.f, 0))); }
    for (const o of O) { const d = o.s - s; if (d > 300) break; if (d < -14 || gone(d)) continue; if (o.k === "wall") { const q = at(o.s, FA); if (d > 1.5) { use(progs[0]); draw(mesh["w" + o.s], mat(q.r, q.u, q.f, q.p)); } continue; } far(d); const q = at(o.s, FA), W = where(o, s), B = o.brk; switch (o.k) {
      case "post": { const f = flying(o.s), y = B ? f ? o.by : 1 : f ? 0 : 1, w = B ? Math.sin(B * 26) * Math.exp(-B * 4) * 0.12 : 0, U1 = mix(q.u, Math.cos(w), q.r, Math.sin(w)), R3 = mix(q.r, Math.cos(w), q.u, -Math.sin(w)), p = off(q.p, q.r, o.x, q.u, f ? y : 0, q.f, 0); draw(f ? mesh.caneL : mesh.caneS, mat(R3, U1, q.f, p)); if (!B) draw(f ? mesh.caneT : mesh.caneU, mat(q.r, q.u, q.f, off(q.p, q.r, o.x, q.u, y, q.f, 0))); break; }
      case "lolli": { const w = o.hit ? Math.sin(shown * 24) * 0.05 * Math.exp(-Math.max(0, s - o.s) * 0.1) : 0; draw(mesh.stick, mat(mix(q.r, 1, q.u, w), mix(q.u, 1, q.r, w), q.f, off(q.p, q.r, o.x, q.u, o.y - o.r + 0.2, q.f, 0))); if (!B) draw(mesh.disc, mat(q.r, q.u, q.f, off(q.p, q.r, o.x, q.u, o.y, q.f, 0), o.r / 3)); break; }
      case "wafer": for (const e of [-1, 1]) { const a = B ? Math.min(1.25, B * B * 5 + B * 1.2) : 0, D = mix(q.r, -e * Math.cos(a), q.u, -Math.sin(a)), N = mix(q.u, Math.cos(a), q.r, -e * Math.sin(a)); draw(mesh.beam, mat(D, N, q.f, off(q.p, q.r, e * 23, q.u, o.y, q.f, 0), B ? (23 - e * o.bx) / 23 : 1, 1, 1)); } break;
      case "rotor": if (B) break; for (let i = 0; i < o.n; i++) { const a = W.a + i * PI / 2; draw(mesh.rotor, mat(mix(q.r, Math.cos(a), q.u, Math.sin(a)), mix(q.u, Math.cos(a), q.r, -Math.sin(a)), q.f, q.p)); } break;
      case "geyser": { // Kegel und Glut immer sichtbar; erst Blubbern mit kleinen Spritzern, dann der Ausbruch
        const p = pos(o.s, o.x, 0); p[1] = 0; const pre = W.b, puls = 0.5 + 0.5 * Math.sin(t * 7 + o.s); if (d > 190) break; draw(mesh.volc, mat(XA, UP, ZA, p)); tint([1, 0.95, 0.6], 0.15 + pre * (0.25 + 0.4 * puls)); draw(mesh.lava, mat(XA, UP, ZA, p, 1 + 0.03 * puls)); tint([1, 1, 1], 0); if (o.hit && d < 0.5) break;
        const top = at(o.s, FA).p[1] + 9.6, h = Math.max(W.h, pre * (0.05 + 0.07 * Math.abs(Math.sin(t * 5.3 + o.s)))), y0 = 1.6, H = (top - y0) * h, z = 0.32 + 0.68 * Math.min(1, W.h * 1.15);
        if (h > 0.004) { draw(mesh.stem, mat(XA, UP, ZA, [p[0], y0, p[2]], lerp(0.72, 1, W.h), H, lerp(0.72, 1, W.h))); const A = t * 0.7 + o.s, X = mix(XA, Math.cos(A), ZA, Math.sin(A)), Z = mix(ZA, Math.cos(A), XA, -Math.sin(A)); draw(mesh.crown, mat(X, UP, Z, [p[0], y0 + H - 0.1, p[2]], z * (1 + 0.05 * Math.sin(t * 6.1 + o.s)), z * (1 + 0.12 * Math.sin(t * 4.7 + o.s)))); }
        if (W.h > 0.35) for (let i = 0; i < 5; i += d > 70 ? 2 : 1) { const n = t * 0.75 + i / 5, k = n % 1, a = fl(n) * 2.4 + i * 1.3 + o.s, r = 1.2 + 2.3 * k, y = y0 + H * (1 - 0.2 * (1 - W.h)) + 0.6 + 7.5 * k - (H + 8.6) * k * k; draw(mesh.burst, mat(mix(XA, Math.cos(a), ZA, Math.sin(a)), UP, mix(ZA, Math.cos(a), XA, -Math.sin(a)), [p[0], y, p[2]], r, 1.5 * (1 - 0.3 * k), r)); }
        if (d < 190 && pre > 0 && W.h < 1 && R0() < 0.16 + pre * 0.3) bit([p[0] + R1() * 1.2, 2.4, p[2] + R1() * 1.2], [R1() * 9, 7 + R0() * 9, R1() * 9], 0.9, R0() < 0.4 ? 6 : 3, 0.34, 18); break; }
      default: { if (B) break; const a = !o.amp && o.k !== "gum" ? 0 : o.k === "gum" ? -t * 5 * o.dir : -W.x / o.r; if (Math.abs(W.x) > 90) break; if (o.roll) draw(mesh.shadow, mat(q.r, q.u, q.f, off(q.p, q.r, W.x, q.u, 0.09, q.f, 0), o.r * 1.05), 0.3); draw(o.k === "gum" ? mesh.gum : mesh.ball, mat(mix(q.r, Math.cos(a), q.u, Math.sin(a)), mix(q.u, Math.cos(a), q.r, -Math.sin(a)), q.f, off(q.p, q.r, W.x, q.u, W.y, q.f, 0), o.r)); } } }
    use(moving); for (const j of frags) { const e = (j.p[0] - cam.p[0]) * cam.f[0] + (j.p[1] - cam.p[1]) * cam.f[1] + (j.p[2] - cam.p[2]) * cam.f[2], z = j.z * Math.min(1, j.t * 4) * clamp((e - 3) / 5, 0, 1); if (z > 0.01) draw(mesh[j.m], mat(rot(j.r, j.k, j.a), rot(j.u, j.k, j.a), rot(j.f, j.k, j.a), j.p, z)); }
    ribbon(); { const fl0 = hitT > 0.2; if (fl0) tint([1, 1, 1], 0.8); else if (me.glow > 0) tint([1, 0.95, 0.6], me.glow * 0.55); else if (phase === RUN && me.inv > 0 && me.coat <= 0) tint([1, 1, 1], 0.22 + 0.2 * Math.sin(shown * 26)); else if (me.coat > 0) tint([0.34, 0.16, 0.09], Math.min(0.82, me.coat * 0.9)); }
    hero(); tint([1, 1, 1], 0); for (const o of O) if (o.k === "wall") { const d = o.s - s; if (d <= 1.5 && d > -9 && !gone(d)) { const q = at(o.s, FA); draw(mesh["w" + o.s], mat(q.r, q.u, q.f, q.p), 0.16); } } for (const w of waves) { const k = w.t / w.d, z = w.z * (1 - (1 - k) * (1 - k)); tint(w.c, 1); draw(mesh.wave, mat(w.r, w.u, w.f, w.p, z), (1 - k) * 0.6); } tint([1, 1, 1], 0); if (dynBits()) { gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dynU); draw(dyn, ONE); }
  }

  // ---------- Bild und Anzeigen ----------
  const INK = "#4a1f36", FO = {}, font = n => FO[n] || (FO[n] = "bold " + n + "px sans-serif");
  function text(x, s, X, Y, z, c, al) { x.font = font(z); x.textAlign = al || "center"; x.lineJoin = "round"; x.lineWidth = z * 0.2; x.strokeStyle = INK; x.strokeText(s, X, Y); x.fillStyle = c; x.fillText(s, X, Y); }
  function pill(x, l, t, w, h) { const r = h / 2; x.beginPath(); x.arc(l + r, t + r, r, PI / 2, PI * 1.5); x.arc(l + w - r, t + r, r, -PI / 2, PI / 2); x.closePath(); }
  function cookieIcon(x, X, Y, k) { // zeigt, was vom Keksmann noch dran ist
    x.lineCap = "round"; const parts = [[-0.4, -0.25, -1.15, -0.5], [0.4, -0.25, 1.15, -0.5], [-0.3, 0.65, -0.55, 1.4], [0.3, 0.65, 0.55, 1.4]]; for (const pass of [0, 1]) { for (let i = 0; i < 4; i++) { const p = parts[i], on = me.limbs[i], bl = hurtT > 0 && !on; if (pass === 0 && !on && !bl) continue; x.lineWidth = (pass ? 0.5 : 0.78) * k; x.strokeStyle = pass ? on ? "#d9954e" : bl ? "#ff5a7c" : "rgba(255,255,255,0.12)" : INK; x.beginPath(); x.moveTo(X + p[0] * k, Y + p[1] * k); x.lineTo(X + p[2] * k, Y + p[3] * k); x.stroke(); }
      x.fillStyle = pass ? "#d9954e" : INK; const e = pass ? 0 : 0.14 * k; x.beginPath(); x.ellipse(X, Y + 0.2 * k, 0.55 * k + e, 0.75 * k + e, 0, 0, TAU); x.fill(); x.beginPath(); x.arc(X, Y - 0.95 * k, 0.62 * k + e, 0, TAU); x.fill(); }
    x.fillStyle = "#3a2014"; for (const s of [-1, 1]) { x.beginPath(); x.arc(X + s * 0.23 * k, Y - 1.03 * k, 0.09 * k, 0, TAU); x.fill(); } x.strokeStyle = "#fffaf0"; x.lineWidth = 0.09 * k; x.beginPath(); x.arc(X, Y - 0.9 * k, 0.3 * k, 0.3, PI - 0.3); x.stroke(); x.fillStyle = "#ff5a7c"; for (const y of [0, 0.38]) { x.beginPath(); x.arc(X, Y + y * k, 0.09 * k, 0, TAU); x.fill(); }
  }
  // Kleckse einmal vorab malen und schon im Vorlauf zur Grafikkarte schicken
  const blot = {};
  function blots(x) { if (typeof document === "undefined") return; for (const c of ["#ff7fa8", "#6b3420"]) { if (!blot[c]) blot[c] = [0, 1, 2].map(n => { const e = document.createElement("canvas"); e.width = 324; e.height = 288; const y = e.getContext && e.getContext("2d"); if (!y) return null; const h = (i, k) => { const v = Math.sin(i * 91.7 + k * 37.3 + n * 53.1) * 9731; return v - Math.floor(v); }; y.translate(162, 144); y.scale(60, 60); y.fillStyle = c; for (let i = 0; i < 6; i++) { y.beginPath(); y.arc((h(i, 1) * 2 - 1) * 1.6, (h(i, 2) * 2 - 1) * 1.25, 0.35 + h(i, 3) * 0.5, 0, TAU); y.fill(); } y.beginPath(); y.arc(0, 0, 0.9, 0, TAU); y.fill(); y.fillStyle = "rgba(255,255,255,0.4)"; y.beginPath(); y.ellipse(-0.35, -0.4, 0.22, 0.13, -0.6, 0, TAU); y.fill(); return e; }); x.globalAlpha = 0.02; for (const b of blot[c]) if (b) x.drawImage(b, 2, 2, 4, 4); x.globalAlpha = 1; } }
  const P3 = { x: 0, y: 0, z: 0 };
  let after = 0;
  /** Blick in die Sonne: Gleißen, Strahlen und Linsenflecke überstrahlen das Bild; g = 0 nichts … 1 geblendet */
  function glare(x, g) {
    if (g <= 0 || !An || !An.h) return; const W = host.w, H = host.h, p = proj([0, 1, 2].map(i => cam.p[i] + SD[i] * 600), P3); if (p.z < 1) return; const X = p.x, Y = p.y, r = 100 + 1500 * g * g;
    x.save(); x.globalCompositeOperation = "lighter"; const G = x.createRadialGradient(X, Y, 0, X, Y, r); G.addColorStop(0, "rgba(255,252,235," + Math.min(1, g * 1.9) + ")"); G.addColorStop(0.18, "rgba(255,244,205," + Math.min(1, g * 1.15) + ")"); G.addColorStop(0.5, "rgba(255,222,170," + g * 0.55 + ")"); G.addColorStop(1, "rgba(255,200,150,0)"); x.fillStyle = G; x.fillRect(0, 0, W, H);
    x.fillStyle = "rgba(255,248,225," + 0.2 * g + ")"; x.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + shown * 0.25, l = r * (i & 1 ? 0.6 : 1.05), w = r * (0.03 + 0.012 * (i % 3)), s = Math.sin(a), k = Math.cos(a); x.moveTo(X - s * w, Y + k * w); x.lineTo(X + k * l, Y + s * l); x.lineTo(X + s * w, Y - k * w); x.closePath(); } x.fill();
    for (const [k, z, q] of [[0.5, 46, "255,190,150"], [0.95, 90, "190,255,220"], [1.35, 34, "255,170,220"], [1.8, 130, "190,210,255"]]) { x.fillStyle = "rgba(" + q + "," + 0.16 * Math.min(1, g * 1.6) + ")"; x.beginPath(); x.arc(X + (W * 0.62 - X) * k, Y + (H * 0.72 - Y) * k, z, 0, TAU); x.fill(); }
    x.restore(); const v = smooth(clamp((g - 0.6) / 0.4, 0, 1)); if (v > 0) { x.globalAlpha = v; x.fillStyle = "#fffaea"; x.fillRect(-W, 0, W * 3, H); x.globalAlpha = 1; }
  }
  function hud(x) {
    if (over) { if (phase === CRUMB) { after += 1 / 60; glare(x, Math.max(0.3, 1 - after * 1.3)); } return; } after = 0; const W = host.w, H = host.h;
    // Kleckse auf der Linse
    if (phase === READY || splats.length && !blot[splats[0].c]) blots(x); for (const q of splats) { x.globalAlpha = Math.min(0.85, q.t * 1.4); const b = blot[q.c]; if (b && b[q.n]) x.drawImage(b[q.n], q.x - 2.7 * q.r, q.y - 2.4 * q.r + q.y0 * 0.7, 5.4 * q.r, 4.8 * q.r + q.y0 * 0.5); } x.globalAlpha = 1;
    // Comic-Zacken am Aufprall, roter Bildrand
    if (hitT > 0 && hitP) { const k = 1 - hitT / 0.32, p = proj(hitP, P3); if (p.z > 1) { x.globalAlpha = Math.min(1, hitT * 6); for (const [z, c] of [[1.12, INK], [1, "#ffe14a"], [0.62, "#ffffff"]]) { x.fillStyle = c; x.beginPath(); for (let i = 0; i < 22; i++) { const a = i / 22 * TAU + 0.2, r = (i & 1 ? 0.55 : 1 + (i * 7 % 5) * 0.09) * (70 + 150 * (1 - (1 - k) * (1 - k))) * z; x[i ? "lineTo" : "moveTo"](p.x + Math.cos(a) * r, p.y + Math.sin(a) * r); } x.closePath(); if (k < 0.75) x.fill(); } x.globalAlpha = 1; } x.strokeStyle = "#ff3355"; x.globalAlpha = hitT * 2; x.lineWidth = 46; x.strokeRect(0, 0, W, H); x.globalAlpha = 1; }
    if (phase === CRUMB) { // Sonne, Kinobalken, Zuckerguss-Blende zwischen den Einstellungen
      if (cT >= CUT2) glare(x, Math.pow(clamp((cT - CUT2 - 0.12) / (REND - CUT2 - 0.17), 0, 1), 2.5));
      const b = 78 * smooth(clamp(cT / 0.28, 0, 1)); x.fillStyle = "#1c0a18"; x.fillRect(-W, 0, W * 3, b); x.fillRect(-W, H - b, W * 3, b); const v = cT < CUT2 ? clamp((cT - CUT2 + 0.15) / 0.13, 0, 1) : 1 - clamp((cT - CUT2 - 0.01) / 0.2, 0, 1);
      if (v > 0) { x.fillStyle = "#fff4fa"; x.beginPath(); for (let i = 0; i < 9; i++) for (let j = 0; j < 5; j++) { const X = (i + (j & 1) * 0.5) * W / 8, Y = j * H / 4, r = 190 * smooth(clamp(v * 1.7 - (cT < CUT2 ? i : 8 - i) * 0.0875, 0, 1)); if (r > 1) { x.moveTo(X + r, Y); x.arc(X, Y, r, 0, TAU); } } x.fill(); }
      return; }
    // Tempostriche beim Schub und im Sturzflug
    const rush = clamp((me.v - 52) / 14, 0, 1) + (me.boost > 0 ? 0.5 : 0); if (rush > 0.05 && phase === RUN) { x.strokeStyle = "#ffffff"; x.lineWidth = 4; x.globalAlpha = Math.min(0.5, 0.4 * rush); x.beginPath(); for (let i = 0; i < 24; i++) { const a = i * 2.39996 + fl(shown * 22) * 0.7, r0 = 440 + (i * 53 + fl(shown * 22) * 91) % 250, c = Math.cos(a), s = Math.sin(a); x.moveTo(W / 2 + c * r0 * 1.5, H / 2 + s * r0 * 0.8); x.lineTo(W / 2 + c * (r0 + 170) * 1.5, H / 2 + s * (r0 + 170) * 0.8); } x.stroke(); x.globalAlpha = 1; }
    x.fillStyle = "rgba(74,31,54,0.45)"; x.beginPath(); x.arc(92, 96, 76, 0, TAU); x.fill(); cookieIcon(x, 92, 92, 34 * (hurtT > 0 ? 1 + hurtT * 0.3 : 1)); if (chain > 1) text(x, "×" + Math.min(chain, 8), 214, 116, 58, "#ffe27a");
    if (phase === RUN) { const l = W / 2 - 280, w = 560, y = H - 32, f = s => l + w * clamp(s / FIN, 0, 1); x.fillStyle = "rgba(74,31,54,0.6)"; pill(x, l - 11, y - 11, w + 22, 22); x.fill(); const Z = [0, CLIFF, WOOD, RIVER, ROLL, GUM, DIVE, FIN], C = ["#ffffff", "#ffd6e8", "#b48cff", "#a8623c", "#f3cb8c", "#ff5a7c", "#ffb070"]; for (let i = 0; i < 7; i++) { x.globalAlpha = me.s > Z[i] ? 1 : 0.4; x.fillStyle = C[i]; x.fillRect(f(Z[i]) + 1, y - 5, f(Z[i + 1]) - f(Z[i]) - 2, 10); } x.globalAlpha = 1; x.fillStyle = INK; x.beginPath(); x.arc(f(me.s), y, 15, 0, TAU); x.fill(); x.fillStyle = "#d9954e"; x.beginPath(); x.arc(f(me.s), y, 11, 0, TAU); x.fill(); }
    // Bedienhinweis: Finger zieht hin und her
    if (phase === READY || phase === RUN && st.time < 2.2) { const a = Math.sin(shown * 3.4), X = W * 0.78 + a * 90, Y = H * 0.66; x.globalAlpha = phase === READY ? 1 : clamp(2.2 - st.time, 0, 1); x.lineCap = "round"; for (const [z, c] of [[24, INK], [12, "#ffffff"]]) { x.lineWidth = z; x.strokeStyle = c; x.beginPath(); x.moveTo(W * 0.78 - 120, Y); x.lineTo(W * 0.78 + 120, Y); for (const s of [-1, 1]) { x.moveTo(W * 0.78 + s * 98, Y - 22); x.lineTo(W * 0.78 + s * 120, Y); x.lineTo(W * 0.78 + s * 98, Y + 22); } x.stroke(); } x.fillStyle = INK; x.beginPath(); x.arc(X, Y, 37, 0, TAU); x.fill(); x.fillStyle = "#ffd23e"; x.beginPath(); x.arc(X, Y, 29, 0, TAU); x.fill(); text(x, L("Finger ziehen", "Drag your finger"), W * 0.78, Y - 64, 40, "#ffffff"); x.globalAlpha = 1; }
  }
  function render(x) {
    const W = host.w, H = host.h, q = host.quality === undefined ? 2 : host.quality, k = [0.55, 0.85, 1][q], real = x.canvas && x.canvas.width ? Math.min(1600, Math.max(960, Math.max(x.canvas.width, x.canvas.height))) : 1600, w = Math.round(real * k / 2) * 2, h = Math.round(w * H / W / 2) * 2;
    if (gl && gl.isContextLost()) { gl = null; glc = null; } if (!gl && !glBad) startGL(w, h);
    if (gl) { if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; } scene(w, h); x.drawImage(glc, 0, 0, W, H); } else { x.fillStyle = "#a8b8ff"; x.fillRect(0, 0, W, H * 0.6); x.fillStyle = "#ffd6e8"; x.fillRect(0, H * 0.6, W, H * 0.4); }
    hud(x);
  }
  const intensity = () => phase === RUN ? clamp(0.2 + me.s / FIN * 0.6 + (me.boost > 0 ? 0.1 : 0), 0, 1) : 0.15;

  // Eigene Musik: hüpfender Marsch in C-Dur, 16 Takte
  const song = {
    bpm: 132, bpmMax: 156, root: 48, scale: Scales.MAJOR, progression: [0, 5, 3, 4, 0, 5, 1, 4, 3, 4, 2, 5, 3, 4, 0, 4],
    leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.SINE, drums: Drums.MARCH, bassStyle: BassStyle.OOMPAH, swing: 0.12, density: 0.55, leadOctave: 1, echo: 0.3, vibrato: 0.25, seed: 412,
    tune: {
      lead: `
        g5 . e5 g5 . c6 . . b5 . g5 . e5 . . . |
        a5 . . c6 . b5 a5 . e5 . . . a5 . b5 . |
        c6 . a5 f5 . a5 . . c6 . d6 . c6 . a5 . |
        b5 . g5 . d5 . g5 . b5 . . . - . . . |
        g5 . e5 g5 . c6 . . e6 . d6 . c6 . . . |
        c6 . . b5 . a5 . . e6 . . . c6 . a5 . |
        d6 . c6 a5 . f5 . . a5 . c6 . d6 . f6 . |
        e6 . d6 . b5 . g5 . d6 . . . - . . . |
        f6 . . e6 . d6 . . c6 . a5 . c6 . . . |
        d6 . . c6 . b5 . . g5 . b5 . d6 . . . |
        e6 . . d6 . b5 . . g5 . b5 . e6 . . . |
        c6 . b5 . a5 . c6 . e6 . . . - . . . |
        a5 . c6 f6 . e6 . . d6 . c6 . a5 . . . |
        b5 . d6 g6 . f6 . . e6 . d6 . b5 . . . |
        c6 . g5 . e5 . g5 . c6 . e6 . g6 . . . |
        g6 . f6 . d6 . b5 . g5 . a5 . b5 . . .`,
      harmony: `
        - . c5 . - . e5 . - . c5 . - . g4 . |
        - . a4 . - . c5 . - . a4 . - . e5 . |
        - . f4 . - . a4 . - . f4 . - . c5 . |
        - . g4 . - . b4 . - . d5 . - . b4 . |
        - . c5 . - . e5 . - . g5 . - . e5 . |
        - . a4 . - . c5 . - . a4 . - . e5 . |
        - . d5 . - . a4 . - . d5 . - . f5 . |
        - . g4 . - . b4 . - . g4 . - . d5 . |
        - . a4 . - . c5 . - . f4 . - . a4 . |
        - . b4 . - . d5 . - . g4 . - . b4 . |
        - . g4 . - . b4 . - . e5 . - . b4 . |
        - . a4 . - . e5 . - . c5 . - . a4 . |
        - . a4 . - . c5 . - . f4 . - . c5 . |
        - . b4 . - . d5 . - . g4 . - . d5 . |
        - . e5 . - . c5 . - . e5 . - . g5 . |
        - . d5 . - . b4 . - . g4 . - . f4 .`,
      bassA: "x . . . 5 . . . x . . . 5 . . .", bassB: "x . . . 5 . . . x . x . 5 . 5 .",
      stabs: "..x...x...x...x. | ..x...x...x.x.x.", kick: "x...x...x...x...", snare: "....x.......x.x.", hat: "..x...x...x...x.",
      harmonyWave: Wave.SINE, bassOctave: 1, bassGain: 0.8, leadGain: 0.9, sparkle: true
    }
  };
  const PEN = [0, 2, 4, 7, 9, 12, 14, 16];
  const sfx = [
    { wave: Wave.NOISE, f0: 900, f1: 500, dur: 0.12, vol: 0.1, noise: 0.8 },                          // 0 frei
    { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.34, vol: 0.22, arp: [0, 4, 7, 12] },               // 1 Donutring
    { wave: Wave.SINE, f0: 400, f1: 700, dur: 0.1, vol: 0.12 },                                       // 2 frei
    { wave: Wave.NOISE, f0: 1500, f1: 260, dur: 0.24, vol: 0.4, noise: 0.85, crush: 0.45 },           // 3 Knacks
    { wave: Wave.NOISE, f0: 800, f1: 90, dur: 0.8, vol: 0.42, noise: 0.95, crush: 0.5 },              // 4 zerbröselt
    { wave: Wave.PULSE50, f0: 523, f1: 1046, dur: 0.3, vol: 0.24 },                                   // 5 Los
    { wave: Wave.SAW, f0: 220, f1: 1300, dur: 0.6, vol: 0.24, noise: 0.3 },                           // 6 Absprung, Schub
    { wave: Wave.SINE, f0: 660, f1: 660, dur: 0.55, vol: 0.28, arp: [0, 5, 9, 12, 17] },              // 7 wieder ganz
    ...PEN.map(n => ({ wave: Wave.SINE, f0: 988 * Math.pow(2, n / 12), f1: 988 * Math.pow(2, n / 12), dur: 0.1, vol: 0.17, arp: [0, 12] })), // 8–15 Zuckerperlen
    { wave: Wave.TRI, f0: 420, f1: 210, dur: 0.24, vol: 0.2 },                                        // 16 Kette gerissen
    { wave: Wave.NOISE, f0: 700, f1: 2600, dur: 0.16, vol: 0.14, noise: 0.7 },                        // 17 knapp vorbei
    { wave: Wave.NOISE, f0: 2600, f1: 200, dur: 0.9, vol: 0.42, noise: 1 },                           // 18 Platscher
    { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 1.1, vol: 0.26, arp: [0, 4, 7, 12, 7, 12, 16, 19] }, // 19 Ziel
    { wave: Wave.PULSE12, f0: 1900, f1: 500, dur: 0.16, vol: 0.24, noise: 0.5, crush: 0.3 },          // 20 Zuckerstange bricht
    { wave: Wave.NOISE, f0: 420, f1: 80, dur: 0.36, vol: 0.4, noise: 0.9, crush: 0.4 },               // 21 Schokolade kracht
    { wave: Wave.SINE, f0: 240, f1: 1500, dur: 0.12, vol: 0.4 },                                      // 22 Kaugummi platzt
    { wave: Wave.NOISE, f0: 1300, f1: 150, dur: 0.5, vol: 0.36, noise: 0.95 },                        // 23 Schokodusche
    { wave: Wave.SINE, f0: 2093, f1: 2093, dur: 0.42, vol: 0.13, arp: [0, 7, 0, 12, 7, 12] }              // 24 Glöckchen der Kutsche
  ];
  const game = {
    info: { id: 20, key: "sugardive", title: "Sugar Dive", inspiredBy: "",
      howToDe: "Finger ziehen: Der Keksmann folgt sofort. Flieg durch die Donuts, meide Rot-Weiß und Schoko!",
      howToEn: "Drag your finger, the cookie man follows. Fly through donuts, avoid red-white and chocolate!" },
    theme: { bg: "#4a1f4c", panel: "rgba(122,48,96,0.82)", text: "#fff6fa", accent: "#ffe27a", accent2: "#ff9cc0", font: "bold sans-serif" },
    portrait: false, song, sfx, host: null, reset, update, render, touchDown, touchMove, touchUp, intensity,
    debug() { return { T, O, rings, drops, heals, me, at, where, gapTo, DEEP, BODY, BX, BY, TX, TY, GAIN, speedAt, Z: { CLIFF, WOOD, RIVER, ROLL, ROLLEND, GUM, DIVE, FIN }, get st() { return st; }, get phase() { return phase; }, get chain() { return chain; }, get gl() { return !!gl; }, get tris() { return tris; }, get cT() { return cT; }, get all() { return geo ? geo.world.n / 3 : 0; }, place(s) { me.s = s; phase = 1; me.v = speedAt(s); camSnap = true; camera(0.016); } }; }
  };
  Arcade.register(game);
})();
