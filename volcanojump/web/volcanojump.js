"use strict";
// Volcano Jump – Portierung von games/VolcanoJump.kt (inspiriert von Doodle Jump 2009 / Icy Tower 2001)
(function () {
  const PI = Math.PI, TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);

  // Sprache wie im Original (Locale); ohne navigator: Englisch
  const de = typeof navigator !== "undefined" && typeof navigator.language === "string" && navigator.language.slice(0, 2).toLowerCase() === "de";

  // ---------- Farben ----------
  const cBasalt = "#3a302e", cBasaltTop = "#6a5a55", cBasaltDark = "#1e1716", cMove = "#4b3f5c", cMoveTop = "#8070a0",
    cHot = "#ff5a1a", cYellow = "#ffd23f", cLava = "#ff4a10", cStart = "#2e2422";
  const cText = "#ffe6cc", cAccent2 = "#ffd23f";

  // kotlin.random.Random(seed) (XorWow) – gleiche Magmaadern wie im Original
  function kotlinRandom(seed) {
    let x = seed | 0, y = seed >> 31, z = 0, w = 0, v = ~seed, addend = (seed << 10) ^ ((seed >> 31) >>> 4);
    function nextInt() {
      let t = x; t ^= t >>> 2; x = y; y = z; z = w; const v0 = v; w = v0;
      t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4); v = t; addend = (addend + 362437) | 0;
      return (t + addend) | 0;
    }
    for (let i = 0; i < 64; i++) nextInt();
    return { nextFloat: () => (nextInt() >>> 8) / 16777216 };
  }

  // ---------- Schacht ----------
  let sx0 = 0, sx1 = 0, sw = 0;
  // ---------- Spieler (Weltkoordinaten: wy nach oben) ----------
  let px = 0, py = 0, vx = 0, vy = 0;
  let squash = 0, face = 1, blink = 0;
  let g = 0, jumpV = 0, boostV = 0;
  let pw = 0, ph = 0;
  // ---------- Eingabe ----------
  const touchSide = new Int32Array(12);   // -1 links, +1 rechts, 0 frei
  let lastSide = 0;
  // ---------- Kamera / Lava ----------
  let camY = 0, lavaY = 0, maxH = 0, nextMark = 0, warnT = 0, dead = false, diff = 0;
  // ---------- Plattformen ----------
  const N = 28;
  const plX = new Float64Array(N), plY = new Float64Array(N), plW = new Float64Array(N);
  const plType = new Int32Array(N);            // 0 normal, 1 bröckelnd, 2 beweglich, 3 Sprungpilz, 4 Startboden
  const plOn = new Array(N).fill(false);
  const plVx = new Float64Array(N);
  const plState = new Float64Array(N);          // >0: bröckelt / fällt
  const plFallV = new Float64Array(N);
  const plSeed = new Int32Array(N);
  const plBob = new Float64Array(N);
  let topGenY = 0, lastType = 0;
  // ---------- Partikel: Funken, Rauch, Blasen ----------
  const SN = 70;
  const spX = new Float64Array(SN), spY = new Float64Array(SN), spVx = new Float64Array(SN), spVy = new Float64Array(SN);
  const spLife = new Float64Array(SN), spMax = new Float64Array(SN);
  const MN = 12;
  const smX = new Float64Array(MN), smY = new Float64Array(MN), smR = new Float64Array(MN), smA = new Float64Array(MN), smV = new Float64Array(MN);
  const BN = 10;
  const bbX = new Float64Array(BN), bbT = new Float64Array(BN), bbR = new Float64Array(BN);
  let sparkT = 0;
  // ---------- Seitenwände: Magmaadern ----------
  const VN = 14;
  const vnX = new Float64Array(VN * 5), vnY = new Float64Array(VN * 5);

  // ---------- Verläufe (einmalig) ----------
  let shadersFor = -1, shaderCtx = null;
  let gBg = null, gShaft = null, gLava = null, gGlow = null, gVignette = null, gPlayerGlow = null;

  let host = null;
  const sy = (wy) => host.h - (wy - camY);

  function buildShaders(c) {
    shadersFor = host.h; shaderCtx = c;
    const h = host.h, u = host.u;
    gBg = c.createLinearGradient(0, 0, 0, h);
    gBg.addColorStop(0, "#140806"); gBg.addColorStop(0.6, "#2a0f08"); gBg.addColorStop(1, "#5a1a08");
    gShaft = c.createLinearGradient(0, 0, 0, h);
    gShaft.addColorStop(0, "#1c1210"); gShaft.addColorStop(0.55, "#2b1712"); gShaft.addColorStop(1, "#4a1c0e");
    gLava = c.createLinearGradient(0, 0, 0, u * 0.5);
    gLava.addColorStop(0, "#ffe070"); gLava.addColorStop(0.12, "#ff7a1a"); gLava.addColorStop(0.45, "#c02008"); gLava.addColorStop(1, "#6a0e04");
    gGlow = c.createLinearGradient(0, -u * 0.45, 0, 0);
    gGlow.addColorStop(0, "rgba(255,80,16,0)"); gGlow.addColorStop(1, "rgba(255,80,16,0.4)");
    gVignette = c.createLinearGradient(0, h * 0.45, 0, h);
    gVignette.addColorStop(0, "rgba(255,32,0,0)"); gVignette.addColorStop(1, "rgba(255,32,0,0.667)");
    gPlayerGlow = c.createRadialGradient(0, 0, 0, 0, 0, u * 0.09);
    gPlayerGlow.addColorStop(0, "rgba(255,144,48,0.533)"); gPlayerGlow.addColorStop(1, "rgba(255,144,48,0)");
  }

  // ---------- Zeichen-Helfer ----------
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ring(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) * 0.5, (t + b) * 0.5, Math.abs(r - l) * 0.5, Math.abs(b - t) * 0.5, 0, 0, TAU); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function roundRect(c, l, t, r, b, rad) {
    const q = Math.max(0, Math.min(rad, (r - l) * 0.5, (b - t) * 0.5));
    c.beginPath();
    c.moveTo(l + q, t);
    c.arcTo(r, t, r, b, q); c.arcTo(r, b, l, b, q); c.arcTo(l, b, l, t, q); c.arcTo(l, t, r, t, q);
    c.closePath();
  }

  // ---------- Plattform-Erzeugung ----------
  function freeSlot() { for (let i = 0; i < N; i++) if (!plOn[i]) return i; return -1; }

  function generate() {
    const u = host.u;
    while (topGenY < camY + host.h + u * 0.3) {
      const i = freeSlot(); if (i < 0) return;
      const gap = u * (0.14 + 0.13 * diff + host.rnd.nextFloat() * 0.05);
      topGenY += Math.min(gap, u * 0.29);
      const wdt = u * (0.24 - 0.09 * diff) * (0.85 + host.rnd.nextFloat() * 0.3);
      const r = host.rnd.nextFloat();
      let t = 0;
      const pCrumble = 0.06 + 0.24 * diff;
      const pMove = 0.06 + 0.28 * diff;
      if (r < 0.07) t = 3;
      else if (r < 0.07 + pMove) t = 2;
      else if (r < 0.07 + pMove + pCrumble && lastType !== 1) t = 1;
      if (topGenY < u * 1.2 && t === 1) t = 0;
      lastType = t;
      plOn[i] = true; plType[i] = t; plY[i] = topGenY; plW[i] = wdt;
      plX[i] = sx0 + wdt * 0.5 + host.rnd.nextFloat() * (sw - wdt);
      plVx[i] = t === 2 ? u * (0.18 + 0.35 * diff) * (host.rnd.nextBoolean() ? 1 : -1) : 0;
      plState[i] = 0; plFallV[i] = 0; plSeed[i] = host.rnd.nextInt(1000); plBob[i] = 0;
    }
  }

  function spark(x, y, vxx, vyy, life) {
    for (let i = 0; i < SN; i++) if (spLife[i] <= 0) {
      spX[i] = x; spY[i] = y; spVx[i] = vxx; spVy[i] = vyy; spLife[i] = life; spMax[i] = life; return;
    }
  }

  function wrapDx(d) {
    let x = d;
    if (x > sw * 0.5) x -= sw;
    if (x < -sw * 0.5) x += sw;
    return x;
  }

  function land(i) {
    const u = host.u;
    py = plY[i];
    plBob[i] = 1;
    squash = 1;
    const syy = sy(py);
    switch (plType[i]) {
      case 3:
        vy = boostV;
        host.sfx(2); host.burst(plX[i], syy - u * 0.04, cYellow, 22); host.shake(0.25);
        host.popup(plX[i], syy - u * 0.12, "BOOST!", cYellow);
        for (let k = 0; k < 8; k++) spark(plX[i], py + u * 0.03, (host.rnd.nextFloat() - 0.5) * u * 0.8, u * (0.4 + host.rnd.nextFloat() * 0.6), 0.6);
        break;
      case 1:
        vy = jumpV;
        plState[i] = 0.001;
        host.sfx(1); host.burst(plX[i], syy + u * 0.02, cBasaltTop, 14); host.shake(0.15);
        break;
      case 2: vy = jumpV; host.sfx(6); break;
      default: vy = jumpV; host.sfx(0);
    }
    spark(px - pw * 0.4, py, -u * 0.25, u * 0.15, 0.35);
    spark(px + pw * 0.4, py, u * 0.25, u * 0.15, 0.35);
  }

  function updateAmbient(dt) {
    const u = host.u;
    sparkT -= dt;
    if (sparkT <= 0) {
      sparkT = 0.05;
      spark(sx0 + host.rnd.nextFloat() * sw, lavaY, (host.rnd.nextFloat() - 0.5) * u * 0.2, u * (0.3 + host.rnd.nextFloat() * 0.7), 0.7 + host.rnd.nextFloat() * 0.9);
    }
    for (let i = 0; i < SN; i++) if (spLife[i] > 0) {
      spLife[i] -= dt;
      spVy[i] -= u * 0.5 * dt;
      spVx[i] += Math.sin(host.time * 3 + i) * u * 0.3 * dt;
      spX[i] += spVx[i] * dt; spY[i] += spVy[i] * dt;
    }
    for (let i = 0; i < MN; i++) {
      smY[i] -= smV[i] * dt;
      smX[i] += Math.sin(host.time * 0.3 + i) * u * 0.02 * dt;
      if (smY[i] < -smR[i]) { smY[i] = host.h * 0.7; smX[i] = host.rnd.nextFloat() * host.w; }
    }
    for (let i = 0; i < BN; i++) {
      bbT[i] += dt * 0.9 * bbR[i];
      if (bbT[i] > 1) { bbT[i] = 0; bbX[i] = host.rnd.nextFloat(); bbR[i] = 0.4 + host.rnd.nextFloat(); }
    }
  }

  // ---------- Render-Teile ----------
  function drawSideWalls(c, x0, x1) {
    if (x1 <= x0) return;
    const u = host.u, h = host.h;
    c.fillStyle = "#221310";
    c.fillRect(x0, 0, x1 - x0, h);
    const tile = h * 1.2;
    const off = (camY * 0.6) % tile;
    c.save(); c.beginPath(); c.rect(x0, 0, x1 - x0, h); c.clip();
    // Basaltsäulen mit Querfugen
    const colW = u * 0.16;
    let x = x0;
    let k = 0;
    const jointStep = u * 0.3;
    while (x < x1) {
      c.fillStyle = k % 2 === 0 ? "#2c1a16" : "#26150f";
      c.fillRect(x, 0, colW - u * 0.006, h);
      c.fillStyle = "#180c09";
      const jo = ((k * 37) % 10) / 10 * jointStep;
      let yy = (off + jo) % jointStep - jointStep;
      while (yy < h) { c.fillRect(x, yy, colW, u * 0.008); yy += jointStep; }
      x += colW; k++;
    }
    // Glühende Magmaadern
    const pulse = 0.6 + 0.4 * Math.sin(host.time * 2.2);
    const a1 = Math.trunc(80 * pulse) / 255, a2 = Math.trunc(200 * pulse) / 255;
    for (let rep = -1; rep <= 1; rep++) {
      const base = off + rep * tile;
      for (let v = 0; v < VN; v++) {
        // Adern außerhalb des Bildes überspringen (y steigt je Ader monoton)
        if (base + vnY[v * 5 + 4] * tile < -u * 0.02 || base + vnY[v * 5] * tile > h + u * 0.02) continue;
        c.beginPath();
        for (let kk = 0; kk < 5; kk++) {
          const vxp = x0 + vnX[v * 5 + kk] * (x1 - x0);
          const vyp = base + vnY[v * 5 + kk] * tile;
          if (kk === 0) c.moveTo(vxp, vyp); else c.lineTo(vxp, vyp);
        }
        c.strokeStyle = "#ff5a10"; c.globalAlpha = a1; c.lineWidth = u * 0.03; c.stroke();
        c.strokeStyle = "#ffb040"; c.globalAlpha = a2; c.lineWidth = u * 0.008; c.stroke();
      }
    }
    c.globalAlpha = 1;
    c.restore();
  }

  function drawShaftBackWall(c) {
    const u = host.u, h = host.h;
    const cell = u * 0.14;
    const rowH = cell * 0.866;
    const off = (camY * 0.4) % (rowH * 2);
    c.lineWidth = u * 0.004;
    c.strokeStyle = "rgba(0,0,0,0.2)";
    let row = 0;
    let y = h + off + rowH;
    const r = cell * 0.5;
    while (y > -rowH) {
      const shift = (row & 1) === 0 ? 0 : cell * 0.75;
      let x = sx0 - cell + shift;
      while (x < sx1 + cell) {
        c.beginPath();
        c.moveTo(x - r, y); c.lineTo(x - r * 0.5, y - rowH * 0.5); c.lineTo(x + r * 0.5, y - rowH * 0.5);
        c.lineTo(x + r, y); c.lineTo(x + r * 0.5, y + rowH * 0.5); c.lineTo(x - r * 0.5, y + rowH * 0.5); c.closePath();
        c.stroke();
        x += cell * 1.5;
      }
      y -= rowH * 0.5; row++;
    }
    // Wärmeschein über der Lava
    c.save(); c.translate(0, sy(lavaY));
    c.fillStyle = gGlow;
    c.fillRect(sx0, -u * 0.45, sx1 - sx0, u * 0.45);
    c.restore();
  }

  function drawPlatform(c, i) {
    const u = host.u;
    const y = sy(plY[i]) + plBob[i] * u * 0.012;
    if (y < -u * 0.1 || y > host.h + u * 0.1) return;
    const hw = plW[i] * 0.5;
    const th = u * 0.038;
    const type = plType[i];
    let shakeX = 0;
    let alpha = 255;
    if (plState[i] > 0) {
      shakeX = plState[i] < 0.25 ? Math.sin(plState[i] * 90) * u * 0.006 : 0;
      alpha = clamp(Math.trunc(255 * (1 - Math.max(0, plState[i] - 0.25) * 1.4)), 0, 255);
      if (alpha === 0) return;
    }
    const a = alpha / 255;
    const cx = plX[i] + shakeX;
    const body = type === 2 ? cMove : (type === 4 ? cStart : cBasalt);
    const top = type === 2 ? cMoveTop : cBasaltTop;
    // Glut unter der Platte
    c.fillStyle = "#ff5010"; c.globalAlpha = Math.trunc(alpha / 4) / 255;
    oval(c, cx - hw * 0.9, y + th * 0.6, cx + hw * 0.9, y + th * 1.6);
    if (plState[i] > 0.25) {
      // zerbrochene Hälften kippen weg
      const sp = (plState[i] - 0.25) * u * 0.15;
      c.fillStyle = body; c.globalAlpha = a;
      let ox = cx - hw * 0.5;
      c.save(); c.translate(ox, y); c.rotate(-sp / u * 120 * DEG); c.translate(-ox, -y);
      c.fillRect(cx - hw - sp, y, (cx - sp * 0.3) - (cx - hw - sp), th);
      c.restore();
      ox = cx + hw * 0.5;
      c.save(); c.translate(ox, y); c.rotate(sp / u * 120 * DEG); c.translate(-ox, -y);
      c.fillRect(cx + sp * 0.3, y, (cx + hw + sp) - (cx + sp * 0.3), th);
      c.restore();
      c.globalAlpha = 1;
      return;
    }
    c.beginPath();
    c.moveTo(cx - hw, y + th * 0.25);
    c.lineTo(cx - hw + th * 0.4, y);
    c.lineTo(cx + hw - th * 0.4, y);
    c.lineTo(cx + hw, y + th * 0.25);
    c.lineTo(cx + hw - th * 0.5, y + th);
    c.lineTo(cx - hw + th * 0.5, y + th);
    c.closePath();
    c.fillStyle = body; c.globalAlpha = a;
    c.fill();
    c.fillStyle = top;
    c.fillRect(cx - hw + th * 0.4, y, plW[i] - th * 0.8, th * 0.22);
    // Säulenfugen
    c.strokeStyle = cBasaltDark; c.lineWidth = u * 0.003;
    const seg = Math.max(2, Math.trunc(plW[i] / (u * 0.06)));
    for (let k = 1; k < seg; k++) {
      const fx = cx - hw + plW[i] * k / seg;
      line(c, fx, y + th * 0.25, fx, y + th * 0.95);
    }
    switch (type) {
      case 1: {
        const gl = 0.6 + 0.4 * Math.sin(host.time * 6 + plSeed[i]);
        c.strokeStyle = cHot; c.globalAlpha = Math.trunc(alpha * gl) / 255; c.lineWidth = u * 0.005;
        c.beginPath();
        c.moveTo(cx - hw * 0.6, y + th * 0.2); c.lineTo(cx - hw * 0.3, y + th * 0.6); c.lineTo(cx - hw * 0.05, y + th * 0.3);
        c.lineTo(cx + hw * 0.25, y + th * 0.8); c.lineTo(cx + hw * 0.55, y + th * 0.35);
        c.stroke();
        break;
      }
      case 2: {
        c.strokeStyle = "#c0b0ff"; c.lineWidth = u * 0.004;
        const ay = y + th * 0.6, as = th * 0.3;
        const lx = cx - hw + th * 0.9, rx = cx + hw - th * 0.9;
        line(c, lx, ay, lx + as, ay - as); line(c, lx, ay, lx + as, ay + as);
        line(c, rx, ay, rx - as, ay - as); line(c, rx, ay, rx - as, ay + as);
        break;
      }
      case 3: drawMushroom(c, cx, y, plBob[i]); break;
    }
    c.globalAlpha = 1;
  }

  function drawMushroom(c, x, y, bob) {
    const u = host.u;
    const pulse = 0.5 + 0.5 * Math.sin(host.time * 5);
    const sq = 1 - bob * 0.4;
    c.fillStyle = "#ffb030"; c.globalAlpha = Math.trunc(50 + 50 * pulse) / 255;
    circle(c, x, y - u * 0.03, u * 0.055);
    c.globalAlpha = 1;
    c.fillStyle = "#f0d8b0";
    c.fillRect(x - u * 0.01, y - u * 0.03 * sq, u * 0.02, u * 0.03 * sq);
    c.fillStyle = "#e0301a";
    const t = y - u * 0.06 * sq, b = y - u * 0.015 * sq, cy = (t + b) * 0.5;
    c.beginPath(); c.moveTo(x, cy); c.ellipse(x, cy, u * 0.035, (b - t) * 0.5, 0, PI, TAU); c.closePath(); c.fill();
    c.fillStyle = cYellow;
    circle(c, x - u * 0.016, y - u * 0.034 * sq, u * 0.006);
    circle(c, x + u * 0.013, y - u * 0.038 * sq, u * 0.005);
    circle(c, x + u * 0.001, y - u * 0.050 * sq, u * 0.004);
  }

  function drawPlayer(c, x) {
    const u = host.u;
    const y = sy(py);
    const stretch = clamp(vy / jumpV, -1, 1.6);
    const sxs = 1 + squash * 0.35 - Math.max(0, stretch) * 0.08;
    const sys = 1 - squash * 0.3 + Math.max(0, stretch) * 0.12;
    const bw = pw * sxs, bh = ph * sys;
    // Glut-Aura
    c.save(); c.translate(x, y - bh * 0.5); c.fillStyle = gPlayerGlow; circle(c, 0, 0, u * 0.09); c.restore();
    // Füße
    c.fillStyle = "#1a1414";
    const fo = Math.abs(vx) > u * 0.2 ? Math.sin(host.time * 18) * u * 0.006 : 0;
    circle(c, x - bw * 0.25 + fo, y - u * 0.006, u * 0.011);
    circle(c, x + bw * 0.25 - fo, y - u * 0.006, u * 0.011);
    // Obsidian-Körper
    c.fillStyle = "#2a2230";
    roundRect(c, x - bw * 0.5, y - bh, x + bw * 0.5, y - u * 0.008, bw * 0.45); c.fill();
    c.fillStyle = "#5a4a6a";
    roundRect(c, x - bw * 0.38, y - bh * 0.95, x - bw * 0.15, y - bh * 0.55, bw * 0.1); c.fill();
    // Glutrisse
    c.strokeStyle = cHot; c.lineWidth = u * 0.0035;
    c.globalAlpha = clamp(Math.trunc(180 + 75 * Math.sin(host.time * 7)), 0, 255) / 255;
    line(c, x - bw * 0.2, y - bh * 0.25, x, y - bh * 0.38);
    line(c, x, y - bh * 0.38, x + bw * 0.25, y - bh * 0.2);
    c.globalAlpha = 1;
    // Visier
    const vxo = face * bw * 0.08;
    c.fillStyle = "#ff9a2a";
    roundRect(c, x - bw * 0.36 + vxo, y - bh * 0.78, x + bw * 0.36 + vxo, y - bh * 0.52, bh * 0.1); c.fill();
    // Augen
    c.fillStyle = "#2a0e00";
    const eh = blink < 0 ? u * 0.002 : u * 0.007;
    const ey = y - bh * 0.65;
    const e1 = x - bw * 0.18 + vxo * 1.5, e2 = x + bw * 0.14 + vxo * 1.5;
    oval(c, e1 - u * 0.004, ey - eh, e1 + u * 0.004, ey + eh);
    oval(c, e2 - u * 0.004, ey - eh, e2 + u * 0.004, ey + eh);
    // Antenne mit Glutfunke
    c.strokeStyle = "#2a2230"; c.lineWidth = u * 0.004;
    line(c, x, y - bh, x - face * u * 0.01, y - bh - u * 0.022);
    c.fillStyle = cYellow;
    circle(c, x - face * u * 0.01, y - bh - u * 0.024, u * 0.006);
  }

  function drawLava(c) {
    const u = host.u, h = host.h, t = host.time;
    const ly = sy(lavaY);
    if (ly > h + u * 0.05) return;
    // Oberfläche in lokalen Koordinaten (y = 0 an der Lavaoberfläche)
    c.save(); c.translate(0, ly);
    c.beginPath();
    c.moveTo(sx0, h - ly);
    const steps = 24;
    for (let k = 0; k <= steps; k++) {
      const x = sx0 + sw * k / steps;
      const wv = Math.sin(x / u * 9 + t * 3) * u * 0.008 + Math.sin(x / u * 23 - t * 5) * u * 0.004;
      c.lineTo(x, wv);
    }
    c.lineTo(sx1, h - ly); c.closePath();
    c.fillStyle = gLava; c.fill();
    c.restore();
    // Kruste
    c.fillStyle = "rgba(58,10,4,0.6)";
    for (let k = 0; k < 6; k++) {
      const dir = k % 2 === 0 ? 1 : -1;
      const fx = sx0 + (((k * 0.19 + t * 0.03 * dir) % 1) + 1) % 1 * sw;
      const fy = ly + u * 0.03 + (k % 3) * u * 0.03;
      oval(c, fx - u * 0.04, fy, fx + u * 0.04, fy + u * 0.015);
    }
    // Blasen
    for (let i = 0; i < BN; i++) {
      const bx = sx0 + bbX[i] * sw;
      const r = u * 0.012 * bbR[i] * (0.3 + bbT[i]);
      if (bbT[i] < 0.85) {
        c.fillStyle = "#ffc040"; circle(c, bx, ly + u * 0.006, r);
        c.fillStyle = "#ff7020"; circle(c, bx, ly + u * 0.006, r * 0.6);
      } else {
        c.strokeStyle = cYellow; c.lineWidth = u * 0.003;
        c.globalAlpha = clamp(Math.trunc((1 - bbT[i]) / 0.15 * 255), 0, 255) / 255;
        ring(c, bx, ly, r * 1.6);
        c.globalAlpha = 1;
      }
    }
  }

  // Linke Anzeige: wie nah die Lava ist (voll = Gefahr).
  let fontArrow = "", fontHold = "", fontGauge = "", fontsFor = -1;
  function drawGauge(c) {
    const u = host.u, h = host.h;
    const gx = sx0 - u * 0.55;
    if (gx < u * 0.05) return;
    const top = h * 0.2, bot = h * 0.82;
    c.fillStyle = "rgba(20,8,6,0.8)";
    roundRect(c, gx - u * 0.025, top, gx + u * 0.025, bot, u * 0.025); c.fill();
    c.strokeStyle = cBasaltTop; c.lineWidth = u * 0.004; c.stroke();
    const dist = dead ? 0 : clamp((py - lavaY) / u, 0, 1.2);
    const fill = 1 - dist / 1.2;
    const fy = bot - (bot - top) * fill;
    c.fillStyle = fill > 0.75 ? "#ff3010" : (fill > 0.45 ? "#ff8a20" : "#ffc040");
    const ft = Math.max(fy, top + u * 0.008), fb = bot - u * 0.008;
    if (fb - ft > u * 0.01) { roundRect(c, gx - u * 0.017, ft, gx + u * 0.017, fb, u * 0.017); c.fill(); }
    // Flammensymbol
    c.fillStyle = cHot;
    c.beginPath();
    c.moveTo(gx, bot + u * 0.02);
    c.quadraticCurveTo(gx + u * 0.035, bot + u * 0.055, gx, bot + u * 0.085);
    c.quadraticCurveTo(gx - u * 0.035, bot + u * 0.055, gx, bot + u * 0.02);
    c.fill();
    c.fillStyle = cText; c.font = fontGauge; c.textAlign = "center";
    c.fillText("LAVA", gx, top - u * 0.02);
  }

  function setSide(id, x) {
    const s = x < host.w * 0.5 ? -1 : 1;
    if (touchSide[id] !== s) { touchSide[id] = s; lastSide = s; }
  }

  const dbg = {};

  const game = {
    info: { id: 25, key: "volcanojump", title: "Volcano Jump", inspiredBy: "Doodle Jump (2009)",
      howToDe: "Halte links oder rechts, um zu lenken – spring immer höher, die Lava steigt!",
      howToEn: "Hold left or right to steer – jump ever higher, the lava is rising!" },
    theme: { bg: "#1a0a06", panel: "rgba(42,18,10,0.8)", text: "#ffe6cc", accent: "#ff7a1a", accent2: "#ffd23f", font: "900 sans-serif" },
    portrait: false,
    song: { bpm: 132, bpmMax: 178, root: 52, scale: Scales.HARM_MINOR, progression: [0, 5, 3, 4, 0, 5, 1, 4],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.SAW, drums: Drums.ROCK, bassStyle: BassStyle.ROOT8, swing: 0, density: 0.62,
      leadOctave: 1, echo: 0.18, vibrato: 0.35, seed: 25 },
    sfx: [
      { wave: Wave.PULSE25, f0: 330, f1: 660, dur: 0.10, vol: 0.18 },                                     // 0 Sprung
      { wave: Wave.NOISE, f0: 900, f1: 120, dur: 0.30, vol: 0.26, noise: 1, crush: 0.4 },                  // 1 Plattform bröckelt
      { wave: Wave.PULSE50, f0: 440, f1: 1320, dur: 0.35, vol: 0.26, arp: [0, 4, 7, 12, 16] },             // 2 Sprungpilz
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.22, vol: 0.22, arp: [0, 7, 12] },                     // 3 Höhenmarke
      { wave: Wave.NOISE, f0: 1600, f1: 60, dur: 0.9, vol: 0.38, noise: 0.85, crush: 0.5 },                // 4 in Lava gefallen
      { wave: Wave.PULSE12, f0: 880, f1: 620, dur: 0.12, vol: 0.14 },                                      // 5 Warnung Lava nah
      { wave: Wave.TRI, f0: 220, f1: 520, dur: 0.12, vol: 0.20, vibrato: 0.3 }                             // 6 Landung bewegliche Plattform
    ],
    host: null,

    reset() {
      host = this.host;
      const u = host.u;
      sw = u * 1.15;
      sx0 = host.w * 0.5 - sw * 0.5;
      sx1 = sx0 + sw;
      pw = u * 0.055; ph = u * 0.075;
      g = u * 3.3;
      jumpV = Math.sqrt(2 * g * u * 0.34);
      boostV = Math.sqrt(2 * g * u * 0.95);
      px = sx0 + sw * 0.5; py = u * 0.1 + 0.001; vx = 0; vy = jumpV;
      squash = 0; face = 1; blink = 2;
      touchSide.fill(0); lastSide = 0;
      camY = 0; lavaY = -u * 0.35; maxH = 0; nextMark = 100;
      warnT = 0; dead = false; diff = 0;
      plOn.fill(false); spLife.fill(0);
      plOn[0] = true; plType[0] = 4; plX[0] = sx0 + sw * 0.5; plY[0] = u * 0.1; plW[0] = sw * 0.92;
      plVx[0] = 0; plState[0] = 0; plSeed[0] = 1; plBob[0] = 0;
      topGenY = u * 0.1; lastType = 0;
      generate();
      for (let i = 0; i < MN; i++) {
        smX[i] = host.rnd.nextFloat() * host.w; smY[i] = host.h * (0.1 + host.rnd.nextFloat() * 0.5);
        smR[i] = u * (0.12 + host.rnd.nextFloat() * 0.18); smA[i] = 0.05 + host.rnd.nextFloat() * 0.08;
        smV[i] = u * (0.02 + host.rnd.nextFloat() * 0.04);
      }
      for (let i = 0; i < BN; i++) { bbX[i] = host.rnd.nextFloat(); bbT[i] = host.rnd.nextFloat(); bbR[i] = 0.4 + host.rnd.nextFloat(); }
      const r = kotlinRandom(25);
      for (let v = 0; v < VN; v++) {
        let x = r.nextFloat(), y = r.nextFloat();
        for (let k = 0; k < 5; k++) { vnX[v * 5 + k] = x; vnY[v * 5 + k] = y; x += (r.nextFloat() - 0.5) * 0.18; y += 0.04 + r.nextFloat() * 0.08; }
      }
      if (fontsFor !== u) {
        fontsFor = u;
        fontArrow = "900 " + (u * 0.07) + "px sans-serif";
        fontHold = "900 " + (u * 0.035) + "px sans-serif";
        fontGauge = "900 " + (u * 0.032) + "px sans-serif";
      }
    },

    update(dt) {
      host = this.host;
      const u = host.u;
      const t = host.time;
      updateAmbient(dt);
      if (dead) return;

      diff = clamp(Math.min(1, t / 100) * 0.55 + Math.min(1, maxH / (u * 45)) * 0.45, 0, 1);

      // Steuerung
      let dir = 0;
      let l = false, r = false;
      for (let k = 0; k < touchSide.length; k++) { const s = touchSide[k]; if (s < 0) l = true; if (s > 0) r = true; }
      if (l && r) dir = lastSide; else if (l) dir = -1; else if (r) dir = 1;
      const maxV = u * 1.25;
      const acc = dir !== 0 ? 9 : 6;
      vx += (dir * maxV - vx) * Math.min(1, acc * dt);
      if (dir !== 0) face = dir;
      px += vx * dt;
      if (px < sx0) px += sw;
      if (px >= sx1) px -= sw;

      // Vertikal
      const oldPy = py;
      vy -= g * dt;
      py += vy * dt;
      squash *= (1 - Math.min(1, 10 * dt));
      blink -= dt; if (blink < -0.12) blink = 1.5 + host.rnd.nextFloat() * 3;

      // Plattformen
      for (let i = 0; i < N; i++) if (plOn[i]) {
        plBob[i] *= (1 - Math.min(1, 8 * dt));
        if (plType[i] === 2 && plState[i] <= 0) {
          plX[i] += plVx[i] * dt;
          const hw = plW[i] * 0.5;
          if (plX[i] - hw < sx0) { plX[i] = sx0 + hw; plVx[i] = Math.abs(plVx[i]); }
          if (plX[i] + hw > sx1) { plX[i] = sx1 - hw; plVx[i] = -Math.abs(plVx[i]); }
        }
        if (plState[i] > 0) {
          plState[i] += dt;
          if (plState[i] > 0.25) { plFallV[i] += g * 0.8 * dt; plY[i] -= plFallV[i] * dt; }
          if (plState[i] > 1.2) plOn[i] = false;
        }
        if (plY[i] < lavaY - u * 0.2) plOn[i] = false;
      }

      // Landung (nur beim Fallen)
      if (vy < 0) {
        for (let i = 0; i < N; i++) if (plOn[i] && plState[i] <= 0) {
          const top = plY[i];
          if (oldPy >= top - 0.0001 && py <= top &&
            Math.abs(wrapDx(px - plX[i])) <= plW[i] * 0.5 + pw * 0.45) { land(i); break; }
        }
      }

      // Kamera
      const want = py - host.h * 0.42;
      if (want > camY) camY += (want - camY) * Math.min(1, 6 * dt);

      // Höhe / Punkte
      if (py > maxH) {
        maxH = py;
        const sc = Math.trunc(maxH / u * 10);
        if (sc > host.score) host.score = sc;
        if (host.score >= nextMark) {
          host.popup(px, sy(py) - u * 0.1, "" + nextMark, cYellow);
          host.burst(px, sy(py), cYellow, 12);
          host.sfx(3);
          nextMark += 100;
        }
      }

      // Lava (Schonfrist 1,8 s)
      if (t > 1.8) {
        let sp = u * (0.07 + 0.30 * diff);
        const gapToCam = camY - lavaY;
        if (gapToCam > u * 0.25) sp += (gapToCam - u * 0.25) * 0.9;
        lavaY += sp * dt;
      }

      const dist = py - lavaY;
      warnT -= dt;
      if (dist < u * 0.22 && warnT <= 0) { host.sfx(5); warnT = 0.6; }

      generate();

      // Tod
      if (py - ph * 0.2 < lavaY) {
        dead = true;
        const sx = px, syy = sy(lavaY);
        host.burst(sx, syy, cLava, 40);
        host.burst(sx, syy, cYellow, 20);
        host.shake(0.9);
        host.sfx(4);
        for (let k = 0; k < 16; k++) spark(sx, lavaY, (host.rnd.nextFloat() - 0.5) * u * 1.4, u * (0.6 + host.rnd.nextFloat() * 1.2), 0.8 + host.rnd.nextFloat() * 0.6);
        host.gameOver();
      }
    },

    render(c) {
      host = this.host;
      const u = host.u, w = host.w, h = host.h, t = host.time;
      if (shadersFor !== h || shaderCtx !== c) buildShaders(c);
      c.globalAlpha = 1;
      c.lineCap = "round"; c.lineJoin = "round";

      c.fillStyle = gBg; c.fillRect(0, 0, w, h);
      drawSideWalls(c, 0, sx0 - u * 0.03);
      drawSideWalls(c, sx1 + u * 0.03, w);

      // Rauchschwaden
      c.fillStyle = "#5a504e";
      for (let i = 0; i < MN; i++) {
        c.globalAlpha = Math.trunc(smA[i] * 255) / 255;
        circle(c, smX[i], smY[i], smR[i]);
      }
      c.globalAlpha = 1;

      // Schacht
      c.save();
      c.beginPath(); c.rect(sx0, 0, sx1 - sx0, h); c.clip();
      c.fillStyle = gShaft; c.fillRect(sx0, 0, sx1 - sx0, h);
      drawShaftBackWall(c);
      for (let i = 0; i < N; i++) if (plOn[i]) drawPlatform(c, i);
      if (!dead) {
        drawPlayer(c, px);
        if (px - sx0 < pw) drawPlayer(c, px + sw);
        if (sx1 - px < pw) drawPlayer(c, px - sw);
      }
      for (let i = 0; i < SN; i++) if (spLife[i] > 0) {
        const k = spLife[i] / spMax[i];
        c.fillStyle = k > 0.5 ? cYellow : cHot;
        c.globalAlpha = Math.trunc(255 * Math.min(1, k * 1.5)) / 255;
        circle(c, spX[i], sy(spY[i]), u * (0.004 + 0.007 * k));
      }
      c.globalAlpha = 1;
      drawLava(c);
      c.restore();

      // Schachtkanten
      c.fillStyle = cBasaltDark;
      c.fillRect(sx0 - u * 0.03, 0, u * 0.03, h);
      c.fillRect(sx1, 0, u * 0.03, h);
      c.fillStyle = "rgba(255,96,32,0.333)";
      c.fillRect(sx0 - u * 0.004, 0, u * 0.004, h);
      c.fillRect(sx1, 0, u * 0.004, h);

      // Steuerhinweis in den ersten Sekunden
      if (t < 4) {
        const a = clamp(Math.trunc((1 - t / 4) * 220), 0, 255);
        c.fillStyle = cAccent2; c.globalAlpha = a / 255; c.textAlign = "center"; c.font = fontArrow;
        c.fillText("◀", sx0 - u * 0.25, h * 0.55);
        c.fillText("▶", sx1 + u * 0.25, h * 0.55);
        c.font = fontHold;
        const s = de ? "HALTEN" : "HOLD";
        c.fillText(s, sx0 - u * 0.25, h * 0.62);
        c.fillText(s, sx1 + u * 0.25, h * 0.62);
        c.globalAlpha = 1;
      }

      drawGauge(c);

      // Gefahr-Vignette
      const dist = (py - lavaY) / u;
      if (dist < 0.35 && !dead) {
        const a = clamp((0.35 - dist) / 0.35 * (0.6 + 0.4 * Math.sin(t * 14)), 0, 1);
        c.globalAlpha = Math.trunc(a * 255) / 255;
        c.fillStyle = gVignette;
        c.fillRect(0, h * 0.45, w, h - h * 0.45);
        c.globalAlpha = 1;
      }
    },

    touchDown(id, x, y) {
      if (id < 0 || id >= touchSide.length) return;
      const s = x < this.host.w * 0.5 ? -1 : 1;
      touchSide[id] = s; lastSide = s;
    },
    touchMove(id, x, y) {
      if (id < 0 || id >= touchSide.length) return;
      setSide(id, x);
    },
    touchUp(id, x, y) {
      if (id < 0 || id >= touchSide.length) return;
      touchSide[id] = 0;
    },

    intensity() { return diff; },

    // nur für Test-Bots
    debug() {
      dbg.px = px; dbg.py = py; dbg.vx = vx; dbg.vy = vy; dbg.g = g; dbg.sw = sw; dbg.camY = camY; dbg.lavaY = lavaY; dbg.diff = diff;
      dbg.N = N; dbg.plOn = plOn; dbg.plX = plX; dbg.plY = plY; dbg.plW = plW; dbg.plVx = plVx; dbg.plState = plState; dbg.plType = plType;
      return dbg;
    }
  };
  Arcade.register(game);
})();
