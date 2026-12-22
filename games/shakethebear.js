"use strict";
(function () {
  const PI2 = Math.PI * 2, DEG = Math.PI / 180;
  const N = 12, FP = 8, HP = 12, LN = 26;
  const leafColors = ["#e8603c", "#f2a33a", "#c8452b", "#ffc94a", "#b5652a"];
  // Farbe des Zeitbalkens bei wenig Zeit (Grünanteil 96..176)
  const lowColors = [];
  for (let g = 96; g <= 176; g++) lowColors.push("rgb(232," + g + ",60)");

  // Zustand
  const segBranch = new Int8Array(N), segGold = new Uint8Array(N);
  let lastBranch = 0, sinceGold = 0, nextGold = 14;
  let side = -1, timer = 0.7, drain = 0.16, started = false, chops = 0;
  let dropOff = 0, shakeAnim = 0, trunkWobble = 0;
  let dead = false, deadT = 0, deathByTime = false, over = false, lowWarn = 0;

  // Fliegende Stammstücke
  const fx = new Float32Array(FP), fy = new Float32Array(FP), fvx = new Float32Array(FP), fvy = new Float32Array(FP),
    frot = new Float32Array(FP), fvr = new Float32Array(FP), fBranch = new Int8Array(FP), fGold = new Uint8Array(FP), fOn = new Uint8Array(FP);
  // Honigtöpfe
  const px = new Float32Array(HP), py = new Float32Array(HP), pvx = new Float32Array(HP), pvy = new Float32Array(HP),
    pLife = new Float32Array(HP), pGold = new Uint8Array(HP), pOn = new Uint8Array(HP);
  // Laub
  const lx = new Float32Array(LN), ly = new Float32Array(LN), lvx = new Float32Array(LN), lvy = new Float32Array(LN),
    lrot = new Float32Array(LN), lph = new Float32Array(LN), lcol = new Uint8Array(LN);

  let host = null;
  let u = 1, cx = 0, groundY = 0, segH = 0, stumpH = 0, tw = 0;
  let builtW = -1, builtH = -1;
  // Hintergrund: Geometrie, Verläufe, Zwischenbild
  let farTrees = null, midTrees = null, nearTrees = null, grass = null;
  let gradCtx = null, gSky = null, gSun = null, gGround = null, gRay = null;
  let bgCanvas = null, bgScale = 0;

  // kotlin.random.Random(seed) nachgebildet, damit der Wald dem Original entspricht
  function kotlinRandom(seed) {
    let x = seed | 0, y = seed >> 31, z = 0, w = 0, v = ~seed, addend = (x << 10) ^ (y >>> 4);
    function nextInt() {
      let t = x; t ^= t >>> 2; x = y; y = z; z = w; const v0 = v; w = v0;
      t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4); v = t; addend = (addend + 362437) | 0;
      return (t + addend) | 0;
    }
    for (let i = 0; i < 64; i++) nextInt();
    return () => (nextInt() >>> 8) / 16777216;
  }

  function buildBackground() {
    builtW = host.w; builtH = host.h;
    const w = host.w, h = host.h, gy = h * 0.88;
    const nextFloat = kotlinRandom(18);
    function firs(count, baseY, minH, maxH) {
      const list = [];
      let x = -u * 0.1;
      for (let i = 0; i < count; i++) {
        x += w / count * (0.6 + nextFloat() * 0.8);
        const th = minH + nextFloat() * (maxH - minH);
        list.push(x, th);
      }
      return { list, baseY };
    }
    farTrees = firs(30, gy - u * 0.05, u * 0.18, u * 0.32);
    midTrees = firs(18, gy - u * 0.01, u * 0.28, u * 0.48);
    nearTrees = firs(9, gy + u * 0.02, u * 0.45, u * 0.75);
    grass = [];
    let gx = 0;
    while (gx < w) {
      const gh = u * (0.015 + nextFloat() * 0.03);
      grass.push(gx, gh);
      gx += u * (0.01 + nextFloat() * 0.02);
    }
    gradCtx = null; bgCanvas = null; bgScale = 0;
  }

  function makeGradients(c) {
    gradCtx = c;
    const w = host.w, h = host.h, gy = h * 0.88, sx = w * 0.74, sy = h * 0.52;
    gSky = c.createLinearGradient(0, 0, 0, gy);
    gSky.addColorStop(0, "#4e2f5e"); gSky.addColorStop(0.38, "#c4614a"); gSky.addColorStop(0.75, "#f2a55c"); gSky.addColorStop(1, "#fad58a");
    gSun = c.createRadialGradient(sx, sy, 0, sx, sy, u * 0.55);
    gSun.addColorStop(0, "#fff4c8"); gSun.addColorStop(0.18, "rgba(255,210,122,0.533)"); gSun.addColorStop(1, "rgba(255,176,96,0)");
    gGround = c.createLinearGradient(0, gy, 0, h);
    gGround.addColorStop(0, "#6b5a24"); gGround.addColorStop(0.5, "#4a3418"); gGround.addColorStop(1, "#2e1e10");
    gRay = c.createLinearGradient(sx, sy, sx - u * 0.6, gy);
    gRay.addColorStop(0, "rgba(255,233,168,0.251)"); gRay.addColorStop(1, "rgba(255,233,168,0)");
  }

  // dreistufige Tannen mit Stamm, als ein Pfad (gleiche Umlaufrichtung = Vereinigung)
  function drawFirs(c, f, color) {
    const list = f.list, baseY = f.baseY;
    c.fillStyle = color; c.beginPath();
    for (let i = 0; i < list.length; i += 2) {
      const x = list[i], th = list[i + 1], hw = th * 0.28;
      for (let k = 0; k < 3; k++) {
        const top = baseY - th + k * th * 0.22;
        const bot = baseY - th * 0.45 + k * th * 0.2;
        const ww = hw * (0.6 + k * 0.25);
        c.moveTo(x, top); c.lineTo(x + ww, bot); c.lineTo(x - ww, bot); c.closePath();
      }
      c.rect(x - hw * 0.1, baseY - th * 0.1, hw * 0.2, th * 0.1 + u * 0.02);
    }
    c.fill();
  }

  function drawBackground(c) {
    if (gradCtx !== c) makeGradients(c);
    const w = host.w, h = host.h;
    // Himmel, Sonne, Strahlen
    c.fillStyle = gSky; c.fillRect(0, 0, w, groundY);
    const sx = w * 0.74, sy = h * 0.52;
    c.fillStyle = gSun; circle(c, sx, sy, u * 0.55);
    c.fillStyle = gRay; c.beginPath();
    for (let k = 0; k < 5; k++) {
      const a0 = 2.1 + k * 0.22, a1 = a0 + 0.07;
      c.moveTo(sx, sy);
      c.lineTo(sx + Math.cos(a0) * w, sy + Math.sin(a0) * w);
      c.lineTo(sx + Math.cos(a1) * w, sy + Math.sin(a1) * w); c.closePath();
    }
    c.fill();
    drawFirs(c, farTrees, "rgba(184,102,78,0.6)");
    drawFirs(c, midTrees, "rgba(122,70,54,0.8)");
    // Boden
    c.fillStyle = gGround; c.fillRect(0, groundY, w, h - groundY);
    drawFirs(c, nearTrees, "#3e2a1c");
    c.fillStyle = "#8a7a2e"; c.beginPath();
    const gy = h * 0.88;
    for (let i = 0; i < grass.length; i += 2) {
      const gx = grass[i], gh = grass[i + 1];
      c.moveTo(gx, gy + u * 0.005); c.lineTo(gx + u * 0.006, gy - gh); c.lineTo(gx + u * 0.012, gy + u * 0.005); c.closePath();
    }
    c.fill();
    // Lichtfleck unter dem Baum
    c.fillStyle = "rgba(255,226,154,0.2)"; oval(c, cx - u * 0.5, groundY - u * 0.02, cx + u * 0.5, groundY + u * 0.05);
  }

  function background(c) {
    if (typeof OffscreenCanvas === "undefined") { drawBackground(c); return; }
    const m = c.getTransform ? c.getTransform() : null;
    const s = m && m.a > 0 ? m.a : 1;
    if (!bgCanvas || Math.abs(s - bgScale) > 0.001) {
      bgScale = s;
      bgCanvas = new OffscreenCanvas(Math.ceil(host.w * s), Math.ceil(host.h * s));
      const b = bgCanvas.getContext("2d");
      b.scale(s, s);
      drawBackground(b);
    }
    c.drawImage(bgCanvas, 0, 0, bgCanvas.width / bgScale, bgCanvas.height / bgScale);
  }

  // ---------------------------------------------------------------- Zeichenhilfen
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, PI2); c.fill(); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, PI2); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function roundRect(c, l, t, r, b, rad) {
    const q = Math.min(rad, (r - l) / 2, (b - t) / 2);
    c.beginPath();
    c.moveTo(l + q, t);
    c.arcTo(r, t, r, b, q); c.arcTo(r, b, l, b, q); c.arcTo(l, b, l, t, q); c.arcTo(l, t, r, t, q);
    c.closePath(); c.fill();
  }

  function genSegment(i) {
    const r = host.rnd;
    sinceGold++;
    if (lastBranch === 0 && sinceGold >= nextGold) {
      segBranch[i] = 0; segGold[i] = 1; sinceGold = 0; nextGold = 12 + r.nextInt(10);
      lastBranch = 0; return;
    }
    segGold[i] = 0;
    const prob = 0.5 + Math.min(chops, 100) * 0.003;
    let b;
    if (lastBranch !== 0) {
      // Nach einem Ast nie direkt die Gegenseite (sonst unlösbar)
      b = r.nextFloat() < 0.25 + Math.min(chops, 100) * 0.0025 ? lastBranch : 0;
    } else {
      b = r.nextFloat() < prob ? (r.nextBoolean() ? -1 : 1) : 0;
    }
    segBranch[i] = b; lastBranch = b;
  }

  function die(sting) {
    if (dead) return;
    dead = true; deadT = 0;
    const bx = cx + side * u * 0.2;
    if (sting) {
      host.sfx(3); host.shake(0.8);
      host.burst(bx, groundY - u * 0.17, "#ffd23a", 30);
      host.burst(bx, groundY - u * 0.17, "#222222", 14);
    } else {
      host.sfx(4); host.shake(0.3);
    }
  }

  function chop() {
    const gold = segGold[0];
    // fliegendes Stück
    let k = -1;
    for (let i = 0; i < FP; i++) if (!fOn[i]) { k = i; break; }
    if (k < 0) k = 0;
    fOn[k] = 1; fx[k] = cx; fy[k] = groundY - stumpH - segH * 0.5;
    fvx[k] = -side * u * (1.6 + host.rnd.nextFloat() * 0.5); fvy[k] = -u * (0.7 + host.rnd.nextFloat() * 0.3);
    frot[k] = 0; fvr[k] = -side * (300 + host.rnd.nextFloat() * 200);
    fBranch[k] = segBranch[0]; fGold[k] = gold;
    // Honigtopf
    let q = -1;
    for (let i = 0; i < HP; i++) if (!pOn[i]) { q = i; break; }
    if (q < 0) q = 0;
    pOn[q] = 1; px[q] = cx - side * tw * 0.6; py[q] = groundY - stumpH - segH * 0.5;
    pvx[q] = -side * u * (0.3 + host.rnd.nextFloat() * 0.5); pvy[q] = -u * (0.6 + host.rnd.nextFloat() * 0.4);
    pLife[q] = 1.6; pGold[q] = gold;

    for (let i = 0; i < N - 1; i++) { segBranch[i] = segBranch[i + 1]; segGold[i] = segGold[i + 1]; }
    genSegment(N - 1);
    dropOff = Math.min(dropOff + segH, segH * 2);
    shakeAnim = 1; trunkWobble = 1;
    chops++;
    drain = Math.min(0.5, 0.16 + chops * 0.0045);
    timer = Math.min(1, timer + (gold ? 0.25 : 0.085));
    host.sfx(0);
    const hy = groundY - stumpH - segH * 0.5;
    if (gold) {
      host.addScore(4); host.sfx(2);
      host.burst(cx, hy, "#ffd23a", 32);
      host.popup(cx, hy - u * 0.1, "+4", "#ffd23a");
    } else {
      host.addScore(1); host.sfx(1);
      host.burst(cx - side * tw * 0.5, hy, leafColors[chops % leafColors.length], 8);
    }
    if (chops % 50 === 0) {
      host.sfx(5); host.shake(0.25);
      host.popup(cx, groundY - u * 0.55, chops + "!", "#fff1d6");
    }
  }

  function drawLeaf(c, i) {
    c.save(); c.translate(lx[i], ly[i]); c.rotate(lrot[i] * DEG);
    c.fillStyle = leafColors[lcol[i]];
    const s = u * 0.012;
    oval(c, -s * 1.6, -s * 0.7, s * 1.6, s * 0.7);
    c.restore();
  }

  function drawSegment(c, x, cy, branch, gold, t, idx) {
    const top = cy - segH * 0.5, bot = cy + segH * 0.5;
    // Stamm
    c.fillStyle = "#7a4a2a"; c.fillRect(x - tw * 0.5, top, tw, bot + 1 - top);
    c.fillStyle = "#94603a"; c.fillRect(x - tw * 0.5 + tw * 0.12, top, tw * 0.23, bot + 1 - top);
    c.fillStyle = "#5a3620"; c.fillRect(x + tw * 0.28, top, tw * 0.22, bot + 1 - top);
    // Rindenlinien
    c.strokeStyle = "#4a2c18"; c.lineWidth = u * 0.005;
    const off = (idx & 1) === 0 ? 0 : tw * 0.1;
    line(c, x - tw * 0.15 + off, top + segH * 0.15, x - tw * 0.12 + off, top + segH * 0.6);
    line(c, x + tw * 0.12 - off, top + segH * 0.4, x + tw * 0.15 - off, bot - segH * 0.1);
    // Ring zwischen Segmenten
    c.strokeStyle = "rgba(74,44,24,0.4)"; c.lineWidth = u * 0.004;
    line(c, x - tw * 0.5, bot, x + tw * 0.5, bot);

    if (gold) {
      // leuchtende Honigwabe
      const glow = 0.6 + 0.4 * Math.sin(t * 6);
      const ga = c.globalAlpha;
      c.globalAlpha = ga * (Math.trunc(90 * glow) / 255);
      c.fillStyle = "#ffd23c"; circle(c, x, cy, segH * 0.75);
      c.globalAlpha = ga;
      c.fillStyle = "#ffc22e"; hexagon(c, x, cy, segH * 0.32);
      c.fillStyle = "#ffe58a"; hexagon(c, x, cy, segH * 0.18);
    } else {
      // Honigtropfen am Stamm
      c.fillStyle = "#f0a020";
      oval(c, x - tw * 0.18, cy - segH * 0.15, x + tw * 0.05, cy + segH * 0.05);
      circle(c, x - tw * 0.06, cy + segH * 0.12, tw * 0.05);
      c.fillStyle = "rgba(255,240,176,0.667)"; circle(c, x - tw * 0.1, cy - segH * 0.08, tw * 0.025);
    }

    if (branch !== 0) {
      const d = branch;
      const by = top + segH * 0.22;
      // Ast
      c.strokeStyle = "#5a3620"; c.lineWidth = u * 0.03;
      line(c, x + d * tw * 0.4, by + segH * 0.12, x + d * u * 0.38, by - segH * 0.05);
      c.lineWidth = u * 0.014;
      line(c, x + d * u * 0.3, by - segH * 0.02, x + d * u * 0.36, by - segH * 0.3);
      // Laub am Ast
      c.fillStyle = "#c8452b"; circle(c, x + d * u * 0.38, by - segH * 0.12, u * 0.035);
      c.fillStyle = "#f2a33a"; circle(c, x + d * u * 0.35, by - segH * 0.32, u * 0.028);
      c.fillStyle = "#e8803c"; circle(c, x + d * u * 0.42, by - segH * 0.28, u * 0.025);
      // Bienenkorb
      const hx = x + d * u * 0.22;
      c.strokeStyle = "#3a2414"; c.lineWidth = u * 0.004;
      line(c, hx, by + segH * 0.04, hx, by + segH * 0.2);
      const hy = by + segH * 0.5;
      const hr = u * 0.045;
      for (let k = 0; k < 4; k++) {
        const ww = hr * (1 - k * 0.18);
        const yy = hy + hr * 0.55 - k * hr * 0.42;
        c.fillStyle = k % 2 === 0 ? "#d98e2b" : "#e9a83e";
        oval(c, hx - ww, yy - hr * 0.28, hx + ww, yy + hr * 0.28);
      }
      c.fillStyle = "#2a180c"; circle(c, hx, hy + hr * 0.45, hr * 0.2);
      // Bienen
      for (let b = 0; b < 2; b++) {
        const ph = b * 3.1 + idx * 1.3;
        const bx = hx + Math.cos(t * 5 + ph) * u * 0.07;
        const byy = hy + Math.sin(t * 7.3 + ph) * u * 0.045;
        drawBee(c, bx, byy, Math.cos(t * 5 + ph + 1.57) < 0, t);
      }
    }
  }

  function hexagon(c, x, y, r) {
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = k * 1.0472 + 0.5236;
      const hx = x + Math.cos(a) * r, hy = y + Math.sin(a) * r;
      if (k === 0) c.moveTo(hx, hy); else c.lineTo(hx, hy);
    }
    c.closePath(); c.fill();
  }

  function drawBee(c, x, y, left, t) {
    const s = u * 0.013;
    const flap = 0.5 + 0.5 * Math.sin(t * 60);
    c.fillStyle = "rgba(255,255,255,0.8)";
    oval(c, x - s * 0.8, y - s * (1.2 + flap), x + s * 0.2, y - s * 0.2);
    c.fillStyle = "#ffd23a";
    oval(c, x - s * 1.2, y - s * 0.7, x + s * 1.2, y + s * 0.7);
    c.fillStyle = "#1e140a";
    c.fillRect(x - s * 0.2, y - s * 0.65, s * 0.4, s * 1.3);
    circle(c, left ? x - s * 1.1 : x + s * 1.1, y, s * 0.4);
  }

  function drawPot(c, x, y, gold, alpha) {
    const s = u * 0.028;
    const a = Math.trunc(alpha * 255);
    c.globalAlpha = a / 255;
    c.fillStyle = gold ? "#ffd63c" : "#c87832";
    oval(c, x - s, y - s * 1.1, x + s, y + s * 0.6);
    c.fillStyle = "#f0a01e";
    oval(c, x - s * 0.7, y - s * 1.35, x + s * 0.7, y - s * 0.95);
    c.fillStyle = "#f0e6c8";
    c.fillRect(x - s * 0.75, y - s * 0.5, s * 1.5, s * 0.45);
    c.globalAlpha = Math.trunc(a * 0.6) / 255;
    c.fillStyle = "#fffadc";
    circle(c, x - s * 0.45, y - s * 0.75, s * 0.18);
    c.globalAlpha = 1;
  }

  function drawBear(c, t) {
    const bx = cx + side * u * 0.2;
    c.save();
    c.translate(bx, groundY);
    c.scale(-side, 1);   // lokal: +x zeigt zum Stamm
    let sy = 1;
    if (dead && !deathByTime) sy = 1 - Math.min(1, deadT * 5) * 0.35;
    const breathe = dead ? 0 : Math.sin(t * 3) * 0.01;
    c.scale(1, sy + breathe);
    const sh = Math.sin(t * 70) * shakeAnim * u * 0.012;
    const U = u;
    // Schatten
    c.fillStyle = "rgba(0,0,0,0.333)"; oval(c, -U * 0.1, -U * 0.01, U * 0.1, U * 0.015);
    // Beine
    c.fillStyle = "#5b3a22";
    oval(c, -U * 0.07, -U * 0.05, -U * 0.01, U * 0.005);
    oval(c, U * 0.01, -U * 0.05, U * 0.07, U * 0.005);
    // Körper
    c.fillStyle = "#7a4e2d"; oval(c, -U * 0.085, -U * 0.15, U * 0.075, -U * 0.02);
    c.fillStyle = "#c8955e"; oval(c, -U * 0.03, -U * 0.12, U * 0.05, -U * 0.035);
    // Kopf
    const hx = U * 0.025, hy = -U * 0.175 + sh * 0.5;
    c.fillStyle = "#7a4e2d";
    circle(c, hx - U * 0.035, hy - U * 0.045, U * 0.02);
    circle(c, hx + U * 0.03, hy - U * 0.05, U * 0.02);
    c.fillStyle = "#c8955e";
    circle(c, hx - U * 0.035, hy - U * 0.045, U * 0.01);
    circle(c, hx + U * 0.03, hy - U * 0.05, U * 0.01);
    c.fillStyle = "#8a5a34"; circle(c, hx, hy, U * 0.055);
    c.fillStyle = "#d8a86e"; oval(c, hx + U * 0.015, hy - U * 0.005, hx + U * 0.07, hy + U * 0.035);
    c.fillStyle = "#1e140a"; circle(c, hx + U * 0.062, hy + U * 0.006, U * 0.011);
    // Augen
    if (dead) {
      c.strokeStyle = "#1e140a"; c.lineWidth = U * 0.005;
      const ex = hx + U * 0.025, ey = hy - U * 0.018, e = U * 0.009;
      if (deathByTime) {
        line(c, ex - e, ey, ex + e, ey);
      } else {
        line(c, ex - e, ey - e, ex + e, ey + e); line(c, ex - e, ey + e, ex + e, ey - e);
      }
    } else {
      c.fillStyle = "#1e140a"; circle(c, hx + U * 0.028, hy - U * 0.018, U * 0.008);
      c.fillStyle = "#ffffff"; circle(c, hx + U * 0.031, hy - U * 0.021, U * 0.003);
    }
    // Wange
    c.fillStyle = "rgba(255,106,74,0.333)"; circle(c, hx + U * 0.005, hy + U * 0.015, U * 0.01);
    // Arme zum Stamm
    c.strokeStyle = "#6b4226"; c.lineWidth = U * 0.032;
    const reach = U * 0.2 - tw * 0.5 - U * 0.01;
    line(c, U * 0.02, -U * 0.115, reach, -U * 0.12 + sh);
    line(c, U * 0.02, -U * 0.075, reach, -U * 0.08 - sh);
    c.fillStyle = "#5b3a22";
    circle(c, reach, -U * 0.12 + sh, U * 0.018);
    circle(c, reach, -U * 0.08 - sh, U * 0.018);
    c.restore();

    if (dead && deathByTime) {
      c.fillStyle = "#fff1d6"; c.textAlign = "center"; c.font = font50;
      const zy = groundY - u * 0.28 - (deadT * u * 0.08);
      c.fillText("z", bx + side * u * 0.05, zy);
      c.font = font35;
      c.fillText("z", bx + side * u * 0.09, zy - u * 0.05);
    }
    if (dead && !deathByTime) {
      // Bienen umschwirren den Kopf
      for (let b = 0; b < 4; b++) {
        const a = t * 8 + b * 1.57;
        drawBee(c, bx + Math.cos(a) * u * 0.08, groundY - u * 0.2 + Math.sin(a) * u * 0.03, Math.sin(a) > 0, t);
      }
    }
  }
  let font50 = "", font35 = "";

  function drawTimer(c, t) {
    const bw = u * 0.6, bh = u * 0.035;
    const x0 = cx - bw * 0.5, y0 = host.h * 0.135;
    c.fillStyle = "rgba(43,26,18,0.667)";
    roundRect(c, x0 - u * 0.01, y0 - u * 0.01, x0 + bw + u * 0.01, y0 + bh + u * 0.01, bh);
    const low = timer < 0.25;
    const pulse = low ? 0.5 + 0.5 * Math.sin(t * 18) : 1;
    c.fillStyle = low ? lowColors[Math.trunc(96 + 80 * pulse) - 96] : "#ffb627";
    let right = x0 + bw * Math.max(0, Math.min(1, timer));
    if (right - x0 > 1) roundRect(c, x0, y0, right, y0 + bh, bh * 0.5);
    c.fillStyle = "rgba(255,255,255,0.333)";
    right = x0 + Math.max(bh * 0.3, bw * timer - bh * 0.3);
    if (right - (x0 + bh * 0.3) > 1) roundRect(c, x0 + bh * 0.3, y0 + bh * 0.15, right, y0 + bh * 0.4, bh * 0.2);
    // Honigtopf-Symbol links
    drawPot(c, x0 - u * 0.04, y0 + bh * 0.9, false, 1);
  }

  function drawHint(c, t) {
    const a = Math.trunc(110 + 80 * Math.sin(t * 5));
    c.globalAlpha = a / 255; c.fillStyle = "#fff1d6";
    const y = groundY - u * 0.35;
    const s = u * 0.06;
    for (let d = -1; d <= 1; d += 2) {
      const x = cx + d * u * 0.6;
      c.beginPath();
      c.moveTo(x + d * s, y); c.lineTo(x - d * s * 0.6, y - s); c.lineTo(x - d * s * 0.6, y + s); c.closePath();
      c.fill();
      // Tatze
      const p0 = x - d * s * 2.2;
      circle(c, p0, y + s * 0.2, s * 0.5);
      circle(c, p0 - s * 0.45, y - s * 0.45, s * 0.18);
      circle(c, p0, y - s * 0.6, s * 0.18);
      circle(c, p0 + s * 0.45, y - s * 0.45, s * 0.18);
    }
    c.globalAlpha = 1;
  }

  const game = {
    info: { id: 18, key: "shakethebear", title: "Shake the Bear", inspiredBy: "Timberman (2014)",
      howToDe: "Tippe links oder rechts, um zu schütteln – weiche den Bienenästen aus.",
      howToEn: "Tap left or right to shake the tree – dodge the beehive branches." },
    theme: { bg: "#2b1a12", panel: "rgba(74,44,23,0.8)", text: "#fff1d6", accent: "#ffb627", accent2: "#e8603c", font: "bold sans-serif" },
    portrait: false,
    song: { bpm: 138, bpmMax: 196, root: 55, scale: Scales.MIXOLYDIAN,
      progression: [0, 0, 6, 3, 0, 3, 6, 0],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.SHUFFLE, bassStyle: BassStyle.OOMPAH,
      swing: 0.25, density: 0.7, leadOctave: 1, echo: 0.12, vibrato: 0.2, seed: 23 },
    sfx: [
      { wave: Wave.NOISE, f0: 420, f1: 110, dur: 0.09, vol: 0.28 },                               // 0 Schütteln/Plumps
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.08, vol: 0.16, arp: [0, 7] },                // 1 Honigpunkt
      { wave: Wave.PULSE50, f0: 784, f1: 784, dur: 0.28, vol: 0.25, arp: [0, 4, 7, 12] },         // 2 Goldhonig
      { wave: Wave.SAW, f0: 950, f1: 140, dur: 0.5, vol: 0.32, crush: 0.3, vibrato: 0.8 },        // 3 Bienenstich
      { wave: Wave.TRI, f0: 420, f1: 90, dur: 0.8, vol: 0.3, vibrato: 0.4 },                      // 4 Zeit um (Gähnen)
      { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.45, vol: 0.24, arp: [0, 4, 7, 12, 16] },     // 5 Meilenstein
      { wave: Wave.PULSE12, f0: 1200, f1: 1500, dur: 0.12, vol: 0.1, vibrato: 1 }                 // 6 Summen (Warnung)
    ],
    host: null,

    reset() {
      host = this.host;
      u = host.u; cx = host.w * 0.5; groundY = host.h * 0.88;
      segH = u * 0.12; stumpH = u * 0.07; tw = u * 0.15;
      font50 = "bold " + (u * 0.05) + "px sans-serif"; font35 = "bold " + (u * 0.035) + "px sans-serif";
      if (builtW !== host.w || builtH !== host.h) buildBackground();

      lastBranch = 0; sinceGold = 0; nextGold = 14;
      // wie im Original: genSegment() läuft beim Füllen noch mit dem chops-Stand der Vorrunde
      for (let i = 0; i < N; i++) {
        if (i < 3) { segBranch[i] = 0; segGold[i] = 0; } else genSegment(i);
      }
      side = -1; timer = 0.7; drain = 0.16; started = false; chops = 0;
      dropOff = 0; shakeAnim = 0; trunkWobble = 0;
      dead = false; deadT = 0; deathByTime = false; over = false; lowWarn = 0;
      fOn.fill(0); pOn.fill(0);
      const r = host.rnd;
      for (let i = 0; i < LN; i++) {
        lx[i] = r.nextFloat() * host.w; ly[i] = r.nextFloat() * host.h;
        lvx[i] = u * (0.03 + r.nextFloat() * 0.06); lvy[i] = u * (0.05 + r.nextFloat() * 0.06);
        lrot[i] = r.nextFloat() * 360; lph[i] = r.nextFloat() * 6.28;
        lcol[i] = r.nextInt(leafColors.length);
      }
    },

    update(dt) {
      if (over) return;
      const t = host.time;
      // Laub
      for (let i = 0; i < LN; i++) {
        lx[i] += (lvx[i] * (0.5 + Math.sin(t * 1.3 + lph[i]))) * dt;
        ly[i] += lvy[i] * dt; lrot[i] += 90 * dt * (i % 2 === 0 ? 1 : -1);
        if (ly[i] > host.h) { ly[i] = -u * 0.03; lx[i] = host.rnd.nextFloat() * host.w; }
        if (lx[i] > host.w) lx[i] = 0;
      }
      dropOff -= dropOff * Math.min(1, dt * 22);
      shakeAnim = Math.max(0, shakeAnim - dt * 6);
      trunkWobble = Math.max(0, trunkWobble - dt * 4);

      for (let i = 0; i < FP; i++) if (fOn[i]) {
        fvy[i] += u * 3.2 * dt;
        fx[i] += fvx[i] * dt; fy[i] += fvy[i] * dt; frot[i] += fvr[i] * dt;
        if (fy[i] > host.h + u * 0.4 || fx[i] < -u * 0.6 || fx[i] > host.w + u * 0.6) fOn[i] = 0;
      }
      for (let i = 0; i < HP; i++) if (pOn[i]) {
        pLife[i] -= dt;
        pvy[i] += u * 3 * dt;
        px[i] += pvx[i] * dt; py[i] += pvy[i] * dt;
        if (py[i] > groundY - u * 0.02) { py[i] = groundY - u * 0.02; pvy[i] = -pvy[i] * 0.4; pvx[i] *= 0.6; }
        if (pLife[i] <= 0) pOn[i] = 0;
      }

      if (dead) {
        deadT += dt;
        if (deadT > 0.9) { over = true; host.gameOver(); }
        return;
      }
      if (!started && t > 2) started = true;
      if (started) {
        timer -= drain * dt;
        if (timer < 0.25) {
          lowWarn -= dt;
          if (lowWarn <= 0) { host.sfx(6); lowWarn = 0.45; }
        }
        if (timer <= 0) { timer = 0; deathByTime = true; die(false); }
      }
    },

    touchDown(id, x, y) {
      if (dead || over) return;
      started = true;
      const s = x < cx ? -1 : 1;
      side = s;
      if (segBranch[0] === s) { die(true); return; }
      chop();
      if (segBranch[0] === side) die(true);
    },
    touchMove(id, x, y) {},
    touchUp(id, x, y) {},

    intensity() { return Math.max(0, Math.min(1, (drain - 0.16) / (0.5 - 0.16))); },

    render(c) {
      const t = host.time;
      background(c);
      c.lineCap = "round";

      // Laub (hinten)
      for (let i = 0; i < LN; i += 2) drawLeaf(c, i);

      // Baumstamm
      const wob = Math.sin(t * 55) * trunkWobble * u * 0.012;
      const baseTop = groundY - stumpH;
      // Stumpf mit Wurzeln
      c.fillStyle = "#5a3620";
      roundRect(c, cx - tw * 0.6, baseTop, cx + tw * 0.6, groundY + u * 0.01, u * 0.02);
      c.beginPath();
      c.moveTo(cx - tw * 0.6, groundY - stumpH * 0.4); c.lineTo(cx - tw * 1.0, groundY + u * 0.01); c.lineTo(cx - tw * 0.4, groundY + u * 0.01); c.closePath();
      c.moveTo(cx + tw * 0.6, groundY - stumpH * 0.4); c.lineTo(cx + tw * 1.0, groundY + u * 0.01); c.lineTo(cx + tw * 0.4, groundY + u * 0.01); c.closePath();
      c.fill();
      const topLimit = host.h * 0.08;
      for (let i = 0; i < N; i++) {
        const cy = baseTop - segH * (i + 0.5) - dropOff;
        if (cy + segH * 0.5 < topLimit - segH) break;
        drawSegment(c, cx + wob * (1 + i * 0.3), cy, segBranch[i], segGold[i], t, i);
      }
      // Baumkrone oben (blättrig, verdeckt Abbruch)
      c.fillStyle = "#c8452b"; circle(c, cx, topLimit - u * 0.02, u * 0.16);
      c.fillStyle = "#e8803c"; circle(c, cx - u * 0.12, topLimit + u * 0.01, u * 0.1);
      c.fillStyle = "#f2a33a"; circle(c, cx + u * 0.13, topLimit, u * 0.11);

      // Honigtöpfe
      for (let i = 0; i < HP; i++) if (pOn[i]) drawPot(c, px[i], py[i], pGold[i], Math.min(1, pLife[i] * 2));
      // fliegende Stücke
      for (let i = 0; i < FP; i++) if (fOn[i]) {
        c.save(); c.translate(fx[i], fy[i]); c.rotate(frot[i] * DEG);
        drawSegment(c, 0, 0, fBranch[i], fGold[i], t, 0);
        c.restore();
      }

      drawBear(c, t);

      // Laub (vorne)
      for (let i = 1; i < LN; i += 2) drawLeaf(c, i);

      drawTimer(c, t);
      if (!started) drawHint(c, t);
    },

    debug() {
      return { side, timer, drain, chops, dead, deathByTime, over, started, segBranch, segGold };
    }
  };
  Arcade.register(game);
})();
