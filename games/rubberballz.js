"use strict";
(function () {
  // Rubber Ballz – Breakout/Arkanoid im Spielzimmer (Portierung von games/RubberBallz.kt)
  const ROWS = 12, COLS = 14, MAXB = 8, MAXP = 6, MAXFX = 8, TR = 7, N = ROWS * COLS;
  const min = Math.min, max = Math.max, abs = Math.abs, sin = Math.sin, cos = Math.cos, sqrt = Math.sqrt, trunc = Math.trunc;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);
  const TAU = Math.PI * 2;

  const palRGB = [0xFF3D6E, 0xFF8A2B, 0xFFD23F, 0x4BE37A, 0x2EC4FF, 0x8C5BFF, 0xFF5BD8];
  const hex = (n) => "#" + (0x1000000 + n).toString(16).slice(1);
  function mix(a, b, t) {
    let out = 0;
    for (let s = 16; s >= 0; s -= 8) { const x = (a >> s) & 255, y = (b >> s) & 255; out |= trunc(x + (y - x) * t) << s; }
    return out;
  }
  const palette = palRGB.map(hex);
  const palLight = palRGB.map((c) => hex(mix(c, 0xFFFFFF, 0.55)));
  const palDark = palRGB.map((c) => hex(mix(c, 0x000000, 0.35)));
  const PTS = []; for (let i = 0; i < 12; i++) PTS.push("+" + i);

  const DARK = "#0c0618", ACCENT = "#ff3d8b", ACCENT2 = "#ffd93d", FIRE = "#ff8a1f", WHITE = "#ffffff";
  const powCol = ["#000000", "#ff3d8b", "#2ec4ff", "#ff8a1f", "#4be37a", "#ffe14a", "#f2f2f2"];
  const powName = ["", "MULTIBALL!", "BREIT!", "FEUERBALL!", "ZEITLUPE!", "SCHUTZBODEN!", "BOMBE!"];
  const powDur = [0, 0, 10, 5, 6, 18, 0];
  // Einheits-Eckpunkte der Power-up-Formen (Kind 3..6; 1 = Kreis, 2 = Pille)
  const shapePts = [[], [], [],
    [0, -1.15, 1.1, 0.8, -1.1, 0.8],
    [-0.55, -1, 0.55, -1, 1.1, 0, 0.55, 1, -0.55, 1, -1.1, 0],
    [-1, -0.9, 1, -0.9, 1, 0.1, 0, 1.1, -1, 0.1],
    [0, -1.2, 1.2, 0, 0, 1.2, -1.2, 0]];

  // ---------------- Spielfeld ----------------
  let playL = 0, playR = 0, playT = 0, cellW = 0, cellH = 0, gridTop = 0, paddleY = 0, dangerY = 0, ballR = 0;
  let bgGrad = null, bgCtx = null, bgImg = null, bgKey = "";
  const dash = [0, 0], noDash = [];

  // ---------------- Steine ----------------
  const hp = new Int32Array(N), maxHp = new Int32Array(N), bcol = new Int32Array(N);
  const kind = new Int32Array(N);          // 0 normal, 1 Multiball, 2 breit, 3 Feuerball, 4 Zeitlupe, 5 Schutzboden, 6 Bombe
  const wob = new Float64Array(N);
  const born = new Float64Array(N);        // Verzögerung bis zum Erscheinen (> 0 = noch nicht da)
  const ghost = new Uint8Array(N);         // erschienen, während ein Ball darin steckte: durchlässig
  let slide = 0, rowColor = 0, descendTimer = 0, descendInterval = 10, dangerFlash = 0;

  // ---------------- Bälle ----------------
  const bx = new Float64Array(MAXB), by = new Float64Array(MAXB), bvx = new Float64Array(MAXB), bvy = new Float64Array(MAXB);
  const bOn = new Uint8Array(MAXB);
  const bSq = new Float64Array(MAXB);      // Stauch-Timer 1..0
  const bSqX = new Uint8Array(MAXB);       // 1 = Aufprall-Normale horizontal
  const bCol = new Int32Array(MAXB);       // Index in palette
  let stuck = false, speed = 0;

  // ---------------- Power-ups / Effekte ----------------
  const px = new Float64Array(MAXP), py = new Float64Array(MAXP), pKind = new Int32Array(MAXP), pOn = new Uint8Array(MAXP);
  const fxX = new Float64Array(MAXFX), fxY = new Float64Array(MAXFX), fxT = new Float64Array(MAXFX), fxR = new Float64Array(MAXFX);
  const fxC = new Array(MAXFX).fill(WHITE);
  const trX = new Float64Array(MAXB * TR), trY = new Float64Array(MAXB * TR), trN = new Int32Array(MAXB);

  // ---------------- Schläger ----------------
  let padX = 0, padW = 0, padWTarget = 0, wideTimer = 0, fireTimer = 0, slowTimer = 0, slowMul = 1, shieldTimer = 0, padSq = 0;
  let activeId = -1, lastTouchX = 0;
  let elapsed = 0, combo = 0, dead = false, wallSfxCd = 0;
  let host = null;

  function reset() {
    host = game.host;
    const u = host.u, w = host.w, h = host.h;
    const fieldW = w * 0.905 - u * 0.10;
    playL = (w - fieldW) / 2;
    playR = w - playL;
    playT = h * 0.135;
    cellW = (playR - playL) / COLS;
    cellH = u * 0.046;
    // Freier Raum über den Steinen: Der Ball kann hinter die Reihen gelangen und dort von oben abräumen
    gridTop = playT + u * 0.11;
    paddleY = h * 0.9;
    dangerY = h * 0.77;
    ballR = u * 0.022;
    dash[0] = u * 0.03; dash[1] = u * 0.02;

    hp.fill(0); kind.fill(0); wob.fill(0); maxHp.fill(0);
    bOn.fill(0); pOn.fill(0); bSq.fill(0);
    slide = 0; rowColor = 0;
    elapsed = 0; combo = 0; dead = false;
    descendInterval = 10; descendTimer = descendInterval;
    dangerFlash = 0;
    for (let i = 0; i < 4; i++) { shiftDown(); slide = 0; }
    born.fill(0); ghost.fill(0);

    padW = u * 0.3; padWTarget = padW; wideTimer = 0; padSq = 0;
    fireTimer = 0; slowTimer = 0; slowMul = 1; shieldTimer = 0;
    fxT.fill(0); trN.fill(0);
    padX = (playL + playR) * 0.5;
    activeId = -1;
    speed = u * 0.88;
    stuck = true;
    bOn[0] = 1; bCol[0] = 0;
    bx[0] = padX; by[0] = paddleY - ballR - u * 0.018; bvx[0] = 0; bvy[0] = 0;
  }

  // Alle Reihen eine Zeile nach unten, oben neue Reihe einfügen.
  function shiftDown() {
    for (let row = ROWS - 1; row >= 1; row--) {
      const d = row * COLS, s = (row - 1) * COLS;
      for (let c = 0; c < COLS; c++) {
        hp[d + c] = hp[s + c]; maxHp[d + c] = maxHp[s + c]; bcol[d + c] = bcol[s + c];
        kind[d + c] = kind[s + c]; wob[d + c] = wob[s + c];
        born[d + c] = born[s + c]; ghost[d + c] = ghost[s + c];
      }
    }
    const rnd = host.rnd;
    const p2 = min(0.45, elapsed / 130);
    const p3 = max(0, min(0.25, (elapsed - 35) / 220));
    const color = rowColor % palette.length;
    rowColor++;
    const gapPattern = rnd.nextInt(4);
    const edgeGap = rnd.nextBoolean() ? 0 : COLS - 1;
    for (let c = 0; c < COLS; c++) {
      let on = true;
      if (gapPattern === 1) { if (rnd.nextFloat() < 0.12) on = false; }
      else if (gapPattern === 2) { if (elapsed > 20 && (c === (COLS >> 1) || c === (COLS >> 1) - 1)) on = false; }
      else if (gapPattern === 3) { if (c === edgeGap) on = false; }        // Gasse am Rand: Weg nach oben über die Steine
      if (!on) { hp[c] = 0; maxHp[c] = 0; kind[c] = 0; wob[c] = 0; born[c] = 0; ghost[c] = 0; continue; }
      const f = rnd.nextFloat();
      const v = f < p3 ? 3 : (f < p3 + p2 ? 2 : 1);
      hp[c] = v; maxHp[c] = v; bcol[c] = color; wob[c] = 0;
      // Die neue Reihe erscheint, sobald die alten nachgerückt sind: kleine Welle von der Mitte zu den Rändern.
      born[c] = 0.22 + abs(c - (COLS - 1) * 0.5) * 0.05;
      ghost[c] = 1;
      const k = rnd.nextFloat();
      kind[c] = k < 0.025 ? 1        // Multiball
        : k < 0.043 ? 2              // breit
        : k < 0.053 ? 3              // Feuerball
        : k < 0.063 ? 4              // Zeitlupe
        : k < 0.073 ? 5              // Schutzboden
        : k < 0.085 ? 6              // Bombe
        : 0;
    }
    slide = -cellH;
  }

  function lowestBottom() {
    for (let row = ROWS - 1; row >= 0; row--) {
      const o = row * COLS;
      for (let c = 0; c < COLS; c++) if (hp[o + c] > 0) return gridTop + slide + (row + 1) * cellH;
    }
    return -1;
  }

  function anyBricks() {
    for (let i = 0; i < N; i++) if (hp[i] > 0) return true;
    return false;
  }

  function update(dt) {
    if (dead) return;
    const u = host.u;
    elapsed += dt;
    wallSfxCd -= dt;

    slowTimer = max(0, slowTimer - dt); fireTimer = max(0, fireTimer - dt); shieldTimer = max(0, shieldTimer - dt);
    slowMul += ((slowTimer > 0 ? 0.62 : 1) - slowMul) * min(1, dt * 6);
    speed = u * (0.88 + min(0.7, elapsed * 0.0075)) * slowMul;
    for (let q = 0; q < MAXFX; q++) if (fxT[q] > 0) fxT[q] = max(0, fxT[q] - dt * 1.8);
    descendInterval = max(3.6, 10 - elapsed * 0.065);

    // Schläger
    if (wideTimer > 0) { wideTimer -= dt; if (wideTimer <= 0) padWTarget = u * 0.3; }
    padW += (padWTarget - padW) * min(1, dt * 8);
    padX = clamp(padX, playL + padW * 0.5, playR - padW * 0.5);
    padSq = max(0, padSq - dt * 5);

    // Steine: Wackeln + Rutschen
    for (let i = 0; i < N; i++) if (wob[i] > 0) wob[i] = max(0, wob[i] - dt * 3.5);
    if (slide < 0) slide = min(0, slide + cellH * dt * 5);
    updateAppearing(dt);
    dangerFlash += dt;

    descendTimer -= dt;
    if (descendTimer <= 0) {
      descendTimer = descendInterval;
      shiftDown();
      host.sfx(6); host.shake(0.12);
    }
    const lb = lowestBottom();
    if (lb > dangerY && slide >= -0.001) { endGame(); return; }

    // Ball auf dem Schläger
    if (stuck) {
      bx[0] = padX; by[0] = paddleY - ballR - u * 0.018;
      if (elapsed > 1.6) launch();
    }

    // Bälle
    let alive = 0;
    for (let i = 0; i < MAXB; i++) {
      if (!bOn[i]) { trN[i] = 0; continue; }
      const tb = i * TR;
      if (trN[i] === 0) { for (let q = 0; q < TR; q++) { trX[tb + q] = bx[i]; trY[tb + q] = by[i]; } trN[i] = 1; }
      else { for (let q = TR - 1; q >= 1; q--) { trX[tb + q] = trX[tb + q - 1]; trY[tb + q] = trY[tb + q - 1]; } trX[tb] = bx[i]; trY[tb] = by[i]; }
      if (bSq[i] > 0) bSq[i] = max(0, bSq[i] - dt * 7);
      if (stuck && i === 0) { alive++; continue; }
      // Tempo sanft an Zielgeschwindigkeit anpassen
      const v = sqrt(bvx[i] * bvx[i] + bvy[i] * bvy[i]);
      if (v > 0.0001) {
        const nv = v + (speed - v) * min(1, dt * (abs(slowMul - 1) > 0.01 ? 4 : 1.5));
        bvx[i] *= nv / v; bvy[i] *= nv / v;
      }
      const dist = speedOf(i) * dt;
      const steps = max(1, trunc(dist / (ballR * 0.5)) + 1);
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) stepBall(i, sdt);
      if (bOn[i]) {
        if (by[i] - ballR > host.h) {
          bOn[i] = 0;
          host.burst(bx[i], host.h - u * 0.02, palette[bCol[i]], 14);
        } else alive++;
      }
    }
    if (alive === 0) { endGame(); return; }

    // Power-ups
    const fall = u * 0.36;
    for (let k = 0; k < MAXP; k++) {
      if (!pOn[k]) continue;
      py[k] += fall * dt;
      if (py[k] > paddleY - u * 0.03 && py[k] < paddleY + u * 0.04 && abs(px[k] - padX) < padW * 0.5 + u * 0.025) {
        pOn[k] = 0;
        collect(pKind[k]);
        host.addScore(5);
        host.burst(px[k], py[k], powCol[pKind[k]], 24);
      } else if (py[k] > host.h + u * 0.05) pOn[k] = 0;
    }

    if (!anyBricks()) {
      host.addScore(25);
      host.popup((playL + playR) * 0.5, host.h * 0.45, "CLEAR! +25", ACCENT2);
      host.sfx(4);
      for (let q = 0; q < 3; q++) shiftDown();
      descendTimer = descendInterval;
    }
  }

  function speedOf(i) { return sqrt(bvx[i] * bvx[i] + bvy[i] * bvy[i]); }

  function launch() {
    stuck = false;
    const a = (host.rnd.nextBoolean() ? 1 : -1) * (0.35 + host.rnd.nextFloat() * 0.25);
    bvx[0] = sin(a) * speed; bvy[0] = -cos(a) * speed;
    bSq[0] = 1; bSqX[0] = 0;
    host.sfx(0);
  }

  function endGame() {
    if (dead) return;
    dead = true;
    host.sfx(5);
    host.shake(0.7);
    host.burst(padX, paddleY, ACCENT, 36);
    host.gameOver();
  }

  // Ein Teilschritt der Ballbewegung.
  function stepBall(i, sdt) {
    const u = host.u;
    // --- X-Achse ---
    const ox = bx[i];
    bx[i] += bvx[i] * sdt;
    if (bx[i] - ballR < playL) { bx[i] = playL + ballR; bvx[i] = abs(bvx[i]); squash(i, 1); wallHit(); }
    else if (bx[i] + ballR > playR) { bx[i] = playR - ballR; bvx[i] = -abs(bvx[i]); squash(i, 1); wallHit(); }
    else {
      const hit = brickAt(bx[i], by[i]);
      if (hit >= 0) {
        if (fireTimer > 0) damage(hit, true);                    // Feuerball: durchschlägt
        else if (brickAt(ox, by[i]) === hit) damage(hit, true);  // Stein ist auf den Ball gerutscht – zerplatzen
        else { bx[i] = ox; bvx[i] = -bvx[i]; squash(i, 1); damage(hit, false); }
      }
    }
    // --- Y-Achse ---
    const oy = by[i];
    by[i] += bvy[i] * sdt;
    if (by[i] - ballR < playT) { by[i] = playT + ballR; bvy[i] = abs(bvy[i]); squash(i, 0); wallHit(); }
    else {
      const hit = brickAt(bx[i], by[i]);
      if (hit >= 0) {
        if (fireTimer > 0 || brickAt(bx[i], oy) === hit) damage(hit, true);
        else { by[i] = oy; bvy[i] = -bvy[i]; squash(i, 0); damage(hit, false); }
      }
    }
    // --- Schläger ---
    const top = paddleY - u * 0.018;
    if (bvy[i] > 0 && by[i] + ballR >= top && oy + ballR <= top + u * 0.02 &&
        abs(bx[i] - padX) <= padW * 0.5 + ballR * 0.8) {
      const off = clamp((bx[i] - padX) / (padW * 0.5), -1, 1);
      const a = off * 1.08;
      const sp = max(speed, speedOf(i));
      bvx[i] = sin(a) * sp; bvy[i] = -cos(a) * sp;
      by[i] = top - ballR;
      squash(i, 0);
      padSq = 1;
      combo = 0;
      host.sfx(0);
    }
    // Schutzboden: fängt einmal einen verlorenen Ball
    const floorY = paddleY + u * 0.05;
    if (shieldTimer > 0 && bvy[i] > 0 && by[i] + ballR >= floorY) {
      by[i] = floorY - ballR; bvy[i] = -abs(bvy[i]); squash(i, 0);
      shieldTimer = 0;
      host.sfx(13);
      addRing(bx[i], floorY, powCol[5], u * 0.25);
      host.burst(bx[i], floorY, powCol[5], 22);
      host.popup(bx[i], floorY - u * 0.1, "GERETTET!", powCol[5]);
    }
    // Flache Winkel vermeiden
    const sp = speedOf(i);
    if (abs(bvy[i]) < sp * 0.28) {
      const sgn = bvy[i] < 0 ? -1 : 1;
      bvy[i] = sgn * sp * 0.28;
      const sx = bvx[i] < 0 ? -1 : 1;
      bvx[i] = sx * sqrt(max(0, sp * sp - bvy[i] * bvy[i]));
    }
  }

  function wallHit() {
    if (wallSfxCd <= 0) { host.sfx(3); wallSfxCd = 0.06; }
  }

  function squash(i, horiz) { bSq[i] = 1; bSqX[i] = horiz; }

  // Neue Steine erscheinen lassen; Steine mit einem Ball im Inneren bleiben durchlässig, bis er draußen ist.
  function updateAppearing(dt) {
    const gy = gridTop + slide;
    for (let idx = 0; idx < N; idx++) {
      if (hp[idx] <= 0) continue;
      if (born[idx] > 0) {
        born[idx] -= dt;
        if (born[idx] <= 0) { born[idx] = 0; wob[idx] = 0.6; }
        continue;
      }
      if (!ghost[idx]) continue;
      const row = (idx / COLS) | 0, c = idx % COLS;
      const l = playL + c * cellW, rr = l + cellW;
      const t = gy + row * cellH, b = t + cellH;
      let inside = false;
      for (let i = 0; i < MAXB; i++) {
        if (!bOn[i]) continue;
        const dx = bx[i] - clamp(bx[i], l, rr), dy = by[i] - clamp(by[i], t, b);
        if (dx * dx + dy * dy < ballR * ballR * 1.2) { inside = true; break; }
      }
      if (!inside) ghost[idx] = 0;
    }
  }

  // Index des Steins, den der Ball (Kreis) berührt, sonst -1.
  function brickAt(x, y) {
    const gy = gridTop + slide;
    const c0 = trunc((x - ballR - playL) / cellW);
    const c1 = trunc((x + ballR - playL) / cellW);
    const r0 = trunc((y - ballR - gy) / cellH);
    const r1 = trunc((y + ballR - gy) / cellH);
    if (y + ballR < gy) return -1;
    const padX2 = cellW * 0.04, padY2 = cellH * 0.06;
    let best = -1, bestD = Infinity;
    for (let row = max(0, r0), re = min(ROWS - 1, r1); row <= re; row++) for (let c = max(0, c0), ce = min(COLS - 1, c1); c <= ce; c++) {
      const idx = row * COLS + c;
      if (hp[idx] <= 0 || born[idx] > 0 || ghost[idx]) continue;
      const l = playL + c * cellW + padX2, rr = l + cellW - 2 * padX2;
      const t = gy + row * cellH + padY2, b = t + cellH - 2 * padY2;
      const dx = x - clamp(x, l, rr), dy = y - clamp(y, t, b);
      const d = dx * dx + dy * dy;
      if (d < ballR * ballR && d < bestD) { bestD = d; best = idx; }
    }
    return best;
  }

  function damage(idx, kill) {
    if (kill) hp[idx] = 1;
    hp[idx]--;
    wob[idx] = 1;
    const row = (idx / COLS) | 0, c = idx % COLS;
    const cx = playL + (c + 0.5) * cellW;
    const cy = gridTop + slide + (row + 0.5) * cellH;
    if (hp[idx] <= 0) {
      hp[idx] = 0;
      combo++;
      const pts = min(10, combo) + (maxHp[idx] - 1);
      host.addScore(pts);
      host.sfx(1);
      host.burst(cx, cy, palette[bcol[idx]], 14);
      host.popup(cx, cy, PTS[min(11, pts)], palLight[bcol[idx]]);
      if (combo > 0 && combo % 8 === 0) host.shake(0.15);
      if (kind[idx] !== 0) spawnPower(cx, cy, kind[idx]);
      kind[idx] = 0;
      // Nachbarn wackeln
      if (c > 0) wob[idx - 1] = max(wob[idx - 1], 0.5);
      if (c < COLS - 1) wob[idx + 1] = max(wob[idx + 1], 0.5);
    } else {
      host.sfx(2);
    }
  }

  function spawnPower(x, y, k) {
    if (k === 6) { explode(x, y); return; }
    for (let j = 0; j < MAXP; j++) if (!pOn[j]) {
      pOn[j] = 1; px[j] = x; py[j] = y; pKind[j] = k;
      addRing(x, y, powCol[k], host.u * 0.12);
      host.burst(x, y, powCol[k], 14);
      host.sfx(8);
      return;
    }
  }

  // Bombe: sprengt die Nachbarsteine (3x3) um die Stelle (x, y).
  function explode(x, y) {
    const u = host.u;
    host.sfx(12); host.shake(0.35);
    addRing(x, y, WHITE, u * 0.2);
    addRing(x, y, powCol[3], u * 0.13);
    host.burst(x, y, powCol[3], 26);
    host.popup(x, y - u * 0.05, "BOOM!", WHITE);
    const gy = gridTop + slide;
    const c0 = trunc((x - playL) / cellW), r0 = trunc((y - gy) / cellH);
    for (let rr = r0 - 1; rr <= r0 + 1; rr++) for (let cc = c0 - 1; cc <= c0 + 1; cc++) {
      if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue;
      const idx = rr * COLS + cc;
      if (hp[idx] > 0 && born[idx] <= 0) damage(idx, false);
    }
  }

  function addRing(x, y, col, maxR) {
    let best = 0;
    for (let q = 0; q < MAXFX; q++) { if (fxT[q] <= 0) { best = q; break; } if (fxT[q] < fxT[best]) best = q; }
    fxX[best] = x; fxY[best] = y; fxT[best] = 1; fxC[best] = col; fxR[best] = maxR;
  }

  function collect(k) {
    const u = host.u;
    host.popup(padX, paddleY - u * 0.13, powName[k], powCol[k]);
    addRing(padX, paddleY, powCol[k], u * 0.3);
    addRing(padX, paddleY, WHITE, u * 0.18);
    if (k === 1) multiball();
    else if (k === 2) widen();
    else if (k === 3) { host.sfx(9); fireTimer = powDur[3]; }
    else if (k === 4) { host.sfx(10); slowTimer = powDur[4]; }
    else if (k === 5) { host.sfx(11); shieldTimer = powDur[5]; }
  }

  function multiball() {
    host.sfx(7);
    let n = 0;
    for (let i = 0; i < MAXB; i++) if (bOn[i]) n++;
    // Für jeden vorhandenen Ball zwei Kopien (max. MAXB)
    for (let i = 0; i < MAXB; i++) {
      if (!bOn[i] || (stuck && i === 0)) continue;
      let made = 0;
      for (let j = 0; j < MAXB; j++) {
        if (made >= 2 || n >= MAXB) break;
        if (bOn[j]) continue;
        const ang = Math.atan2(bvx[i], -bvy[i]) + (made === 0 ? 0.45 : -0.45);
        const sp = max(speed, speedOf(i));
        bOn[j] = 1; bx[j] = bx[i]; by[j] = by[i];
        bvx[j] = sin(ang) * sp; bvy[j] = -cos(ang) * sp;
        if (bvy[j] > -sp * 0.3) bvy[j] = -sp * 0.5;
        bCol[j] = host.rnd.nextInt(palette.length);
        bSq[j] = 1; bSqX[j] = 0;
        made++; n++;
      }
    }
  }

  function widen() {
    host.sfx(4);
    padWTarget = host.u * 0.48;
    wideTimer = powDur[2];
  }

  // =====================================================================
  function roundRect(c, l, t, r, b, rad) {
    const q = min(rad, (r - l) * 0.5, (b - t) * 0.5);
    c.beginPath();
    if (q < 0.05) { c.rect(l, t, r - l, b - t); return; }    // winzige Radien (ablaufender Zeitbalken): arcTo wird sonst instabil
    c.moveTo(l + q, t);
    c.arcTo(r, t, r, b, q);
    c.arcTo(r, b, l, b, q);
    c.arcTo(l, b, l, t, q);
    c.arcTo(l, t, r, t, q);
    c.closePath();
  }
  function fillRR(c, l, t, r, b, rad) { roundRect(c, l, t, r, b, rad); c.fill(); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ring(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function rect(c, l, t, r, b) { c.fillRect(l, t, r - l, b - t); }

  // Hintergrund: Spielzimmer-Tapete mit Tupfen und Teppich (unveränderlich)
  function drawWallpaper(c, grad, w, h, u) {
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    c.fillStyle = "rgba(255,255,255,0.0784)";
    const sw = u * 0.12;
    for (let sx = 0, k = 0; sx < w; sx += sw, k++) if (k % 2 === 0) c.fillRect(sx, 0, sw, h);
    // Tupfen
    c.fillStyle = "rgba(255,217,61,0.1216)";
    const dr = u * 0.012;
    c.beginPath();
    for (let yy = u * 0.06, row = 0; yy < h * 0.85; yy += u * 0.1, row++) {
      for (let xx = row % 2 === 0 ? u * 0.06 : u * 0.12; xx < w; xx += u * 0.12) { c.moveTo(xx + dr, yy); c.arc(xx, yy, dr, 0, TAU); }
    }
    c.fill();
    // Teppich unten
    c.fillStyle = "#3a1e52";
    rect(c, 0, h * 0.935, w, h);
    c.fillStyle = "rgba(255,61,139,0.1333)";
    for (let tx = 0; tx < w; tx += u * 0.1) rect(c, tx, h * 0.935, tx + u * 0.05, h);
  }

  function makeGrad(c, h) {
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#2d1f5e"); g.addColorStop(1, "#5a2a6e");
    return g;
  }

  function background(c, w, h, u) {
    if (typeof OffscreenCanvas !== "undefined") {
      if (!bgImg || bgImg.width !== w || bgImg.height !== h) {
        bgImg = new OffscreenCanvas(w, h);
        const b = bgImg.getContext("2d");
        drawWallpaper(b, makeGrad(b, h), w, h, u);
      }
      c.drawImage(bgImg, 0, 0);
      return;
    }
    if (bgCtx !== c || bgKey !== h) { bgCtx = c; bgKey = h; bgGrad = makeGrad(c, h); }
    drawWallpaper(c, bgGrad, w, h, u);
  }

  function render(c) {
    const u = host.u, w = host.w, h = host.h, time = host.time;
    c.globalAlpha = 1;
    c.lineCap = "round"; c.lineJoin = "round";
    background(c, w, h, u);

    // Dunkles Spielfeld: starker Kontrast für Steine und Bälle
    c.fillStyle = "rgba(18,10,42,0.8784)";
    rect(c, playL, playT, playR, h * 0.97);
    if (slowTimer > 0) { c.fillStyle = "rgba(75,227,122,0.1412)"; rect(c, playL, playT, playR, h * 0.97); }

    // Rahmen (Gummiwände)
    const wt = u * 0.03;
    c.fillStyle = "#ff3d8b"; fillRR(c, playL - wt, playT - wt, playL, h * 0.97, wt * 0.5);
    c.fillStyle = "#2ec4ff"; fillRR(c, playR, playT - wt, playR + wt, h * 0.97, wt * 0.5);
    c.fillStyle = "#ffd23f"; fillRR(c, playL - wt, playT - wt, playR + wt, playT, wt * 0.5);
    // Glanzkanten
    c.fillStyle = "rgba(255,255,255,0.3333)";
    rect(c, playL - wt * 0.8, playT, playL - wt * 0.55, h * 0.95);
    rect(c, playR + wt * 0.2, playT, playR + wt * 0.45, h * 0.95);
    // Nächste-Reihe-Anzeige im oberen Rahmen
    const prog = 1 - clamp(descendTimer / descendInterval, 0, 1);
    c.fillStyle = "rgba(255,61,110,0.6667)";
    rect(c, playL, playT - wt * 0.7, playL + (playR - playL) * prog, playT - wt * 0.3);
    // Nieten
    c.fillStyle = "rgba(255,255,255,0.4)";
    for (let nx = playL + u * 0.1; nx < playR; nx += u * 0.25) circle(c, nx, playT - wt * 0.5, wt * 0.12);

    // Seitenleisten (symmetrisch)
    c.fillStyle = "rgba(0,0,0,0.2)";
    rect(c, 0, 0, playL - wt, h);
    rect(c, playR + wt, 0, w, h);

    // Warnlinie
    const near = lowestBottom() > dangerY - cellH * 2.5;
    const blink = near && (trunc(dangerFlash * 6) % 2 === 0);
    c.fillStyle = blink ? "rgba(255,48,48,0.2)" : "rgba(255,48,48,0.0784)";
    rect(c, playL, dangerY, playR, dangerY + u * 0.012);
    c.lineCap = "butt";
    c.setLineDash(dash);
    c.lineWidth = u * 0.009;
    c.strokeStyle = blink ? "#ff3030" : "rgba(255,107,107,0.8)";
    line(c, playL, dangerY, playR, dangerY);
    c.setLineDash(noDash);
    c.lineCap = "round";

    drawBricks(c, u, time);

    // Ringe (Power-up-Effekte)
    for (let q = 0; q < MAXFX; q++) {
      if (fxT[q] <= 0) continue;
      const t = fxT[q];
      c.globalAlpha = trunc(200 * t) / 255;
      c.strokeStyle = fxC[q];
      c.lineWidth = u * (0.004 + 0.012 * t);
      ring(c, fxX[q], fxY[q], fxR[q] * (1 - t * t) + u * 0.01);
    }
    c.globalAlpha = 1;

    // Power-up-Kapseln (fallend): große Form + Symbol, deutlich vom Hintergrund abgesetzt
    for (let j = 0; j < MAXP; j++) {
      if (!pOn[j]) continue;
      const kd = pKind[j];
      const bob = 1 + 0.08 * sin(time * 10 + j);
      const rr0 = u * 0.036 * bob;
      c.globalAlpha = 0x55 / 255; c.fillStyle = powCol[kd];
      circle(c, px[j], py[j], rr0 * 1.7);
      c.globalAlpha = 1; c.fillStyle = DARK;
      circle(c, px[j], py[j], rr0 * 1.25);
      drawPowerShape(c, kd, px[j], py[j], rr0, true);
    }

    // Schläger
    const sq = sin(padSq * 9) * padSq;
    const pw = padW * (1 + 0.08 * sq);
    const ph = u * 0.036 * (1 - 0.35 * sq);
    const top = paddleY - u * 0.018 + u * 0.036 * 0.35 * sq;
    c.fillStyle = "rgba(0,0,0,0.4)";
    fillRR(c, padX - pw * 0.5, top + u * 0.01, padX + pw * 0.5, top + ph + u * 0.012, ph * 0.5);
    c.fillStyle = "#b8174f";
    fillRR(c, padX - pw * 0.5, top, padX + pw * 0.5, top + ph, ph * 0.5);
    c.fillStyle = ACCENT;
    fillRR(c, padX - pw * 0.5, top, padX + pw * 0.5, top + ph * 0.62, ph * 0.4);
    c.fillStyle = "#ffd23f";
    fillRR(c, padX - pw * 0.5, top, padX - pw * 0.5 + ph * 1.1, top + ph, ph * 0.5);
    fillRR(c, padX + pw * 0.5 - ph * 1.1, top, padX + pw * 0.5, top + ph, ph * 0.5);
    c.fillStyle = "rgba(255,255,255,0.6)";
    fillRR(c, padX - pw * 0.36, top + ph * 0.14, padX + pw * 0.2, top + ph * 0.32, ph * 0.1);

    // Schutzboden
    if (shieldTimer > 0) {
      const sy = paddleY + u * 0.05;
      if (shieldTimer > 3 || (trunc(time * 8) % 2 === 0)) {
        c.fillStyle = "rgba(255,225,74,0.2667)";
        rect(c, playL, sy - u * 0.012, playR, sy + u * 0.012);
        c.fillStyle = powCol[5];
        rect(c, playL, sy - u * 0.004, playR, sy + u * 0.004);
      }
    }

    drawBalls(c, u, time);

    // Anzeige laufender Effekte (Restzeit) unter dem Schläger
    let n = 0;
    for (let k = 2; k <= 5; k++) if (timerOf(k) > 0) n++;
    if (n > 0) {
      const cw = u * 0.2;
      let x0 = (playL + playR) * 0.5 - n * cw * 0.5;
      const cy = h * 0.962;
      for (let k = 2; k <= 5; k++) {
        const tm = timerOf(k);
        if (tm <= 0) continue;
        const fr = clamp(tm / powDur[k], 0, 1);
        const rb = u * 0.022;
        drawPowerShape(c, k, x0 + rb * 1.3, cy, rb, false);
        const bl = x0 + rb * 2.9, br2 = x0 + cw - u * 0.015;
        c.fillStyle = DARK;
        fillRR(c, bl - u * 0.004, cy - u * 0.011, br2 + u * 0.004, cy + u * 0.011, u * 0.01);
        const low = fr < 0.25 && (trunc(time * 8) % 2 === 0);
        c.fillStyle = low ? WHITE : powCol[k];
        fillRR(c, bl, cy - u * 0.007, bl + (br2 - bl) * fr, cy + u * 0.007, u * 0.007);
        x0 += cw;
      }
    }

    // Startgnade-Hinweis
    if (stuck) {
      c.font = "bold 28.8px sans-serif";      // u * 0.04
      c.textAlign = "center";
      c.fillStyle = ACCENT2;
      c.globalAlpha = trunc(255 * (0.6 + 0.4 * sin(time * 9))) / 255;
      c.fillText("READY?", (playL + playR) * 0.5, h * 0.68);
      c.globalAlpha = 1;
    }
  }

  function drawBricks(c, u, time) {
    const gy = gridTop + slide;
    const padX2 = cellW * 0.05, padY2 = cellH * 0.08;
    const rad = cellH * 0.3;
    const ol = u * 0.004;
    for (let rr = 0; rr < ROWS; rr++) for (let cc = 0; cc < COLS; cc++) {
      const idx = rr * COLS + cc;
      const v = hp[idx];
      if (v <= 0 || born[idx] > 0) continue;
      const wb = wob[idx];
      const ws = sin(wb * 14) * wb;
      const cx = playL + (cc + 0.5) * cellW;
      const cy = gy + (rr + 0.5) * cellH;
      const hw = (cellW * 0.5 - padX2) * (1 + 0.12 * ws);
      const hh = (cellH * 0.5 - padY2) * (1 - 0.18 * ws);
      const ci = bcol[idx];
      if (ghost[idx]) {
        // noch durchlässig (Ball steckt darin): nur als Umriss zeichnen
        c.lineWidth = u * 0.005; c.strokeStyle = palette[ci];
        roundRect(c, cx - hw, cy - hh, cx + hw, cy + hh, rad); c.stroke();
        continue;
      }
      const kd = kind[idx];
      const mh = maxHp[idx];
      // Dunkle Kontur
      c.fillStyle = DARK;
      fillRR(c, cx - hw - ol, cy - hh - ol, cx + hw + ol, cy + hh + ol + u * 0.004, rad + ol);
      // Körper
      c.fillStyle = palette[ci];
      fillRR(c, cx - hw, cy - hh, cx + hw, cy + hh, rad);
      c.fillStyle = palDark[ci];
      fillRR(c, cx - hw, cy + hh * 0.35, cx + hw, cy + hh, rad);
      c.fillStyle = palLight[ci];
      fillRR(c, cx - hw * 0.86, cy - hh * 0.82, cx + hw * 0.86, cy - hh * 0.5, rad * 0.4);
      // Härte: Rand (2 Treffer = Silber, 3 Treffer = Gold) + Treffer-Punkte + Risse
      if (mh >= 2) {
        c.strokeStyle = mh >= 3 ? "#ffe066" : "#e8eef8";
        c.lineWidth = u * (mh >= 3 ? 0.0075 : 0.0055);
        roundRect(c, cx - hw + u * 0.003, cy - hh + u * 0.003, cx + hw - u * 0.003, cy + hh - u * 0.003, rad); c.stroke();
        const pr = cellH * 0.12;
        const sp = cellH * 0.33;
        for (let q = 0; q < v; q++) {
          const qx = kd !== 0 ? cx - hw + cellH * 0.24 + q * cellH * 0.27 : cx + (q - (v - 1) * 0.5) * sp;
          c.fillStyle = DARK; circle(c, qx, cy, pr * 1.35);
          c.fillStyle = WHITE; circle(c, qx, cy, pr);
        }
        if (v < mh) {
          c.strokeStyle = DARK; c.lineWidth = u * 0.004;
          const ax = cx + hw * 0.45;
          line(c, ax, cy - hh, ax - hw * 0.12, cy - hh * 0.1);
          line(c, ax - hw * 0.12, cy - hh * 0.1, ax + hw * 0.08, cy + hh * 0.3);
          line(c, ax + hw * 0.08, cy + hh * 0.3, ax - hw * 0.1, cy + hh);
          if (v < mh - 1) {
            const bxx = cx + hw * 0.7;
            line(c, bxx, cy - hh, bxx - hw * 0.1, cy);
            line(c, bxx - hw * 0.1, cy, bxx + hw * 0.06, cy + hh);
          }
        }
      }
    }

    // Power-up-Plaketten (zweiter Durchgang, damit sie über den Nachbarsteinen liegen)
    for (let idx = 0; idx < N; idx++) {
      const kd = kind[idx];
      if (kd === 0 || hp[idx] <= 0 || born[idx] > 0 || ghost[idx]) continue;
      const cx = playL + (idx % COLS + 0.5) * cellW;
      const cy = gy + (((idx / COLS) | 0) + 0.5) * cellH;
      const pulse = 1 + 0.08 * sin(time * 8 + idx);
      const br = cellH * 0.62 * pulse;
      c.globalAlpha = 0x66 / 255; c.fillStyle = powCol[kd];
      circle(c, cx, cy, br * (1.25 + 0.2 * sin(time * 6 + idx)));
      c.globalAlpha = 1; c.fillStyle = DARK;
      circle(c, cx, cy, br);
      drawPowerShape(c, kd, cx, cy, br * 0.78, true);
    }
  }

  function drawBalls(c, u, time) {
    const fire = fireTimer > 0;
    for (let i = 0; i < MAXB; i++) {
      if (!bOn[i]) continue;
      const x = bx[i], y = by[i];
      const col = fire ? FIRE : palette[bCol[i]];
      // Spur
      const tb = i * TR;
      if (!(stuck && i === 0)) {
        c.fillStyle = col;
        for (let q = TR - 1; q >= 1; q--) {
          const f = 1 - q / TR;
          c.globalAlpha = trunc(120 * f) / 255;
          circle(c, trX[tb + q], trY[tb + q], ballR * (0.35 + 0.65 * f));
        }
        c.globalAlpha = 1;
      }
      if (fire) {
        c.fillStyle = "rgba(255,138,31,0.3333)";
        circle(c, x, y, ballR * (1.9 + 0.2 * sin(time * 20)));
      }
      // Schatten
      c.fillStyle = "rgba(0,0,0,0.2667)";
      c.beginPath();
      c.ellipse(x + u * 0.008, y + ballR * 0.85, ballR * 0.9, ballR * 0.35, 0, 0, TAU);
      c.fill();
      c.save();
      c.translate(x, y);
      const s = bSq[i];
      if (s > 0.01) {
        const kk = sin(s * 3.14159) * 0.9 + s * 0.2;
        if (bSqX[i]) c.scale(1 - 0.38 * kk, 1 + 0.3 * kk); else c.scale(1 + 0.3 * kk, 1 - 0.38 * kk);
      } else if (!(stuck && i === 0)) {
        c.rotate(Math.atan2(bvy[i], bvx[i]));
        c.scale(1.13, 0.9);
      }
      c.fillStyle = WHITE; circle(c, 0, 0, ballR * 1.18);
      c.fillStyle = DARK; circle(c, 0, 0, ballR * 1.04);
      c.fillStyle = col; circle(c, -ballR * 0.05, -ballR * 0.05, ballR * 0.92);
      c.restore();
      // Glanzpunkt (immer oben links)
      c.fillStyle = "rgba(255,255,255,0.9333)";
      circle(c, x - ballR * 0.35, y - ballR * 0.38, ballR * 0.26);
    }
  }

  function timerOf(k) { return k === 2 ? wideTimer : k === 3 ? fireTimer : k === 4 ? slowTimer : k === 5 ? shieldTimer : 0; }

  function drawBody(c, k, x, y, rd) {
    if (k === 1) circle(c, x, y, rd);
    else if (k === 2) fillRR(c, x - rd * 1.3, y - rd * 0.7, x + rd * 1.3, y + rd * 0.7, rd * 0.7);
    else {
      const pts = shapePts[k];
      c.beginPath();
      for (let q = 0; q < pts.length; q += 2) {
        const ax = x + pts[q] * rd, ay = y + pts[q + 1] * rd;
        if (q === 0) c.moveTo(ax, ay); else c.lineTo(ax, ay);
      }
      c.closePath();
      c.fill();
    }
  }

  // Power-up-Form (je Typ eigene Silhouette) mit Symbol in Dunkel.
  function drawPowerShape(c, k, x, y, rd, outline) {
    if (outline) { c.fillStyle = WHITE; drawBody(c, k, x, y, rd * 1.16); }
    c.fillStyle = powCol[k];
    drawBody(c, k, x, y, rd);
    c.strokeStyle = DARK; c.lineWidth = rd * 0.2;
    c.fillStyle = DARK;
    if (k === 1) {
      circle(c, x, y - rd * 0.38, rd * 0.22); circle(c, x - rd * 0.42, y + rd * 0.3, rd * 0.22); circle(c, x + rd * 0.42, y + rd * 0.3, rd * 0.22);
    } else if (k === 2) {
      line(c, x - rd * 0.85, y, x + rd * 0.85, y);
      line(c, x - rd * 0.85, y, x - rd * 0.5, y - rd * 0.33); line(c, x - rd * 0.85, y, x - rd * 0.5, y + rd * 0.33);
      line(c, x + rd * 0.85, y, x + rd * 0.5, y - rd * 0.33); line(c, x + rd * 0.85, y, x + rd * 0.5, y + rd * 0.33);
    } else if (k === 3) {
      circle(c, x, y + rd * 0.22, rd * 0.42);
      c.beginPath(); c.moveTo(x - rd * 0.38, y + rd * 0.15); c.lineTo(x, y - rd * 0.78); c.lineTo(x + rd * 0.38, y + rd * 0.15); c.closePath();
      c.fill();
    } else if (k === 4) {
      ring(c, x, y, rd * 0.55);
      line(c, x, y, x, y - rd * 0.38); line(c, x, y, x + rd * 0.28, y + rd * 0.12);
    } else if (k === 5) {
      line(c, x - rd * 0.6, y + rd * 0.5, x + rd * 0.6, y + rd * 0.5);
      line(c, x, y + rd * 0.2, x, y - rd * 0.5);
      line(c, x, y - rd * 0.5, x - rd * 0.3, y - rd * 0.15); line(c, x, y - rd * 0.5, x + rd * 0.3, y - rd * 0.15);
    } else if (k === 6) {
      circle(c, x - rd * 0.08, y + rd * 0.22, rd * 0.5);
      c.lineWidth = rd * 0.14;
      line(c, x + rd * 0.2, y - rd * 0.2, x + rd * 0.5, y - rd * 0.6);
      c.fillStyle = "#ff3d6e"; circle(c, x + rd * 0.52, y - rd * 0.62, rd * 0.16);
    }
  }

  // =====================================================================
  function touchDown(id, x) {
    if (activeId < 0) { activeId = id; lastTouchX = x; }
    if (stuck && !dead && host.time > 0.25) launch();
  }
  function touchMove(id, x) {
    if (id !== activeId) return;
    padX += (x - lastTouchX) * 1.15;
    lastTouchX = x;
    padX = clamp(padX, playL + padW * 0.5, playR - padW * 0.5);
  }
  function touchUp(id) {
    if (id === activeId) activeId = -1;
  }

  // Handgeschriebenes Stück „Gummiball-Hüpfer“: federndes Oktav-Motiv (A) und gesanglicher Mittelteil (B), 16 Takte.
  const song = {
    bpm: 112, bpmMax: 150, root: 50, scale: Scales.MINOR,
    progression: [0, 0, 5, 6, 0, 0, 5, 6, 2, 6, 3, 0, 2, 6, 5, 6],
    leadWave: Wave.PULSE25, bassWave: Wave.PULSE50, arpWave: Wave.PULSE12,
    drums: Drums.BREAK, bassStyle: BassStyle.OCTAVE,
    swing: 0.10, density: 0.55, leadOctave: 1, echo: 0.16, vibrato: 0.3, seed: 1,
    tune: {
      lead: `
                d5 . d6 . a5 . f5 . d5 . f5 a5 . . c6 . |
                d6 . . a5 . . f5 . g5 . a5 . - . - . |
                bb4 . bb5 . f5 . d5 . bb4 . d5 f5 . . a5 . |
                g5 . . e5 . . c5 . e5 . g5 . c6 . - . |
                d5 . d6 . a5 . f5 . d5 . f5 a5 . . c6 . |
                d6 . . a5 . . f5 . g5 . a5 . - . - . |
                bb5 . . f5 . . d5 . f5 . bb5 . d6 . bb5 . |
                c6 . . g5 . . e5 . c5 . e5 . g5 . - . |
                f5 . g5 . a5 . . . c6 . . . a5 . g5 . |
                g5 . . . e5 . f5 . g5 . . . - . - . |
                bb5 . a5 . g5 . . . bb5 . c6 . d6 . . . |
                a5 . . . g5 . f5 . e5 . . . d5 . - . |
                f5 . f6 . c6 . a5 . f5 . a5 c6 . . e6 . |
                e6 . . c6 . . g5 . a5 . c6 . - . - . |
                bb4 . bb5 . f5 . d5 . bb4 . d5 f5 . . a5 . |
                e5 g5 c6 e6 c6 g5 e5 g5 c6 e6 g6 . - . - .
            `,
      harmony: `
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . e5 . . . g5 . - . |
                - . a4 . - . a4 . - . a4 . - . a4 . |
                - . a4 . - . a4 . - . a4 . - . f4 . |
                - . bb4 . - . bb4 . - . bb4 . - . bb4 . |
                - . g4 . - . g4 . - . g4 . - . e4 . |
                a4 . . . . . . . c5 . . . . . . . |
                c5 . . . . . . . e5 . . . - . . . |
                g4 . . . . . . . bb4 . . . . . . . |
                f4 . . . . . . . a4 . . . . . - . |
                - . a4 . - . a4 . - . c5 . - . c5 . |
                - . g4 . - . g4 . - . c5 . - . e4 . |
                - . bb4 . - . bb4 . - . bb4 . - . f4 . |
                - . . . . . . . . . . . . . . .
            `,
      bassA: "x . X . - x . X . x X . x . X .",
      bassB: "x . . x . . X . x . . x . X 5 .",
      kick: "x.....x.x..x....", snare: "....x.......x..x", hat: "x.o.x.o.x.o.x.o.",
      scoop: 0.35, harmonyWave: Wave.TRI,
      bassOctave: 1, bassGain: 0.72, leadGain: 1.25, sparkle: true
    }
  };

  const sfx = [
    { wave: Wave.SINE, f0: 210, f1: 560, dur: 0.13, vol: 0.32, vibrato: 0.35 },                     // 0 Schläger-Boing
    { wave: Wave.PULSE25, f0: 900, f1: 1700, dur: 0.08, vol: 0.2, arp: [0, 7] },                     // 1 Stein zerplatzt
    { wave: Wave.TRI, f0: 620, f1: 940, dur: 0.06, vol: 0.22 },                                      // 2 Stein getroffen
    { wave: Wave.SINE, f0: 340, f1: 250, dur: 0.05, vol: 0.15 },                                     // 3 Wand
    { wave: Wave.PULSE50, f0: 523, f1: 523, dur: 0.36, vol: 0.24, arp: [0, 4, 7, 12, 16] },          // 4 Breiter Schläger
    { wave: Wave.SINE, f0: 620, f1: 80, dur: 0.65, vol: 0.32, vibrato: 0.6 },                        // 5 Ball verloren / Ende
    { wave: Wave.TRI, f0: 170, f1: 110, dur: 0.18, vol: 0.22, noise: 0.2 },                          // 6 Reihe rückt nach
    { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.3, vol: 0.24, arp: [0, 7, 12, 19, 24] },          // 7 Multiball
    { wave: Wave.SINE, f0: 1200, f1: 1800, dur: 0.1, vol: 0.18, arp: [0, 12] },                      // 8 Power-up erscheint
    { wave: Wave.SAW, f0: 300, f1: 900, dur: 0.4, vol: 0.22, noise: 0.25, arp: [0, 5, 9] },          // 9 Feuerball
    { wave: Wave.TRI, f0: 700, f1: 180, dur: 0.5, vol: 0.24, vibrato: 0.4 },                         // 10 Zeitlupe
    { wave: Wave.PULSE50, f0: 392, f1: 784, dur: 0.3, vol: 0.22, arp: [0, 7, 12] },                  // 11 Schutzboden
    { wave: Wave.SAW, f0: 200, f1: 40, dur: 0.5, vol: 0.3, noise: 0.7 },                             // 12 Bombe
    { wave: Wave.SINE, f0: 300, f1: 1000, dur: 0.2, vol: 0.3, arp: [0, 12, 7] }                      // 13 Boden fängt Ball
  ];

  const game = {
    info: {
      id: 16, key: "rubberballz", title: "Rubber Ballz", inspiredBy: "Breakout (1976) / Arkanoid (1986)",
      howToDe: "Ziehe den Gummischläger nach links und rechts und halte die Bälle im Spiel.",
      howToEn: "Drag the rubber paddle left and right and keep the balls bouncing."
    },
    theme: { bg: "#241a4d", panel: "rgba(59,42,120,0.8)", text: WHITE, accent: ACCENT, accent2: ACCENT2, font: "bold sans-serif" },
    portrait: false,
    song, sfx,
    host: null,
    reset, update, render, touchDown, touchMove, touchUp,
    intensity() { return clamp(elapsed / 110, 0, 1); },
    // nur für Test-Bots (lebende Referenzen)
    debug() {
      return { bx, by, bvx, bvy, bOn, pOn, px, py, playL, playR, ballR, paddleY, padX, padW, stuck, elapsed, hp, ghost, born };
    }
  };
  Arcade.register(game);
})();
