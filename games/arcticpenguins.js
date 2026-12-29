"use strict";
(function () {
  // Arctic Penguins – inspiriert von Tiny Wings (2011). Vierte Fassung.
  // Wie das Vorbild ohne Hindernisse: Halten = schwer (bergab schnell, in der Luft sofort Sturzflug), Loslassen = leicht (Rampe trägt, Flügel auf, gleiten).
  // Eine Marke zeigt laufend, wo der Pinguin mit der jetzigen Haltung landet. Gegner ist allein die Nacht.
  // Fünf Inseln in fester Folge, die Hügel wechseln täglich und sind an einem Tag für alle gleich. Die Nacht ist spätestens nach 72 s am Ziel.
  const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k;

  // Alle Längen in u (= Bildhöhe), y nach unten, 0 = oberer Rand, 1 = unterer Rand
  const G = 1.9, DIVE = 3.4, VMIN = 0.42, VMAX = 3.0, VFEV = 3.4, WATER = 0.95, DAY = 46, LATE = 72;
  const NAMES = [["Morgenküste", "Morning Coast"], ["Robbenschollen", "Seal Floes"], ["Eishöhle", "Ice Cave"], ["Schneesturm", "Blizzard"], ["Polarlicht-Berge", "Aurora Peaks"]];
  // Hügel je Insel: halbe Länge von/bis, Höhenunterschied von/bis
  const SHAPE = [[0.62, 0.78, 0.23, 0.30], [0.47, 0.58, 0.18, 0.24], [0.56, 0.84, 0.20, 0.31], [0.68, 0.90, 0.31, 0.40], [0.84, 1.08, 0.38, 0.48]];

  let segs = [], objs = [], END = 0, LIP = 0, marks = [], seg = 0, gY = 0, gS = 0, wet = false, rs = 1;
  const cr = () => { rs = (rs + 0x6D2B79F5) >>> 0; let q = rs; q = Math.imul(q ^ (q >>> 15), q | 1); q ^= q + Math.imul(q ^ (q >>> 7), q | 61); return ((q ^ (q >>> 14)) >>> 0) / 4294967296; };
  const rr = (a, b) => a + cr() * (b - a);

  function daySeed() { const d = new Date(); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); }

  /** Insel ab x mit n Hügeln; endet als Absprungrampe. */
  function island(x, th, n, opt) {
    const S = SHAPE[th], X = [x], Y = [rr(0.5, 0.56)]; let y = Y[0];
    for (let i = 0; i < n; i++) {
      const last = i === n - 1, big = opt && opt.big && i === opt.big ? 1.18 : 1, d = rr(S[2], S[3]) * big, L = rr(S[0], S[1]) * big;
      const v = clamp(y + d, 0.72, 0.9); X.push(X[X.length - 1] + L); Y.push(v);
      const L2 = last ? 0.72 : rr(S[0], S[1]) * big, c = last ? v - 0.33 : clamp(v - rr(S[2], S[3]) * big, th > 2 ? 0.36 : 0.42, 0.68); X.push(X[X.length - 1] + L2); Y.push(c); y = c;
    }
    const m = X.length - 1, s = { a: x, b: X[m - 1] + (X[m] - X[m - 1]) * 0.62, X, Y, th, n: X.length }; segs.push(s); return s;
  }
  const put = (k, x, y, r, e) => objs.push(Object.assign({ k, x, y, r, on: true, t: 0 }, e));

  function decorate(s, first) {
    const th = s.th, m = s.X.length;
    for (let i = 1; i < m - 1; i += 2) { // i = Tal
      const xv = s.X[i], yv = s.Y[i], xc = s.X[i + 1], yc = s.Y[i + 1], L = xc - xv, sl = (yc - yv) * PI * 0.5 / L, xm = xv + L * 0.5, ym = (yv + yc) / 2, q = cr();
      const lastV = i === m - 2;
      // Fische: Flugbogen ab der Rampe oder Kette durch das Tal
      if (q < 0.6 || lastV) { const v = th === 2 ? 1.3 : rr(1.8, 2.3), vx = v / Math.sqrt(1 + sl * sl), vy = sl * vx - (th === 2 ? 0 : 0.25), g2 = th === 2 ? G * 1.6 : G; for (let j = 0; j < 5; j++) { const t = 0.16 + j * 0.14; put("fish", xm + vx * t, ym + vy * t + g2 * t * t / 2 - 0.05, 0.05); } }
      else for (let j = -1; j <= 1; j++) { const x = xv + j * 0.1; at(x); put("fish", x, gY - 0.055, 0.05); }
      if (first && i === 1) continue;
      if (cr() < 0.3) put("boost", xv + 0.02, yv, 0.07); if (lastV) continue;
      if (th === 1 && (i - 1) % 4 === 0) { const x = xc + 0.1; at(x); put("seal", x, gY, 0.07); }
      if (th > 2 && cr() < (th === 4 ? 0.85 : 0.45)) { const v = rr(1.9, 2.4), vx = v / Math.sqrt(1 + sl * sl), tt = rr(0.4, 0.6), vy = sl * vx - 0.25; put("ring", xm + vx * tt, ym + vy * tt + G * tt * tt / 2 - 0.05, 0.13); }
      if (th !== 2 && cr() < 0.5) put("cloud", xc + rr(-0.1, 0.5), rr(0.0, 0.07), 0.13);
    }
  }

  function course(seed) {
    rs = (seed * 7919 + 13) >>> 0; segs = []; objs = []; marks = []; let x = 0, s;
    const next = (th, n, gap, o) => { s = island(x, th, n, o); decorate(s, segs.length === 1); if (!marks.length || marks[marks.length - 1].th !== th) marks.push({ th, x: s.a }); x = s.b + gap; };
    next(0, 9, 0.7); for (let i = 0; i < 4; i++) next(1, [3, 4, 3, 4][i], i < 3 ? rr(0.7, 0.95) : 0.8); next(2, 13, 0.8); next(3, 7, 1); next(3, 7, 1, { big: 3 }); next(4, 5, 1.1); next(4, 7, 0.5, { big: 3 });
    // Schanze: lange Abfahrt, Lippe, Auslauf mit der Pinguinkolonie
    s = segs[segs.length - 1]; objs = objs.filter(o => o.x < s.X[s.n - 3] + 0.2 || o.x > s.b + 9); const m = s.n; s.X[m - 3] += 0.1; s.Y[m - 3] = 0.3; s.X[m - 2] = s.X[m - 3] + 1.45; s.Y[m - 2] = 0.88; s.X[m - 1] = s.X[m - 2] + 0.95; s.Y[m - 1] = 0.44; s.b = s.X[m - 2] + 0.95 * 0.6; LIP = s.b;
    const X = [LIP + 0.45, LIP + 4.3, LIP + 16], Y = [0.6, 0.86, 0.86]; segs.push({ a: X[0], b: X[2], X, Y, th: 4, n: 3, fin: true }); END = LIP + 0.45;
    for (let j = 0; j < 9; j++) { at(segs[segs.length - 2].X[m - 3] + 0.25 + j * 0.13); put("fish", segs[segs.length - 2].X[m - 3] + 0.25 + j * 0.13, gY - 0.055, 0.05); }
    // Fische und Ringe nie im Schnee oder in der Decke
    cave = segs.find(q => q.th === 2); for (const o of objs) if (o.k === "fish" || o.k === "ring") { at(o.x); if (!wet) o.y = min(o.y, gY - (o.k === "fish" ? 0.055 : 0.13)); const q = roof(o.x); if (q !== null) o.y = max(o.y, q + 0.12); }
    objs.sort((a, b) => a.x - b.x);
  }

  /** Bodenhöhe gY und Steigung gS (positiv = bergab); wet = offenes Wasser */
  function at(x) {
    let i = clamp(seg, 0, segs.length - 1); while (i > 0 && x < segs[i].a) i--; while (i < segs.length - 1 && x > segs[i].b && x >= segs[i + 1].a) i++; seg = i;
    const s = segs[i]; if (x > s.b || x < s.a && i > 0) { gY = WATER; gS = 0; wet = true; return; } wet = false;
    if (x <= s.a) { gY = s.Y[0]; gS = 0; return; }
    let j = s.j | 0; if (j > s.n - 2) j = s.n - 2; while (j > 0 && x < s.X[j]) j--; while (j < s.n - 2 && x > s.X[j + 1]) j++; s.j = j;
    const L = s.X[j + 1] - s.X[j], t = clamp((x - s.X[j]) / L, 0, 1), d = s.Y[j + 1] - s.Y[j]; gY = s.Y[j] + d * (1 - cos(PI * t)) * 0.5; gS = d * PI * 0.5 * sin(PI * t) / L;
  }
  /** Höhlendecke: am Eingang trichterförmig, dahinter wellig. null = keine Höhle */
  function roof(x) { const s = cave; if (!s || x < s.a + 0.35 || x > s.b - 0.55) return null; const e = min(1, (x - s.a - 0.35) / 1.3), z = min(1, (s.b - 0.55 - x) / 0.5); return lerp(-0.5, 0.1 + 0.03 * sin(x * 2.3) + 0.02 * sin(x * 5.1 + 1), min(e * (2 - e), z)); }

  // ---------- Bewegung: S = {x,y,vx,vy,vt,g(round),h(alten),ht,a(ir)}; Ergebnis 0, "jump", "lift", "land", "wet" ----------
  function phys(S, hold, dt, top) {
    const press = hold && !S.h, rel = !hold && S.h; S.h = hold; if (press) S.ht = 0; if (hold) S.ht += dt;
    if (S.g) {
      at(S.x); const sl = gS, i = 1 / Math.sqrt(1 + sl * sl);
      if (press && sl > 0.05) S.vt = min(top, S.vt + 0.16); // sofort spürbarer Schub
      if (rel && S.ht > 0.08 && sl < -0.18) { S.p = clamp(-sl, 0, 0.8); S.vx = S.vt * i; S.vy = S.vt * sl * i - 0.42 * S.p - 0.06; S.g = false; S.a = 0; S.x += S.vx * dt; S.y += S.vy * dt; return "jump"; }
      S.vt += G * (hold ? (sl > 0 ? 3.1 : 2.8) : 1) * sl * i * dt; S.vt -= (hold ? 0.03 * S.vt + 0.05 * S.vt * S.vt : (sl > -0.05 ? 0.5 : 0.08) * S.vt) * dt; S.vt = clamp(S.vt, VMIN, top); S.vx = S.vt * i; S.vy = S.vt * sl * i;
      const g = G * (hold ? DIVE : 1), nx = S.x + S.vx * dt, by = S.y + S.vy * dt + 0.5 * g * dt * dt; at(nx); S.x = nx;
      if (wet || by < gY - 0.0012 && S.vt > 0.6) { S.g = false; S.a = 0; S.y = wet ? S.y + S.vy * dt : by; S.vy += g * dt; return "lift"; } S.y = gY; return 0;
    }
    if (press) S.vy = min(S.vy, 0) * 0.2 + max(S.vy, 0) + 0.6; else if (rel && S.vy > 0) S.vy *= 0.3;
    S.vy += G * (hold ? DIVE : S.vy > 0 ? 0.6 : 1) * (S.y < 0.02 ? 1 + (0.02 - S.y) * 4 : 1) * dt; // ganz oben zieht es ihn zurück ins Bild
    S.vx -= S.vx * (hold ? 0.02 : 0.1) * dt; S.x += S.vx * dt; S.y += S.vy * dt; S.a += dt; at(S.x);
    if (S.y >= gY) return wet ? "wet" : "land"; return 0;
  }

  // ---------- Zustand ----------
  const SLIDE = 0, TOSS = 1, FIN = 2;
  let cave = null, px = 0, py = 0, vx = 0, vy = 0, vt = 0, ground = true, air = 0, hold = false, touches = 0, mode = SLIDE, t = 0, over = false, night = 0, gap = 0, warn = 0;
  let streak = 0, fever = false, feverT = 0, squash = 0, ang = 0, zoom = 0.86, cam = 0, th = 0, thOld = 0, thMix = 1, dist = 0, fishRow = 0, fishT = 0, toss = null, finT = 0, flight = 0, sprayT = 0, flash = 0, banner = 0, inv = 0, stats = null; const S = { x: 0, y: 0, vx: 0, vy: 0, vt: 0, g: true, h: false, ht: 0, a: 0, p: 0 };

  // Fahrplan der Nacht. Gummiband: ist sie im Bild, läuft sie langsamer; diese Schonfrist verbraucht sich im Bild und lädt sich danach wieder auf; der späteste Fahrplan (LATE) hält die Runde kurz.
  const nightAt = q => { const s = clamp((q - 1.5) / (DAY - 1.5), 0, 1); return -2.4 + (END + 2.4) * (0.68 * s + 0.32 * s * s); };
  const nightV = q => q < 1.5 ? 0 : (END + 2.4) / (DAY - 1.5) * (0.68 + 0.64 * min(1, (q - 1.5) / (DAY - 1.5)));
  const SLOW = 0.45, NEAR = 0.05, GRACE = 5, FILL = 12; let grace = 1;
  const band = g => lerp(lerp(0.8, lerp(NEAR, SLOW, clamp(g / 0.68, 0, 1)), clamp(grace * 1.6, 0, 1)), 1, clamp((g - 0.68) / 0.3, 0, 1));
  const L10 = (de, en) => game.host.lang === "en" ? en : de;
  const sx = x => (x - cam) * zoom * game.host.u, sy = y => game.host.h + (y - 1) * zoom * game.host.u;
  function add(n, txt, col, dy) { const H = game.host; n = Math.round(n * (fever ? 2 : 1)); H.addScore(n); if (txt !== undefined) H.popup(sx(px), sy(py - (dy || 0.17)), (txt ? txt + " " : "") + "+" + n, col || game.theme.accent); }
  function calm(why) { if (fever) { fever = false; ringFx(px, py - 0.05, "#8fa8d8"); } streak = 0; if (why) stats[why]++; }

  function land() {
    const H = game.host, s = gS, n = Math.sqrt(1 + s * s), sp = Math.sqrt(vx * vx + vy * vy), d = Math.atan2(vy, vx) - Math.atan(s), c = cos(d); py = gY; ground = true;
    if (mode === FIN) { vt = sp * max(0.6, c); if (finT <= 0) { finT = 2.1; flight = px - LIP; const p = Math.round(min(flight, 4.6) * 80); H.sfx(9); H.shake(0.3); puff(px, py, 20, 1.2); H.addScore(p); H.popup(sx(px), sy(py - 0.2), (flight * 20).toFixed(1) + " m  +" + p, game.theme.accent2); stats.fly = flight; } return; }
    if (air < 0.2) { vt = max(VMIN, sp * max(0.85, c)); return; }
    puff(px, py, 5 + min(12, sp * 4) | 0, sp * 0.4);
    if (s > 0.12 && hold && air > 0.34 && d < 0.75) { // sauber am Hang
      streak++; vt = sp * max(0.97, c) + 0.1 + 0.02 * min(streak, 5); stats.perfect++; flash = 0.35; ringFx(px, py, game.theme.accent); H.sfx(0); H.burst(sx(px), sy(py), game.theme.accent, 14);
      add(20 + 10 * min(streak, 8), streak > 1 ? L10("PERFEKT ×", "PERFECT ×") + streak : L10("PERFEKT", "PERFECT"));
      if (streak >= 3 && !fever) { fever = true; feverT = 0; stats.fever++; H.sfx(3); H.burst(sx(px), sy(py), game.theme.accent2, 30); H.popup(sx(px), sy(py - 0.29), L10("NORDLICHT-FIEBER ×2", "AURORA FEVER ×2"), game.theme.accent2); ringFx(px, py, "#ffffff"); }
    } else if (s > -0.12) { vt = sp * clamp(c, 0.55, 0.92); if (s > 0.1) stats.ok++; H.sfx(10); } // flach oder zu steil: Tempo verloren, Fieber bleibt
    else { vt = sp * clamp(c, 0.3, 1) * 0.62; if (sp > 0.8) { calm("hard"); H.sfx(1); H.shake(0.3); H.burst(sx(px), sy(py), "#ffffff", 16); } }
    vt = clamp(vt, VMIN, fever ? VFEV : VMAX);
  }
  function hit(txt) { const H = game.host; H.sfx(1); H.shake(0.4); calm("hit"); inv = 1.6; H.popup(sx(px), sy(py - 0.17), txt, "#ffb0b8"); }


  function touchObj(o) {
    const H = game.host, dx = o.x - px, cy = py - 0.055, dy = o.y - cy;
    switch (o.k) {
      case "fish": if (dx * dx + dy * dy < 0.0088) { o.on = false; stats.fish++; fishRow = fishT > 0 ? min(fishRow + 1, 4) : 0; fishT = 0.6; H.sfx(11 + fishRow); add(5); spark(o.x, o.y, "#ffe27a", 5); } break;
      case "boost": if (hold && ground && abs(dx) < 0.09) { o.on = false; stats.boost++; vt += 0.5; vx += 0.45; H.sfx(4); add(10, L10("TURBO", "TURBO"), "#7fdcff"); ringFx(px, py, "#7fdcff"); spark(px, py - 0.03, "#7fdcff", 14); flash = 0.3; } break;
      case "seal": if (!ground && vy > 0 && abs(dx) < 0.1 && py > o.y - 0.085) { o.on = false; o.t = 0.5; { stats.seal++; vx = max(1.3, vx); vy = hold ? -1.75 : -1.25; py = min(py, o.y - 0.08); ground = false; air = 0.2; H.sfx(5); add(hold ? 40 : 20, hold ? L10("MEGA-BOING", "MEGA BOING") : "BOING", "#ffd9a0"); ringFx(o.x, o.y, "#ffd9a0"); } } break;
      case "ring": if (abs(dx) < 0.05 && abs(dy) < o.r) { o.on = false; o.t = 0.5; stats.ring++; vx = min(vx + 0.18, VFEV); H.sfx(6); add(40, "", "#b8ffe4"); ringFx(o.x, o.y, "#7cf5c4"); spark(o.x, o.y, "#b8ffe4", 14); } break;
      case "cloud": if (abs(dx) < o.r + 0.02 && abs(dy) < 0.09) { o.on = false; stats.cloud++; H.sfx(6); add(50, L10("WOLKE", "CLOUD"), "#ffffff"); puff(o.x, o.y, 18, 0.7); } break;
    }
  }
  const sqrt2 = (a, b) => Math.sqrt(a * a + b * b);

  /** Wo landet er mit der jetzigen Haltung? Bahnpunkte für die Anzeige, Art: 2 perfekt, 1 Hang, 0 flach, -1 Gegenhang, -2 Wasser */
  const A = { n: 0, x: new Float32Array(90), y: new Float32Array(90), k: 0, on: false, lx: 0 }, Q = {};
  function aim() {
    A.on = false; if (ground || mode !== SLIDE || over) return; Object.assign(Q, { x: px, y: py, vx, vy, vt, g: false, h: hold, ht: 1, a: air, p: 0 }); const k = seg; A.n = 0;
    for (let i = 0; i < 90; i++) { const e = phys(Q, hold, 1 / 40, VMAX); const r = roof(Q.x); if (r !== null && Q.y - 0.1 < r) { Q.y = r + 0.1; Q.vy = max(Q.vy, 0.15); } A.x[A.n] = Q.x; A.y[A.n++] = Q.y; if (e) { at(Q.x); A.on = true; A.lx = Q.x; A.k = e === "wet" || Q.y - gY > 0.1 ? -2 : gS > 0.12 ? (hold ? 2 : 1) : gS > -0.12 ? 0 : -1; break; } } seg = k;
  }

  function reset() {
    const H = game.host; course(game.seed ?? daySeed()); seg = 0; const sp = segs[0].X[0]; px = sp + 0.12; at(px); py = gY; vt = 0.95; vx = vt; vy = 0; ground = true; air = 0; hold = false; touches = 0; mode = SLIDE; t = 0; over = false; night = -2.4; grace = 1; gap = px - night; warn = 0;
    streak = 0; fever = false; feverT = 0; squash = 0; ang = 0; zoom = 0.86; cam = px - 0.23 * H.w / H.u / zoom; th = thOld = 0; thMix = 1; dist = 0; fishRow = 0; fishT = 0; toss = null; finT = 0; flight = 0; sprayT = 0; flash = 0; banner = 2.2; inv = 0;
    S.h = false; S.ht = 0; stats = { jump: 0, perfect: 0, ok: 0, hard: 0, hit: 0, fever: 0, fish: 0, seal: 0, cloud: 0, ring: 0, boost: 0, water: 0, fly: 0, air: 0, feverT: 0, isl: 1, done: false }; fxReset(H);
  }

  function update(dt) {
    if (over) return; const H = game.host; t += dt; hold = touches > 0; if (inv > 0) inv -= dt; if (flash > 0) flash -= dt; if (fishT > 0) fishT -= dt; if (banner > 0) banner -= dt; if (thMix < 1) thMix = min(1, thMix + dt * 1.1);
    squash += ((hold && mode !== TOSS ? 1 : 0) - squash) * min(1, dt * 26); if (fever) { feverT += dt; stats.feverT += dt; }
    const top = fever ? VFEV : VMAX, x0 = px;
    if (mode === TOSS) { // Orca wirft den Pinguin auf die nächste Scholle
      const k = toss.t += dt; if (k < 0.35) { py = WATER + 0.05; } else { const q = min(1, (k - 0.35) / 0.75); px = lerp(toss.x, toss.to, q); py = lerp(WATER, toss.y, q) - 0.38 * 4 * q * (1 - q) * 0.9; ang = q * 6.283; if (q >= 1) { mode = toss.to > END ? FIN : SLIDE; ground = false; air = 0; vx = 1.0; vy = 0.5; ang = 0; inv = 0.8; } }
    } else {
      S.x = px; S.y = py; S.vx = vx; S.vy = vy; S.vt = vt; S.g = ground; S.a = air; if (finT > 0) { hold = false; S.h = false; } const was = S.h, ev = phys(S, hold, dt, top); px = S.x; py = S.y; vx = S.vx; vy = S.vy; vt = S.vt; ground = S.g; air = S.a;
      if (fever && ground) vt = min(top, vt + 0.12 * dt); if (finT > 0) { vt = max(0, vt - (vt * 1.5 + 0.4) * dt); }
      if (ev === "jump") { stats.jump++; const k = S.p > 0.25; H.sfx(k ? 19 : 2); puff(px, py, k ? 10 : 5, k ? 0.8 : 0.4); ringFx(px, py, k ? "#ffe27a" : "#ffffff"); if (k) flash = 0.2; } else if (ev === "lift" && vy < -0.5) H.sfx(2);
      if (!ground && hold && !was) { H.sfx(20); ringFx(px, py - 0.05, "#8fd0ff"); }
      if (ground) { ang += (Math.atan2(vy, vx) - ang) * min(1, dt * 22); sprayT -= dt; if (hold && vt > 0.8 && sprayT <= 0) { sprayT = 0.02; spray(px, py, vt); } }
      else { stats.air += dt; ang += (Math.atan2(vy, vx) * (hold ? 1 : 0.45) - ang) * min(1, dt * 14); const r = roof(px); if (r !== null && py - 0.1 < r) { py = r + 0.1; if (vy < -0.3 && inv <= 0) { vx *= 0.85; hit(L10("RUMMS!", "BONK!")); spark(px, r, "#c8f4ff", 10); } vy = max(vy, 0.15); } }
      if (ev === "wet") { splash(px); stats.water++; calm(); H.sfx(18); H.shake(0.35); const n = segs[min(segs.length - 1, seg + (px > segs[seg].b ? 1 : 0))]; toss = { t: 0, x: px, to: n.a + 0.16, y: n.Y[0] - 0.04 }; mode = TOSS; vx = vy = 0; H.popup(sx(px), sy(0.7), L10("PLATSCH!", "SPLASH!"), "#8fd8ff"); }
      else if (ev === "land") { at(px); if (py - gY > 0.1 && px - segs[seg].a < 0.12) { px = segs[seg].a - 0.03; vx = 0; vy = max(vy, 0.6); puff(px, py, 6, 0.4); } else land(); }
    }
    if (mode === SLIDE && px >= LIP) { mode = FIN; H.sfx(2); }
    // Strecke, Inselwechsel
    if (mode !== FIN) { dist += max(0, px - x0); while (dist >= 0.1) { dist -= 0.1; H.addScore(fever ? 2 : 1); } }
    for (let i = marks.length - 1; i > 0; i--) if (px >= marks[i].x) { if (stats.isl < i + 1) { stats.isl = i + 1; thOld = th; th = marks[i].th; thMix = 0; banner = 2.2; H.sfx(9); const n = 50 * i; H.addScore(n); } break; }
    for (const o of objs) { if (o.x > px + 6) break; if (o.t > 0) o.t -= dt; if (o.on && mode !== TOSS && abs(o.x - px) < 0.3) touchObj(o); }
    if (objs.length && fl2++ % 30 === 0) objs.sort((a, b) => a.x - b.x);
    // Kamera: bei Tempo und Höhe weiter weg
    const zt = clamp(min(0.8 - 0.12 * clamp((sqrt2(vx, vy) - 1) / 1.6, 0, 1), 0.86 / max(0.05, 1.1 - py)), 0.48, 0.85); zoom += (zt - zoom) * min(1, dt * (zt < zoom ? 6 : 2.6)); cam = px - 0.23 * H.w / H.u / zoom;
    // Die Nacht: fester Fahrplan, nie mehr als 6 u zurück
    if (mode !== FIN) { grace = clamp(grace + (px - night < 0.72 ? -dt / GRACE : dt / FILL), 0, 1); night = max(night + nightV(t) * band(px - night) * dt, nightAt(t - (LATE - DAY)), px - 4.8); gap = px - night; if (gap < 1.1) { warn -= dt; if (warn <= 0) { H.sfx(16); warn = 0.28 + 0.5 * max(0, gap); } }
      if (gap <= 0) { over = true; H.sfx(17); H.shake(0.6); H.burst(sx(px), sy(py), "#c8b8ff", 40); H.gameOver(); return; } }
    if (finT > 0) { finT -= dt; if (!stats.done) { stats.done = true; const left = max(0, DAY - t), p = Math.round(left * 25); H.addScore(p); H.sfx(3); H.popup(H.w * 0.5, H.h * 0.3, L10("TAGESLICHT ", "DAYLIGHT ") + left.toFixed(1) + " s  +" + p, "#ffe27a"); fire = 0; } if (finT <= 0) { over = true; H.gameOver(); return; } }
    aim(); fxUpdate(dt);
  }
  let fl2 = 0, fire = 9;

  // ---------- Farben je Insel ----------
  const PAL = [
    { sky: ["#2f7fd0", "#7fc0ee", "#ffe0c4", "#ffb98c"], far: "#a9bfe2", near: "#7f9fd0", snow: ["#ffffff", "#e3eeff", "#bfd3f4", "#94afe0"], edge: "#8fb2ec", sea: ["#4c93c8", "#1c4a86"], sun: "#fff0b8", ice: "#7fc4f0" },
    { sky: ["#0f8fc4", "#4fc8dc", "#c4f4ea", "#fff3cc"], far: "#8fd4d8", near: "#54b0c2", snow: ["#ffffff", "#dcf8f4", "#a8e4e4", "#66bccc"], edge: "#6cc8d4", sea: ["#24a0b4", "#0b5872"], sun: "#ffffff", ice: "#3fb4d0" },
    { sky: ["#070f34", "#0f2460", "#1a4a94", "#2f80c4"], far: "#17387c", near: "#1f4f9c", snow: ["#e4faff", "#a4dcf8", "#5ca4e0", "#2c62b0"], edge: "#6fd4ff", sea: ["#123c84", "#071c4c"], sun: "#8fe4ff", ice: "#8fe8ff" },
    { sky: ["#343c5c", "#5c6788", "#98a2bc", "#c4cad8"], far: "#7c86a4", near: "#5c6788", snow: ["#ffffff", "#dfe5f2", "#aab6d2", "#76839f"], edge: "#8d9cc4", sea: ["#43547a", "#1d2948"], sun: "#e4e8f4", ice: "#9fb8e0" },
    { sky: ["#0a0828", "#241a5c", "#64388c", "#e07c94"], far: "#58488c", near: "#3c3070", snow: ["#ffffff", "#d8d4ff", "#9c92e0", "#5a4ea4"], edge: "#a89cf4", sea: ["#2c2a6c", "#0c0c30"], sun: "#ffc9a0", ice: "#9c8cff" }];
  const FONT = '"Joy Casual","Joy Sans",sans-serif';

  // ---------- Teilchen und Effekte ----------
  const NP = 260, P = { x: new Float32Array(NP), y: new Float32Array(NP), vx: new Float32Array(NP), vy: new Float32Array(NP), l: new Float32Array(NP), m: new Float32Array(NP), r: new Float32Array(NP), k: new Uint8Array(NP), c: new Array(NP).fill("#ffffff") }; let pn = 0;
  const NF = 70, F = { x: new Float32Array(NF), y: new Float32Array(NF), s: new Float32Array(NF) }, NR = 8, rings = Array.from({ length: NR }, () => ({ x: 0, y: 0, l: 0, c: "#fff" })); let rn = 0;
  const NT = 34, TX = new Float32Array(NT), TY = new Float32Array(NT); let th0 = 0, trT = 0, peaks = [], stars = [], crystals = [];
  const R1 = () => game.host.rnd.nextFloat();
  function part(k, x, y, vx, vy, l, r, c) { const i = pn; pn = (pn + 1) % NP; P.k[i] = k; P.x[i] = x; P.y[i] = y; P.vx[i] = vx; P.vy[i] = vy; P.l[i] = P.m[i] = l; P.r[i] = r; P.c[i] = c; }
  function spray(x, y, v) { for (let i = 0; i < 2; i++) part(0, x - 0.03, y - 0.01, v * (0.15 - R1() * 0.35), -0.2 - R1() * 0.28 * v, 0.3 + R1() * 0.3, 0.007 + R1() * 0.009, "#ffffff"); }
  function puff(x, y, n, v) { for (let i = 0; i < n; i++) { const a = PI + R1() * PI; part(1, x, y - 0.01, cos(a) * v * (0.3 + R1() * 0.7) + vx * 0.25, sin(a) * v * (0.2 + R1() * 0.6), 0.35 + R1() * 0.35, 0.014 + R1() * 0.02, "#ffffff"); } }
  function spark(x, y, c, n) { for (let i = 0; i < n; i++) { const a = R1() * TAU, v = 0.3 + R1() * 0.9; part(2, x, y, cos(a) * v + vx * 0.4, sin(a) * v - 0.3, 0.3 + R1() * 0.4, 0.008 + R1() * 0.008, c); } }
  function splash(x) { for (let i = 0; i < 34; i++) part(0, x + (R1() - 0.5) * 0.12, WATER, (R1() - 0.5) * 0.9, -0.7 - R1() * 1.3, 0.6 + R1() * 0.5, 0.009 + R1() * 0.014, i % 3 ? "#cdeeff" : "#ffffff"); ringFx(x, WATER, "#cdeeff"); }
  function ringFx(x, y, c) { const r = rings[rn]; rn = (rn + 1) % NR; r.x = x; r.y = y; r.l = 0.5; r.c = c; }
  function fxReset(H) {
    P.l.fill(0); for (const r of rings) r.l = 0; for (let i = 0; i < NF; i++) { F.x[i] = R1() * H.w; F.y[i] = R1() * H.h; F.s[i] = 0.4 + R1(); } TX.fill(px); TY.fill(py); th0 = 0; trT = 0; fire = 9; grads = null;
    peaks = [0, 1].map(q => Array.from({ length: 11 }, (_, i) => [(i + R1() * 0.6) * (q ? 0.34 : 0.46), (q ? 0.09 : 0.14) + R1() * (q ? 0.1 : 0.17), 0.1 + R1() * 0.08])); stars = Array.from({ length: 60 }, () => [R1() * H.w, R1() * H.h * 0.55, R1() * 6.28]);
    crystals = Array.from({ length: 14 }, (_, i) => [i * 0.31 + R1() * 0.15, 0.25 + R1() * 0.5, 0.03 + R1() * 0.05, R1() * 6.28]);
  }
  function fxUpdate(dt) {
    const H = game.host; for (let i = 0; i < NP; i++) if (P.l[i] > 0) { P.l[i] -= dt; const k = P.k[i]; P.vy[i] += (k === 1 ? 0.5 : k === 3 ? 0.7 : 2) * dt; if (k === 1) { P.vx[i] *= 1 - 2.5 * dt; } P.x[i] += P.vx[i] * dt; P.y[i] += P.vy[i] * dt; }
    for (const r of rings) if (r.l > 0) r.l -= dt;
    const st = th === 3 && mode !== FIN; for (let i = 0; i < NF; i++) { F.y[i] += H.u * (st ? 0.55 : 0.07) * F.s[i] * dt; F.x[i] -= H.u * ((st ? 1.1 : 0.05) + vx * 0.12) * F.s[i] * dt; if (F.y[i] > H.h) F.y[i] -= H.h; if (F.x[i] < 0) F.x[i] += H.w; }
    trT -= dt; if (trT <= 0) { trT = 0.022; th0 = (th0 + 1) % NT; TX[th0] = px; TY[th0] = py - 0.05; }
    if (mode === FIN && finT > 0) { fire -= dt; if (fire <= 0) { fire = 0.24; const x = cam + (0.35 + R1() * 0.6) * H.w / (zoom * H.u), y = 0.05 + R1() * 0.3, c = ["#ff7a9c", "#7cf5c4", "#ffe27a", "#8fd0ff"][R1() * 4 | 0]; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; part(3, x, y, cos(a) * 0.55, sin(a) * 0.55, 0.8, 0.012, c); } H.sfx(7); } }
  }

  // ---------- Zeichnen ----------
  let c = null, Z = 1, HH = 720, grads = null, gc = null;
  const X = x => (x - cam) * Z, Y = y => HH + (y - 1) * Z;
  function disc(x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function oval(x, y, a, b, q) { c.beginPath(); c.ellipse(x, y, a, b, q || 0, 0, TAU); c.fill(); }
  function poly(...a) { c.beginPath(); c.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]); c.closePath(); c.fill(); }
  function lg(y0, y1, cs) { const g = c.createLinearGradient(0, y0, 0, y1); cs.forEach((q, i) => g.addColorStop(i / (cs.length - 1), q)); return g; }
  function makeGrads(u, h) {
    gc = c; grads = PAL.map(p => ({ sky: lg(0, h * 0.7, p.sky), sea: lg(h * 0.62, h, p.sea), snow: lg(-0.62, 0.05, p.snow) }));
    const s = c.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, "rgba(255,255,255,0.9)"); s.addColorStop(0.25, "rgba(255,240,200,0.45)"); s.addColorStop(1, "rgba(255,240,200,0)"); grads.glow = s;
    const n = c.createLinearGradient(0, 0, u * 0.5, 0); n.addColorStop(0, "rgba(7,8,28,0.97)"); n.addColorStop(0.4, "rgba(18,14,56,0.7)"); n.addColorStop(1, "rgba(18,14,56,0)"); grads.night = n;
    const d = c.createLinearGradient(0, 0, u * 0.35, 0); d.addColorStop(0, "rgba(10,11,34,0.85)"); d.addColorStop(1, "rgba(10,11,34,0)"); grads.dusk = d;
  }

  function backdrop(p, G0, u, w, h, cave0) {
    if (cave0) { c.fillStyle = "#1a4a94"; c.fillRect(0, h * 0.68, w, h * 0.32); } c.fillStyle = G0.sky; c.fillRect(0, 0, w, h * 0.72); const k = clamp(t / DAY, 0, 1);
    if (!cave0) { const x = w * (0.84 - 0.12 * k), y = h * (0.16 + 0.42 * k); c.save(); c.translate(x, y); c.scale(u * 0.3, u * 0.3); c.fillStyle = grads.glow; c.fillRect(-1, -1, 2, 2); c.restore(); c.fillStyle = p.sun; disc(x, y, u * 0.06); }
    for (let q = 0; q < 2; q++) { const per = 11 * (q ? 0.34 : 0.46) * u, off = ((cam * (q ? 0.22 : 0.09) * u) % per + per) % per, by = h * (cave0 ? 1.02 : q ? 0.66 : 0.635), hi = cave0 ? 3 : 1; c.beginPath(); for (let r = 0; r < 3; r++) for (const [a, b, d] of peaks[q]) { const x = r * per - off + a * u; if (x < -u * 0.3 || x > w + u * 0.3) continue; c.moveTo(x - d * u, by); c.lineTo(x, by - b * u * hi); c.lineTo(x + d * 1.15 * u, by); } c.fillStyle = q ? p.near : p.far; c.fill(); }
    if (cave0) return; c.fillStyle = G0.sea; c.fillRect(0, h * 0.63, w, h * 0.37); c.fillStyle = p.snow[2]; c.globalAlpha *= 0.35; for (let i = 0; i < 9; i++) { const a = ((i * 0.41 * u - cam * 0.3 * u) % (3.7 * u) + 3.7 * u) % (3.7 * u) - 0.4 * u, y = h * (0.655 + (i * 7 % 5) * 0.022); c.fillRect(a, y + sin(t * 1.4 + i) * 2, u * (0.05 + (i % 4) * 0.04), u * 0.005); }
  }
  function aurora(u, w, h, al) {
    c.save(); c.globalCompositeOperation = "lighter"; const A = ["#1fbf88", "#2c8fd0", "#8a4fd0"];
    for (let b = 0; b < 3; b++) { c.beginPath(); const n = 40, y0 = h * (0.15 + b * 0.075); for (let i = 0; i <= n; i++) { const x = w * i / n, y = y0 + sin(i * 0.27 + t * (0.7 + b * 0.2) + b * 1.7 - cam * 0.1) * u * 0.05; i ? c.lineTo(x, y) : c.moveTo(x, y); } for (let i = n; i >= 0; i--) { const x = w * i / n; c.lineTo(x, y0 - u * (0.12 + 0.07 * sin(i * 0.48 - t * 1.3 + b)) + sin(i * 0.27 + t * (0.7 + b * 0.2) + b * 1.7 - cam * 0.1) * u * 0.05); } c.closePath(); c.fillStyle = A[b]; c.globalAlpha = al * (0.2 + 0.07 * sin(t * 1.7 + b * 2)); c.fill(); } c.restore();
  }

  function surface(a, b, off, st) { at(a); c.moveTo(X(a), Y(gY + off)); for (let x = a + st; x < b; x += st) { at(x); c.lineTo(X(x), Y(gY + off)); } at(b); c.lineTo(X(b), Y(gY + off)); }
  function drawIsland(s, x0, x1) {
    const p = PAL[s.th], a = max(s.a, x0), b = min(s.b - 1e-4, x1), st = 0.026 / zoom; if (b <= a) return; const k = seg; seg = segs.indexOf(s);
    const bot = Y(1.05), wa = a > s.a ? a : a + 0.05, wb = b < s.b - 1e-3 ? b : b - 0.06;
    // Schneeschichten: jede folgt dem Hang, nach unten dunkler
    for (let q = 0; q < 4; q++) { c.beginPath(); surface(a, b, [0, 0.055, 0.14, 0.27][q], st); c.lineTo(X(wb), bot); c.lineTo(X(wa), bot); c.closePath(); c.fillStyle = p.snow[q]; c.fill(); }
    c.beginPath(); surface(a, b, 0.004, st); c.lineWidth = 0.011 * Z; c.strokeStyle = p.edge; c.stroke(); c.beginPath(); surface(a, b, -0.002, st); c.lineWidth = 0.007 * Z; c.strokeStyle = "#ffffff"; c.stroke();
    // Lernhilfe auf den ersten Hügeln: grün = halten
    if (s === segs[0]) for (let i = 0; i < 6 && i < s.n - 1; i += 2) { const l = s.X[i] + 0.1, r = s.X[i + 1] - 0.06; if (r < a || l > b) continue; c.beginPath(); surface(max(l, a), min(r, b), -0.012, st); c.strokeStyle = "#1fc98c"; c.globalAlpha = 0.65 + 0.3 * sin(t * 6); c.lineWidth = 0.02 * Z; c.stroke(); c.globalAlpha = 1; const m = (l + r) / 2; at(m); label(L10("HALTEN", "HOLD"), X(m) + 0.02 * Z, Y(gY + 0.12), 0.05 * Z, "#0e7a58", 0, Math.atan(gS)); const m2 = (s.X[i + 1] + s.X[i + 2]) / 2; if (i < 4) { at(m2); label(L10("LOSLASSEN", "RELEASE"), X(m2) + 0.02 * Z, Y(gY + 0.13), 0.04 * Z, "#c8641e", 0, Math.atan(gS)); } }
    // Absprunglippe
    if (!s.fin && s.b < x1) { at(s.b - 0.002); const y = Y(gY), x = X(s.b); c.fillStyle = "#ff7a5c"; for (let i = 0; i < 3; i++) { at(s.b - 0.05 - i * 0.11); const q = X(s.b - 0.05 - i * 0.11); c.save(); c.translate(q, Y(gY + 0.035)); c.rotate(Math.atan(gS)); c.fillStyle = i & 1 ? "#ffffff" : "#ff7a5c"; c.fillRect(-0.045 * Z, -0.012 * Z, 0.09 * Z, 0.024 * Z); c.restore(); } }
    // Gischt an den Kanten
    c.fillStyle = "#ffffff"; c.globalAlpha = 0.7; for (const e of [s.a, s.b]) if (e > x0 && e < x1) oval(X(e), Y(WATER) + sin(t * 3 + e) * 2, 0.07 * Z, 0.012 * Z); c.globalAlpha = 1; seg = k;
  }
  function label(s, x, y, z, col, out, rot) { c.save(); c.translate(x, y); if (rot) c.rotate(rot); c.font = "bold " + Math.round(z) + "px " + FONT; c.textAlign = "center"; if (out) { c.lineWidth = z * 0.2; c.lineJoin = "round"; c.strokeStyle = out; c.strokeText(s, 0, 0); } c.fillStyle = col; c.fillText(s, 0, 0); c.restore(); }

  function caveBack(x0, x1) { // Rückwand und Decke
    const s = cave; if (!s || s.a + 0.35 > x1 || s.b - 0.55 < x0) return; const a = max(x0, s.a + 0.36), b = min(x1, s.b - 0.56), st = 0.05 / zoom, pts = []; for (let x = a; x < b; x += st) pts.push(x, roof(x) ?? -0.5); pts.push(b, roof(b) ?? -0.5);
    c.beginPath(); c.moveTo(X(a), -5); for (let i = 0; i < pts.length; i += 2) c.lineTo(X(pts[i]), Y(pts[i + 1])); c.lineTo(X(b), -5); c.closePath(); c.fillStyle = "#0b1c50"; c.fill(); c.lineWidth = 0.03 * Z; c.strokeStyle = "#2c62b0"; c.stroke(); c.beginPath(); for (let i = 0; i < pts.length; i += 2) c[i ? "lineTo" : "moveTo"](X(pts[i]), Y(pts[i + 1] + 0.012)); c.lineWidth = 0.01 * Z; c.strokeStyle = "#8fe8ff"; c.stroke();
  }

  function drawObj(o) {
    const x = X(o.x), y = Y(o.y), z = Z; switch (o.k) {
      case "fish": { if (!o.on) return; const b = sin(t * 4 + o.x * 9) * 0.008 * z, w = sin(t * 9 + o.x * 5) * 0.3; c.save(); c.translate(x, y + b); c.rotate(-0.25); c.fillStyle = "#d9791f"; poly(-0.02 * z, 0, -0.043 * z, -0.02 * z, -0.043 * z, 0.02 * z); c.fillStyle = "#e88a24"; oval(0, 0, 0.032 * z, 0.019 * z); c.fillStyle = "#ffd75a"; oval(0.002 * z, -0.003 * z, 0.026 * z, 0.013 * z); c.fillStyle = "#3a2410"; disc(0.016 * z, -0.004 * z, 0.0045 * z); c.restore(); break; }
      case "boost": { if (!o.on) return; const q = 0.5 + 0.5 * sin(t * 6); c.fillStyle = "#7fdcff"; c.globalAlpha = 0.25 + 0.2 * q; oval(x, y - 0.02 * z, 0.11 * z, 0.06 * z); c.globalAlpha = 1; for (let i = 0; i < 3; i++) { const d = (i - 1) * 0.055 * z + ((t * 0.12) % 0.055) * z * 0.6, k = y - 0.045 * z; c.fillStyle = i === (fl(t * 8) % 3) ? "#ffffff" : "#2fb4f0"; poly(x + d - 0.02 * z, k - 0.03 * z, x + d + 0.005 * z, k - 0.03 * z, x + d + 0.028 * z, k, x + d + 0.005 * z, k + 0.03 * z, x + d - 0.02 * z, k + 0.03 * z, x + d + 0.003 * z, k); } break; }
      case "seal": { const k = o.t > 0 ? sin((0.5 - o.t) * 18) * o.t * 1.4 : sin(t * 2 + o.x) * 0.05; at(o.x); c.save(); c.translate(x, y + 0.006 * z); c.rotate(Math.atan(gS)); c.scale(1 + k * 0.5, 1 - k); c.fillStyle = "#54617c"; poly(-0.08 * z, -0.02 * z, -0.115 * z, -0.05 * z, -0.105 * z, -0.004 * z); oval(0, -0.035 * z, 0.09 * z, 0.037 * z); disc(0.07 * z, -0.058 * z, 0.031 * z); c.fillStyle = "#8b9ab6"; oval(-0.005 * z, -0.03 * z, 0.072 * z, 0.024 * z); disc(0.077 * z, -0.054 * z, 0.021 * z); c.fillStyle = "#141a28"; if (o.t > 0) { disc(0.068 * z, -0.068 * z, 0.0055 * z); } else c.fillRect(0.06 * z, -0.068 * z, 0.014 * z, 0.0035 * z); disc(0.099 * z, -0.058 * z, 0.0065 * z); c.restore(); if (o.on && fl(t * 0.7 + o.x) % 2) label("z", x + 0.1 * z, y - 0.12 * z - (t * 0.7 % 1) * 0.02 * z, 0.035 * z, "#ffffff"); break; }
      case "ring": { if (!o.on && o.t <= 0) return; const e = o.on ? 1 + 0.06 * sin(t * 5 + o.x) : 1 + (0.5 - o.t) * 2; c.globalAlpha = o.on ? 1 : o.t * 2; const cs = ["#7cf5c4", "#6fd0ff", "#c99cff"]; for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(x, y, (0.05 - i * 0.011) * e * z, (0.13 - i * 0.02) * e * z, 0, 0, TAU); c.lineWidth = 0.013 * z; c.strokeStyle = cs[i]; c.stroke(); } c.globalAlpha = 1; break; }
      case "cloud": { if (!o.on) return; const q = sin(t + o.x) * 0.008 * z; c.fillStyle = "rgba(120,140,190,0.45)"; oval(x, y + 0.03 * z + q, 0.13 * z, 0.03 * z); c.fillStyle = "#ffffff"; disc(x - 0.07 * z, y + 0.005 * z + q, 0.038 * z); disc(x - 0.015 * z, y - 0.025 * z + q, 0.055 * z); disc(x + 0.055 * z, y - 0.002 * z + q, 0.043 * z); oval(x, y + 0.02 * z + q, 0.125 * z, 0.027 * z); c.fillStyle = "#5a6a90"; disc(x - 0.03 * z, y - 0.01 * z + q, 0.006 * z); disc(x + 0.015 * z, y - 0.01 * z + q, 0.006 * z); break; }
    }
  }
  const fl = Math.floor;

  function penguin(z, look) { // Ursprung = Körpermitte, Blick nach rechts; look: 0 stehen/fliegen … 1 Bauchlage
    const r = 0.047 * z, bw = r * 0.86, bh = r * 1.12, flap = ground || mode === TOSS ? 0 : hold ? 0.1 : vy > 0 ? 1 : 0.7;
    const wv = sin(t * 18) * r * 0.25; c.fillStyle = "#ff4f6c"; poly(-bw * 0.2, -bh * 0.5, -bw - r * 1.1, -bh * 0.55 + wv, -bw - r * 1.3, -bh * 0.2 + wv * 1.5, -bw * 0.4, -bh * 0.2);
    c.fillStyle = "#ffa33a"; oval(-r * 0.25, bh * 0.97, r * 0.36, r * 0.14); oval(r * 0.3, bh * 0.97, r * 0.36, r * 0.14);
    c.fillStyle = "#0e1424"; oval(0, 0, bw * 1.06, bh * 1.06); c.fillStyle = "#26314e"; oval(0, 0, bw * 0.94, bh * 0.95); c.fillStyle = "#f8fbff"; oval(bw * 0.3, bh * 0.2, bw * 0.62, bh * 0.72); oval(bw * 0.42, -bh * 0.42, bw * 0.42, bh * 0.34);
    c.fillStyle = "#ff4f6c"; c.beginPath(); c.ellipse(bw * 0.02, -bh * 0.08, bw * 1.0, bh * 0.16, 0.08, 0, TAU); c.fill();
    c.save(); c.translate(-bw * 0.15, bh * 0.02); c.rotate(flap === 1 ? 1.75 + 0.12 * sin(t * 9) : flap ? 1.25 + 0.55 * sin(t * 24) * flap : lerp(0.35, 0.9, look)); c.fillStyle = "#0e1424"; oval(0, r * 0.5, r * 0.25, r * 0.62); c.fillStyle = "#3a4870"; oval(-r * 0.03, r * 0.48, r * 0.15, r * 0.5); c.restore();
    c.fillStyle = "#ffffff"; disc(bw * 0.45, -bh * 0.5, r * 0.22); c.fillStyle = "#0a0a14"; if (inv > 0.25) { c.fillRect(bw * 0.3, -bh * 0.53, r * 0.3, r * 0.07); c.fillRect(bw * 0.42, -bh * 0.63, r * 0.07, r * 0.3); } else disc(bw * 0.52, -bh * 0.5, r * 0.12);
    c.fillStyle = "rgba(255,120,140,0.55)"; disc(bw * 0.62, -bh * 0.25, r * 0.12); c.fillStyle = "#ff9a2a"; poly(bw * 0.78, -bh * 0.52, bw + r * 0.45, -bh * 0.36, bw * 0.78, -bh * 0.22); c.fillStyle = "#ffc46a"; poly(bw * 0.78, -bh * 0.52, bw + r * 0.45, -bh * 0.36, bw * 0.78, -bh * 0.38);
  }
  function aimMark() { // Flugbahn und Landestelle: grün = Abhang (voll = perfekt), weiß = flach, orange = Gegenhang, blau = Wasser
    if (!A.on) return; const col = A.k > 0 ? "#3df0a0" : A.k === 0 ? "#ffffff" : A.k === -1 ? "#ff8a3c" : "#4fb4ff"; c.fillStyle = col; for (let i = 2; i < A.n - 1; i += 3) { c.globalAlpha = 0.35 + 0.4 * i / A.n; disc(X(A.x[i]), Y(A.y[i] - 0.045), 0.0085 * Z); } c.globalAlpha = 1;
    const k = seg; at(A.lx); const y = A.k === -2 ? WATER : gY; c.save(); c.translate(X(A.lx), Y(y)); if (A.k !== -2) c.rotate(Math.atan(gS)); const w = (0.085 + 0.008 * sin(t * 14)) * Z; c.fillStyle = "rgba(10,20,60,0.35)"; oval(0, 0.004 * Z, w * 1.12, 0.026 * Z); c.lineWidth = 0.013 * Z; c.strokeStyle = col; c.beginPath(); c.ellipse(0, 0, w, 0.021 * Z, 0, 0, TAU); c.stroke(); if (A.k === 2) { c.fillStyle = col; oval(0, 0, w * 0.75, 0.014 * Z); } c.restore(); seg = k;
  }
  function hero() {
    if (inv > 0 && mode !== TOSS && fl(t * 14) & 1) return;
    const z = Z, x = X(px), y = Y(py), lift = lerp(0.052, 0.04, squash) * z; if (mode === TOSS && toss.t < 0.35) return;
    if (fever || flash > 0) { c.save(); c.globalCompositeOperation = "lighter"; c.globalAlpha = fever ? 0.4 + 0.12 * sin(t * 12) : flash * 1.4; c.translate(x, y - lift); c.scale(0.14 * z, 0.14 * z); c.fillStyle = grads.glow; c.fillRect(-1, -1, 2, 2); c.restore(); }
    c.save(); c.translate(x, y - (ground || mode === TOSS ? 0 : 0)); c.rotate(ground ? ang : 0); c.translate(0, -lift); c.rotate((ground ? 0 : ang) + (mode === TOSS ? 0 : squash * 1.35 + (ground ? 0 : 0.35 * (1 - squash)))); const s = ground && finT > 0 ? 1 + 0.08 * sin(t * 14) : 1; c.scale(1, s); penguin(z * 1.12, squash); c.restore();
  }
  function trail() {
    const v = sqrt2(vx, vy), on = fever ? 1 : clamp((v - 1.9) / 1, 0, 0.5); if (on <= 0 || mode === TOSS) return; const cs = fever ? ["#7cf5c4", "#6fd0ff", "#c99cff"] : ["#ffffff"], n = fever ? NT - 1 : 16;
    c.lineCap = "round"; for (let b = 0; b < cs.length; b++) { c.strokeStyle = cs[b]; for (let i = 1; i < n; i += 2) { const p = (th0 - i + NT) % NT, q = (th0 - i - 2 + NT * 2) % NT, k = 1 - i / n; if (abs(TX[p] - TX[q]) > 0.5) break; const o = (b - 1) * 0.022 * (cs.length > 1 ? 1 : 0) + (fever ? sin(t * 9 - i * 0.5 + b) * 0.008 : 0); c.globalAlpha = k * 0.6 * on; c.lineWidth = (fever ? 0.024 : 0.03) * Z * k; c.beginPath(); c.moveTo(X(TX[p]), Y(TY[p] + o)); c.lineTo(X(TX[q]), Y(TY[q] + o)); c.stroke(); } } c.globalAlpha = 1;
  }
  function colony(s, x0, x1) { // Iglus und jubelnde Pinguine im Auslauf
    const k = seg; seg = segs.length - 1; for (let i = 0; i < 9; i++) { const x = LIP + 0.5 + i * 0.5; if (x < x0 || x > x1) continue; at(x); c.fillStyle = i & 1 ? "#ff7a5c" : "#ffffff"; c.fillRect(X(x) - 0.008 * Z, Y(gY + 0.012), 0.016 * Z, 0.05 * Z); label(i * 10 + 10 + "", X(x), Y(gY + 0.12), 0.045 * Z, "#5a4ea4"); }
    for (let i = 0; i < 24; i++) { const x = LIP + 3.4 + i * 0.27; if (x < x0 - 0.2 || x > x1 + 0.2) continue; at(x); if (i % 6 === 3) { c.fillStyle = "#6f62c0"; c.beginPath(); c.arc(X(x), Y(gY) + 2, 0.15 * Z, PI, 0); c.fill(); c.fillStyle = "#f4f2ff"; c.beginPath(); c.arc(X(x), Y(gY) + 2, 0.138 * Z, PI, 0); c.fill(); c.fillStyle = "#ffc46a"; c.beginPath(); c.arc(X(x), Y(gY) + 2, 0.05 * Z, PI, 0); c.fill(); continue; }
      const j = mode === FIN ? abs(sin(t * 7 + i * 1.3)) * 0.05 : 0; c.save(); c.translate(X(x), Y(gY - 0.04 - j)); if (i & 1) c.scale(-1, 1); c.scale(0.72, 0.72); const gg = ground, m = mode; ground = j < 0.02; if (mode === TOSS) mode = SLIDE; penguin(Z, 0); ground = gg; mode = m; c.restore(); } seg = k;
  }
  function orca() { if (mode !== TOSS) return; const k = toss.t, q = clamp((k - 0.12) / 0.75, 0, 1); if (q <= 0 || q >= 1) return; const x = X(lerp(toss.x, toss.to, 0.25)), y = Y(WATER + 0.12 - 0.3 * sin(q * PI)); c.save(); c.translate(x, y); c.rotate(-1.1 + q * 1.5); const z = Z * 1.15; c.fillStyle = "#0e1424"; oval(0, 0, 0.17 * z, 0.068 * z); poly(-0.14 * z, 0, -0.24 * z, -0.06 * z, -0.2 * z, 0, -0.24 * z, 0.06 * z); poly(-0.04 * z, -0.05 * z, -0.07 * z, -0.14 * z, 0.03 * z, -0.055 * z); c.fillStyle = "#f4f8ff"; oval(0.04 * z, 0.033 * z, 0.12 * z, 0.028 * z); oval(0.095 * z, -0.02 * z, 0.024 * z, 0.012 * z, -0.2); c.fillStyle = "#6fc8ff"; disc(0.12 * z, -0.004 * z, 0.006 * z); c.restore(); }

  function render(ctx) {
    c = ctx; const H = game.host, u = H.u, w = H.w, h = H.h; HH = h; Z = zoom * u; if (!grads || gc !== c) makeGrads(u, h); c.lineCap = "round"; c.lineJoin = "round"; c.globalAlpha = 1;
    const p = PAL[th]; if (thMix < 1) { backdrop(PAL[thOld], grads[thOld], u, w, h, thOld === 2); c.globalAlpha = thMix; } backdrop(p, grads[th], u, w, h, th === 2); c.globalAlpha = 1;
    const nk = th === 4 ? thMix : thOld === 4 ? 1 - thMix : 0; if (nk > 0) { c.fillStyle = "#ffffff"; for (const s of stars) { c.globalAlpha = nk * (0.35 + 0.35 * sin(t * 2 + s[2])); c.fillRect(s[0], s[1], 3, 3); } c.globalAlpha = 1; } if (nk > 0 || fever) aurora(u, w, h, max(nk, fever ? min(1, feverT * 2) * (th === 1 || th === 0 ? 0.8 : 1) : 0));
    if (th === 2) for (const [x, y, r, f] of crystals) { const X0 = ((x * u - cam * 0.45 * u) % (4.4 * u) + 4.4 * u) % (4.4 * u) - 0.2 * u, a = 0.35 + 0.3 * sin(t * 2 + f); c.globalAlpha = a * thMix; c.fillStyle = f > 3 ? "#8fe8ff" : "#c9a4ff"; poly(X0, h * y - r * u * 1.6, X0 + r * u * 0.5, h * y, X0, h * y + r * u * 1.6, X0 - r * u * 0.5, h * y); } c.globalAlpha = 1;

    const x0 = cam - 0.15, x1 = cam + w / Z + 0.15;
    // Vordergrundwasser
    c.fillStyle = p.sea[0]; c.globalAlpha = 0.92; c.fillRect(0, Y(WATER), w, h - Y(WATER) + 2); c.globalAlpha = 1; c.beginPath(); for (let i = 0; i <= 40; i++) { const x = w * i / 40, y = Y(WATER) + sin(i * 0.9 + t * 2.4 + cam * 6) * 0.006 * Z; i ? c.lineTo(x, y) : c.moveTo(x, y); } c.lineWidth = 0.008 * Z; c.strokeStyle = "rgba(255,255,255,0.75)"; c.stroke();
    orca(); caveBack(x0, x1); for (const s of segs) if (s.b > x0 && s.a < x1) drawIsland(s, x0, x1);
    if (END + 16 > x0 && LIP < x1) colony(null, x0, x1);
    const k0 = seg; for (const o of objs) { if (o.x < x0 - 0.2) continue; if (o.x > x1 + 0.4) break; drawObj(o); } seg = k0;
    trail(); aimMark(); hero();
    for (let i = 0; i < NP; i++) if (P.l[i] > 0) { const q = P.l[i] / P.m[i], k = P.k[i], x = X(P.x[i]), y = Y(P.y[i]); if (x < -20 || x > w + 20) continue; c.fillStyle = P.c[i]; if (k === 1) { c.globalAlpha = q * 0.75; disc(x, y, P.r[i] * Z * (2 - q)); } else if (k >= 2) { const r = P.r[i] * Z * q; c.globalAlpha = 1; poly(x, y - r * 1.7, x + r * 0.6, y, x, y + r * 1.7, x - r * 0.6, y); } else { c.globalAlpha = min(1, q * 2); disc(x, y, P.r[i] * Z); } } c.globalAlpha = 1;
    for (const r of rings) if (r.l > 0) { const q = 1 - r.l / 0.5; c.globalAlpha = 1 - q; c.strokeStyle = r.c; c.lineWidth = 0.02 * Z * (1 - q) + 1; c.beginPath(); c.ellipse(X(r.x), Y(r.y), (0.05 + 0.24 * q) * Z, (0.03 + 0.12 * q) * Z, 0, 0, TAU); c.stroke(); } c.globalAlpha = 1;
    // Tempostriche
    const v = sqrt2(vx, vy); if (v > 2.1 && mode !== TOSS) { c.strokeStyle = "#ffffff"; c.lineWidth = u * 0.004; c.globalAlpha = clamp((v - 2.1) * 0.5, 0, 0.45); c.beginPath(); for (let i = 0; i < 12; i++) { const y = h * ((i * 0.618) % 1) * 0.85, x = w - ((t * (1.6 + (i % 5) * 0.25) * w + i * 211) % (w * 1.4)); c.moveTo(x, y); c.lineTo(x + u * 0.13 * v * 0.5, y); } c.stroke(); c.globalAlpha = 1; }
    // Schnee, im Sturm als schräge Striche
    const st = th === 3 ? thMix : thOld === 3 ? 1 - thMix : 0; if (st > 0.3) { c.strokeStyle = "#ffffff"; c.globalAlpha = 0.7 * st; c.lineWidth = u * 0.005; c.beginPath(); for (let i = 0; i < NF; i++) { c.moveTo(F.x[i], F.y[i]); c.lineTo(F.x[i] + u * 0.05 * F.s[i], F.y[i] - u * 0.022 * F.s[i]); } c.stroke(); c.globalAlpha = 0.16 * st; c.fillStyle = "#e8ecf6"; for (let i = 0; i < 3; i++) { const x = ((i * 0.9 * u - t * (0.7 + i * 0.3) * u) % (w + u * 1.4) + w + u * 1.4) % (w + u * 1.4) - u * 0.7; oval(x, h * (0.3 + i * 0.22), u * 0.6, u * 0.13); } c.globalAlpha = 1; } else if (th !== 2) { c.fillStyle = "rgba(255,255,255,0.75)"; for (let i = 0; i < 36; i++) c.fillRect(F.x[i], F.y[i], u * 0.007 * F.s[i], u * 0.007 * F.s[i]); }

    // Die Nacht
    const nx = X(night); if (mode !== FIN) { if (nx > -u * 0.5) { if (nx > 0) { c.fillStyle = "#07081c"; c.fillRect(0, 0, nx + 1, h); c.fillStyle = "#c8dcff"; for (const s of stars) if (s[0] * 0.6 < nx - 8) { c.globalAlpha = 0.5 + 0.4 * sin(t * 3 + s[2]); c.fillRect(s[0] * 0.6, s[1] * 1.8, 3, 3); } c.globalAlpha = 1; } c.save(); c.translate(nx, 0); c.fillStyle = grads.night; c.fillRect(max(0, -nx), 0, u * 0.5 - max(0, -nx), h); c.restore(); const my = h * 0.42 + sin(t * 1.5) * u * 0.02; c.fillStyle = "#fff4cc"; disc(nx - u * 0.02, my, u * 0.055); c.fillStyle = "#2a1f5c"; c.fillRect(nx - u * 0.01, my - u * 0.018, u * 0.012, u * 0.018); c.fillRect(nx + u * 0.017, my - u * 0.018, u * 0.012, u * 0.018); c.fillRect(nx - u * 0.004, my + u * 0.016, u * 0.028, u * 0.006); } else { c.globalAlpha = clamp(1.15 - gap / 6, 0.12, 0.9); c.fillStyle = grads.dusk; c.fillRect(0, 0, u * 0.35, h); c.globalAlpha = 1; } }
    if (gap < 1.1 && mode !== FIN && !over) { c.globalAlpha = clamp((1.1 - gap) * 0.45 * (0.5 + 0.5 * sin(t * 13)), 0, 0.45); c.strokeStyle = "#7a3ce0"; c.lineWidth = u * 0.07; c.strokeRect(0, 0, w, h); c.globalAlpha = 1; }
    if (fever) { c.globalAlpha = 0.3 + 0.12 * sin(t * 8); c.strokeStyle = "#7cf5c4"; c.lineWidth = u * 0.022; c.strokeRect(u * 0.011, u * 0.011, w - u * 0.022, h - u * 0.022); c.globalAlpha = 1; }

    // Wegleiste: Inseln, Nacht, Pinguin; darunter die Serie
    const bx = u * 0.05, by = u * 0.055, bw = w * 0.3, q = x => bx + bw * clamp(x / END, 0, 1); c.lineWidth = u * 0.026; c.strokeStyle = "rgba(8,10,34,0.55)"; c.beginPath(); c.moveTo(bx, by); c.lineTo(bx + bw, by); c.stroke();
    c.lineCap = "butt"; c.lineWidth = u * 0.014; for (let i = 0; i < marks.length; i++) { c.strokeStyle = PAL[marks[i].th].ice; c.beginPath(); c.moveTo(q(marks[i].x) + (i ? 2 : 0), by); c.lineTo(q(i + 1 < marks.length ? marks[i + 1].x : END) - 2, by); c.stroke(); } if (night > 0) { c.strokeStyle = "#0a0a26"; c.beginPath(); c.moveTo(bx, by); c.lineTo(q(night), by); c.stroke(); } c.lineCap = "round"; c.fillStyle = "#fff4cc"; disc(q(night), by, u * 0.011);
    c.fillStyle = "#0e1424"; disc(q(px), by, u * 0.02); c.fillStyle = "#ffffff"; disc(q(px) + u * 0.003, by + u * 0.003, u * 0.011); c.fillStyle = "#ff9a2a"; poly(q(px) + u * 0.014, by - u * 0.006, q(px) + u * 0.028, by, q(px) + u * 0.014, by + u * 0.006);
    for (let i = 0; i < 3; i++) { const x = bx + u * (0.012 + i * 0.036), y = by + u * 0.048, on = fever || streak > i; c.fillStyle = "rgba(8,10,34,0.55)"; disc(x, y, u * 0.014); if (on) { c.fillStyle = fever ? "#ffe27a" : "#7cf5c4"; disc(x, y, u * 0.0095); } } if (fever) label("FIEBER ×2".replace("FIEBER", L10("FIEBER", "FEVER")), bx + u * 0.2, by + u * 0.06, u * 0.036, "#ffe27a", "#241a5c");
    if (banner > 0 && !over) { const a = clamp(min(banner * 2, (2.2 - banner) * 5), 0, 1); c.globalAlpha = a; label((th + 1) + " · " + L10(NAMES[th][0], NAMES[th][1]), w * 0.5, h * 0.27, u * 0.075, "#ffffff", "#1c2a5c"); c.globalAlpha = 1; }
  }

  // ---------- Töne ----------
  const fish = [0, 2, 4, 7, 9].map(n => ({ wave: Wave.SINE, f0: 1175 * Math.pow(2, n / 12), f1: 1175 * Math.pow(2, n / 12), dur: 0.12, vol: 0.16, arp: [0, 12] }));
  const game = {
    info: { id: 28, key: "arcticpenguins", title: "Arctic Penguins", inspiredBy: "Tiny Wings (2011)",
      howToDe: "Bergab halten, bergauf loslassen. In der Luft halten: abtauchen. Ziel: grüne Landung!",
      howToEn: "Hold downhill, release uphill. Hold in the air to dive. Aim for green landings!" },
    theme: { bg: "#1b1640", panel: "rgba(42,35,88,0.8)", text: "#f4f8ff", accent: "#7cf5c4", accent2: "#ff9e7a", font: "bold sans-serif" },
    portrait: false,
    song: { bpm: 116, bpmMax: 150, root: 62, scale: Scales.PENTA_MAJOR, progression: [0, 3, 5, 4, 0, 3, 1, 4], leadWave: Wave.SINE, bassWave: Wave.TRI, arpWave: Wave.PULSE12, drums: Drums.SHUFFLE, bassStyle: BassStyle.OOMPAH, swing: 0.25, density: 0.6, leadOctave: 1, echo: 0.3, vibrato: 0.25, seed: 1107 },
    sfx: [
      { wave: Wave.SINE, f0: 1046, f1: 1046, dur: 0.28, vol: 0.28, arp: [0, 4, 7, 12] },            // 0 perfekte Landung
      { wave: Wave.NOISE, f0: 420, f1: 90, dur: 0.22, vol: 0.32, noise: 0.8, crush: 0.3 },          // 1 Aufprall
      { wave: Wave.NOISE, f0: 500, f1: 2200, dur: 0.18, vol: 0.12, noise: 0.6 },                    // 2 Abheben
      { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.45, vol: 0.24, arp: [0, 4, 7, 12, 16, 19] },   // 3 Fieber
      { wave: Wave.SAW, f0: 320, f1: 1280, dur: 0.28, vol: 0.16 },                                  // 4 Turbo
      { wave: Wave.TRI, f0: 180, f1: 620, dur: 0.26, vol: 0.34, vibrato: 0.5 },                     // 5 Robbe
      { wave: Wave.SINE, f0: 1318, f1: 1568, dur: 0.32, vol: 0.22, arp: [0, 7, 12] },               // 6 Ring, Wolke
      { wave: Wave.NOISE, f0: 900, f1: 120, dur: 0.3, vol: 0.24, noise: 0.9 },                      // 7 Schneeball, Feuerwerk
      { wave: Wave.PULSE12, f0: 2637, f1: 1760, dur: 0.22, vol: 0.18, arp: [12, 7, 3, 0] },         // 8 Eiszapfen
      { wave: Wave.PULSE50, f0: 523, f1: 523, dur: 0.4, vol: 0.18, arp: [0, 7, 12, 16] },           // 9 neue Insel
      { wave: Wave.NOISE, f0: 300, f1: 140, dur: 0.1, vol: 0.14, noise: 0.7 },                      // 10 weiche Landung
      ...fish,                                                                                      // 11–15 Fische (15 zugleich Platscher-Oberton)
      { wave: Wave.TRI, f0: 240, f1: 170, dur: 0.16, vol: 0.26 },                                   // 16 Nacht naht
      { wave: Wave.TRI, f0: 660, f1: 110, dur: 0.9, vol: 0.32, vibrato: 0.4 },                      // 17 Spielende
      { wave: Wave.NOISE, f0: 1600, f1: 200, dur: 0.5, vol: 0.3, noise: 0.95 },                     // 18 Platsch
      { wave: Wave.PULSE25, f0: 330, f1: 880, dur: 0.16, vol: 0.2 },                                // 19 starker Absprung
      { wave: Wave.TRI, f0: 700, f1: 260, dur: 0.12, vol: 0.2 }                                     // 20 Sturzflug
    ],
    host: null, reset, update, render,
    touchDown() { touches++; }, touchMove() {}, touchUp() { touches = max(0, touches - 1); },
    intensity() { return clamp(t / DAY * 0.7 + (fever ? 0.2 : 0) + (gap < 1.1 ? 0.15 : 0), 0, 1); },
    debug() { return { segs, objs, marks, END, LIP, stats, at(x) { const k = seg; at(x); const r = [gY, gS, wet]; seg = k; return r; }, roof, phys, S, VMAX, VFEV, A, get inv() { return inv; }, get hold() { return hold; }, get air() { return air; }, seg(v) { if (v === undefined) return seg; seg = v; }, G, DIVE, get px() { return px; }, get py() { return py; }, get vx() { return vx; }, get vy() { return vy; }, get vt() { return vt; }, get ground() { return ground; }, get mode() { return mode; }, get t() { return t; }, get gap() { return gap; }, get fever() { return fever; }, get streak() { return streak; }, get zoom() { return zoom; }, get finT() { return finT; }, nightAt, get night() { return night; }, get grace() { return grace; } }; }
  };
  Arcade.register(game);
})();
