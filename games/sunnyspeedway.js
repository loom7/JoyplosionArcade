"use strict";
// Sunny Speedway: Zeitfahren am Strand. Eine feste Strecke, Gas automatisch, links/rechts über die Bildschirmseiten, beide Seiten bremsen.
// Darstellung über WebGL: die ganze Welt ist ein fertiges Netz mit Eckenfarben (ein Zeichenbefehl), dazu Auto, Geist und Hindernisse.
(function () {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, PI = Math.PI, L = (de, en) => lang === "en" ? en : de;
  let host = null, lang = "de";
  const G = 22, DS = 2, LIMIT = 120, FULL = 600000;
  // ---------- Strecke: Mittellinie mit Lage (Blickrichtung f, oben u, rechts r) je 2 m ----------
  const SAND = 0, RAIL = 1, GAP = 2;
  const T = { n: 0, p: [], f: [], u: [], r: [], kg: [], kn: [], kind: [], loop: [], w: [], brk: [] }, pads = [], cps = [], things = [];
  let LEN = 0, START = 0, FINISH = 0;
  const cur = { x: 0, y: 3.2, z: 0, psi: 0, th: 0, ph: 0, kind: SAND, w: 11, W: 11, loop: 0, brk: 0 };
  function put(side) {
    const c = cur, sp = Math.sin(c.psi), cp = Math.cos(c.psi), st = Math.sin(c.th), ct = Math.cos(c.th), sh = Math.sin(c.ph), ch = Math.cos(c.ph);
    const f = [sp * ct, st, -cp * ct], r0 = [cp, 0, sp], u0 = [-sp * st, ct, cp * st];
    T.p.push(c.x, c.y, c.z); T.f.push(f[0], f[1], f[2]); T.r.push(r0[0] * ch - u0[0] * sh, r0[1] * ch - u0[1] * sh, r0[2] * ch - u0[2] * sh); T.u.push(u0[0] * ch + r0[0] * sh, u0[1] * ch + r0[1] * sh, u0[2] * ch + r0[2] * sh);
    T.kind.push(c.kind); T.loop.push(c.loop); T.w.push(c.w); T.brk.push(c.brk); T.n++; c.w += clamp(c.W - c.w, -0.32, 0.32); c.x += (f[0] + r0[0] * side) * DS; c.y += f[1] * DS; c.z += (f[2] + r0[2] * side) * DS;
  }
  const here = () => T.n * DS;
  function S(len) { for (let i = 0, n = Math.round(len / DS); i < n; i++) put(0); }
  /** Kurve: Winkel in Grad (rechts positiv), Radius am Anfang und am Ende (gleich, enger oder weiter werdend), Querneigung in Grad, Höhenänderung */
  function C(deg, R, bank, dh, R1) {
    const a = deg * PI / 180, E = R1 || R, q = 0.16, n = Math.max(6, Math.round(Math.abs(a) * 2 / (1 / R + 1 / E) / (1 - q) / DS)), e = i => { const t = (i + 0.5) / n; return Math.min(1, t / q, (1 - t) / q); }, k = i => e(i) * (1 / R + (1 / E - 1 / R) * (i + 0.5) / n); let sum = 0; for (let i = 0; i < n; i++) sum += k(i);
    const s0 = Math.sign(a) * (bank || 0) * PI / 180, th = Math.asin(clamp((dh || 0) / (n * DS) * 1.2, -0.5, 0.5)); for (let i = 0; i < n; i++) { const m = e(i), z = m * m * (3 - 2 * m); cur.ph = s0 * z; cur.th = th * z; cur.psi += a * k(i) / sum; put(0); } cur.ph = 0; cur.th = 0;
  }
  /** Hügel oder Senke: sanfter Übergang auf neue Höhe */
  function H(len, dh) { const n = Math.round(len / DS), m = dh / len * PI / 2; for (let i = 0; i < n; i++) { cur.th = Math.asin(clamp(m * Math.sin(PI * (i + 0.5) / n), -0.7, 0.7)); put(0); } cur.th = 0; }
  /** Bodenwelle: hoch und wieder runter */
  function wave(len, h) { H(len / 2, h); H(len / 2, -h); }
  /** Schanze mit Lücke; die Bahn der Lücke entspricht dem Flug mit Tempo v */
  function jump(deg, up, v, after) {
    const a = deg * PI / 180, k0 = cur.kind, n = Math.round(up / DS); for (let i = 0; i < n; i++) { cur.th = a * Math.sin(PI / 2 * (i + 1) / n); put(0); }
    cur.kind = GAP; const m = Math.round(2 * a * v * v / G / DS); for (let i = 0; i < m; i++) { cur.th = a - 2 * a * (i + 1) / m; put(0); }
    cur.kind = after === undefined ? k0 : after; const e = Math.round(40 / DS); for (let i = 0; i < e; i++) { cur.th = -a * (1 + Math.cos(PI * (i + 1) / e)) / 2; put(0); } cur.th = 0;
  }
  function loop(R, shift) { const n = Math.round(2 * PI * R / DS); cur.loop = 1; for (let i = 0; i < n; i++) { cur.th = 2 * PI * (i + 0.5) / n; put(shift / (n * DS)); } cur.th = 0; cur.loop = 0; }
  const pad = (x, back, wide) => pads.push({ s: here() - (back || 0), x, used: 0, wide: !!wide }), cp = () => cps.push(here());
  // Hindernisse: Fels, Säule, Palme stehen fest; Krabbe läuft; Wal, Brocken kommen als Ereignis
  const ROCK = 0, COLUMN = 1, PALM = 2, CRAB = 3, WHALE = 4, LAVA = 5;
  const thing = (kind, x, R, o) => { const t = Object.assign({ kind, s: here(), x, R: R || 1, amp: 0, per: 1, ph: 0, hw: R || 1, hl: R || 1, hit: 0, vx: 0, on: 0, lead: 0 }, o || {}); things.push(t); return t; };
  const crab = (amp, per, ph) => thing(CRAB, 0, 1, { amp, per, ph, hw: 1.7, hl: 1.2 });
  const lava = (x, R) => thing(LAVA, x, R || 1.8, { lead: 150 });
  /** Brüchige Fahrbahn: Platten 26 m lang, drei nebeneinander; Ziffern = brechende Spalten je Reihe */
  const tiles = [], TL = 26; let brkS = 0, brkN = 0, brkY = null;
  function breaking(rows) { brkS = here(); brkN = rows.length; rows.forEach((q, r) => { for (let c = 0; c < 3; c++) tiles.push({ r, c, crack: q.includes(String(c)), t: 0, s: brkS + r * TL }); }); cur.brk = 1; S(rows.length * TL); cur.brk = 0; }
  /** Klappbrücke: zwei Flügel, die sich beim Näherkommen heben */
  const bridge = { s: 0, L: 30, t: -1, a: 0 };
  function drawbridge() { bridge.s = here(); cur.brk = 2; S(bridge.L * 2); cur.brk = 0; }
  const hotel = { s: 0, len: 64 };
  function buildTrack() {
    // Strand: weiter Vollgasbogen, Felsenfeld, dann gewundene Schlucht
    S(24); START = here(); S(56); C(46, 200); S(10); thing(ROCK, -5.5, 2.4); S(28); thing(ROCK, 4.6, 2.6); S(6); thing(ROCK, 8.2, 1.7); S(28); thing(ROCK, -1.4, 2.2); S(20); cur.W = 5.6; S(38);
    C(34, 58, 4); C(-66, 46, 6); C(30, 40, 4); C(-76, 100, 6, 0, 44); cur.W = 10.5; S(14); cp();
    // Sprung über die Bucht, hinauf auf den Steg in einer Kurve, die sich zuzieht
    S(12); pad(0, 0, 1); S(36); jump(13, 22, 45, RAIL); S(20); H(84, 10); C(134, 120, 20, 4, 44); cp(); cur.W = 11; S(26);
    hotel.s = here(); S(8); thing(COLUMN, -4.6, 0.95); thing(COLUMN, 4.6, 0.95); S(24); thing(COLUMN, 0, 0.95); thing(COLUMN, -9.2, 0.95); thing(COLUMN, 9.2, 0.95); S(24); thing(COLUMN, -4.6, 0.95); thing(COLUMN, 4.6, 0.95); S(8);
    // Looping, Wal, danach Haarnadel und weiter Gegenbogen
    cur.W = 8; S(16); H(92, -13); pad(0, 12, 1); S(24); loop(16, 20); cur.W = 11; S(70); thing(WHALE, 0, 1, { hw: 6.4, hl: 2.5, lead: 118 }); S(56);
    C(-28, 150, 3); S(12); C(118, 34, 12); S(10); crab(6.5, 3.2, 0); S(20); C(-96, 78, 8, 0, 150); cp(); S(30);
    breaking(["2", "2", "12", "2", "02", "0", "01", "0"]); S(20); cur.kind = SAND; cur.W = 11;
    // Enge Kurve, die sich öffnet; Wellen, große Schanze
    C(-104, 36, 8, 0, 130); cp(); S(12); thing(PALM, 1.5, 0.8); S(26); wave(60, 2.6); wave(60, 3); S(8); pad(0, 0, 1); S(26); jump(16, 26, 49, RAIL); S(16);
    H(60, 7); C(176, 52, 44, 3); cp(); S(10); H(84, -9); S(10); cur.kind = SAND; cur.W = 11.5; S(44);
    // Vulkan im weiten Bogen
    lava(3.5); C(-16, 260); lava(-5.5); S(20); lava(8, 1.6); lava(0, 2); C(22, 240); lava(-3.6, 2.1); S(16); lava(5.8, 2); S(26); lava(-8.4, 1.6); lava(1.2, 1.9); S(36); cp();
    // zweite Schlucht mit Schikane, dann die Klappbrücke
    cur.W = 5.6; S(36); C(-52, 40, 6); C(48, 36, 6); C(-84, 64, 6); cur.W = 10; S(20); crab(6, 2.8, 0); S(20); cur.kind = RAIL; cur.W = 9; S(46); drawbridge(); S(36); cp();
    // Schnecke: 400 Grad, immer enger, dabei hinunter; Haarnadel und Zielgerade
    cur.W = 9.5; H(96, 16); C(-360, 92, 20, -15.6, 40); cur.W = 11; S(24); C(-74, 32, 10); S(16); crab(7, 2.4, 2); pad(-4, -24); S(78); FINISH = here(); S(150);
    LEN = T.n * DS; for (let i = 0; i < T.n; i++) { const j = Math.min(T.n - 1, i + 1), a = i * 3, b = j * 3; let g = 0, q = 0; for (let k = 0; k < 3; k++) { const d = (T.f[b + k] - T.f[a + k]) / DS; g += d * T.r[a + k]; q += d * T.u[a + k]; } T.kg.push(g); T.kn.push(q); }
    { const q = at(brkS + 2); brkY = { p: q.p.slice(), f: q.f.slice(), r: q.r.slice(), u: q.u.slice() }; } { // Vulkan seitlich der Einschlagstellen, weit genug von jeder Straße
      const m = things.filter(o => o.kind === LAVA), s = (m[0].s + m[m.length - 1].s) / 2, q = at(s + 60); let bd = 1e9; for (const sd of [-1, 1]) for (let d = 125; d < 330; d += 15) { const x = q.p[0] + q.r[0] * sd * d, z = q.p[2] + q.r[2] * sd * d; let near = 1e9; for (let i = 0; i < T.n; i += 4) near = Math.min(near, Math.hypot(x - T.p[i * 3], z - T.p[i * 3 + 2])); if (near > 118 && d < bd) { bd = d; volcano.x = x; volcano.z = z; volcano.y = 74; } } }
    for (const k of ["p", "f", "u", "r", "kg", "kn", "w"]) T[k] = new Float32Array(T[k]);
  }
  /** Lage der Mittellinie bei Strecke s (zwischen zwei Stützstellen gemittelt) */
  const Q = { p: [0, 0, 0], f: [0, 0, 0], u: [0, 0, 0], r: [0, 0, 0], i: 0 };
  function at(s, o) { o = o || Q; const v = clamp(s / DS, 0, T.n - 1.001), i = v | 0, t = v - i, a = i * 3, b = a + 3; o.i = i; for (let k = 0; k < 3; k++) { o.p[k] = T.p[a + k] + (T.p[b + k] - T.p[a + k]) * t; o.f[k] = T.f[a + k] + (T.f[b + k] - T.f[a + k]) * t; o.u[k] = T.u[a + k] + (T.u[b + k] - T.u[a + k]) * t; o.r[k] = T.r[a + k] + (T.r[b + k] - T.r[a + k]) * t; } return o; }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a; };

  // ---------- Auto ----------
  const car = { s: 0, x: 0, psi: 0, v: 0, h: 0, air: false, p: [0, 0, 0], vel: [0, 0, 0], f: [0, 0, -1], u: [0, 1, 0], r: [1, 0, 0], steer: 0, slip: 0, turbo: 0, airT: 0, bump: 0, sand: false, roll: 0, pitch: 0 };
  const VMAX = 58, ACC = 18, GRIP = 47, SHOULDER = 6, TIGHT = 7;
  let phase = 0, count = 0, time = 0, after = 0, sent = false, lastCp = 0, cpN = 0, back = 0, result = 0, delta = 0, deltaT = 0, note = "", noteT = 0, noteC = "#fff", splitT = [], bestSplit = null, bestTime = 0, falls = 0, best = null, shown = 0, crashT = 0;
  const READY = 0, RACE = 1, DONE = 2, BACK = 3; const press = new Map();
  let holdL = false, holdR = false;
  function setKeys() { holdL = holdR = false; for (const x of press.values()) if (x < host.w / 2) holdL = true; else holdR = true; }
  function say(t, c, d) { note = t; noteC = c; noteT = d || 1.2; }
  function placeCar(s, v, x) { car.s = s; car.x = x || 0; car.pitch = 0; car.psi = 0; car.v = v; car.h = 0; car.air = false; car.steer = car.slip = 0; car.turbo = 0; car.airT = 0; car.sand = false; car.roll = 0; follow(); }
  /** Weltlage des Autos aus Streckenlage */
  function follow() { const q = at(car.s), c = Math.cos(car.psi), s = Math.sin(car.psi); for (let k = 0; k < 3; k++) { car.p[k] = q.p[k] + q.r[k] * car.x + q.u[k] * car.h; car.f[k] = q.f[k] * c + q.r[k] * s; car.r[k] = q.r[k] * c - q.f[k] * s; car.u[k] = q.u[k]; } if (car.pitch) { const a = Math.cos(car.pitch), b = Math.sin(car.pitch); for (let k = 0; k < 3; k++) { const f = car.f[k], u = car.u[k]; car.f[k] = f * a + u * b; car.u[k] = u * a - f * b; } } }
  /** Höhe der Fahrbahn über der Mittellinie (nur die Klappbrücke hebt sich) und ob dort überhaupt Straße ist */
  const surf = { h: 0, k: 0 };
  function ground(s) { surf.h = surf.k = 0; const d = s - bridge.s; if (bridge.a > 0 && d > 0 && d < bridge.L * 2) { const t = Math.tan(bridge.a), up = d < bridge.L; surf.h = (up ? d : bridge.L * 2 - d) * t; surf.k = up ? bridge.a : -bridge.a; } return surf; }
  const tileAt = (s, x) => { const r = Math.floor((s - brkS) / TL); if (r < 0 || r >= brkN) return null; const w = T.w[clamp(s / DS | 0, 0, T.n - 1)]; return tiles[r * 3 + clamp(Math.floor((x + w) / (w * 2 / 3)), 0, 2)]; };
  function solid(s, x) { const i = clamp(s / DS | 0, 0, T.n - 1); if (T.kind[i] === GAP) return false; if (T.brk[i] === 1) { const q = tileAt(s, x); return !(q && q.t > 0.75); } if (T.brk[i] === 2) return Math.abs(s - bridge.s - bridge.L) >= bridge.L * (1 - Math.cos(bridge.a)); return true; }
  const thingX = (o, t) => o.kind === WHALE ? (o.on ? -34 + (t - o.on) * 17 : -60) : o.x + (o.amp ? o.amp * Math.sin(t * 2 * PI / o.per + o.ph) : 0);
  const lavaDown = (o, t) => o.on > 0 && t - o.on > 1.5;
  function lift() { const q = at(car.s), c = Math.cos(car.psi) * car.v, s = Math.sin(car.psi) * car.v; for (let k = 0; k < 3; k++) car.vel[k] = q.f[k] * c * Math.cos(car.pitch) + q.r[k] * s + q.u[k] * c * Math.sin(car.pitch); follow(); car.air = true; car.airT = 0; car.pitch = 0; }
  function lost(water) { if (phase !== RACE) return; phase = BACK; back = 1; falls++; crashT = 0; host.sfx(water ? 5 : 4); host.shake(0.5); say(water ? "PLATSCH!" : L("ABGEFLOGEN!", "CRASHED!"), "#ff5d6c", 0.9); }
  function drive(dt) {
    const c = car, both = holdL && holdR, want = both ? 0 : (holdR ? 1 : 0) - (holdL ? 1 : 0); c.steer += clamp(want - c.steer, -dt * (want ? 7 : 10), dt * (want ? 7 : 10)); c.turbo = Math.max(0, c.turbo - dt); c.bump = Math.max(0, c.bump - dt * 3);
    if (c.air) {                                                                                                   // Flug: Wurfbahn, etwas Lenken
      c.airT += dt; c.vel[1] -= G * dt; const w = c.steer * 0.45 * dt, cw = Math.cos(w), sw = Math.sin(w), vx = c.vel[0], vz = c.vel[2]; c.vel[0] = vx * cw - vz * sw; c.vel[2] = vx * sw + vz * cw; if (!want) { const q = at(c.s), pull = (-c.x * 0.5 - dot(c.vel, q.r)) * dt * 0.9; for (let k = 0; k < 3; k += 2) c.vel[k] += q.r[k] * pull; } for (let k = 0; k < 3; k++) c.p[k] += c.vel[k] * dt;
      let q = null; for (let i = 0; i < 4; i++) { q = at(c.s); let d = 0; for (let k = 0; k < 3; k++) d += (c.p[k] - q.p[k]) * q.f[k]; c.s = clamp(c.s + clamp(d, -6, 6), 0, LEN - 4); } q = at(c.s); const o = [c.p[0] - q.p[0], c.p[1] - q.p[1], c.p[2] - q.p[2]]; const h0 = c.h; c.h = dot(o, q.u); c.x = dot(o, q.r); const vn = dot(c.vel, q.u);
      const F = unit([c.vel[0], c.vel[1] * 0.75, c.vel[2]]), U = [c.u[0], c.u[1] + dt * 2.5, c.u[2]]; const m = dot(U, F); for (let k = 0; k < 3; k++) U[k] -= F[k] * m; unit(U); for (let k = 0; k < 3; k++) { c.f[k] = F[k]; c.u[k] = U[k]; } c.r[0] = F[1] * U[2] - F[2] * U[1]; c.r[1] = F[2] * U[0] - F[0] * U[2]; c.r[2] = F[0] * U[1] - F[1] * U[0];
      const kind = T.kind[q.i], wide = T.w[q.i] + (kind === SAND ? SHOULDER : 0.9), gr = ground(c.s); if (c.h <= gr.h && h0 > gr.h - 2.4 && vn <= 0.5 + c.v * Math.max(0, Math.sin(gr.k)) && solid(c.s, c.x) && Math.abs(c.x) < wide && q.u[1] > 0.2) { const vf = dot(c.vel, q.f), vr = dot(c.vel, q.r); c.v = Math.hypot(vf, vr) * (vn < -13 ? 0.94 : 1); c.psi = Math.atan2(vr, vf); c.air = false; c.h = gr.h; c.pitch = gr.k; if (c.airT > 0.25) { c.bump = clamp(-vn / 12, 0.25, 1); host.sfx(3); host.shake(0.12 + c.bump * 0.2); if (c.airT > 0.9) { say(L("Flug ", "Air ") + c.airT.toFixed(1) + " s", "#ffffff", 1); } } follow(); return; }
      if (c.p[1] < 0.3) return lost(true); if (c.h < -9 || c.airT > 5) return lost(false); return;
    }
    const i = clamp(c.s / DS | 0, 0, T.n - 2), kind = T.kind[i], lp = T.loop[i], q = at(c.s), w = T.w[i], kg = T.kg[i], kn = T.kn[i];
    // Tempo: Gas, Steigung, Lenkverlust, Sand, Turbo, Bremse
    c.sand = kind === SAND && Math.abs(c.x) > w + 0.4; const top = c.turbo > 0 ? 74 : VMAX; let a = c.v < top ? (c.turbo > 0 ? 34 : ACC * (1 - (c.v / VMAX) ** 2 * 0.82)) : -(c.v - top) * 0.75; a -= G * (q.f[1] + Math.sin(c.pitch)) * (lp ? 0.55 : 0.8); a -= Math.abs(c.steer) * c.v * 0.08; if (both) a = -38; if (c.sand && c.v > 17) a -= (c.v - 17) * 2.4 + 6; c.v = clamp(c.v + a * dt, both ? 8 : 5, 80);
    // Lenken: Haftgrenze bestimmt den kleinsten Radius; ein Teil der Kurve wird mitgelenkt
    const om = c.steer * Math.min(2.3, GRIP * (c.sand ? 0.75 : 1) / Math.max(12, c.v)), vs = c.v * Math.cos(c.psi) / Math.max(0.4, 1 - kg * c.x); c.psi += (om + kg * vs * (lp ? 1 : 0.42) - G * q.r[1] * 0.9 / Math.max(14, c.v) - kg * vs) * dt; if (lp) { c.psi += (-c.psi * 5 - c.x * 0.12) * dt; } else if (!want) c.psi -= c.psi * 1.5 * dt; c.psi = clamp(c.psi, -1.25, 1.25);
    c.slip += (c.steer * clamp(c.v / 60, 0, 1) * 0.2 - c.slip) * Math.min(1, dt * 7); c.s += vs * dt; c.x += c.v * Math.sin(c.psi) * dt; c.roll += c.v * dt;
    // Rand: Leitplanke bremst, Sand endet an den Dünen
    const edge = kind === SAND && w > TIGHT ? w + SHOULDER : w - 0.6; if (Math.abs(c.x) > edge) { const sg = Math.sign(c.x); c.x = sg * edge; if (c.psi * sg > 0) { const hard = Math.sin(Math.abs(c.psi)); if (hard > 0.06) { c.v *= 1 - Math.min(0.3, hard * 0.6); host.sfx(4); host.shake(Math.min(0.5, 0.15 + hard)); spark(c.x + sg * 0.6, 8); } c.psi = -c.psi * 0.25 - sg * 0.02; } else if (kind !== SAND || w <= TIGHT) c.v -= c.v * 0.25 * dt; }
    // Hindernisse und Turbofelder
    for (const o of things) { const ds = c.s - o.s; if (o.hit || Math.abs(ds) > 1.9 + o.hl || o.kind === LAVA && !lavaDown(o, time) || c.h > 2.6) continue; const ox = thingX(o, time), dx = c.x - ox; if (Math.abs(dx) > 0.95 + o.hw) continue; const sd = Math.sign(dx) || (ox > 0 ? -1 : 1); if (time - (o.last || -9) < 0.6) { if (o.kind !== CRAB) c.x = ox + sd * (0.96 + o.hw); continue; } o.last = time; c.bump = 1; host.sfx(o.kind === WHALE ? 9 : 4); host.shake(0.55); spark(c.x, 14); say(L("AUTSCH!", "OUCH!"), "#ff5d6c", 0.8);
      if (o.kind === CRAB) { o.hit = 0.001; o.vx = -sd; o.x0 = ox; c.v = Math.max(12, c.v * 0.55); } else { c.v = Math.max(11, c.v * (o.kind === WHALE ? 0.35 : Math.abs(dx) > o.hw * 0.6 ? 0.62 : 0.42)); c.x = ox + sd * (0.96 + o.hw); c.psi = sd * 0.12; } }
    for (const p of pads) if (c.s > p.s && c.s < p.s + 9 && Math.abs(c.x - p.x) < (p.wide ? 9 : 3.4) && time - p.used > 1) { p.used = time; c.turbo = 1.15; host.sfx(2); say("TURBO", "#ffe14a", 0.7); }
    { const gr = ground(c.s); c.h = gr.h; if (c.pitch > 0 && gr.k < 0) { lift(); return; } c.pitch = gr.k; } if (T.kind[Math.min(T.n - 1, i + 1)] === GAP || !solid(c.s, c.x) || c.v * c.v * kn + G * q.u[1] < (lp ? -3 : -7)) { lift(); return; } follow();
  }

  // Funken und Sand: kleine Dreiecke in der Welt
  const bits = []; for (let i = 0; i < 130; i++) bits.push({ t: 0, p: [0, 0, 0], v: [0, 0, 0], c: 0, z: 0.2 }); let bitI = 0;
  function bit(p, v, t, c, z) { const b = bits[bitI = (bitI + 1) % bits.length]; b.t = t; b.p[0] = p[0]; b.p[1] = p[1]; b.p[2] = p[2]; b.v[0] = v[0]; b.v[1] = v[1]; b.v[2] = v[2]; b.c = c; b.z = z; }
  const R1 = () => Math.random() - 0.5;
  function spark(x, n) { const q = at(car.s); for (let i = 0; i < n; i++) { const p = [0, 0, 0], v = [0, 0, 0]; for (let k = 0; k < 3; k++) { p[k] = q.p[k] + q.r[k] * x + q.u[k] * 0.6 + q.f[k] * R1() * 2; v[k] = q.f[k] * car.v * (0.5 + 0.4 * Math.random()) + R1() * 14 + q.u[k] * 5; } bit(p, v, 0.5 + Math.random() * 0.4, i & 1 ? 1 : 2, 0.22); } }

  /** Ereignisse hängen an der Entfernung des Autos: für alle gleich, wer schnell ist, erlebt sie früher */
  const volcano = { x: 0, y: 0, z: 0, on: 0 };
  function events(dt) {
    for (const o of things) { if (!o.lead) continue; if (!o.on && car.s > o.s - o.lead && car.s < o.s + 5) { o.on = time || 0.001; if (o.kind === WHALE) { host.sfx(9); } else if (!volcano.on) { volcano.on = time; host.sfx(10); host.shake(0.4); } else host.sfx(11); }
      if (o.kind === LAVA && o.on && !o.down && lavaDown(o, time)) { o.down = 1; const q = at(o.s); host.shake(clamp(0.6 - Math.abs(o.s - car.s) / 160, 0, 0.5)); if (Math.abs(o.s - car.s) < 160) host.sfx(4); for (let i = 0; i < 9; i++) bit([q.p[0] + q.r[0] * o.x, q.p[1] + 0.8, q.p[2] + q.r[2] * o.x], [R1() * 22, 6 + Math.random() * 10, R1() * 22], 0.8, i & 1 ? 2 : 5, 0.4); }
      if (o.kind === WHALE && o.on) { const x = thingX(o, time); for (const [k, e] of [["in", -13], ["out", 15]]) if (!o[k] && x > e) { o[k] = 1; const q = at(o.s); for (let i = 0; i < 22; i++) bit([q.p[0] + q.r[0] * e + R1() * 5, 0.8 + Math.random() * 3, q.p[2] + q.r[2] * e + R1() * 5], [R1() * 12, 8 + Math.random() * 12, R1() * 12], 1.1, i & 1 ? 0 : 6, 0.7); host.sfx(5); } } }
    if (car.s > brkS - 130 && car.s < brkS && !brkSaid) { brkSaid = true; host.sfx(10); }
    for (const q of tiles) if (q.crack) { if (q.t > 0) { const was = q.t; q.t += dt; if (was < 0.75 && q.t >= 0.75) host.sfx(3); } else if (car.s > q.s - 51 && car.s < q.s + TL + 30) q.t = 0.001; }
    if (bridge.t < 0 && car.s > bridge.s - 175 && car.s < bridge.s) { bridge.t = 0; host.sfx(12); } if (bridge.t >= 0) { bridge.t += dt; const k = clamp((bridge.t - 0.5) / 5.5, 0, 1); bridge.a = 0.5 * k * k * (3 - 2 * k); }
    for (const o of things) if (o.kind === WHALE && car.s > o.s - 210 && car.s < o.s && !(o.on && thingX(o, time) > 12) && Math.random() < 0.7) { const q = at(o.s), x = o.on ? thingX(o, time) + 1.6 : -19; bit([q.p[0] + q.r[0] * x, q.p[1] + (o.on ? 4.4 : -2), q.p[2] + q.r[2] * x], [R1() * 5, 13 + Math.random() * 5, R1() * 5], 0.9, i6 ^= 6, 0.5); }
    for (const q of tiles) if (q.t > 0 && q.t < 0.8 && Math.random() < 0.6) { const w = T.w[brkS / DS | 0], z = (q.r + Math.random()) * TL, x = (q.c - 1) * w * 2 / 3 + R1() * w * 0.6; bit([0, 1, 2].map(k => brkY.p[k] + brkY.f[k] * z + brkY.r[k] * x + (k === 1 ? 0.2 : 0)), [R1() * 5, 5 + Math.random() * 5, R1() * 5], 0.5, 3, 0.35); }
    // Vulkan spuckt Funken, solange man in der Nähe ist
    if (volcano.on && time - volcano.on < 14 && Math.random() < 0.5) bit([volcano.x + R1() * 8, volcano.y, volcano.z + R1() * 8], [R1() * 26, 26 + Math.random() * 22, R1() * 26], 2.4, Math.random() < 0.5 ? 2 : 5, 2.2);
  }
  let brkSaid = false, i6 = 0;
  /** Zurück auf die Straße: dort, wo man gefallen ist; hinter der Lücke oder auf der nächsten festen Platte */
  function rescue() {
    let s = clamp(car.s, START, FINISH - 20), i = s / DS | 0; while (T.kind[i] === GAP) i++; if (i !== (s / DS | 0)) s = i * DS + 6; if (T.loop[i]) { while (T.loop[i]) i--; s = i * DS - 60; placeCar(s, 56); return; }
    if (T.brk[i] === 2) s = bridge.s + bridge.L * 2 + 4; let x = 0; if (T.brk[i] === 1) { const r = clamp(Math.floor((s - brkS) / TL), 0, brkN - 1), w = T.w[i]; for (const c of [1, 0, 2]) if (!tiles[r * 3 + c].crack) x = (c - 1) * w * 2 / 3; }
    for (const o of things) if (Math.abs(o.s - s) < 16 && o.s >= s - 3 && o.kind !== WHALE && Math.abs(x - o.x) < o.hw + 1.6) x = o.x + (o.x > 0 ? -1 : 1) * (o.hw + 2.4);
    placeCar(s, 26, x);
  }

  function checkpoint() { const t = time; splitT.push(t); lastCp = cps[cpN]; cpN++; host.sfx(1); if (bestSplit && bestSplit[cpN - 1]) { delta = t - bestSplit[cpN - 1]; deltaT = 2.2; } else { deltaT = 0; say(L("CHECKPOINT ", "CHECKPOINT ") + cpN + "/" + cps.length, "#d9b8ff", 1.1); } }
  function update(dt) {
    noteT = Math.max(0, noteT - dt); deltaT = Math.max(0, deltaT - dt); for (const b of bits) if (b.t > 0) { b.t -= dt; b.v[1] -= 16 * dt; for (let k = 0; k < 3; k++) b.p[k] += b.v[k] * dt; } for (const o of things) if (o.hit) o.hit += dt; shown += dt;
    if (phase === READY) { const c0 = Math.ceil(count / 0.7); count -= dt; const c1 = Math.ceil(count / 0.7); if (count <= 0) { phase = RACE; host.sfx(7); say(L("LOS!", "GO!"), "#8dffb0", 0.9); } else if (c1 !== c0) host.sfx(6); setKeys(); camera(dt); return; }
    if (phase === DONE) { after += dt; press.clear(); holdL = holdR = false; car.steer = 0; car.x -= car.x * dt; car.psi -= car.psi * 4 * dt; if (!car.air) { car.v += (26 - car.v) * dt * 0.9; car.s = Math.min(LEN - 6, car.s + car.v * dt); follow(); } camera(dt); if (after > 2.4 && !sent) { sent = true; host.gameOver(); } return; }
    time += dt; if (time >= LIMIT) { phase = DONE; after = 0; result = 0; say(L("ZEIT UM!", "TIME UP!"), "#ff5d6c", 3); host.sfx(8); host.score = Math.floor(clamp((car.s - START) / (FINISH - START), 0, 1) * 1000); return; }
    if (phase === BACK) { crashT += dt; back -= dt; if (car.p[1] > -3) { car.vel[1] -= G * dt; for (let k = 0; k < 3; k++) car.p[k] += car.vel[k] * dt * 0.5; } if (back <= 0) { phase = RACE; rescue(); camSnap = true; host.sfx(6); } camera(dt); record(dt); return; }
    // feste Teilschritte: gleiche Fahrt bei jeder Bildrate
    events(dt); left += dt; while (left >= STEP) { left -= STEP; drive(STEP); if (phase !== RACE) break; }
    if (phase === RACE) { if (cpN < cps.length && car.s >= cps[cpN]) checkpoint(); if (car.s >= FINISH) finish(); }
    if (!car.air && (car.sand || Math.abs(car.slip) > 0.13 && car.v > 40) && Math.random() < 0.7) { const k = car.sand ? 3 : 4; bit([car.p[0] - car.f[0] * 1.7 + car.r[0] * R1() * 2, car.p[1] + 0.3, car.p[2] - car.f[2] * 1.7 + car.r[2] * R1() * 2], [car.f[0] * car.v * 0.4 + R1() * 4, 3 + Math.random() * 3, car.f[2] * car.v * 0.4 + R1() * 4], 0.5, k, car.sand ? 0.34 : 0.26); }
    host.score = Math.floor(clamp((car.s - START) / (FINISH - START), 0, 1) * 1000 * (phase === RACE || phase === BACK ? 1 : 0)) || host.score; record(dt); camera(dt);
  }
  const STEP = 1 / 120; let left = 0;
  function finish() {
    result = Math.round((time - Math.max(0, car.s - FINISH) / Math.max(10, car.v)) * 1000); phase = DONE; after = 0; const sc = FULL - result; host.score = sc; const m = MEDAL.findIndex(t => result <= t); host.sfx(8); const rec = !bestTime || result < bestTime; if (bestTime) { delta = (result - bestTime) / 1000; deltaT = 3; }
    if (rec) { bestTime = result; splitT.push(time); bestSplit = splitT.slice(); best = tape.slice(); save(); } medal = m; for (let i = 0; i < 5; i++) host.burst(host.w * (0.2 + 0.15 * i), 200, ["#ff8fa8", "#ffe14a", "#8dffd0", "#9fd8ff", "#d9b8ff"][i], 16);
  }
  // ---------- Geist der eigenen Bestzeit: 12 Lagen je Sekunde (s, x, Höhe, Winkel) ----------
  let tape = [], tapeT = 0, medal = -1; const HZ = 12, KEY = "joy_sunnyspeedway_1";
  function record() { while (tape.length / 4 <= time * HZ) tape.push(Math.round(car.s * 100), Math.round(car.x * 100), Math.round(car.h * 100), Math.round((car.psi + car.slip) * 100)); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ t: bestTime, s: bestSplit, g: best })); } catch (e) { } }
  function load() { if (bestTime) return; try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && j.t > 0 && Array.isArray(j.g)) { bestTime = j.t; bestSplit = j.s; best = j.g; } } catch (e) { } }
  const MEDAL = [75000, 77500, 83000, 95000];                    // Meister, Gold, Silber, Bronze (ms)

  function reset() {
    host = game.host; lang = host.lang || "de"; if (!T.n) buildTrack(); load(); if (host.best >= FULL - LIMIT * 1000 && (!bestTime || FULL - host.best < bestTime)) { bestTime = FULL - host.best; bestSplit = best = null; } phase = READY; count = 2.1; time = 0; after = 0; sent = false; lastCp = START; cpN = 0; back = 0; result = 0; deltaT = 0; noteT = 0; splitT = []; falls = 0; tape = []; medal = -1; left = 0; shown = 0; press.clear(); holdL = holdR = false;
    for (const o of things) { o.hit = 0; o.on = 0; o.last = -9; o.down = o.in = o.out = 0; } for (const q of tiles) q.t = 0; bridge.t = -1; bridge.a = 0; volcano.on = 0; brkSaid = false; for (const p of pads) p.used = -9; for (const b of bits) b.t = 0; placeCar(START - 6, 0); camSnap = true; camera(0.016);
  }
  function touchDown(id, x) { press.set(id, x); setKeys(); }
  function touchMove(id, x) { if (press.has(id)) { press.set(id, x); setKeys(); } }
  function touchUp(id) { press.delete(id); setKeys(); }

  // ---------- Kamera: hinter dem Auto, kippt im Looping mit ----------
  const cam = { p: [0, 5, 0], f: [0, 0, -1], u: [0, 1, 0], fov: 1.1 }; let camSnap = true;
  function camera(dt) {
    const c = car, q = c.air ? null : at(c.s), look = [0, 0, 0], up = [0, 0, 0]; for (let k = 0; k < 3; k++) { look[k] = q ? q.f[k] * 0.55 + c.f[k] * 0.45 : c.f[k]; up[k] = q ? (T.loop[q.i] ? q.u[k] : q.u[k] * 0.6 + (k === 1 ? 0.4 : 0)) : c.u[k]; }
    if (phase === BACK) { look[0] = cam.f[0]; look[1] = cam.f[1]; look[2] = cam.f[2]; up[0] = 0; up[1] = 1; up[2] = 0; }
    unit(look); const a = camSnap ? 1 : 1 - Math.exp(-dt * (q && T.loop[q.i] ? 13 : 7)); for (let k = 0; k < 3; k++) { cam.f[k] += (look[k] - cam.f[k]) * a; cam.u[k] += (up[k] - cam.u[k]) * a; } unit(cam.f); unit(cam.u);
    const back = 8.6 + c.v * 0.02, high = 3.5; for (let k = 0; k < 3; k++) { const to = c.p[k] - cam.f[k] * back + cam.u[k] * high; cam.p[k] = phase === BACK && !camSnap ? cam.p[k] : to; } if (cam.p[1] < 1.2) cam.p[1] = 1.2;
    const fov = 1.02 + clamp(c.v / 74, 0, 1.1) * 0.34; cam.fov += (fov - cam.fov) * (camSnap ? 1 : Math.min(1, dt * 4)); camSnap = false;
  }

  // ---------- Netzbau: Dreiecke mit fertig beleuchteten Eckenfarben ----------
  const SUN = unit([0.45, 0.8, 0.35]), rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], COL = {}, col = h => COL[h] || (COL[h] = rgb(h));
  let V = [], K = [];                                              // Lagen, Farben (4 je Ecke; vierter Wert: 0 fest, 100 Welle, 255 ohne Dunst)
  let seed = 4711; const rs = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function tri(a, b, c, h, flag, flat) {
    const C0 = typeof h === "string" ? col(h) : h, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, d = Math.abs((nx * SUN[0] + ny * SUN[1] + nz * SUN[2]) / l), g = flat || (flag === 255 ? 0.93 + 0.12 * d : 0.84 + 0.24 * d);
    for (const q of [a, b, c]) { V.push(q[0], q[1], q[2]); K.push(Math.min(255, C0[0] * g), Math.min(255, C0[1] * g), Math.min(255, C0[2] * (g * 0.9 + 0.1)), flag || 0); }
  }
  const quad = (a, b, c, d, h, flag, flat) => { tri(a, b, c, h, flag, flat); tri(a, c, d, h, flag, flat); };
  /** Körper aus 8 Ecken: unten 0–3, oben 4–7 */
  function hexa(p, side, top, flag) { quad(p[0], p[1], p[5], p[4], side, flag); quad(p[1], p[2], p[6], p[5], side, flag); quad(p[2], p[3], p[7], p[6], side, flag); quad(p[3], p[0], p[4], p[7], side, flag); quad(p[4], p[5], p[6], p[7], top || side, flag); }
  function box(x, y, z, w, h, d, side, top, k, flag) { k = k === undefined ? 1 : k; const a = w / 2, b = d / 2; hexa([[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b], [x - a * k, y + h, z - b * k], [x + a * k, y + h, z - b * k], [x + a * k, y + h, z + b * k], [x - a * k, y + h, z + b * k]], side, top, flag); }
  /** Kegelstumpf mit n Seiten */
  function cone(x, y, z, r0, r1, h, n, h1, h2, flag) { for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, A = [x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], B = [x + Math.cos(b) * r0, y, z + Math.sin(b) * r0], C = [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1], D = [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1], c = i & 1 && h2 ? h2 : h1; if (r1 > 0.01) { quad(A, B, C, D, c, flag); tri(D, C, [x, y + h, z], c, flag); } else tri(A, B, [x, y + h, z], c, flag); } }
  function ball(x, y, z, r, n, m, cols, flag, sy) { sy = sy || 1; const P = (i, j) => { const a = i / n * 2 * PI, b = (j / m - 0.5) * PI; return [x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(b) * r * sy, z + Math.sin(a) * Math.cos(b) * r]; }; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = cols[i % cols.length]; if (j === 0) tri(P(i, 0), P(i, 1), P(i + 1, 1), c, flag); else if (j === m - 1) tri(P(i, j), P(i + 1, j), P(i, m), c, flag); else quad(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), c, flag); } }
  function pack() { const n = V.length / 3, b = new ArrayBuffer(n * 16), f = new Float32Array(b), u = new Uint8Array(b); for (let i = 0; i < n; i++) { f[i * 4] = V[i * 3]; f[i * 4 + 1] = V[i * 3 + 1]; f[i * 4 + 2] = V[i * 3 + 2]; for (let k = 0; k < 4; k++) u[i * 16 + 12 + k] = K[i * 4 + k]; } V = []; K = []; return { b, n }; }

  /** Netz nach Feldern von 220 m sortiert: gezeichnet wird nur, was im Blickfeld liegt */
  function packCells() {
    const n = V.length / 9, m = new Map(); for (let i = 0; i < n; i++) { const o = i * 9, x = (V[o] + V[o + 3] + V[o + 6]) / 3, z = (V[o + 2] + V[o + 5] + V[o + 8]) / 3, k = K[i * 12 + 3] === 255 ? "w" + Math.floor(x / 500) + "," + Math.floor(z / 500) : Math.floor(x / 220) + "," + Math.floor(z / 220); let q = m.get(k); if (!q) m.set(k, q = { t: [], far: k[0] === "w", a: [1e9, 1e9, 1e9], b: [-1e9, -1e9, -1e9] }); q.t.push(i); for (let e = 0; e < 9; e++) { q.a[e % 3] = Math.min(q.a[e % 3], V[o + e]); q.b[e % 3] = Math.max(q.b[e % 3], V[o + e]); } }
    const V2 = [], K2 = [], cells = []; for (const q of m.values()) { const from = V2.length / 3; for (const i of q.t) { for (let e = 0; e < 9; e++) V2.push(V[i * 9 + e]); for (let e = 0; e < 12; e++) K2.push(K[i * 12 + e]); } cells.push({ from, n: q.t.length * 3, far: q.far, c: [0, 1, 2].map(k => (q.a[k] + q.b[k]) / 2), r: Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) / 2 }); }
    V = V2; K = K2; const o = pack(); o.cells = cells; return o;
  }
  const isle = [];
  /** Abstand zur Strecke und Geländehöhe (Sandinseln unter den Strandstücken, sonst Meeresboden) */
  const G0 = { d: 0, h: 0 };
  function land(x, z) {
    let near = 1e9, h = -5, cap = 1e9; for (let i = 0; i < T.n; i += 3) { const dx = x - T.p[i * 3], dz = z - T.p[i * 3 + 2], d = Math.sqrt(dx * dx + dz * dz); if (d < near) near = d; if (d > 95) continue; const y = T.p[i * 3 + 1]; if (T.kind[i] === SAND) { const k = clamp((d - 24) / 46, 0, 1), q = y - 0.7 - Math.abs(T.r[i * 3 + 1]) * 21 - k * k * (3 - 2 * k) * (y + 4.5); if (q > h) h = q; if (d < 24) cap = Math.min(cap, y - 0.6 - Math.abs(T.r[i * 3 + 1]) * 21); } else cap = Math.min(cap, y - 2.6 + Math.max(0, d - 17) * 0.35); }
    if (near > 28 && h > 0.5) h += (Math.sin(x * 0.11) + Math.sin(z * 0.13 + x * 0.05)) * 0.7; for (const q of isle) { const d = Math.hypot(x - q.x, z - q.z) / q.r; if (d < 1.4) { const k = Math.max(0, 1 - d / 1.4), e = -5 + k * k * (3 - 2 * k) * (q.h + 5) + Math.sin(x * 0.09 + q.x) * Math.cos(z * 0.08) * 2.4 * k; if (e > h) h = e; } } if (h > cap) h = cap; G0.d = near; G0.h = h; return h;
  }
  const add = (q, x, y, z) => [q.p[0] + q.r[0] * x + q.u[0] * y + q.f[0] * (z || 0), q.p[1] + q.r[1] * x + q.u[1] * y + q.f[1] * (z || 0), q.p[2] + q.r[2] * x + q.u[2] * y + q.f[2] * (z || 0)];
  const frame = () => ({ p: [0, 0, 0], f: [0, 0, 0], u: [0, 0, 0], r: [0, 0, 0], i: 0 });

  function road() {
    const A = frame(), B = frame(); for (let i = 0; i < T.n - 2;) {
      const k = T.kind[i], lp = T.loop[i]; if (k === GAP || T.brk[i]) { i++; continue; } const calm = !(i & 1) && Math.abs(T.kg[i]) + Math.abs(T.kn[i]) + Math.abs(T.kn[i + 1]) < 0.004 && T.kind[i + 1] === k && T.kind[i + 2] === k && !T.brk[i + 1] && !T.brk[i + 2] ? 2 : 1; at(i * DS, A); at((i + calm) * DS + 0.0001, B); if (T.kind[i + 1] === GAP) { i++; continue; }
      const w = T.w[i], band = i >> 1 & 1, v = T.w[Math.min(T.n - 1, i + calm)], st = (a, b, y, h) => { const P = (q, W, m) => add(q, m === 0 ? 0 : Math.abs(m) < 1 ? m : (W - w) * Math.sign(m) + m, y); quad(P(A, w, a), P(A, w, b), P(B, v, b), P(B, v, a), h); };
      st(-w + 0.75, w - 0.75, 0, lp ? (band ? "#7a6fb0" : "#857abb") : band ? "#5d6586" : "#68708f"); st(-w + 0.75, -w + 1.1, 0.03, "#ffffff"); st(w - 1.1, w - 0.75, 0.03, "#ffffff"); const kb = band ? "#ff5f73" : "#ffffff"; st(-w, -w + 0.75, 0.05, kb); st(w - 0.75, w, 0.05, kb); if ((i >> 2 & 1) && !(i & 2)) { st(-0.16, 0.16, 0.03, "#ffffff"); if (w > 8.5) for (const x of [-w * 0.42, w * 0.42]) quad(add(A, x - 0.12, 0.03), add(A, x + 0.12, 0.03), add(B, x + 0.12, 0.03), add(B, x - 0.12, 0.03), "#aab1cc"); }
      if (k === SAND) for (const s of [-1, 1]) { quad(add(A, s * w, -0.02), add(A, s * (w + SHOULDER + 1.5), -0.12), add(B, s * (v + SHOULDER + 1.5), -0.12), add(B, s * v, -0.02), band ? "#ffe6bd" : "#ffeccb"); quad(add(A, s * (w + SHOULDER + 1.5), -0.12), add(A, s * (w + SHOULDER + 7), -2.2), add(B, s * (v + SHOULDER + 7), -2.2), add(B, s * (v + SHOULDER + 1.5), -0.12), "#fbdcae"); }
      else { for (const s of [-1, 1]) { quad(add(A, s * w, 0.05), add(A, s * w, -1.1), add(B, s * v, -1.1), add(B, s * v, 0.05), "#ffc7d6"); if (!lp && !things.some(o => o.kind === WHALE && Math.abs(o.s - i * DS) < 9)) { const c = band ? "#ffffff" : "#5fd6d0"; quad(add(A, s * w, 0), add(A, s * (w + 0.05), 1), add(B, s * (v + 0.05), 1), add(B, s * v, 0), c); quad(add(A, s * (w + 0.05), 1), add(A, s * (w + 0.45), 1), add(B, s * (v + 0.45), 1), add(B, s * (v + 0.05), 1), c); quad(add(A, s * (w + 0.45), 1), add(A, s * (w + 0.45), -0.4), add(B, s * (v + 0.45), -0.4), add(B, s * (v + 0.45), 1), c); } } quad(add(A, -w, -1.1), add(A, w, -1.1), add(B, v, -1.1), add(B, -v, -1.1), lp ? "#ff9fbb" : "#eeb3c6"); }
      i += calm;
    }
    // Absprungkanten und Landekanten deutlich in Orange
    for (let i = 1; i < T.n; i++) if ((T.kind[i] === GAP) !== (T.kind[i - 1] === GAP)) { const s = (T.kind[i] === GAP ? i - 1 : i) * DS, a = at(s, A), w = T.w[i]; quad(add(a, -w, 0.08, -2.4), add(a, w, 0.08, -2.4), add(a, w, 0.08, T.kind[i] === GAP ? 0 : 0), add(a, -w, 0.08, 0), "#ff9d2e"); quad(add(a, -w, 0.05), add(a, w, 0.05), add(a, w, -3), add(a, -w, -3), "#ffb35c"); }
    // Turbofelder
    for (const p of pads) { const w = p.wide ? T.w[p.s / DS | 0] - 0.9 : 2.7; for (let j = 0; j < 4; j++) { at(p.s + j * 2.2, A); at(p.s + j * 2.2 + 2.1, B); quad(add(A, p.x - w, 0.07), add(A, p.x + w, 0.07), add(B, p.x + w, 0.07), add(B, p.x - w, 0.07), "#ffc21f"); for (const c of p.wide ? [-5, 0, 5] : [0]) { const X = p.x + c, M = (q, x, z) => add(q, X + x, 0.12, z); tri(M(A, -1.2, 0.2), M(A, 1.2, 0.2), M(A, 0, 1.7), "#ffffff"); } } }
    // Pfeiltafeln außen in den Kurven
    for (let s = 0, next = 0; s < FINISH; s += DS) { const i = s / DS, g = T.kg[i]; if (Math.abs(g) < 0.0105 || s < next || T.kind[i] === GAP) continue; next = s + 15; const sd = -Math.sign(g), a = at(s, A), x = sd * (T.w[i] + (T.kind[i] === SAND ? (T.w[i] > TIGHT ? SHOULDER + 0.6 : 5.5) : 0.9)), Y = T.kind[i] === SAND ? 0 : 0.9; const P = (dx, y) => add(a, x + dx, Y + y); quad(P(-1.7, 0.5), P(1.7, 0.5), P(1.7, 2.7), P(-1.7, 2.7), "#ffd23e", 0, 1); const d = -sd, Z = (dx, y) => add(a, x + dx * d, Y + y, -0.08); quad(Z(-0.9, 0.8), Z(-0.1, 0.8), Z(0.9, 1.6), Z(0.1, 1.6), "#3b3f5c", 0, 1); quad(Z(0.1, 1.6), Z(0.9, 1.6), Z(-0.1, 2.4), Z(-0.9, 2.4), "#3b3f5c", 0, 1); for (const e of [-1.2, 1.2]) quad(P(e - 0.1, -0.6), P(e + 0.1, -0.6), P(e + 0.1, 0.6), P(e - 0.1, 0.6), "#ffffff"); }
    // Tore: Start, Checkpoints, Ziel
    const gate = (s, c1, c2, check) => { const a = at(s, A), i = s / DS | 0, w = T.w[i] + (T.kind[i] === SAND ? 1.6 : 1.3), P = (x, y, z) => add(a, x, y, z), post = x => hexa([P(x - 0.45, -1.5, -0.45), P(x + 0.45, -1.5, -0.45), P(x + 0.45, -1.5, 0.45), P(x - 0.45, -1.5, 0.45), P(x - 0.45, 7.4, -0.45), P(x + 0.45, 7.4, -0.45), P(x + 0.45, 7.4, 0.45), P(x - 0.45, 7.4, 0.45)], c1); post(-w); post(w); const n = check ? 14 : 6; for (let k = 0; k < n; k++) for (let j = 0; j < 2; j++) { const x0 = -w + 2 * w * k / n, x1 = -w + 2 * w * (k + 1) / n, y0 = 6 + j * 0.9, y1 = y0 + 0.9; hexa([P(x0, y0, -0.3), P(x1, y0, -0.3), P(x1, y0, 0.3), P(x0, y0, 0.3), P(x0, y1, -0.3), P(x1, y1, -0.3), P(x1, y1, 0.3), P(x0, y1, 0.3)], (k + j) & 1 ? c1 : c2); } const m = check ? 12 : 1; for (let k = 0; k < m; k++) for (let j = 0; j < (check ? 2 : 1); j++) { const W1 = T.w[i] - 0.8, x0 = -W1 + 2 * W1 * k / m, x1 = -W1 + 2 * W1 * (k + 1) / m; quad(P(x0, 0.06, j * 1.1), P(x1, 0.06, j * 1.1), P(x1, 0.06, j * 1.1 + 1.1), P(x0, 0.06, j * 1.1 + 1.1), check ? (k + j) & 1 ? "#2f3350" : "#ffffff" : c1); } };
    gate(START, "#2f3350", "#ffffff", 1); gate(FINISH, "#2f3350", "#ffffff", 1); for (const s of cps) gate(s, "#a06bff", "#ffffff", 0);
    // Pfeiler unter dem Steg
    for (let i = 6; i < T.n; i += 11) { if (T.kind[i] !== RAIL || T.loop[i] || T.brk[i]) continue; const y = T.p[i * 3 + 1], x = T.p[i * 3], z = T.p[i * 3 + 2]; let ok = true; for (let j = 0; j < T.n && ok; j += 2) if (Math.abs(j - i) > 14 && T.p[j * 3 + 1] < y - 3 && Math.hypot(T.p[j * 3] - x, T.p[j * 3 + 2] - z) < T.w[i] * 0.66 + T.w[j] + 3) ok = false; if (!ok) continue; const a = at(i * DS, A); for (const s of [-1, 1]) { const p = add(a, s * T.w[i] * 0.66, -1); cone(p[0], -4, p[2], 0.8, 0.65, p[1] + 4, 6, "#fff1e6", "#f6dccf"); } }
    // Stützen des Loopings
    for (let i = 0; i < T.n; i++) if (T.loop[i] && Math.abs(T.u[i * 3 + 1]) < 0.09) { const a = at(i * DS, A); for (const s of [-1, 1]) { const p = add(a, s * (T.w[i] + 0.7), -0.8); cone(p[0], -4, p[2], 1.1, 0.8, p[1] + 4, 6, "#ff9fbb", "#ffc7d6"); } }
  }

  /** Fels mit unregelmäßigen Flächen */
  function rock(x, y, z, R, hell, tall) { const n = 7, m = 4, q = []; for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const a = (i + (j & 1) * 0.5) / n * 2 * PI, b = (j / m * 0.62 - 0.12) * PI, k = j === m ? 0.12 : 0.82 + rs() * 0.34; q.push([x + Math.cos(a) * Math.cos(b) * R * k, y + Math.sin(b) * R * (tall || 0.95) * (0.9 + rs() * 0.2), z + Math.sin(a) * Math.cos(b) * R * k]); } const c = hell ? ["#ffb98a", "#ffc79d", "#f7a877"] : ["#e9cdb8", "#dcc2d2", "#f0d9c4"]; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const A = q[j * n + i], B = q[j * n + (i + 1) % n], C = q[(j + 1) * n + i], D = q[(j + 1) * n + (i + 1) % n]; if (j & 1) { tri(A, B, D, c[(i + j) % 3]); tri(A, D, C, c[(i + j + 1) % 3]); } else { tri(A, B, C, c[(i + j) % 3]); tri(B, D, C, c[(i + j + 1) % 3]); } } }
  /** Alles, was fest auf oder über der Fahrbahn steht */
  function scenery() {
    const A = frame(), B = frame();
    for (const o of things) { const q = at(o.s, A), p = add(q, o.x, 0); const ring = (r, h, c1, c2) => { for (let k = 0; k < 10; k++) { const a = k * 0.6283, b = a + 0.6283, P = (t, y) => add(q, o.x + Math.cos(t) * r, y, Math.sin(t) * r); quad(P(a, 0), P(b, 0), P(b, h), P(a, h), k & 1 ? c1 : c2); tri(P(a, h), P(b, h), add(q, o.x, h), "#ffe9c4"); } };
      if (o.kind === ROCK) { ring(o.R + 0.35, 0.09, "#fff1dc", "#fff1dc"); rock(p[0], p[1] - 0.1, p[2], o.R * 1.05, 1, 1.15); rock(p[0] + o.R * 0.6, p[1] - 0.1, p[2] + o.R * 0.5, o.R * 0.45, 1); }
      if (o.kind === PALM) { ring(1.5, 0.7, "#ff5f73", "#ffffff"); palm(p[0], p[1] + 0.6, p[2], 1.35); }
      if (o.kind === COLUMN) { cone(p[0], p[1], p[2], 1.25, 1.25, 0.5, 8, "#ffffff"); for (let k = 0; k < 4; k++) cone(p[0], p[1] + 0.5 + k * 0.62, p[2], 0.95, 0.95, 0.62, 8, k & 1 ? "#ffffff" : "#ff4f66"); cone(p[0], p[1] + 2.9, p[2], 0.85, 0.85, 5.4, 8, "#fff6ec", "#ffe9da"); box(p[0], p[1] + 7.7, p[2], 2.4, 0.6, 2.4, "#ffffff"); } }
    // Hotel über der Straße
    { const a = at(hotel.s, A), w = T.w[hotel.s / DS | 0] + 3.2, l = hotel.len, bl = (x0, x1, y0, y1, z0, z1, c, t) => { const P = (x, y, z) => add(a, x, y, z); hexa([P(x0, y0, z0), P(x1, y0, z0), P(x1, y0, z1), P(x0, y0, z1), P(x0, y1, z0), P(x1, y1, z0), P(x1, y1, z1), P(x0, y1, z1)], c, t); }; bl(-w, w, 8.3, 9.3, 0, l, "#ffffff", "#ffffff"); const F = [["#ffc4d3", 0, 3.6], ["#ffd9b8", 1.8, 3.6], ["#c9e8f5", 3.6, 3.6]]; F.forEach(([c, m, h], k) => { const y = 9.3 + k * 4; bl(-w + m, w - m, y, y + h, m, l - m, c, "#fff4ea"); bl(-w + m - 0.5, w - m + 0.5, y + h, y + 4, m - 0.5, l - m + 0.5, "#ffffff", "#fff8f0"); for (const z of [m - 0.06, l - m + 0.06]) for (let i = 0; i < 6; i++) { const x = (-w + m) + (2 * (w - m)) * (i + 0.5) / 6; quad(add(a, x - 1, y + 0.7, z), add(a, x + 1, y + 0.7, z), add(a, x + 1, y + 2.9, z), add(a, x - 1, y + 2.9, z), "#6fb7d6"); } for (const s of [-1, 1]) for (let i = 0; i < 10; i++) { const z = m + 2 + (l - 2 * m - 4) * (i + 0.5) / 10, x = s * (w - m + 0.06); quad(add(a, x, y + 0.7, z - 1.4), add(a, x, y + 0.7, z + 1.4), add(a, x, y + 2.9, z + 1.4), add(a, x, y + 2.9, z - 1.4), "#6fb7d6"); } });
      for (const z of [2, l / 2, l - 2]) for (const s of [-1, 1]) { const p = add(a, s * (w - 0.8), -1); cone(p[0], -4, p[2], 1.2, 1, p[1] + 13.4, 7, "#ffffff", "#ffe9da"); } for (let i = 0; i < 5; i++) { const p = add(a, (i - 2) * 4.2, 21.3, l * 0.5); umbrella(p[0], p[1], p[2]); } bl(-7, 7, 9.6, 12.6, -0.7, -0.2, "#ff6b86", "#ff6b86"); bl(-6.4, 6.4, 10.1, 12.1, -0.95, -0.7, "#fff3c4", "#fff3c4"); for (let i = 0; i < 5; i++) { const p = add(a, (i - 2) * 2.4, 11.1, -1.15); ball(p[0], p[1], p[2], 0.5, 6, 4, ["#ff9d2e"]); } }
    // Engstellen am Strand: Felswände
    for (let i = 0; i < T.n; i += 4) if (T.kind[i] === SAND && T.w[i] <= TIGHT && !T.brk[i]) { const q = at(i * DS, A); for (const s of [-1, 1]) { const R = 2.3 + rs() * 1.6, p = add(q, s * (T.w[i] + R * 0.92 + 0.3), -0.4); rock(p[0], p[1], p[2], R, (i >> 2) & 1, 1.2 + rs() * 0.9); if (rs() < 0.5) { const e = add(q, s * (T.w[i] + 5.5), -0.8); rock(e[0], e[1], e[2], 2.6 + rs() * 2, 0, 1.5); } } }
    // Türme der Klappbrücke
    for (const s0 of [bridge.s, bridge.s + bridge.L * 2]) { const q = at(s0, A), w = T.w[s0 / DS | 0]; for (const s of [-1, 1]) { const p = add(q, s * (w + 2.6), 0); box(p[0], -4, p[2], 4.4, p[1] + 13, 4.4, "#fff1e6", "#ffffff", 0.92); box(p[0], p[1] + 9, p[2], 5, 1, 5, "#ff7f92", "#ff7f92"); cone(p[0], p[1] + 10, p[2], 3.2, 0, 3.4, 4, "#7fd8e8", "#9be4f0"); } }
    // Vulkan
    { const R = [[96, -5, "#c9b2c9"], [70, 14, "#b896b4"], [46, 36, "#a67c9f"], [27, 58, "#93688c"], [15, 74, "#ff8a3d"]], n = 14, P = (j, i) => { const a = i / n * 2 * PI, k = 1 + 0.13 * Math.sin(i * 2.7 + j * 1.9); return [volcano.x + Math.cos(a) * R[j][0] * k, R[j][1], volcano.z + Math.sin(a) * R[j][0] * k]; }; for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) { const i1 = (i + 1) % n, c = i % 4 === 1 ? j > 1 ? "#ff9d4d" : j === 1 ? "#ffb873" : R[j][2] : R[j][2]; quad(P(j, i), P(j, i1), P(j + 1, i1), P(j + 1, i), c); } for (let i = 0; i < n; i++) tri(P(4, i), P(4, (i + 1) % n), [volcano.x, 66, volcano.z], "#ffd23e", 0, 1); for (let k = 0; k < 6; k++) ball(volcano.x + (rs() - 0.5) * 14 + k * 5, 86 + k * 9, volcano.z + (rs() - 0.5) * 14, 7 + k * 2.6, 7, 4, ["#f3e6ee", "#e6d3e0"], 0, 0.8); }
  }

  function palm(x, y, z, s) { const b = rs() * 6.28, lean = 1.4 * s; let px = x, py = y - 0.4, pz = z; for (let k = 0; k < 4; k++) { const nx = x + Math.cos(b) * lean * ((k + 1) / 4) ** 2 * 1.6, nz = z + Math.sin(b) * lean * ((k + 1) / 4) ** 2 * 1.6, ny = y + (k + 1) * 1.9 * s, r0 = (0.42 - k * 0.05) * s, r1 = r0 * 0.8; const R = (cx, cy, cz, r, a) => [cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r]; for (let i = 0; i < 5; i++) { const a = i * 1.2566, c = a + 1.2566; quad(R(px, py, pz, r0, a), R(px, py, pz, r0, c), R(nx, ny, nz, r1, c), R(nx, ny, nz, r1, a), k & 1 ? "#d9a679" : "#c89268"); } px = nx; py = ny; pz = nz; }
    for (let i = 0; i < 7; i++) { const a = b + i * 0.8976 + rs() * 0.3, l = (3.1 + rs() * 0.7) * s, dx = Math.cos(a), dz = Math.sin(a), M = [px + dx * l * 0.55, py + 0.75 * s, pz + dz * l * 0.55], E = [px + dx * l, py - 0.9 * s, pz + dz * l], o = 0.55 * s, c = i & 1 ? "#5fc98b" : "#7bdb9f"; tri([px, py, pz], [M[0] - dz * o, M[1] - 0.15, M[2] + dx * o], M, c); tri([px, py, pz], M, [M[0] + dz * o, M[1] - 0.15, M[2] - dx * o], c); tri([M[0] - dz * o, M[1] - 0.15, M[2] + dx * o], E, M, c); tri(M, E, [M[0] + dz * o, M[1] - 0.15, M[2] - dx * o], c); } for (let i = 0; i < 3; i++) ball(px + Math.cos(i * 2.1) * 0.35 * s, py - 0.25 * s, pz + Math.sin(i * 2.1) * 0.35 * s, 0.24 * s, 5, 3, ["#a8714a"]); }
  const PAIR = [["#ff8fa8", "#ffffff"], ["#7fd8e8", "#ffffff"], ["#ffd36b", "#ffffff"], ["#b9a2f2", "#ffffff"], ["#8fe0b4", "#ffffff"]];
  function umbrella(x, y, z) { const c = PAIR[rs() * 5 | 0], a = rs() * 6.28; cone(x, y - 0.3, z, 0.08, 0.08, 2.9, 4, "#ffffff"); cone(x, y + 2.1, z, 2, 0, 1, 8, c[0], c[1]); const X = x + Math.cos(a) * 2.2, Z = z + Math.sin(a) * 2.2, u = Math.cos(a), v = Math.sin(a), q = PAIR[rs() * 5 | 0], R = (m, n) => [X + u * m - v * n, y + 0.12, Z + v * m + u * n]; quad(R(-0.6, -1.2), R(0.6, -1.2), R(0.6, 0), R(-0.6, 0), q[0]); quad(R(-0.6, 0), R(0.6, 0), R(0.6, 1.2), R(-0.6, 1.2), q[1]); }
  function hut(x, y, z) { const c = PAIR[rs() * 5 | 0][0]; box(x, y - 0.5, z, 4, 3.4, 4, c, c); for (let k = -1; k < 2; k++) box(x + k * 1.35, y - 0.45, z, 0.5, 3.2, 4.1, "#ffffff"); const P = (a, b, h) => [x + a, y + h, z + b]; quad(P(-2.5, -2.5, 2.8), P(-2.5, 2.5, 2.8), P(0, 2.5, 4.6), P(0, -2.5, 4.6), "#fff4e6"); quad(P(2.5, -2.5, 2.8), P(2.5, 2.5, 2.8), P(0, 2.5, 4.6), P(0, -2.5, 4.6), "#ffe3cf"); tri(P(-2.4, 2.1, 2.8), P(2.4, 2.1, 2.8), P(0, 2.1, 4.5), c); tri(P(-2.4, -2.1, 2.8), P(2.4, -2.1, 2.8), P(0, -2.1, 4.5), c); }
  function boat(x, z, s) { const c = PAIR[rs() * 5 | 0][0], a = rs() * 6.28, u = Math.cos(a), v = Math.sin(a), P = (m, y, n) => [x + (u * m - v * n) * s, y * s, z + (v * m + u * n) * s]; quad(P(-3, 0.9, -1), P(2, 0.9, -1), P(1.6, -0.4, -0.5), P(-2.4, -0.4, -0.5), "#ffffff"); quad(P(-3, 0.9, 1), P(2, 0.9, 1), P(1.6, -0.4, 0.5), P(-2.4, -0.4, 0.5), "#ffffff"); tri(P(2, 0.9, -1), P(3.8, 1.1, 0), P(1.6, -0.4, -0.5), "#ffffff"); tri(P(2, 0.9, 1), P(3.8, 1.1, 0), P(1.6, -0.4, 0.5), "#ffffff"); quad(P(-3, 0.9, -1), P(2, 0.9, -1), P(2, 0.9, 1), P(-3, 0.9, 1), "#f3d3ae"); tri(P(2, 0.9, -1), P(3.8, 1.1, 0), P(2, 0.9, 1), "#f3d3ae"); tri(P(0.4, 1.4, 0), P(0.4, 8.5, 0), P(-2.9, 1.6, 0.5), c); tri(P(0.6, 1.4, 0), P(0.6, 7.6, 0), P(3, 1.6, -0.4), "#ffffff"); quad(P(0.4, 0.9, 0), P(0.6, 0.9, 0), P(0.6, 8.8, 0), P(0.4, 8.8, 0), "#b98a66"); }
  function balloon(x, y, z, s) { const c = PAIR[rs() * 5 | 0]; ball(x, y, z, 7 * s, 10, 6, [c[0], c[1]], 0, 1.12); cone(x, y - 12 * s, z, 1.2 * s, 1.5 * s, 2 * s, 5, "#c89268"); for (let i = 0; i < 4; i++) { const a = i * 1.57; tri([x + Math.cos(a) * 1.3 * s, y - 10 * s, z + Math.sin(a) * 1.3 * s], [x + Math.cos(a) * 1.5 * s, y - 10 * s, z + Math.sin(a) * 1.5 * s], [x + Math.cos(a) * 3.4 * s, y - 6.6 * s, z + Math.sin(a) * 3.4 * s], "#ffffff"); } }
  function cloud(x, y, z, s) { for (let i = 0; i < 5; i++) ball(x + (i - 2) * 9 * s + rs() * 4, y + rs() * 3 * s, z + (rs() - 0.5) * 12 * s, (6 + rs() * 5 - Math.abs(i - 2)) * s, 7, 4, ["#ffffff", "#fff3f3", "#f6f0ff"], 255, 0.55); }

  function world() {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < T.n; i++) { x0 = Math.min(x0, T.p[i * 3]); x1 = Math.max(x1, T.p[i * 3]); z0 = Math.min(z0, T.p[i * 3 + 2]); z1 = Math.max(z1, T.p[i * 3 + 2]); }
    const far = (x, z) => { let m = 1e9; for (let i = 0; i < T.n; i += 6) m = Math.min(m, Math.hypot(x - T.p[i * 3], z - T.p[i * 3 + 2])); return m; };
    for (let k = 0; k < 400 && isle.length < 17; k++) { const x = x0 - 230 + rs() * (x1 - x0 + 460), z = z0 - 230 + rs() * (z1 - z0 + 460), r = 34 + rs() * 46; if (far(x, z) < r * 1.4 + 30 || Math.hypot(x - volcano.x, z - volcano.z) < r * 1.4 + 95 || isle.some(q => Math.hypot(q.x - x, q.z - z) < (q.r + r) * 1.15)) continue; isle.push({ x, z, r, h: 9 + rs() * 22 }); }
    road(); scenery();
    // Gelände: nur, wo es aus dem Wasser ragt
    const ST = 13, X0 = x0 - 330, Z0 = z0 - 330, nx = Math.ceil((x1 - x0 + 660) / ST), nz = Math.ceil((z1 - z0 + 660) / ST), hs = new Float32Array((nx + 1) * (nz + 1)), jx = new Float32Array(hs.length), jz = new Float32Array(hs.length); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const q = j * (nx + 1) + i; jx[q] = X0 + i * ST + (rs() - 0.5) * 5; jz[q] = Z0 + j * ST + (rs() - 0.5) * 5; hs[q] = land(jx[q], jz[q]); }
    const shade = h => h < 0.7 ? "#f4d8ab" : h < 5.5 ? "#ffe9c4" : h < 11 ? "#c6ecbd" : h < 17 ? "#a9dfb4" : "#dccff0", pt = q => [jx[q], hs[q], jz[q]]; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 2, d = a + nx + 1; for (const t of (i + j) & 1 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { const m = Math.max(hs[t[0]], hs[t[1]], hs[t[2]]); if (m > -0.6) tri(pt(t[0]), pt(t[1]), pt(t[2]), shade((hs[t[0]] + hs[t[1]] + hs[t[2]]) / 3)); } }
    // Meer: Dreiecke in leicht wechselndem Türkis, am Ufer heller
    const SE = 48, a0 = x0 - 1150, b0 = z0 - 1150, na = Math.ceil((x1 - x0 + 2300) / SE), nb = Math.ceil((z1 - z0 + 2300) / SE); for (let j = 0; j < nb; j++) for (let i = 0; i < na; i++) { const x = a0 + i * SE, z = b0 + j * SE, sh = land(x + SE / 2, z + SE / 2), k = clamp((sh + 5) / 5, 0, 1), P = (u, v) => [x + u * SE, 0, z + v * SE]; for (const t of [[P(0, 0), P(1, 0), P(1, 1)], [P(0, 0), P(1, 1), P(0, 1)]]) { const g = 0.97 + rs() * 0.06; tri(t[0], t[1], t[2], [(104 + 70 * k) * g, (208 + 30 * k) * g, (222 + 8 * k) * g], 100, 1); } }
    // Bewuchs und Strandleben
    let n = 0; for (let k = 0; k < 5000 && n < 210; k++) { const i = rs() * T.n | 0, sd = rs() < 0.5 ? -1 : 1, o = T.w[i] + 13.5 + rs() * rs() * 46, x = T.p[i * 3] + T.r[i * 3] * sd * o, z = T.p[i * 3 + 2] + T.r[i * 3 + 2] * sd * o; if (T.kind[i] !== SAND || T.loop[i]) continue; const h = land(x, z); if (h < 1.1 || G0.d < T.w[i] + 13) continue; n++; const v = rs(); if (v < 0.44) palm(x, h, z, 0.95 + rs() * 0.7); else if (v < 0.74) umbrella(x, h, z); else if (v < 0.79 && G0.d > 30) hut(x, h, z); else rock(x, h, z, 0.9 + rs() * 2); }
    for (const q of isle) { for (let k = 0; k < 7; k++) { const a = rs() * 6.28, d = rs() * q.r * 0.75, x = q.x + Math.cos(a) * d, z = q.z + Math.sin(a) * d, h = land(x, z); if (h > 1) palm(x, h, z, 1.3 + rs() * 0.9); } }
    { const q = isle.reduce((a, b) => far(b.x, b.z) < far(a.x, a.z) ? b : a, isle[0]), y = land(q.x, q.z) - 1; for (let k = 0; k < 5; k++) cone(q.x, y + k * 5, q.z, 3.4 - k * 0.32, 3.1 - k * 0.32, 5, 9, k & 1 ? "#ffffff" : "#ff7f92"); cone(q.x, y + 25, q.z, 2.4, 2.4, 2.6, 8, "#ffe48a"); cone(q.x, y + 27.6, q.z, 2.9, 0, 2.6, 8, "#ff7f92"); }
    for (let k = 0, m = 0; k < 300 && m < 26; k++) { const x = x0 - 160 + rs() * (x1 - x0 + 320), z = z0 - 160 + rs() * (z1 - z0 + 320); if (land(x, z) > -4 || G0.d < 34 || Math.hypot(x - volcano.x, z - volcano.z) < 110) continue; boat(x, z, 1.2 + rs() * 1.1); m++; }
    for (let k = 0; k < 9; k++) balloon(x0 - 100 + rs() * (x1 - x0 + 200), 48 + rs() * 50, z0 + rs() * (z1 - z0), 1 + rs() * 0.8); for (let k = 0; k < 22; k++) cloud(x0 - 700 + rs() * (x1 - x0 + 1400), 120 + rs() * 90, z0 - 700 + rs() * (z1 - z0 + 1400), 1.6 + rs() * 1.8);
    return packCells();
  }
  function sky() { const n = 16, ring = [[-0.25, "#ffe9dc"], [0.0, "#ffe9dc"], [0.1, "#ffe3d6"], [0.3, "#d5ecfb"], [0.62, "#a6dcff"], [1.57, "#86cdfb"]], P = (i, e) => { const a = i / n * 2 * PI; return [Math.cos(a) * Math.cos(e) * 700, Math.sin(e) * 700, Math.sin(a) * Math.cos(e) * 700]; }; for (let j = 0; j + 1 < ring.length; j++) for (let i = 0; i < n; i++) { const A = P(i, ring[j][0]), B = P(i + 1, ring[j][0]), C = P(i + 1, ring[j + 1][0]), D = P(i, ring[j + 1][0]), c = col(ring[j][1]), d = col(ring[j + 1][1]); for (const [p, q] of [[A, c], [B, c], [C, d], [A, c], [C, d], [D, d]]) { V.push(p[0], p[1], p[2]); K.push(q[0], q[1], q[2], 255); } }
    const a = Math.atan2(SUN[2], SUN[0]) - 2.2, e = 0.5, c0 = [Math.cos(a) * Math.cos(e) * 660, Math.sin(e) * 660, Math.sin(a) * Math.cos(e) * 660], r = [-Math.sin(a), 0, Math.cos(a)], u = [-Math.cos(a) * Math.sin(e), Math.cos(e), -Math.sin(a) * Math.sin(e)]; for (const [R, c] of [[72, "#fff3cf"], [48, "#ffe48a"]]) for (let i = 0; i < 12; i++) { const A = i / 12 * 2 * PI, B = (i + 1) / 12 * 2 * PI, M = t => [0, 1, 2].map(k => c0[k] * (R > 50 ? 1 : 0.99) + (r[k] * Math.cos(t) + u[k] * Math.sin(t)) * R); tri(c0.map(v => v * (R > 50 ? 1 : 0.99)), M(A), M(B), c, 255, 1); } return pack(); }

  // Auto (z nach vorn), Rad, Schatten, Hindernisse
  function carMesh(a, b, g) {
    hexa([[-0.95, 0.34, -2], [0.95, 0.34, -2], [0.86, 0.34, 2.05], [-0.86, 0.34, 2.05], [-0.92, 0.88, -1.95], [0.92, 0.88, -1.95], [0.74, 0.66, 1.9], [-0.74, 0.66, 1.9]], a, a); hexa([[-0.74, 0.8, -1.35], [0.74, 0.8, -1.35], [0.72, 0.74, 0.85], [-0.72, 0.74, 0.85], [-0.55, 1.36, -0.95], [0.55, 1.36, -0.95], [0.52, 1.34, 0.05], [-0.52, 1.34, 0.05]], g, b);
    quad([-0.26, 0.9, -1.9], [0.26, 0.9, -1.9], [0.22, 0.83, 0.86], [-0.22, 0.83, 0.86], b); quad([-0.22, 0.8, 0.86], [0.22, 0.8, 0.86], [0.2, 0.685, 1.88], [-0.2, 0.685, 1.88], b); quad([-0.24, 1.375, -0.95], [0.24, 1.375, -0.95], [0.22, 1.36, 0.05], [-0.22, 1.36, 0.05], a);
    box(-0.72, 0.85, -1.82, 0.1, 0.5, 0.3, g); box(0.72, 0.85, -1.82, 0.1, 0.5, 0.3, g); box(0, 1.32, -1.86, 1.95, 0.1, 0.55, a, a); for (const s of [-1, 1]) { box(s * 0.55, 0.5, 2, 0.34, 0.16, 0.1, "#fffbe0", "#fffbe0"); box(s * 0.62, 0.58, -2, 0.4, 0.16, 0.1, "#ff3b4e", "#ff3b4e"); box(s * 0.98, 0.28, 0, 0.14, 0.2, 2, b, b); } box(0, 0.24, 2.05, 1.7, 0.12, 0.4, g, g);
    return pack();
  }
  function wheelMesh() { const n = 8, R = 0.44, w = 0.18; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, b = (i + 1) / n * 2 * PI, P = (x, t, r) => [x, Math.sin(t) * r, Math.cos(t) * r]; quad(P(-w, a, R), P(-w, b, R), P(w, b, R), P(w, a, R), i & 1 ? "#3a3d55" : "#454966"); for (const x of [-w, w]) { quad(P(x, a, R), P(x, b, R), P(x, b, 0.24), P(x, a, 0.24), "#33364c"); tri(P(x, a, 0.24), P(x, b, 0.24), [x * 1.1, 0, 0], i & 1 ? "#ffffff" : "#d8def0"); } } return pack(); }
  function shadowMesh() { for (let i = 0; i < 10; i++) { const a = i * 0.6283, b = a + 0.6283; tri([0, 0, 0], [Math.cos(a) * 1.25, 0, Math.sin(a) * 2.4], [Math.cos(b) * 1.25, 0, Math.sin(b) * 2.4], "#2b2f55", 0, 1); } return pack(); }
  /** Straßenplatte der brüchigen Strecke, Mitte unten im Ursprung; c = Spalte, crack = mit Rissen */
  function tileMesh(c, crack) { const w = T.w[brkS / DS | 0], u = w * 2 / 3, l = TL / 2, x0 = -u / 2, x1 = u / 2, n = 6; for (let k = 0; k < n; k++) { const a = -l + k * TL / n, b = a + TL / n; quad([x0, 0, a], [x1, 0, a], [x1, 0, b], [x0, 0, b], crack ? (k & 1 ? "#a08d9f" : "#ab98a8") : k & 1 ? "#5d6586" : "#68708f"); }
    quad([x0, -1.1, -l], [x1, -1.1, -l], [x1, 0, -l], [x0, 0, -l], "#ffb35c"); quad([x0, -1.1, l], [x1, -1.1, l], [x1, 0, l], [x0, 0, l], "#ffb35c"); quad([x0, -1.1, -l], [x1, -1.1, -l], [x1, -1.1, l], [x0, -1.1, l], "#eeb3c6"); quad([x0, -1.1, -l], [x0, -1.1, l], [x0, 0, l], [x0, 0, -l], "#ffc7d6"); quad([x1, -1.1, -l], [x1, -1.1, l], [x1, 0, l], [x1, 0, -l], "#ffc7d6");
    if (c !== 1) { const s = c ? 1 : -1, e = s * u / 2; for (let k = 0; k < n; k++) { const a = -l + k * TL / n, b = a + TL / n; quad([e, 0, a], [e, 1, a], [e, 1, b], [e, 0, b], k & 1 ? "#ffffff" : "#5fd6d0"); quad([e, 1, a], [e + s * 0.45, 1, a], [e + s * 0.45, 1, b], [e, 1, b], k & 1 ? "#ffffff" : "#5fd6d0"); quad([e, 0.04, a], [e - s * 0.75, 0.04, a], [e - s * 0.75, 0.04, b], [e, 0.04, b], k & 1 ? "#ff5f73" : "#ffffff"); } }
    if (crack) { const Z = (x, z, a, len, wd) => { let px = x, pz = z; for (let k = 0; k < 5; k++) { const b = a + (rs() - 0.5) * 1.5, nx = clamp(px + Math.sin(b) * len, x0 + 0.1, x1 - 0.1), nz = clamp(pz + Math.cos(b) * len, -l + 0.1, l - 0.1), ox = Math.cos(b) * wd * (1 - k * 0.15), oz = -Math.sin(b) * wd * (1 - k * 0.15); quad([px - ox, 0.06, pz - oz], [px + ox, 0.06, pz + oz], [nx + ox * 0.7, 0.06, nz + oz * 0.7], [nx - ox * 0.7, 0.06, nz - oz * 0.7], "#231d33", 0, 1); px = nx; pz = nz; } }; for (let k = 0; k < 7; k++) Z(x0 + rs() * u, -l + (k + 0.5) * TL / 7, rs() * 6.28, 2.3, 0.22); Z(0, -l, 0, 5.4, 0.3); Z(-u * 0.3, 0, 1.4, 1.8, 0.26); } return pack(); }
  /** Brückenflügel: Gelenk im Ursprung, Länge nach vorn */
  function leafMesh() { const w = T.w[bridge.s / DS | 0], l = bridge.L, n = 8; for (let k = 0; k < n; k++) { const a = k * l / n, b = a + l / n, o = k & 1; quad([-w, 0, a], [w, 0, a], [w, 0, b], [-w, 0, b], o ? "#7f6fa8" : "#8b7bb3"); for (const s of [-1, 1]) { quad([s * w, 0.05, a], [s * (w - 0.75), 0.05, a], [s * (w - 0.75), 0.05, b], [s * w, 0.05, b], o ? "#ffffff" : "#ff5f73"); quad([s * w, 0, a], [s * w, 1, a], [s * w, 1, b], [s * w, 0, b], o ? "#ffffff" : "#ffd23e"); quad([s * w, 1, a], [s * (w + 0.4), 1, a], [s * (w + 0.4), 1, b], [s * w, 1, b], o ? "#ffffff" : "#ffd23e"); quad([s * w, -1.4, a], [s * w, 0, a], [s * w, 0, b], [s * w, -1.4, b], "#ff9fbb"); } } quad([-w, -1.4, 0], [w, -1.4, 0], [w, -1.4, l], [-w, -1.4, l], "#e58aa6"); quad([-w, -1.4, l], [w, -1.4, l], [w, 0, l], [-w, 0, l], "#ff9d2e"); quad([-w, 0.07, l - 2.2], [w, 0.07, l - 2.2], [w, 0.07, l], [-w, 0.07, l], "#ff9d2e"); return pack(); }
  function shipMesh() { const old = seed; seed = 91; boat(0, 0, 2.4); seed = old; const p = pack(); return p; }
  function markMesh() { for (let i = 0; i < 16; i++) { const a = i * 0.3927, b = a + 0.3927, P = (t, r) => [Math.cos(t) * r, 0, Math.sin(t) * r]; quad(P(a, 1), P(b, 1), P(b, 0.76), P(a, 0.76), "#ff3b30", 0, 1); if (i & 1) tri(P(a, 0.6), P(b, 0.6), [0, 0, 0], "#ff7a3d", 0, 1); } return pack(); }
  function lavaMesh() { const old = seed; seed = 37; rock(0, 0, 0, 1, 1, 1); for (let i = 0; i < K.length; i += 4) { const g = (K[i] + K[i + 1]) / 470, hot = (i / 12 | 0) % 4 === 0; K[i] = hot ? 255 : 92 * g + 20; K[i + 1] = hot ? 138 : 52 * g; K[i + 2] = hot ? 40 : 70 * g; } seed = old; return pack(); }
  /** Wal: Nase in Fahrtrichtung quer zur Straße (+x) */
  function whaleMesh() {
    const B = "#4f86d9", D = "#3f72c4", H = "#e8f4ff", R = [[-6.4, 0.35, 0.5, 1.6], [-4.6, 0.9, 1, 1.5], [-2, 1.9, 1.9, 1.9], [1, 2.4, 2.35, 2.1], [4, 2.25, 2.2, 2], [5.8, 1.6, 1.5, 1.7], [6.6, 0.6, 0.7, 1.5]], n = 10, P = (j, i) => { const a = i / n * 2 * PI, q = R[j]; return [q[0], Math.max(0.05, q[3] + Math.sin(a) * q[2]), Math.cos(a) * q[1]]; };
    for (let j = 0; j + 1 < R.length; j++) for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * 2 * PI; quad(P(j, i), P(j, i + 1), P(j + 1, i + 1), P(j + 1, i), Math.sin(a) < -0.25 ? H : i & 1 ? B : D); } for (let i = 0; i < n; i++) { tri(P(6, i), P(6, i + 1), [6.8, 1.5, 0], Math.sin((i + 0.5) / n * 6.28) < -0.25 ? H : B); tri(P(0, i), P(0, i + 1), [-6.6, 1.6, 0], D); }
    for (const s of [-1, 1]) { hexa([[-6.2, 1.5, 0], [-7.4, 1.7, s * 0.4], [-8.8, 2.5, s * 3], [-7.4, 2.4, s * 3.1], [-6.2, 1.8, 0], [-7.4, 2, s * 0.4], [-8.8, 2.7, s * 3], [-7.4, 2.7, s * 3.1]], D, B); hexa([[2.6, 1, s * 2], [1.2, 1, s * 2], [-0.6, 0.3, s * 4.3], [0.6, 0.3, s * 4.4], [2.6, 1.4, s * 2], [1.2, 1.4, s * 2], [-0.6, 0.5, s * 4.3], [0.6, 0.5, s * 4.4]], D, B); ball(4.9, 2.3, s * 1.86, 0.42, 7, 4, ["#ffffff"]); ball(5.1, 2.3, s * 2.12, 0.23, 6, 3, ["#1f2338"]); quad([3.4, 1.25, s * 2.2], [6, 1.45, s * 1.42], [6, 1.6, s * 1.45], [3.4, 1.42, s * 2.26], "#2c5294"); } box(1.6, 4.35, 0, 0.7, 0.2, 0.7, "#2c5294", "#2c5294"); return pack(); }
  function crabMesh() { const r = "#ff4a3d", d = "#d92f35"; hexa([[-1.1, 0.5, -0.7], [1.1, 0.5, -0.7], [1.1, 0.5, 0.7], [-1.1, 0.5, 0.7], [-0.8, 1.35, -0.5], [0.8, 1.35, -0.5], [0.8, 1.35, 0.5], [-0.8, 1.35, 0.5]], r, "#ff6b5c"); hexa([[-0.8, 0.2, -0.5], [0.8, 0.2, -0.5], [0.8, 0.2, 0.5], [-0.8, 0.2, 0.5], [-1.1, 0.5, -0.7], [1.1, 0.5, -0.7], [1.1, 0.5, 0.7], [-1.1, 0.5, 0.7]], d, d);
    for (const s of [-1, 1]) { box(s * 0.4, 1.3, 0.3 * -1, 0.14, 0.55, 0.14, r); ball(s * 0.4, 2, -0.3, 0.28, 6, 4, ["#ffffff"]); ball(s * 0.4, 2, -0.52, 0.14, 5, 3, ["#222438"]); for (let k = 0; k < 3; k++) { const z = -0.45 + k * 0.45; quad([s * 1, 0.7, z - 0.1], [s * 1, 0.7, z + 0.1], [s * 1.7, 0.95, z + 0.1], [s * 1.7, 0.95, z - 0.1], d); quad([s * 1.7, 0.95, z - 0.1], [s * 1.7, 0.95, z + 0.1], [s * 2, 0, z + 0.05], [s * 2, 0, z - 0.05], d); } hexa([[s * 1.2, 0.9, -1.5], [s * 2, 0.9, -1.5], [s * 2, 0.9, -0.7], [s * 1.2, 0.9, -0.7], [s * 1.3, 1.7, -1.7], [s * 1.55, 1.7, -1.7], [s * 1.9, 1.5, -0.8], [s * 1.3, 1.5, -0.8]], r, "#ff6b5c"); } return pack(); }

  // ---------- WebGL ----------
  let gl = null, glc = null, prog = null, loc = null, mesh = null, dyn = null, dynF = null, dynU = null, glBad = false, geo = null;
  const VS = "attribute vec3 p;attribute vec4 c;uniform mat4 m;uniform mat4 w;uniform vec3 e;uniform float t;uniform float g;varying vec3 v;void main(){vec4 q=w*vec4(p,1.0);float s=step(0.2,c.a)*step(c.a,0.6);q.y+=s*(sin(t*1.1+q.x*0.045+q.z*0.06)*0.28-0.3);float d=distance(q.xyz,e);float f=smoothstep(230.0,1000.0,d)*g*(c.a>0.9?0.3:1.0);vec3 k=c.rgb+s*0.055*sin(t*1.7+q.x*0.19+q.z*0.27);v=mix(k,vec3(1.0,0.914,0.863),f);gl_Position=m*q;}";
  const FS = "precision mediump float;varying vec3 v;uniform float a;void main(){gl_FragColor=vec4(v*a,a);}";
  function startGL(w, h) {
    try {
      glc = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(w, h) : typeof document !== "undefined" ? document.createElement("canvas") : null; if (!glc) { glBad = true; return; } glc.width = w; glc.height = h;
      gl = glc.getContext("webgl", { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: "high-performance" }); if (!gl) { glBad = true; return; }
      const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; }; prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(prog, 0, "p"); gl.bindAttribLocation(prog, 1, "c"); gl.linkProgram(prog); if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { gl = null; glBad = true; return; }
      gl.useProgram(prog); loc = {}; for (const k of ["m", "w", "e", "t", "g", "a"]) loc[k] = gl.getUniformLocation(prog, k);
      if (!geo) geo = { world: world(), sky: sky(), car: carMesh("#ffc21f", "#ffffff", "#2c3150"), ghost: carMesh("#ffffff", "#cfe9ff", "#9fc4e8"), wheel: wheelMesh(), shadow: shadowMesh(), crab: crabMesh(), whale: whaleMesh(), lava: lavaMesh(), mark: markMesh(), leaf: leafMesh(), ship: shipMesh(), t00: tileMesh(0, 0), t10: tileMesh(1, 0), t20: tileMesh(2, 0), t01: tileMesh(0, 1), t11: tileMesh(1, 1), t21: tileMesh(2, 1) };
      mesh = {}; for (const k in geo) { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, geo[k].b, gl.STATIC_DRAW); mesh[k] = { b, n: geo[k].n, cells: geo[k].cells }; }
      const n = bits.length * 3, ab = new ArrayBuffer(n * 16); dynF = new Float32Array(ab); dynU = new Uint8Array(ab); dyn = { b: gl.createBuffer(), n }; gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b); gl.bufferData(gl.ARRAY_BUFFER, dynU, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(0); gl.enableVertexAttribArray(1); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.disable(gl.CULL_FACE); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } catch (x) { gl = null; glBad = true; }
  }
  const MVP = new Float32Array(16), WM = new Float32Array(16), ONE = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  function view(asp, eye) {                                          // Projektion × Blick, spaltenweise
    const f = cam.f, r = unit([f[1] * cam.u[2] - f[2] * cam.u[1], f[2] * cam.u[0] - f[0] * cam.u[2], f[0] * cam.u[1] - f[1] * cam.u[0]]), u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]], k = 1 / Math.tan(cam.fov / 2), N = 0.9, Fa = 1900, A = -(Fa + N) / (Fa - N), B = -2 * Fa * N / (Fa - N); const tl = 0.03, V0 = [r, u, [-f[0], -f[1], -f[2]]], tr = V0.map(q => -(q[0] * eye[0] + q[1] * eye[1] + q[2] * eye[2]));
    for (let c = 0; c < 4; c++) { const X = c < 3 ? V0[0][c] : tr[0], Y = c < 3 ? V0[1][c] : tr[1], Z = c < 3 ? V0[2][c] : tr[2], w3 = -Z; MVP[c * 4] = X * k / asp; MVP[c * 4 + 1] = Y * k + tl * w3 * -1; MVP[c * 4 + 2] = Z * A + (c === 3 ? B : 0); MVP[c * 4 + 3] = w3; }
  }
  function draw(q, w, alpha) { gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12); gl.uniformMatrix4fv(loc.w, false, w); if (alpha !== undefined) { gl.enable(gl.BLEND); gl.uniform1f(loc.a, alpha); } gl.drawArrays(gl.TRIANGLES, 0, q.n); if (alpha !== undefined) { gl.disable(gl.BLEND); gl.uniform1f(loc.a, 1); } }
  let shownCells = 0, shownTris = 0;
  function drawWorld(asp) {
    const q = mesh.world, half = Math.atan(Math.tan(cam.fov / 2) * Math.hypot(1, asp)), sn = Math.sin(half), cs = Math.cos(half); gl.bindBuffer(gl.ARRAY_BUFFER, q.b); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0); gl.vertexAttribPointer(1, 4, gl.UNSIGNED_BYTE, true, 16, 12); gl.uniformMatrix4fv(loc.w, false, ONE); shownCells = shownTris = 0;
    for (const e of q.cells) { const x = e.c[0] - cam.p[0], y = e.c[1] - cam.p[1], z = e.c[2] - cam.p[2], d = Math.hypot(x, y, z); if (!e.far && d - e.r > 1050) continue; const a = x * cam.f[0] + y * cam.f[1] + z * cam.f[2]; if (d > e.r && Math.sqrt(Math.max(0, d * d - a * a)) * cs - a * sn > e.r) continue; gl.drawArrays(gl.TRIANGLES, e.from, e.n); shownCells++; shownTris += e.n / 3; }
  }
  function mat(r, u, f, p, s) { s = s || 1; WM[0] = r[0] * s; WM[1] = r[1] * s; WM[2] = r[2] * s; WM[4] = u[0] * s; WM[5] = u[1] * s; WM[6] = u[2] * s; WM[8] = f[0] * s; WM[9] = f[1] * s; WM[10] = f[2] * s; WM[12] = p[0]; WM[13] = p[1]; WM[14] = p[2]; WM[15] = 1; return WM; }
  const mix = (a, x, b, y) => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
  function drawCarAt(m, p, f, u, r, yaw, st, roll, alpha, lean, bump) {
    const c = Math.cos(yaw), s = Math.sin(yaw), F1 = mix(f, c, r, s), R1a = mix(r, c, f, -s), U2 = mix(u, Math.cos(lean), R1a, Math.sin(lean)), R2 = mix(R1a, Math.cos(lean), u, -Math.sin(lean)), P = [p[0] - u[0] * bump * 0.22, p[1] - u[1] * bump * 0.22, p[2] - u[2] * bump * 0.22]; draw(m, mat(R2, U2, F1, P), alpha);
    if (alpha !== undefined && alpha < 0.5) return; for (const [x, z, front] of [[-0.95, 1.28, 1], [0.95, 1.28, 1], [-0.97, -1.3, 0], [0.97, -1.3, 0]]) { const a = front ? st * 0.42 : 0, F = mix(F1, Math.cos(a), R1a, Math.sin(a)), R = mix(R1a, Math.cos(a), F1, -Math.sin(a)), t = roll / 0.44, F2 = mix(F, Math.cos(t), u, -Math.sin(t)), U3 = mix(u, Math.cos(t), F, Math.sin(t)); draw(mesh.wheel, mat(R, U3, F2, [0, 1, 2].map(k => p[k] + R1a[k] * x + F1[k] * z + u[k] * 0.44)), alpha); }
  }
  const FA = frame(), SPIN = [0, 0, 0];
  const BITC = [[255, 255, 255], [255, 226, 110], [255, 120, 90], [255, 236, 203], [255, 255, 255], [255, 128, 40], [190, 240, 250]];
  function scene(w, h) {
    gl.viewport(0, 0, w, h); gl.clearColor(1, 0.914, 0.863, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.uniform1f(loc.a, 1); gl.uniform1f(loc.t, shown); gl.uniform3f(loc.e, cam.p[0], cam.p[1], cam.p[2]);
    view(w / h, [0, 0, 0]); gl.uniformMatrix4fv(loc.m, false, MVP); gl.uniform1f(loc.g, 0); gl.depthMask(false); gl.disable(gl.DEPTH_TEST); draw(mesh.sky, ONE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); view(w / h, cam.p); gl.uniformMatrix4fv(loc.m, false, MVP); gl.uniform1f(loc.g, 1); drawWorld(w / h);
    for (const o of things) { if (o.kind < CRAB || Math.abs(o.s - car.s) > 420 || o.hit > 1.6) continue; const q = at(o.s, FA), x = o.hit ? o.x0 + o.vx * o.hit * 16 : thingX(o, time);
      if (o.kind === CRAB) { const y = o.hit ? 13 * o.hit - 15 * o.hit * o.hit : 0, z = o.hit ? o.hit * 26 : 0, t = o.hit ? o.hit * 9 : Math.sin(time * 16) * 0.09, p = add(q, x, 0.02 + y, z); if (!o.hit) draw(mesh.shadow, mat(mix(q.r, 1.5, q.r, 0), q.u, mix(q.f, 0.62, q.f, 0), add(q, x, 0.09)), 0.25); draw(mesh.crab, mat(mix(q.r, Math.cos(t), q.u, Math.sin(t)), mix(q.u, Math.cos(t), q.r, -Math.sin(t)), q.f, p, 1.2)); }
      else if (o.kind === WHALE) { if (!o.on || x > 40) continue; const e = Math.max(0, Math.abs(x) - 11), y = -e * e * 0.055 + Math.abs(Math.sin(time * 7)) * 0.12, t = (x < 0 ? 1 : -1) * Math.min(0.75, e * 0.07) + Math.sin(time * 7) * 0.03; if (e < 5) draw(mesh.shadow, mat(mix(q.r, 6, q.r, 0), q.u, mix(q.f, 1.15, q.f, 0), add(q, x, 0.1)), 0.28); draw(mesh.whale, mat(mix(q.r, Math.cos(t), q.u, Math.sin(t)), mix(q.u, Math.cos(t), q.r, -Math.sin(t)), q.f, add(q, x, y))); }
      else if (o.on) { const k = (time - o.on) / 1.5, p = add(q, o.x, 0.3); if (k < 1) { const b = 0.75 + 0.25 * Math.sin(time * 22); draw(mesh.mark, mat(q.r, q.u, q.f, add(q, o.x, 0.12), (o.R + 1.1) * (1.35 - 0.35 * k)), b); const h = 1 - k, P = [p[0] + (volcano.x - p[0]) * h * 0.8, p[1] + (volcano.y - p[1]) * h * 0.55 + Math.sin(k * PI) * 34, p[2] + (volcano.z - p[2]) * h * 0.8], t = time * 6; draw(mesh.lava, mat(mix(q.r, Math.cos(t), q.f, Math.sin(t)), q.u, mix(q.f, Math.cos(t), q.r, -Math.sin(t)), P, o.R * 1.1)); } else { draw(mesh.shadow, mat(mix(q.r, o.R * 1.5, q.r, 0), q.u, mix(q.f, o.R * 0.8, q.f, 0), add(q, o.x, 0.1)), 0.5); draw(mesh.lava, mat(q.r, q.u, q.f, p, o.R * 1.1)); } } }
    // Brüchige Platten: wackeln, dann stürzen sie ab
    if (Math.abs(car.s - brkS - brkN * TL / 2) < 560) for (const o of tiles) { if (o.t > 3) continue; const u = T.w[brkS / DS | 0] * 2 / 3, d = (o.r + 0.5) * TL, f = Math.max(0, o.t - 0.75), sh = o.t > 0 && !f ? Math.sin(time * 60 + o.c * 2 + o.r) * 0.09 * (0.5 + o.t) : 0, y = sh - f * f * 13, a = f * (o.c - 1 || (o.r & 1 ? 0.5 : -0.5)) * 0.8, x = (o.c - 1) * u, p = [0, 1, 2].map(k => brkY.p[k] + brkY.f[k] * (d - 2) + brkY.r[k] * x + brkY.u[k] * y); draw(mesh["t" + o.c + (o.crack ? 1 : 0)], mat(mix(brkY.r, Math.cos(a), brkY.u, -Math.sin(a)), mix(brkY.u, Math.cos(a), brkY.r, Math.sin(a)), mix(brkY.f, Math.cos(f * 0.5), brkY.u, -Math.sin(f * 0.5)), p)); }
    // Klappbrücke und Segler
    if (Math.abs(car.s - bridge.s) < 620) { if (bridge.t >= 0 && (bridge.t * 3 | 0) % 2 === 0) { const q0 = at(bridge.s, FA), w0 = T.w[bridge.s / DS | 0]; for (const sd of [-1, 1]) for (const y of [4.5, 7]) draw(mesh.mark, mat(q0.r, q0.f, q0.u, add(q0, sd * (w0 + 1.7), y, -2.4), 0.95)); } const c = Math.cos(bridge.a), s = Math.sin(bridge.a); let q = at(bridge.s + 0.01, FA); draw(mesh.leaf, mat(q.r, mix(q.u, c, q.f, -s), mix(q.f, c, q.u, s), q.p)); q = at(bridge.s + bridge.L * 2, FA); const b = mix(q.f, -1, q.f, 0); draw(mesh.leaf, mat(mix(q.r, -1, q.r, 0), mix(q.u, c, b, -s), mix(b, c, q.u, s), q.p)); q = at(bridge.s + bridge.L, FA); const x = -95 + Math.max(0, bridge.t) * 13; if (x < 200) { const p = add(q, x, 0); p[1] = 0; draw(mesh.ship, mat(q.f, [0, 1, 0], mix(q.r, 1, q.r, 0), p)); } }
    // Schatten auf der Bahn, Auto, Geist
    { const q = at(car.s, FA); if (solid(car.s, car.x) && T.brk[q.i] !== 2 && car.h > -1 && phase !== BACK) { const e = add(q, car.x, 0.1), k = clamp(1 - car.h * 0.05, 0.4, 1), c = Math.cos(car.psi), s = Math.sin(car.psi); draw(mesh.shadow, mat(mix(q.r, c * k, q.f, -s * k), q.u, mix(q.f, c * k, q.r, s * k), e), 0.36 * k); } }
    drawCarAt(mesh.car, car.p, car.f, car.u, car.r, car.slip * 1.5, car.steer, car.roll, undefined, -car.steer * Math.min(1, car.v / 40) * 0.07, car.bump);
    if (dynBits()) { gl.bindBuffer(gl.ARRAY_BUFFER, dyn.b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, dynU); draw(dyn, ONE); }
    if (best && phase !== READY) { const i = time * HZ, k = i | 0; if ((k + 1) * 4 + 3 < best.length) { const t = i - k, g = j => (best[k * 4 + j] + (best[k * 4 + 4 + j] - best[k * 4 + j]) * t) / 100, s = g(0), q = at(s, FA), p = add(q, g(1), g(2)), near = Math.hypot(p[0] - cam.p[0], p[1] - cam.p[1], p[2] - cam.p[2]); if (near > 5) drawCarAt(mesh.ghost, p, q.f, q.u, q.r, g(3), 0, 0, near < 12 ? 0.22 : 0.42, 0, 0); } }
  }
  function dynBits() { let any = false; for (let i = 0; i < bits.length; i++) { const b = bits[i], z = b.t > 0 ? b.z * Math.min(1, b.t * 4) : 0; if (z) any = true; for (let k = 0; k < 3; k++) { const a = b.t * 9 + k * 2.094, o = i * 3 + k; dynF[o * 4] = b.p[0] + Math.cos(a) * z; dynF[o * 4 + 1] = b.p[1] + Math.sin(a) * z; dynF[o * 4 + 2] = b.p[2] + Math.sin(a * 1.3) * z; const c = BITC[b.c], u = o * 16 + 12; dynU[u] = c[0]; dynU[u + 1] = c[1]; dynU[u + 2] = c[2]; dynU[u + 3] = 0; } } return any; }

  // ---------- Bild und Anzeigen ----------
  const FO = {}; const font = n => FO[n] || (FO[n] = "bold " + n + "px sans-serif"), INK = "#2c3150";
  function text(x, s, X, Y, z, c, align, edge) { x.font = font(z); x.textAlign = align || "center"; if (edge !== null) { x.lineJoin = "round"; x.lineWidth = z * 0.2; x.strokeStyle = edge || INK; x.strokeText(s, X, Y); } x.fillStyle = c; x.fillText(s, X, Y); }
  const clock = ms => { const s = Math.max(0, ms) / 1000, m = s / 60 | 0, r = (Math.floor(s * 100 + 1e-6) / 100 - m * 60); return m + ":" + (r < 10 ? "0" : "") + r.toFixed(2); };
  function rr(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
  const MC = ["#6ff0c4", "#ffd23e", "#dfe6f2", "#e2a06a"], MN = [["MEISTER", "MASTER"], ["GOLD", "GOLD"], ["SILBER", "SILVER"], ["BRONZE", "BRONZE"]];
  function medalIcon(x, X, Y, r, k) { x.fillStyle = "#ff6b86"; x.beginPath(); x.moveTo(X - r * 0.7, Y - r * 1.9); x.lineTo(X + r * 0.7, Y - r * 1.9); x.lineTo(X + r * 0.3, Y - r * 0.6); x.lineTo(X - r * 0.3, Y - r * 0.6); x.closePath(); x.fill(); x.fillStyle = INK; x.beginPath(); x.arc(X, Y, r * 1.14, 0, 6.2832); x.fill(); x.fillStyle = MC[k]; x.beginPath(); x.arc(X, Y, r, 0, 6.2832); x.fill(); x.fillStyle = "rgba(255,255,255,0.55)"; x.beginPath(); x.arc(X - r * 0.25, Y - r * 0.25, r * 0.4, 0, 6.2832); x.fill(); }
  function hud(x) {
    if (sent) return; const W = host.w, H = host.h, done = phase === DONE && result > 0;
    if (car.turbo > 0 && phase === RACE) { x.strokeStyle = "#ffffff"; x.lineWidth = 4; x.globalAlpha = 0.4 * Math.min(1, car.turbo * 2); x.beginPath(); for (let i = 0; i < 26; i++) { const a = i * 2.39996 + Math.floor(shown * 24) * 0.7, r0 = 430 + (i * 53 + Math.floor(shown * 24) * 91) % 260, c = Math.cos(a), s = Math.sin(a); x.moveTo(W / 2 + c * r0 * 1.5, H / 2 + s * r0 * 0.8); x.lineTo(W / 2 + c * (r0 + 190) * 1.5, H / 2 + s * (r0 + 190) * 0.8); } x.stroke(); x.globalAlpha = 1; }
    // Zeit oben, darunter der Abstand zur Bestzeit
    if (!done) { x.fillStyle = "rgba(44,49,80,0.78)"; rr(x, W / 2 - 150, 16, 300, 76, 24); x.fill(); text(x, clock(time * 1000), W / 2, 75, 60, "#ffffff", "center", null); }
    if (deltaT > 0 && !done) { const s = (delta <= 0 ? "−" : "+") + Math.abs(delta).toFixed(2); x.fillStyle = delta <= 0 ? "#19b978" : "#f0465a"; rr(x, W / 2 - 92, 102, 184, 50, 16); x.fill(); text(x, s, W / 2, 140, 38, "#ffffff", "center", null); }
    // links: Bestzeit und nächste Medaille
    if (!done) { x.fillStyle = "rgba(44,49,80,0.62)"; rr(x, 24, 58, 262, bestTime ? 88 : 50, 18); x.fill(); let y = 92; if (bestTime) { text(x, L("Best ", "Best ") + clock(bestTime), 44, y, 28, "#ffffff", "left", null); y += 40; } let k = 3; while (k > 0 && bestTime && bestTime <= MEDAL[k]) k--; medalIcon(x, 56, y - 8, 12, k); text(x, clock(MEDAL[k]), 80, y, 28, MC[k], "left", null); }
    // rechts unten: Tempo; unten Mitte: Streckenverlauf
    if (phase !== DONE) { const v = Math.round(car.v * 4.2); text(x, String(v), W - 118, H - 36, 74, car.turbo > 0 ? "#ffe14a" : "#ffffff", "right"); text(x, "km/h", W - 108, H - 38, 30, "#ffffff", "left"); const l = W / 2 - 300, w = 600, y = H - 34, f = s => l + w * clamp((s - START) / (FINISH - START), 0, 1); x.fillStyle = "rgba(44,49,80,0.7)"; rr(x, l - 12, y - 11, w + 24, 22, 11); x.fill(); x.fillStyle = "#6fe0d2"; rr(x, l - 5, y - 5, Math.max(10, f(car.s) - l + 5), 10, 5); x.fill(); for (let i = 0; i < cps.length; i++) { x.fillStyle = i < cpN ? "#c49bff" : "#ffffff"; x.beginPath(); x.arc(f(cps[i]), y, 6, 0, 6.2832); x.fill(); } if (best && phase !== READY) { const k = Math.min(best.length - 4, (time * HZ | 0) * 4); x.fillStyle = "#ffffff"; x.beginPath(); x.arc(f(best[k] / 100), y, 9, 0, 6.2832); x.fill(); } x.fillStyle = INK; x.beginPath(); x.arc(f(car.s), y, 14, 0, 6.2832); x.fill(); x.fillStyle = "#ffc21f"; x.beginPath(); x.arc(f(car.s), y, 10.5, 0, 6.2832); x.fill(); }
    // Lenkflächen
    if (phase !== DONE) for (const s of [-1, 1]) { const on = s < 0 ? holdL : holdR, X = s < 0 ? 92 : W - 92, Y = H * 0.6; x.globalAlpha = on ? 0.95 : phase === READY || time < 4 ? 0.6 + 0.25 * Math.sin(shown * 6) : 0.24; x.lineCap = x.lineJoin = "round"; for (const [w, c] of [[30, INK], [18, on ? "#ffe14a" : "#ffffff"]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(X - s * 18, Y - 38); x.lineTo(X + s * 18, Y); x.lineTo(X - s * 18, Y + 38); x.stroke(); } x.globalAlpha = 1; }
    if (phase === READY) { const n = Math.min(3, Math.ceil(count / 0.7)), k = 1 - (count / 0.7 - Math.floor(count / 0.7 - 1e-6)); text(x, String(n), W / 2, H * 0.47, 210 - 60 * k | 0, "#ffe14a"); text(x, L("links / rechts drücken: lenken   ·   beide: bremsen", "press left / right: steer   ·   both: brake"), W / 2, H * 0.62, 34, "#ffffff"); }
    if (noteT > 0 && !done) { x.globalAlpha = Math.min(1, noteT * 4); text(x, note, W / 2, H * 0.36, note.length > 13 ? 58 : 80, noteC); x.globalAlpha = 1; }
    if (done) { x.fillStyle = "rgba(44,49,80,0.8)"; rr(x, W / 2 - 330, 150, 660, 330, 34); x.fill(); text(x, L("ZIEL!", "FINISH!"), W / 2, 216, 50, "#8dffd0", "center", null); text(x, clock(result), W / 2, 330, 116, "#ffffff", "center", null); if (deltaT > 0 || delta) text(x, (delta <= 0 ? L("Neue Bestzeit  −", "New best  −") : "+") + Math.abs(delta).toFixed(2), W / 2, 384, 38, delta <= 0 ? "#6dffb4" : "#ff97a3", "center", null); if (medal >= 0) { medalIcon(x, W / 2 - 120, 440, 22, medal); text(x, L(MN[medal][0], MN[medal][1]), W / 2 - 80, 454, 42, MC[medal], "left", null); } else text(x, L("Bronze ab ", "Bronze at ") + clock(MEDAL[3]), W / 2, 450, 34, MC[3], "center", null); }
  }
  function render(x) {
    const W = host.w, H = host.h, q = host.quality === undefined ? 2 : host.quality, k = [0.5, 0.75, 1][q], real = x.canvas && x.canvas.width ? Math.min(1600, Math.max(960, x.canvas.width)) : 1600, w = Math.round(real * k / 2) * 2, h = Math.round(w * H / W / 2) * 2;
    if (gl && gl.isContextLost()) { gl = null; glc = null; } if (!gl && !glBad) startGL(w, h);
    if (gl) { if (glc.width !== w || glc.height !== h) { glc.width = w; glc.height = h; } scene(w, h); x.drawImage(glc, 0, 0, W, H); } else { x.fillStyle = "#a6dcff"; x.fillRect(0, 0, W, H * 0.55); x.fillStyle = "#68d0de"; x.fillRect(0, H * 0.55, W, H * 0.2); x.fillStyle = "#ffe9c4"; x.fillRect(0, H * 0.75, W, H * 0.25); }
    hud(x);
  }
  const intensity = () => phase === RACE ? clamp(0.25 + car.v / 74 * 0.6 + (car.turbo > 0 ? 0.15 : 0), 0, 1) : 0.15;

  // Eigene Musik: Surf-Gitarre in E-Dur, 16 Takte
  const song = {
    bpm: 138, bpmMax: 158, root: 52, scale: Scales.MIXOLYDIAN, progression: [0, 0, 3, 0, 6, 3, 0, 4, 0, 0, 3, 3, 6, 6, 4, 4],
    leadWave: Wave.SAW, bassWave: Wave.TRI, arpWave: Wave.PULSE25, drums: Drums.ROCK, bassStyle: BassStyle.ROOT8, swing: 0, density: 0.55, leadOctave: 1, echo: 0.28, vibrato: 0.35, seed: 77,
    tune: {
      lead: `
        e5 . e5 g#5 . b5 . g#5 a5 . g#5 . e5 . - . |
        e5 . e5 g#5 . b5 . e6 d6 . b5 . g#5 . - . |
        a5 . a5 c#6 . e6 . c#6 d6 . c#6 . a5 . - . |
        g#5 . a5 . b5 . . . e5 . . . - . b4 . |
        d5 . d5 f#5 . a5 . f#5 d6 . a5 . f#5 . - . |
        c#5 . c#5 e5 . a5 . e5 c#6 . a5 . e5 . - . |
        e5 e5 g#5 g#5 b5 b5 e6 e6 g#6 . e6 . b5 . g#5 . |
        f#5 . b5 . d#6 . f#6 . b5 . . . - . . . |
        e6 . . . b5 . d6 . . . b5 . g#5 . b5 . |
        e6 . . . g#6 . e6 . . . b5 . d6 . b5 . |
        c#6 . . . a5 . e6 . . . c#6 . a5 . c#6 . |
        e6 . d6 . c#6 . b5 . a5 . . . - . . . |
        d6 . . . a5 . f#5 . . . a5 . d6 . f#6 . |
        e6 . d6 . a5 . f#5 . d5 . . . - . . . |
        b5 . b5 d#6 . f#6 . d#6 b5 . d#6 . f#6 . - . |
        f#6 . e6 . d#6 . c#6 . b5 . a5 . f#5 . d#5 .`,
      harmony: `
        - . g#4 . - . g#4 . - . b4 . - . b4 . |
        - . g#4 . - . g#4 . - . b4 . - . b4 . |
        - . c#5 . - . c#5 . - . e5 . - . e5 . |
        - . g#4 . - . b4 . - . g#4 . - . g#4 . |
        - . f#4 . - . a4 . - . f#4 . - . a4 . |
        - . e4 . - . a4 . - . e4 . - . a4 . |
        - . g#4 . - . b4 . - . e5 . - . b4 . |
        - . d#5 . - . f#5 . - . d#5 . - . f#4 . |
        - . g#4 . - . b4 . - . g#4 . - . b4 . |
        - . g#4 . - . b4 . - . e5 . - . b4 . |
        - . a4 . - . c#5 . - . a4 . - . c#5 . |
        - . a4 . - . c#5 . - . e5 . - . c#5 . |
        - . f#4 . - . a4 . - . d5 . - . a4 . |
        - . f#4 . - . a4 . - . d5 . - . a4 . |
        - . f#4 . - . a4 . - . d#5 . - . a4 . |
        - . d#5 . - . b4 . - . a4 . - . f#4 .`,
      bassA: "x . x . x . x . x . x . 5 . 5 .", bassB: "x . x . x . x . 5 . 5 . X . 5 .",
      stabs: "....x.......x... | ....x.....x.x...", kick: "x.....x.x.......", snare: "....x.......x...", hat: "x.x.x.x.x.x.x.xx",
      harmonyWave: Wave.PULSE25, bassOctave: 1, bassGain: 0.75, leadGain: 1.05, sparkle: true
    }
  };
  const sfx = [
    { wave: Wave.PULSE25, f0: 520, f1: 540, dur: 0.1, vol: 0.12 },                                   // 0 frei
    { wave: Wave.PULSE25, f0: 880, f1: 880, dur: 0.4, vol: 0.22, arp: [0, 7, 12] },                  // 1 Checkpoint
    { wave: Wave.SAW, f0: 180, f1: 1100, dur: 0.55, vol: 0.26, noise: 0.35 },                        // 2 Turbo
    { wave: Wave.NOISE, f0: 700, f1: 160, dur: 0.18, vol: 0.32, noise: 0.9 },                        // 3 Landung
    { wave: Wave.NOISE, f0: 2200, f1: 240, dur: 0.32, vol: 0.36, noise: 0.95, crush: 0.3 },          // 4 Anprall
    { wave: Wave.NOISE, f0: 3400, f1: 500, dur: 0.7, vol: 0.34, noise: 1 },                          // 5 Platscher
    { wave: Wave.PULSE50, f0: 440, f1: 440, dur: 0.16, vol: 0.24 },                                  // 6 Countdown
    { wave: Wave.PULSE50, f0: 880, f1: 880, dur: 0.45, vol: 0.26 },                                  // 7 Los
    { wave: Wave.PULSE25, f0: 659, f1: 659, dur: 1, vol: 0.26, arp: [0, 4, 7, 12, 7, 12, 16] },      // 8 Ziel
    { wave: Wave.SINE, f0: 150, f1: 420, dur: 0.9, vol: 0.34, vibrato: 0.8 },                        // 9 Wal
    { wave: Wave.NOISE, f0: 260, f1: 70, dur: 1.3, vol: 0.42, noise: 0.9, crush: 0.2 },              // 10 Grollen
    { wave: Wave.SINE, f0: 1700, f1: 380, dur: 0.9, vol: 0.13 },                                     // 11 Brocken fliegt
    { wave: Wave.SINE, f0: 1180, f1: 1180, dur: 0.9, vol: 0.22, arp: [0, -4, 0, -4, 0, -4] }         // 12 Brückenglocke
  ];
  const game = {
    info: { id: 25, key: "sunnyspeedway", title: "Sunny Speedway", inspiredBy: "TrackMania", zeit: { voll: 600000, ab: 479000 },
      howToDe: "Gas gibt das Auto selbst. Links oder rechts drücken: lenken, beide Seiten: bremsen. Fahr die Bestzeit!",
      howToEn: "The car accelerates by itself. Press left or right to steer, both sides to brake. Beat the best time!" },
    theme: { bg: "#2f7fa8", panel: "rgba(24,74,104,0.85)", text: "#ffffff", accent: "#ffe14a", accent2: "#ff9fb4", font: "bold sans-serif" },
    portrait: false, song, sfx, host: null, reset, update, render, touchDown, touchMove, touchUp, intensity,
    scoreText(v) { return v >= FULL - LIMIT * 1000 - 1000 ? clock(FULL - v) : Math.floor(v / 10) + " %"; },
    debug() { return { T, car, things, pads, cps, at, thingX, START, FINISH, LEN, LIMIT, MEDAL, get time() { return time; }, get phase() { return phase; }, get result() { return result; }, get cpN() { return cpN; }, tiles, bridge, hotel, brkS, get falls() { return falls; }, get note() { return note; }, get tris() { return geo ? geo.world.n / 3 : 0; }, get gl() { return !!gl; }, get shown() { return [shownCells, shownTris]; }, splitT, SHOULDER, GAP, cam, place(s, v) { placeCar(s, v); camSnap = true; camera(0.016); } }; }
  };
  Arcade.register(game);
})();
