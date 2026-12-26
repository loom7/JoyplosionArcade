"use strict";
// Midnight Airmail: Ein Brief, zum Papierflieger gefaltet, muss in 100 Sekunden durch zehn Zimmer zum Briefkasten.
// Er sinkt immer; nur warme Luft trägt ihn. Links/rechts halten steuert. Bild: 400 × 180 Punkte, vierfach vergrößert.
// Alle Gegenstände hängen allein von der Zimmerzeit ab (Lage = f(t)), dadurch ist jedes Zimmer nachprüfbar schaffbar.
(function () {
  const LW = 400, LH = 180, TOP = 22, FLOOR = 172, SHIFT = 100, ROOMS = 10, SHEETS = 4;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, PI = Math.PI, sin = Math.sin, abs = Math.abs, fl = Math.floor;
  let host = null, lang = "de"; const L = (de, en) => lang === "en" ? en : de;
  const rnd = () => host.rnd.nextFloat(), mod = (a, b) => ((a % b) + b) % b;

  // ---------- Zimmer: Farben (dunkel → hell, Akzent), Gegenstände ----------
  // Arten: vent Lüftung, puls Dampfstoß, fan Gebläse, box Möbel, candle, toast, fish, balloon, ball, drip, paw, bubble, train, keys, pend, book, trap, shirt, flame, ghost, plane, gate, bug, sprink, crow, planet, goal
  const P = (k, x, o) => Object.assign({ k, x }, o);
  // on/off: Bit eines Schalters, ab dem der Gegenstand da ist bzw. verschwindet (d = Verzögerung)
  // sw: Schalter des Rätsels {x, y, bit, need}; exit: Öffnung in der rechten Wand {a, b, bit, d}
  const WALL = 379;
  const PLAN = [
    { id: "attic", de: "DACHBODEN", en: "ATTIC", pal: ["#1d1016", "#5a3224", "#a8673a", "#f0c987", "#ff5a4f"], hot: ["#6e2320", "#cc5636", "#ffcf92", "#ff5a4f"], do: "#74d8bd", st: [[110, 60], [205, 130], [330, 50]],
      sw: [{ k: "cord", x: 244, y: 66, bit: 1 }], exit: { a: 62, b: 116, bit: 1, d: 0.7, s: "hatch" },
      o: [P("vent", 62), P("box", 128, { y: 118, w: 38, h: 54, s: "crate" }), P("vent", 214), P("box", 272, { y: TOP, w: 16, h: 58, s: "beam" }), P("vent", 322)] },
    { id: "library", de: "BIBLIOTHEK", en: "LIBRARY", pal: ["#1c0f0a", "#5c2a1c", "#b0683a", "#f7dca8", "#ff5a44"], hot: ["#7c2219", "#d2502f", "#ffd6a0", "#ff5a44"], do: "#4fd0b0", st: [[90, 120], [214, 50], [300, 66]],
      sw: [{ k: "tome", x: 136, y: 74, bit: 1 }], exit: { a: 84, b: 142, bit: 1, d: 0.8, s: "case" },
      o: [P("vent", 46), P("box", 100, { y: TOP, w: 78, h: 26, s: "shelf" }), P("book", 112, { y: 40, per: 2.8 }), P("book", 164, { y: 40, per: 2.8, ph: 1.3 }), P("vent", 208), P("box", 244, { y: 128, w: 70, h: 44, s: "desk" }), P("candle", 280, { y: 128 }), P("book", 344, { y: 34, per: 2.6 }), P("box", 326, { y: TOP, w: 40, h: 20, s: "shelf" })] },
    { id: "kitchen", soft: 0.16, de: "KÜCHE", en: "KITCHEN", pal: ["#10251f", "#1f5a4a", "#58a878", "#e6f2c4", "#ff6b3d"], hot: ["#7a3b22", "#d1804a", "#ffeec6", "#ff6b3d"], do: "#ffd84a", st: [[96, 92], [150, 54], [342, 52]],
      sw: [{ k: "knob", x: 188, y: 82, bit: 1 }], exit: { a: 30, b: 78, bit: 0, d: 0, s: "serve" },
      o: [P("vent", 44), P("box", 100, { y: 138, w: 62, h: 34, s: "counter" }), P("toast", 122, { y: 126, per: 2.4, h: 62 }), P("box", 222, { y: TOP, w: 12, h: 30, s: "pan" }), P("box", 240, { y: 140, w: 84, h: 32, s: "stove" }), P("steam", 272, { y: 126, on: 1, d: 0.45 })] },
    { id: "bath", de: "BADEZIMMER", en: "BATHROOM", pal: ["#0e1b3a", "#25508c", "#5fa8d8", "#e4f7ff", "#ff7f9c"], hot: ["#4b3690", "#9a7fe0", "#f3e9ff", "#ff7f9c"], do: "#ffd23e", st: [[143, 62], [270, 100], [344, 138]],
      sw: [{ k: "plug", x: 226, y: 84, bit: 1 }], exit: { a: 112, b: 167, bit: 1, d: 1.7, s: "door" },
      o: [P("vent", 42), P("box", 92, { y: 136, w: 98, h: 36, s: "tub" }), P("bubble", 122, { y: 132, per: 3.2 }), P("bubble", 164, { y: 132, per: 3.2, ph: 1.6 }), P("drip", 252, { per: 1.8 }), P("vent", 300), P("water", 0, { y: 120 }), P("box", 330, { y: TOP, w: 42, h: 46, s: "cabinet" })] },
    { id: "cellar", de: "KELLER", en: "CELLAR", dark: 1, pal: ["#08060e", "#2a2140", "#5f4f7c", "#c9b8d8", "#ff8a2a"], hot: ["#5c2430", "#ad5548", "#ffcf9a", "#ff8a2a"], do: "#86e6d0", st: [[125, 66], [222, 122], [340, 56]],
      sw: [{ k: "light", x: 230, y: 62, bit: 1 }], exit: { a: 62, b: 118, bit: 1, d: 0.6, s: "steel" },
      o: [P("vent", 54), P("flame", 122, { per: 2.4, on: 0, act: 1.1, h: 78 }), P("box", 154, { y: TOP, w: 14, h: 50, s: "pipe" }), P("vent", 196), P("ghost", 272, { y: 96, ax: 22, ay: 34, per: 4.2, off: 1, d: 0.3 }), P("vent", 316), P("flame", 356, { per: 2, act: 0.9, h: 46, ph: 1 })] },
    { id: "living", de: "WOHNZIMMER", en: "LIVING ROOM", pal: ["#1a0f1f", "#6a2a45", "#c85f5a", "#ffe0b8", "#ffb03a"], hot: ["#93331f", "#ee7a3c", "#ffe6b0", "#ffb03a"], do: "#46d6c8", st: [[78, 74], [186, 58], [330, 70]],
      sw: [{ k: "football", x: 252, y: 74, bit: 1 }], exit: { a: 58, b: 112, bit: 1, d: 0.75, s: "glass" },
      o: [P("vent", 40), P("vent", 116), P("balloon", 78, { per: 5, ph: 1 }), P("box", 146, { y: 138, w: 84, h: 34, s: "sofa" }), P("paw", 188, { y: 138, per: 2.6, h: 58 }), P("deco", 241, { y: 81, w: 24, h: 5, s: "board" }), P("vent", 296), P("balloon", 336, { per: 4.4 })] },
    { id: "train", de: "SPIELZIMMER", en: "PLAYROOM", pal: ["#151a35", "#3a4f8f", "#7fa0e0", "#fff2c8", "#ff5f3f"], hot: ["#8f2f3c", "#e2685a", "#ffe3c0", "#ff5f3f"], do: "#ffd23e", st: [[92, 60], [206, 84], [300, 60]],
      sw: [{ k: "lever", x: 148, y: 104, bit: 1 }], exit: { a: 84, b: 146, bit: 1, d: 2.7, s: "arch" },
      o: [P("vent", 34), P("train", 92), P("box", 184, { y: 128, w: 44, h: 32, s: "castle" }), P("vent", 256), P("box", 344, { y: TOP, w: 26, h: 150, s: "tower", off: 1, d: 2.7 })] },
    { id: "space", de: "RAUMFAHRERZIMMER", en: "SPACE ROOM", flip: 1, pal: ["#120b30", "#3a2a80", "#8a6fe0", "#ffe8ff", "#ff6f61"], hot: ["#7d2468", "#dc5596", "#ffdcec", "#ff6f61"], do: "#ffd23e", st: [[118, 92], [212, 74], [312, 140]],
      sw: [{ k: "grav", x: 286, y: 78, bit: 1 }], exit: { a: 112, b: 167, bit: 0, d: 0, s: "lock" },
      o: [P("vent", 60), P("planet", 140, { y: 92, r: 13, rr: 26, per: 3 }), P("vent", 206), P("box", 238, { y: 126, w: 26, h: 46, s: "rocket" }), P("planet", 340, { y: 96, r: 9, rr: 19, per: 2.6 })] },
    { id: "inside", soft: 0.08, de: "IM COMPUTER", en: "INSIDE THE COMPUTER", pal: ["#001008", "#005028", "#00b050", "#b8ffd0", "#ff3df0"], hot: ["#7a1c78", "#d838d0", "#ffd0fa", "#ff3df0"], do: "#ffe14a", st: [[100, 60], [214, 60], [292, 58]],
      sw: [{ k: "key", x: 204, y: 142, bit: 1 }, { k: "socket", x: 368, y: 96, bit: 2, need: 1 }], exit: { a: 68, b: 124, bit: 2, d: 0.35, s: "data" },
      o: [P("vent", 58), P("gate", 134, { per: 4, gap: 64 }), P("vent", 190), P("gate", 248, { per: 3.4, gap: 62, ph: 1.4 }), P("vent", 300), P("bug", 334, { y: 96, per: 2.8, ay: 44 })] },
    { id: "garden", soft: 0.12, de: "VORGARTEN", en: "FRONT YARD", pal: ["#1b1030", "#6b3560", "#e07a5f", "#ffe6a8", "#a9c4ff"], hot: ["#33308c", "#6d8df0", "#e6f3ff", "#a9c4ff"], do: "#74f0c4", st: [[116, 60], [196, 110], [288, 60]],
      sw: [{ k: "tap", x: 250, y: 88, bit: 1 }],
      o: [P("vent", 52, { s: "grill" }), P("sprink", 134, { per: 2.4, act: 1.1, h: 84 }), P("crow", 0, { y: 60, per: 5 }), P("vent", 206, { s: "chimney" }), P("sprink", 318, { per: 1, act: 2, h: 150, off: 1, d: 0.4 }), P("goal", 352, { y: 112 })] }
  ];

  // Drei Farbsätze je Zimmer: pal = Zimmer, back = Kulisse (blass, ohne Kollision), sol = alles, was den Flieger zerknüllt.
  // Stellen 5–7 sind überall die Aktionsfarbe (normal, hell, dunkel): Schalter, Marken, offener Ausgang.
  const hx = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), mix = (a, b, k) => { const p = hx(a), q = hx(b); return "#" + p.map((v, i) => Math.round(v + (q[i] - v) * k).toString(16).padStart(2, "0")).join(""); };
  for (const r of PLAN) { const p = r.pal, base = mix(p[0], p[1], 0.6), ac = [r.do, mix(r.do, "#ffffff", 0.55), mix(r.do, p[0], 0.55)]; const q = mix(p[3], p[2], 0.55), h = r.hot, m = r.soft ?? 0.26; r.back = [mix(p[0], base, 0.3), p[1], mix(p[2], base, 0.45), mix(q, base, 0.34), mix(q, base, 0.45), ...ac]; r.sol = [mix(p[0], "#000000", 0.35), mix(h[0], p[1], m), mix(h[1], p[2], m), h[2], mix(h[3], h[1], 0.2), ...ac]; r.pal = [...p, ...ac]; }

  // ---------- Luft und Gefahr als reine Funktionen von Ort und Zimmerzeit ----------
  const VW = 15, air = { up: 0, side: 0 }; let room = null;
  // Schalterzustand: F = gelöste Bits, FT = Zeitpunkt je Bit
  let F = 0; const FT = [0, 0, 0], since = (bit, t) => F & bit ? t - FT[bit >> 1] : -1;
  const act = (o, t) => !(o.on && since(o.on, t) < (o.d || 0) || o.off && since(o.off, t) >= (o.d || 0)), flipped = () => !!room.flip && !(F & 1), waterY = (o, t) => { const k = since(1, t); return k < 0 ? o.y : Math.min(FLOOR + 3, o.y + k * 32); }, isOpen = t => { const e = room.exit; return !!e && (!e.bit || since(e.bit, t) >= e.d); };
  const ph = (o, t) => mod(t + (o.ph || 0), o.per) / o.per;
  const trainX = (o, t) => { const k = since(1, t); return k < 0 ? o.x : Math.min(318, o.x + k * k * 22 + k * 25); };
  const pulsOn = (o, t) => mod(t + (o.ph || 0), o.per) < o.act;
  const jump = k => k < 0.5 ? 4 * (k * 2) * (1 - k * 2) : 0;
  function airAt(x, y, t) {
    air.up = air.side = 0; for (const o of room.o) if (act(o, t)) switch (o.k) {
      case "vent": if (abs(x - o.x) < VW) air.up = 1; break;
      case "steam": if (abs(x - o.x) < VW && y < o.y) air.up = 1.1; break;
      case "candle": if (abs(x - o.x) < 13 && y < o.y - 12 && y > o.y - 96) air.up = 0.9; break;
      case "train": if (abs(x - trainX(o, t)) < 19) air.up = 1; break;
      case "bubble": { const k = ph(o, t), by = o.y - k * 104; if (k < 0.94 && abs(x - o.x) < 13 && abs(y - by) < 15) air.up = 0.95; } break;
    } return air;
  }
  /** Kasten gegen Fliegerkasten (halbe Maße 9 × 3) */
  const inBox = (x, y, l, t, w, h) => x + 9 > l && x - 9 < l + w && y + 3 > t && y - 3 < t + h, near = (x, y, a, b, r) => { const dx = Math.max(0, abs(x - a) - 7), dy = Math.max(0, abs(y - b) - 2); return dx * dx + dy * dy < r * r; };
  function deadly(x, y, t) {
    if (flipped() ? y < TOP + 6 : y > FLOOR - 4) return "floor";
    for (const o of room.o) if (act(o, t)) switch (o.k) {
      case "water": if (y + 3 > waterY(o, t) && waterY(o, t) < FLOOR) return "drip"; break;
      case "box": if (inBox(x, y, o.x, o.y, o.w, o.h)) return o.s; break;
      case "candle": if (near(x, y, o.x, o.y - 13, 4)) return "fire"; break;
      case "toast": { const j = jump(ph(o, t)); if (j > 0.02 && inBox(x, y, o.x - 6, o.y - j * o.h - 6, 12, 12)) return "toast"; } break;
      case "drip": { const k = ph(o, t); if (k > 0.3 && near(x, y, o.x, TOP + 4 + (k - 0.3) / 0.7 * 146, 3)) return "drip"; } break;
      case "book": { const k = ph(o, t), iy = k < 0.4 ? 0 : (k - 0.4) * (k - 0.4) * 420; if (k > 0.4 && iy < 130 && inBox(x, y, o.x - 7, o.y + iy, 14, 10)) return "book"; } break;
      case "balloon": { const by = FLOOR + 14 - ph(o, t) * 190; if (near(x, y, o.x + sin(t * 1.7 + o.x) * 6, by, 8)) return "balloon"; } break;
      case "paw": { const k = ph(o, t), e = k > 0.55 ? sin((k - 0.55) / 0.45 * PI) : 0; if (e > 0.05 && inBox(x, y, o.x - 6, o.y - e * o.h, 12, e * o.h)) return "cat"; } break;
      case "flame": if (pulsOn(o, t) && inBox(x, y, o.x - 5, FLOOR - o.h, 10, o.h)) return "fire"; break;
      case "sprink": if (pulsOn(o, t) && inBox(x, y, o.x - 4, FLOOR - o.h, 8, o.h)) return "drip"; break;
      case "ghost": if (near(x, y, o.x + sin(ph(o, t) * 2 * PI) * o.ax, o.y + sin(ph(o, t) * 4 * PI) * o.ay, 8)) return "ghost"; break;
      case "bug": if (near(x, y, o.x, o.y + sin(ph(o, t) * 2 * PI) * o.ay, 7)) return "bug"; break;
      case "gate": { const c = 97 + sin(ph(o, t) * 2 * PI) * 34; if (x + 9 > o.x - 5 && x - 9 < o.x + 5 && (y - 3 < c - o.gap / 2 || y + 3 > c + o.gap / 2)) return "gate"; } break;
      case "planet": { const a = ph(o, t) * 2 * PI; if (near(x, y, o.x, o.y, o.r - 1) || near(x, y, o.x + Math.cos(a) * o.rr, o.y + sin(a) * o.rr, 4)) return "planet"; } break;
      case "crow": if (near(x, y, 430 - ph(o, t) * 460, o.y + sin(t * 2.6) * 20, 7)) return "crow"; break;
      case "train": if (inBox(x, y, trainX(o, t) - 20, FLOOR - 22, 40, 22)) return "train"; break;
      case "goal": if (inBox(x, y, o.x - 3, o.y + 26, 6, 40)) return "post"; break;
    } return "";
  }
  // ---------- Flug ----------
  const SINK = 36, LIFT = 66, SPEED = 90, STEP = 1 / 60;
  /** Ein Zeitschritt für einen Zustand {x, y, vx, vy}; dir −1, 0, 1 */
  function glide(s, dir, t, dt) { airAt(s.x, s.y, t); const g = flipped() ? -1 : 1, want = dir * SPEED + air.side * SPEED + (dir ? 0 : (s.face || 1) * 10), vy = g * (air.up ? -LIFT * air.up : SINK * (abs(s.vx) < 20 ? 1.12 : 1)); s.vx += (want - s.vx) * Math.min(1, dt * 6.5); s.vy += (vy - s.vy) * Math.min(1, dt * 5.5); s.x += s.vx * dt; s.y += s.vy * dt; if (s.x < 10) { s.x = 10; s.vx = Math.max(0, s.vx); }
    if (room.exit && s.x > WALL) { const e = room.exit; if (isOpen(t) && (s.x > WALL + 6 || s.y > e.a + 4 && s.y < e.b - 4)) s.y = clamp(s.y, e.a + 4, e.b - 4); else { s.x = WALL; s.vx = Math.min(0, s.vx); } } if (flipped()) { if (s.y > FLOOR - 7) { s.y = FLOOR - 7; s.vy = Math.min(0, s.vy); } } else if (s.y < TOP + 6) { s.y = TOP + 6; s.vy = Math.max(0, s.vy); } }

  /** Schalter in Reichweite umlegen; gibt das neue Bit zurück */
  function press1(x, y, t) { for (const q of room.sw) if (!(F & q.bit) && (!q.need || F & q.need) && abs(x - q.x) < 15 && abs(y - q.y) < (q.k === "socket" ? 24 : 13)) { F |= q.bit; FT[q.bit >> 1] = t; return q; } return null; }

  // ---------- Runde ----------
  const FLY = 0, CRASH = 1, WIPE = 2, WIN = 3, LOSE = 4;
  const me = { x: 20, y: 70, vx: 0, vy: 0, face: 1, tilt: 0 }; let plan = PLAN, door = null, ri = 0, rt = 0, time = 0, mode = FLY, mt = 0, sheets = SHEETS, got = [0, 0, 0], combo = 0, enterY = 70, tape = 0, item = null, sent = false, why = "", total = 0, clean = true, note = "", noteT = 0, left = 0, bonus = 0, smash = 0, solvedAt = 0;
  const press = new Map(); let hl = false, hr = false; const keys = () => { hl = hr = false; for (const x of press.values()) if (x < host.w / 2) hl = true; else hr = true; };
  const dust = []; for (let i = 0; i < 60; i++) dust.push({ t: 0, x: 0, y: 0, vx: 0, vy: 0, c: 3 }); let di = 0;
  function bitAt(x, y, vx, vy, t, c) { const d = dust[di = (di + 1) % dust.length]; d.x = x; d.y = y; d.vx = vx; d.vy = vy; d.t = t; d.c = c; }
  function enter(i) { ri = i; F = 0; door = i ? plan[i - 1].exit : null; room = plan[i]; rt = 0; got = [0, 0, 0]; me.x = 14; me.y = clamp(me.y, 40, 124); if (room.flip) me.y = Math.max(me.y, 70); enterY = me.y; me.vx = SPEED * 0.6; me.vy = 0; me.face = 1; clean = true; smash = 0; solvedAt = time; item = i === 4 && !tape ? { x: 262, y: 44 } : null; mode = FLY; bg = null; }
  function reset() {
    host = game.host; lang = host.lang || "de"; time = 0; mode = FLY; mt = 0; sheets = SHEETS; combo = 0; tape = 0; sent = false; why = ""; total = 0; noteT = 0; left = 0; bonus = 0; press.clear(); keys(); for (const d of dust) d.t = 0;
    me.y = 66; enter(0);
  }
  function say(s, t) { note = s; noteT = t || 1.1; }
  function crash(w) {
    why = w; combo = 0; clean = false; mode = CRASH; mt = 0; for (let i = 0; i < 14; i++) bitAt(me.x, me.y, (rnd() - 0.5) * 120, (rnd() - 0.7) * 90, 0.5 + rnd() * 0.4, i & 1 ? 3 : 4); host.shake(0.35); host.sfx(w === "fire" ? 4 : w === "drip" ? 5 : w === "cat" ? 6 : 3); sheets--;
  }
  function update(dt) {
    noteT = Math.max(0, noteT - dt); for (const d of dust) if (d.t > 0) { d.t -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.vy += 130 * dt; }
    mt += dt; if (mode === WIN || mode === LOSE) { if (mode === WIN && bonus > 0) { const k = Math.min(bonus, Math.ceil(dt * 900)); bonus -= k; host.addScore(k); } if (mt > 2.6 && !sent) { sent = true; if (bonus > 0) { host.addScore(bonus); bonus = 0; } host.gameOver(); } return; }
    time += dt; if (time >= SHIFT) { mode = LOSE; mt = 0; why = "time"; host.sfx(9); return; }
    if (mode === WIPE) { if (mt > 0.42) { enter(ri + 1); mt = 0; } return; }
    if (mode === CRASH) { rt += dt; if (mt > 0.85) { if (sheets <= 0) { mode = LOSE; mt = 0; host.sfx(9); return; } for (let i = 0; i < 3; i++) FT[i] = -99; me.x = 14; me.y = enterY = clamp(enterY - 14, 44, 100); if (flipped()) me.y = enterY = Math.max(enterY, 90); me.vx = SPEED * 0.6; me.vy = 0; me.face = 1; mode = FLY; rt = 0; host.sfx(10); } return; }
    left += dt; while (left >= STEP && mode === FLY) { left -= STEP; rt += STEP; fly(); }
  }
  function fly() {
    const dir = (hr ? 1 : 0) - (hl ? 1 : 0); if (dir) me.face = dir; const was = air.up; glide(me, dir, rt, STEP); if (air.up && !was) host.sfx(1); me.tilt += ((air.up ? -1 : 0.7) * (flipped() ? -1 : 1) - me.tilt) * STEP * 7;
    const h = deadly(me.x, me.y, rt); if (h) { if (tape && h !== "floor") { tape = 0; host.sfx(7); host.shake(0.2); say(L("KLEBEBAND HÄLT!", "TAPE HOLDS!")); me.vy = -90 * (flipped() ? -1 : 1); me.grace = 1; } else if (!(me.grace > 0 && h !== "floor")) return crash(h); } me.grace = Math.max(0, (me.grace || 0) - STEP);
    const q = press1(me.x, me.y, rt); if (q) { solvedAt = time; host.addScore(50); pop(q.x, q.y, "+50"); host.sfx(q.k === "key" ? 14 : 0); for (let k = 0; k < 8; k++) bitAt(q.x, q.y, (rnd() - 0.5) * 90, -rnd() * 80, 0.45, k & 1 ? 3 : 5); if (q.k === "football") smash = 0.62; if (q.k === "lever") smash = 2.7; if (q.k === "plug") host.sfx(5); }
    if (smash > 0 && (smash -= STEP) <= 0) { host.sfx(room.id === "living" ? 16 : 3); host.shake(0.4); const X = 384, Y = room.id === "living" ? 84 : 110; for (let k = 0; k < 26; k++) bitAt(X - (room.id === "train" ? 28 : 0), Y + (rnd() - 0.5) * (room.id === "train" ? 110 : 40), -rnd() * 110 + 20, (rnd() - 0.6) * 110, 0.5 + rnd() * 0.5, 2 + k % 3); }
    room.st.forEach((s, i) => { if (!got[i] && abs(me.x - s[0]) < 15 && abs(me.y - s[1]) < 11) { got[i] = 1; combo++; const p = 20 + Math.min(10, combo) * 5; host.addScore(p); host.sfx(11 + Math.min(4, combo - 1)); pop(s[0], s[1], "+" + p); for (let k = 0; k < 6; k++) bitAt(s[0], s[1], (rnd() - 0.5) * 80, -rnd() * 70, 0.4, 5); if (got[0] && got[1] && got[2]) { host.addScore(60); say(L("SATZ KOMPLETT +60", "FULL SET +60")); host.sfx(8); } } });
    if (item && abs(me.x - item.x) < 15 && abs(me.y - item.y) < 13) { item = null; tape = 1; host.sfx(8); say(L("KLEBEBAND!", "STICKY TAPE!")); }
    const g = room.o[room.o.length - 1]; if (g.k === "goal" && me.x > g.x - 16 && me.y > g.y - 4 && me.y < g.y + 24) { mode = WIN; mt = 0; total = ROOMS; bonus = Math.ceil(SHIFT - time) * 25 + sheets * 100 + 200; host.sfx(8); for (let i = 0; i < 4; i++) host.burst(host.w * (0.3 + 0.13 * i), 220, room.pal[i & 1 ? 5 : 3], 18); return; }
    if (g.k === "goal" && me.x > 392) { me.x = 392; me.vx = 0; } if (me.x > LW + 4) { const p = 100 + Math.max(0, Math.round((14 - rt) * 8)) + (clean ? 20 : 0); host.addScore(p); host.sfx(2); mode = WIPE; mt = 0; total = ri + 1; }
  }
  function pop(x, y, s) { host.popup(clamp(x * 4, 130, host.w - 130), y * 4, s, "#ffffff"); }

  // ---------- Pixelbild: 400 × 180, Raster wie auf alten Rechnern ----------
  const HAS_OC = typeof OffscreenCanvas !== "undefined"; let cv = null, g = null, bg = null, scan = null, C = PLAN[0].pal, G2 = null;
  const makeCv = (w, h) => HAS_OC ? new OffscreenCanvas(w, h) : null;
  const R = (x, y, w, h, c) => { g.fillStyle = C[c]; g.fillRect(x | 0, y | 0, w | 0, h | 0); };
  const B4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  /** Fläche im Punktraster: k = Deckung 0..16 oder Funktion der Zeile/Spalte */
  function D(x, y, w, h, c, k) { g.fillStyle = C[c]; for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if ((typeof k === "function" ? k(i, j) : k) > B4[(j & 3) * 4 + (i & 3)]) g.fillRect(i, j, 1, 1); }
  function frameBox(x, y, w, h, f, o) { R(x, y, w, h, o === undefined ? 0 : o); R(x + 1, y + 1, w - 2, h - 2, f); }
  function disc(x, y, r, c) { x |= 0; y |= 0; g.fillStyle = C[c]; for (let j = -r; j <= r; j++) { const w = fl(Math.sqrt(r * r + r * 0.6 - j * j)); if (w >= 0) g.fillRect(x - w, y + j, w * 2 + 1, 1); } }
  function line(x0, y0, x1, y1, c, w) { const n = Math.max(1, Math.ceil(Math.max(abs(x1 - x0), abs(y1 - y0)))); g.fillStyle = C[c]; for (let i = 0; i <= n; i++) g.fillRect(fl(x0 + (x1 - x0) * i / n), fl(y0 + (y1 - y0) * i / n), w || 1, w || 1); }
  /** Bild aus Zeichenzeilen: 0–4 Farbe, Punkt durchsichtig */
  function S(rows, x, y, flip, skew) { x |= 0; y |= 0; const n = rows[0].length; for (let j = 0; j < rows.length; j++) for (let i = 0; i < n; i++) { const q = rows[j].charCodeAt(flip ? n - 1 - i : i); if (q === 46) continue; g.fillStyle = C[q - 48]; g.fillRect(x + i, y + j + (skew ? Math.round(skew * (flip ? -1 : 1) * (i - n / 2) / n * 7) : 0), 1, 1); } }
  // Schrift 3 × 5, je Zeile drei Bits
  const GLY = { A: "25755", B: "65656", C: "34443", D: "65556", E: "74647", F: "74644", G: "34553", H: "55755", I: "72227", J: "11152", K: "55655", L: "44447", M: "57755", N: "65555", O: "25552", P: "65644", Q: "25563", R: "65655", S: "34216", T: "72222", U: "55557", V: "55552", W: "55775", X: "55255", Y: "55222", Z: "71247", 0: "75557", 1: "26227", 2: "61247", 3: "61216", 4: "55711", 5: "74616", 6: "34652", 7: "71222", 8: "25252", 9: "25316", "!": "22202", "?": "61202", ".": "00002", ",": "00024", ":": "02020", "-": "00700", "+": "02720", "/": "11244", "Ä": "25755", "Ö": "25552", "Ü": "55557", " ": "00000" };
  function T(s, x, y, c, z, al, edge) { z = z || 1; s = String(s).toUpperCase().replace(/ß/g, "SS"); const w = s.length * 4 * z - z; x = fl(al === 1 ? x - w / 2 : al === 2 ? x - w : x); const put = (ox, oy, k) => { g.fillStyle = C[k]; for (let i = 0; i < s.length; i++) { const f = GLY[s[i]]; if (!f) continue; for (let j = 0; j < 5; j++) { const b = +f[j]; for (let q = 0; q < 3; q++) if (b >> (2 - q) & 1) g.fillRect(x + (i * 4 + q) * z + ox, y + j * z + oy, z, z); } if ("ÄÖÜ".includes(s[i])) for (const q of [0, 2]) g.fillRect(x + (i * 4 + q) * z + ox, y - 2 * z + oy, z, z); } }; if (edge !== undefined) for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) put(a, b, edge); put(0, 0, c); return w; }

  const PLANE = ["00......................", "0300....................", ".033000.................", ".03333300000............", "..03333333330000........", "..0333333333333300000...", "...00000000333333333300.", "....0220..0000003333330.", ".....0220.022000000000..", "......0220220...........", ".......00200............", "........000............."];
  const BALL = [".00000.", "0323230", "0233320", "0323330", "0232320", ".00000."], STAMP = ["3.3.3.3.3", "033333330", "355555553", "035533550", "353555353", "035333550", "355555553", "033333330", "3.3.3.3.3"];
  const TAPE = ["...00000....", ".00555550...", ".05500055000", "055003005550", "055030305550", "055003005550", ".05500055000", ".00555550...", "...00000...."];

  // ---------- Gefahrenebene: alles darauf hat die warmen Farben und einen schmalen Rand ----------
  let HC = null, HG = null, EC = null, EG = null;
  function hotBegin() { if (!HC) { HC = makeCv(LW, LH); HG = HC.getContext("2d"); EC = makeCv(LW, LH); EG = EC.getContext("2d"); } HG.clearRect(0, 0, LW, LH); g = HG; C = room.sol; }
  function hotEnd(to) { EG.globalCompositeOperation = "copy"; EG.drawImage(HC, 0, 0); EG.globalCompositeOperation = "source-in"; EG.fillStyle = room.sol[1]; EG.fillRect(0, 0, LW, LH); g = to; C = room.pal; for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) g.drawImage(EC, a, b); g.drawImage(HC, 0, 0); }

  // ---------- Zimmerbilder ----------
  function floorBoards(c1, c2) { R(0, FLOOR, LW, 8, c1); R(0, FLOOR, LW, 1, 0); for (let i = 0; i < 9; i++) R(i * 50 + 12, FLOOR + 1, 1, 7, c2); R(0, FLOOR + 4, LW, 1, c2); }
  function windowAt(x, y, w, h) { frameBox(x - 3, y - 3, w + 6, h + 6, 2); R(x, y, w, h, 0); D(x, y, w, h, 1, (i, j) => (j - y) / h * 12); for (let k = 0; k < 9; k++) R(x + 3 + k * 37 % (w - 6), y + 3 + k * 23 % (h - 10), 1, 1, 3); disc(x + w * 0.7, y + h * 0.3, 6, 3); disc(x + w * 0.7 - 3, y + h * 0.3 - 2, 5, 0); R(x + w / 2 - 1, y, 2, h, 2); R(x, y + h / 2 - 1, w, 2, 2); }
  function paint() {
    const id = room.id, BG = g; C = room.back; R(0, 0, LW, LH, 1); D(0, TOP, LW, FLOOR - TOP, 0, (i, j) => 11 - (j - TOP) / 15 + abs(i - 200) / 60);
    if (id === "attic") { for (let i = 0; i < 9; i++) { line(i * 50 - 10, TOP, i * 50 - 10, FLOOR, 0); D(i * 50 - 9, TOP, 3, FLOOR - TOP, 2, 5); } line(0, 74, 120, TOP, 2, 4); line(280, TOP, 400, 74, 2, 4); windowAt(164, 48, 44, 34); for (let k = 0; k < 6; k++) line(0, 74, k * 9, 74 + 40 - k * 7, 3); D(330, 120, 56, 52, 2, 7); frameBox(338, 130, 30, 42, 1); R(345, 138, 16, 20, 2); }
    else if (id === "kitchen") { for (let j = 0; j < 5; j++) for (let i = 0; i < 25; i++) if ((i + j) & 1) D(i * 16, 92 + j * 16, 16, 16, 2, 6); R(0, 90, LW, 2, 0); windowAt(302, 34, 48, 40); R(56, 44, 44, 3, 2); R(56, 47, 44, 1, 0); for (let i = 0; i < 4; i++) { frameBox(59 + i * 10, 34 + (i & 1) * 3, 8, 10 - (i & 1) * 3, i & 1 ? 4 : 3); } }
    else if (id === "bath") { for (let j = 0; j < 8; j++) for (let i = 0; i < 34; i++) { R(i * 12, 78 + j * 12, 11, 11, 2); if ((i * 7 + j * 5) % 11 === 0) R(i * 12, 78 + j * 12, 11, 11, 3); } R(0, 74, LW, 4, 3); R(0, 73, LW, 1, 0); disc(60, 50, 13, 0); disc(60, 50, 11, 3); D(50, 40, 20, 20, 2, (i, j) => (i + j - 90) * 0.5); line(232, TOP, 232, 34, 3, 2); frameBox(214, 34, 44, 6, 3); }
    else if (id === "library") { for (let j = 0; j < 4; j++) { const y = 58 + j * 29; for (let i = 0; i < 66; i++) { const h = 13 + (i * 7 + j * 3) % 9; frameBox(i * 6 + 1, y + 24 - h, 6, h, [2, 1, 2, 3, 1, 1, 2][(i * 5 + j * 11) % 7]); } R(0, y + 24, LW, 4, 0); R(0, y + 24, LW, 1, 2); } D(0, 58, LW, 116, 0, 8); }
    else if (id === "cellar") { for (let j = 0; j < 10; j++) for (let i = 0; i < 18; i++) frameBox(i * 24 - (j & 1) * 12, TOP + j * 15, 24, 15, 1, 0); D(0, TOP, LW, 150, 2, 2); R(0, 34, LW, 5, 2); R(0, 34, LW, 1, 3); R(0, 38, LW, 1, 0); for (let i = 0; i < 5; i++) frameBox(40 + i * 82, 32, 7, 9, 2); }
    else if (id === "living") { for (let j = 0; j < 9; j++) for (let i = 0; i < 26; i++) { const x = i * 16 + (j & 1) * 8, y = 26 + j * 16; R(x + 3, y, 2, 6, 2); R(x + 1, y + 2, 6, 2, 2); } R(0, 146, LW, 2, 3); R(0, 148, LW, 24, 1); D(0, 148, LW, 24, 2, 5); windowAt(142, 84, 40, 38); frameBox(300, 112, 44, 30, 3); R(303, 115, 38, 24, 4); D(303, 115, 38, 24, 1, (i, j) => (j - 112) * 0.6); line(308, 136, 320, 122, 0); line(320, 122, 332, 136, 0); }
    else if (id === "inside") { R(0, TOP, LW, 150, 0); for (let i = 0; i <= 20; i++) line(200 + (i - 10) * 14, 112, 200 + (i - 10) * 60, FLOOR, 1); for (let k = 0; k < 7; k++) R(0, 112 + k * k * 1.3, LW, 1, 1); for (let i = 0; i < 50; i++) T(String.fromCharCode(48 + i * 7 % 2), i * 8 + 2, 28 + i * 37 % 78, 1); for (let k = 0; k < 8; k++) { const x = k * 54, y = 34 + k * 41 % 60; line(x, y, x + 30, y, 1); line(x + 30, y, x + 40, y + 10, 1); disc(x + 40, y + 10, 2, 2); } }
    else if (id === "train") { D(0, TOP, LW, 80, 2, (i, j) => 7 - (j - TOP) / 14); for (const [x, y] of [[50, 48], [150, 38], [260, 52], [350, 40]]) { disc(x, y, 8, 3); disc(x + 10, y + 2, 6, 3); disc(x - 10, y + 2, 6, 3); } for (let i = 0; i < 400; i++) { const h = 24 + sin(i / 31) * 12 + sin(i / 11) * 4; R(i, 150 - h, 1, h, 1); } for (let i = 0; i < 6; i++) { frameBox(20 + i * 66, 134, 16, 16, i & 1 ? 1 : 2); T("ABCDEF"[i], 28 + i * 66, 139, 3, 1, 1); } R(0, 150, LW, 22, 1); }
    else if (id === "space") { R(0, TOP, LW, 150, 0); for (let k = 0; k < 90; k++) R(k * 131 % 400, TOP + k * 71 % 148, k % 7 ? 1 : 2, k % 7 ? 1 : 2, k % 3 ? 2 : 3); D(0, 110, LW, 62, 1, (i, j) => (j - 100) / 6); disc(66, 60, 17, 1); D(49, 43, 35, 35, 2, (i, j) => Math.hypot(i - 66, j - 60) < 17 ? (i - j) * 0.35 + 6 : 0); for (let i = -28; i <= 28; i++) R(66 + i, 60 - fl(i / 4), 1, 2, 3); }
    else if (id === "garden") { D(0, TOP, LW, 130, 2, (i, j) => (j - TOP) / 8); D(0, 96, LW, 60, 3, (i, j) => (j - 96) / 5); disc(300, 132, 24, 3); disc(300, 132, 20, 4); for (let k = 0; k < 24; k++) R(k * 83 % 400, 24 + k * 37 % 50, 1, 1, 3); R(0, 146, LW, 26, 1); for (const [x, w, h] of [[-4, 52, 40], [78, 40, 30], [214, 46, 36]]) { R(x, 146 - h, w, h, 0); for (let i = 0; i < w / 2 + 3; i++) R(x - 3 + i, 146 - h - i * 0.6, w + 6 - i * 2, 1, 0); R(x + 8, 146 - h + 10, 7, 8, 3); R(x + 22, 146 - h + 10, 7, 8, 3); } for (let i = 0; i < 50; i++) { R(i * 8, 156, 5, 16, 3); R(i * 8 + 1, 154, 3, 2, 3); } R(0, 160, LW, 2, 3); }
    C = room.pal; if (id === "garden") { R(0, FLOOR, LW, 8, 0); for (let i = 0; i < 133; i++) R(i * 3, FLOOR - 1 - i * 7 % 3, 1, 3, 1); } else if (id === "inside") { R(0, FLOOR, LW, 8, 0); R(0, FLOOR, LW, 1, 3); } else floorBoards(room.flip ? 1 : 2, room.flip ? 0 : 1); walls();
    if (!room.flip) { C = room.sol; R(7, FLOOR, 380, 1, 2); C = room.pal; }
    // Kulisse und Lüftungen direkt, alles Feste über die eigene Ebene mit Rand
    for (const o of room.o) if (o.k !== "box" && o.k !== "goal") still(o); hotBegin(); for (const o of room.o) if (o.k === "box" || o.k === "goal") still(o); hotEnd(BG);
  }
  /** Wände links und rechts mit Durchgang */
  function walls() { const e = room.exit; if (e) { frameBox(387, TOP - 1, 14, FLOOR - TOP + 2, 1); D(389, TOP, 11, FLOOR - TOP, 2, 5); R(385, e.a - 3, 15, e.b - e.a + 6, 0); R(386, e.a - 2, 14, e.b - e.a + 4, 3); R(388, e.a, 12, e.b - e.a, 0); } if (door) { R(0, TOP, 6, FLOOR - TOP, 1); R(6, TOP, 1, FLOOR - TOP, 0); R(0, door.a - 2, 8, door.b - door.a + 4, 3); R(0, door.a, 7, door.b - door.a, 0); } }
  /** Tür im Ausgang, p = wie weit offen */
  function drawExit(t) {
    const e = room.exit; if (!e) return; const x = 388, h = e.b - e.a, k = since(e.bit || 8, t), p = e.bit ? k < 0 ? 0 : clamp(k / e.d, 0, 1) : 1, q = fl(h * (1 - p)), y = e.a;
    if (e.s === "hatch" && q > 0) { frameBox(x, y, 12, q, 2); for (let j = 4; j < q - 2; j += 8) R(x + 1, y + j, 10, 1, 1); R(x + 2, y + q - 5, 4, 2, 3); }
    else if (e.s === "case" && q > 0) { frameBox(x - 3, e.b - q, 15, q, 2); for (let j = 3; j < q - 8; j += 13) for (let i = 0; i < 4; i++) R(x - 1 + i * 3, e.b - q + j, 2, 9, [3, 2, 1, 3][(i + j) % 4]); }
    else if (e.s === "serve") { R(x, y, 12, 6, 2); R(x, y + 6, 12, 1, 0); D(x, y + 8, 12, h - 8, 3, 4); }
    else if (e.s === "door" && q > 0) { frameBox(x, y, 12, q, 3); if (q > 22) { disc(x + 6, y + 14, 4, 0); disc(x + 6, y + 14, 3, 2); } R(x + 1, y + q - 3, 10, 2, 2); }
    else if (e.s === "steel" && p < 1) { const u = fl(q / 2); for (const [a, b] of [[y, u], [e.b - u, u]]) { frameBox(x, a, 12, b, 2); for (let j = 2; j < b - 2; j += 6) line(x + 2, a + j + 3, x + 9, a + j, 3); } }
    else if (e.s === "glass") { if (p < 1) { frameBox(x, y, 6, h, 3, 2); R(x + 2, y + 5, 1, h - 18, 2); R(x + 4, y + 10, 1, 14, 2); } else for (const [b, d] of [[y, 1], [e.b, -1]]) for (let j = 0; j < 5; j++) R(x + j, d > 0 ? b : b - 3 - j * 7 % 6, 2, 3 + j * 7 % 6, 3); }
    else if (e.s === "arch") { R(x - 1, y, 13, 4, 2); }
    else if (e.s === "lock") { for (let j = 0; j < 4; j++) R(x + 1, y + 4 + j * 14, 2, 7, (fl(time * 5) + j) % 4 ? 2 : 3); }
    else if (e.s === "data" && p < 1) for (let j = 0; j < h; j += 5) R(x, y + j, 12, 3, (j / 5 + fl(time * 9)) % 3 ? 2 : 3);
    if (p >= 1 && (e.bit || !room.sw.some(o => !(F & o.bit)))) { const c = sin(time * 4) > -0.3 ? 5 : 6; R(386, e.a - 2, 14, 2, c); R(386, e.b, 14, 2, c); R(386, e.a, 2, h, c); D(376, e.a, 10, h, 5, i => (i - 374) * 0.45); }
  }
  // ---------- Schalter der Rätsel: Material des Zimmers, nur das Bedienteil in Aktionsfarbe (5 normal, 6 hell, 7 dunkel) ----------
  const GRIP = ["...000...", "..03330..", "...020...", "..05550..", ".0565570.", ".0565570.", "056555570", "056555570", "055555770", ".0577770.", "..00000..", "...3.2...", "..3.3.2..", "..3.2.2.."];
  const TOMEB = ["0000000000000", "0655555555570", "0533333333370", "0555555555570", "0555563655570", "0555633365570", "0556333336570", "0555633365570", "0555563655570", "0555555555570", "0555536355570", "0555536355570", "0555555555570", "0533333333370", "0555555555570", "0555633655570", "0555555555570", "0533333333370", "0577777777770", "0000000000000"];
  const BALLB = [".....00000.....", "...003555300...", "..03333533330..", ".0333332333330.", ".0333355533330.", "055235555532550", "055325555523550", "053335555533350", "033333555333320", "033332333233320", ".0332333332320.", ".0353333333520.", "..05553335520..", "...005533500...", ".....00000....."];
  const KEYB = ["..00000............", ".0655550...........", "065000550000000000.", "0550.0555666666665 0".replace(" ", ""), "0550.0555555555557 0".replace(" ", ""), "057000550000550550.", ".0577770...0570570.", "..00000.....00.00.."];
  function drawSwitch(o, t) {
    const x = o.x, y = o.y, k = since(o.bit, t), on = k >= 0; if (o.need && !(F & o.need) && o.k !== "socket") return;
    if (o.k === "cord") { // Zugschnur: gedrehtes Seil mit gedrechseltem Griff und Quaste
      const d = on ? 10 * Math.max(0, 1 - k * 2) + 3 : 0, sw = on ? 0 : sin(time * 1.6) * 2; R(x - 4, TOP, 9, 3, 0); R(x - 3, TOP, 7, 2, 2);
      for (let j = TOP + 3; j < y - 7 + d; j++) { const X = x + sw * (j - TOP) / (y - TOP); R(X, j, 2, 1, (j >> 1) & 1 ? 3 : 2); } S(GRIP, x - 4 + sw, y - 7 + d);
    } else if (o.k === "tome") { // Regalbrett: ein verziertes Buch steht heraus
      const q = on ? Math.max(0, 5 - k * 30) : 5; R(x - 36, y + 10, 72, 4, 0); R(x - 35, y + 10, 70, 1, 3); R(x - 35, y + 11, 70, 1, 2); for (const e of [-30, 27]) { R(x + e, y + 14, 3, 4, 0); }
      for (let i = -4; i < 5; i++) if (i) { const h = 18 - abs(i * 5 % 4), X = x + i * 7 - 3 + (i > 0 ? 1 : -1); frameBox(X, y + 10 - h, 7, h, abs(i) & 1 ? 1 : 2); R(X + 1, y + 13 - h, 5, 1, abs(i) & 1 ? 2 : 1); R(X + 1, y + 6, 5, 1, abs(i) & 1 ? 2 : 1); }
      if (!on) R(x - 5, y + 10 + q, 11, 1, 0); S(TOMEB, x - 6, y - 10 + q);
    } else if (o.k === "knob") { // Gasregler: emaillierte Platte, Skala, Drehknopf
      frameBox(x - 13, y - 13, 26, 26, 2); R(x - 12, y - 12, 24, 1, 3); D(x - 12, y + 6, 24, 6, 1, 6); for (const [a, b] of [[-11, -11], [9, -11], [-11, 9], [9, 9]]) R(x + a, y + b, 2, 2, 0);
      for (let i = 0; i < 7; i++) { const a = PI * 0.8 + i * PI * 0.233; R(x + Math.cos(a) * 10, y + sin(a) * 10, i % 3 ? 1 : 2, i % 3 ? 1 : 2, on && i < 5 ? 6 : 3); }
      disc(x, y, 7, 0); disc(x, y, 6, 7); disc(x, y - 1, 5, 5); if (on) { R(x - 1, y - 6, 3, 8, 0); R(x, y - 5, 1, 5, 3); } else { R(x - 6, y - 2, 8, 3, 0); R(x - 5, y - 1, 5, 1, 3); } R(x + 2, y - 5, 2, 1, 6);
    } else if (o.k === "plug") { // Kugelkette mit Porzellangriff, unten der Stöpsel
      const d = on ? -Math.min(30, k * 60) : 0, end = on ? y + 16 + d : 168, Y = y + d; for (let j = TOP; j < end; j += 4) { if (j > Y - 8 && j < Y + 6) continue; R(x, j, 3, 3, 0); R(x, j, 2, 2, 3); R(x + 1, j + 1, 1, 1, 2); }
      if (on) { R(x - 5, end, 13, 3, 0); R(x - 4, end + 1, 11, 1, 6); R(x - 3, end + 3, 9, 4, 0); R(x - 2, end + 3, 7, 3, 5); }
      disc(x + 1, Y, 7, 0); disc(x + 1, Y, 6, 5); disc(x + 1, Y, 3, 0); D(x - 2, Y - 3, 7, 7, 1, 5); for (let i = 0; i < 5; i++) R(x - 3 + i, Y - 5 + (i > 1 ? 0 : 1 - i + 1), 1, 1, 6); for (let i = 0; i < 5; i++) R(x + 1 + i, Y + 5 - (i > 2 ? i - 2 : 0), 1, 1, 7); R(x - 1, Y - 9, 5, 3, 0); R(x, Y - 8, 3, 1, 3);
    } else if (o.k === "light") { // Drehschalter aus Bakelit auf runder Platte, Leitung zur Decke
      for (let j = TOP; j < y - 10; j++) { R(x - 2, j, 5, 1, 0); R(x - 1, j, 2, 1, 2); } for (let j = TOP + 6; j < y - 12; j += 12) R(x - 4, j, 9, 3, 0);
      disc(x, y, 11, 0); disc(x, y, 10, 2); disc(x, y, 8, 1); for (const q of [-8, 8]) R(x + q, y, 1, 1, 0); disc(x, y, 5, 0); const a = on ? Math.min(1, k * 6) : 0; if (a < 0.5) { R(x - 2, y - 7, 5, 14, 0); R(x - 1, y - 6, 3, 12, 5); R(x - 1, y - 6, 1, 11, 6); R(x + 1, y - 4, 1, 10, 7); } else { R(x - 7, y - 2, 14, 5, 0); R(x - 6, y - 1, 12, 3, 5); R(x - 6, y - 1, 11, 1, 6); }
      R(x - 1, y + 7, 2, 2, on ? 6 : 7); const lx = 200; line(lx, TOP, lx, 28, 0); R(lx - 8, 28, 17, 3, 0); R(lx - 6, 26, 13, 3, 2); disc(lx, 33, 4, 0); disc(lx, 33, 3, on ? 6 : 1);
    } else if (o.k === "football") { const z = on ? k / 0.62 : 0; if (z < 1) { const X = x + (388 - x) * z, Y = y + 10 * z - sin(z * PI) * 24; S(BALLB, X - 7, Y - 8, on && fl(time * 14) & 1); } }
    else if (o.k === "lever") { // Stellhebel mit Zahnbogen auf gusseisernem Bock
      R(x - 4, y + 14, 9, FLOOR - y - 14, 0); R(x - 3, y + 14, 3, FLOOR - y - 14, 2); R(x + 1, y + 14, 2, FLOOR - y - 14, 1); for (let j = y + 24; j < FLOOR - 4; j += 12) { R(x - 4, j, 9, 3, 0); R(x - 3, j, 7, 1, 3); }
      R(x - 12, y + 14, 25, 3, 0); for (let i = -4; i <= 4; i++) { const a = i * 0.27, X = x + sin(a) * 12, Y = y + 13 - Math.cos(a) * 9; R(X - 1, Y - 1, 3, 3, 0); R(X, Y, 2, 2, i & 1 ? 2 : 3); } frameBox(x - 11, y + 9, 23, 7, 1); R(x - 10, y + 10, 21, 1, 2); for (const q of [-8, 7]) R(x + q, y + 12, 2, 2, 3);
      const a = (on ? Math.min(1, k * 7) * 2 - 1 : -1) * 0.8, X = x + sin(a) * 17, Y = y + 11 - Math.cos(a) * 17; line(x - 1, y + 11, X - 1, Y, 0, 4); line(x, y + 11, X, Y, 3, 2); disc(X, Y, 5, 0); disc(X, Y, 4, 5); R(X - 2, Y - 3, 3, 2, 6); R(X, Y + 2, 3, 1, 7); disc(x, y + 11, 2, 0);
    } else if (o.k === "grav") { // Schaltfläche der Raumstation: Achteck, Lampenkranz, Pfeilplatte
      for (let j = -12; j <= 12; j++) { const w = 12 - Math.max(0, abs(j) - 6); R(x - w, y + j, w * 2 + 1, 1, 0); if (abs(j) < 12) R(x - w + 1, y + j, w * 2 - 1, 1, 1); if (abs(j) < 12 && j < -4) R(x - w + 1, y + j, 2, 1, 2); } R(x - 5, y - 11, 11, 1, 2);
      const n = fl(time * 3) % 8; for (let i = 0; i < 8; i++) { const a = i * PI / 4 + PI / 8; R(x + Math.cos(a) * 9.4, y + sin(a) * 9.4, 2, 2, on ? 6 : i === n ? 5 : 2); }
      disc(x, y, 7, 0); disc(x, y, 6, on ? 7 : 5); if (!on) R(x - 3, y - 5, 6, 1, 6); const d = on ? 1 : -1; for (let j = 0; j < 4; j++) R(x - j, y + d * (4 - j), j * 2 + 1, 1, on ? 6 : 0); R(x - 1, y - (d > 0 ? 4 : 0), 3, 5, on ? 6 : 0);
    } else if (o.k === "key") { if (F & 2) return; const X = on ? me.x - me.face * 17 : x, Y = (on ? me.y + 5 : y) + sin(time * 3) * 2; S(KEYB, X - 9, Y - 4); }
    else if (o.k === "socket" && !on) { // Vorhängeschloss am Datentor
      const Y = y, u = F & o.need ? 5 : 2; R(373, Y - 14, 13, 3, 0); R(372, Y - 12, 4, 9, 0); R(383, Y - 12, 4, 9, 0); R(374, Y - 13, 11, 1, 3); R(373, Y - 12, 2, 8, 3); R(384, Y - 12, 2, 8, 3); frameBox(369, Y - 5, 21, 17, u); R(370, Y - 4, 19, 1, F & o.need ? 6 : 3); R(370, Y + 9, 19, 2, F & o.need ? 7 : 1); disc(379, Y + 1, 2, 0); R(378, Y + 2, 3, 6, 0); if (!(F & o.need)) return;
    } else if (o.k === "tap") { // Standrohr mit Handrad
      frameBox(x - 3, y + 4, 7, FLOOR - y - 4, 1); R(x - 2, y + 5, 2, FLOOR - y - 6, 2); for (const j of [16, 46, FLOOR - y - 6]) { frameBox(x - 5, y + j, 11, 5, 2); R(x - 4, y + j + 1, 9, 1, 3); } R(x + 4, y + 22, 9, 6, 0); R(x + 4, y + 23, 8, 3, 2); R(x + 9, y + 26, 5, 6, 0); R(x + 10, y + 26, 3, 5, 2); if (!on) { const q = mod(time * 0.8, 1); R(x + 11, y + 32 + q * q * 50, 1, 3, 3); }
      const a = 0.4 + (on ? Math.min(3, k * 9) : 0); disc(x, y, 11, 0); for (let i = 0; i < 40; i++) { const b = i * PI / 20; R(x + Math.cos(b) * 9 - 0.5, y + sin(b) * 9 - 0.5, 2, 2, b > PI && b < PI * 1.6 ? 6 : b < PI * 0.6 ? 7 : 5); } for (let i = 0; i < 5; i++) { const b = a + i * PI * 0.4; line(x, y, x + Math.cos(b) * 7, y + sin(b) * 7, 5, 2); } for (let i = 0; i < 5; i++) { const b = a + i * PI * 0.4 + PI * 0.2; R(x + Math.cos(b) * 5, y + sin(b) * 5, 1, 1, 1); } disc(x, y, 3, 0); disc(x, y, 2, 3);
    }
    // noch nicht betätigt: nur ab und zu ein kurzer Lichtreflex, nach längerem Suchen etwas öfter
    if (!on && mode === FLY) { const per = time - solvedAt > 14 ? 1.7 : 3.2, q = mod(rt + 1.2, per); if (q < 0.42) glint(x + 5, y - 5, q < 0.12 || q > 0.32 ? 1 : 3); }
  }
  function glint(x, y, n) { R(x - n, y, n * 2 + 1, 1, 6); R(x, y - n, 1, n * 2 + 1, 6); R(x, y, 1, 1, 3); }


  /** Feststehende Dinge */
  function still(o) {
    const x = o.x, y = o.y, w = o.w, h = o.h; if (o.k === "vent") { if (o.s === "grill") { R(x - 16, 156, 32, 10, 0); R(x - 14, 154, 28, 2, 3); line(x - 10, 166, x - 14, 172, 0, 2); line(x + 9, 166, x + 13, 172, 0, 2); return; } if (o.s === "chimney") { frameBox(x - 14, 132, 28, 40, 1); for (let j = 0; j < 5; j++) R(x - 13, 139 + j * 7, 26, 1, 2); frameBox(x - 16, 128, 32, 5, 3); return; } for (const Y of room.flip ? [TOP - 1, FLOOR] : [FLOOR]) { const u = Y < 90; R(x - 18, Y - (u ? 0 : 1), 36, 5, 0); for (let i = 0; i < 8; i++) R(x - 16 + i * 4, Y + (u ? 1 : 0), 2, 3, 3); } return; }
    if (o.k === "goal") { frameBox(x - 2, y + 30, 5, FLOOR - y - 30, 2); return; }
    if (o.k !== "box" && o.k !== "deco" || o.off) return; const s = o.s;
    if (s === "board") { R(x - 2, y, w + 4, h, 0); R(x - 1, y + 1, w + 2, 2, 2); R(x + 3, y + 5, 3, 5, 0); R(x + w - 6, y + 5, 3, 5, 0); }
    else if (s === "crate") { for (let j = 0; j < 3; j++) { frameBox(x, y + j * 18, w, 18, 2); line(x + 2, y + j * 18 + 2, x + w - 4, y + j * 18 + 14, 1, 2); R(x + 1, y + j * 18 + 1, w - 2, 1, 3); } }
    else if (s === "beam") { frameBox(x, y, w, h, 2); for (let j = 0; j < h; j += 9) R(x + 2, y + j, w - 6, 1, 1); disc(x + w / 2, y + h - 4, 2, 4); }
    else if (s === "stove") { frameBox(x, y, w, h, 3); R(x + 3, y + 3, w - 6, 5, 2); for (let i = 0; i < 4; i++) disc(x + 12 + i * 18, y + 5, 2, 0); frameBox(x + 14, y + 13, w - 28, h - 17, 0); D(x + 16, y + 15, w - 32, h - 21, 1, 9); const p = x + 32; frameBox(p - 13, y - 13, 26, 13, 2); R(p - 12, y - 12, 24, 2, 3); R(p + 12, y - 9, 8, 3, 0); R(p - 20, y - 9, 8, 3, 0); }
    else if (s === "pan") { R(x + w / 2 - 1, y, 2, h - 14, 3); disc(x + w / 2, y + h - 8, 7, 0); disc(x + w / 2, y + h - 8, 5, 2); }
    else if (s === "counter" || s === "desk") { frameBox(x, y, w, 6, 3); frameBox(x + 3, y + 6, w - 6, h - 6, s === "desk" ? 2 : 1); for (let i = 0; i < 2; i++) { frameBox(x + 7 + i * (w - 6) / 2, y + 11, (w - 6) / 2 - 8, h - 17, 2, 0); R(x + 7 + i * (w - 6) / 2 + (w - 6) / 4 - 6, y + 15, 5, 2, 3); } if (s === "counter") { frameBox(x + 10, y - 13, 24, 13, 3); R(x + 12, y - 11, 20, 3, 2); R(x + 31, y - 8, 5, 3, 4); } }
    else if (s === "tub") { R(x, y, w, 5, 0); R(x + 1, y + 1, w - 2, 3, 3); for (let j = 0; j < h - 11; j++) { const q = fl(j * j / 60); R(x + 3 + q, y + 5 + j, w - 6 - q * 2, 1, j < 3 ? 2 : 3); } R(x + 10, y + h - 7, 8, 7, 0); R(x + w - 18, y + h - 7, 8, 7, 0); for (let i = 0; i < 12; i++) disc(x + 6 + i * 8, y - 1, 4, 3); line(x + w - 8, y - 16, x + w - 8, y, 0, 3); R(x + w - 18, y - 16, 12, 3, 0); }
    else if (s === "cabinet") { frameBox(x, y, w, h, 3); frameBox(x + 4, y + 4, w - 8, h - 8, 2); D(x + 5, y + 5, w - 10, h - 10, 3, (i, j) => (i + j - x - y) * 0.3); }
    else if (s === "shelf") { frameBox(x, y, w, h, 2); for (let i = 0; i < fl(w / 6) - 1; i++) frameBox(x + 3 + i * 6, y + 2 + i % 3, 6, h - 6 - i % 3, [3, 4, 1][i * 5 % 3]); R(x, y + h - 4, w, 4, 0); R(x + 1, y + h - 3, w - 2, 1, 3); }
    else if (s === "pipe") { frameBox(x, y, w, h, 2); R(x + 3, y, 2, h, 3); frameBox(x - 3, y + h - 8, w + 6, 8, 2); }
    else if (s === "sofa") { frameBox(x, y + 6, w, h - 6, 2); frameBox(x + 6, y, w - 12, 20, 2); R(x + 8, y + 2, w - 16, 2, 3); frameBox(x - 0, y + 12, 12, h - 12, 2); frameBox(x + w - 12, y + 12, 12, h - 12, 2); R(x + 12, y + 22, w - 24, 2, 0); }
    else if (s === "castle") { frameBox(x, y + 10, w, h - 10, 2); for (let i = 0; i < 4; i++) frameBox(x + i * 12, y, 8, 12, 2); R(x + 15, y + 34, 14, 26, 0); disc(x + 22, y + 34, 7, 0); R(x + 6, y + 18, 5, 8, 3); R(x + 33, y + 18, 5, 8, 3); }
    else if (s === "rocket") { R(x + 3, y + 8, w - 6, h - 12, 0); R(x + 4, y + 9, w - 8, h - 14, 3); for (let j = 0; j < 9; j++) R(x + 4 + j, y + 8 - j, w - 8 - j * 2, 1, 4); disc(x + w / 2, y + 18, 4, 0); disc(x + w / 2, y + 18, 2, 2); R(x, y + h - 16, 4, 16, 4); R(x + w - 4, y + h - 16, 4, 16, 4); }
  }
  /** Bewegliche Dinge */
  function live(o, t, hotP) {
    const x = o.x, tick = fl(time * 12), soft = o.k === "vent" || o.k === "steam" || o.k === "bubble" || o.k === "water"; if (soft && hotP) return; if (!hotP && !soft && o.k !== "candle" && o.k !== "train" && o.k !== "goal") return; switch (o.k) {
      case "vent": case "steam": case "candle": case "train": {
        const col = (cx, y0, y1, w, on) => { if (!on) return; { const a = fl(Math.min(y0, y1)), b = fl(Math.max(y0, y1)), sh = fl(time * 26) & 7; g.fillStyle = C[2]; for (let y = a; y < b; y += 4) { const j = flipped() ? y + sh % 4 : y - sh % 4 + 3; for (let q = -w + ((y >> 2) & 1) * 3; q < w; q += 6) g.fillRect(fl(cx + q), j, 1, 2); } R(cx - w - 1, a, 1, b - a, 2); R(cx + w, a, 1, b - a, 2); } for (let i = 0; i < 9; i++) { const k = mod(time * 0.9 + i / 9, 1), y = flipped() ? y1 + k * (y0 - y1) : y0 - k * (y0 - y1), px = cx + sin(i * 2.4 + time * 3) * w * 0.7; R(px, y, 1, 5 + i % 3 * 2, 3); R(px - 1, y + (flipped() ? 6 : 1), 3, 1, 3); } };
        if (o.k === "vent") col(x, flipped() ? FLOOR - 4 : o.s ? 126 : FLOOR - 4, TOP + 6, VW, true);
        if (o.k === "steam") { for (let j = 0; j < 5; j++) R(x - 14 + (j & 1), o.y + 30 + j * 2, 46, 1, (j + tick) % 4 ? 4 : 3); for (let i = 0; i < 5; i++) R(x - 10 + i * 5, o.y + 12 - (tick + i) % 3, 3, 4, 4); col(x, o.y - 4, TOP + 6, VW, true); for (let i = 0; i < 8; i++) { const k = mod(time * 0.8 + i / 8, 1); disc(x + sin(i * 2 + time * 2) * 8, o.y - k * 88, 2 + k * 4, i & 1 ? 3 : 2); } }
        if (o.k === "train") { const tx = trainX(o, t), run = since(1, t) >= 0 && tx < 318, y = FLOOR; if (!hotP) { R(7, y - 1, 380, 1, 3); for (let i = 0; i < 38; i++) R(8 + i * 10, y + 1, 5, 2, 0); } else { frameBox(tx - 18, y - 13, 36, 11, 4); frameBox(tx - 18, y - 21, 14, 14, 2); R(tx - 15, y - 18, 8, 5, 3); frameBox(tx + 8, y - 20, 6, 8, 0); for (const q of [-12, 0, 12]) { disc(tx + q, y - 3, 3, 0); R(tx + q, y - 4 + (run ? tick & 1 : 0), 1, 1, 3); } return; } col(tx, y - 24, TOP + 6, 17, true); for (let i = 0; i < 9; i++) { const k = mod(time * 0.7 + i / 9, 1); disc(tx + sin(i * 2 + time * 3) * 8, y - 24 - k * 118, 2 + k * 4, i & 1 ? 3 : 2); } }
        if (o.k === "candle") { if (!hotP) return col(x, o.y - 18, o.y - 92, 9, true); R(x - 3, o.y - 9, 6, 9, 0); R(x - 2, o.y - 8, 4, 8, 3); disc(x, o.y - 13, 3, 4); R(x - 1, o.y - 18 - (tick & 1), 2, 4, 4); R(x - 1, o.y - 13, 2, 3, 3); }
      } break;
      case "water": { const y = fl(waterY(o, t)); if (y >= FLOOR) break; C = room.sol; const run = since(1, t) >= 0; for (let j = y; j < FLOOR; j += 2) { R(7, j, 380, 1, (j - y) % 8 < 2 ? 3 : 2); } R(7, y, 380, 2, 3); for (let i = 0; i < 19; i++) R(8 + i * 20 + fl(sin(time * 3 + i) * 4), y - 1, 9, 1, 3); if (run) for (let i = 0; i < 12; i++) { const a = time * 9 + i, q = i * 1.6; R(226 + Math.cos(a) * q * 1.6, FLOOR - 8 + sin(a) * q * 0.3, 3, 1, 3); } C = room.pal; } break;
      case "box": if (o.s === "tower") { const n = 7, z = since(1, t) - 2.7, B = "BLOCKAE"; for (let i = 0; i < n; i++) { const w = o.w, y = FLOOR - 21 * (i + 1) - 1, q = z > 0 ? 1 : 0, X = o.x + (q ? sin(i * 2.7) * 16 * Math.min(1, z * 2) : i & 1 ? 1 : -1), Y = q ? Math.min(FLOOR - 8 - i % 2 * 5, y + z * z * 260) : y; if (z > 1.2 && i > 3) continue; frameBox(X, Y, q ? 14 : w, q ? 14 : 21, [4, 3, 2][i % 3]); T(B[i], X + (q ? 7 : w / 2), Y + (q ? 4 : 6), i % 3 === 1 ? 0 : 3, q ? 1 : 2, 1); } } break;
      case "toast": { const j = jump(ph(o, t)), y = o.y - j * o.h; if (j > 0.02) { frameBox(x - 6, y - 6, 12, 12, 2); R(x - 4, y - 4, 8, 8, 3); R(x - 2, y - 2, 4, 3, 2); } else if (ph(o, t) > 0.8) R(x - 5, o.y - 8, 10, 2, tick & 1 ? 4 : 3); } break;
      case "drip": { const k = ph(o, t), y = TOP + 4 + Math.max(0, (k - 0.3) / 0.7) * 146, s = k < 0.3 ? 1 + k * 7 : 3; disc(x, y, s, 0); disc(x, y, s - 1, 3); if (k > 0.3) R(x, y - 5, 1, 3, 3); R(x - 5, TOP, 10, 3, 0); } break;
      case "book": { const k = ph(o, t), iy = k < 0.4 ? 0 : (k - 0.4) * (k - 0.4) * 420, q = k > 0.25 && k < 0.4 ? (tick & 1) * 2 - 1 : 0; if (iy < 128) { if (k < 0.4) { frameBox(x - 4 + q, o.y - 4, 8, 14, 4); R(x - 2 + q, o.y - 1, 4, 2, 3); } else { frameBox(x - 8, o.y + iy, 16, 9, 4); R(x - 6, o.y + iy + 6, 12, 2, 3); if (tick & 1) { line(x - 8, o.y + iy, x - 12, o.y + iy - 4, 3); line(x + 7, o.y + iy, x + 11, o.y + iy - 4, 3); } } } } break;
      case "balloon": { const y = FLOOR + 14 - ph(o, t) * 190, bx = x + sin(t * 1.7 + x) * 6; disc(bx, y, 8, 0); disc(bx, y, 7, 4); R(bx - 4, y - 4, 2, 3, 3); for (let i = 0; i < 16; i++) R(bx + sin(i * 0.7 + time * 4) * 1.6, y + 9 + i, 1, 1, 3); } break;
      case "paw": { const k = ph(o, t), e = k > 0.55 ? sin((k - 0.55) / 0.45 * PI) : 0, y = o.y - e * o.h; if (e > 0.02) { R(x - 5, y, 10, o.y - y + 2, 0); R(x - 4, y, 8, o.y - y + 2, 2); for (let j = 6; j < o.y - y; j += 9) R(x - 4, y + j, 8, 3, 1); disc(x, y + 2, 6, 0); disc(x, y + 2, 5, 3); for (const q of [-4, 0, 4]) line(x + q, y - 5, x + q, y - 2, 4); }
        const ey = o.y - 4, bl = mod(time, 3) < 0.12; for (const s of [-1, 1]) { const ex = x + 26 + s * 6; if (s < 0) { R(ex - 6, ey - 3, 24, 9, 0); R(ex - 5, ey - 9, 4, 7, 0); R(ex + 13, ey - 9, 4, 7, 0); } } for (const s of [-1, 1]) R(x + 26 + s * 6 - 2, ey + (bl ? 1 : -1), 4, bl ? 1 : 4, 4); if (k > 0.4 && k < 0.58) T("!", x, o.y - 14, 4, 2, 1, 0); } break;
      case "flame": { const on = pulsOn(o, t), pre = !on && mod(t + (o.ph || 0), o.per) > o.per - 0.45; frameBox(x - 8, FLOOR - 4, 16, 5, 2); if (on) for (let i = 0; i < 16; i++) { const k = i / 16, y = FLOOR - 4 - k * o.h; disc(x + sin(i * 1.9 + time * 26) * 3 * k, y, 5 - k * 4, k < 0.45 ? 3 : 4); } else if (pre) { disc(x, FLOOR - 7, 2 + (tick & 1), 4); } } break;
      case "sprink": { const on = pulsOn(o, t); R(x - 4, FLOOR - 6, 8, 6, 0); R(x - 2, FLOOR - 8, 4, 3, 2); if (on) { for (let j = 0; j < o.h - 6; j += 3) R(x - 1 + (fl(j / 3 + time * 20) & 1), FLOOR - 8 - j, 2, 3, (j + tick * 3) % 9 ? 3 : 2); for (let i = 0; i < 26; i++) { const k = mod(time * 2.2 + i / 26, 1); R(x + sin(i * 4) * (1 + k * 6), Math.max(TOP, FLOOR - 8 - sin(k * PI * 0.62) * o.h), 2, 3, i & 1 ? 3 : 2); } } } break;
      case "ghost": { const a = ph(o, t) * 2 * PI, X = x + sin(a) * o.ax, Y = o.y + sin(a * 2) * o.ay; disc(X, Y - 2, 8, 3); R(X - 8, Y - 2, 17, 9, 3); for (let i = 0; i < 4; i++) R(X - 8 + i * 5 - (tick >> 1 & 1), Y + 7, 3, 2, 3); R(X - 4, Y - 4, 2, 4, 0); R(X + 3, Y - 4, 2, 4, 0); R(X - 1, Y + 2, 3, 3, 0); } break;
      case "bug": { const Y = o.y + sin(ph(o, t) * 2 * PI) * o.ay; disc(x, Y, 6, 4); R(x - 1, Y - 6, 2, 12, 0); for (const s of [-1, 1]) for (let i = -1; i < 2; i++) line(x + s * 6, Y + i * 4, x + s * 10, Y + i * 5 + (tick & 1), 4); R(x - 4, Y - 3, 2, 2, 3); R(x + 3, Y - 3, 2, 2, 3); } break;
      case "gate": { const c = 97 + sin(ph(o, t) * 2 * PI) * 34, a = c - o.gap / 2, b = c + o.gap / 2; for (const [y0, y1] of [[TOP, a], [b, FLOOR]]) { frameBox(x - 5, y0, 10, y1 - y0, 2); for (let j = y0 + 3; j < y1 - 2; j += 5) R(x - 2, j, 4, 2, (j + tick & 7) < 3 ? 4 : 0); } R(x - 9, a - 4, 18, 4, 4); R(x - 9, b, 18, 4, 4); } break;
      case "planet": { const a = ph(o, t) * 2 * PI, X = x + Math.cos(a) * o.rr, Y = o.y + sin(a) * o.rr; for (let i = 0; i < 20; i++) R(x + Math.cos(i * 0.314) * o.rr, o.y + sin(i * 0.314) * o.rr, 1, 1, 2); disc(x, o.y, o.r, 4); D(x - o.r, o.y - o.r, 0, 0, 2, 0); R(x - o.r + 2, o.y - 2, o.r * 2 - 5, 2, 3); R(x - o.r + 4, o.y + 4, o.r * 2 - 9, 2, 0); disc(X, Y, 4, 0); disc(X, Y, 3, 3); } break;
      case "crow": { const X = 430 - ph(o, t) * 460, Y = o.y + sin(t * 2.6) * 20, f = tick % 4 < 2; line(X, Y, X + 10, Y + (f ? -11 : 7), 1, 4); line(X + 2, Y, X + 14, Y + (f ? -6 : 3), 2, 3); disc(X, Y, 5, 0); disc(X, Y, 4, 1); R(X - 9, Y - 2, 5, 3, 3); R(X - 3, Y - 2, 1, 1, 3); } break;
      case "bubble": { const k = ph(o, t), y = o.y - k * 104, r = k < 0.94 ? Math.min(13, 4 + k * 40) : 15; if (k < 0.94) { D(x - r | 0, y - r | 0, r * 2 | 0, r * 2 | 0, 3, (i, j) => Math.hypot(i - x, j - y) < r ? 3 : 0); for (let i = 0; i < 44; i++) { const a = i * 0.1428; R(x + Math.cos(a) * r, y + sin(a) * r, 1, 1, 3); } R(x - 6, y - 7, 4, 2, 3); R(x - 8, y - 4, 2, 3, 3); } else for (let i = 0; i < 8; i++) R(x + Math.cos(i * 0.785) * 17, y + sin(i * 0.785) * 17, 2, 2, 3); } break;
      case "goal": { if (hotP) break; const y = o.y, w = sin(time * 6) > 0 ? 1 : 0; frameBox(x - 18, y - 6, 38, 36, 5); R(x - 16, y - 9, 34, 4, 0); R(x - 15, y - 8, 32, 3, 6); R(x - 17, y + 27, 36, 2, 7); R(x - 20, y + 4, 4, 13, 0); R(x - 13, y + 5, 22, 5, 0); R(x - 13, y + 11, 24, 1, 3); T("POST", x + 2, y + 17, 0, 2, 1); line(x + 21, y + 14, x + 21, y - 14, 0, 2); R(x + 21, y - 14, 10, 7, 3); } break;
    }
  }

  function flyer() {
    if (mode === CRASH) { const f = mt * mt * 190 * (flipped() ? -1 : 1), y = clamp(me.y + f - mt * 30, TOP, FLOOR - 4); if (why === "drip") S(PLANE, me.x - 11, y, me.face < 0, 1.6); else S(BALL, me.x - 3, y - 3); return; }
    if (mode === WIN) { const k = Math.min(1, mt * 2.2), o = room.o[room.o.length - 1]; if (k < 1) S(PLANE, me.x - 11 + (o.x - 8 - me.x) * k, me.y - 6 + (o.y + 7 - me.y) * k, false, 0); return; } if (mode === LOSE && why !== "time") return;
    if (tape) { const c = tapeBlink(); R(me.x - 13, me.y - 8, 26, 1, c); R(me.x - 13, me.y + 8, 26, 1, c); R(me.x - 14, me.y - 7, 1, 15, c); R(me.x + 13, me.y - 7, 1, 15, c); }
    if (me.grace > 0 && fl(time * 20) & 1) return; S(PLANE, me.x - 11, me.y - 6, me.face < 0, me.tilt);
  }
  const tapeBlink = () => fl(time * 8) & 1 ? 5 : 3;
  function bar() {
    R(0, 0, LW, TOP - 2, 0); R(0, TOP - 3, LW, 1, 3); const nm = L(room.de, room.en); T((ri + 1) + "/" + ROOMS, 5, 5, 5, 2); T(nm, ri > 8 ? 49 : 41, nm.length > 15 ? 8 : 5, 3, nm.length > 15 ? 1 : 2);
    const rest = Math.max(0, Math.ceil(SHIFT - time)), hot = rest <= 15 && mode < WIN; const w = T(rest, 342, 5, hot && fl(time * 4) & 1 ? 3 : hot ? 4 : 3, 2, 2); void w; disc(323 - (rest > 99 ? 8 : 0) - 10, 9, 5, 3); const cx = 313 - (rest > 99 ? 8 : 0); R(cx, 6, 1, 4, 0); R(cx, 9, 3, 1, 0);
    for (let i = 0; i < SHEETS - 1; i++) { const x = 270 + i * 10; if (i < sheets - 1) { R(x, 4, 7, 10, 3); R(x + 1, 6, 5, 1, 1); R(x + 1, 8, 5, 1, 1); R(x + 1, 10, 3, 1, 1); } else { R(x, 13, 7, 1, 2); } } if (tape) S(TAPE, 252, 4);
  }
  function low() {
    C = room.pal; if (!bg) { bg = makeCv(LW, LH); g = bg.getContext("2d"); paint(); g = G2; } g = G2; g.drawImage(bg, 0, 0);
    if (room.flip) { const y = flipped() ? TOP - 2 : FLOOR; C = room.sol; R(7, y, 380, 5, 4); for (let i = 0; i < 47; i++) R(8 + i * 8 + (fl(time * 8) & 7), y, 3, 5, 0); C = room.pal; }
    for (const o of room.o) if (act(o, rt)) live(o, rt, false); hotBegin(); for (const o of room.o) if (act(o, rt) || o.s === "tower") live(o, rt, true); hotEnd(G2); drawExit(rt); for (const o of room.sw) if (o.k !== "key") drawSwitch(o, rt);
    room.st.forEach((s, i) => { if (!got[i]) { const b = fl(sin(time * 5 + i) * 1.5); R(s[0] - 5, s[1] - 5 + b, 11, 11, 0); S(STAMP, s[0] - 4, s[1] - 4 + b); } }); if (item) { S(TAPE, item.x - 6, item.y - 4 + fl(sin(time * 5) * 2)); }
    if (room.dark && since(1, rt) < 0.25) shade(); for (const o of room.sw) if (o.k === "key") drawSwitch(o, rt); flyer(); for (const d of dust) if (d.t > 0) R(d.x, d.y, d.t > 0.25 ? 2 : 1, d.t > 0.25 ? 2 : 1, d.c);
    bar(); if (ri === 0 && rt < 4.2 && time < 6 && mode === FLY) { const k = fl(time * 3) & 1; T(L("HALTEN: LINKS / RECHTS", "HOLD: LEFT / RIGHT"), 200, 96, 3, 2, 1, 0); T(L("WARME LUFT TRÄGT DICH", "WARM AIR LIFTS YOU"), 200, 112, 5, 2, 1, 0); S(["..4", ".44", "444", ".44", "..4"], 14 - k * 2, 100); S(["4..", "44.", "444", "44.", "4.."], 383 + k * 2, 100); }
    if (rt < 1.5 && ri > 0 && mode === FLY) T(L(room.de, room.en), 200, 84 - Math.max(0, rt - 1.1) * 40, 3, 3, 1, 0); if (noteT > 0) T(note, 200, 150, 5, 2, 1, 0);
    if (mode === WIPE) { const k = mt / 0.42 * 1.25; g.fillStyle = "#000"; for (let j = 0; j < 9; j++) for (let i = 0; i < 20; i++) { const s = clamp((k - i / 20 * 0.7) * 3, 0, 1) * 21; if (s > 0) g.fillRect(i * 20 + 10 - s / 2, j * 20 + 10 - s / 2, s, s); } } else if (rt < 0.3 && ri > 0 && mode === FLY) { g.fillStyle = "#000"; for (let j = 0; j < 9; j++) for (let i = 0; i < 20; i++) { const s = clamp(1 - (rt / 0.3 * 1.4 - i / 20 * 0.4), 0, 1) * 21; if (s > 0) g.fillRect(i * 20 + 10 - s / 2, j * 20 + 10 - s / 2, s, s); } }
    if (mode === WIN && !sent) { T(L("ZUGESTELLT!", "DELIVERED!"), 200, 52, 3, 5, 1, 0); T(L("RESTZEIT ", "TIME LEFT ") + Math.ceil(SHIFT - time) + "   " + L("BLÄTTER ", "SHEETS ") + sheets, 200, 88, 3, 2, 1, 0); } if (mode === LOSE && !sent) { T(why === "time" ? L("DIE POST IST WEG!", "THE MAIL IS GONE!") : L("KEIN PAPIER MEHR!", "OUT OF PAPER!"), 200, 66, 4, 4, 1, 0); }
  }
  /** Keller ohne Licht: hell ist es nur um Flieger, Flammen, Lüftungen und den Schalter */
  function shade() { const fk = since(1, rt) >= 0 ? 3 : 1, Li = [[me.x, me.y, 27 * fk], [230, 62, (13 + sin(time * 2.2) * 2) * fk]]; for (const o of room.o) { if (o.k === "flame") Li.push([o.x, FLOOR - 24, pulsOn(o, rt) ? 56 : 14]); if (o.k === "vent") Li.push([o.x, FLOOR - 4, 17]); } g.fillStyle = C[0]; for (let j = TOP; j < FLOOR; j += 4) for (let i = 0; i < LW; i += 4) { let m = 9; for (const l of Li) { const d = Math.hypot(i + 2 - l[0], j + 2 - l[1]) / l[2]; if (d < m) m = d; } if (m > 1.25) g.fillRect(i, j, 4, 4); else if (m > 0.85) { g.fillRect(i, j, 2, 2); g.fillRect(i + 2, j + 2, 2, 2); } } }

  function render(x) {
    const W = host.w, H = host.h;
    if (!cv) { cv = makeCv(LW, LH); if (!cv) { x.fillStyle = "#1d1016"; x.fillRect(0, 0, W, H); return; } G2 = cv.getContext("2d"); scan = makeCv(W, H); const s = scan.getContext("2d"); s.fillStyle = "rgba(0,0,0,0.13)"; for (let y = 3; y < H; y += 4) s.fillRect(0, y, W, 1); s.fillStyle = "rgba(255,255,255,0.05)"; for (let y = 0; y < H; y += 4) s.fillRect(0, y, W, 1); }
    low(); x.imageSmoothingEnabled = false; x.drawImage(cv, 0, 0, W, H); x.imageSmoothingEnabled = true; if (host.quality !== 0) x.drawImage(scan, 0, 0);
  }
  const intensity = () => clamp(time / SHIFT * 0.85 + (SHIFT - time < 15 ? 0.15 : 0), 0, 1);

  // Eigene Musik: Schleich-Swing in d-Moll für zwei Rechteckstimmen
  const song = {
    bpm: 118, bpmMax: 150, root: 50, scale: Scales.HARM_MINOR, progression: [0, 0, 3, 0, 4, 4, 0, 0, 5, 5, 3, 3, 0, 4, 0, 4],
    leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12, drums: Drums.SHUFFLE, bassStyle: BassStyle.WALK, swing: 0.28, density: 0.5, leadOctave: 1, echo: 0.16, vibrato: 0.2, seed: 1994,
    tune: {
      lead: `
        d5 . . f5 . . a5 . - . g#5 . a5 . . . |
        - . d5 . f5 . e5 . d5 . . . - . . . |
        g5 . . a#5 . . d6 . - . c#6 . d6 . . . |
        a5 . . f5 . . d5 . - . . . - . . . |
        e5 . . g5 . . a5 . - . a#5 . a5 . . . |
        - . e5 . g5 . f5 . e5 . . . c#5 . . . |
        d5 . f5 . a5 . d6 . c#6 . . a5 . . f5 . |
        d5 . . . - . . . a5 . g#5 . a5 . - . |
        a#5 . . d6 . . f6 . - . e6 . d6 . . . |
        a#5 . . . a5 . . . g5 . . . f5 . . . |
        g5 . a#5 . d6 . . . c#6 . d6 . a#5 . . . |
        g5 . . f5 . . e5 . g5 . . . - . . . |
        f5 . a5 . d6 . a5 . f5 . a5 . d6 . . . |
        e5 . a5 . c#6 . a5 . e5 . a5 . c#6 . . . |
        d6 . . c#6 . . c6 . b5 . . a#5 . . a5 . |
        g#5 . . . a5 . . . c#5 . e5 . a5 . - .`,
      harmony: `
        - . a4 . - . a4 . - . a4 . - . f4 . |
        - . a4 . - . a4 . - . f4 . - . a4 . |
        - . a#4 . - . a#4 . - . d5 . - . a#4 . |
        - . a4 . - . a4 . - . f4 . - . a4 . |
        - . c#5 . - . c#5 . - . e5 . - . c#5 . |
        - . g4 . - . g4 . - . c#5 . - . a4 . |
        - . a4 . - . f5 . - . a4 . - . a4 . |
        - . f4 . - . a4 . - . f4 . - . a4 . |
        - . f5 . - . f5 . - . a#4 . - . f5 . |
        - . d5 . - . d5 . - . a#4 . - . d5 . |
        - . d5 . - . a#4 . - . d5 . - . d5 . |
        - . a#4 . - . a#4 . - . d5 . - . a#4 . |
        - . a4 . - . f5 . - . a4 . - . f5 . |
        - . c#5 . - . e5 . - . c#5 . - . e5 . |
        - . f5 . - . f5 . - . d5 . - . d5 . |
        - . c#5 . - . c#5 . - . a4 . - . c#5 .`,
      bassA: "x . . . 5 . . . x . . . 5 . . .", bassB: "x . . . 5 . . . x . x . 5 . X .",
      stabs: "....x.......x... | ....x.....x.....", kick: "x.......x.......", snare: "....x.......x...", hat: "x..xx..xx..xx..x",
      harmonyWave: Wave.PULSE12, bassOctave: 1, bassGain: 0.8, leadGain: 1, sparkle: false
    }
  };
  const sfx = [
    { wave: Wave.PULSE25, f0: 600, f1: 600, dur: 0.05, vol: 0.1 },                                 // 0 frei
    { wave: Wave.NOISE, f0: 900, f1: 2000, dur: 0.22, vol: 0.09, noise: 1 },                       // 1 Aufwind
    { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.24, vol: 0.18, arp: [0, 7, 12] },               // 2 nächstes Zimmer
    { wave: Wave.NOISE, f0: 2600, f1: 500, dur: 0.28, vol: 0.32, noise: 1, crush: 0.5 },           // 3 zerknüllt
    { wave: Wave.NOISE, f0: 1500, f1: 3600, dur: 0.5, vol: 0.28, noise: 0.95, crush: 0.3 },        // 4 verbrannt
    { wave: Wave.SINE, f0: 900, f1: 220, dur: 0.3, vol: 0.26 },                                    // 5 nass
    { wave: Wave.SAW, f0: 520, f1: 780, dur: 0.38, vol: 0.2, vibrato: 0.8 },                       // 6 Katze
    { wave: Wave.PULSE50, f0: 220, f1: 660, dur: 0.22, vol: 0.2, crush: 0.3 },                     // 7 Klebeband hält
    { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.5, vol: 0.2, arp: [0, 4, 7, 12, 16] },          // 8 Satz, Ziel
    { wave: Wave.SAW, f0: 330, f1: 70, dur: 0.9, vol: 0.26, vibrato: 0.4 },                        // 9 aus
    { wave: Wave.NOISE, f0: 3200, f1: 1600, dur: 0.14, vol: 0.18, noise: 1 },                      // 10 neues Blatt
    ...[0, 2, 4, 7, 9].map(n => ({ wave: Wave.PULSE12, f0: 880 * Math.pow(2, n / 12), f1: 880 * Math.pow(2, n / 12), dur: 0.16, vol: 0.18, arp: [0, 12] })) // 11–15 Briefmarken
  ];
  const game = {
    info: { id: 24, key: "midnightairmail", title: "Midnight Airmail", inspiredBy: "Glider PRO (1994)",
      howToDe: "Links/rechts halten: fliegen. Warme Luft hebt dich. Bring den Brief zur Post!",
      howToEn: "Hold left or right to fly. Warm air lifts you. Get the letter to the mailbox!" },
    theme: { bg: "#1d1430", panel: "rgba(60,36,84,0.85)", text: "#ffe9c8", accent: "#ffb84d", accent2: "#ff6f7d", font: "bold monospace" },
    portrait: false, song, sfx, host: null, reset, update, render, intensity,
    touchDown(id, x) { press.set(id, x); keys(); }, touchMove(id, x) { if (press.has(id)) { press.set(id, x); keys(); } }, touchUp(id) { press.delete(id); keys(); },
    debug() { return { PLAN, press1, act, setF(f, t) { F = f; FT[0] = t[0]; FT[1] = t[1]; }, get F() { return F; }, get FT() { return FT; }, get item() { return item; }, me, glide, deadly, airAt, trainX, get room() { return room; }, set room(r) { room = r; bg = null; }, get rt() { return rt; }, set rt(v) { rt = v; }, get mode() { return mode; }, get ri() { return ri; }, get sheets() { return sheets; }, get time() { return time; }, get total() { return total; }, get got() { return got; }, get why() { return why; }, FLY, WIN }; }
  };
  Arcade.register(game);
})();
