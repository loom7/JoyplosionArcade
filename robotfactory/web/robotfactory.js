"use strict";
// Robot Factory – 1:1-Übertragung von games/RobotFactory.kt
(function () {
  const PI = Math.PI;
  const DEG = 57.2958;                // wie im Original (rad -> Grad)
  const RAD = PI / 180;               // Grad -> rad für ctx.rotate

  // ---- Farben ----
  const colPart = ["#ff8a1f", "#2ee6ff", "#ffd23f"];
  const colPartDark = ["#9a4508", "#0e7c8e", "#9c7a0c"];
  const colPartLight = ["#ffc48a", "#b8f7ff", "#fff2b0"];
  const cSteel = "#3a4556", cSteelDark = "#232b37", cSteelLight = "#6a7a90";
  const cHazard = "#ffc21a", cBlack = "#14161a", cRed = "#ff3b30", cSpark = "#ffe070";
  const cWhite = "#ffffff";

  const theme = { bg: "#10141c", panel: "rgba(30,38,51,0.8)", text: "#e8edf2", accent: "#ffb020", accent2: "#2ee6ff", font: "bold sans-serif" };

  // ---- Pfade (vorab, Einheitsradius 1) ----
  const TEETH = 10;
  const gearX = new Float64Array(TEETH * 4), gearY = new Float64Array(TEETH * 4);
  for (let i = 0; i < TEETH * 4; i++) {
    const a = (i / (TEETH * 4)) * 2 * PI;
    const r = (i % 4) === 1 || (i % 4) === 2 ? 1 : 0.78;
    gearX[i] = Math.cos(a) * r; gearY[i] = Math.sin(a) * r;
  }
  const starX = new Float64Array(10), starY = new Float64Array(10);
  for (let i = 0; i < 10; i++) {
    const a = -PI / 2 + i * PI / 5;
    const r = i % 2 === 0 ? 1 : 0.45;
    starX[i] = Math.cos(a) * r; starY[i] = Math.sin(a) * r;
  }
  function fillGear(c) {
    c.beginPath();
    c.moveTo(gearX[0], gearY[0]);
    for (let i = 1; i < gearX.length; i++) c.lineTo(gearX[i], gearY[i]);
    c.closePath();
    c.moveTo(0.32, 0);
    c.arc(0, 0, 0.32, 0, 2 * PI, true);
    c.closePath();
    c.fill("evenodd");
  }
  function fillStar(c) {
    c.beginPath();
    c.moveTo(starX[0], starY[0]);
    for (let i = 1; i < 10; i++) c.lineTo(starX[i], starY[i]);
    c.closePath();
    c.fill();
  }
  function roundRect(c, l, t, r, b, rad) {
    const q = Math.min(rad, (r - l) / 2, (b - t) / 2);
    c.beginPath();
    c.moveTo(l + q, t);
    c.arcTo(r, t, r, b, q);
    c.arcTo(r, b, l, b, q);
    c.arcTo(l, b, l, t, q);
    c.arcTo(l, t, r, t, q);
    c.closePath();
  }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, 2 * PI); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  const clamp01 = v => v < 0 ? 0 : (v > 1 ? 1 : v);
  const alpha255 = v => clamp01(Math.trunc(v) / 255);

  // ---- Geometrie ----
  let host = null;
  let W = 0, H = 0, U = 0;
  let beltY = 0, beltTop = 0, gateX = 0;
  let binL = 0, binR = 0, binH = 0;
  const binCy = new Float64Array(3);
  let partR = 0;

  // ---- Teile ----
  const N = 28;
  const pState = new Int32Array(N);    // 0 frei, 1 Band, 2 Flug
  const pX = new Float64Array(N), pY = new Float64Array(N);
  const pColor = new Int32Array(N);    // 0 orange, 1 cyan, 2 gold
  const pShape = new Int32Array(N);
  const pRot = new Float64Array(N), pSpin = new Float64Array(N);
  const pT = new Float64Array(N);
  const pX0 = new Float64Array(N), pY0 = new Float64Array(N);
  const pX1 = new Float64Array(N), pY1 = new Float64Array(N);
  const pBin = new Int32Array(N), pOk = new Uint8Array(N);
  const pWob = new Float64Array(N);

  // ---- Dampf ----
  const S = 18;
  const sX = new Float64Array(S), sY = new Float64Array(S), sLife = new Float64Array(S), sSize = new Float64Array(S);
  let ventTimer = 0;
  const vents = [0.14, 0.36, 0.58];

  // ---- Zustand ----
  let beltSpeed = 0, beltOffset = 0, spawnDist = 0, nextGap = 0;
  let lastGold = false;
  let lives = 3, combo = 0, comboStr = "0";
  let mapTop = 0;                      // welche Farbe (0/1) gehört in die obere Kiste
  let swapTimer = 0, swapWarn = 0, flap = 0, redFlash = 0, dying = -1;
  let over = false, elapsed = 0, swapAnim = 0;
  const binBump = new Float64Array(3);
  const binFill = new Int32Array(3);

  // ---- Touch ----
  const tDownX = new Float64Array(8), tDownY = new Float64Array(8);
  const tActive = new Uint8Array(8), tFired = new Uint8Array(8);

  // ---- Verläufe (einmal je Kontext) ----
  let gradCtx = null, bgGrad = null, beltGrad = null;

  function reset() {
    host = game.host;
    W = host.w; H = host.h; U = host.u;
    beltY = H * 0.60;
    beltTop = beltY - U * 0.035;
    gateX = W * 0.60;
    binL = W * 0.70; binR = W * 0.885; binH = U * 0.18;
    binCy[0] = H * 0.27; binCy[1] = H * 0.875; binCy[2] = H * 0.585;
    partR = U * 0.055;
    gradCtx = null;

    pState.fill(0); sLife.fill(0);
    beltSpeed = U * 0.30;
    beltOffset = 0;
    spawnDist = U * 0.30;      // erstes Teil kommt fast sofort ins Bild, braucht aber ~4 s bis zur Weiche
    nextGap = U * 0.30;
    lastGold = false;
    lives = 3; combo = 0; comboStr = "0";
    mapTop = 0;
    swapTimer = 38; swapWarn = 0; swapAnim = 0;
    flap = 0; redFlash = 0; dying = -1; over = false; elapsed = 0;
    binBump.fill(0); binFill.fill(0);
    tActive.fill(0); tFired.fill(0);
    ventTimer = 0.5;
  }

  // ------------------------------------------------------------------ Logik

  function update(dt) {
    if (over) return;
    elapsed += dt;

    // Animationen, die immer laufen
    flap *= (1 - Math.min(1, dt * 9));
    if (redFlash > 0) redFlash -= dt * 2.5;
    for (let k = 0; k < 3; k++) if (binBump[k] > 0) binBump[k] -= dt * 4;
    if (swapAnim > 0) swapAnim -= dt * 2;
    updateSteam(dt);

    if (dying >= 0) {
      dying += dt;
      beltSpeed *= (1 - Math.min(1, dt * 3));
      beltOffset += beltSpeed * dt;
      updateFlights(dt, false);
      if (dying > 0.9) { over = true; host.gameOver(); }
      return;
    }

    // Schwierigkeit
    const k = clamp01((elapsed - 1.5) / 74);
    beltSpeed = U * (0.30 + 0.85 * k);
    beltOffset += beltSpeed * dt;

    // Umstellung der Kisten
    if (swapWarn > 0) {
      swapWarn -= dt;
      if (swapWarn <= 0) {
        mapTop = 1 - mapTop;
        swapAnim = 1;
        host.sfx(6);
        host.shake(0.25);
        host.popup(binL + (binR - binL) * 0.5, binCy[0] - binH * 0.75, "⇅", theme.accent);
        puff(binL, binCy[0], 3); puff(binL, binCy[1], 3);
      }
    } else {
      swapTimer -= dt;
      if (swapTimer <= 0) {
        swapWarn = 1.5;
        swapTimer = 15 + host.rnd.nextFloat() * 10;
        host.sfx(5);
      }
    }

    // Neue Teile
    spawnDist += beltSpeed * dt;
    if (spawnDist >= nextGap) {
      spawnDist = 0;
      spawnPart(k);
    }

    // Band bewegen
    for (let i = 0; i < N; i++) if (pState[i] === 1) {
      pX[i] += beltSpeed * dt;
      pWob[i] += dt * 10;
      if (pX[i] >= gateX) {
        // läuft geradeaus in die mittlere Bonus-Kiste
        launch(i, 2, pColor[i] === 2);
      }
    }

    updateFlights(dt, true);

    // Dampf aus den Rohren
    ventTimer -= dt;
    if (ventTimer <= 0) {
      ventTimer = 0.35 + host.rnd.nextFloat() * 0.5;
      const v = host.rnd.nextInt(3);
      const vx = v === 0 ? W * 0.14 : (v === 1 ? W * 0.36 : W * 0.58);
      puff(vx, H * 0.15, 1);
    }
  }

  function spawnPart(k) {
    let slot = -1;
    for (let i = 0; i < N; i++) if (pState[i] === 0) { slot = i; break; }
    if (slot < 0) return;
    const gold = !lastGold && elapsed > 6 && host.rnd.nextFloat() < 0.11;
    lastGold = gold;
    pState[slot] = 1;
    pColor[slot] = gold ? 2 : host.rnd.nextInt(2);
    pShape[slot] = host.rnd.nextInt(4);
    pX[slot] = -partR * 1.4;
    pY[slot] = beltTop - partR * 0.92;
    pRot[slot] = 0;
    pWob[slot] = host.rnd.nextFloat() * 6;
    const base = U * (0.44 - 0.17 * k);
    nextGap = base + host.rnd.nextFloat() * U * 0.14 * (1 - 0.5 * k);
    if (gold) nextGap += U * 0.09;
  }

  function launch(i, bin, ok) {
    pState[i] = 2;
    pT[i] = 0;
    pX0[i] = pX[i]; pY0[i] = pY[i];
    pX1[i] = binL + (binR - binL) * (0.3 + host.rnd.nextFloat() * 0.4);
    pY1[i] = binCy[bin] - binH * 0.12;
    pBin[i] = bin; pOk[i] = ok ? 1 : 0;
    pSpin[i] = (bin === 0 ? -1 : 1) * (4 + host.rnd.nextFloat() * 5);
  }

  function updateFlights(dt, judge) {
    for (let i = 0; i < N; i++) if (pState[i] === 2) {
      pT[i] += dt / 0.30;
      pRot[i] += pSpin[i] * dt;
      const t = Math.min(1, pT[i]);
      pX[i] = pX0[i] + (pX1[i] - pX0[i]) * t;
      pY[i] = pY0[i] + (pY1[i] - pY0[i]) * t - Math.sin(t * PI) * U * 0.10;
      if (pT[i] >= 1) {
        pState[i] = 0;
        if (judge) land(i);
        if (dying >= 0 || over) return;
      }
    }
  }

  function land(i) {
    const b = pBin[i];
    binBump[b] = 1;
    if (pOk[i]) {
      combo++;
      comboStr = String(combo);
      binFill[b]++;
      const mult = 1 + Math.min(4, Math.floor(combo / 10));
      const pts = pColor[i] === 2 ? 5 * mult : mult;
      host.addScore(pts);
      host.burst(pX[i], pY[i], colPart[pColor[i]], pColor[i] === 2 ? 30 : 14);
      host.popup(pX[i], pY[i] - U * 0.06, "+" + pts, colPart[pColor[i]]);
      if (combo % 10 === 0) {
        host.sfx(4);
        host.popup(W * 0.42, H * 0.34, "COMBO " + combo + "!", theme.accent);
        puff(gateX, beltY - U * 0.05, 3);
      } else host.sfx(pColor[i] === 2 ? 2 : 1);
    } else {
      error(pX[i], pY[i]);
    }
  }

  function error(x, y) {
    lives--;
    combo = 0; comboStr = "0";
    host.sfx(3);
    host.shake(0.55);
    host.burst(x, y, cSpark, 26);
    host.burst(x, y, cRed, 14);
    redFlash = 1;
    puff(x, y, 2);
    if (lives <= 0) {
      dying = 0;
      host.sfx(7);
      host.shake(0.9);
    }
  }

  function frontPart() {
    let front = -1;
    let fx = W * 0.04;
    for (let i = 0; i < N; i++) if (pState[i] === 1 && pX[i] > fx) { fx = pX[i]; front = i; }
    return front;
  }

  function sortPart(dir) {
    if (dying >= 0 || over) return;
    const front = frontPart();
    if (front < 0) return;
    const c = pColor[front];
    const ok = c !== 2 && (dir === 0 ? c === mapTop : c !== mapTop);
    launch(front, dir, ok);
    flap = dir === 0 ? -0.7 : 0.7;
    host.sfx(0);
  }

  function puff(x, y, n) {
    let left = n;
    for (let i = 0; i < S; i++) if (sLife[i] <= 0) {
      sX[i] = x + (host.rnd.nextFloat() - 0.5) * U * 0.05;
      sY[i] = y;
      sLife[i] = 1;
      sSize[i] = U * (0.025 + host.rnd.nextFloat() * 0.025);
      if (--left <= 0) return;
    }
  }

  function updateSteam(dt) {
    for (let i = 0; i < S; i++) if (sLife[i] > 0) {
      sLife[i] -= dt * 0.9;
      sY[i] -= U * 0.12 * dt;
      sX[i] += U * 0.03 * dt;
      sSize[i] += U * 0.05 * dt;
    }
  }

  // ------------------------------------------------------------------ Touch

  function touchDown(id, x, y) {
    const s = id & 7;
    tDownX[s] = x; tDownY[s] = y; tActive[s] = 1; tFired[s] = 0;
  }

  function touchMove(id, x, y) {
    const s = id & 7;
    if (!tActive[s] || tFired[s]) return;
    const dy = y - tDownY[s];
    if (Math.abs(dy) > U * 0.06 && Math.abs(dy) > Math.abs(x - tDownX[s]) * 0.6) {
      tFired[s] = 1;
      sortPart(dy < 0 ? 0 : 1);
    }
  }

  function touchUp(id, x, y) {
    const s = id & 7;
    if (!tActive[s]) return;
    tActive[s] = 0;
    if (tFired[s]) return;
    const dy = y - tDownY[s];
    if (Math.abs(dy) > U * 0.06) sortPart(dy < 0 ? 0 : 1);
    else sortPart(tDownY[s] < beltY ? 0 : 1);
  }

  function intensity() { return U > 0 ? clamp01((beltSpeed / U - 0.30) / 0.85) : 0; }

  // ------------------------------------------------------------------ Zeichnen

  function render(c) {
    const time = host.time;
    if (gradCtx !== c) {
      gradCtx = c;
      bgGrad = c.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, "#1d2533"); bgGrad.addColorStop(1, "#0b0e14");
      beltGrad = c.createLinearGradient(0, beltTop, 0, beltY + U * 0.03);
      beltGrad.addColorStop(0, "#3b3f46"); beltGrad.addColorStop(1, "#15171b");
    }
    c.lineCap = "round";
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, W, H);
    drawBackground(c, time);
    drawSteam(c);
    drawChutes(c);
    drawBelt(c);
    drawBins(c, time);
    drawGate(c, time);
    for (let i = 0; i < N; i++) if (pState[i] === 1) {
      const bob = Math.sin(pWob[i]) * U * 0.003;
      drawPart(c, pX[i], pY[i] + bob, pColor[i], pShape[i], 0, time);
    }
    for (let i = 0; i < N; i++) if (pState[i] === 2) drawPart(c, pX[i], pY[i], pColor[i], pShape[i], pRot[i], time);
    drawFrontMarker(c, time);
    drawPanel(c, time);
    if (redFlash > 0) {
      c.globalAlpha = alpha255(redFlash * 70);
      c.fillStyle = cRed;
      c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
  }

  function drawBackground(c, time) {
    // Fensterreihe oben
    c.fillStyle = "#2a3648";
    const winW = U * 0.22;
    let x = U * 0.1;
    while (x < W) {
      c.fillRect(x, H * 0.02, winW, H * 0.11 - H * 0.02);
      x += winW + U * 0.08;
    }
    c.strokeStyle = "#151b25"; c.lineWidth = U * 0.008;
    x = U * 0.1;
    while (x < W) {
      line(c, x + winW * 0.5, H * 0.02, x + winW * 0.5, H * 0.11);
      line(c, x, H * 0.065, x + winW, H * 0.065);
      x += winW + U * 0.08;
    }
    // Wandgitter / Träger
    c.strokeStyle = "#1a212c"; c.lineWidth = U * 0.02;
    let bx = U * 0.35;
    while (bx < W) { line(c, bx, H * 0.12, bx, H); bx += U * 0.55; }

    // große Zahnräder
    drawGear(c, W * 0.22, H * 0.36, U * 0.20, time * 0.35, "#222a37");
    drawGear(c, W * 0.22 + U * 0.32, H * 0.30, U * 0.13, -time * 0.54 + 0.2, "#262f3d");
    drawGear(c, W * 0.47, H * 0.33, U * 0.16, -time * 0.42, "#212935");
    drawGear(c, W * 0.06, H * 0.80, U * 0.14, time * 0.5, "#1c232e");

    // Rohrleitung
    c.fillStyle = "#485466";
    c.fillRect(0, H * 0.135, W * 0.66, H * 0.165 - H * 0.135);
    c.fillStyle = "#5e6c80";
    c.fillRect(0, H * 0.137, W * 0.66, H * 0.145 - H * 0.137);
    c.fillStyle = "#363f4d";
    for (let i = 0; i < 3; i++) {
      const v = vents[i];
      roundRect(c, W * v - U * 0.02, H * 0.125, W * v + U * 0.02, H * 0.175, U * 0.008);
      c.fill();
    }
  }

  function drawGear(c, x, y, r, rot, color) {
    c.save();
    c.translate(x, y); c.rotate(rot * DEG * RAD); c.scale(r, r);
    c.fillStyle = color;
    fillGear(c);
    c.restore();
  }

  function drawSteam(c) {
    c.fillStyle = "#c8d2dc";
    for (let i = 0; i < S; i++) if (sLife[i] > 0) {
      c.globalAlpha = alpha255(sLife[i] * 70);
      circle(c, sX[i], sY[i], sSize[i]);
    }
    c.globalAlpha = 1;
  }

  function hazard(c, l, t, r, b) {
    c.save();
    c.beginPath();
    c.rect(l, t, r - l, b - t);
    c.clip();
    c.fillStyle = cHazard;
    c.fillRect(l, t, r - l, b - t);
    c.strokeStyle = cBlack;
    c.lineCap = "butt";
    const hgt = b - t;
    const sw = U * 0.028;
    c.lineWidth = sw;
    let x = l - hgt;
    while (x < r + hgt) {
      line(c, x, b, x + hgt, t);
      x += sw * 2;
    }
    c.restore();
  }

  function drawBelt(c) {
    // Beine
    c.fillStyle = cSteelDark;
    let lx = U * 0.12;
    while (lx < gateX - U * 0.05) {
      c.fillRect(lx - U * 0.018, beltY, U * 0.036, H - beltY);
      lx += U * 0.42;
    }
    // Rahmen mit Warnstreifen
    hazard(c, 0, beltY + U * 0.005, gateX, beltY + U * 0.045);
    c.fillStyle = cSteel;
    c.fillRect(0, beltY + U * 0.045, gateX, U * 0.015);
    // Bandfläche
    c.fillStyle = beltGrad;
    c.fillRect(0, beltTop, gateX, beltY + U * 0.005 - beltTop);
    // Lamellen
    c.strokeStyle = "#55606e"; c.lineWidth = U * 0.004;
    const sp = U * 0.06;
    let x = (beltOffset % sp) - sp;
    while (x < gateX) {
      if (x > 0) line(c, x, beltTop + U * 0.004, x, beltY);
      x += sp;
    }
    // Rollen
    const rr = U * 0.017;
    const ang = beltOffset / rr;
    const dx = Math.cos(ang) * rr * 0.8, dy = Math.sin(ang) * rr * 0.8;
    let rx = U * 0.04;
    c.strokeStyle = cSteelDark; c.lineWidth = U * 0.005;
    while (rx < gateX) {
      c.fillStyle = cSteelLight;
      circle(c, rx, beltY + U * 0.025, rr);
      line(c, rx - dx, beltY + U * 0.025 - dy, rx + dx, beltY + U * 0.025 + dy);
      rx += U * 0.14;
    }
  }

  function drawChutes(c) {
    c.strokeStyle = cSteelDark; c.lineWidth = U * 0.05;
    line(c, gateX, beltTop, binL, binCy[0] + binH * 0.1);
    line(c, gateX, beltY, binL, binCy[1] - binH * 0.1);
    line(c, gateX, beltY - U * 0.01, binL, binCy[2]);
    c.strokeStyle = cSteelLight; c.lineWidth = U * 0.008;
    line(c, gateX, beltTop - U * 0.02, binL, binCy[0] + binH * 0.1 - U * 0.02);
    line(c, gateX, beltY + U * 0.02, binL, binCy[1] - binH * 0.1 + U * 0.02);
    line(c, gateX, beltY - U * 0.03, binL, binCy[2] - U * 0.02);
  }

  function binColor(b) { return b === 0 ? mapTop : (b === 1 ? 1 - mapTop : 2); }

  function drawBins(c, time) {
    const warnBlink = swapWarn > 0 && (Math.trunc(time * 8) % 2 === 0);
    for (let b = 0; b < 3; b++) {
      const bump = binBump[b] > 0 ? binBump[b] * U * 0.012 : 0;
      const cy = binCy[b];
      const l = binL - bump, r = binR + bump;
      const t = cy - binH * 0.5 - bump, btm = cy + binH * 0.5;
      const col = binColor(b);
      // Innenleben (Füllstand)
      c.fillStyle = "#0c0f14";
      c.fillRect(l, t, r - l, btm - t);
      const fillH = binH * 0.55 * Math.min(1, binFill[b] / 20);
      if (fillH > 0) {
        c.fillStyle = colPartDark[col];
        const ft = t + binH * 0.25 + (binH * 0.55 - fillH);
        c.fillRect(l + U * 0.01, ft, r - l - U * 0.02, t + binH * 0.8 - ft);
      }
      // Front der Kiste (unterer Teil)
      c.fillStyle = cSteel;
      c.fillRect(l, t + binH * 0.35, r - l, btm - (t + binH * 0.35));
      hazard(c, l, btm - binH * 0.16, r, btm);
      // Farbschild
      c.fillStyle = warnBlink && b < 2 ? colPart[1 - col] : colPart[col];
      const rt = t + binH * 0.42, rb = btm - binH * 0.2;
      roundRect(c, l + U * 0.02, rt, r - U * 0.02, rb, U * 0.01);
      c.fill();
      // Symbol
      const ix = (l + r) * 0.5, iy = (rt + rb) * 0.5;
      if (b === 2) {
        c.save(); c.translate(ix, iy); c.rotate(time * 40 * RAD); c.scale(U * 0.028, U * 0.028);
        c.fillStyle = cBlack; fillStar(c); c.restore();
      } else {
        c.save(); c.translate(ix, iy); c.scale(U * 0.026, U * 0.026);
        c.fillStyle = colPartDark[warnBlink ? 1 - col : col];
        fillGear(c); c.restore();
      }
      // Nieten
      c.fillStyle = cSteelLight;
      circle(c, l + U * 0.012, t + binH * 0.38 + U * 0.008, U * 0.006);
      circle(c, r - U * 0.012, t + binH * 0.38 + U * 0.008, U * 0.006);
      // Rand
      c.strokeStyle = cSteelDark; c.lineWidth = U * 0.008;
      c.strokeRect(l, t, r - l, btm - t);
      if (swapAnim > 0 && b < 2) {
        c.strokeStyle = theme.accent; c.globalAlpha = alpha255(swapAnim * 255);
        c.lineWidth = U * 0.012;
        c.strokeRect(l - U * 0.01, t - U * 0.01, r - l + U * 0.02, btm - t + U * 0.02);
        c.globalAlpha = 1;
      }
    }
  }

  function drawGate(c, time) {
    // Pfosten
    c.fillStyle = cSteel;
    c.fillRect(gateX - U * 0.02, beltY, U * 0.04, H - beltY);
    hazard(c, gateX - U * 0.02, H * 0.9, gateX + U * 0.02, H);
    // Weichenklappe
    c.save();
    c.translate(gateX, beltTop);
    c.rotate(flap * DEG * RAD);
    c.fillStyle = cHazard;
    roundRect(c, -U * 0.012, -U * 0.012, U * 0.11, U * 0.012, U * 0.008);
    c.fill();
    c.restore();
    c.fillStyle = cSteelLight;
    circle(c, gateX, beltTop, U * 0.022);
    c.fillStyle = cSteelDark;
    circle(c, gateX, beltTop, U * 0.009);
    // Rundumleuchte
    const bx = gateX, by = beltTop - U * 0.09;
    c.fillStyle = cSteelDark;
    c.fillRect(bx - U * 0.006, by, U * 0.012, beltTop - U * 0.02 - by);
    const alarm = swapWarn > 0 || redFlash > 0;
    const sp = alarm ? 14 : 4;
    const glow = 0.5 + 0.5 * Math.sin(time * sp);
    c.fillStyle = alarm ? cRed : theme.accent;
    c.globalAlpha = alpha255(40 + 90 * glow);
    circle(c, bx, by, U * (0.035 + 0.02 * glow));
    c.globalAlpha = 1;
    circle(c, bx, by, U * 0.018);
    c.fillStyle = cWhite; c.globalAlpha = 180 / 255;
    circle(c, bx + Math.cos(time * sp) * U * 0.008, by - U * 0.004, U * 0.006);
    c.globalAlpha = 1;
  }

  function drawFrontMarker(c, time) {
    if (dying >= 0) return;
    const front = frontPart();
    if (front < 0) return;
    const x = pX[front], y = pY[front];
    const danger = clamp01((x - gateX * 0.6) / (gateX * 0.4));
    c.strokeStyle = pColor[front] === 2 ? colPart[2] : (danger > 0.7 && Math.trunc(time * 10) % 2 === 0 ? cRed : cWhite);
    c.globalAlpha = 200 / 255;
    c.lineWidth = U * 0.006;
    const r = partR * (1.35 + 0.08 * Math.sin(time * 10));
    // Eckklammern wie ein Scanner
    const l = x - r, t = y - r, rr = x + r, b = y + r, s = r * 0.4;
    line(c, l, t, l + s, t); line(c, l, t, l, t + s);
    line(c, rr, t, rr - s, t); line(c, rr, t, rr, t + s);
    line(c, l, b, l + s, b); line(c, l, b, l, b - s);
    line(c, rr, b, rr - s, b); line(c, rr, b, rr, b - s);
    c.globalAlpha = 1;
  }

  function drawPart(c, x, y, col, shape, rot, time) {
    const r = partR;
    c.save();
    c.translate(x, y);
    if (rot !== 0) c.rotate(rot * DEG * RAD);
    const main = colPart[col], dark = colPartDark[col], light = colPartLight[col];
    c.strokeStyle = dark; c.lineWidth = r * 0.14;
    if (col === 2) {
      // Goldener Energiekern
      const g = 0.5 + 0.5 * Math.sin(time * 8);
      c.fillStyle = main; c.globalAlpha = alpha255(50 + 60 * g);
      circle(c, 0, 0, r * (1.35 + 0.15 * g));
      c.globalAlpha = 1;
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = i * PI / 3;
        if (i === 0) c.moveTo(Math.cos(a) * r, Math.sin(a) * r); else c.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      c.closePath();
      c.fill(); c.stroke();
      c.save(); c.rotate(time * 120 * RAD); c.scale(r * 0.55, r * 0.55);
      c.fillStyle = light; fillStar(c);
      c.restore();
    } else if (shape === 0) {          // Kopf
      c.lineWidth = r * 0.1;
      line(c, 0, -r * 0.8, 0, -r * 1.25);
      c.fillStyle = cRed; circle(c, 0, -r * 1.25, r * 0.14);
      c.fillStyle = main; roundRect(c, -r, -r * 0.8, r, r * 0.85, r * 0.3); c.fill();
      c.lineWidth = r * 0.12; c.stroke();
      c.fillStyle = light; c.fillRect(-r * 0.75, -r * 0.62, r * 1.5, r * 0.14);
      c.fillStyle = cBlack; roundRect(c, -r * 0.72, -r * 0.32, r * 0.72, r * 0.22, r * 0.2); c.fill();
      c.fillStyle = cWhite;
      circle(c, -r * 0.35, -r * 0.05, r * 0.17);
      circle(c, r * 0.35, -r * 0.05, r * 0.17);
      c.fillStyle = dark;
      c.fillRect(-r * 0.45, r * 0.45, r * 0.9, r * 0.15);
    } else if (shape === 1) {          // Zahnrad
      c.save(); c.rotate(-x / r * DEG * 0.5 * RAD); c.scale(r * 1.05, r * 1.05);
      c.fillStyle = dark; fillGear(c);
      c.scale(0.86, 0.86);
      c.fillStyle = main; fillGear(c);
      c.restore();
      c.fillStyle = light; circle(c, -r * 0.3, -r * 0.3, r * 0.12);
    } else if (shape === 2) {          // Greifarm
      c.lineWidth = r * 0.16;
      line(c, r * 0.45, -r * 0.1, r * 1.0, -r * 0.55);
      line(c, r * 0.45, r * 0.1, r * 1.0, r * 0.55);
      c.fillStyle = main; roundRect(c, -r * 1.05, -r * 0.35, r * 0.55, r * 0.35, r * 0.35); c.fill();
      c.lineWidth = r * 0.12; c.stroke();
      c.fillStyle = dark; circle(c, -r * 0.25, 0, r * 0.2);
      c.fillStyle = light; c.fillRect(-r * 0.8, -r * 0.25, r * 1.1, r * 0.11);
    } else {                           // Rumpf
      c.fillStyle = main; roundRect(c, -r * 0.95, -r * 0.9, r * 0.95, r * 0.9, r * 0.15); c.fill();
      c.lineWidth = r * 0.12; c.stroke();
      c.fillStyle = light; c.fillRect(-r * 0.8, -r * 0.78, r * 1.6, r * 0.16);
      const blink = 0.5 + 0.5 * Math.sin(time * 6 + x);
      c.fillStyle = cBlack; circle(c, 0, 0, r * 0.38);
      c.fillStyle = theme.accent2; c.globalAlpha = alpha255(120 + 135 * blink);
      circle(c, 0, 0, r * 0.24); c.globalAlpha = 1;
      c.fillStyle = dark;
      circle(c, -r * 0.7, r * 0.68, r * 0.09);
      circle(c, r * 0.7, r * 0.68, r * 0.09);
    }
    c.restore();
  }

  // Schmalschrift des Originals (sans-serif-condensed) durch horizontales Stauchen nachbilden
  const COND = 0.86;
  function condText(c, str, x, y) {
    c.save(); c.translate(x, y); c.scale(COND, 1); c.fillText(str, 0, 0); c.restore();
  }
  let fontSmall = "", fontBig = "", fontU = 0;

  function drawPanel(c, time) {
    // Steuerpult unten links
    const px = W * 0.12, py = H * 0.84;
    roundRect(c, px - U * 0.11, py - U * 0.1, px + U * 0.52, py + U * 0.12, U * 0.02);
    c.fillStyle = "rgba(30,38,51,0.933)";
    c.fill();
    c.strokeStyle = cSteelLight; c.lineWidth = U * 0.005;
    c.stroke();

    // Tachometer (Bandgeschwindigkeit)
    const gr = U * 0.075;
    c.fillStyle = "#e8e2d0"; circle(c, px, py + U * 0.01, gr);
    c.strokeStyle = cSteelDark; c.lineWidth = U * 0.008;
    c.stroke();
    c.strokeStyle = cRed; c.lineWidth = U * 0.01; c.lineCap = "butt";
    c.beginPath(); c.arc(px, py + U * 0.01, gr * 0.8, -45 * RAD, 0); c.stroke();
    c.lineCap = "round";
    const inten = intensity();
    const a = (PI * (0.75 + 1.5 * inten)) + Math.sin(time * 30) * 0.03 * (0.3 + inten);
    c.strokeStyle = cBlack; c.lineWidth = U * 0.007;
    line(c, px, py + U * 0.01, px + Math.cos(a) * gr * 0.75, py + U * 0.01 + Math.sin(a) * gr * 0.75);
    c.fillStyle = cRed; circle(c, px, py + U * 0.01, U * 0.01);

    // Leben als Signallampen
    for (let i = 0; i < 3; i++) {
      const lx = px + U * 0.14 + i * U * 0.075;
      const ly = py - U * 0.035;
      c.fillStyle = cSteelDark; circle(c, lx, ly, U * 0.03);
      if (i < lives) {
        const pulse = lives === 1 ? 0.5 + 0.5 * Math.sin(time * 10) : 1;
        c.fillStyle = "#39ff6a"; c.globalAlpha = alpha255(100 + 155 * pulse);
        circle(c, lx, ly, U * 0.022); c.globalAlpha = 1;
        c.fillStyle = "#d8ffe0"; circle(c, lx - U * 0.007, ly - U * 0.007, U * 0.006);
      } else {
        c.fillStyle = "#4a1512"; circle(c, lx, ly, U * 0.022);
      }
    }
    // Combo-Anzeige
    if (fontU !== U) {
      fontU = U;
      fontSmall = "bold " + (U * 0.045) + "px sans-serif";
      fontBig = "bold " + (U * 0.06) + "px sans-serif";
    }
    c.textAlign = "left";
    c.font = fontSmall;
    c.fillStyle = "#8c99aa";
    c.fillText("COMBO", px + U * 0.11, py + U * 0.07, U * 0.137);   // auf die Breite der Schmalschrift begrenzt
    c.font = fontBig;
    c.fillStyle = combo >= 10 ? theme.accent : theme.text;
    condText(c, "×", px + U * 0.27, py + U * 0.075);
    condText(c, comboStr, px + U * 0.31, py + U * 0.075);
    c.textAlign = "center";
  }

  const game = {
    info: {
      id: 23, key: "robotfactory", title: "Robot Factory", inspiredBy: "Tapper (1983)",
      howToDe: "Wische oder tippe oben/unten, um jedes Teil in die Kiste seiner Farbe zu sortieren – Goldteile durchlaufen lassen.",
      howToEn: "Swipe or tap up/down to sort each part into the crate of its color – let gold parts pass."
    },
    theme: theme,
    portrait: false,
    song: {
      bpm: 116, bpmMax: 164, root: 45, scale: Scales.MINOR,
      progression: [0, 0, 5, 4, 0, 0, 3, 4],
      leadWave: Wave.PULSE12, bassWave: Wave.TRI, arpWave: Wave.PULSE25,
      drums: Drums.MARCH, bassStyle: BassStyle.ROOT8, swing: 0, density: 0.55,
      leadOctave: 1, echo: 0.08, vibrato: 0.1, seed: 23
    },
    sfx: [
      { wave: Wave.PULSE50, f0: 520, f1: 260, dur: 0.07, vol: 0.20, crush: 0.4 },                      // 0 Weiche klackt
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.12, vol: 0.20, arp: [0, 7, 12] },                 // 1 richtig einsortiert
      { wave: Wave.PULSE25, f0: 880, f1: 880, dur: 0.32, vol: 0.26, arp: [0, 4, 7, 12, 16, 19] },      // 2 Goldteil
      { wave: Wave.NOISE, f0: 3200, f1: 250, dur: 0.38, vol: 0.32, noise: 1, crush: 0.5 },             // 3 Funken / Fehler
      { wave: Wave.PULSE12, f0: 440, f1: 440, dur: 0.28, vol: 0.24, arp: [0, 5, 7, 12, 17] },          // 4 Combo
      { wave: Wave.SAW, f0: 720, f1: 480, dur: 0.45, vol: 0.18, vibrato: 0.9 },                        // 5 Umstell-Alarm
      { wave: Wave.NOISE, f0: 7000, f1: 3500, dur: 0.25, vol: 0.12, noise: 1 },                        // 6 Dampfzischen
      { wave: Wave.SAW, f0: 380, f1: 50, dur: 0.95, vol: 0.32, noise: 0.3, crush: 0.6 }                // 7 Band steht – Ende
    ],
    host: null,
    reset: reset, update: update, render: render,
    touchDown: touchDown, touchMove: touchMove, touchUp: touchUp,
    intensity: intensity,
    debug() {
      const f = frontPart();
      return {
        front: f, x: f >= 0 ? pX[f] : 0, color: f >= 0 ? pColor[f] : -1, gateX: gateX, beltY: beltY,
        mapTop: mapTop, lives: lives, combo: combo, swapWarn: swapWarn, speed: beltSpeed, elapsed: elapsed, dying: dying
      };
    }
  };
  Arcade.register(game);
})();
