"use strict";
(function () {
  // Noir Ice Cream – Stapelspiel im Film-noir-Look (Vorbild: Stack, 2016). Portierung von NoirIceCream.kt.
  const ACCENT = "#b23a44", TEXT = "#edeae2";

  // ---------------------------------------------------------------- Zustand
  const MAXL = 600;
  const layX = new Float32Array(MAXL), layW = new Float32Array(MAXL), layS = new Int32Array(MAXL), laySq = new Float32Array(MAXL);
  let layers = 0;

  const ND = 24;
  const dOn = new Array(ND).fill(false);
  const dX = new Float32Array(ND), dY = new Float32Array(ND), dW = new Float32Array(ND), dVx = new Float32Array(ND), dVy = new Float32Array(ND);
  const dR = new Float32Array(ND), dVr = new Float32Array(ND), dS = new Int32Array(ND);

  const NR = 70;
  const rX = new Float32Array(NR), rY = new Float32Array(NR), rL = new Float32Array(NR), rV = new Float32Array(NR);

  const NG = 260;
  const grain = new Float32Array(NG * 2);
  let grainT = 0, scratchX = -1, scratchT = 0, flicker = 0;

  let curX = 0, curW = 0, curDir = 1, curS = 0;
  let speed = 0, level = 0, combo = 0, camY = 0;
  let ring = 0, ringX = 0, ringY = 0, ringW = 0;
  let dead = false, deadT = 0, over = false, t = 0;
  let lh = 0, baseY = 0, cx = 0, range = 0, maxW = 0;

  // Verläufe (je Canvas und Feldgröße einmal angelegt)
  let gCtx = null, lastW = 0, lastH = 0, gBg = null, gVig = null, gLamp = null, gCone = null;
  let fontCombo = "", fontTap = "";

  // Sorten in Graustufen: Vanille (hell), Stracciatella (mittel), Schoko (dunkel)
  const shadeTop = ["#f2efe8", "#b9b6b0", "#5e5a57"];
  const shadeBot = ["#c9c5bd", "#8c8984", "#3a3735"];
  const shadeHi = ["#ffffff", "#e2e0dc", "#8e8a86"];
  const shadeFleck = ["#d8d3c8", "#2a2826", "#2a2725"];

  const comboTxt = [], perfTxt = [];
  for (let i = 0; i < 100; i++) { comboTxt.push("COMBO  x" + i); perfTxt.push(i > 1 ? "PERFECT x" + i : "PERFECT"); }

  const TAU = Math.PI * 2, HALF_PI = Math.PI / 2;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // android.graphics.Canvas.drawRoundRect (getrennte Eckradien, auf halbe Breite/Höhe begrenzt)
  function roundRect(c, l, t_, r, b, rx, ry) {
    if (r <= l || b <= t_) return;
    rx = Math.min(rx, (r - l) * 0.5); ry = Math.min(ry, (b - t_) * 0.5);
    c.beginPath();
    c.moveTo(l + rx, t_);
    c.lineTo(r - rx, t_);
    c.ellipse(r - rx, t_ + ry, rx, ry, 0, -HALF_PI, 0);
    c.lineTo(r, b - ry);
    c.ellipse(r - rx, b - ry, rx, ry, 0, 0, HALF_PI);
    c.lineTo(l + rx, b);
    c.ellipse(l + rx, b - ry, rx, ry, 0, HALF_PI, Math.PI);
    c.lineTo(l, t_ + ry);
    c.ellipse(l + rx, t_ + ry, rx, ry, 0, Math.PI, Math.PI + HALF_PI);
    c.closePath();
  }
  function oval(c, l, t_, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t_ + b) / 2, (r - l) / 2, (b - t_) / 2, 0, 0, TAU); c.fill(); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function quad(c, x1, y1, x2, y2, x3, y3, x4, y4) {
    c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.lineTo(x4, y4); c.closePath(); c.fill();
  }
  function tri(c, x1, y1, x2, y2, x3, y3) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.closePath(); }

  const layerTop = i => baseY - (i + 1) * lh;

  function refreshGrain(host) {
    for (let i = 0; i < NG; i++) { grain[i * 2] = host.rnd.nextFloat() * host.w; grain[i * 2 + 1] = host.rnd.nextFloat() * host.h; }
  }

  function buildShaders(c, host) {
    gCtx = c; lastW = host.w; lastH = host.h;
    const w = host.w, h = host.h, u = host.u;
    gBg = c.createLinearGradient(0, 0, 0, h);
    gBg.addColorStop(0, "#2a2a2e"); gBg.addColorStop(1, "#0b0b0c");
    gVig = c.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, w * 0.62);
    gVig.addColorStop(0, "rgba(0,0,0,0)"); gVig.addColorStop(0.55, "rgba(0,0,0,0)"); gVig.addColorStop(1, "rgba(0,0,0," + (200 / 255) + ")");
    const lx = u * 0.28;
    gLamp = c.createRadialGradient(lx, h * 0.2, 0, lx, h * 0.2, u * 0.95);
    gLamp.addColorStop(0, "rgba(255,255,240," + (0x55 / 255) + ")"); gLamp.addColorStop(0.5, "rgba(255,255,240," + (0x18 / 255) + ")");
    gLamp.addColorStop(1, "rgba(255,255,255,0)");
    gCone = c.createLinearGradient(0, 0, u * 0.36, 0);
    gCone.addColorStop(0, "#9c958a"); gCone.addColorStop(1, "#5c574f");
  }

  function spawnDebris(host, x, wd, yTop, s, vx) {
    if (wd <= 0.5) return;
    for (let i = 0; i < ND; i++) if (!dOn[i]) {
      dOn[i] = true; dX[i] = x + wd / 2; dY[i] = yTop + lh / 2; dW[i] = wd; dS[i] = s;
      dVx[i] = vx; dVy[i] = -host.u * 0.15; dR[i] = 0;
      dVr[i] = vx >= 0 ? 140 + host.rnd.nextFloat() * 120 : -140 - host.rnd.nextFloat() * 120;
      return;
    }
  }

  function drop(host) {
    const u = host.u;
    let prevX, prevW;
    if (layers === 0) { prevX = cx - maxW / 2; prevW = maxW; } else { prevX = layX[layers - 1]; prevW = layW[layers - 1]; }
    const yTop = layerTop(layers);
    const l = Math.max(curX, prevX), r = Math.min(curX + curW, prevX + prevW);
    const ov = r - l;

    if (ov <= u * 0.006) {
      spawnDebris(host, curX, curW, yTop, curS, curDir * u * 0.3);
      dead = true; deadT = 0;
      host.sfx(3); host.shake(0.7);
      host.popup(curX + curW / 2, yTop - camY, "THE END", ACCENT);
      return;
    }

    const perfect = Math.abs(curX - prevX) < u * 0.013;
    let nx = l, nw = ov;
    if (perfect) {
      nx = prevX; nw = prevW;
      combo++;
      host.sfx(1);
      if (combo >= 3 && nw < maxW) {
        const grow = Math.min(u * 0.02, maxW - nw);
        nx -= grow / 2; nw += grow;
        host.sfx(5);
      }
      ring = 1; ringX = nx + nw / 2; ringY = yTop + lh / 2; ringW = nw;
      host.popup(nx + nw / 2, yTop - camY - u * 0.06, perfTxt[Math.min(combo, 99)], ACCENT);
      host.burst(nx + nw / 2, yTop - camY + lh * 0.5, "#f4f1ea", 18);
      host.shake(0.08);
      host.addScore(1 + Math.min(combo, 5));
    } else {
      combo = 0;
      if (curX < l) spawnDebris(host, curX, l - curX, yTop, curS, -u * 0.25);
      if (curX + curW > r) spawnDebris(host, r, curX + curW - r, yTop, curS, u * 0.25);
      host.sfx(2); host.sfx(0);
      host.shake(0.12);
      host.burst(curX < l ? l : r, yTop - camY + lh * 0.5, "#bdbab3", 10);
      host.addScore(1);
    }

    if (layers < MAXL) {
      layX[layers] = nx; layW[layers] = nw; layS[layers] = curS; laySq[layers] = 1;
      layers++;
    } else {
      for (let i = 1; i < MAXL; i++) { layX[i - 1] = layX[i]; layW[i - 1] = layW[i]; layS[i - 1] = layS[i]; laySq[i - 1] = laySq[i]; }
      layX[MAXL - 1] = nx; layW[MAXL - 1] = nw; layS[MAXL - 1] = curS; laySq[MAXL - 1] = 1;
      baseY += lh;
    }

    level++;
    speed = Math.min(u * 1.6, u * (0.55 + 0.04 * level));
    curW = nw;
    curS = (curS + 1 + host.rnd.nextInt(2)) % 3;
    curDir = level % 2 === 0 ? 1 : -1;
    curX = curDir > 0 ? cx - range - curW / 2 : cx + range - curW / 2;
  }

  // ---------------------------------------------------------------- Zeichnen
  function drawBlinds(c, host) {
    const u = host.u;
    c.fillStyle = "rgba(255,255,255," + (0x16 / 255) + ")";
    const slant = u * 0.35;
    const x0 = host.w * 0.55, x1 = host.w * 0.98;
    for (let k = 0; k < 9; k++) {
      const y = host.h * 0.06 + k * u * 0.085;
      quad(c, x0, y, x1, y + slant * 0.25, x1, y + slant * 0.25 + u * 0.045, x0, y + u * 0.045);
    }
  }

  function drawLamp(c, host) {
    const u = host.u, h = host.h;
    const lx = u * 0.28;
    c.fillStyle = gLamp; c.fillRect(0, 0, u * 1.2, h);
    c.fillStyle = "#111113";
    c.fillRect(lx - u * 0.012, h * 0.22, u * 0.024, h - h * 0.22);
    c.fillRect(lx - u * 0.035, h - u * 0.05, u * 0.07, u * 0.05);
    quad(c, lx - u * 0.05, h * 0.2, lx + u * 0.05, h * 0.2, lx + u * 0.03, h * 0.15, lx - u * 0.03, h * 0.15);
    c.fillStyle = "#f8f6ec";
    c.globalAlpha = clamp(Math.trunc(230 * (1 - flicker * 3)), 60, 255) / 255;
    circle(c, lx, h * 0.205, u * 0.018);
    c.globalAlpha = 1;
    c.fillStyle = "rgba(255,255,255," + (0x14 / 255) + ")";
    quad(c, lx - u * 0.04, h * 0.21, lx + u * 0.04, h * 0.21, lx + u * 0.32, h, lx - u * 0.3, h);
  }

  const WINDOW = "rgba(232,228,216," + (0x30 / 255) + ")";
  function drawSkyline(c, host) {
    const u = host.u, h = host.h;
    const off = -camY * 0.15;
    let x = u * 0.55, k = 0;
    while (x < host.w) {
      const bh = u * (0.18 + ((k * 37) % 7) * 0.035);
      const bw = u * (0.12 + ((k * 13) % 5) * 0.03);
      c.fillStyle = "#16161a";
      c.fillRect(x, h - bh + off, bw, bh + u);
      if (k % 2 === 0) {
        c.fillStyle = WINDOW;
        c.fillRect(x + bw * 0.3, h - bh * 0.7 + off, bw * 0.15, u * 0.025);
      }
      x += bw + u * 0.02; k++;
    }
  }

  const WAFFLE = "rgba(48,44,40," + (0x70 / 255) + ")";
  function drawCone(c, host) {
    const u = host.u;
    const top = baseY, l = cx - maxW / 2, r = cx + maxW / 2;
    const tip = top + u * 0.42;
    c.save();
    c.translate(l, 0);
    tri(c, 0, top, maxW, top, maxW / 2, tip);
    c.fillStyle = gCone; c.fill();
    c.restore();
    c.save();
    tri(c, l, top, r, top, cx, tip);
    c.clip();
    c.strokeStyle = WAFFLE; c.lineWidth = u * 0.005;
    for (let k = -6; k <= 6; k++) {
      const ox = k * u * 0.055;
      line(c, cx + ox - u * 0.3, top, cx + ox + u * 0.3, tip + u * 0.1);
      line(c, cx + ox + u * 0.3, top, cx + ox - u * 0.3, tip + u * 0.1);
    }
    c.restore();
    c.fillStyle = "#7a746b";
    roundRect(c, l - u * 0.01, top - u * 0.008, r + u * 0.01, top + u * 0.02, u * 0.01, u * 0.01);
    c.fill();
  }

  function drawScoop(c, host, x, y, wd, ht, s, seed, drips) {
    if (wd <= 0.5) return;
    const u = host.u;
    const rad = Math.min(ht * 0.5, wd * 0.5);
    c.fillStyle = shadeBot[s];
    roundRect(c, x, y, x + wd, y + ht, rad, rad); c.fill();
    c.fillStyle = shadeTop[s];
    roundRect(c, x, y, x + wd, y + ht * 0.72, rad, rad * 0.8); c.fill();
    if (drips && wd > u * 0.05) {
      c.fillStyle = shadeBot[s];
      const n = 1 + Math.trunc(wd / (u * 0.09));
      for (let k = 0; k < n; k++) {
        const hsh = (seed * 31 + k * 17) & 0x7FFF;
        const fx = x + rad + (wd - 2 * rad) * ((hsh % 97) / 97);
        const len = ht * (0.12 + (hsh % 5) * 0.06);
        const r = ht * 0.11;
        roundRect(c, fx - r, y + ht * 0.7, fx + r, y + ht + len, r, r); c.fill();
      }
    }
    if (s !== 0 && wd > u * 0.03) {
      c.fillStyle = shadeFleck[s];
      const n = Math.min(10, Math.trunc(wd / (u * 0.04)));
      for (let k = 0; k < n; k++) {
        const hsh = (seed * 53 + k * 29) & 0x7FFF;
        const fx = x + rad * 0.6 + (wd - rad * 1.2) * ((hsh % 89) / 89);
        const fy = y + ht * (0.25 + (hsh % 7) * 0.06);
        circle(c, fx, fy, ht * 0.06);
      }
    }
    const ga = c.globalAlpha;
    c.fillStyle = shadeHi[s]; c.globalAlpha = 170 / 255;
    roundRect(c, x + rad * 0.5, y + ht * 0.1, x + Math.max(rad * 0.5 + u * 0.01, wd * 0.45), y + ht * 0.26, ht * 0.08, ht * 0.08);
    c.fill();
    c.globalAlpha = ga;
  }

  const RAIN = "rgba(208,208,216," + (0x40 / 255) + ")";
  function drawRain(c, host) {
    c.strokeStyle = RAIN; c.lineWidth = host.u * 0.0025;
    for (let i = 0; i < NR; i++) line(c, rX[i], rY[i], rX[i] - rL[i] * 0.18, rY[i] + rL[i]);
  }

  const SHADOW = "rgba(0,0,0," + (0x40 / 255) + ")";
  const SHINE = "rgba(255,255,255," + (0x88 / 255) + ")";
  const FOG = "rgba(216,216,216," + (0x22 / 255) + ")";
  const GRAIN = "rgba(255,255,255," + (0x30 / 255) + ")";
  const SCRATCH = "rgba(255,255,255," + (0x55 / 255) + ")";

  const game = {
    info: {
      id: 7, key: "noiricecream", title: "Noir Ice Cream", inspiredBy: "Stack (2016)",
      howToDe: "Tippe, um die gleitende Eiskugel genau auf den Turm fallen zu lassen.",
      howToEn: "Tap to drop the sliding scoop exactly onto the tower."
    },
    theme: { bg: "#0e0e10", panel: "rgba(28,28,32," + (0xDD / 255) + ")", text: TEXT, accent: ACCENT, accent2: "#9a9a9a", font: "italic bold serif" },
    portrait: false,
    song: {
      bpm: 96, bpmMax: 132, root: 50, scale: Scales.HARM_MINOR,
      progression: [0, 3, 4, 0, 5, 3, 1, 4],
      leadWave: Wave.TRI, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.SHUFFLE, bassStyle: BassStyle.WALK,
      swing: 0.33, density: 0.45, leadOctave: 1, echo: 0.35, vibrato: 0.5, seed: 31
    },
    sfx: [
      { wave: Wave.SINE, f0: 320, f1: 140, dur: 0.09, vol: 0.32 },                                          // 0 Plopp (abgelegt)
      { wave: Wave.TRI, f0: 660, f1: 660, dur: 0.22, vol: 0.26, arp: [0, 3, 7, 12], vibrato: 0.3 },        // 1 perfekt
      { wave: Wave.NOISE, f0: 3200, f1: 700, dur: 0.12, vol: 0.18, noise: 1 },                              // 2 Schnitt
      { wave: Wave.PULSE50, f0: 420, f1: 70, dur: 0.6, vol: 0.25, crush: 0.3, vibrato: 0.6 },              // 3 daneben
      { wave: Wave.TRI, f0: 220, f1: 110, dur: 1.0, vol: 0.3, arp: [0, -1, -5, -12], vibrato: 0.5 },       // 4 Ende
      { wave: Wave.SINE, f0: 880, f1: 1320, dur: 0.3, vol: 0.2, arp: [0, 7, 12, 19] },                      // 5 Kugel wächst
      { wave: Wave.PULSE25, f0: 1200, f1: 900, dur: 0.05, vol: 0.12 }                                       // 6 Klick (zu früh)
    ],
    host: null,

    reset() {
      const host = this.host, u = host.u;
      fontCombo = "italic bold " + (u * 0.05) + "px serif";
      fontTap = "italic bold " + (u * 0.045) + "px serif";
      lh = u * 0.072;
      baseY = host.h * 0.80;
      cx = host.w * 0.5;
      range = u * 0.62;
      maxW = u * 0.36;
      gCtx = null;

      layers = 0;
      dOn.fill(false);
      laySq.fill(0);
      curW = maxW; curDir = 1; curX = cx - range - curW / 2; curS = 0;
      level = 0; speed = u * 0.55; combo = 0; camY = 0; ring = 0;
      dead = false; deadT = 0; over = false; t = 0;
      for (let i = 0; i < NR; i++) {
        rX[i] = host.rnd.nextFloat() * host.w; rY[i] = host.rnd.nextFloat() * host.h;
        rL[i] = u * (0.03 + host.rnd.nextFloat() * 0.05); rV[i] = u * (1.4 + host.rnd.nextFloat() * 0.9);
      }
      refreshGrain(host);
    },

    intensity() { return this.host ? clamp((speed / this.host.u - 0.55) / 1.05, 0, 1) : 0; },

    update(dt) {
      if (over) return;
      const host = this.host;
      t += dt;
      const u = host.u;

      for (let i = 0; i < NR; i++) {
        rY[i] += rV[i] * dt; rX[i] -= rV[i] * 0.18 * dt;
        if (rY[i] > host.h) { rY[i] = -rL[i]; rX[i] = host.rnd.nextFloat() * host.w * 1.1; }
        if (rX[i] < -u * 0.05) rX[i] += host.w;
      }
      grainT -= dt;
      if (grainT <= 0) {
        grainT = 0.05; refreshGrain(host);
        if (scratchT <= 0 && host.rnd.nextFloat() < 0.04) { scratchT = 0.25; scratchX = host.rnd.nextFloat() * host.w; }
        flicker = host.rnd.nextFloat() < 0.06 ? host.rnd.nextFloat() * 0.12 : flicker * 0.5;
      }
      if (scratchT > 0) scratchT -= dt;

      for (let i = Math.max(0, layers - 3); i < layers; i++) if (laySq[i] > 0) laySq[i] = Math.max(0, laySq[i] - dt * 4);
      if (ring > 0) ring = Math.max(0, ring - dt * 1.8);

      for (let i = 0; i < ND; i++) if (dOn[i]) {
        dVy[i] += u * 2.6 * dt;
        dX[i] += dVx[i] * dt; dY[i] += dVy[i] * dt; dR[i] += dVr[i] * dt;
        if (dY[i] - camY > host.h + u * 0.3) dOn[i] = false;
      }

      const targetCam = Math.min(0, layerTop(layers) - host.h * 0.45);
      camY += (targetCam - camY) * Math.min(1, dt * 4);

      if (dead) {
        deadT += dt;
        if (deadT > 1.3) { over = true; host.sfx(4); host.gameOver(); }
        return;
      }

      // Schonfrist: Gleiter beschleunigt in den ersten 1,5 s sanft
      const ease = layers === 0 ? clamp(t / 1.5, 0.15, 1) : 1;
      curX += curDir * speed * ease * dt;
      const c = curX + curW / 2;
      if (c > cx + range) { curX = cx + range - curW / 2; curDir = -1; }
      if (c < cx - range) { curX = cx - range - curW / 2; curDir = 1; }
    },

    touchDown(id, x, y) {
      if (dead || over) return;
      if (t < 0.35) { this.host.sfx(6); return; }
      drop(this.host);
    },
    touchMove(id, x, y) {},
    touchUp(id, x, y) {},

    render(c) {
      const host = this.host, u = host.u, w = host.w, h = host.h;
      if (gCtx !== c || lastW !== w || lastH !== h) buildShaders(c, host);
      c.globalAlpha = 1;
      c.fillStyle = gBg; c.fillRect(0, 0, w, h);
      drawBlinds(c, host);
      drawLamp(c, host);
      drawSkyline(c, host);

      c.save();
      c.lineCap = "round";
      c.translate(0, -camY);
      drawCone(c, host);
      const first = Math.max(0, Math.trunc((baseY - (camY + h)) / lh) - 1);
      const last = Math.min(layers - 1, Math.trunc((baseY - camY) / lh) + 1);
      for (let i = first; i <= last; i++) {
        const sq = laySq[i];
        const sy = 1 - 0.25 * sq * sq;
        const sx = 1 + 0.08 * sq * sq;
        const yT = layerTop(i);
        const ccx = layX[i] + layW[i] / 2;
        drawScoop(c, host, ccx - layW[i] * sx / 2, yT + lh * (1 - sy), layW[i] * sx, lh * sy, layS[i], i, true);
      }
      if (layers > 0 && !dead) {
        // Schatten des Gleiters auf dem Turm
        const pxL = layX[layers - 1], pxR = pxL + layW[layers - 1];
        const sl = Math.max(curX, pxL), sr = Math.min(curX + curW, pxR);
        if (sr > sl) {
          c.fillStyle = SHADOW;
          oval(c, sl, layerTop(layers - 1) - lh * 0.05, sr, layerTop(layers - 1) + lh * 0.18);
        }
      }
      if (ring > 0) {
        c.strokeStyle = ACCENT; c.globalAlpha = Math.trunc(ring * 200) / 255; c.lineWidth = u * 0.008;
        const e = (1 - ring) * u * 0.12;
        roundRect(c, ringX - ringW / 2 - e, ringY - lh * 0.5 - e * 0.4, ringX + ringW / 2 + e, ringY + lh * 0.5 + e * 0.4,
          lh * 0.5 + e * 0.3, lh * 0.5 + e * 0.3);
        c.stroke();
        c.globalAlpha = 1;
      }
      if (!dead) {
        const hover = lh * (0.22 + 0.06 * Math.sin(t * 6));
        drawScoop(c, host, curX, layerTop(layers) - hover, curW, lh, curS, layers, false);
        // Kirsche (einziger Farbakzent)
        const chx = curX + curW / 2, chy = layerTop(layers) - hover - lh * 0.12;
        c.strokeStyle = "#2a2a2a"; c.lineWidth = u * 0.004;
        line(c, chx, chy - u * 0.012, chx + u * 0.014, chy - u * 0.04);
        c.fillStyle = ACCENT;
        circle(c, chx, chy, u * 0.016);
        c.fillStyle = SHINE; circle(c, chx - u * 0.005, chy - u * 0.005, u * 0.005);
      }
      for (let i = 0; i < ND; i++) if (dOn[i]) {
        c.save();
        c.translate(dX[i], dY[i]); c.rotate(dR[i] * Math.PI / 180); c.translate(-dX[i], -dY[i]);
        drawScoop(c, host, dX[i] - dW[i] / 2, dY[i] - lh / 2, dW[i], lh, dS[i], i * 7, true);
        c.restore();
      }
      c.restore();

      c.save();
      c.lineCap = "round";
      drawRain(c, host);
      // Bodennebel
      c.fillStyle = FOG;
      const fogY = h - u * 0.05;
      for (let k = 0; k < 4; k++) {
        const fx = ((t * u * 0.03 * (k + 1) + k * w * 0.3) % (w + u)) - u * 0.5;
        oval(c, fx - u * 0.5, fogY - u * 0.04, fx + u * 0.5, fogY + u * 0.06);
      }

      c.textAlign = "center"; c.textBaseline = "alphabetic";
      if (combo >= 2 && !dead) {
        c.font = fontCombo; c.fillStyle = ACCENT; c.globalAlpha = 220 / 255;
        c.fillText(comboTxt[Math.min(combo, 99)], u * 0.32, h * 0.93);
        c.globalAlpha = 1;
      }
      if (t < 2.2 && layers === 0) {
        c.font = fontTap; c.fillStyle = TEXT;
        c.globalAlpha = clamp(Math.trunc(255 * (1 - t / 2.2)), 0, 255) / 255;
        c.fillText("TAP TO DROP", cx, h * 0.97);
        c.globalAlpha = 1;
      }

      // Filmkorn, Kratzer, Vignette, Flackern
      c.fillStyle = GRAIN;
      c.beginPath();
      for (let i = 0; i < NG; i++) c.rect(grain[i * 2] - 1, grain[i * 2 + 1] - 1, 2, 2);
      c.fill();
      if (scratchT > 0) {
        c.strokeStyle = SCRATCH; c.lineWidth = u * 0.002;
        line(c, scratchX, 0, scratchX + u * 0.01, h);
      }
      c.fillStyle = gVig; c.fillRect(0, 0, w, h);
      c.fillStyle = "#000000";
      if (flicker > 0.01) { c.globalAlpha = Math.trunc(flicker * 255) / 255; c.fillRect(0, 0, w, h); }
      if (dead) {
        const a = clamp(deadT / 1.3, 0, 1);
        c.globalAlpha = Math.trunc(a * 150) / 255; c.fillRect(0, 0, w, h);
      }
      c.restore();
    },

    debug() {
      return {
        t, layers, dead, over, curX, curW, curDir, speed, combo, camY, cx, maxW,
        prevX: layers === 0 ? cx - maxW / 2 : layX[layers - 1], prevW: layers === 0 ? maxW : layW[layers - 1]
      };
    }
  };
  Arcade.register(game);
})();
