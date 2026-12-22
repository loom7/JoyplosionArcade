"use strict";
// Endless Spirals – Portierung von EndlessSpirals.kt (Prinzip Super Hexagon).
(function () {
  const PI = Math.PI;
  const SIDES = 6, SECT = 2 * PI / SIDES, TAU = 2 * PI, COS30 = 0.8660254, MAXW = 128;
  const STAGE_NAMES = ["SPIRAL", "VORTEX", "HYPNOSIS", "ILLUSION", "WHIRLPOOL", "TRANCE", "INFINITY", "BEYOND"];
  const STAGE_TEXT = [];
  for (let i = 0; i < 40; i++) STAGE_TEXT.push(i < STAGE_NAMES.length ? STAGE_NAMES[i] : "BEYOND " + (i - STAGE_NAMES.length + 2));
  const F01 = Math.fround(0.1);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // Farbtabellen je Grad Farbton (vorab, keine Strings pro Bild)
  function hsv(h, s, v, alpha) {
    h = ((h % 360) + 360) % 360;
    const f = n => { const k = (n + h / 60) % 6; return Math.round(255 * (v - v * s * Math.max(0, Math.min(k, 4 - k, 1)))); };
    return "rgba(" + f(5) + "," + f(3) + "," + f(1) + "," + (alpha / 255).toFixed(4) + ")";
  }
  const lut = (off, s, v, a) => { const t = []; for (let h = 0; h < 360; h++) t.push(hsv(h + off, s, v, a)); return t; };
  const C_DARK = lut(0, 0.9, 0.16, 255), C_MID = lut(18, 0.85, 0.30, 255), C_WALL = lut(160, 0.45, 1, 255), C_GLOW = lut(160, 0.8, 1, 90);
  const C_SPIRAL = lut(200, 0.9, 1, 34), C_RING = lut(40, 0.6, 1, 40), C_CORE = lut(300, 0.7, 1, 160), C_TRI = lut(330, 0.9, 1, 120);
  const C_FLASH = []; for (let a = 0; a < 256; a++) C_FLASH.push("rgba(255,255,255," + (a / 255).toFixed(4) + ")");

  const sideCos = new Float64Array(SIDES + 1), sideSin = new Float64Array(SIDES + 1);
  for (let i = 0; i <= SIDES; i++) { sideCos[i] = Math.cos(i * SECT); sideSin[i] = Math.sin(i * SECT); }

  // Wände
  const wSide = new Int32Array(MAXW), wDist = new Float64Array(MAXW), wThick = new Float64Array(MAXW), wOn = new Uint8Array(MAXW);

  // Geometrie
  let cx = 0, cy = 0, hexR = 0, rP = 0, spawnR = 0, far = 0;
  // Zustand
  let ang = 0, rot = 0, rotSpeed = 0, rotDir = 1, spiralRot = 0, flipTimer = 0, tail = 0, elapsed = 0, scoreAcc = 0;
  let stage = 0, beat = 0, flash = 0, bumpCool = 0, ringPhase = 0, lastPattern = -1, dead = false, hue = 0;
  // Drehknopf-Steuerung: Fingerweg → Drehwinkel
  let dragId = -1, lastX = 0, pending = 0;
  // Spirale (Punkte beider Arme) und Vignette
  let spiral = [new Float64Array(0), new Float64Array(0)];
  let vignette = null, vigCtx = null, vigW = 0, vigH = 0;

  const dbg = { wOn, wSide, wDist, wThick, rP: 0, ang: 0, stage: 0, elapsed: 0, dead: false, pending: 0, rot: 0 };

  const theme = { bg: "#12001f", panel: "rgba(42,0,69,0.8)", text: "#ffffff", accent: "#ff2bd6", accent2: "#00f0ff", font: "bold sans-serif" };

  function buildSpiral(u, w, h) {
    const k = u * 0.032;
    // Punkte außerhalb der Bildschirmdiagonale sind nie sichtbar und werden weggelassen
    const rMax = Math.min(far, Math.hypot(w, h) / 2 + u * 0.05);
    for (let arm = 0; arm < 2; arm++) {
      const off = arm * PI, pts = [];
      let th = 0.3;
      pts.push(k * th * Math.cos(th + off), k * th * Math.sin(th + off));
      while (k * th < rMax) {
        th += 0.09;
        const r = k * th;
        pts.push(r * Math.cos(th + off), r * Math.sin(th + off));
      }
      spiral[arm] = Float64Array.from(pts);
    }
  }

  const intens = () => Math.min(1, elapsed / 85);
  const speed = () => game.host.u * (0.50 + 0.72 * intens() + 0.004 * Math.max(0, elapsed - 85));
  const rowTime = () => 0.62 - 0.24 * intens();
  const norm = a => { let x = a % TAU; if (x < 0) x += TAU; return x; };
  const sideOf = a => clamp(Math.trunc(norm(a) / SECT), 0, SIDES - 1);
  /** Umrechnung Kreisbahn → Sechseck-Metrik (Wände sind gerade Sechseckseiten). */
  const hexFactor = a => Math.cos((norm(a) % SECT) - SECT * 0.5) / COS30;

  function occupied(side, lo, hi) {
    for (let i = 0; i < MAXW; i++) if (wOn[i] && wSide[i] === side && wDist[i] < hi && wDist[i] + wThick[i] > lo) return true;
    return false;
  }
  function addWall(side, d, t) {
    for (let i = 0; i < MAXW; i++) if (!wOn[i]) {
      wOn[i] = 1; wSide[i] = ((side % SIDES) + SIDES) % SIDES; wDist[i] = d; wThick[i] = t; return;
    }
  }
  /** Ring aus Maske (Bit s = Seite s gefüllt), um o gedreht. */
  function addRow(mask, o, d, t) {
    for (let s = 0; s < SIDES; s++) if (((mask >> s) & 1) === 1) addWall(s + o, d, t);
    if (d + t > tail) tail = d + t;
  }

  function spawnPattern() {
    const host = game.host, r = host.rnd;
    const v = speed();
    const row = v * rowTime();
    const t = host.u * 0.042;
    const o = r.nextInt(SIDES);
    const m = r.nextBoolean() ? 1 : -1;
    let d = spawnR;
    const maxP = stage === 0 ? 2 : stage === 1 ? 4 : 5;
    let p = r.nextInt(maxP + 1);
    if (p === lastPattern && stage > 0) p = (p + 1) % (maxP + 1);
    lastPattern = p;
    tail = 0;
    switch (p) {
      case 0: addRow(0b111110, o, d, t); break; // eine Lücke
      case 1: // Dreizack
        addRow(0b010101, o, d, t);
        if (stage >= 2) addRow(0b101010, o, d + row * 1.1, t);
        break;
      case 2: // zwei gegenüberliegende Lücken, dann eine
        addRow(0b110110, o, d, t);
        addRow(0b111110, o + 1 + r.nextInt(2) * 3, d + row * 1.3, t);
        break;
      case 3: { // Zickzack
        const n = 3 + Math.min(4, stage);
        for (let k = 0; k < n; k++) addRow(k % 2 === 0 ? 0b010101 : 0b101010, o, d + row * k, t);
        break;
      }
      case 4: { // Spirale
        const n = 6 + Math.min(5, stage);
        for (let k = 0; k < n; k++) addRow(0b001111, o + k * m, d + row * 0.72 * k, t * 1.25);
        break;
      }
      default: { // Regen
        const n = 3 + Math.min(3, Math.trunc(stage / 2));
        let g = o;
        for (let k = 0; k < n; k++) {
          addRow(0b111110, g, d, t);
          g += r.nextBoolean() ? 1 : -1;
          if (stage >= 4 && r.nextInt(3) === 0) g += m;
          d += row * 1.25;
        }
      }
    }
    // Abstand bis zum nächsten Muster
    tail += Math.max(row * 0.55, v * (0.85 - 0.35 * intens()));
  }

  function die() {
    const host = game.host;
    dead = true;
    const a = ang + rot;
    const px = cx + Math.cos(a) * rP, py = cy + Math.sin(a) * rP;
    host.sfx(1); host.shake(1);
    host.burst(px, py, theme.accent2, 48);
    host.burst(px, py, theme.accent, 32);
    host.gameOver();
  }

  /** Eine halbe Umdrehung pro 0,22 Bildschirmbreiten Fingerweg. */
  const radPerPx = () => PI / (game.host.w * 0.22);

  function hexOutline(c, r) {
    c.moveTo(r * sideCos[0], r * sideSin[0]);
    for (let s = 1; s < SIDES; s++) c.lineTo(r * sideCos[s], r * sideSin[s]);
    c.closePath();
  }

  const game = {
    info: {
      id: 19, key: "endlessspirals", title: "Endless Spirals", inspiredBy: "Super Hexagon (2012)",
      howToDe: "Ziehe den Finger nach links oder rechts: Das Dreieck dreht sich wie an einem Drehknopf mit.",
      howToEn: "Drag your finger left or right to turn the triangle like a dial."
    },
    theme,
    portrait: false,
    song: { bpm: 152, bpmMax: 188, root: 50, scale: Scales.HARM_MINOR, progression: [0, 5, 3, 4, 0, 5, 1, 4],
      leadWave: Wave.SAW, bassWave: Wave.PULSE25, arpWave: Wave.PULSE12, drums: Drums.BREAK, bassStyle: BassStyle.OCTAVE,
      swing: 0, density: 0.72, leadOctave: 1, echo: 0.28, vibrato: 0.25, seed: 1919 },
    sfx: [
      { wave: Wave.PULSE25, f0: 440, f1: 880, dur: 0.35, vol: 0.28, arp: [0, 3, 7, 12, 15, 19] }, // 0 neue Stufe
      { wave: Wave.SAW, f0: 600, f1: 60, dur: 0.7, vol: 0.35, noise: 0.5, crush: 0.6 },           // 1 Tod
      { wave: Wave.SINE, f0: 300, f1: 1200, dur: 0.22, vol: 0.18, vibrato: 0.4 },                 // 2 Rotationswechsel
      { wave: Wave.PULSE12, f0: 1600, f1: 1400, dur: 0.04, vol: 0.12 },                           // 3 an Wand gestoßen
      { wave: Wave.TRI, f0: 1200, f1: 300, dur: 0.45, vol: 0.25, crush: 0.2 },                    // 4 Start-Whoosh
      { wave: Wave.PULSE50, f0: 1320, f1: 1320, dur: 0.08, vol: 0.15, arp: [0, 12] }              // 5 Sekunden-Tick
    ],
    host: null,

    reset() {
      const host = game.host, u = host.u;
      cx = host.w * 0.5; cy = host.h * 0.5;
      hexR = u * 0.075; rP = u * 0.135;
      spawnR = u * 1.32;
      ang = SECT * 4.5; // unten mittig
      rot = 0; rotDir = host.rnd.nextBoolean() ? 1 : -1; rotSpeed = 0.55;
      spiralRot = 0; flipTimer = 4 + host.rnd.nextFloat() * 2;
      wOn.fill(0);
      tail = spawnR + u * 0.35;
      elapsed = 0; scoreAcc = 0; stage = 0; beat = 0; flash = 0.6; bumpCool = 0;
      ringPhase = 0; lastPattern = -1; dead = false; hue = host.rnd.nextFloat() * 360;
      dragId = -1; pending = 0;
      far = host.w * 1.2;
      buildSpiral(u, host.w, host.h);
      vignette = null;
      host.sfx(4);
    },

    intensity: () => intens(),

    update(dt) {
      if (dead) return;
      const host = game.host, u = host.u;
      elapsed += dt;
      const v = speed();
      const i = intens();

      // Takt / Puls
      const bpm = 152 + 36 * i;
      beat += dt * bpm / 60;
      flash = Math.max(0, flash - dt * 1.6);
      bumpCool -= dt;
      hue = (hue + dt * (10 + 25 * i)) % 360;

      // Punkte: 1 pro 0,1 s
      scoreAcc = Math.fround(scoreAcc + Math.fround(dt));   // Float-Genauigkeit wie im Original
      while (scoreAcc >= F01) {
        scoreAcc = Math.fround(scoreAcc - F01); host.addScore(1);
        if (host.score % 50 === 0) host.sfx(5);
      }

      // Stufen alle 10 s
      const st = Math.trunc(elapsed / 10);
      if (st > stage) {
        stage = st;
        rotDir = -rotDir;
        flash = 1;
        host.sfx(0); host.shake(0.25);
        host.popup(cx, cy - u * 0.24, STAGE_TEXT[Math.min(stage, STAGE_TEXT.length - 1)], theme.accent2);
        host.burst(cx, cy, theme.accent, 30);
      }

      // Feldrotation mit plötzlichen Richtungswechseln
      rotSpeed = 0.55 + 1.9 * i;
      flipTimer -= dt;
      if (flipTimer <= 0) {
        flipTimer = 2.5 + host.rnd.nextFloat() * (4.5 - 2 * i);
        if (elapsed > 4) { rotDir = -rotDir; host.sfx(2); flash = Math.max(flash, 0.25); }
      }
      const wobble = 1 + 0.35 * Math.sin(elapsed * 1.7);
      rot += rotDir * rotSpeed * wobble * dt;
      spiralRot -= rotDir * (1.2 + 2.5 * i) * dt;
      ringPhase += v * dt * 0.6;

      // Wände bewegen
      tail -= v * dt;
      for (let k = 0; k < MAXW; k++) if (wOn[k]) {
        wDist[k] -= v * dt;
        if (wDist[k] + wThick[k] < hexR * 0.9) wOn[k] = 0;
      }
      if (tail < spawnR) spawnPattern();

      // Spieler
      const lo = rP - u * 0.004;
      const hi = rP + u * 0.032;
      if (pending !== 0) {
        // Dem Finger direkt folgen, aber höchstens 18 rad/s
        const maxStep = 18 * dt;
        const step = clamp(pending, -maxStep, maxStep);
        const cur = sideOf(ang);
        const na = ang + step;
        const ns = sideOf(na);
        const f = hexFactor(na);
        if (ns !== cur && occupied(ns, lo * f, hi * f)) {
          ang = step > 0 ? (cur + 1) * SECT - 0.002 : cur * SECT + 0.002;
          pending = 0;   // an der Wand anliegen
          if (bumpCool <= 0) { host.sfx(3); bumpCool = 0.18; }
        } else { ang = norm(na); pending -= step; }
      }
      const f = hexFactor(ang);
      if (occupied(sideOf(ang), lo * f, hi * f)) die();
    },

    render(c) {
      const host = game.host, u = host.u, w = host.w, hh = host.h;
      const frac = beat - Math.trunc(beat);
      const q = 1 - frac, p = q * q * q;
      const scale = 1 + 0.04 * p * (0.4 + intens());
      let hi = Math.round(hue) % 360; if (hi < 0) hi += 360;

      const dark = C_DARK[hi], mid = C_MID[hi], wall = C_WALL[hi], glow = C_GLOW[hi];

      c.fillStyle = dark;
      c.fillRect(0, 0, w, hh);
      c.save();
      c.lineJoin = "round"; c.lineCap = "round";
      c.translate(cx, cy);
      c.scale(scale, scale);
      c.rotate(rot);

      // Op-Art-Sektoren
      c.fillStyle = mid;
      for (let s = 0; s < SIDES; s += 2) {
        c.save(); c.rotate(s * SECT);
        c.beginPath(); c.moveTo(0, 0);
        c.lineTo(far * sideCos[0], far * sideSin[0]); c.lineTo(far * sideCos[1], far * sideSin[1]); c.closePath();
        c.fill();
        c.restore();
      }

      // Hypnotische Gegenspirale
      c.save();
      c.rotate(spiralRot - rot);
      c.lineWidth = u * 0.022;
      c.strokeStyle = C_SPIRAL[hi];
      c.beginPath();
      for (let a = 0; a < 2; a++) {
        const s = spiral[a];
        c.moveTo(s[0], s[1]);
        for (let n = 2; n < s.length; n += 2) c.lineTo(s[n], s[n + 1]);
      }
      c.stroke();
      c.restore();

      // Nach innen laufende Sechseck-Ringe (Tunnel)
      c.beginPath();
      const span = spawnR, gap = u * 0.16;
      for (let k = 0; k < 9; k++) {
        let r = (k * gap - ringPhase) % span;
        if (r < 0) r += span;
        r += hexR;
        hexOutline(c, r);
      }
      c.lineWidth = u * 0.006;
      c.strokeStyle = C_RING[hi];
      c.stroke();

      // Wände
      c.beginPath();
      for (let i = 0; i < MAXW; i++) if (wOn[i]) {
        const s = wSide[i];
        const r0 = Math.max(wDist[i], hexR * 0.95);
        const r1 = wDist[i] + wThick[i];
        if (r1 <= r0) continue;
        c.moveTo(r0 * sideCos[s], r0 * sideSin[s]);
        c.lineTo(r1 * sideCos[s], r1 * sideSin[s]);
        c.lineTo(r1 * sideCos[s + 1], r1 * sideSin[s + 1]);
        c.lineTo(r0 * sideCos[s + 1], r0 * sideSin[s + 1]);
        c.closePath();
      }
      c.lineWidth = u * (0.014 + 0.012 * p);
      c.strokeStyle = glow;
      c.stroke();
      c.fillStyle = wall;
      c.fill();

      // Zentrum
      c.beginPath();
      const hr = hexR * (1 + 0.18 * p);
      hexOutline(c, hr);
      c.fillStyle = dark;
      c.fill();
      c.lineWidth = u * 0.009;
      c.strokeStyle = wall;
      c.stroke();
      c.beginPath();
      hexOutline(c, hr * 0.45 * (1 + 0.3 * Math.sin(elapsed * 6)));
      c.fillStyle = C_CORE[hi];
      c.fill();

      // Spieler-Dreieck
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const tip = rP + u * 0.034;
      const base = rP - u * 0.002;
      const hw = u * 0.021;
      c.beginPath();
      c.moveTo(ca * tip, sa * tip);
      c.lineTo(ca * base - sa * hw, sa * base + ca * hw);
      c.lineTo(ca * base + sa * hw, sa * base - ca * hw);
      c.closePath();
      c.lineWidth = u * 0.012;
      c.strokeStyle = C_TRI[hi];
      c.stroke();
      c.fillStyle = dead ? theme.accent : "#ffffff";
      c.fill();

      c.restore();

      // Vignette, Blitz, Todes-Tönung
      if (vignette === null || vigCtx !== c || vigW !== w || vigH !== hh) {
        vignette = c.createRadialGradient(cx, cy, 0, cx, cy, w * 0.62);
        vignette.addColorStop(0, "rgba(0,0,0,0)");
        vignette.addColorStop(0.55, "rgba(0,0,0," + (0x22 / 255) + ")");
        vignette.addColorStop(1, "rgba(0,0,0," + (0xC0 / 255) + ")");
        vigCtx = c; vigW = w; vigH = hh;
      }
      c.fillStyle = vignette;
      c.fillRect(0, 0, w, hh);
      if (flash > 0) {
        c.fillStyle = C_FLASH[clamp(Math.trunc(flash * 90), 0, 255)];
        c.fillRect(0, 0, w, hh);
      }
      if (dead) {
        c.fillStyle = "rgba(255,0,64,0.4)";
        c.fillRect(0, 0, w, hh);
      }
    },

    touchDown(id, x, y) { if (dragId < 0) { dragId = id; lastX = x; } },
    touchMove(id, x, y) {
      if (id !== dragId) return;
      pending = clamp(pending + (x - lastX) * radPerPx(), -PI, PI);
      lastX = x;
    },
    touchUp(id, x, y) { if (id === dragId) { dragId = -1; pending = 0; } },

    debug() {
      dbg.rP = rP; dbg.ang = ang; dbg.stage = stage; dbg.elapsed = elapsed; dbg.dead = dead; dbg.pending = pending; dbg.rot = rot;
      return dbg;
    }
  };
  Arcade.register(game);
})();
