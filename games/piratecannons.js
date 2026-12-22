"use strict";
(function () {
  // Pirate Cannons – Portierung von PirateCannons.kt
  const MAXS = 10, MAXB = 8, DOTS = 16, PI = Math.PI, DEG = Math.PI / 180;

  // ---------- Geometrie ----------
  let seaY = 0, platY = 0, harborX = 0, cliffEdge = 0, pivX = 0, pivY = 0, shipL = 0, grav = 0, maxV = 0, pullMax = 0, ballR = 0;
  // ---------- Zustand ----------
  let t = 0, over = false, lives = 3, lostFlash = 0, wind = 0, windTarget = 0, windTimer = 0, cooldown = 0, recoil = 0, angle = 0.6, spawnT = 0, streak = 0;
  let aiming = false, aimId = -1, ax0 = 0, ay0 = 0, avx = 0, avy = 0;

  const shOn = new Array(MAXS).fill(false);
  const shX = new Float32Array(MAXS), shS = new Float32Array(MAXS), shV = new Float32Array(MAXS), shSink = new Float32Array(MAXS),
    shPhase = new Float32Array(MAXS), shFlash = new Float32Array(MAXS);
  const shHp = new Int32Array(MAXS), shMaxHp = new Int32Array(MAXS), shPts = new Int32Array(MAXS), shType = new Int32Array(MAXS);
  const bOn = new Array(MAXB).fill(false);
  const bx = new Float32Array(MAXB), by = new Float32Array(MAXB), bvx = new Float32Array(MAXB), bvy = new Float32Array(MAXB);
  const dotX = new Float32Array(DOTS), dotY = new Float32Array(DOTS);
  const cloudX = new Float32Array(4), cloudY = new Float32Array(4), cloudS = new Float32Array(4);
  let chestOn = false, chestX = 0, chestTimer = 0, chestPhase = 0;

  // Verläufe (beim ersten Zeichnen nach reset angelegt)
  let skyG = null, seaG = null, sunG = null, windFont = "bold 20px serif";

  const clamp = (v, lo, hi) => v < lo ? lo : (v > hi ? hi : v);

  // ---------- Zeichenhelfer ----------
  function rect(c, l, t0, r, b) { c.fillRect(l, t0, r - l, b - t0); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, PI * 2); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function roundRect(c, l, t0, r, b, rad) {
    const q = Math.max(0, Math.min(rad, (r - l) / 2, (b - t0) / 2));
    c.beginPath();
    c.moveTo(l + q, t0);
    c.lineTo(r - q, t0); c.arcTo(r, t0, r, t0 + q, q);
    c.lineTo(r, b - q); c.arcTo(r, b, r - q, b, q);
    c.lineTo(l + q, b); c.arcTo(l, b, l, b - q, q);
    c.lineTo(l, t0 + q); c.arcTo(l, t0, l + q, t0, q);
    c.closePath(); c.fill();
  }

  // ---------- Formen ----------
  // Rumpf (Bug zeigt nach links), Wasserlinie y=0
  function hullPath(c, L) {
    c.beginPath();
    c.moveTo(-0.64 * L, -0.2 * L);
    c.quadraticCurveTo(-0.1 * L, -0.12 * L, 0.36 * L, -0.17 * L);
    c.lineTo(0.52 * L, -0.24 * L);
    c.lineTo(0.46 * L, 0.02 * L);
    c.quadraticCurveTo(0.4 * L, 0.12 * L, 0.2 * L, 0.12 * L);
    c.lineTo(-0.34 * L, 0.12 * L);
    c.quadraticCurveTo(-0.5 * L, 0.05 * L, -0.64 * L, -0.2 * L);
    c.closePath(); c.fill();
  }
  function castlePath(c, L) {
    c.beginPath();
    c.moveTo(0.24 * L, -0.17 * L); c.lineTo(0.28 * L, -0.31 * L); c.lineTo(0.56 * L, -0.33 * L); c.lineTo(0.52 * L, -0.22 * L);
    c.closePath(); c.fill();
  }
  function sailPath(c, L) {
    c.beginPath();
    c.moveTo(-0.2 * L, -0.92 * L); c.lineTo(0.2 * L, -0.92 * L);
    c.quadraticCurveTo(0.14 * L, -0.62 * L, 0.22 * L, -0.34 * L); c.lineTo(-0.22 * L, -0.34 * L);
    c.quadraticCurveTo(-0.34 * L, -0.62 * L, -0.2 * L, -0.92 * L); c.closePath(); c.fill();
  }
  function sailSmall(c, L) {
    c.beginPath();
    c.moveTo(-0.14 * L, -0.74 * L); c.lineTo(0.14 * L, -0.74 * L);
    c.quadraticCurveTo(0.1 * L, -0.55 * L, 0.15 * L, -0.36 * L); c.lineTo(-0.15 * L, -0.36 * L);
    c.quadraticCurveTo(-0.24 * L, -0.55 * L, -0.14 * L, -0.74 * L); c.closePath(); c.fill();
  }
  function jibPath(c, L) {
    c.beginPath();
    c.moveTo(-0.08 * L, -0.86 * L); c.quadraticCurveTo(-0.42 * L, -0.5 * L, -0.62 * L, -0.22 * L);
    c.lineTo(-0.1 * L, -0.3 * L); c.closePath(); c.fill();
  }

  // ============================================================
  function spawnShip(host) {
    let s = -1;
    for (let i = 0; i < MAXS; i++) if (!shOn[i]) { s = i; break; }
    if (s < 0) return;
    const r = host.rnd.nextFloat();
    const speedMul = 1 + t / 75;
    const base = host.u * 0.12 * speedMul;
    if (r < 0.33) { shType[s] = 0; shS[s] = 0.72; shV[s] = base * 1.55; shMaxHp[s] = 1; shPts[s] = 30; }
    else if (r < 0.75) { shType[s] = 1; shS[s] = 1; shV[s] = base; shMaxHp[s] = 1; shPts[s] = 20; }
    else { shType[s] = 2; shS[s] = 1.35; shV[s] = base * 0.72; shMaxHp[s] = 2; shPts[s] = 40; }
    shV[s] *= 0.9 + host.rnd.nextFloat() * 0.2;
    shHp[s] = shMaxHp[s];
    shX[s] = host.w + shipL * shS[s] * 0.7;
    shSink[s] = -1;
    shPhase[s] = host.rnd.nextFloat() * 6.28;
    shFlash[s] = 0;
    shOn[s] = true;
  }

  function shipWaterY(host, s) { return seaY + Math.sin(shPhase[s]) * host.u * 0.006; }

  function hitShip(host, s, x, y) {
    const u = host.u;
    shHp[s]--;
    shFlash[s] = 1;
    host.sfx(2);
    host.burst(x, y, "#B07A44", 16);
    host.burst(x, y, "#FF9A3A", 10);
    if (shHp[s] > 0) {
      host.popup(x, y - u * 0.06, "CRACK!", "#FFC94A");
      host.shake(0.2);
      return;
    }
    shSink[s] = 0;
    streak++;
    const dist = clamp((shX[s] - harborX) / (host.w - harborX), 0, 1);
    let pts = Math.trunc(Math.trunc(shPts[s] * (1 + 2 * dist)) / 5) * 5;
    if (streak >= 3) pts += 10 * Math.min(streak - 2, 5);
    host.addScore(pts);
    host.sfx(3);
    host.shake(0.35);
    host.burst(shX[s], shipWaterY(host, s) - shipL * shS[s] * 0.3, "#9AA0A8", 22);
    const label = dist > 0.72 ? "LONG SHOT +" + pts : (streak >= 3 ? "x" + streak + " +" + pts : "+" + pts);
    host.popup(shX[s], Math.max(host.h * 0.2, shipWaterY(host, s) - shipL * shS[s] * 1.05), label, "#FFC94A");
  }

  // ---------- Zielen ----------
  function muzzleX(host, a) { return pivX + Math.cos(a) * host.u * (0.1 - recoil * 0.025); }
  function muzzleY(host, a) { return pivY - Math.sin(a) * host.u * (0.1 - recoil * 0.025); }

  function setAim(host, x, y) {
    let dx = ax0 - x, dy = ay0 - y;
    const len = Math.sqrt(dx * dx + dy * dy);
    if (len > pullMax) { dx *= pullMax / len; dy *= pullMax / len; }
    avx = dx / pullMax * maxV;
    avy = dy / pullMax * maxV;
    if (avx < 0) avx = 0;
    const a = Math.atan2(-avy, Math.max(avx, 0.001));
    angle = clamp(a, -0.25, 1.45);
    computeDots(host);
  }

  function computeDots(host) {
    let x = muzzleX(host, angle), y = muzzleY(host, angle);
    let vx = avx, vy = avy;
    const step = 0.045;
    for (let i = 0; i < DOTS; i++) {
      vx += wind * step; vy += grav * step;
      x += vx * step; y += vy * step;
      dotX[i] = x; dotY[i] = y;
    }
  }

  function power() { return Math.sqrt(avx * avx + avy * avy) / maxV; }

  // ============================================================
  function drawShip(c, host, s) {
    const u = host.u;
    const L = shipL;
    const sc = shS[s];
    const wy = shipWaterY(host, s);
    const sink = shSink[s];
    c.save();
    c.translate(shX[s], wy);
    let rot = Math.sin(shPhase[s] * 0.8) * 2.5;
    if (sink >= 0) {
      rot += -sink * 22;
      c.translate(0, sink * sink * L * sc * 0.45);
    }
    c.rotate(rot * DEG);
    c.scale(sc, sc);
    c.fillStyle = "#3B2617";
    rect(c, -0.012 * L, -1.02 * L, 0.012 * L, -0.15 * L);
    if (shType[s] >= 1) rect(c, 0.29 * L, -0.82 * L, 0.31 * L, -0.25 * L);
    const dmg = shHp[s] < shMaxHp[s] || sink >= 0;
    c.fillStyle = dmg ? "#B9A88A" : "#F1E8D2";
    sailPath(c, L);
    if (shType[s] >= 1) { c.save(); c.translate(0.3 * L, 0); sailSmall(c, L); c.restore(); }
    if (shType[s] === 2) jibPath(c, L);
    c.fillStyle = "#B8322A";
    rect(c, -0.24 * L, -0.66 * L, 0.18 * L, -0.6 * L);
    if (dmg) {
      c.fillStyle = "#2A1E16";
      circle(c, -0.05 * L, -0.52 * L, 0.05 * L);
    }
    const wv = Math.sin(shPhase[s] * 2.5) * 0.02 * L;
    c.fillStyle = "#E0482F";
    c.beginPath();
    c.moveTo(0, -1.02 * L); c.lineTo(0.16 * L, -0.99 * L + wv); c.lineTo(0, -0.95 * L); c.closePath(); c.fill();
    c.fillStyle = shFlash[s] > 0 ? "#E0A070" : "#6B4024";
    hullPath(c, L);
    c.fillStyle = "#5A341C";
    castlePath(c, L);
    c.fillStyle = "#D9A441";
    rect(c, -0.5 * L, -0.1 * L, 0.44 * L, -0.075 * L);
    c.fillStyle = "#1A120C";
    const ports = shType[s] === 2 ? 5 : (shType[s] === 1 ? 3 : 2);
    const gap = 0.62 * L / (ports - 1);
    for (let k = 0; k < ports; k++) {
      const px = -0.3 * L + k * gap;
      rect(c, px - 0.025 * L, -0.05 * L, px + 0.025 * L, 0);
    }
    c.fillStyle = "#FFD27A";
    rect(c, 0.36 * L, -0.29 * L, 0.42 * L, -0.25 * L);
    c.restore();

    if (shHp[s] < shMaxHp[s] && sink < 0) {
      const tt = shPhase[s];
      c.fillStyle = "#5A5A60";
      for (let k = 0; k < 3; k++) {
        const ph = (tt * 0.4 + k / 3) % 1;
        c.globalAlpha = Math.trunc((1 - ph) * 120) / 255;
        circle(c, shX[s] + L * sc * (0.1 + ph * 0.25), wy - L * sc * (0.3 + ph * 0.7), u * 0.015 * sc * (1 + ph * 1.5));
      }
      c.globalAlpha = 1;
    }
    if (sink < 0) {
      c.strokeStyle = "rgba(255,255,255,0.6)"; c.lineWidth = u * 0.005;
      const bx0 = shX[s] - 0.6 * L * sc;
      line(c, bx0, wy + u * 0.006, bx0 + L * sc * 0.25, wy + u * 0.012);
    }
  }

  function drawLifeChest(c, host, x, base, full) {
    const u = host.u;
    const cw = u * 0.034, ch = u * 0.024;
    if (full) {
      c.fillStyle = "#7A4A22";
      rect(c, x - cw / 2, base - ch, x + cw / 2, base);
      c.fillStyle = "#8E5A2C";
      roundRect(c, x - cw / 2, base - ch - u * 0.012, x + cw / 2, base - ch + u * 0.006, u * 0.008);
      c.fillStyle = "#FFC94A";
      rect(c, x - cw / 2, base - ch - u * 0.002, x + cw / 2, base - ch + u * 0.003);
      rect(c, x - u * 0.004, base - ch - u * 0.002, x + u * 0.004, base - ch + u * 0.009);
      const g = Math.sin(t * 4 + x) * 0.5 + 0.5;
      c.globalAlpha = Math.trunc(g * 200) / 255;
      c.fillStyle = "#FFFFFF";
      circle(c, x + cw * 0.3, base - ch - u * 0.006, u * 0.003);
      c.globalAlpha = 1;
    } else {
      c.strokeStyle = "rgba(255,201,74,0.533)"; c.lineWidth = u * 0.003;
      c.strokeRect(x - cw / 2, base - ch, cw, ch);
      line(c, x - cw / 2, base - ch, x - cw / 2 - u * 0.006, base - ch - u * 0.02);
    }
  }

  function drawFloatChest(c, host) {
    const u = host.u;
    const y = seaY - u * 0.012 + Math.sin(chestPhase) * u * 0.006;
    c.save();
    c.translate(chestX, y);
    c.rotate(Math.sin(chestPhase * 0.7) * 8 * DEG);
    c.fillStyle = "#7A4A22";
    rect(c, -u * 0.025, -u * 0.012, u * 0.025, u * 0.014);
    c.fillStyle = "#8E5A2C";
    roundRect(c, -u * 0.025, -u * 0.028, u * 0.025, -u * 0.008, u * 0.01);
    c.fillStyle = "#FFC94A";
    rect(c, -u * 0.025, -u * 0.012, u * 0.025, -u * 0.007);
    rect(c, -u * 0.005, -u * 0.012, u * 0.005, u * 0.002);
    const g = Math.sin(chestPhase * 2) * 0.5 + 0.5;
    c.globalAlpha = Math.trunc(g * 230) / 255;
    c.fillStyle = "#FFF6C0";
    circle(c, u * 0.015, -u * 0.024, u * 0.004 + g * u * 0.003);
    c.globalAlpha = 1;
    c.restore();
    c.fillStyle = "rgba(46,127,147,0.8)";
    roundRect(c, chestX - u * 0.035, seaY + u * 0.002, chestX + u * 0.035, seaY + u * 0.014, u * 0.006);
  }

  function drawCannon(c, host) {
    const u = host.u;
    const back = recoil * u * 0.02;
    c.save();
    c.translate(pivX - Math.cos(angle) * back, pivY + Math.sin(angle) * back);
    c.rotate(-angle);
    c.fillStyle = "#2B2B33";
    roundRect(c, -u * 0.035, -u * 0.02, u * 0.1, u * 0.02, u * 0.012);
    c.fillStyle = "#3E3E4A";
    rect(c, u * 0.085, -u * 0.024, u * 0.1, u * 0.024);
    rect(c, u * 0.02, -u * 0.022, u * 0.03, u * 0.022);
    c.fillStyle = "rgba(255,255,255,0.333)";
    rect(c, -u * 0.02, -u * 0.016, u * 0.085, -u * 0.01);
    c.fillStyle = "#2B2B33";
    circle(c, -u * 0.04, 0, u * 0.012);
    c.restore();
    c.fillStyle = "#6B4024";
    roundRect(c, pivX - u * 0.05, pivY - u * 0.005, pivX + u * 0.035, pivY + u * 0.03, u * 0.006);
    c.fillStyle = "#3B2617";
    circle(c, pivX - u * 0.03, platY - u * 0.014, u * 0.016);
    circle(c, pivX + u * 0.02, platY - u * 0.014, u * 0.016);
    c.fillStyle = "#D9A441";
    circle(c, pivX - u * 0.03, platY - u * 0.014, u * 0.005);
    circle(c, pivX + u * 0.02, platY - u * 0.014, u * 0.005);
    c.fillStyle = "#1C1C22";
    const sx = pivX - u * 0.1;
    circle(c, sx, platY - u * 0.01, u * 0.01);
    circle(c, sx + u * 0.02, platY - u * 0.01, u * 0.01);
    circle(c, sx + u * 0.01, platY - u * 0.027, u * 0.01);
    if (cooldown <= 0) {
      const g = Math.sin(t * 10) * 0.5 + 0.5;
      c.globalAlpha = Math.trunc(150 + g * 105) / 255;
      c.fillStyle = "#FFA030";
      circle(c, pivX - Math.cos(angle) * u * 0.045, pivY + Math.sin(angle) * u * 0.045 - u * 0.012, u * (0.004 + g * 0.003));
      c.globalAlpha = 1;
    }
  }

  function drawWind(c, host) {
    const u = host.u, h = host.h;
    const cx = u * 0.7, cy = h * 0.2;
    c.fillStyle = "rgba(59,36,20,0.6)";
    roundRect(c, cx - u * 0.13, cy - u * 0.045, cx + u * 0.13, cy + u * 0.045, u * 0.02);
    c.font = windFont; c.textAlign = "center";
    c.fillStyle = "#F6E7C1";
    c.fillText("WIND", cx, cy - u * 0.012);
    const maxW = u * 0.42;
    const frac = clamp(wind / maxW, -1, 1);
    const len = frac * u * 0.11;
    const col = Math.abs(frac) > 0.6 ? "#E0482F" : "#FFC94A";
    c.lineWidth = u * 0.008;
    c.strokeStyle = col;
    const ay = cy + u * 0.022;
    if (Math.abs(len) < u * 0.006) {
      c.fillStyle = col;
      circle(c, cx, ay, u * 0.006);
    } else {
      line(c, cx - len * 0.2, ay, cx + len, ay);
      const d = len > 0 ? 1 : -1;
      line(c, cx + len, ay, cx + len - d * u * 0.015, ay - u * 0.012);
      line(c, cx + len, ay, cx + len - d * u * 0.015, ay + u * 0.012);
    }
  }

  // ============================================================
  const game = {
    info: {
      id: 26, key: "piratecannons", title: "Pirate Cannons", inspiredBy: "Artillery / Gorillas (1991)",
      howToDe: "Ziehe nach hinten zum Zielen, lass los zum Feuern – versenke die Schiffe vor dem Hafen.",
      howToEn: "Pull back to aim, release to fire – sink the ships before they reach the harbor."
    },
    theme: { bg: "#0E2A3F", panel: "rgba(59,36,20,0.8)", text: "#F6E7C1", accent: "#FFC94A", accent2: "#E0482F", font: "bold serif" },
    portrait: false,
    song: {
      bpm: 112, bpmMax: 152, root: 50, scale: Scales.DORIAN,
      progression: [0, 0, 6, 6, 0, 0, 6, 4],
      leadWave: Wave.PULSE12, bassWave: Wave.TRI, arpWave: Wave.PULSE50,
      drums: Drums.MARCH, bassStyle: BassStyle.OOMPAH,
      swing: 0.12, density: 0.6, leadOctave: 1, echo: 0.18, vibrato: 0.45, seed: 26
    },
    sfx: [
      { wave: Wave.NOISE, f0: 180, f1: 40, dur: 0.45, vol: 0.38, noise: 1, crush: 0.3 },                  // 0 Kanonenschuss
      { wave: Wave.NOISE, f0: 1400, f1: 300, dur: 0.3, vol: 0.18, noise: 0.9 },                            // 1 Platsch
      { wave: Wave.PULSE50, f0: 300, f1: 90, dur: 0.25, vol: 0.3, noise: 0.6, crush: 0.4 },                // 2 Treffer (Holz splittert)
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.5, vol: 0.24, arp: [12, 7, 3, 0, -5] },               // 3 Schiff versenkt
      { wave: Wave.TRI, f0: 220, f1: 55, dur: 0.7, vol: 0.35, noise: 0.3, vibrato: 0.5 },                  // 4 Schiff im Hafen / Schatz weg
      { wave: Wave.PULSE50, f0: 988, f1: 988, dur: 0.3, vol: 0.24, arp: [0, 4, 7, 12, 16] },               // 5 Schatzbonus
      { wave: Wave.NOISE, f0: 500, f1: 1600, dur: 0.6, vol: 0.12, noise: 1 },                              // 6 Windwechsel
      { wave: Wave.PULSE25, f0: 440, f1: 110, dur: 1.1, vol: 0.3, arp: [0, -2, -5, -7, -12], vibrato: 0.4 } // 7 Spielende
    ],
    host: null,

    reset() {
      const host = this.host;
      const u = host.u, w = host.w, h = host.h;
      seaY = h * 0.74;
      platY = h * 0.60;
      cliffEdge = u * 0.40;
      harborX = u * 0.55;
      pivX = u * 0.31;
      pivY = platY - u * 0.045;
      shipL = u * 0.2;
      grav = u * 1.6;
      maxV = u * 2.15;
      pullMax = u * 0.32;
      ballR = u * 0.017;

      skyG = null; seaG = null; sunG = null;
      windFont = "bold " + (u * 0.028) + "px serif";

      for (let i = 0; i < 4; i++) {
        cloudX[i] = w * (0.15 + 0.25 * i) + host.rnd.nextFloat() * u * 0.2;
        cloudY[i] = h * (0.17 + 0.12 * host.rnd.nextFloat());
        cloudS[i] = 0.7 + host.rnd.nextFloat() * 0.6;
      }

      t = 0; over = false; lives = 3; lostFlash = 0;
      wind = 0; windTarget = 0; windTimer = 8;
      cooldown = 0; recoil = 0; angle = 0.6; spawnT = 1.6;
      streak = 0;
      aiming = false; aimId = -1; ax0 = 0; ay0 = 0; avx = 0; avy = 0;
      shOn.fill(false); bOn.fill(false);
      chestOn = false; chestTimer = 14; chestX = 0; chestPhase = 0;
    },

    update(dt) {
      if (over) return;
      const host = this.host;
      const u = host.u, w = host.w, h = host.h;
      t += dt;
      lostFlash = Math.max(0, lostFlash - dt);
      cooldown -= dt;
      recoil = Math.max(0, recoil - dt * 4);

      // Wind
      windTimer -= dt;
      if (windTimer <= 0) {
        windTimer = 9 + host.rnd.nextFloat() * 7;
        const maxW = 0.12 + 0.3 * this.intensity();
        let nt = (host.rnd.nextFloat() * 2 - 1) * maxW * u;
        if (Math.abs(nt - windTarget) < u * 0.06) nt = -nt;
        windTarget = nt;
        host.sfx(6);
        host.popup(u * 0.7, h * 0.3, nt < 0 ? "◄ WIND" : "WIND ►", "#E8F4FF");
      }
      wind += (windTarget - wind) * Math.min(1, dt * 1.2);

      for (let i = 0; i < 4; i++) {
        cloudX[i] += (u * 0.02 + wind * 0.25) * dt * cloudS[i];
        if (cloudX[i] > w + u * 0.3) cloudX[i] = -u * 0.3;
        if (cloudX[i] < -u * 0.3) cloudX[i] = w + u * 0.3;
      }

      // Schiffe erzeugen
      if (t > 1.5) {
        spawnT -= dt;
        if (spawnT <= 0) {
          spawnShip(host);
          const base = Math.max(1.05, 3.5 - t * 0.028);
          spawnT = base * (0.8 + host.rnd.nextFloat() * 0.45);
        }
      }

      // Kugeln
      for (let i = 0; i < MAXB; i++) {
        if (!bOn[i]) continue;
        bvx[i] += wind * dt;
        bvy[i] += grav * dt;
        bx[i] += bvx[i] * dt;
        by[i] += bvy[i] * dt;
        const x = bx[i], y = by[i];
        let consumed = false;
        for (let s = 0; s < MAXS; s++) {
          if (!shOn[s] || shSink[s] >= 0) continue;
          const L = shipL * shS[s];
          const wy = shipWaterY(host, s);
          const dx = x - shX[s];
          const hull = dx > -0.64 * L - ballR && dx < 0.55 * L + ballR && y > wy - 0.34 * L - ballR && y < wy + 0.08 * L;
          const sail = Math.abs(dx) < 0.3 * L + ballR && y > wy - 0.95 * L && y < wy - 0.3 * L;
          if (hull || sail) {
            hitShip(host, s, x, y);
            consumed = true;
            break;
          }
        }
        if (!consumed && chestOn) {
          const cy = seaY - u * 0.012 + Math.sin(chestPhase) * u * 0.006;
          if (Math.abs(x - chestX) < u * 0.04 + ballR && Math.abs(y - cy) < u * 0.035 + ballR) {
            chestOn = false; consumed = true;
            const dist = clamp((chestX - harborX) / (w - harborX), 0, 1);
            const pts = 50 + Math.trunc(Math.trunc(dist * 50) / 5) * 5;
            host.addScore(pts);
            host.sfx(5);
            host.burst(chestX, cy, "#FFD34A", 36);
            host.popup(chestX, cy - u * 0.08, "+" + pts, "#FFD34A");
          }
        }
        if (consumed) { bOn[i] = false; continue; }
        if (x < cliffEdge + u * 0.03 && y > platY) {
          bOn[i] = false;
          host.burst(x, y, "#8A7A66", 10);
          continue;
        }
        if (y > seaY + u * 0.01) {
          bOn[i] = false;
          host.sfx(1);
          host.burst(x, seaY, "#BFE9F5", 14);
          streak = 0;
          continue;
        }
        if (x > w + u * 0.2 || x < -u * 0.2 || y > h) { bOn[i] = false; streak = 0; }
      }

      // Schiffe bewegen
      for (let s = 0; s < MAXS; s++) {
        if (!shOn[s]) continue;
        shPhase[s] += dt * (2 + shS[s]);
        shFlash[s] = Math.max(0, shFlash[s] - dt * 3);
        if (shSink[s] >= 0) {
          shSink[s] += dt;
          if (shSink[s] > 1.8) shOn[s] = false;
          continue;
        }
        shX[s] -= shV[s] * dt;
        const L = shipL * shS[s];
        if (shX[s] - 0.64 * L < harborX) {
          shOn[s] = false;
          lives--;
          lostFlash = 1;
          streak = 0;
          host.sfx(4);
          host.shake(0.8);
          host.burst(harborX, seaY - u * 0.06, "#FF8A3A", 30);
          host.burst(u * (0.14 + 0.045 * Math.max(lives, 0)), platY - u * 0.03, "#FFD34A", 18);
          host.popup(u * 0.45, platY - u * 0.12, "TREASURE LOST!", "#E0482F");
          if (lives <= 0) {
            over = true;
            aiming = false;
            host.sfx(7);
            host.gameOver();
            return;
          }
        }
      }

      // Schatzkiste treibt
      if (chestOn) {
        chestPhase += dt * 3;
        chestX -= u * 0.07 * dt;
        if (chestX < harborX + u * 0.1) chestOn = false;
      } else {
        chestTimer -= dt;
        if (chestTimer <= 0) {
          chestTimer = 15 + host.rnd.nextFloat() * 10;
          chestOn = true;
          chestX = w * (0.6 + host.rnd.nextFloat() * 0.25);
          chestPhase = 0;
        }
      }

      if (aiming) computeDots(host);
    },

    touchDown(id, x, y) {
      if (over || aiming) return;
      aiming = true; aimId = id;
      ax0 = x; ay0 = y;
      avx = 0; avy = 0;
      computeDots(this.host);
    },

    touchMove(id, x, y) {
      if (!aiming || id !== aimId) return;
      setAim(this.host, x, y);
    },

    touchUp(id, x, y) {
      if (!aiming || id !== aimId) return;
      const host = this.host;
      aiming = false; aimId = -1;
      if (over) return;
      setAim(host, x, y);
      if (power() < 0.12 || cooldown > 0) return;
      let b = -1;
      for (let i = 0; i < MAXB; i++) if (!bOn[i]) { b = i; break; }
      if (b < 0) return;
      bOn[b] = true;
      bx[b] = muzzleX(host, angle); by[b] = muzzleY(host, angle);
      bvx[b] = avx; bvy[b] = avy;
      cooldown = 0.45;
      recoil = 1;
      host.sfx(0);
      host.shake(0.18);
      host.burst(bx[b], by[b], "#DDD6CC", 14);
      host.burst(bx[b], by[b], "#FFB347", 6);
    },

    intensity() { return clamp(t / 110, 0, 1); },

    render(c) {
      const host = this.host;
      const u = host.u, w = host.w, h = host.h;
      const tm = t;
      if (!skyG) {
        skyG = c.createLinearGradient(0, 0, 0, seaY);
        skyG.addColorStop(0, "#142B57"); skyG.addColorStop(0.45, "#5A3F78"); skyG.addColorStop(0.82, "#E58A5A"); skyG.addColorStop(1, "#F7C779");
        seaG = c.createLinearGradient(0, seaY, 0, h);
        seaG.addColorStop(0, "#2E7F93"); seaG.addColorStop(0.4, "#155069"); seaG.addColorStop(1, "#0A2C45");
        sunG = c.createRadialGradient(u * 1.55, seaY - u * 0.05, 0, u * 1.55, seaY - u * 0.05, u * 0.4);
        sunG.addColorStop(0, "rgba(255,231,160,0.6)"); sunG.addColorStop(0.4, "rgba(255,176,96,0.2)"); sunG.addColorStop(1, "rgba(255,176,96,0)");
      }
      c.lineCap = "round"; c.lineJoin = "miter"; c.globalAlpha = 1;

      c.fillStyle = skyG; rect(c, 0, 0, w, seaY + 1);
      c.fillStyle = sunG; rect(c, 0, 0, w, seaY);
      c.fillStyle = "#FFDD8C";
      circle(c, u * 1.55, seaY - u * 0.05, u * 0.11);
      for (let i = 0; i < 4; i++) {
        const s = cloudS[i] * u;
        c.fillStyle = "rgba(255,230,210,0.333)";
        circle(c, cloudX[i], cloudY[i], s * 0.05);
        circle(c, cloudX[i] + s * 0.06, cloudY[i] - s * 0.02, s * 0.065);
        circle(c, cloudX[i] + s * 0.13, cloudY[i], s * 0.045);
        roundRect(c, cloudX[i] - s * 0.05, cloudY[i], cloudX[i] + s * 0.175, cloudY[i] + s * 0.03, s * 0.015);
      }
      // Inseln
      c.fillStyle = "#4A3F66";
      c.beginPath();
      c.moveTo(u * 0.9, seaY);
      c.quadraticCurveTo(u * 1.05, seaY - u * 0.07, u * 1.2, seaY - u * 0.035);
      c.quadraticCurveTo(u * 1.3, seaY - u * 0.1, u * 1.45, seaY);
      c.closePath();
      c.moveTo(w * 0.78, seaY);
      c.quadraticCurveTo(w * 0.83, seaY - u * 0.05, w * 0.9, seaY - u * 0.02);
      c.quadraticCurveTo(w * 0.93, seaY - u * 0.04, w * 0.97, seaY);
      c.closePath(); c.fill();

      for (let s = 0; s < MAXS; s++) if (shOn[s]) drawShip(c, host, s);

      // Meer (Vordergrund verdeckt Kiel)
      c.fillStyle = seaG;
      c.beginPath();
      c.moveTo(0, h);
      const seg = 48;
      for (let i = 0; i <= seg; i++) {
        const x = w * i / seg;
        const yy = seaY + Math.sin(x / u * 9 + tm * 1.8) * u * 0.005 + Math.sin(x / u * 3.3 - tm * 1.1) * u * 0.004;
        c.lineTo(x, yy);
      }
      c.lineTo(w, h); c.closePath(); c.fill();
      c.lineWidth = u * 0.005;
      for (let k = 0; k < 18; k++) {
        const row = k % 3;
        const yy = seaY + u * (0.04 + row * 0.06);
        const speed = u * (0.03 + row * 0.02);
        let x = ((k * 0.37 * w + tm * speed) % (w + u * 0.2)) - u * 0.1;
        x += Math.sin(tm * 2 + k) * u * 0.01;
        c.strokeStyle = row === 0 ? "rgba(230,251,255,0.4)" : "rgba(207,238,255,0.25)";
        const len = u * (0.03 + row * 0.015);
        line(c, x, yy, x + len, yy);
      }
      c.fillStyle = "rgba(255,231,160,0.333)";
      for (let k = 0; k < 6; k++) {
        const yy = seaY + u * (0.012 + k * 0.022);
        const ww = u * (0.11 - k * 0.012) * (0.8 + 0.2 * Math.sin(tm * 3 + k));
        roundRect(c, u * 1.55 - ww, yy, u * 1.55 + ww, yy + u * 0.006, u * 0.003);
      }

      if (chestOn) drawFloatChest(c, host);

      // Hafensteg
      c.fillStyle = "#4E3524";
      for (let k = 0; k < 4; k++) {
        const x = cliffEdge + u * 0.04 + k * u * 0.035;
        rect(c, x, seaY - u * 0.03, x + u * 0.012, seaY + u * 0.05);
      }
      c.fillStyle = "#7A5634";
      rect(c, cliffEdge + u * 0.02, seaY - u * 0.04, harborX, seaY - u * 0.025);
      c.fillStyle = "#2B2B30";
      rect(c, harborX - u * 0.006, seaY - u * 0.12, harborX, seaY - u * 0.04);
      c.fillStyle = (Math.trunc(tm * 2) % 2 === 0 || lostFlash > 0) ? "#FFC94A" : "#E0A030";
      circle(c, harborX - u * 0.003, seaY - u * 0.13, u * 0.012);
      if (lostFlash > 0) {
        c.globalAlpha = Math.trunc(lostFlash * 120) / 255;
        c.fillStyle = "#E0482F";
        circle(c, harborX - u * 0.003, seaY - u * 0.13, u * 0.05 * (1.2 - lostFlash * 0.2));
        c.globalAlpha = 1;
      }

      // Klippe & Festung
      c.fillStyle = "#4A3B30";
      c.beginPath();
      c.moveTo(0, platY);
      c.lineTo(cliffEdge - u * 0.02, platY);
      c.lineTo(cliffEdge, platY + u * 0.04);
      c.lineTo(cliffEdge - u * 0.01, platY + u * 0.08);
      c.lineTo(cliffEdge + u * 0.03, seaY - u * 0.02);
      c.lineTo(cliffEdge + u * 0.06, h);
      c.lineTo(0, h); c.closePath(); c.fill();
      c.fillStyle = "#5E4C3C";
      rect(c, 0, platY, cliffEdge - u * 0.02, platY + u * 0.02);
      c.strokeStyle = "rgba(58,44,34,0.333)"; c.lineWidth = u * 0.004;
      for (let k = 0; k < 5; k++) {
        const yy = platY + u * (0.05 + k * 0.07);
        line(c, u * 0.02 + k * u * 0.03, yy, u * 0.18 + k * u * 0.03, yy + u * 0.015);
      }
      c.fillStyle = "#7D6B57";
      rect(c, u * 0.02, platY - u * 0.24, u * 0.11, platY);
      c.fillStyle = "#6B5A48";
      for (let k = 0; k < 3; k++) rect(c, u * (0.02 + k * 0.035), platY - u * 0.27, u * (0.04 + k * 0.035), platY - u * 0.24);
      c.strokeStyle = "rgba(69,54,40,0.4)"; c.lineWidth = u * 0.003;
      for (let k = 0; k < 7; k++) {
        const yy = platY - u * 0.24 + k * u * 0.034;
        line(c, u * 0.02, yy, u * 0.11, yy);
        const off = k % 2 === 0 ? 0.045 : 0.065;
        line(c, u * off, yy, u * off, yy + u * 0.034);
      }
      c.fillStyle = "#2A1E16";
      roundRect(c, u * 0.05, platY - u * 0.17, u * 0.08, platY - u * 0.11, u * 0.015);
      // Fahne (weht mit dem Wind)
      const poleX = u * 0.065, poleTop = platY - u * 0.4;
      c.fillStyle = "#3A2A1E";
      rect(c, poleX - u * 0.003, poleTop, poleX + u * 0.003, platY - u * 0.27);
      const dir = wind >= 0 ? 1 : -1;
      const flen = u * (0.06 + Math.min(0.04, Math.abs(wind) / u * 0.15));
      const wob = Math.sin(tm * 7) * u * 0.006;
      c.fillStyle = "#15151A";
      c.beginPath();
      c.moveTo(poleX, poleTop);
      c.quadraticCurveTo(poleX + dir * flen * 0.5, poleTop + wob, poleX + dir * flen, poleTop + wob * 0.5);
      c.lineTo(poleX + dir * flen, poleTop + u * 0.04 + wob * 0.5);
      c.quadraticCurveTo(poleX + dir * flen * 0.5, poleTop + u * 0.04 - wob, poleX, poleTop + u * 0.04);
      c.closePath(); c.fill();
      c.fillStyle = "#F1EADB";
      const fx = poleX + dir * flen * 0.5, fy = poleTop + u * 0.017;
      circle(c, fx, fy, u * 0.009);
      rect(c, fx - u * 0.006, fy + u * 0.006, fx + u * 0.006, fy + u * 0.012);
      c.strokeStyle = "#F1EADB"; c.lineWidth = u * 0.003;
      line(c, fx - u * 0.014, fy + u * 0.017, fx + u * 0.014, fy + u * 0.009);
      line(c, fx - u * 0.014, fy + u * 0.009, fx + u * 0.014, fy + u * 0.017);
      c.fillStyle = "#15151A";
      circle(c, fx - u * 0.0035, fy - u * 0.001, u * 0.0025);
      circle(c, fx + u * 0.0035, fy - u * 0.001, u * 0.0025);

      // Schatzkisten (Leben)
      for (let k = 0; k < 3; k++) drawLifeChest(c, host, u * (0.14 + 0.045 * k), platY, k < lives);

      // Zielhilfe
      if (aiming && power() >= 0.05) {
        const pw = power();
        c.fillStyle = "#FFF1D0";
        for (let d = 0; d < DOTS; d++) {
          const a = 1 - d / DOTS;
          c.globalAlpha = Math.trunc(200 * a) / 255;
          circle(c, dotX[d], dotY[d], u * (0.009 - d * 0.0003));
        }
        c.globalAlpha = 1;
        c.lineWidth = u * 0.004;
        c.strokeStyle = "rgba(255,255,255,0.4)";
        line(c, ax0, ay0, ax0 - avx / maxV * pullMax, ay0 - avy / maxV * pullMax);
        const l = pivX - u * 0.06, top = platY + u * 0.03, bot = platY + u * 0.045;
        c.fillStyle = "rgba(0,0,0,0.533)";
        roundRect(c, l, top, pivX + u * 0.06, bot, u * 0.007);
        c.fillStyle = pw > 0.85 ? "#E0482F" : "#FFC94A";
        roundRect(c, l, top, l + u * 0.12 * pw, bot, u * 0.007);
      }

      drawCannon(c, host);

      for (let b = 0; b < MAXB; b++) if (bOn[b]) {
        c.fillStyle = "rgba(216,208,196,0.267)";
        circle(c, bx[b] - bvx[b] * 0.02, by[b] - bvy[b] * 0.02, ballR * 0.9);
        circle(c, bx[b] - bvx[b] * 0.04, by[b] - bvy[b] * 0.04, ballR * 0.7);
        c.fillStyle = "#1C1C22";
        circle(c, bx[b], by[b], ballR);
        c.fillStyle = "#6A6A78";
        circle(c, bx[b] - ballR * 0.35, by[b] - ballR * 0.35, ballR * 0.3);
      }

      drawWind(c, host);
    },

    // nur für Test-Bots
    debug() {
      const ships = [];
      for (let s = 0; s < MAXS; s++) if (shOn[s] && shSink[s] < 0) ships.push({ x: shX[s], s: shS[s], v: shV[s], hp: shHp[s], y: shipWaterY(this.host, s) });
      return { t, lives, wind, windTarget, cooldown, aiming, angle, ships, chest: chestOn ? { x: chestX, y: seaY } : null,
        pivX, pivY, grav, maxV, pullMax, shipL, seaY, platY, cliffEdge, harborX };
    }
  };
  Arcade.register(game);
})();
