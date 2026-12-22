"use strict";
// Spirit Breeze – Portierung von games/SpiritBreeze.kt
(function () {
  const GN = 8, FN = 26, WN = 9, PN = 24, CN = 5, CC = 9, TN = 9, BN = 46, HN = 64;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;

  // Zustand
  const gx = new Float64Array(GN), gGapY = new Float64Array(GN), gGapH = new Float64Array(GN), gVar = new Float64Array(GN);
  const gOn = new Array(GN).fill(false), gPassed = new Array(GN).fill(false), gSeed = new Array(GN).fill(false);
  const fx = new Float64Array(FN), fy = new Float64Array(FN), fph = new Float64Array(FN), fs = new Float64Array(FN);
  const wx = new Float64Array(WN), wy = new Float64Array(WN), wl = new Float64Array(WN), wsp = new Float64Array(WN);
  const ppx = new Float64Array(PN), ppy = new Float64Array(PN), pvx = new Float64Array(PN), pvy = new Float64Array(PN), plife = new Float64Array(PN);
  let pNext = 0;
  const cBaseX = new Float64Array(CN), cBaseY = new Float64Array(CN), cScale = new Float64Array(CN);
  const cOx = new Float64Array(CN * CC), cOy = new Float64Array(CN * CC), cR = new Float64Array(CN * CC);
  const tX = new Float64Array(TN), tY = new Float64Array(TN), tS = new Float64Array(TN);
  const bX = new Float64Array(BN), bH = new Float64Array(BN), bPh = new Float64Array(BN);
  const hillFar = new Float64Array(HN + 1), hillMid = new Float64Array(HN + 1), hillNear = new Float64Array(HN + 1);

  let host = null;
  let px = 0, py = 0, vy = 0, r = 0, gw = 0, groundY = 0, speed = 0, spacing = 0, worldX = 0;
  let gates = 0, diff = 0, started = false, tapped = false, dead = false, deadT = 0, over = false;
  let spin = 0, squash = 0, lastGapY = 0, flashT = 0;
  let builtW = -1, builtH = -1;
  // Blatt- und Sprossmaße
  let rr = 0, L = 0, ly = 0, sy = 0;
  // Verläufe (einmal je Canvas)
  let gradCtx = null, gradW = -1, gradH = -1, skyGrad = null, duskGrad = null, sunGrad = null, glowGrad = null;

  // Schwierigkeitsabhängige Farben (nur neu berechnet, wenn sich diff ändert)
  let colDiff = -1;
  let cSun, cCloudShade, cCloud, cFar, cMid, cTree, cTreeLight, cNear, cGround, cColShade, cCol;
  function lerpColor(a, b, t) {
    const tt = Math.max(0, Math.min(1, t));
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return "rgb(" + Math.trunc(ar + (br - ar) * tt) + "," + Math.trunc(ag + (bg - ag) * tt) + "," + Math.trunc(ab + (bb - ab) * tt) + ")";
  }
  function updateColors() {
    if (colDiff === diff) return;
    colDiff = diff;
    cSun = lerpColor(0xFFFBEC, 0xFFE0A0, diff);
    cCloudShade = lerpColor(0xD7E6F0, 0xE9C9C8, diff);
    cCloud = lerpColor(0xFAFCFF, 0xFFEFE2, diff);
    cFar = lerpColor(0xA9CFB8, 0xB9A9C2, diff);
    cMid = lerpColor(0x86BE7A, 0x8FA77A, diff);
    cTree = lerpColor(0x5E9E5A, 0x6E8A60, diff);
    cTreeLight = lerpColor(0x79B86C, 0x89A070, diff);
    cNear = lerpColor(0x6FAE55, 0x7E9A58, diff);
    cGround = lerpColor(0x5B9646, 0x6B864A, diff);
    cColShade = lerpColor(0xC9D9E6, 0xDDB9C2, diff);
    cCol = lerpColor(0xF8FBFF, 0xFFEDE6, diff);
  }

  function hillY(x, w, base, a1, k1, p1, a2, k2, p2) {
    const t = 2 * Math.PI * x / w;
    return base + a1 * Math.sin(t * k1 + p1) + a2 * Math.sin(t * k2 + p2);
  }
  function buildHill(p, w, base, a1, k1, p1, a2, k2, p2) {
    for (let i = 0; i <= HN; i++) p[i] = hillY(w * i / HN, w, base, a1, k1, p1, a2, k2, p2);
  }

  function buildStatic() {
    const w = host.w, h = host.h, u = host.u, rnd = host.rnd;
    builtW = w; builtH = h;
    buildHill(hillFar, w, h * 0.62, h * 0.05, 2, 0.4, h * 0.025, 5, 1.3);
    buildHill(hillMid, w, h * 0.74, h * 0.04, 3, 2.1, h * 0.02, 7, 0.2);
    buildHill(hillNear, w, h * 0.915, h * 0.008, 4, 0.9, h * 0.005, 9, 2.4);

    rr = u * 0.034;
    L = rr * 3.1;
    ly = rr * 0.62;
    sy = -rr * 0.95;

    // Bäumchen auf dem mittleren Hügel
    for (let i = 0; i < TN; i++) {
      tX[i] = w * (i + 0.2 + rnd.nextFloat() * 0.6) / TN;
      tY[i] = hillY(tX[i], w, h * 0.74, h * 0.04, 3, 2.1, h * 0.02, 7, 0.2);
      tS[i] = 0.7 + rnd.nextFloat() * 0.6;
    }
    for (let i = 0; i < BN; i++) {
      bX[i] = w * (i + rnd.nextFloat() * 0.8) / BN;
      bH[i] = h * (0.025 + rnd.nextFloat() * 0.03);
      bPh[i] = rnd.nextFloat() * 6.28;
    }
    // Wolkentürme
    for (let c = 0; c < CN; c++) {
      cBaseX[c] = w * 1.3 * c / CN + rnd.nextFloat() * u * 0.2;
      cBaseY[c] = h * (0.62 + rnd.nextFloat() * 0.08);
      cScale[c] = 0.7 + rnd.nextFloat() * 0.6;
      for (let k = 0; k < CC; k++) {
        const i = c * CC + k;
        const lvl = Math.trunc(k / 3);
        cOx[i] = ((k % 3) - 1) * u * 0.09 + (rnd.nextFloat() - 0.5) * u * 0.05;
        cOy[i] = -lvl * u * 0.11 - rnd.nextFloat() * u * 0.03;
        cR[i] = u * (0.085 - lvl * 0.012 + rnd.nextFloat() * 0.025);
      }
    }
  }

  function resetStreak(i, x) {
    const rnd = host.rnd;
    wx[i] = x; wy[i] = host.h * (0.16 + rnd.nextFloat() * 0.62);
    wl[i] = host.u * (0.12 + rnd.nextFloat() * 0.22); wsp[i] = 1.4 + rnd.nextFloat() * 0.9;
  }

  function spawnGate(x) {
    let slot = -1;
    for (let i = 0; i < GN; i++) if (!gOn[i]) { slot = i; break; }
    if (slot < 0) return;
    const h = host.h;
    const gapH = h * (0.315 - 0.095 * diff);
    const minC = h * 0.15 + gapH * 0.5;
    const maxC = groundY - h * 0.04 - gapH * 0.5;
    const maxD = h * (0.17 + 0.17 * diff);
    let c = lastGapY + (host.rnd.nextFloat() * 2 - 1) * maxD;
    c = Math.max(minC, Math.min(maxC, c));
    lastGapY = c;
    gx[slot] = x; gGapY[slot] = c; gGapH[slot] = gapH;
    gOn[slot] = true; gPassed[slot] = false;
    gSeed[slot] = gates > 1 && host.rnd.nextFloat() < 0.33;
    gVar[slot] = host.rnd.nextFloat();
  }

  function puff(x, y, n) {
    const rnd = host.rnd;
    for (let k = 0; k < n; k++) {
      const i = pNext; pNext = (pNext + 1) % PN;
      ppx[i] = x + (rnd.nextFloat() - 0.5) * r * 2; ppy[i] = y + r * 0.8;
      pvx[i] = -host.u * (0.15 + rnd.nextFloat() * 0.25);
      pvy[i] = host.u * (0.12 + rnd.nextFloat() * 0.2);
      plife[i] = 0.45 + rnd.nextFloat() * 0.25;
    }
  }

  function hitRect(cx, cy, rad, l, t, right, b) {
    const nx = Math.max(l, Math.min(right, cx)), ny = Math.max(t, Math.min(b, cy));
    const dx = cx - nx, dy = cy - ny;
    return dx * dx + dy * dy < rad * rad;
  }

  function die(obstacle) {
    dead = true; deadT = 0;
    host.sfx(obstacle ? 4 : 5);
    if (obstacle) host.sfx(5);
    host.shake(0.55);
    host.burst(px, py, "#7dbe5e", 22);
    host.burst(px, py, "#fff6dc", 14);
    vy = obstacle ? -host.u * 0.35 : 0;
  }

  // ------------------------------------------------------------------ Zeichnen
  function circle(ctx, x, y, rad) { ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.fill(); }
  function ring(ctx, x, y, rad) { ctx.beginPath(); ctx.arc(x, y, rad, 0, TAU); ctx.stroke(); }
  function line(ctx, x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  function hill(ctx, p, ox) {
    const w = host.w, h = host.h;
    ctx.beginPath(); ctx.moveTo(ox, h);
    for (let i = 0; i <= HN; i++) ctx.lineTo(ox + w * i / HN, p[i]);
    ctx.lineTo(ox + w + 1, p[HN]); ctx.lineTo(ox + w + 1, h); ctx.closePath(); ctx.fill();   // 1 px Überlappung gegen Nahtlinien zwischen den Kacheln
  }

  function buildGradients(ctx) {
    const h = host.h, u = host.u;
    gradCtx = ctx; gradW = host.w; gradH = h;
    skyGrad = ctx.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, "#7fc0e3"); skyGrad.addColorStop(0.55, "#bfe3ec"); skyGrad.addColorStop(1, "#fff0d2");
    duskGrad = ctx.createLinearGradient(0, 0, 0, h);
    duskGrad.addColorStop(0, "#9a88c9"); duskGrad.addColorStop(0.5, "#f4b3a0"); duskGrad.addColorStop(1, "#ffd58a");
    sunGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, u * 0.32);
    sunGrad.addColorStop(0, "rgba(255,251,234,1)"); sunGrad.addColorStop(0.25, "rgba(255,240,192,0.6)"); sunGrad.addColorStop(1, "rgba(255,233,176,0)");
    glowGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, u * 0.09);
    glowGrad.addColorStop(0, "rgba(255,246,200,0.533)"); glowGrad.addColorStop(0.5, "rgba(255,240,176,0.2)"); glowGrad.addColorStop(1, "rgba(255,240,176,0)");
  }

  function drawGate(ctx, i, t) {
    const h = host.h, u = host.u;
    const x = gx[i];
    const top = gGapY[i] - gGapH[i] * 0.5;
    const bot = gGapY[i] + gGapH[i] * 0.5;
    const v = gVar[i];

    // Wolkensäule oben
    const cw = gw * 0.55;
    ctx.fillStyle = cColShade;
    ctx.fillRect(x - cw, -u * 0.02, cw * 2, top - u * 0.03 + u * 0.02);
    let yy = top - u * 0.05;
    let k = 0;
    while (yy > -u * 0.05) {
      const wob = Math.sin(t * 1.2 + k * 1.7 + v * 5) * u * 0.004;
      circle(ctx, x - cw + wob, yy, u * 0.034);
      circle(ctx, x + cw - wob, yy - u * 0.03, u * 0.032);
      yy -= u * 0.065; k++;
    }
    circle(ctx, x - cw * 0.55, top - u * 0.028, u * 0.03);
    circle(ctx, x + cw * 0.5, top - u * 0.026, u * 0.032);
    circle(ctx, x, top - u * 0.032, u * 0.036);
    ctx.fillStyle = cCol;
    ctx.fillRect(x - cw * 0.85, -u * 0.02, cw * 1.45, top - u * 0.045 + u * 0.02);
    circle(ctx, x - cw * 0.5, top - u * 0.038, u * 0.024);
    circle(ctx, x + cw * 0.25, top - u * 0.04, u * 0.026);
    yy = top - u * 0.09;
    while (yy > -u * 0.05) {
      circle(ctx, x - cw * 0.85, yy, u * 0.022);
      yy -= u * 0.07;
    }

    // Baumstamm unten
    const tw = gw * 0.5;
    const trunkTop = bot + u * 0.04;
    ctx.fillStyle = "#7a5b43";
    ctx.fillRect(x - tw, trunkTop, tw * 2, h - trunkTop);
    // Wurzeln
    ctx.beginPath();
    ctx.moveTo(x - tw, groundY - u * 0.05);
    ctx.quadraticCurveTo(x - tw, groundY, x - tw * 1.7, groundY + u * 0.02);
    ctx.lineTo(x + tw * 1.7, groundY + u * 0.02);
    ctx.quadraticCurveTo(x + tw, groundY, x + tw, groundY - u * 0.05);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#98765a";
    ctx.fillRect(x - tw * 0.75, trunkTop, tw * 0.55, h - trunkTop);
    ctx.strokeStyle = "#5e4433"; ctx.lineWidth = u * 0.004;
    for (let b = 0; b < 3; b++) {
      const lx = x - tw * 0.5 + b * tw * 0.5 + (v - 0.5) * tw * 0.3;
      const y0 = trunkTop + u * (0.05 + ((v * 7 + b * 0.37) % 1) * 0.12);
      line(ctx, lx, y0, lx + tw * 0.08, y0 + u * 0.07);
    }
    // kleines Astloch
    ctx.fillStyle = "#4e3828";
    circle(ctx, x + tw * 0.25, trunkTop + u * (0.12 + v * 0.1), u * 0.009);

    // Blätterkrone an der Lückenkante
    const cy = bot + u * 0.034;
    ctx.fillStyle = "#4f8f48";
    circle(ctx, x - gw * 0.48, cy + u * 0.006, u * 0.026);
    circle(ctx, x + gw * 0.48, cy + u * 0.006, u * 0.026);
    circle(ctx, x, cy, u * 0.032);
    circle(ctx, x - gw * 0.24, cy - u * 0.004, u * 0.03);
    circle(ctx, x + gw * 0.24, cy - u * 0.004, u * 0.03);
    ctx.fillStyle = "#74b460";
    circle(ctx, x - gw * 0.3, cy - u * 0.012, u * 0.018);
    circle(ctx, x + gw * 0.12, cy - u * 0.016, u * 0.02);
    ctx.fillStyle = "#a6d88a";
    circle(ctx, x - gw * 0.34, cy - u * 0.019, u * 0.007);
    circle(ctx, x + gw * 0.08, cy - u * 0.024, u * 0.008);
  }

  function drawSpirit(ctx, t) {
    const u = host.u;
    const ang = dead ? spin * 57.3 : Math.max(-24, Math.min(55, vy / u * 38));
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = glowGrad; circle(ctx, 0, 0, u * 0.09);
    ctx.rotate(ang * DEG);
    ctx.scale(1 + squash * 0.08, 1 - squash * 0.12);

    // Blatt
    ctx.fillStyle = "#5fa85a";
    ctx.beginPath();
    ctx.moveTo(-L * 0.55, ly - L * 0.10);
    ctx.quadraticCurveTo(-L * 0.05, ly + L * 0.34, L * 0.52, ly - L * 0.16);
    ctx.quadraticCurveTo(-L * 0.02, ly + L * 0.06, -L * 0.55, ly - L * 0.10);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "#3f7a3e"; ctx.lineWidth = u * 0.0035;
    ctx.beginPath();
    ctx.moveTo(-L * 0.62, ly - L * 0.18);
    ctx.quadraticCurveTo(-L * 0.6, ly - L * 0.06, -L * 0.5, ly - L * 0.07);
    ctx.quadraticCurveTo(-L * 0.04, ly + L * 0.17, L * 0.45, ly - L * 0.13);
    ctx.stroke();

    // Körper (runder Lichtball)
    const bob = Math.sin(t * 5) * r * 0.05;
    ctx.fillStyle = "#fff7e6"; circle(ctx, 0, -r * 0.2 + bob, r * 0.78);
    ctx.fillStyle = "#ffe7c4"; circle(ctx, r * 0.12, -r * 0.05 + bob, r * 0.55);
    ctx.fillStyle = "#fffdf8"; circle(ctx, -r * 0.25, -r * 0.45 + bob, r * 0.22);
    // Ärmchen am Blattstiel
    ctx.strokeStyle = "#ebd3b0"; ctx.lineWidth = r * 0.16;
    line(ctx, r * 0.45, r * 0.05 + bob, r * 0.75, r * 0.3);

    // Spross
    ctx.fillStyle = "#7cc066";
    ctx.save(); ctx.translate(0, bob); ctx.rotate(Math.sin(t * 4) * 10 * DEG);
    ctx.beginPath();
    ctx.moveTo(0, sy + rr * 0.15);
    ctx.quadraticCurveTo(-rr * 0.5, sy - rr * 0.55, -rr * 0.05, sy - rr * 0.5);
    ctx.quadraticCurveTo(-rr * 0.12, sy - rr * 0.2, 0, sy + rr * 0.15);
    ctx.moveTo(0, sy + rr * 0.15);
    ctx.quadraticCurveTo(rr * 0.55, sy - rr * 0.35, rr * 0.12, sy - rr * 0.38);
    ctx.quadraticCurveTo(rr * 0.12, sy - rr * 0.1, 0, sy + rr * 0.15);
    ctx.fill();
    ctx.restore();

    // Augen
    const blink = dead || (t % 3.7) < 0.12;
    ctx.fillStyle = "#2e3a33";
    if (blink) {
      ctx.strokeStyle = "#2e3a33"; ctx.lineWidth = r * 0.09;
      line(ctx, r * 0.05, -r * 0.25 + bob, r * 0.25, -r * 0.25 + bob);
      line(ctx, r * 0.4, -r * 0.25 + bob, r * 0.58, -r * 0.25 + bob);
    } else {
      circle(ctx, r * 0.16, -r * 0.25 + bob, r * 0.1);
      circle(ctx, r * 0.5, -r * 0.25 + bob, r * 0.1);
      ctx.fillStyle = "#ffffff";
      circle(ctx, r * 0.19, -r * 0.29 + bob, r * 0.035);
      circle(ctx, r * 0.53, -r * 0.29 + bob, r * 0.035);
    }
    // Bäckchen
    ctx.fillStyle = "rgba(255,159,138,0.533)";
    circle(ctx, r * 0.02, -r * 0.08 + bob, r * 0.09);
    circle(ctx, r * 0.62, -r * 0.08 + bob, r * 0.09);
    ctx.restore();
  }

  const game = {
    info: { id: 5, key: "spiritbreeze", title: "Spirit Breeze", inspiredBy: "Flappy Bird (2013)",
      howToDe: "Tippe für Aufwind und schwebe durch die Lücken zwischen Bäumen und Wolken.",
      howToEn: "Tap for an updraft and glide through the gaps between trees and clouds." },
    theme: { bg: "#bfe3ec", panel: "rgba(255,248,234,0.902)", text: "#2e4a36", accent: "#5fa85a", accent2: "#f0a955", font: "bold sans-serif" },
    portrait: false,
    song: { bpm: 92, bpmMax: 126, root: 62, scale: Scales.PENTA_MAJOR, progression: [0, 3, 1, 4, 0, 3, 2, 4],
      leadWave: Wave.TRI, bassWave: Wave.SINE, arpWave: Wave.SINE, drums: Drums.WALTZ, bassStyle: BassStyle.OOMPAH,
      swing: 0.12, density: 0.45, leadOctave: 1, echo: 0.38, vibrato: 0.45, seed: 7 },
    sfx: [
      { wave: Wave.SINE, f0: 420, f1: 760, dur: 0.11, vol: 0.17, noise: 0.25 },                      // 0 Aufwind
      { wave: Wave.SINE, f0: 1046, f1: 1046, dur: 0.12, vol: 0.16, arp: [0, 7] },                     // 1 Lücke geschafft
      { wave: Wave.TRI, f0: 784, f1: 784, dur: 0.28, vol: 0.26, arp: [0, 4, 7, 12], vibrato: 0.2 },   // 2 Lichtsamen
      { wave: Wave.TRI, f0: 523, f1: 523, dur: 0.55, vol: 0.24, arp: [0, 2, 4, 7, 9, 12], vibrato: 0.3 }, // 3 Meilenstein
      { wave: Wave.NOISE, f0: 1400, f1: 160, dur: 0.35, vol: 0.30 },                                  // 4 Aufprall
      { wave: Wave.TRI, f0: 440, f1: 98, dur: 0.75, vol: 0.26, vibrato: 0.6 },                        // 5 Absturz / Ende
      { wave: Wave.NOISE, f0: 500, f1: 2200, dur: 0.4, vol: 0.10 }                                    // 6 Windböe
    ],
    host: null,

    reset() {
      host = this.host;
      if (builtW !== host.w || builtH !== host.h) buildStatic();
      const w = host.w, h = host.h, u = host.u, rnd = host.rnd;
      r = u * 0.034; gw = u * 0.12; groundY = h * 0.905;
      px = w * 0.24; py = h * 0.46; vy = 0;
      worldX = 0; gates = 0; diff = 0;
      started = false; tapped = false; dead = false; deadT = 0; over = false;
      spin = 0; squash = 0; flashT = 0;
      speed = u * 0.45; spacing = u * 0.8;
      gOn.fill(false); lastGapY = h * 0.5;
      spawnGate(w + u * 0.45);
      for (let i = 0; i < FN; i++) {
        fx[i] = rnd.nextFloat() * w; fy[i] = h * (0.15 + rnd.nextFloat() * 0.7);
        fph[i] = rnd.nextFloat() * 6.28; fs[i] = 0.6 + rnd.nextFloat() * 0.8;
      }
      for (let i = 0; i < WN; i++) resetStreak(i, rnd.nextFloat() * w);
      plife.fill(0);
    },

    update(dt) {
      if (over) return;
      const w = host.w, h = host.h, u = host.u;

      // Partikel & Deko laufen immer weiter
      for (let i = 0; i < PN; i++) if (plife[i] > 0) {
        plife[i] -= dt; ppx[i] += pvx[i] * dt; ppy[i] += pvy[i] * dt; pvy[i] -= u * 0.4 * dt;
      }
      if (flashT > 0) flashT -= dt;
      squash = Math.max(0, squash - dt * 4);

      if (dead) {
        deadT += dt;
        vy = Math.min(vy + u * 3.2 * dt, u * 1.6);
        py += vy * dt; spin += dt * 9;
        if (py > groundY - r * 0.5) py = groundY - r * 0.5;
        if (deadT > 0.6) { over = true; host.gameOver(); }
        return;
      }

      for (let i = 0; i < FN; i++) {
        fph[i] += dt * 1.7;
        fx[i] -= (speed * 0.35 * fs[i] + u * 0.03) * dt;
        fy[i] += Math.sin(fph[i]) * u * 0.04 * dt - u * 0.008 * dt;
        if (fx[i] < -u * 0.05) { fx[i] = w + u * 0.05; fy[i] = h * (0.15 + host.rnd.nextFloat() * 0.7); }
        if (fy[i] < h * 0.08) fy[i] = h * 0.85;
      }
      for (let i = 0; i < WN; i++) {
        wx[i] -= speed * wsp[i] * dt;
        if (wx[i] + wl[i] < 0) resetStreak(i, w + host.rnd.nextFloat() * u * 0.6);
      }

      // Schonfrist: Geist schwebt, bis getippt wird oder 1,4 s vergangen sind
      if (!started) {
        py = h * 0.46 + Math.sin(host.time * 3.2) * h * 0.02;
        vy = 0;
        if (tapped || host.time > 1.4) started = true;
      } else {
        vy = Math.min(vy + u * 2.6 * dt, u * 1.3);
        py += vy * dt;
        if (py - r < h * 0.03) { py = h * 0.03 + r; if (vy < 0) vy = 0; }
      }

      // Schwierigkeit
      diff = Math.max(0, Math.min(1, gates / 45));
      speed = u * (0.45 + 0.36 * diff);
      spacing = u * (0.8 - 0.12 * diff);

      worldX += speed * dt;
      let rightmost = -1e9;
      for (let i = 0; i < GN; i++) if (gOn[i]) {
        gx[i] -= speed * dt;
        if (gx[i] > rightmost) rightmost = gx[i];
        if (gx[i] < -gw * 2) { gOn[i] = false; continue; }
        // Lichtsamen einsammeln
        if (gSeed[i]) {
          const dx = gx[i] - px, dy = gGapY[i] + Math.sin(host.time * 3 + gVar[i] * 6) * u * 0.015 - py;
          if (dx * dx + dy * dy < (r + u * 0.03) * (r + u * 0.03)) {
            gSeed[i] = false; host.addScore(1); host.sfx(2);
            host.burst(gx[i], gGapY[i], "#ffe27a", 18);
            host.popup(gx[i], gGapY[i] - u * 0.05, "+1", "#f0a955");
          }
        }
        // Lücke passiert
        if (!gPassed[i] && gx[i] + gw * 0.5 < px - r) {
          gPassed[i] = true; gates++; host.addScore(1);
          if (gates % 10 === 0) {
            host.sfx(3); host.popup(px, py - u * 0.08, "Breeze!", "#5fa85a");
            host.burst(px, py, "#b9e6a0", 30); flashT = 0.5;
          } else host.sfx(1);
        }
        // Kollision (Kreis vs. Rechtecke, etwas nachsichtig)
        const hr = r * 0.82;
        const top = gGapY[i] - gGapH[i] * 0.5;
        const bot = gGapY[i] + gGapH[i] * 0.5;
        if (hitRect(px, py, hr, gx[i] - gw * 0.55, -h, gx[i] + gw * 0.55, top) ||
            hitRect(px, py, hr, gx[i] - gw * 0.5, bot + u * 0.05, gx[i] + gw * 0.5, h * 2) ||
            hitRect(px, py, hr, gx[i] - gw * 0.72, bot + u * 0.008, gx[i] + gw * 0.72, bot + u * 0.06)) {
          die(true); return;
        }
      }
      if (rightmost < w + gw - spacing) spawnGate(rightmost + spacing);

      if (py + r * 0.8 > groundY) { py = groundY - r * 0.8; die(false); }
    },

    touchDown(id, x, y) {
      if (dead || over) return;
      tapped = true; started = true;
      vy = -host.u * 0.78;
      squash = 1;
      host.sfx(0);
      puff(px, py, 4);
    },
    touchMove(id, x, y) {},
    touchUp(id, x, y) {},

    intensity() { return diff; },

    render(ctx) {
      host = this.host;
      const w = host.w, h = host.h, u = host.u;
      const t = host.time;
      if (gradCtx !== ctx || gradW !== w || gradH !== h) buildGradients(ctx);
      updateColors();
      ctx.lineCap = "round"; ctx.lineJoin = "round";

      // Himmel, mit zunehmender Schwierigkeit Richtung Abendlicht
      ctx.fillStyle = skyGrad; ctx.fillRect(0, 0, w, h);
      const duskA = Math.trunc(diff * 170);
      if (duskA > 0) { ctx.globalAlpha = duskA / 255; ctx.fillStyle = duskGrad; ctx.fillRect(0, 0, w, h); ctx.globalAlpha = 1; }

      // Sonne
      const sunX = w * 0.68, sunY = h * (0.26 + diff * 0.22);
      ctx.save(); ctx.translate(sunX, sunY); ctx.fillStyle = sunGrad; circle(ctx, 0, 0, u * 0.32); ctx.restore();
      ctx.fillStyle = cSun; circle(ctx, sunX, sunY, u * 0.055);

      // Wolkentürme (langsame Parallaxe)
      const span = w * 1.3;
      for (let k = 0; k < CN; k++) {
        let bx = (cBaseX[k] - worldX * 0.08) % span;
        if (bx < -u * 0.35) bx += span;
        const s = cScale[k];
        ctx.fillStyle = cCloudShade;
        for (let j = 0; j < CC; j++) { const i = k * CC + j; circle(ctx, bx + cOx[i] * s, cBaseY[k] + cOy[i] * s + u * 0.012, cR[i] * s); }
        ctx.fillStyle = cCloud;
        for (let j = 0; j < CC; j++) { const i = k * CC + j; circle(ctx, bx + cOx[i] * s - u * 0.008, cBaseY[k] + cOy[i] * s, cR[i] * s * 0.93); }
      }

      // Hügel
      const farOff = (worldX * 0.15) % w;
      ctx.fillStyle = cFar; hill(ctx, hillFar, -farOff); hill(ctx, hillFar, w - farOff);
      const midOff = (worldX * 0.35) % w;
      ctx.fillStyle = cMid; hill(ctx, hillMid, -midOff); hill(ctx, hillMid, w - midOff);
      for (let tile = 0; tile <= 1; tile++) {
        const ox = -midOff + tile * w;
        for (let i = 0; i < TN; i++) {
          const x = tX[i] + ox;
          if (x < -u * 0.1 || x > w + u * 0.1) continue;
          const s = tS[i] * u;
          ctx.strokeStyle = "#6b5a48"; ctx.lineWidth = s * 0.008;
          line(ctx, x, tY[i] + s * 0.01, x, tY[i] - s * 0.04);
          ctx.fillStyle = cTree;
          circle(ctx, x, tY[i] - s * 0.055, s * 0.03);
          circle(ctx, x - s * 0.018, tY[i] - s * 0.04, s * 0.022);
          ctx.fillStyle = cTreeLight;
          circle(ctx, x + s * 0.006, tY[i] - s * 0.064, s * 0.017);
        }
      }

      // Windschlieren
      ctx.lineWidth = u * 0.004;
      ctx.strokeStyle = "rgba(255,255,255,0.533)";
      for (let i = 0; i < WN; i++) {
        const x = wx[i], y = wy[i] + Math.sin(t * 1.5 + i) * u * 0.01, l = wl[i];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + l * 0.5, y - l * 0.09, x + l, y);
        ctx.quadraticCurveTo(x + l * 1.12, y + l * 0.06, x + l * 1.04, y + l * 0.1);
        ctx.stroke();
      }

      // Hindernisse
      for (let i = 0; i < GN; i++) if (gOn[i]) drawGate(ctx, i, t);

      // Lichtsamen
      for (let i = 0; i < GN; i++) if (gOn[i] && gSeed[i]) {
        const sx = gx[i], syy = gGapY[i] + Math.sin(t * 3 + gVar[i] * 6) * u * 0.015;
        ctx.save(); ctx.translate(sx, syy); ctx.fillStyle = glowGrad; circle(ctx, 0, 0, u * 0.09); ctx.restore();
        ctx.fillStyle = "#fff3b0"; circle(ctx, sx, syy, u * 0.016);
        ctx.strokeStyle = "rgba(255,255,255,0.8)"; ctx.lineWidth = u * 0.003;
        const rot = t * 1.4 + gVar[i] * 6;
        for (let k = 0; k < 6; k++) {
          const a = rot + k * 1.047;
          const cx = Math.cos(a), sn = Math.sin(a);
          line(ctx, sx + cx * u * 0.02, syy + sn * u * 0.02, sx + cx * u * 0.032, syy + sn * u * 0.032);
        }
      }

      // Pusteblumen-Samen
      ctx.strokeStyle = "rgba(255,255,255,0.6)"; ctx.lineWidth = u * 0.0018;
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      for (let i = 0; i < FN; i++) {
        const x = fx[i], y = fy[i], s = u * 0.008 * fs[i];
        line(ctx, x, y, x + s * 0.4, y + s * 1.6);
        circle(ctx, x, y, s);
      }

      // Aufwind-Partikel
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < PN; i++) if (plife[i] > 0) {
        const a = Math.max(0, Math.min(1, plife[i] / 0.7));
        ctx.globalAlpha = Math.trunc(a * 200) / 255;
        circle(ctx, ppx[i], ppy[i], u * 0.008 * (1.5 - a * 0.5));
      }
      ctx.globalAlpha = 1;

      drawSpirit(ctx, t);

      // Vordergrund-Wiese
      const nearOff = worldX % w;
      ctx.fillStyle = cNear; hill(ctx, hillNear, -nearOff); hill(ctx, hillNear, w - nearOff);
      ctx.fillStyle = cGround; ctx.fillRect(0, h * 0.955, w, h - h * 0.955);
      ctx.lineWidth = u * 0.005;
      const sway = Math.sin(t * 2.3) * u * 0.01 * (0.6 + diff);
      for (let tile = 0; tile <= 1; tile++) {
        const ox = -nearOff + tile * w;
        for (let i = 0; i < BN; i++) {
          const x = bX[i] + ox;
          if (x < -u * 0.03 || x > w + u * 0.03) continue;
          ctx.strokeStyle = i % 3 === 0 ? "#8ccb6a" : "#4e8a3e";
          const by = h * 0.918;
          line(ctx, x, by, x + sway + Math.sin(t * 3 + bPh[i]) * u * 0.004 - bH[i] * 0.2, by - bH[i]);
        }
      }

      // Meilenstein-Leuchten
      if (flashT > 0) {
        ctx.globalAlpha = Math.max(0, Math.min(255, Math.trunc(flashT / 0.5 * 70))) / 255;
        ctx.fillStyle = "#fff6c8"; ctx.fillRect(0, 0, w, h);
        ctx.globalAlpha = 1;
      }

      // Hinweis während der Schonfrist
      if (!started) {
        const a = 0.5 + 0.5 * Math.sin(t * 6);
        ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = Math.trunc(80 + a * 120) / 255;
        ctx.lineWidth = u * 0.006;
        ring(ctx, px, py + u * 0.11, u * (0.03 + a * 0.015));
        ctx.globalAlpha = 1;
        ctx.font = "bold 32.4px sans-serif";   // u * 0.045 bei u = 720
        ctx.textAlign = "center";
        ctx.fillStyle = this.theme.text;
        ctx.fillText("TAP", px, py + u * 0.2);
      }
    },

    // nur für Test-Bots
    debug() {
      const list = [];
      for (let i = 0; i < GN; i++) if (gOn[i]) list.push({ x: gx[i], y: gGapY[i], h: gGapH[i], seed: gSeed[i] });
      return { px, py, vy, r, gw, groundY, gates, diff, dead, gatesList: list };
    }
  };
  Arcade.register(game);
})();
