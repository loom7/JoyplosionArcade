"use strict";
(function () {
  // Happy Future – Spuren-Überquerung im Stil von Frogger/Crossy Road (1:1 nach games/HappyFuture.kt).
  const PARK = 0, ROAD = 1, SKY = 2, RAIL = 3;
  const ROWS = 7, RING = 64, MAXC = 160;
  const PI2 = Math.PI * 2, HALF_PI = Math.PI / 2;

  const cType = new Int32Array(RING), cDir = new Int32Array(RING), cSpeed = new Float64Array(RING);
  const cMask = new Int32Array(RING), cNext = new Float64Array(RING), cCoin = new Int32Array(RING);
  const cGapMin = new Float64Array(RING), cGapVar = new Float64Array(RING);
  const cLenMin = new Float64Array(RING), cLenVar = new Float64Array(RING);
  const cWarned = new Uint8Array(RING);
  let genCol = 0, runType = 0, runLeft = 0, lastType = 0, lastFree = 0x7F;

  // ---- Fahrzeuge / Plattformen / Züge ----
  const oOn = new Uint8Array(MAXC), oCol = new Int32Array(MAXC), oY = new Float64Array(MAXC);
  const oLen = new Float64Array(MAXC), oColor = new Int32Array(MAXC);
  const carColors = ["#ff9ec7", "#ffc48a", "#b9a6ff", "#7fd6ff", "#ffe27a", "#7ff0c8"];

  // ---- Spieler ----
  let pCol = 0, pFromCol = 0, pY = 0;
  let hopT = 1, fromY = 0, toY = 0;
  let faceX = 1, faceY = 0;
  let maxCol = 0, startCol = 0;
  let queued = 0; // 0 nichts, 1 vor, 2 hoch, 3 runter, 4 zurück
  let dead = false, bumpT = 0;

  // ---- Kamera ----
  let camX = 0, diff = 0, edgeWarn = 0;
  // ---- Geometrie ----
  let cs = 1, top = 0;
  // ---- Touch ----
  let tId = -1, tX = 0, tY = 0, tUsed = false;
  // ---- Zeichnen (Verläufe einmalig) ----
  let gradCtx = null, gradH = 0, skyGrad = null, curtainGrad = null;

  let host = null;

  const idx = c => ((c % RING) + RING) % RING;
  const rowY = row => top + (row + 0.5) * cs;
  const rowOf = y => Math.max(0, Math.min(ROWS - 1, Math.floor((y - top) / cs)));
  const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;

  function reset() {
    const h = host.h, w = host.w;
    top = h * 0.12; cs = (h - top) / ROWS;
    gradCtx = null;
    oOn.fill(0);
    runType = PARK; runLeft = 0; lastType = PARK; lastFree = 0x7F;
    diff = 0; dead = false; queued = 0; tId = -1; bumpT = 0; edgeWarn = 0;
    startCol = 8;
    genCol = startCol - 12;
    pCol = startCol; pFromCol = startCol; maxCol = startCol;
    pY = rowY(3); hopT = 1; faceX = 1; faceY = 0; fromY = pY; toY = pY;
    camX = (startCol + 0.5) * cs - w * 0.3;
    ensureGen();
    cMask[idx(startCol)] = 0; cCoin[idx(startCol)] = -1;
  }

  // ------------------------------------------------------------------ Generierung
  function ensureGen() {
    const need = Math.floor((camX + host.w) / cs) + 3;
    while (genCol <= need) { genColumn(genCol); genCol++; }
  }

  function genColumn(c) {
    const i = idx(c), rnd = host.rnd;
    // alte Objekte dieser Ringposition entfernen
    for (let k = 0; k < MAXC; k++) if (oOn[k] && idx(oCol[k]) === i) oOn[k] = 0;
    cWarned[i] = 0; cCoin[i] = -1; cMask[i] = 0;
    if (c <= startCol + 3) { runType = PARK; runLeft = 0; }
    else if (runLeft <= 0) {
      if (lastType !== PARK && rnd.nextFloat() < 0.7) { runType = PARK; runLeft = 1 + (rnd.nextFloat() < 0.35 - diff * 0.2 ? 1 : 0); }
      else {
        const roll = rnd.nextFloat();
        if (roll < 0.45) { runType = ROAD; runLeft = 1 + rnd.nextInt(2 + Math.trunc(diff * 2.5)); }
        else if (roll < 0.75) { runType = SKY; runLeft = 1 + rnd.nextInt(2 + Math.trunc(diff * 1.5)); }
        else if (roll < 0.9) { runType = RAIL; runLeft = 1; }
        else { runType = PARK; runLeft = 1; }
      }
    }
    runLeft--;
    const t = runType;
    cType[i] = t;
    const prevDir = cDir[idx(c - 1)];
    cDir[i] = (lastType === t && rnd.nextFloat() < 0.75) ? -prevDir : (rnd.nextBoolean() ? 1 : -1);
    if (t === PARK) {
      let m = 0;
      if (c > startCol + 1) {
        const maxTrees = lastType === SKY ? 1 : 1 + Math.trunc(diff * 2.5);
        const n = rnd.nextInt(maxTrees + 1);
        for (let k = 0; k < n; k++) m = m | (1 << rnd.nextInt(ROWS));
        // mindestens eine freie Verbindung zur Vorspalte sicherstellen
        let guard = 0;
        while ((lastFree & ~m & 0x7F) === 0 && guard < 10) { m = m & ~(1 << rnd.nextInt(ROWS)); guard++; }
        if ((lastFree & ~m & 0x7F) === 0) m = 0;
      }
      cMask[i] = m;
      if (c > startCol + 2 && rnd.nextFloat() < 0.3) {
        const row = rnd.nextInt(ROWS); if ((m & (1 << row)) === 0) cCoin[i] = row;
      }
      lastFree = ~m & 0x7F;
    } else if (t === ROAD) {
      cSpeed[i] = cs * (1.5 + rnd.nextFloat() * 1.3 + diff * 2.6);
      cGapMin[i] = cs * (2.4 - diff * 0.8); cGapVar[i] = cs * (3.2 - diff * 1.2);
      cLenMin[i] = cs * 0.95; cLenVar[i] = cs * 0.55;
      prefill(c); lastFree = 0x7F;
    } else if (t === SKY) {
      cSpeed[i] = cs * (0.9 + rnd.nextFloat() * 0.8 + diff * 1.3);
      cGapMin[i] = cs * (0.7 + diff * 0.5); cGapVar[i] = cs * (0.9 + diff * 0.5);
      cLenMin[i] = cs * (2.3 - diff * 0.8); cLenVar[i] = cs * 0.9;
      prefill(c); lastFree = 0x7F;
    } else { // RAIL
      cSpeed[i] = cs * 24;
      cNext[i] = 1.5 + rnd.nextFloat() * (3.2 - diff * 1.4);
      lastFree = 0x7F;
    }
    lastType = t;
  }

  function spawnObj(c, y, len, color) {
    for (let k = 0; k < MAXC; k++) if (!oOn[k]) {
      oOn[k] = 1; oCol[k] = c; oY[k] = y; oLen[k] = len; oColor[k] = color; return true;
    }
    return false;
  }

  const topFromS = (i, s, len) => cDir[i] > 0 ? -len + s : host.h - s;

  function prefill(c) {
    const i = idx(c), rnd = host.rnd;
    let s = rnd.nextFloat() * cGapMin[i];
    const s0 = s;
    let firstStep = 0;
    while (s < host.h + cs * 3) {
      const len = cLenMin[i] + rnd.nextFloat() * cLenVar[i];
      const gap = cGapMin[i] + rnd.nextFloat() * cGapVar[i];
      spawnObj(c, topFromS(i, s, len), len, rnd.nextInt(carColors.length));
      if (firstStep === 0) firstStep = len + gap;
      s += len + gap;
    }
    cNext[i] = firstStep - s0;
  }

  // ------------------------------------------------------------------ Update
  function update(dt) {
    if (dead) return;
    const w = host.w, h = host.h;
    diff = clamp01((maxCol - startCol) / 160);
    if (bumpT > 0) bumpT -= dt;

    // Kamera: Nachziehen zum Spieler + stetiges Nachrücken
    const px = playerX();
    const target = px - w * 0.4;
    if (camX < target) camX += (target - camX) * Math.min(dt * 3, 1);
    if (host.time > 1.8) camX += cs * (0.28 + diff * 0.75) * dt;
    ensureGen();

    const leftCol = Math.floor(camX / cs) - 2;
    const rightCol = genCol - 1;

    // Spalten-Logik: Spawns und Bahn-Timer
    for (let c = leftCol; c <= rightCol; c++) {
      const i = idx(c), type = cType[i];
      if (type === ROAD || type === SKY) {
        cNext[i] -= cSpeed[i] * dt;
        if (cNext[i] <= 0) {
          const len = cLenMin[i] + host.rnd.nextFloat() * cLenVar[i];
          const gap = cGapMin[i] + host.rnd.nextFloat() * cGapVar[i];
          spawnObj(c, topFromS(i, -cNext[i], len), len, host.rnd.nextInt(carColors.length));
          cNext[i] += len + gap;
        }
      } else if (type === RAIL) {
        cNext[i] -= dt;
        if (cNext[i] < 1.1 && !cWarned[i]) {
          cWarned[i] = 1;
          if (Math.abs(c - pCol) <= 3) host.sfx(6);
        }
        if (cNext[i] <= 0) {
          const len = cs * 8;
          spawnObj(c, cDir[i] > 0 ? -len : h, len, 0);
          cNext[i] = 2.2 + host.rnd.nextFloat() * (3.5 - diff * 1.6);
          cWarned[i] = 0;
        }
      }
    }

    // Objekte bewegen
    for (let k = 0; k < MAXC; k++) if (oOn[k]) {
      const i = idx(oCol[k]);
      if (oCol[k] < leftCol || oCol[k] > rightCol + 2) { oOn[k] = 0; continue; }
      oY[k] += cDir[i] * cSpeed[i] * dt;
      if (cDir[i] > 0 && oY[k] > h + cs) oOn[k] = 0;
      else if (cDir[i] < 0 && oY[k] + oLen[k] < -cs) oOn[k] = 0;
    }

    // Spieler-Hüpfer
    if (hopT < 1) {
      if (cType[idx(pCol)] === SKY && pFromCol === pCol) {
        const v = cDir[idx(pCol)] * cSpeed[idx(pCol)] * dt; fromY += v; toY += v;
      }
      hopT = Math.min(hopT + dt / 0.11, 1);
      pY = fromY + (toY - fromY) * hopT;
      if (hopT >= 1) { land(); if (dead) return; }
    } else {
      if (queued !== 0) { const q = queued; queued = 0; tryMove(q); }
      if (hopT >= 1 && cType[idx(pCol)] === SKY) {
        const pk = platformAt(pCol, pY);
        if (pk < 0) { die(true); return; }
        pY += cDir[idx(pCol)] * cSpeed[idx(pCol)] * dt;
        if (pY < top + cs * 0.15 || pY > h - cs * 0.15) { die(true); return; }
      }
    }

    // Kollision mit Autos / Zügen
    const colNow = hopT < 0.5 ? pFromCol : pCol;
    const ti = idx(colNow);
    if (cType[ti] === ROAD || cType[ti] === RAIL) {
      const half = cs * 0.3;
      for (let k = 0; k < MAXC; k++) if (oOn[k] && oCol[k] === colNow) {
        if (pY + half > oY[k] + cs * 0.08 && pY - half < oY[k] + oLen[k] - cs * 0.08) { die(false); return; }
      }
    }

    // Vorhang
    const sx = playerX() - camX;
    edgeWarn = clamp01((cs * 2.5 - sx) / (cs * 2));
    if (sx < cs * 0.45) {
      host.sfx(7); host.shake(0.7); host.burst(playerX() - camX, pY, "#ff9ec7", 36);
      dead = true; host.gameOver(); return;
    }
  }

  function playerX() {
    const a = (pFromCol + 0.5) * cs, b = (pCol + 0.5) * cs;
    return hopT >= 1 ? b : a + (b - a) * hopT;
  }

  function platformAt(c, y) {
    for (let k = 0; k < MAXC; k++) if (oOn[k] && oCol[k] === c && y >= oY[k] - cs * 0.12 && y <= oY[k] + oLen[k] + cs * 0.12) return k;
    return -1;
  }

  function isBlocked(c, row) {
    const i = idx(c); return cType[i] === PARK && (cMask[i] & (1 << row)) !== 0;
  }

  function tryMove(dir) {
    if (dead) return;
    if (hopT < 1) { queued = dir; return; }
    const curSky = cType[idx(pCol)] === SKY;
    let nc = pCol, ny = pY;
    if (dir === 1 || dir === 4) {
      nc = dir === 1 ? pCol + 1 : pCol - 1;
      if (nc >= genCol) return;
      const tSky = cType[idx(nc)] === SKY;
      ny = tSky && curSky ? pY : rowY(rowOf(pY));
      if (!tSky && isBlocked(nc, rowOf(ny))) { bump(); return; }
      faceX = dir === 1 ? 1 : -1; faceY = 0;
    } else if (dir === 2 || dir === 3) {
      const d = dir === 2 ? -1 : 1;
      if (curSky) {
        ny = pY + d * cs;
        if (ny < top + cs * 0.3 || ny > host.h - cs * 0.3) { bump(); return; }
      } else {
        const row = rowOf(pY) + d;
        if (row < 0 || row >= ROWS || isBlocked(pCol, row)) { bump(); return; }
        ny = rowY(row);
      }
      faceX = 0; faceY = d;
    }
    pFromCol = pCol; pCol = nc;
    fromY = pY; toY = ny; hopT = 0;
    host.sfx(0);
    if (nc > maxCol) {
      maxCol = nc; host.addScore(1);
      const sc = maxCol - startCol;
      if (sc % 25 === 0) {
        host.sfx(4); host.popup((nc + 0.5) * cs - camX, ny - cs, sc + "!", game.theme.accent2);
        host.burst((nc + 0.5) * cs - camX, ny, game.theme.accent, 30);
      }
    }
  }

  function bump() { bumpT = 0.15; host.sfx(5); }

  function land() {
    pY = toY; pFromCol = pCol;
    const i = idx(pCol);
    if (cType[i] === SKY) {
      if (platformAt(pCol, pY) < 0) { die(true); return; }
    } else if (cType[i] === PARK && cCoin[i] >= 0 && cCoin[i] === rowOf(pY)) {
      cCoin[i] = -1; host.addScore(3); host.sfx(1);
      const x = (pCol + 0.5) * cs - camX;
      host.popup(x, pY - cs * 0.6, "+3", game.theme.accent);
      host.burst(x, pY, "#ffe27a", 18);
    }
  }

  function die(fall) {
    if (dead) return;
    dead = true;
    const x = playerX() - camX;
    if (fall) { host.sfx(3); host.burst(x, pY, "#7fd6ff", 30); host.shake(0.4); }
    else { host.sfx(2); host.burst(x, pY, "#ff7eb6", 40); host.burst(x, pY, "#ffffff", 16); host.shake(0.9); }
    host.gameOver();
  }

  // ------------------------------------------------------------------ Touch
  function touchDown(id, x, y) {
    if (tId !== -1) return;
    tId = id; tX = x; tY = y; tUsed = false;
  }

  function touchMove(id, x, y) {
    if (id !== tId || tUsed) return;
    const dy = y - tY, dx = x - tX, th = host.u * 0.06;
    if (Math.abs(dy) > th && Math.abs(dy) > Math.abs(dx)) { tUsed = true; tryMove(dy < 0 ? 2 : 3); }
  }

  function touchUp(id, x, y) {
    if (id !== tId) return;
    tId = -1;
    if (tUsed) return;
    const dy = y - tY, dx = x - tX, th = host.u * 0.06;
    if (Math.abs(dy) > th && Math.abs(dy) > Math.abs(dx)) tryMove(dy < 0 ? 2 : 3);
    else if (dx < -th && Math.abs(dx) > Math.abs(dy)) tryMove(4);
    else tryMove(1);
  }

  // ------------------------------------------------------------------ Zeichen-Helfer (Android-Canvas-Entsprechungen)
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, PI2); c.fill(); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, Math.abs(r - l) / 2, Math.abs(b - t) / 2, 0, 0, PI2); c.fill(); }
  function rect(c, l, t, r, b) { if (r > l && b > t) c.fillRect(l, t, r - l, b - t); }
  // drawRoundRect mit elliptischen Ecken; Radien wie bei Android auf die halbe Kante begrenzt
  function roundRect(c, l, t, r, b, rx, ry) {
    rx = Math.min(rx, (r - l) / 2); ry = Math.min(ry, (b - t) / 2);
    c.beginPath();
    c.moveTo(l + rx, t); c.lineTo(r - rx, t);
    c.ellipse(r - rx, t + ry, rx, ry, 0, -HALF_PI, 0);
    c.lineTo(r, b - ry);
    c.ellipse(r - rx, b - ry, rx, ry, 0, 0, HALF_PI);
    c.lineTo(l + rx, b);
    c.ellipse(l + rx, b - ry, rx, ry, 0, HALF_PI, Math.PI);
    c.lineTo(l, t + ry);
    c.ellipse(l + rx, t + ry, rx, ry, 0, Math.PI, Math.PI + HALF_PI);
    c.closePath(); c.fill();
  }

  function makeGradients(c, h) {
    gradCtx = c; gradH = h;
    skyGrad = c.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0, "#bdebff"); skyGrad.addColorStop(0.6, "#8fd3f5"); skyGrad.addColorStop(1, "#d9c8ff");
    curtainGrad = c.createLinearGradient(0, 0, cs * 1.8, 0);
    curtainGrad.addColorStop(0, "rgba(255,194,226," + (0xF0 / 255) + ")");
    curtainGrad.addColorStop(0.45, "rgba(255,217,236," + (0xA0 / 255) + ")");
    curtainGrad.addColorStop(1, "rgba(255,255,255,0)");
  }

  // ------------------------------------------------------------------ Render
  function render(c) {
    const w = host.w, h = host.h, t = host.time;
    if (gradCtx !== c || gradH !== h) makeGradients(c, h);
    c.globalAlpha = 1;
    c.fillStyle = "#e6faf6"; c.fillRect(0, 0, w, h);
    const c0 = Math.floor(camX / cs) - 1;
    const c1 = c0 + Math.trunc(w / cs) + 3;
    for (let col = c0; col <= c1; col++) {
      if (col >= genCol) break;
      const x0 = col * cs - camX, x1 = x0 + cs, i = idx(col);
      switch (cType[i]) {
        case PARK: drawPark(c, col, i, x0, x1, t); break;
        case ROAD: drawRoad(c, col, i, x0, x1, t); break;
        case SKY: drawSky(c, col, i, x0, x1, t); break;
        default: drawRail(c, col, i, x0, x1, t);
      }
    }
    // Objekte
    for (let k = 0; k < MAXC; k++) if (oOn[k]) {
      const i = idx(oCol[k]), x0 = oCol[k] * cs - camX;
      if (x0 > w + cs || x0 < -2 * cs) continue;
      switch (cType[i]) {
        case ROAD: drawCar(c, x0, oY[k], oLen[k], carColors[oColor[k]], cDir[i]); break;
        case SKY: drawPlatform(c, x0, oY[k], oLen[k], cDir[i], t); break;
        case RAIL: drawTrain(c, x0, oY[k], oLen[k], cDir[i]); break;
      }
    }
    drawPlayer(c, t);
    // Kopfbereich weich abdecken
    c.fillStyle = "rgba(255,255,255,0.4)"; c.fillRect(0, 0, w, top * 0.9);
    // Vorhang
    drawCurtain(c, t);
  }

  function drawPark(c, col, i, x0, x1, t) {
    c.fillStyle = (col & 1) === 0 ? "#c9f5df" : "#beefd5";
    rect(c, x0, 0, x1, host.h);
    // Wegplatten und Blümchen
    for (let row = 0; row < ROWS; row++) {
      const cy = rowY(row), hsh = (col * 73 + row * 31) & 15;
      if (hsh < 3) {
        c.fillStyle = "#ffffff"; circle(c, x0 + cs * (0.25 + hsh * 0.2), cy + cs * 0.3, cs * 0.05);
        c.fillStyle = hsh === 1 ? "#ff9ec7" : "#ffe27a";
        circle(c, x0 + cs * (0.25 + hsh * 0.2), cy + cs * 0.3, cs * 0.028);
      } else if (hsh === 7) {
        c.fillStyle = "rgba(255,255,255,0.251)";
        roundRect(c, x0 + cs * 0.15, cy - cs * 0.2, x1 - cs * 0.15, cy + cs * 0.2, cs * 0.1, cs * 0.1);
      }
      if ((cMask[i] & (1 << row)) !== 0) drawSolarTree(c, (x0 + x1) * 0.5, cy, t, col + row);
    }
    // Energiekugel
    if (cCoin[i] >= 0) {
      const cx = (x0 + x1) * 0.5, cy = rowY(cCoin[i]) + Math.sin(t * 4 + col) * cs * 0.06;
      const pulse = 0.5 + 0.5 * Math.sin(t * 6 + col);
      c.fillStyle = "rgba(255,226,122,0.333)"; circle(c, cx, cy, cs * (0.26 + pulse * 0.06));
      c.fillStyle = "#ffd24a"; circle(c, cx, cy, cs * 0.16);
      c.fillStyle = "#fff6c8"; circle(c, cx - cs * 0.05, cy - cs * 0.05, cs * 0.06);
    }
  }

  function drawSolarTree(c, cx, cy, t, seed) {
    c.fillStyle = "rgba(34,48,90,0.165)"; oval(c, cx - cs * 0.36, cy + cs * 0.12, cx + cs * 0.4, cy + cs * 0.42);
    c.fillStyle = "#ffffff"; roundRect(c, cx - cs * 0.05, cy, cx + cs * 0.05, cy + cs * 0.32, cs * 0.03, cs * 0.03);
    c.fillStyle = "#3fd1c7"; circle(c, cx, cy - cs * 0.05, cs * 0.36);
    c.fillStyle = "#7fe8de"; circle(c, cx - cs * 0.06, cy - cs * 0.1, cs * 0.26);
    // Solarpaneele im Kreis
    for (let k = 0; k < 6; k++) {
      const a = k * 1.0472 + seed * 0.3;
      const px = cx + Math.cos(a) * cs * 0.22, py = cy - cs * 0.05 + Math.sin(a) * cs * 0.22;
      c.fillStyle = "#4a6fe3";
      roundRect(c, px - cs * 0.065, py - cs * 0.065, px + cs * 0.065, py + cs * 0.065, cs * 0.02, cs * 0.02);
      const glint = 0.5 + 0.5 * Math.sin(t * 2.5 + k + seed);
      c.fillStyle = "#ffffff"; c.globalAlpha = (Math.trunc(glint * 200) + 30) / 255;
      rect(c, px - cs * 0.045, py - cs * 0.045, px - cs * 0.005, py - cs * 0.025);
      c.globalAlpha = 1;
    }
    c.fillStyle = "#fff1a6"; circle(c, cx, cy - cs * 0.05, cs * 0.07);
  }

  function drawRoad(c, col, i, x0, x1, t) {
    const h = host.h;
    c.fillStyle = "#dcd6f7"; rect(c, x0, 0, x1, h);
    c.fillStyle = "#cfc8f2"; rect(c, x0, 0, x0 + cs * 0.06, h);
    // gestrichelte Trennlinie zur nächsten Straße
    if (cType[idx(col + 1)] === ROAD) {
      c.fillStyle = "rgba(255,255,255,0.8)";
      let y = -((t * cs * 0.3) % (cs * 0.6));
      while (y < h) { rect(c, x1 - cs * 0.025, y, x1 + cs * 0.025, y + cs * 0.3); y += cs * 0.6; }
    } else { c.fillStyle = "#ffffff"; rect(c, x1 - cs * 0.04, 0, x1, h); }
    if (cType[idx(col - 1)] !== ROAD) { c.fillStyle = "#ffffff"; rect(c, x0, 0, x0 + cs * 0.04, h); }
    // Richtungs-Pfeile
    c.strokeStyle = "rgba(156,140,240,0.333)"; c.lineWidth = cs * 0.05; c.lineCap = "round"; c.lineJoin = "miter";
    const d = cDir[i], cx = (x0 + x1) * 0.5;
    const off = (t * cSpeed[i] * 0.4) % (cs * 2);
    let y = top - cs * 2 + (d > 0 ? off : cs * 2 - off);
    while (y < h + cs) {
      c.beginPath();
      c.moveTo(cx - cs * 0.15, y - d * cs * 0.08); c.lineTo(cx, y + d * cs * 0.08); c.lineTo(cx + cs * 0.15, y - d * cs * 0.08);
      c.stroke();
      y += cs * 2;
    }
  }

  function drawSky(c, col, i, x0, x1, t) {
    const h = host.h;
    c.fillStyle = skyGrad; rect(c, x0, 0, x1, h);
    // ferne Stadt tief unten (Parallax-Punkte)
    for (let k = 0; k < 5; k++) {
      const hs = (col * 37 + k * 53) & 63;
      const bx = x0 + cs * ((hs & 7) / 8) + cs * 0.05;
      const by = ((hs * 0.13 + t * 0.02 * (1 + (k & 1))) % 1) * h;
      c.fillStyle = (k & 1) === 0 ? "rgba(255,255,255,0.333)" : "rgba(166,240,232,0.251)";
      rect(c, bx, by, bx + cs * 0.1, by + cs * (0.12 + (hs & 3) * 0.05));
    }
    // Wölkchen
    const cyc = ((col * 0.37 + t * 0.03) % 1) * (h + cs * 2) - cs;
    c.fillStyle = "rgba(255,255,255,0.6)";
    oval(c, x0 + cs * 0.1, cyc, x0 + cs * 0.7, cyc + cs * 0.25);
    oval(c, x0 + cs * 0.35, cyc - cs * 0.08, x0 + cs * 0.9, cyc + cs * 0.2);
    // leuchtende Führungsschienen
    const glow = 0.6 + 0.4 * Math.sin(t * 3 + col);
    c.fillStyle = "#5ff2e6"; c.globalAlpha = Math.trunc(glow * 160) / 255;
    rect(c, x0, 0, x0 + cs * 0.03, h); rect(c, x1 - cs * 0.03, 0, x1, h);
    c.globalAlpha = 1;
  }

  function drawRail(c, col, i, x0, x1, t) {
    const h = host.h;
    c.fillStyle = "#eff2f8"; rect(c, x0, 0, x1, h);
    c.fillStyle = "#d8deea";
    let y = 0;
    while (y < h) { rect(c, x0 + cs * 0.12, y, x1 - cs * 0.12, y + cs * 0.06); y += cs * 0.25; }
    c.fillStyle = "#9aa6c2";
    rect(c, x0 + cs * 0.22, 0, x0 + cs * 0.27, h); rect(c, x1 - cs * 0.27, 0, x1 - cs * 0.22, h);
    c.fillStyle = "#5ff2e6"; rect(c, x0 + cs * 0.47, 0, x0 + cs * 0.53, h);
    // Warnung
    const warn = cNext[i] < 1.1;
    const ly = top + cs * 0.2, lx = (x0 + x1) * 0.5;
    c.fillStyle = "#22305a"; roundRect(c, lx - cs * 0.2, ly - cs * 0.14, lx + cs * 0.2, ly + cs * 0.14, cs * 0.1, cs * 0.1);
    const on = warn && (Math.trunc(t * 8) & 1) === 0;
    c.fillStyle = on ? "#ff5c8a" : "#55607e"; circle(c, lx - cs * 0.09, ly, cs * 0.07);
    c.fillStyle = warn && !on ? "#ff5c8a" : "#55607e"; circle(c, lx + cs * 0.09, ly, cs * 0.07);
    if (warn) { c.fillStyle = on ? "rgba(255,92,138,0.251)" : "rgba(255,92,138,0.094)"; rect(c, x0, top, x1, h); }
  }

  function drawCar(c, x0, y, len, color, dir) {
    const cx = x0 + cs * 0.5, hw = cs * 0.34;
    c.fillStyle = "rgba(34,48,90,0.188)"; roundRect(c, cx - hw + cs * 0.06, y + cs * 0.1, cx + hw + cs * 0.06, y + len + cs * 0.1, hw, hw * 0.9);
    c.fillStyle = "rgba(95,242,230,0.4)"; roundRect(c, cx - hw - cs * 0.04, y - cs * 0.02, cx + hw + cs * 0.04, y + len + cs * 0.02, hw, hw);
    c.fillStyle = color; roundRect(c, cx - hw, y, cx + hw, y + len, hw * 0.9, hw * 0.8);
    c.fillStyle = "rgba(255,255,255,0.314)"; roundRect(c, cx - hw * 0.7, y + cs * 0.05, cx - hw * 0.2, y + len - cs * 0.05, hw * 0.3, hw * 0.3);
    // Glaskuppel vorn
    const fy = dir > 0 ? y + len - cs * 0.3 : y + cs * 0.3;
    c.fillStyle = "#22305a"; circle(c, cx, fy, hw * 0.62);
    c.fillStyle = "#9be8f5"; circle(c, cx - hw * 0.15, fy - hw * 0.15, hw * 0.22);
    // Scheinwerfer
    const hy = dir > 0 ? y + len : y;
    c.fillStyle = "rgba(255,246,200,0.4)"; circle(c, cx, hy + dir * cs * 0.12, cs * 0.18);
    c.fillStyle = "#ffffff"; circle(c, cx - hw * 0.55, hy - dir * cs * 0.04, cs * 0.04); circle(c, cx + hw * 0.55, hy - dir * cs * 0.04, cs * 0.04);
    // Rücklicht
    const ty = dir > 0 ? y + cs * 0.04 : y + len - cs * 0.04;
    c.fillStyle = "#ff7eb6"; rect(c, cx - hw * 0.5, ty - cs * 0.02, cx + hw * 0.5, ty + cs * 0.02);
  }

  function drawPlatform(c, x0, y, len, dir, t) {
    const cx = x0 + cs * 0.5, hw = cs * 0.42;
    c.fillStyle = "rgba(34,48,90,0.188)"; roundRect(c, cx - hw + cs * 0.08, y + cs * 0.14, cx + hw + cs * 0.08, y + len + cs * 0.14, cs * 0.12, cs * 0.12);
    c.fillStyle = "#5ff2e6"; roundRect(c, cx - hw, y, cx + hw, y + len, cs * 0.14, cs * 0.14);
    c.fillStyle = "#f7fcff"; roundRect(c, cx - hw + cs * 0.05, y + cs * 0.05, cx + hw - cs * 0.05, y + len - cs * 0.05, cs * 0.1, cs * 0.1);
    // laufende Bandstreifen
    c.fillStyle = "#d5eef7";
    const step = cs * 0.22;
    let sy = y + cs * 0.08 + ((t * (dir * cs * 0.6)) % step + step) % step;
    while (sy < y + len - cs * 0.1) { rect(c, cx - hw + cs * 0.1, sy, cx + hw - cs * 0.1, sy + cs * 0.04); sy += step; }
    // Lichter an den Enden
    const blink = 0.5 + 0.5 * Math.sin(t * 6 + y * 0.01);
    c.fillStyle = "#ff7eb6"; c.globalAlpha = (Math.trunc(blink * 200) + 55) / 255;
    circle(c, cx, y + cs * 0.07, cs * 0.04); circle(c, cx, y + len - cs * 0.07, cs * 0.04);
    c.globalAlpha = 1;
  }

  function drawTrain(c, x0, y, len, dir) {
    const cx = x0 + cs * 0.5, hw = cs * 0.4;
    c.fillStyle = "rgba(34,48,90,0.188)"; roundRect(c, cx - hw + cs * 0.08, y + cs * 0.1, cx + hw + cs * 0.08, y + len + cs * 0.1, hw, hw);
    c.fillStyle = "#ffffff"; roundRect(c, cx - hw, y, cx + hw, y + len, hw, hw * 1.6);
    c.fillStyle = "#19bfb0"; rect(c, cx - hw * 0.15, y + cs * 0.3, cx + hw * 0.15, y + len - cs * 0.3);
    c.fillStyle = "#9be8f5";
    let wy = y + cs * 0.5;
    while (wy < y + len - cs * 0.6) {
      rect(c, cx - hw * 0.75, wy, cx - hw * 0.35, wy + cs * 0.3); rect(c, cx + hw * 0.35, wy, cx + hw * 0.75, wy + cs * 0.3);
      wy += cs * 0.5;
    }
    const ny = dir > 0 ? y + len - cs * 0.25 : y + cs * 0.25;
    c.fillStyle = "#ff7eb6"; circle(c, cx, ny, hw * 0.45);
  }

  function drawPlayer(c, t) {
    if (dead) return;
    const x = playerX() - camX;
    const arc = Math.sin(hopT * Math.PI) * cs * 0.18;
    const squash = hopT < 1 ? 1 + 0.12 * Math.sin(hopT * Math.PI) : 1 + 0.03 * Math.sin(t * 5);
    const bx = bumpT > 0 ? Math.sin(bumpT * 80) * cs * 0.04 : 0;
    const cx = x + bx, cy = pY - arc;
    const rad = cs * 0.3;
    // Schwebeschatten + Düsenlicht
    c.fillStyle = "rgba(34,48,90,0.2)"; oval(c, x - rad * (1 - arc / cs), pY + rad * 0.6, x + rad * (1 - arc / cs), pY + rad * 1.0);
    c.fillStyle = "rgba(95,242,230,0.533)"; oval(c, cx - rad * 0.5, cy + rad * 0.75, cx + rad * 0.5, cy + rad * 1.0);
    // Antenne
    c.strokeStyle = "#9aa6c2"; c.lineWidth = cs * 0.03; c.lineCap = "round";
    c.beginPath(); c.moveTo(cx, cy - rad * squash); c.lineTo(cx + faceX * rad * 0.2, cy - rad * squash - cs * 0.16); c.stroke();
    const blink = (Math.trunc(t * 3) & 1) === 0;
    c.fillStyle = blink ? "#ff7eb6" : "#ffb8d8";
    circle(c, cx + faceX * rad * 0.2, cy - rad * squash - cs * 0.17, cs * 0.05);
    // Körper
    c.fillStyle = "#c9d4ea"; oval(c, cx - rad / squash - cs * 0.015, cy - rad * squash - cs * 0.015, cx + rad / squash + cs * 0.015, cy + rad * squash + cs * 0.015);
    c.fillStyle = "#ffffff"; oval(c, cx - rad / squash, cy - rad * squash, cx + rad / squash, cy + rad * squash);
    // Visier
    const vx = cx + faceX * rad * 0.2, vy = cy + faceY * rad * 0.15 - rad * 0.08;
    c.fillStyle = "#22305a"; roundRect(c, vx - rad * 0.68, vy - rad * 0.36, vx + rad * 0.68, vy + rad * 0.36, rad * 0.36, rad * 0.36);
    // Augen (blinzeln)
    const eyeOpen = (t % 3.2) < 0.12 ? 0.25 : 1;
    c.fillStyle = "#5ff2e6";
    oval(c, vx - rad * 0.4, vy - rad * 0.16 * eyeOpen, vx - rad * 0.14, vy + rad * 0.16 * eyeOpen);
    oval(c, vx + rad * 0.14, vy - rad * 0.16 * eyeOpen, vx + rad * 0.4, vy + rad * 0.16 * eyeOpen);
    // Wangen
    c.fillStyle = "rgba(255,158,199,0.4)"; circle(c, cx - rad * 0.55, cy + rad * 0.4, rad * 0.14); circle(c, cx + rad * 0.55, cy + rad * 0.4, rad * 0.14);
  }

  function drawCurtain(c, t) {
    const h = host.h;
    c.fillStyle = curtainGrad; c.fillRect(0, 0, cs * 1.8, h);
    // wogende Wolkenkante
    for (let k = 0; k <= 10; k++) {
      const yy = k * h / 10;
      const rr = cs * (0.35 + 0.12 * Math.sin(t * 2.2 + k * 1.3));
      c.fillStyle = "rgba(255,217,236,0.902)"; circle(c, cs * 0.2 + Math.sin(t * 1.7 + k) * cs * 0.08, yy, rr);
      c.fillStyle = "rgba(255,255,255,0.8)"; circle(c, cs * 0.05 + Math.sin(t * 1.3 + k * 2) * cs * 0.06, yy + cs * 0.2, rr * 0.7);
    }
    if (edgeWarn > 0) {
      const a = Math.trunc(edgeWarn * (0.5 + 0.5 * Math.sin(t * 12)) * 120);
      c.fillStyle = "#ff5c8a"; c.globalAlpha = a / 255;
      c.fillRect(0, 0, cs * 0.12, h);
      c.globalAlpha = 1;
    }
  }

  const game = {
    info: { id: 3, key: "happyfuture", title: "Happy Future", inspiredBy: "Frogger (1981)",
      howToDe: "Tippe für einen Schritt nach rechts, wische hoch oder runter zum Ausweichen.",
      howToEn: "Tap to hop right, swipe up or down to dodge sideways." },
    theme: { bg: "#e6faf6", panel: "rgba(255,255,255,0.902)", text: "#22305a", accent: "#19bfb0", accent2: "#ff7eb6", font: "bold sans-serif" },
    portrait: false,
    song: { bpm: 118, bpmMax: 148, root: 60, scale: Scales.MAJOR, progression: [0, 4, 5, 3, 0, 4, 3, 4], leadWave: Wave.PULSE25, bassWave: Wave.TRI,
      arpWave: Wave.PULSE12, drums: Drums.DISCO, bassStyle: BassStyle.OCTAVE, swing: 0, density: 0.6, leadOctave: 1, echo: 0.22, vibrato: 0.25, seed: 2077 },
    sfx: [
      { wave: Wave.PULSE50, f0: 520, f1: 820, dur: 0.06, vol: 0.15 },                              // 0 Hüpfer
      { wave: Wave.SINE, f0: 1046, f1: 1046, dur: 0.2, vol: 0.25, arp: [0, 4, 7, 12] },            // 1 Energiekugel
      { wave: Wave.NOISE, f0: 1400, f1: 90, dur: 0.45, vol: 0.35, noise: 0.7, crush: 0.4 },        // 2 Zusammenstoß
      { wave: Wave.TRI, f0: 900, f1: 70, dur: 0.7, vol: 0.3, vibrato: 0.3 },                       // 3 Absturz
      { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.4, vol: 0.25, arp: [0, 4, 7, 12, 16, 19] },   // 4 Meilenstein
      { wave: Wave.PULSE50, f0: 170, f1: 120, dur: 0.07, vol: 0.15 },                              // 5 blockiert
      { wave: Wave.SINE, f0: 1500, f1: 1500, dur: 0.09, vol: 0.14, arp: [0, 0, 12] },              // 6 Bahn-Warnung
      { wave: Wave.SAW, f0: 500, f1: 60, dur: 0.6, vol: 0.3, crush: 0.3 }                          // 7 vom Vorhang erwischt
    ],
    host: null,
    reset() { host = this.host; reset(); },
    update, render, touchDown, touchMove, touchUp,
    intensity() { return diff; },
    debug() {
      return { cs, top, camX, pCol, pY, hopT, genCol, startCol, maxCol, dead, ROWS, RING, MAXC,
        cType, cDir, cSpeed, cMask, cCoin, cNext, oOn, oCol, oY, oLen, diff };
    }
  };
  Arcade.register(game);
})();
