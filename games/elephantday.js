"use strict";
(function () {
  // Elephant Day – Web-Fassung von games/ElephantDay.kt (inspiriert von Kaboom!, 1981).
  const MAXN = 32;
  const TAU = Math.PI * 2, RAD = Math.PI / 180;
  const nx = new Float64Array(MAXN), ny = new Float64Array(MAXN), nrot = new Float64Array(MAXN), nspin = new Float64Array(MAXN);
  const ngold = new Array(MAXN).fill(false), non = new Array(MAXN).fill(false);

  let ex = 0, exTarget = 0, exVel = 0;
  let dragId = -1, dragStartX = 0, eleStartX = 0;
  let walkPh = 0, catchAnim = 0, sadAnim = 0, dustT = 0;
  let mx = 0, mTarget = 0, mDir = 1, throwAnim = 0, laughAnim = 0;
  let lives = 3, level = 1, toThrow = 0, throwT = 0;
  let state = 0;            // 0 werfen, 1 warten bis leer, 2 Pause
  let pauseT = 0, dead = false, t = 0, waveLabel = "WAVE 1", caughtInWave = 0;

  // Verläufe (einmal je Zeichenfläche)
  let gradCtx = null, gradW = 0, gradH = 0, skyShader = null, groundShader = null, sunShader = null;
  // Hügellinien (y je Stützstelle)
  const hill1 = [], hill2 = [];

  const flagColors = ["#e8344e", "#ffc93c", "#3fc1c9", "#7c4dff", "#5bbf4a"];

  const groundY = () => game.host.h * 0.92;
  const branchY = () => game.host.h * 0.25;
  const cupY = () => groundY() - game.host.u * 0.37;

  // ---------------------------------------------------------------- Schwierigkeit
  const nutsInWave = () => 6 + level * 3;
  const throwInterval = () => Math.max(0.15, 0.78 * Math.pow(0.88, level - 1));
  const fallSpeed = () => game.host.u * Math.min(1.4, 0.32 + 0.085 * (level - 1));
  const monkeySpeed = () => game.host.u * Math.min(2.6, 0.6 + 0.17 * (level - 1));

  function prepareWave() { toThrow = nutsInWave(); throwT = 0.3; caughtInWave = 0; }

  function clamp(x, lo, hi) { return x < lo ? lo : x > hi ? hi : x; }

  // ---------------------------------------------------------------- Logik
  function missed(i) {
    const host = game.host, u = host.u;
    lives--;
    host.burst(nx[i], groundY(), "#b5742e", 28);
    host.shake(0.55); host.sfx(2);
    sadAnim = 1; laughAnim = 1;
    // alle übrigen Nüsse platzen (wie beim Vorbild)
    for (let k = 0; k < MAXN; k++) if (non[k]) { non[k] = false; host.burst(nx[k], ny[k], "#e6c08a", 6); }
    if (lives <= 0) {
      dead = true;
      host.sfx(5); host.shake(1);
      host.gameOver();
      return;
    }
    host.popup(mx, branchY() + u * 0.06, "HA HA!", "#ff5a3c");
    level = Math.max(1, level - 1); waveLabel = "WAVE " + level;
    prepareWave(); state = 2; pauseT = 1.6;
  }

  function anyNut() { for (let i = 0; i < MAXN; i++) if (non[i]) return true; return false; }

  function pickMonkeyTarget() {
    const host = game.host, w = host.w;
    const lo = w * 0.1, hi = w * 0.9;
    let tg = lo + host.rnd.nextFloat() * (hi - lo);
    // gelegentlich kurze, fiese Richtungswechsel
    if (host.rnd.nextFloat() < 0.4) tg = clamp(mx + (host.rnd.nextFloat() - 0.5) * host.u * 0.8, lo, hi);
    mTarget = tg;
  }

  function throwNut() {
    const host = game.host;
    for (let i = 0; i < MAXN; i++) if (!non[i]) {
      non[i] = true;
      nx[i] = mx + mDir * host.u * 0.02;
      ny[i] = branchY() + host.u * 0.03;
      nrot[i] = host.rnd.nextFloat() * 360;
      nspin[i] = (host.rnd.nextFloat() - 0.5) * 600;
      ngold[i] = level >= 2 && host.rnd.nextFloat() < 0.06;
      throwAnim = 1;
      host.sfx(3);
      return;
    }
  }

  const clampEle = (x) => clamp(x, game.host.u * 0.28, game.host.w - game.host.u * 0.28);

  // ---------------------------------------------------------------- Zeichenhilfen
  function oval(c, l, tp, r, b) {
    c.beginPath(); c.ellipse((l + r) * 0.5, (tp + b) * 0.5, (r - l) * 0.5, (b - tp) * 0.5, 0, 0, TAU);
  }
  function fillOval(c, l, tp, r, b) { oval(c, l, tp, r, b); c.fill(); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function tri(c, x1, y1, x2, y2, x3, y3) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.lineTo(x3, y3); c.closePath(); }

  // abgerundetes Rechteck (Beine)
  function rr(c, l, tp, r, b) {
    const rad = Math.min(game.host.u * 0.015, (r - l) * 0.5, (b - tp) * 0.5);
    c.beginPath();
    c.moveTo(l + rad, tp);
    c.arcTo(r, tp, r, b, rad); c.arcTo(r, b, l, b, rad); c.arcTo(l, b, l, tp, rad); c.arcTo(l, tp, r, tp, rad);
    c.closePath(); c.fill();
  }

  function buildHills() {
    const w = game.host.w, h = game.host.h, u = game.host.u;
    hill1.length = 0; hill2.length = 0;
    for (let x = 0; x <= w + u * 0.1; x += u * 0.05) hill1.push(x, h * 0.7 + Math.sin(x / u * 3.1) * u * 0.03 + Math.sin(x / u * 7.3) * u * 0.012);
    for (let x = 0; x <= w + u * 0.1; x += u * 0.05) hill2.push(x, h * 0.76 + Math.sin(x / u * 2.2 + 1.3) * u * 0.025);
  }

  function drawHill(c, pts, y0) {
    const w = game.host.w, h = game.host.h;
    c.beginPath(); c.moveTo(0, y0);
    for (let i = 0; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.lineTo(w, h); c.lineTo(0, h); c.closePath(); c.fill();
  }

  function makeGradients(c) {
    const w = game.host.w, h = game.host.h, u = game.host.u;
    gradCtx = c; gradW = w; gradH = h;
    skyShader = c.createLinearGradient(0, 0, 0, h * 0.8);
    skyShader.addColorStop(0, "#4fb6e8"); skyShader.addColorStop(0.55, "#9fdcf0"); skyShader.addColorStop(1, "#ffe3a3");
    groundShader = c.createLinearGradient(0, h * 0.72, 0, h);
    groundShader.addColorStop(0, "#e8b95a"); groundShader.addColorStop(1, "#c98a3a");
    sunShader = c.createRadialGradient(w * 0.16, h * 0.36, 0, w * 0.16, h * 0.36, u * 0.2);
    sunShader.addColorStop(0, "#fff6b0"); sunShader.addColorStop(0.45, "#ffc93c"); sunShader.addColorStop(1, "rgba(255,201,60,0)");
  }

  // Zelt-Umriss
  function tentPath(c, tx, ty, tw, u) {
    c.beginPath();
    c.moveTo(tx - tw, ty); c.lineTo(tx - tw * 0.8, ty - u * 0.1);
    c.lineTo(tx, ty - u * 0.19); c.lineTo(tx + tw * 0.8, ty - u * 0.1);
    c.lineTo(tx + tw, ty); c.closePath();
  }

  function drawTent(c) {
    const u = game.host.u, w = game.host.w, h = game.host.h;
    const tx = w * 0.62, ty = h * 0.74, tw = u * 0.16;
    c.fillStyle = "#f5ecd7"; tentPath(c, tx, ty, tw, u); c.fill();
    c.save(); tentPath(c, tx, ty, tw, u); c.clip();
    c.fillStyle = "#d8382c";
    for (let k = -4; k <= 4; k += 2) {
      tri(c, tx, ty - u * 0.19, tx + k * tw * 0.25 - tw * 0.06, ty + u * 0.01, tx + k * tw * 0.25 + tw * 0.06, ty + u * 0.01);
      c.fill();
    }
    c.restore();
    c.strokeStyle = "#8e2a1c"; c.lineWidth = u * 0.004;
    line(c, tx, ty - u * 0.19, tx, ty - u * 0.24);
    c.fillStyle = "#ffc93c";
    tri(c, tx, ty - u * 0.24, tx + u * 0.035 + Math.sin(t * 5) * u * 0.005, ty - u * 0.225, tx, ty - u * 0.21);
    c.fill();
    c.fillStyle = "#5a2312";
    fillOval(c, tx - u * 0.025, ty - u * 0.05, tx + u * 0.025, ty + u * 0.01);
  }

  function drawAcacia(c, x, y, s) {
    const u = game.host.u * s;
    c.strokeStyle = "#6e4a2a"; c.lineWidth = u * 0.025;
    line(c, x, y, x, y - u * 0.2);
    c.lineWidth = u * 0.016;
    line(c, x, y - u * 0.15, x - u * 0.1, y - u * 0.27);
    line(c, x, y - u * 0.17, x + u * 0.11, y - u * 0.28);
    line(c, x, y - u * 0.2, x + u * 0.01, y - u * 0.29);
    c.fillStyle = "#5e8c3a";
    fillOval(c, x - u * 0.24, y - u * 0.33, x + u * 0.26, y - u * 0.25);
    c.fillStyle = "#79a84a";
    fillOval(c, x - u * 0.18, y - u * 0.355, x + u * 0.18, y - u * 0.29);
  }

  function drawBunting(c) {
    const u = game.host.u, w = game.host.w;
    const y0 = game.host.h * 0.035;
    c.strokeStyle = "rgba(107,45,23,0.667)"; c.lineWidth = u * 0.004;
    const step = u * 0.075;
    for (let x = 0, k = 0; x < w; x += step, k++) {
      const s0 = Math.sin((x / w) * 3.14159 * 4), s1 = Math.sin(((x + step) / w) * 3.14159 * 4);
      const sag = s0 * s0 * u * 0.025, sagN = s1 * s1 * u * 0.025;
      line(c, x, y0 + sag, x + step, y0 + sagN);
      c.save(); c.translate(x + step * 0.17, y0 + sag + u * 0.003);
      c.rotate(Math.sin(t * 3 + k * 0.7) * 6 * RAD);
      c.fillStyle = flagColors[k % flagColors.length];
      tri(c, 0, 0, u * 0.05, 0, u * 0.025, u * 0.055); c.fill();
      c.restore();
    }
  }

  function branchPath(c) {
    const u = game.host.u, w = game.host.w, by = branchY();
    c.beginPath(); c.moveTo(-u * 0.05, by + u * 0.01);
    c.bezierCurveTo(w * 0.3, by - u * 0.012, w * 0.6, by + u * 0.015, w + u * 0.05, by - u * 0.005);
  }

  function drawBranch(c) {
    const u = game.host.u, w = game.host.w;
    const by = branchY();
    // Ast
    c.strokeStyle = "#5c3a1e"; c.lineWidth = u * 0.03;
    branchPath(c); c.stroke();
    c.strokeStyle = "#7a5230"; c.lineWidth = u * 0.008;
    c.stroke();
    // Blätterbüschel
    for (let x = u * 0.05, k = 0; x < w; x += u * 0.16, k++) {
      const yy = by - u * 0.035 + ((k * 29) % 7) * u * 0.003;
      c.fillStyle = k % 2 === 0 ? "#5e8c3a" : "#79a84a";
      fillOval(c, x - u * 0.09, yy - u * 0.03, x + u * 0.09, yy + u * 0.015);
    }
  }

  function drawMonkey(c) {
    const u = game.host.u;
    const by = branchY();
    const bounce = laughAnim > 0 ? Math.abs(Math.sin(laughAnim * 30)) * u * 0.02 : Math.abs(Math.sin(t * 8)) * u * 0.004;
    const x = mx, y = by - bounce;
    // Schwanz
    c.strokeStyle = "#7a4a22"; c.lineWidth = u * 0.009;
    c.beginPath(); c.moveTo(x - mDir * u * 0.02, y - u * 0.02);
    const sw = Math.sin(t * 3) * u * 0.02;
    c.bezierCurveTo(x - mDir * u * 0.06, y + u * 0.02, x - mDir * u * 0.02 + sw, y + u * 0.08, x - mDir * u * 0.06 + sw, y + u * 0.09);
    c.stroke();
    // Körper
    c.fillStyle = "#8b5a2b";
    fillOval(c, x - u * 0.032, y - u * 0.075, x + u * 0.032, y + u * 0.005);
    c.fillStyle = "#e3b98a";
    fillOval(c, x - u * 0.018, y - u * 0.06, x + u * 0.018, y - u * 0.005);
    // Beine baumeln
    c.strokeStyle = "#8b5a2b"; c.lineWidth = u * 0.011;
    const leg = Math.sin(t * 6) * u * 0.008;
    line(c, x - u * 0.015, y, x - u * 0.02 + leg, y + u * 0.035);
    line(c, x + u * 0.015, y, x + u * 0.02 - leg, y + u * 0.035);
    // Arme: einer am Ast, einer wirft
    line(c, x - mDir * u * 0.025, y - u * 0.055, x - mDir * u * 0.045, y);
    const ax = x + mDir * u * (0.03 + 0.015 * throwAnim);
    const ay = y - u * 0.055 + throwAnim * u * 0.06 - (1 - throwAnim) * u * 0.02;
    line(c, x + mDir * u * 0.025, y - u * 0.055, ax, ay);
    if (state === 0 && throwT < 0.25 && toThrow > 0) drawNut(c, ax, ay, 0, false, 0.7);
    // Kopf
    const hx = x, hy = y - u * 0.1;
    c.fillStyle = "#8b5a2b";
    circle(c, hx - u * 0.035, hy, u * 0.015);
    circle(c, hx + u * 0.035, hy, u * 0.015);
    circle(c, hx, hy, u * 0.034);
    c.fillStyle = "#e3b98a";
    circle(c, hx - u * 0.035, hy, u * 0.008);
    circle(c, hx + u * 0.035, hy, u * 0.008);
    fillOval(c, hx - u * 0.025, hy - u * 0.018, hx + u * 0.025, hy + u * 0.03);
    // Augen
    c.fillStyle = "#2a1408";
    const look = mDir * u * 0.003;
    circle(c, hx - u * 0.011 + look, hy - u * 0.004, u * 0.0055);
    circle(c, hx + u * 0.011 + look, hy - u * 0.004, u * 0.0055);
    // Grinsen
    c.strokeStyle = "#2a1408"; c.lineWidth = u * 0.004;
    const mouthB = hy + u * (0.02 + laughAnim * 0.01);
    c.beginPath(); c.ellipse(hx, (hy + mouthB) * 0.5, u * 0.014, (mouthB - hy) * 0.5, 0, 10 * RAD, 170 * RAD); c.stroke();
    // kleiner Zirkushut
    c.fillStyle = "#3fc1c9";
    tri(c, hx - u * 0.015, hy - u * 0.028, hx + u * 0.004, hy - u * 0.068, hx + u * 0.02, hy - u * 0.024); c.fill();
    c.fillStyle = "#ffc93c"; circle(c, hx + u * 0.004, hy - u * 0.068, u * 0.007);
  }

  function drawNut(c, x, y, rot, gold, scale) {
    const u = game.host.u * scale;
    c.save(); c.translate(x, y); c.rotate(rot * RAD);
    const base = gold ? "#ffc93c" : "#d9a86a";
    const dark = gold ? "#c98a00" : "#9c6b34";
    c.fillStyle = base;
    fillOval(c, -u * 0.028, -u * 0.018, u * 0.002, u * 0.018);
    fillOval(c, -u * 0.004, -u * 0.016, u * 0.028, u * 0.016);
    c.strokeStyle = dark; c.lineWidth = u * 0.004;
    oval(c, -u * 0.028, -u * 0.018, u * 0.002, u * 0.018); c.stroke();
    oval(c, -u * 0.004, -u * 0.016, u * 0.028, u * 0.016); c.stroke();
    fillOval(c, -u * 0.012, -u * 0.012, u * 0.012, u * 0.012);
    c.fillStyle = dark;
    circle(c, -u * 0.016, -u * 0.005, u * 0.0025);
    circle(c, -u * 0.012, u * 0.007, u * 0.0025);
    circle(c, u * 0.014, -u * 0.004, u * 0.0025);
    circle(c, u * 0.017, u * 0.006, u * 0.0025);
    c.restore();
    if (gold) {
      const g = 0.6 + 0.4 * Math.sin(t * 14);
      c.strokeStyle = "#ffffff"; c.lineWidth = u * 0.004;
      const r = u * 0.04 * g;
      line(c, x + u * 0.02 - r, y - u * 0.02, x + u * 0.02 + r, y - u * 0.02);
      line(c, x + u * 0.02, y - u * 0.02 - r, x + u * 0.02, y - u * 0.02 + r);
    }
  }

  function drawStar(c, x, y, r) {
    c.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = -1.5708 + k * 0.62832;
      const q = k % 2 === 0 ? r : r * 0.45;
      const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q;
      if (k === 0) c.moveTo(px, py); else c.lineTo(px, py);
    }
    c.closePath();
    c.fillStyle = "#ffc93c"; c.fill();
  }

  function cupPath(c, x, cupTop, cw, cy, u) {
    c.beginPath();
    c.moveTo(x - cw, cupTop); c.lineTo(x + cw, cupTop);
    c.lineTo(x + cw * 0.6, cy + u * 0.04); c.lineTo(x - cw * 0.6, cy + u * 0.04); c.closePath();
  }

  function drawElephant(c) {
    const u = game.host.u;
    const gy = groundY();
    const x = ex;
    const tilt = clamp(exVel / u * 1.2, -6, 6);
    const squash = catchAnim * 0.06;
    const px = x - u * 0.14;
    c.save();
    c.translate(px, gy); c.rotate(tilt * RAD); c.scale(1 + squash, 1 - squash); c.translate(-px, -gy);

    const grey = "#8fa3b8", greyD = "#6c7f94";
    // Beine (hinten dunkler)
    const lift = u * 0.012;
    const p1 = Math.max(0, Math.sin(walkPh)) * lift;
    const p2 = Math.max(0, Math.sin(walkPh + 3.14159)) * lift;
    c.fillStyle = greyD;
    rr(c, x - u * 0.235, gy - u * 0.11 - p2, x - u * 0.195, gy - p2);
    rr(c, x - u * 0.105, gy - u * 0.11 - p1, x - u * 0.065, gy - p1);
    c.fillStyle = grey;
    rr(c, x - u * 0.205, gy - u * 0.11 - p1, x - u * 0.165, gy - p1);
    rr(c, x - u * 0.075, gy - u * 0.11 - p2, x - u * 0.035, gy - p2);
    c.fillStyle = "#dde5ee";
    for (let k = 0; k < 2; k++) {
      const lx = k === 0 ? x - u * 0.205 : x - u * 0.075;
      const pp = k === 0 ? p1 : p2;
      fillOval(c, lx + u * 0.004, gy - u * 0.012 - pp, lx + u * 0.036, gy - u * 0.002 - pp);
    }
    // Schwanz
    c.strokeStyle = greyD; c.lineWidth = u * 0.008;
    const tw = Math.sin(t * 7) * u * 0.01;
    line(c, x - u * 0.265, gy - u * 0.15, x - u * 0.29 + tw, gy - u * 0.09);
    c.fillStyle = "#4e5c6c"; circle(c, x - u * 0.29 + tw, gy - u * 0.088, u * 0.009);
    // Körper
    c.fillStyle = grey;
    fillOval(c, x - u * 0.275, gy - u * 0.24, x - u * 0.02, gy - u * 0.07);
    // Zirkusdecke
    c.fillStyle = "#d8382c";
    c.beginPath();
    c.moveTo(x - u * 0.22, gy - u * 0.225);
    c.lineTo(x - u * 0.09, gy - u * 0.225);
    c.lineTo(x - u * 0.08, gy - u * 0.12);
    c.lineTo(x - u * 0.155, gy - u * 0.1);
    c.lineTo(x - u * 0.23, gy - u * 0.12);
    c.closePath(); c.fill();
    c.strokeStyle = "#ffc93c"; c.lineWidth = u * 0.007;
    line(c, x - u * 0.23, gy - u * 0.12, x - u * 0.155, gy - u * 0.1);
    line(c, x - u * 0.155, gy - u * 0.1, x - u * 0.08, gy - u * 0.12);
    drawStar(c, x - u * 0.155, gy - u * 0.165, u * 0.028);
    // Kopf
    const hx = x - u * 0.035, hy = gy - u * 0.215;
    c.fillStyle = grey; circle(c, hx, hy, u * 0.072);
    // Rüssel (hochgebogen zum Becher)
    const cy = cupY();
    c.strokeStyle = grey; c.lineWidth = u * 0.04;
    const wig = Math.sin(t * 4) * u * 0.006;
    c.beginPath();
    c.moveTo(hx + u * 0.04, hy + u * 0.02);
    c.bezierCurveTo(x + u * 0.09, hy, x + u * 0.08 + wig, cy + u * 0.09, x, cy + u * 0.035);
    c.stroke();
    c.strokeStyle = greyD; c.lineWidth = u * 0.004;
    for (let k = 0; k < 3; k++) {
      const yy = hy - u * (0.03 + k * 0.035);
      line(c, x + u * 0.035 + wig * 0.5, yy, x + u * 0.07 + wig * 0.5, yy + u * 0.006);
    }
    // Stoßzahn
    c.strokeStyle = "#fff8e8"; c.lineWidth = u * 0.012;
    line(c, hx + u * 0.035, hy + u * 0.04, hx + u * 0.065, hy + u * 0.035);
    // Ohr (flattert)
    const flap = Math.sin(t * 5) * u * 0.006 + catchAnim * u * 0.012;
    c.fillStyle = greyD;
    fillOval(c, hx - u * 0.1 - flap, hy - u * 0.06, hx - u * 0.005, hy + u * 0.07);
    c.fillStyle = "#f2a7b8";
    fillOval(c, hx - u * 0.085 - flap, hy - u * 0.04, hx - u * 0.02, hy + u * 0.05);
    // Auge
    const ey = hy - u * 0.02, exx = hx + u * 0.028;
    if (sadAnim > 0.5) {
      c.strokeStyle = "#1e2630"; c.lineWidth = u * 0.006;
      line(c, exx - u * 0.012, ey - u * 0.004, exx + u * 0.01, ey + u * 0.004);
      c.fillStyle = "#6ec6ff"; circle(c, exx + u * 0.004, ey + u * 0.02 + (1 - sadAnim) * u * 0.06, u * 0.006);
    } else {
      c.fillStyle = "#1e2630"; circle(c, exx, ey, u * 0.011);
      c.fillStyle = "#ffffff"; circle(c, exx + u * 0.004, ey - u * 0.004, u * 0.004);
      c.fillStyle = "rgba(242,138,160,0.4)"; circle(c, exx, ey + u * 0.03, u * 0.012);
    }
    // Fes-Hütchen
    c.fillStyle = "#d8382c";
    c.beginPath();
    c.moveTo(hx - u * 0.03, hy - u * 0.06);
    c.lineTo(hx - u * 0.022, hy - u * 0.11);
    c.lineTo(hx + u * 0.018, hy - u * 0.11);
    c.lineTo(hx + u * 0.026, hy - u * 0.06);
    c.closePath(); c.fill();
    c.strokeStyle = "#ffc93c"; c.lineWidth = u * 0.004;
    const tassel = hx + u * 0.03 + Math.sin(t * 6) * u * 0.008;
    line(c, hx - u * 0.002, hy - u * 0.11, tassel, hy - u * 0.08);
    c.fillStyle = "#ffc93c"; circle(c, tassel, hy - u * 0.078, u * 0.007);

    // Becher an der Rüsselspitze (rot-weiß gestreift)
    const cupTop = cy - u * 0.015;
    const cw = u * 0.045 * (1 + catchAnim * 0.15);
    cupPath(c, x, cupTop, cw, cy, u);
    c.fillStyle = "#fff8e8"; c.fill();
    c.save(); c.clip();
    c.fillStyle = "#d8382c";
    for (let sx = x - cw; sx < x + cw; sx += cw * 0.5) c.fillRect(sx, cupTop, cw * 0.25, cy + u * 0.05 - cupTop);
    c.restore();
    c.fillStyle = "#ffc93c";
    fillOval(c, x - cw * 1.05, cupTop - u * 0.008, x + cw * 1.05, cupTop + u * 0.008);
    c.fillStyle = grey; circle(c, x, cy + u * 0.04, u * 0.02);
    c.restore();
  }

  function heartPath(c, s) {
    c.beginPath();
    c.moveTo(0, s * 0.9);
    c.bezierCurveTo(-s * 1.4, -s * 0.1, -s * 0.9, -s * 1.2, 0, -s * 0.45);
    c.bezierCurveTo(s * 0.9, -s * 1.2, s * 1.4, -s * 0.1, 0, s * 0.9);
    c.closePath();
  }

  // ---------------------------------------------------------------- Spiel
  const game = {
    info: {
      id: 6, key: "elephantday", title: "Elephant Day", inspiredBy: "Kaboom! (1981)",
      howToDe: "Ziehe nach links und rechts und fange die Erdnüsse mit dem Rüssel.",
      howToEn: "Drag left and right to catch the peanuts with the trunk."
    },
    theme: { bg: "#6b2d17", panel: "rgba(160,54,31,0.8)", text: "#fff3d6", accent: "#ffc93c", accent2: "#3fc1c9", font: "bold serif" },
    portrait: false,
    song: {
      bpm: 118, bpmMax: 160, root: 55, scale: Scales.MAJOR,
      progression: [0, 3, 4, 0, 0, 3, 4, 0],
      leadWave: Wave.PULSE25, bassWave: Wave.PULSE50, arpWave: Wave.PULSE12,
      drums: Drums.MARCH, bassStyle: BassStyle.OOMPAH,
      swing: 0.1, density: 0.6, leadOctave: 1, echo: 0.1, vibrato: 0.35, seed: 23
    },
    sfx: [
      { wave: Wave.PULSE25, f0: 660, f1: 990, dur: 0.09, vol: 0.22, arp: [0, 7] },                   // 0 fangen
      { wave: Wave.PULSE50, f0: 880, f1: 880, dur: 0.4, vol: 0.25, arp: [0, 4, 7, 12, 16, 19] },     // 1 goldene Nuss
      { wave: Wave.SAW, f0: 420, f1: 170, dur: 0.55, vol: 0.28, noise: 0.15, vibrato: 0.7 },         // 2 verpasst
      { wave: Wave.TRI, f0: 500, f1: 950, dur: 0.05, vol: 0.1 },                                     // 3 Wurf
      { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.5, vol: 0.25, arp: [0, 4, 7, 12, 7, 12] },      // 4 Welle geschafft
      { wave: Wave.SAW, f0: 320, f1: 70, dur: 1.1, vol: 0.3, noise: 0.1, vibrato: 0.9, crush: 0.3 }, // 5 Spielende
      { wave: Wave.SAW, f0: 300, f1: 720, dur: 0.3, vol: 0.2, vibrato: 0.5 },                        // 6 fröhliches Tröten
      { wave: Wave.NOISE, f0: 900, f1: 150, dur: 0.18, vol: 0.2 }                                    // 7 Nuss platzt
    ],
    host: null,

    reset() {
      const w = this.host.w;
      non.fill(false);
      ex = w * 0.5; exTarget = ex; exVel = 0; dragId = -1;
      walkPh = 0; catchAnim = 0; sadAnim = 0; dustT = 0;
      mx = w * 0.5; mTarget = mx; throwAnim = 0; laughAnim = 0;
      lives = 3; level = 1; dead = false; t = 0;
      state = 2; pauseT = 1.6;            // Schonfrist
      prepareWave();
      waveLabel = "WAVE 1";
      buildHills();
      gradCtx = null;
    },

    intensity() { return clamp((level - 1) / 10, 0, 1); },

    update(dt) {
      if (dead) return;
      const host = this.host, w = host.w, u = host.u;
      t += dt;

      // Elefant folgt dem Ziel zügig
      const old = ex;
      ex += (exTarget - ex) * Math.min(1, dt * 22);
      exVel = dt > 0 ? (ex - old) / dt : 0;
      walkPh += Math.abs(exVel) / u * dt * 9;
      catchAnim = Math.max(0, catchAnim - dt * 4);
      sadAnim = Math.max(0, sadAnim - dt * 1.2);
      throwAnim = Math.max(0, throwAnim - dt * 6);
      laughAnim = Math.max(0, laughAnim - dt * 0.8);
      dustT -= dt;
      if (Math.abs(exVel) > u * 1.2 && dustT <= 0) {
        dustT = 0.12;
        host.burst(ex - u * 0.14 - (exVel > 0 ? u * 0.1 : -u * 0.1), groundY() - u * 0.01, "#d9a55b", 4);
      }

      // Affe bewegt sich
      const ms = monkeySpeed();
      if (state !== 2 || laughAnim <= 0) {
        const d = mTarget - mx;
        if (Math.abs(d) < u * 0.02) pickMonkeyTarget();
        else { mDir = d > 0 ? 1 : -1; mx += mDir * Math.min(Math.abs(d), ms * dt); }
      }

      if (state === 0) {
        throwT -= dt;
        if (throwT <= 0 && toThrow > 0) {
          throwNut(); toThrow--; throwT = throwInterval();
          if (host.rnd.nextFloat() < 0.35) pickMonkeyTarget();
          if (toThrow === 0) state = 1;
        }
      } else if (state === 1) {
        if (!anyNut()) {
          const bonus = 10 * level;
          host.addScore(bonus);
          host.popup(w * 0.5, host.h * 0.42, "WAVE CLEAR +" + bonus, this.theme.accent);
          host.sfx(4);
          level++; waveLabel = "WAVE " + level;
          prepareWave(); state = 2; pauseT = 1.3;
        }
      } else {
        pauseT -= dt;
        if (pauseT <= 0) {
          state = 0;
          host.popup(w * 0.5, host.h * 0.36, waveLabel, this.theme.accent2);
        }
      }

      // Nüsse
      const vy = fallSpeed();
      const cy = cupY();
      const catchR = u * 0.07;
      for (let i = 0; i < MAXN; i++) if (non[i]) {
        const py = ny[i];
        ny[i] += vy * dt;
        nrot[i] += nspin[i] * dt;
        if (py < cy + u * 0.03 && ny[i] >= cy - u * 0.015 && Math.abs(nx[i] - ex) < catchR) {
          non[i] = false;
          catchAnim = 1; caughtInWave++;
          if (ngold[i]) {
            const p = 5 * level;
            host.addScore(p); host.sfx(1); host.sfx(6);
            host.burst(nx[i], cy, this.theme.accent, 36);
            host.popup(nx[i], cy - u * 0.06, "GOLD +" + p, this.theme.accent);
            host.shake(0.15);
          } else {
            host.addScore(level); host.sfx(0);
            host.burst(nx[i], cy, "#e6c08a", 10);
            host.popup(nx[i], cy - u * 0.05, "+" + level, "#ffffff");
          }
        } else if (ny[i] > groundY() - u * 0.015) {
          non[i] = false;
          if (ngold[i]) {
            host.burst(nx[i], groundY(), this.theme.accent, 12); host.sfx(7);
          } else {
            missed(i);
            if (dead) return;
            break;
          }
        }
      }
    },

    // ---------------------------------------------------------------- Steuerung
    touchDown(id, x, y) {
      if (dragId === -1) { dragId = id; dragStartX = x; eleStartX = exTarget; }
    },
    touchMove(id, x, y) {
      if (id !== dragId) return;
      exTarget = clampEle(eleStartX + (x - dragStartX) * 1.35);
      // Anker nachziehen, wenn am Rand geklemmt – so reagiert die Gegenrichtung sofort
      const raw = eleStartX + (x - dragStartX) * 1.35;
      if (raw !== exTarget) { eleStartX = exTarget; dragStartX = x; }
    },
    touchUp(id, x, y) { if (id === dragId) dragId = -1; },

    // ---------------------------------------------------------------- Rendern
    render(c) {
      const host = this.host, w = host.w, h = host.h, u = host.u;
      const time = t;
      if (gradCtx !== c || gradW !== w || gradH !== h) makeGradients(c);
      if (hill1.length === 0) buildHills();
      c.lineCap = "round"; c.lineJoin = "round";

      // Himmel. Wie im Original: Himmel und Sonnenschein übernehmen die Deckkraft des zuletzt gezeichneten
      // Herzens – nach dem ersten verlorenen Leben ist es deshalb abendlich abgedunkelt (über Schwarz).
      const skyA = 1;   // Original dunkelt ab dem ersten verlorenen Leben versehentlich ab – hier korrigiert
      if (skyA < 1) { c.fillStyle = "#000000"; c.fillRect(0, 0, w, h); }
      c.globalAlpha = skyA;
      c.fillStyle = skyShader; c.fillRect(0, 0, w, h);

      // Sonne mit drehenden Strahlen
      const sx = w * 0.16, sy = h * 0.36;
      c.fillStyle = sunShader; circle(c, sx, sy, u * 0.2);
      c.globalAlpha = 1;
      c.strokeStyle = "rgba(255,226,122,0.4)"; c.lineWidth = u * 0.018;
      c.save(); c.translate(sx, sy); c.rotate(time * 12 * RAD);
      for (let k = 0; k < 12; k++) { line(c, 0, u * 0.11, 0, u * 0.17); c.rotate(30 * RAD); }
      c.restore();
      c.fillStyle = "#ffe066"; circle(c, sx, sy, u * 0.085);

      // Wolken
      c.fillStyle = "rgba(255,255,255,0.816)";
      for (let k = 0; k < 3; k++) {
        const cx = ((k * 0.37 + time * (0.012 + k * 0.004)) % 1.2 - 0.1) * w;
        const cy = h * (0.3 + k * 0.07);
        circle(c, cx, cy, u * 0.035);
        circle(c, cx + u * 0.04, cy - u * 0.015, u * 0.045);
        circle(c, cx + u * 0.085, cy, u * 0.032);
        fillOval(c, cx - u * 0.03, cy - u * 0.005, cx + u * 0.11, cy + u * 0.03);
      }

      // Hügel
      c.fillStyle = "#d9b27a"; drawHill(c, hill1, h * 0.78);
      // Zirkuszelt (gestreift)
      drawTent(c);
      c.fillStyle = "#cfa25e"; drawHill(c, hill2, h * 0.8);

      // Akazien im Hintergrund
      drawAcacia(c, w * 0.36, h * 0.8, 0.75);
      drawAcacia(c, w * 0.82, h * 0.79, 0.6);
      drawAcacia(c, w * 0.05, h * 0.81, 0.55);

      // Boden
      c.fillStyle = groundShader; c.fillRect(0, h * 0.8, w, h - h * 0.8);
      c.strokeStyle = "rgba(168,106,42,0.333)"; c.lineWidth = u * 0.006;
      for (let gx = u * 0.03, gi = 0; gx < w; gx += u * 0.13, gi++) {
        const gy = h * (0.84 + ((gi * 37) % 13) / 130);
        const sway = Math.sin(time * 2 + gi) * u * 0.006;
        line(c, gx, gy, gx - u * 0.01 + sway, gy - u * 0.03);
        line(c, gx, gy, gx + u * 0.012 + sway, gy - u * 0.025);
      }

      // Wimpelkette (Zirkus) oben – nur Deko
      drawBunting(c);
      // Ast mit Blättern
      drawBranch(c);
      // Affe
      drawMonkey(c);

      // Schatten des Elefanten
      c.fillStyle = "rgba(112,62,16,0.251)";
      fillOval(c, ex - u * 0.3, groundY() - u * 0.02, ex + u * 0.03, groundY() + u * 0.025);

      // Nüsse
      for (let i = 0; i < MAXN; i++) if (non[i]) drawNut(c, nx[i], ny[i], nrot[i], ngold[i], 1);

      drawElephant(c);

      // Leben + Welle
      for (let k = 0; k < 3; k++) {
        c.save(); c.translate(w * 0.03 + k * u * 0.085, h * 0.17);
        const beat = k < lives ? 1 + Math.sin(time * 6 + k) * 0.06 : 1;
        c.scale(beat, beat);
        c.fillStyle = k < lives ? "#e8344e" : "rgba(255,255,255,0.333)";
        heartPath(c, u * 0.032); c.fill();
        c.strokeStyle = "#7a1424"; c.lineWidth = u * 0.006; c.stroke();
        c.restore();
      }
      c.font = "bold 32.4px serif"; c.textAlign = "left";      // u ist im Querformat immer 720
      c.fillStyle = "#6b2d17";
      c.fillText(waveLabel, w * 0.03 - u * 0.03 + u * 0.003, h * 0.25 + u * 0.003);
      c.fillStyle = "#fff3d6";
      c.fillText(waveLabel, w * 0.03 - u * 0.03, h * 0.25);
    },

    debug() {
      const nuts = [];
      for (let i = 0; i < MAXN; i++) if (non[i]) nuts.push({ x: nx[i], y: ny[i], gold: ngold[i] });
      return { ex, exTarget, lives, level, state, mx, toThrow, caughtInWave, cupY: cupY(), nuts };
    }
  };
  Arcade.register(game);
})();
