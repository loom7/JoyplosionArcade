"use strict";
(function () {
  // ---------------- Konstanten ----------------
  const NH = 12;            // Häuser je Seite
  const NO = 18;            // Hindernisse
  const NB = 10;            // Kartons (fliegend / liegend)
  const FLIGHT = 0.34;
  const MAXBOX = 12;
  const CAT = 0, OMA = 1, ROWDY = 2, WORKS = 3, VAN = 4, PUDDLE = 5, OIL = 6, PIGEONS = 7, BALL = 8, PICKUP = 9;
  const PI = Math.PI, TAU = Math.PI * 2, RAD = Math.PI / 180;

  // ---------------- Layout ----------------
  let W = 0, H = 0, U = 0, roadL = 0, roadR = 0, sw = 0, frontL = 0, frontR = 0, SY = 0;

  // ---------------- Zustand ----------------
  let ended = false, playTime = 0, diff = 0, speed = 0, dist = 0;
  let lives = 3, boxes = 10, streak = 0, deliveries = 0;
  let invuln = 0, throwCd = 0, flashMiss = 0, flashEmpty = 0;
  let px = 0, tx = 0, vx = 0, tilt = 0, slip = 0, slipV = 0, spin = 0;
  let steerId = -1, steerFx = 0, steerPx = 0;
  let spawnAcc = 0, nextGap = 0, sinceBlocker = 99, pickupAcc = 0;
  let noOrderRun = 0, roadScroll = 0;

  // Häuser: Index s*NH + k
  const hUse = new Uint8Array(2 * NH);
  const hy = new Float64Array(2 * NH), hl = new Float64Array(2 * NH);
  const hCol = new Int32Array(2 * NH), hVar = new Int32Array(2 * NH);
  const hOrd = new Int32Array(2 * NH);          // 0 keine, 1 offen, 2 geliefert, 3 verpasst, 4 falscher Wurf (Ärger)
  const hA = new Float64Array(2 * NH);
  const topY = new Float64Array(2);

  // Hindernisse
  const oUse = new Uint8Array(NO);
  const oT = new Int32Array(NO);
  const ox = new Float64Array(NO), oy = new Float64Array(NO);
  const ow = new Float64Array(NO), ol = new Float64Array(NO);
  const ovx = new Float64Array(NO), ovy = new Float64Array(NO);
  const oBx = new Float64Array(NO), oTrig = new Float64Array(NO);
  const oS = new Int32Array(NO);                // 0 wartet, 1 unterwegs, 2 getroffen/reagiert, 3 angekommen/weg
  const oA = new Float64Array(NO), oR = new Float64Array(NO);
  const oV = new Int32Array(NO);                // Variante / Seite
  const ws = new Float64Array(9);

  // Kartons
  const bS = new Int32Array(NB);                // 0 frei, 1 fliegt, 2 liegt, 3 geliefert (verschwindet in Tür)
  const bT = new Float64Array(NB), bSide = new Int32Array(NB);
  const bx0 = new Float64Array(NB), by0 = new Float64Array(NB);
  const bx = new Float64Array(NB), by = new Float64Array(NB), bLx = new Float64Array(NB), bLy = new Float64Array(NB);

  // ---------------- Grafik ----------------
  let gradCtx = null, roadGrad = null, beamGrad = null, vignGrad = null;
  const wallCols = ["#e8b04b", "#d9775a", "#f2d48a", "#c9894e", "#e7a38a", "#b9c27a"];
  const roofCols = ["#b5502f", "#c4623a", "#9a4a34", "#d98a52", "#b8684a"];
  const flowerCols = ["#e8394a", "#ffd34a", "#f28ac0", "#ffffff"];
  const boxNums = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
  const FONT_Q = "bold " + (720 * 0.045) + "px serif";
  const FONT_N = "bold " + (720 * 0.05) + "px serif";

  const rr = (a, b) => a + game.host.rnd.nextFloat() * (b - a);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // =====================================================================
  function reset() {
    const host = game.host;
    W = host.w; H = host.h; U = host.u;
    roadL = W * 0.26; roadR = W * 0.74; sw = U * 0.075;
    frontL = roadL - sw; frontR = roadR + sw;
    SY = H * 0.76;
    gradCtx = null;

    ended = false; playTime = 0; diff = 0; speed = U * 0.5; dist = 0;
    lives = 3; boxes = 10; streak = 0; deliveries = 0;
    invuln = 0; throwCd = 0; flashMiss = 0; flashEmpty = 0;
    px = W / 2; tx = px; vx = 0; tilt = 0; slip = 0; slipV = 0; spin = 0;
    steerId = -1; steerFx = 0; steerPx = 0;
    spawnAcc = 0; nextGap = U * 0.9; sinceBlocker = 99; pickupAcc = U * 2;
    noOrderRun = 0; roadScroll = 0;
    hUse.fill(0); oUse.fill(0); bS.fill(0);
    for (let s = 0; s <= 1; s++) {
      topY[s] = H + U * rr(0, 0.25);
      while (topY[s] > -U * 0.1) spawnHouse(s);
    }
    host.popup(W / 2, H * 0.45, "Andiamo!", "#ffd34a");
  }

  function spawnHouse(s) {
    const host = game.host;
    let k = -1;
    for (let i = 0; i < NH; i++) if (!hUse[s * NH + i]) { k = s * NH + i; break; }
    const len = U * rr(0.42, 0.66);
    const y = topY[s] - len - U * 0.03;
    topY[s] = y;
    if (k < 0) return;
    hUse[k] = 1; hy[k] = y; hl[k] = len;
    hCol[k] = host.rnd.nextInt(wallCols.length); hVar[k] = host.rnd.nextInt(1000);
    hA[k] = 0;
    // Bestellungen erst, wenn das Haus oberhalb des Bildes entsteht (Schonfrist am Anfang)
    const pOrder = 0.18 + 0.12 * diff;
    hOrd[k] = 0;
    if (playTime > 0.8 && (host.rnd.nextFloat() < pOrder || noOrderRun >= 6)) {
      hOrd[k] = 1; noOrderRun = 0;
    } else noOrderRun++;
  }

  const doorY = (k) => hy[k] + hl[k] * 0.5;
  const matX = (s) => s === 0 ? frontL + sw * 0.42 : frontR - sw * 0.42;
  const sideOf = (k) => k < NH ? 0 : 1;

  // =====================================================================
  function update(dt) {
    if (ended) return;
    const host = game.host;
    playTime += dt;
    diff = Math.min(1, playTime / 100);
    speed = U * (0.5 + 0.72 * diff + 0.004 * Math.max(0, playTime - 100));
    const dy = speed * dt;
    dist += dy; roadScroll = (roadScroll + dy) % (U * 0.12);
    if (invuln > 0) invuln -= dt;
    if (throwCd > 0) throwCd -= dt;
    if (flashMiss > 0) flashMiss -= dt;
    if (flashEmpty > 0) flashEmpty -= dt;

    // ---- Roller ----
    if (slip > 0) {
      slip -= dt;
      tx += slipV * dt; steerPx += slipV * dt;
      spin += dt * 14;
    } else spin *= 0.85;
    const minX = roadL + U * 0.04, maxX = roadR - U * 0.04;
    tx = clamp(tx, minX, maxX);
    const maxV = U * 1.9;
    vx = clamp((tx - px) * 16, -maxV, maxV);
    px = clamp(px + vx * dt, minX, maxX);
    tilt += (vx / maxV - tilt) * Math.min(1, dt * 10);

    // ---- Häuser ----
    for (let k = 0; k < 2 * NH; k++) {
      if (!hUse[k]) continue;
      hy[k] += dy; hA[k] += dt;
      if (hOrd[k] === 1 && doorY(k) > SY + U * 0.3 && !boxFlying(sideOf(k))) missOrder(k);
      if (hy[k] > H + U * 0.05) hUse[k] = 0;
    }
    for (let s = 0; s <= 1; s++) { topY[s] += dy; while (topY[s] > -U * 0.1) spawnHouse(s); }

    // ---- Kartons ----
    for (let i = 0; i < NB; i++) {
      const state = bS[i];
      if (state === 1) {
        bT[i] += dt; bLy[i] += dy;
        const f = Math.min(1, bT[i] / FLIGHT);
        bx[i] = bx0[i] + (bLx[i] - bx0[i]) * f;
        by[i] = by0[i] + (bLy[i] - by0[i]) * f;
        if (bT[i] >= FLIGHT) landBox(i);
      } else if (state === 2) {
        by[i] += dy; bT[i] += dt; if (by[i] > H + U * 0.1) bS[i] = 0;
      } else if (state === 3) {
        by[i] += dy; bT[i] += dt; if (bT[i] > 0.45) bS[i] = 0;
      }
    }

    // ---- Spawns ----
    spawnAcc += dy; sinceBlocker += dy; pickupAcc += dy;
    if (playTime > 2.2 && spawnAcc >= nextGap) {
      spawnAcc = 0;
      spawnObstacle(false);
      if (diff > 0.4 && host.rnd.nextFloat() < diff * 0.45) spawnObstacle(true);
      nextGap = U * (1.05 - 0.6 * diff) * rr(0.8, 1.25);
    }
    const pickGap = boxes <= 4 ? U * 2.4 : U * 4.4;
    if (playTime > 3 && pickupAcc >= pickGap && boxes < MAXBOX - 2) { pickupAcc = 0; spawnPickup(); }

    // ---- Hindernisse ----
    const hx = U * 0.032, hyh = U * 0.065;
    for (let i = 0; i < NO; i++) {
      if (!oUse[i]) continue;
      oA[i] += dt;
      const t = oT[i];
      if (t === CAT || t === BALL) {
        if (oS[i] === 0 && oy[i] > oTrig[i]) { oS[i] = 1; if (t === BALL) oA[i] = 0; }
        if (oS[i] === 1 || (oS[i] === 2 && oA[i] < 0.8 && t === BALL)) ox[i] += ovx[i] * dt;
        if (oS[i] === 2 && t === CAT && oA[i] > 0.7) ox[i] += ovx[i] * dt * 1.3;
        oR[i] += ovx[i] * dt / (U * 0.02);
      } else if (t === OMA) {
        if (oV[i] === 0) { // überquert
          if (oS[i] === 0 && oy[i] > oTrig[i]) oS[i] = 1;
          if (oS[i] === 1) {
            ox[i] += ovx[i] * dt;
            const dest = ovx[i] > 0 ? frontR - sw * 0.5 : frontL + sw * 0.5;
            if ((ovx[i] > 0 && ox[i] >= dest) || (ovx[i] < 0 && ox[i] <= dest)) { ox[i] = dest; oS[i] = 3; }
          }
        }
        oy[i] += ovy[i] * dt;
      } else if (t === ROWDY) {
        oy[i] += ovy[i] * dt;
        ox[i] = clamp(oBx[i] + Math.sin(oA[i] * (2.2 + diff * 1.4)) * U * 0.1, roadL + ow[i] * 0.6, roadR - ow[i] * 0.6);
      } else if (t === PIGEONS) {
        if (oS[i] === 0 && Math.abs(oy[i] - SY) < U * 0.42 && Math.abs(ox[i] - px) < U * 0.2) {
          oS[i] = 3; oA[i] = 0; host.sfx(9);
        }
      }
      oy[i] += dy;
      if (oy[i] - ol[i] > H + U * 0.1 || ox[i] < -U * 0.2 || ox[i] > W + U * 0.2) { oUse[i] = 0; continue; }

      // Kollision
      if (t === PIGEONS) continue;
      if (Math.abs(ox[i] - px) < ow[i] * 0.42 + hx && Math.abs(oy[i] - SY) < ol[i] * 0.42 + hyh) {
        if (t === PICKUP) {
          oUse[i] = 0;
          const add = Math.min(6, MAXBOX - boxes); boxes += add;
          host.addScore(2); host.sfx(3);
          host.popup(ox[i], oy[i] - U * 0.08, "+" + add, "#ffe08a");
          host.burst(ox[i], oy[i], "#ffc23a", 18);
        } else if (t === PUDDLE || t === OIL) {
          if (oS[i] === 0) {
            oS[i] = 2; oA[i] = 0;
            slip = t === OIL ? 0.75 : 0.4;
            slipV = (host.rnd.nextBoolean() ? 1 : -1) * U * (t === OIL ? 0.55 : 0.3);
            host.sfx(8);
            host.burst(px, SY, t === OIL ? "#6a5a8a" : "#8fd3ff", 14);
            if (t === OIL) host.popup(px, SY - U * 0.12, "Uiii!", "#ddccff");
          }
        } else if (oS[i] !== 2 && invuln <= 0) crash(i);
      }
    }
  }

  function boxFlying(s) {
    for (let i = 0; i < NB; i++) if (bS[i] === 1 && bSide[i] === s) return true;
    return false;
  }

  function loseLife() {
    const host = game.host;
    lives--;
    streak = 0;
    if (lives <= 0) {
      const first = !ended;
      ended = true; host.shake(0.8);
      if (first) host.gameOver();
    }
  }

  function missOrder(k) {
    const host = game.host;
    hOrd[k] = 3; hA[k] = 0;
    host.sfx(5); host.shake(0.3); flashMiss = 0.5;
    const s = sideOf(k);
    host.popup(s === 0 ? W * 0.13 : W * 0.87, Math.min(doorY(k), H * 0.9) - U * 0.06, "Mamma mia!", "#ff7a6a");
    loseLife();
  }

  function crash(i) {
    const host = game.host;
    oS[i] = 2; oA[i] = 0;
    invuln = 1.7;
    host.sfx(6);
    if (oT[i] === CAT || oT[i] === OMA) host.sfx(7);
    host.shake(0.55); flashMiss = 0.45;
    host.burst(px, SY - U * 0.03, "#ffd34a", 26);
    const pushDir = px >= ox[i] ? 1 : -1;
    tx = clamp(px + pushDir * U * 0.07, roadL + U * 0.04, roadR - U * 0.04); steerPx += pushDir * U * 0.07;
    const t = oT[i];
    const word = t === CAT ? "Fffff!" : t === OMA ? "Basta!" : t === ROWDY ? "Hehe!" : t === BALL ? "Ahi!" : "Ahia!";
    host.popup(ox[i], oy[i] - U * 0.1, word, "#ffffff");
    loseLife();
  }

  function freeO() { for (let i = 0; i < NO; i++) if (!oUse[i]) return i; return -1; }

  function spawnPickup() {
    const i = freeO(); if (i < 0) return;
    let x = rr(roadL + U * 0.07, roadR - U * 0.07);
    // nicht in eine Absperrung legen
    for (let j = 0; j < NO; j++) if (oUse[j] && (oT[j] === WORKS || oT[j] === VAN) && oy[j] < U * 0.6 &&
      Math.abs(x - ox[j]) < ow[j] * 0.5 + U * 0.06) {
      x = ox[j] < W / 2 ? roadR - U * 0.08 : roadL + U * 0.08;
    }
    initO(i, PICKUP, x, U * 0.09, U * 0.09);
  }

  function initO(i, t, x, w, l) {
    oUse[i] = 1; oT[i] = t; ox[i] = x; oBx[i] = x; ow[i] = w; ol[i] = l;
    oy[i] = -l * 0.5 - U * 0.06;
    ovx[i] = 0; ovy[i] = 0; oS[i] = 0; oA[i] = 0; oR[i] = 0; oV[i] = 0; oTrig[i] = 0;
  }

  function spawnObstacle(extra) {
    const host = game.host;
    const i = freeO(); if (i < 0) return;
    const pt = playTime;
    // Gewichte
    const wCat = 3;
    const wOma = pt > 4 ? 2 : 0;
    const wRow = pt > 14 ? 0.8 + 2 * diff : 0;
    const wWork = pt > 7 && !extra && sinceBlocker > U * 0.8 ? 1.6 + diff : 0;
    const wVan = pt > 22 && !extra && sinceBlocker > U * 0.8 ? 1 + diff : 0;
    const wPud = 1.1;
    const wOil = pt > 30 ? 0.9 * diff + 0.3 : 0;
    const wPig = 0.9;
    const wBall = pt > 18 ? 0.6 + 1.2 * diff : 0;
    const sum = wCat + wOma + wRow + wWork + wVan + wPud + wOil + wPig + wBall;
    let r = host.rnd.nextFloat() * sum;
    let t = CAT;
    ws[0] = wCat; ws[1] = wOma; ws[2] = wRow; ws[3] = wWork; ws[4] = wVan; ws[5] = wPud; ws[6] = wOil; ws[7] = wPig; ws[8] = wBall;
    for (let k = 0; k <= 8; k++) { if (r < ws[k]) { t = k; break; } r -= ws[k]; }
    const side = host.rnd.nextInt(2);
    const dir = side === 0 ? 1 : -1;
    const rw = roadR - roadL;
    switch (t) {
      case CAT:
        initO(i, CAT, side === 0 ? roadL - sw * 0.35 : roadR + sw * 0.35, U * 0.07, U * 0.095);
        ovx[i] = dir * U * (0.5 + 0.25 * diff);
        oTrig[i] = H * rr(0.22, 0.4);
        oV[i] = host.rnd.nextInt(3);
        break;
      case OMA:
        if (host.rnd.nextFloat() < 0.6) {
          initO(i, OMA, side === 0 ? frontL + sw * 0.5 : frontR - sw * 0.5, U * 0.1, U * 0.12);
          ovx[i] = dir * U * (0.12 + 0.05 * diff); oTrig[i] = H * rr(0.05, 0.22); oV[i] = 0;
        } else {
          initO(i, OMA, rr(roadL + U * 0.08, roadR - U * 0.08), U * 0.1, U * 0.13);
          ovy[i] = U * 0.05; oV[i] = 1;
        }
        break;
      case ROWDY:
        initO(i, ROWDY, rr(roadL + U * 0.12, roadR - U * 0.12), U * 0.07, U * 0.14);
        oy[i] = -U * 0.55;
        ovy[i] = U * (0.3 + 0.3 * diff);
        oV[i] = host.rnd.nextInt(2); // 0 Moped, 1 Skateboard
        oA[i] = rr(0, 6);
        break;
      case WORKS: {
        const center = diff > 0.35 && host.rnd.nextFloat() < 0.35;
        const ww = center ? U * 0.19 : U * rr(0.2, 0.27);
        const x = center ? W / 2 : side === 0 ? roadL + ww * 0.5 : roadR - ww * 0.5;
        initO(i, WORKS, x, ww, U * rr(0.15, 0.22));
        oV[i] = center ? 2 : side;
        sinceBlocker = 0;
        break;
      }
      case VAN:
        initO(i, VAN, side === 0 ? roadL + U * 0.095 : roadR - U * 0.095, U * 0.17, U * 0.32);
        oV[i] = side;
        sinceBlocker = 0;
        break;
      case PUDDLE: initO(i, PUDDLE, rr(roadL + U * 0.08, roadR - U * 0.08), U * 0.14, U * 0.1); break;
      case OIL: initO(i, OIL, rr(roadL + U * 0.08, roadR - U * 0.08), U * 0.13, U * 0.11); break;
      case PIGEONS: initO(i, PIGEONS, rr(roadL + U * 0.1, roadR - U * 0.1), U * 0.14, U * 0.1); oV[i] = 3 + host.rnd.nextInt(3); break;
      case BALL:
        initO(i, BALL, side === 0 ? roadL - sw * 0.45 : roadR + sw * 0.45, U * 0.045, U * 0.045);
        ovx[i] = dir * U * (0.75 + 0.25 * diff);
        oTrig[i] = H * rr(0.2, 0.36);
        oV[i] = side;
        break;
    }
    if (extra) oy[i] -= U * rr(0.25, 0.45);
    if (rw <= 0) oUse[i] = 0;
  }

  // =====================================================================
  function landBox(i) {
    const host = game.host;
    const s = bSide[i];
    let best = -1, bd = U * 0.12;
    for (let k = s * NH; k < s * NH + NH; k++) {
      if (!hUse[k]) continue;
      const d = Math.abs(doorY(k) - bLy[i]);
      if (d < bd) { bd = d; best = k; }
    }
    bx[i] = bLx[i]; by[i] = bLy[i]; bT[i] = 0;
    if (best >= 0 && hOrd[best] === 1) {
      hOrd[best] = 2; hA[best] = 0;
      streak++; deliveries++;
      const perfect = bd < U * 0.04;
      const pts = 10 + Math.min(streak, 10) * 2 + (perfect ? 15 : 0);
      host.addScore(pts);
      bS[i] = 3; by[i] = doorY(best);
      const tx0 = s === 0 ? W * 0.15 : W * 0.85;
      if (perfect) {
        host.sfx(2);
        host.popup(tx0, by[i] - U * 0.1, "Perfetto! +" + pts, "#ffe08a");
        host.burst(bLx[i], by[i], "#ffd34a", 26);
      } else {
        host.sfx(1);
        host.popup(tx0, by[i] - U * 0.1, "Grazie! +" + pts, "#b8f5b0");
        host.burst(bLx[i], by[i], "#7ddc6a", 16);
      }
      if (deliveries % 10 === 0 && lives < 3) {
        lives++;
        host.popup(W / 2, SY - U * 0.25, "+1 ♥", "#ff8a9a");
      }
    } else {
      bS[i] = 2;
      streak = 0;
      host.sfx(4);
      if (best >= 0 && hOrd[best] !== 2) { hOrd[best] = 4; hA[best] = 0; }
      host.popup(s === 0 ? W * 0.15 : W * 0.85, bLy[i] - U * 0.08, "No, grazie!", "#cccccc");
    }
  }

  function throwBox(s) {
    const host = game.host;
    if (throwCd > 0) return;
    if (boxes <= 0) {
      if (flashEmpty <= 0) { host.sfx(4); host.popup(px, SY - U * 0.15, "0!", "#ff7a6a"); }
      flashEmpty = 0.6; return;
    }
    let i = -1;
    for (let k = 0; k < NB; k++) if (bS[k] === 0) { i = k; break; }
    if (i < 0) for (let k = 0; k < NB; k++) if (bS[k] === 2) { i = k; break; }
    if (i < 0) return;
    throwCd = 0.16;
    boxes--;
    bS[i] = 1; bT[i] = 0; bSide[i] = s;
    bx0[i] = px; by0[i] = SY + U * 0.03;
    bLx[i] = matX(s); bLy[i] = SY - U * 0.04 - speed * FLIGHT;
    bx[i] = bx0[i]; by[i] = by0[i];
    host.sfx(0);
  }

  // =====================================================================
  function touchDown(id, x, y) {
    if (ended) return;
    if (x < roadL) throwBox(0);
    else if (x > roadR) throwBox(1);
    else { steerId = id; steerFx = x; steerPx = tx; }
  }
  function touchMove(id, x, y) {
    if (id !== steerId || ended) return;
    tx = clamp(steerPx + (x - steerFx) * 1.3, roadL + U * 0.04, roadR - U * 0.04);
  }
  function touchUp(id, x, y) { if (id === steerId) steerId = -1; }

  // ---------------- Zeichen-Helfer ----------------
  function fillRect(c, l, t, r, b) { c.fillRect(l, t, r - l, b - t); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ring(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, TAU); c.fill(); }
  function ovalArc(c, l, t, r, b, start, sweep) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, start * RAD, (start + sweep) * RAD); c.stroke(); }
  function roundRect(c, l, t, r, b, rad) {
    const q = Math.min(rad, (r - l) / 2, (b - t) / 2);
    c.beginPath();
    c.moveTo(l + q, t); c.lineTo(r - q, t); c.arcTo(r, t, r, t + q, q);
    c.lineTo(r, b - q); c.arcTo(r, b, r - q, b, q);
    c.lineTo(l + q, b); c.arcTo(l, b, l, b - q, q);
    c.lineTo(l, t + q); c.arcTo(l, t, l + q, t, q);
    c.closePath(); c.fill();
  }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function seg(c, x0, y0, x1, y1) { c.moveTo(x0, y0); c.lineTo(x1, y1); }
  function tri(c, x0, y0, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); }

  function makeGradients(c) {
    gradCtx = c;
    roadGrad = c.createLinearGradient(roadL, 0, roadR, 0);
    roadGrad.addColorStop(0, "#4a4550"); roadGrad.addColorStop(0.5, "#5c5662"); roadGrad.addColorStop(1, "#4a4550");
    beamGrad = c.createLinearGradient(0, 0, 0, -U * 0.32);
    beamGrad.addColorStop(0, "rgba(255,233,160,0.4)"); beamGrad.addColorStop(1, "rgba(255,233,160,0)");
    vignGrad = c.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, H * 0.62);
    vignGrad.addColorStop(0, "rgba(224,32,42,0)"); vignGrad.addColorStop(0.6, "rgba(224,32,42,0)"); vignGrad.addColorStop(1, "rgba(224,32,42,0.8)");
  }

  // =====================================================================
  function render(c) {
    const t = game.host.time;
    if (gradCtx !== c) makeGradients(c);
    c.lineCap = "round"; c.lineJoin = "round"; c.textAlign = "center";
    // Hintergrund (Häuserblöcke-Untergrund = schattige Gassen)
    c.fillStyle = "#3a2620"; c.fillRect(0, 0, W, H);
    // Gehwege
    c.fillStyle = "#b8a58c";
    fillRect(c, frontL, 0, roadL, H); fillRect(c, roadR, 0, frontR, H);
    // Gehwegplatten
    const slab = U * 0.06;
    let yy = (roadScroll % slab) - slab;
    c.strokeStyle = "rgba(112,90,68,0.333)"; c.lineWidth = U * 0.004;
    c.beginPath();
    while (yy < H) {
      seg(c, frontL, yy, roadL, yy);
      seg(c, roadR, yy, frontR, yy);
      yy += slab;
    }
    c.stroke();
    // Straße
    c.fillStyle = roadGrad; fillRect(c, roadL, 0, roadR, H);
    drawCobbles(c);
    // Bordsteinkanten
    c.fillStyle = "#dccfb8";
    fillRect(c, roadL - U * 0.008, 0, roadL, H); fillRect(c, roadR, 0, roadR + U * 0.008, H);
    // Rinne in der Mitte
    c.strokeStyle = "rgba(0,0,0,0.2)"; c.lineWidth = U * 0.012;
    line(c, W / 2, 0, W / 2, H);

    // Häuser
    for (let k = 0; k < 2 * NH; k++) if (hUse[k]) drawHouse(c, k, t);
    // Liegende Kartons
    for (let i = 0; i < NB; i++) if (bS[i] === 2) drawBox(c, bx[i], by[i], 0.85, 0.3, 255);
    for (let i = 0; i < NB; i++) if (bS[i] === 3) {
      const f = 1 - bT[i] / 0.45;
      drawBox(c, bx[i], by[i], 0.8 * f + 0.2, 0, Math.trunc(255 * f));
    }
    // Zielmarken
    drawAim(c, t);

    // Bodenobjekte zuerst
    for (let i = 0; i < NO; i++) if (oUse[i] && (oT[i] === PUDDLE || oT[i] === OIL)) drawSlick(c, i, t);
    for (let i = 0; i < NO; i++) if (oUse[i] && (oT[i] === WORKS || oT[i] === VAN)) { if (oT[i] === WORKS) drawWorks(c, i, t); else drawVan(c, i, t); }
    for (let i = 0; i < NO; i++) if (oUse[i] && oT[i] === PICKUP) drawPickup(c, i, t);
    for (let i = 0; i < NO; i++) if (oUse[i]) switch (oT[i]) {
      case CAT: drawCat(c, i, t); break;
      case OMA: drawOma(c, i, t); break;
      case BALL: drawBall(c, i, t); break;
      case PIGEONS: drawPigeons(c, i, t); break;
    }
    for (let i = 0; i < NO; i++) if (oUse[i] && oT[i] === ROWDY) drawRowdy(c, i, t);

    // Roller
    if (!(invuln > 0 && (Math.trunc(invuln * 10) % 2 === 0))) drawScooter(c, t);
    // fliegende Kartons
    for (let i = 0; i < NB; i++) if (bS[i] === 1) {
      const f = Math.min(1, bT[i] / FLIGHT);
      const sc = 0.85 + Math.sin(f * PI) * 0.55;
      drawBox(c, bx[i], by[i] - Math.sin(f * PI) * U * 0.05, sc, f * 6, 255);
    }
    // Reaktionsblasen
    for (let i = 0; i < NO; i++) if (oUse[i] && oS[i] === 2 && oA[i] < 1.4 && oT[i] !== PUDDLE && oT[i] !== OIL) drawBubble(c, i);

    // Vorwarnungen am oberen Rand
    for (let i = 0; i < NO; i++) {
      if (!oUse[i]) continue;
      const tt = oT[i];
      if ((tt === ROWDY || tt === WORKS || tt === VAN) && oy[i] + ol[i] * 0.5 < H * 0.06) drawWarn(c, ox[i], H * 0.1, t);
    }

    // HUD
    drawHud(c, t);
    if (flashMiss > 0) {
      c.globalAlpha = Math.trunc(255 * Math.min(1, flashMiss * 2)) / 255;
      c.fillStyle = vignGrad; c.fillRect(0, 0, W, H);
      c.globalAlpha = 1;
    }
  }

  function drawCobbles(c) {
    const rowH = U * 0.04, colW = U * 0.06;
    let y = (roadScroll % (rowH * 2)) - rowH * 2;
    let row = 0;
    c.strokeStyle = "rgba(32,26,36,0.251)"; c.lineWidth = U * 0.005;
    c.beginPath();
    while (y < H) {
      seg(c, roadL, y, roadR, y);
      const off = row % 2 === 0 ? 0 : colW * 0.5;
      let x = roadL + off + colW * 0.5;
      while (x < roadR) {
        seg(c, x, y + rowH * 0.15, x, y + rowH * 0.85);
        x += colW;
      }
      y += rowH; row++;
    }
    c.stroke();
  }

  // ---------------- Häuser ----------------
  function drawHouse(c, k, t) {
    const s = sideOf(k);
    const y0 = hy[k], y1 = y0 + hl[k];
    if (y1 < 0 || y0 > H) return;
    const x0 = s === 0 ? 0 : frontR;
    const x1 = s === 0 ? frontL : W;
    const v = hVar[k];
    const front = s === 0 ? x1 : x0;
    const dir = s === 0 ? -1 : 1;        // von der Front nach hinten
    // Fassadenstreifen (Hauswand von oben)
    c.fillStyle = wallCols[hCol[k]];
    fillRect(c, x0, y0, x1, y1);
    // Dach
    const inset = U * 0.03;
    const rx0 = s === 0 ? x0 : x0 + inset;
    const rx1 = s === 0 ? x1 - inset : x1;
    const ridge = (rx0 + rx1) * 0.5;
    c.fillStyle = roofCols[v % roofCols.length];
    fillRect(c, rx0, y0 + U * 0.008, rx1, y1 - U * 0.008);
    // dunklere hintere Dachhälfte
    c.fillStyle = "rgba(0,0,0,0.2)";
    if (s === 0) fillRect(c, rx0, y0 + U * 0.008, ridge, y1 - U * 0.008);
    else fillRect(c, ridge, y0 + U * 0.008, rx1, y1 - U * 0.008);
    // Ziegelreihen
    let n = 0;
    let xx = rx0 + U * 0.018;
    c.strokeStyle = "rgba(0,0,0,0.188)"; c.lineWidth = U * 0.003;
    c.beginPath();
    while (xx < rx1 - U * 0.005 && n < 200) {
      seg(c, xx, y0 + U * 0.012, xx, y1 - U * 0.012);
      n += 4;
      xx += U * 0.018;
    }
    c.stroke();
    c.strokeStyle = "rgba(255,224,192,0.333)"; c.lineWidth = U * 0.006;
    line(c, ridge, y0 + U * 0.01, ridge, y1 - U * 0.01);
    // Schornstein / Dachterrasse
    const cy = y0 + hl[k] * (0.2 + (v % 7) * 0.02);
    if (v % 3 === 0) {
      c.fillStyle = "#8e5a40";
      fillRect(c, ridge + dir * U * 0.02 - U * 0.015, cy - U * 0.015, ridge + dir * U * 0.02 + U * 0.015, cy + U * 0.015);
      c.fillStyle = "#3a2620"; circle(c, ridge + dir * U * 0.02, cy, U * 0.008);
    } else if (v % 5 === 2) {
      const tx0 = ridge + dir * U * 0.005, ty = y0 + hl[k] * 0.62;
      c.fillStyle = "#e6d3b0";
      fillRect(c, Math.min(tx0, tx0 + dir * U * 0.085), ty - U * 0.06, Math.max(tx0, tx0 + dir * U * 0.085), ty + U * 0.06);
      const ux = tx0 + dir * U * 0.045;
      for (let j = 0; j < 8; j++) {
        c.fillStyle = j % 2 === 0 ? "#e0412e" : "#ffffff";
        const a0 = (j * 45 + v) * RAD;
        c.beginPath(); c.moveTo(ux, ty); c.arc(ux, ty, U * 0.035, a0, a0 + 45 * RAD); c.closePath(); c.fill();
      }
      c.fillStyle = "#6b3a22"; circle(c, ux, ty, U * 0.005);
    } else if (v % 3 === 1) {
      c.fillStyle = "#5d9c4a"; circle(c, ridge + dir * U * 0.03, y1 - hl[k] * 0.22, U * 0.022);
      c.fillStyle = "#7dbe5e"; circle(c, ridge + dir * U * 0.025, y1 - hl[k] * 0.22 - U * 0.006, U * 0.013);
    }
    // Blumenkästen an der Front
    const fx = front + dir * U * 0.01;
    let fy = y0 + U * 0.05;
    let fi = v;
    while (fy < y1 - U * 0.04) {
      if (Math.abs(fy - (y0 + hl[k] * 0.5)) > U * 0.07) {
        c.fillStyle = "#5d9c4a"; fillRect(c, fx - U * 0.006, fy - U * 0.018, fx + U * 0.006, fy + U * 0.018);
        c.fillStyle = flowerCols[fi % flowerCols.length];
        circle(c, fx, fy - U * 0.01, U * 0.006); circle(c, fx, fy + U * 0.01, U * 0.006);
        fi++;
      }
      fy += U * 0.09;
    }
    // Tür + Markise + Fußmatte
    const dY = y0 + hl[k] * 0.5;
    const ord = hOrd[k];
    c.fillStyle = "#6b3a22";
    fillRect(c, Math.min(front, front - dir * U * 0.012), dY - U * 0.028, Math.max(front, front - dir * U * 0.012), dY + U * 0.028);
    // Markise (gestreift)
    const aw = U * 0.03;
    for (let j = 0; j < 4; j++) {
      c.fillStyle = j % 2 === 0 ? (v % 2 === 0 ? "#2e7d4f" : "#c8303a") : "#f6eedc";
      const a0 = dY - U * 0.04 + j * U * 0.02;
      fillRect(c, Math.min(front, front - dir * aw), a0, Math.max(front, front - dir * aw), a0 + U * 0.02);
    }
    // Fußmatte auf dem Gehweg
    const mx = matX(s);
    c.fillStyle = ord === 1 ? "#9c6b3f" : "#7a5a3c";
    roundRect(c, mx - sw * 0.3, dY - U * 0.03, mx + sw * 0.3, dY + U * 0.03, U * 0.006);

    // Bestellmarke auf dem Dach (Form-codiert)
    const mxk = front + dir * U * 0.075;
    if (ord === 1) {
      const pulse = 1 + 0.12 * Math.sin(t * 7 + k);
      c.strokeStyle = "rgba(255,255,255,0.8)"; c.lineWidth = U * 0.006;
      ring(c, mxk, dY, U * 0.05 * pulse + U * 0.008 * ((t * 2 + k) % 1) * 4);
      drawPizza(c, mxk, dY, U * 0.042 * pulse);
      // Zeiger zur Tür
      tri(c, mxk - dir * U * 0.045, dY - U * 0.015, mxk - dir * U * 0.07, dY, mxk - dir * U * 0.045, dY + U * 0.015);
      c.fillStyle = "rgba(255,255,255,0.933)"; c.fill();
    } else if (ord === 2) {
      const a = Math.min(1, hA[k] * 4);
      c.fillStyle = "#3fa34d"; circle(c, mxk, dY, U * 0.036 * a);
      c.strokeStyle = "#ffffff"; c.lineWidth = U * 0.009;
      line(c, mxk - U * 0.016, dY, mxk - U * 0.004, dY + U * 0.013);
      line(c, mxk - U * 0.004, dY + U * 0.013, mxk + U * 0.018, dY - U * 0.014);
      if (hA[k] < 1.2) { // Herzchen steigen auf
        const hyy = dY - hA[k] * U * 0.12;
        c.fillStyle = "#ff6b8a"; c.globalAlpha = Math.max(0, Math.trunc(255 * (1 - hA[k] / 1.2))) / 255;
        drawHeart(c, mxk + dir * U * 0.03, hyy, U * 0.018);
        c.globalAlpha = 1;
      }
    } else if (ord === 3) {
      c.fillStyle = "#5e5a60"; circle(c, mxk, dY, U * 0.034);
      c.strokeStyle = "#ff6b5e"; c.lineWidth = U * 0.009;
      line(c, mxk - U * 0.014, dY - U * 0.014, mxk + U * 0.014, dY + U * 0.014);
      line(c, mxk + U * 0.014, dY - U * 0.014, mxk - U * 0.014, dY + U * 0.014);
    } else if (ord === 4) {
      if (hA[k] < 1.2) { // Bewohner verwundert: Fragezeichen-Blase
        c.fillStyle = "rgba(255,255,255,0.933)"; circle(c, mxk, dY, U * 0.03);
        c.fillStyle = "#5a3a2a"; c.font = FONT_Q;
        c.fillText("?", mxk, dY + U * 0.016);
      }
    }
  }

  function drawPizza(c, x, y, r) {
    c.fillStyle = "#d89a4a"; circle(c, x, y, r);
    c.fillStyle = "#f5c94a"; circle(c, x, y, r * 0.8);
    c.fillStyle = "#e0412e";
    circle(c, x - r * 0.35, y - r * 0.25, r * 0.17);
    circle(c, x + r * 0.3, y - r * 0.3, r * 0.15);
    circle(c, x + r * 0.05, y + r * 0.38, r * 0.17);
    circle(c, x + r * 0.42, y + r * 0.2, r * 0.12);
    c.fillStyle = "#3e8e3a";
    circle(c, x - r * 0.3, y + r * 0.25, r * 0.1);
    c.strokeStyle = "rgba(160,96,42,0.4)"; c.lineWidth = r * 0.07;
    line(c, x - r * 0.8, y, x + r * 0.8, y);
    line(c, x, y - r * 0.8, x, y + r * 0.8);
  }

  function drawHeart(c, x, y, s) {
    circle(c, x - s * 0.5, y - s * 0.2, s * 0.55);
    circle(c, x + s * 0.5, y - s * 0.2, s * 0.55);
    tri(c, x - s * 1.02, y, x + s * 1.02, y, x, y + s * 1.1); c.fill();
  }

  function drawBox(c, x, y, sc, rot, alpha) {
    if (alpha <= 0) return;
    const s = U * 0.032 * sc;
    c.save(); c.translate(x, y); c.rotate(rot * 57.3 * RAD);
    c.fillStyle = "#000000"; c.globalAlpha = Math.trunc(alpha / 4) / 255;
    fillRect(c, -s + U * 0.006, -s + U * 0.008, s + U * 0.006, s + U * 0.008);
    c.globalAlpha = alpha / 255;
    c.fillStyle = "#f3e6cc";
    fillRect(c, -s, -s, s, s);
    c.strokeStyle = "#b89870"; c.lineWidth = s * 0.12;
    c.strokeRect(-s, -s, s * 2, s * 2);
    c.fillStyle = "#e0412e";
    circle(c, 0, 0, s * 0.45);
    c.fillStyle = "#f3e6cc";
    circle(c, 0, 0, s * 0.2);
    c.restore();
  }

  function drawAim(c, t) {
    const ay = SY - U * 0.04;
    for (let s = 0; s <= 1; s++) {
      // leuchtet, wenn ein Wurf jetzt eine offene Bestellung trifft
      let hot = false;
      const land = ay - speed * FLIGHT;
      for (let k = s * NH; k < s * NH + NH; k++) if (hUse[k] && hOrd[k] === 1 && Math.abs(doorY(k) - land) < U * 0.1) hot = true;
      const mx = matX(s);
      const dir = s === 0 ? -1 : 1;
      const a = hot ? 230 : 90;
      const sz = hot ? U * (0.026 + 0.004 * Math.sin(t * 20)) : U * 0.02;
      c.fillStyle = hot ? "#ffe08a" : "#ffffff"; c.globalAlpha = a / 255;
      c.beginPath();
      c.moveTo(mx + dir * sz, ay);
      c.lineTo(mx - dir * sz * 0.4, ay - sz);
      c.lineTo(mx - dir * sz * 0.1, ay);
      c.lineTo(mx - dir * sz * 0.4, ay + sz);
      c.closePath(); c.fill();
      c.globalAlpha = 1;
      if (hot && deliveries === 0 && playTime < 25) {
        const hxp = s === 0 ? roadL * 0.5 : (roadR + W) * 0.5;
        const ph = (t * 1.8) % 1;
        c.strokeStyle = "#ffe08a"; c.globalAlpha = Math.trunc(255 * (1 - ph)) / 255; c.lineWidth = U * 0.01;
        ring(c, hxp, ay, U * (0.03 + 0.07 * ph)); c.globalAlpha = 1;
        c.fillStyle = "#ffe08a"; circle(c, hxp, ay, U * 0.025);
      }
    }
  }

  // ---------------- Roller ----------------
  function drawScooter(c, t) {
    c.save();
    c.translate(px, SY);
    c.rotate((tilt * 14 + Math.sin(spin) * 25 * Math.min(1, Math.max(0, slip) * 3)) * RAD);
    c.scale(1.25, 1.25);
    // Scheinwerferkegel
    c.beginPath(); c.moveTo(-U * 0.012, -U * 0.07); c.lineTo(-U * 0.09, -U * 0.36); c.lineTo(U * 0.09, -U * 0.36); c.lineTo(U * 0.012, -U * 0.07); c.closePath();
    c.fillStyle = beamGrad; c.fill();
    // Abgaswölkchen
    c.fillStyle = "#ddd6cc";
    for (let j = 0; j < 3; j++) {
      const ph = (t * 2.5 + j / 3) % 1;
      c.globalAlpha = Math.trunc(110 * (1 - ph)) / 255;
      circle(c, U * 0.018 + Math.sin(j * 2.1 + t) * U * 0.01, U * 0.075 + ph * U * 0.08, U * (0.008 + ph * 0.012));
    }
    c.globalAlpha = 1;
    // Schatten
    c.fillStyle = "rgba(0,0,0,0.333)"; oval(c, -U * 0.036, -U * 0.06, U * 0.044, U * 0.075);
    // Räder
    c.fillStyle = "#222222";
    roundRect(c, -U * 0.011, -U * 0.075, U * 0.011, -U * 0.04, U * 0.008);
    roundRect(c, -U * 0.012, U * 0.04, U * 0.012, U * 0.075, U * 0.008);
    // Karosserie
    c.fillStyle = "#d8352b";
    oval(c, -U * 0.03, -U * 0.055, U * 0.03, U * 0.062);
    c.fillStyle = "#f0584a";
    oval(c, -U * 0.018, -U * 0.05, U * 0.01, U * 0.03);
    // Lenker
    c.strokeStyle = "#333333"; c.lineWidth = U * 0.008;
    line(c, -U * 0.038, -U * 0.038, U * 0.038, -U * 0.038);
    c.fillStyle = "#111111";
    circle(c, -U * 0.04, -U * 0.038, U * 0.007); circle(c, U * 0.04, -U * 0.038, U * 0.007);
    c.fillStyle = "#fff2b0"; circle(c, 0, -U * 0.058, U * 0.008);
    // Kartonstapel auf dem Gepäckträger
    const stack = Math.min(3, boxes);
    for (let j = 0; j < stack; j++) {
      const o = j * U * 0.004;
      c.fillStyle = "#b89870"; fillRect(c, -U * 0.026 - o, U * 0.02 - o, U * 0.026 - o, U * 0.07 - o);
      c.fillStyle = "#f3e6cc"; fillRect(c, -U * 0.023 - o, U * 0.023 - o, U * 0.023 - o, U * 0.067 - o);
    }
    if (stack > 0) { c.fillStyle = "#e0412e"; circle(c, -U * 0.008, U * 0.037, U * 0.009); }
    // Fahrer: Schultern + Helm
    c.fillStyle = "#2e7d4f";
    oval(c, -U * 0.03, -U * 0.02, U * 0.03, U * 0.016);
    c.fillStyle = "#f6eedc";
    fillRect(c, -U * 0.012, -U * 0.02, U * 0.012, U * 0.016);
    // Arme zum Lenker
    c.strokeStyle = "#2e7d4f"; c.lineWidth = U * 0.01;
    line(c, -U * 0.024, -U * 0.008, -U * 0.034, -U * 0.036);
    line(c, U * 0.024, -U * 0.008, U * 0.034, -U * 0.036);
    c.fillStyle = "#ffffff"; circle(c, 0, -U * 0.006, U * 0.02);
    c.fillStyle = "#d8352b"; fillRect(c, -U * 0.006, -U * 0.026, U * 0.006, U * 0.014);
    c.fillStyle = "#2a2a40"; fillRect(c, -U * 0.014, -U * 0.026, U * 0.014, -U * 0.017);
    c.restore();
  }

  // ---------------- Hindernisse ----------------
  function drawCat(c, i, t) {
    const x = ox[i], y = oy[i];
    const moving = oS[i] === 1 || (oS[i] === 2 && oA[i] > 0.7);
    const col = oV[i] === 0 ? "#f09a3e" : oV[i] === 1 ? "#8a8a92" : "#3a3236";
    const stripe = oV[i] === 0 ? "#c46a1e" : oV[i] === 1 ? "#5e5e66" : "#ffffff";
    const dir = ovx[i] > 0 ? 1 : -1;
    c.save(); c.translate(x, y);
    const puff = oS[i] === 2 && oA[i] < 0.7 ? 1.6 : 1.3;
    c.scale(puff, puff);
    c.fillStyle = "rgba(0,0,0,0.267)"; oval(c, -U * 0.032, -U * 0.016, U * 0.034, U * 0.024);
    if (moving) {
      const leg = Math.sin(t * 30) * U * 0.01;
      // Schwanz
      c.strokeStyle = col; c.lineWidth = U * 0.008;
      line(c, -dir * U * 0.025, 0, -dir * U * 0.048, -U * 0.012 + leg);
      c.fillStyle = col; oval(c, -U * 0.03, -U * 0.014, U * 0.03, U * 0.014);
      c.strokeStyle = stripe; c.lineWidth = U * 0.004;
      line(c, -U * 0.008, -U * 0.012, -U * 0.008, U * 0.012); line(c, U * 0.006, -U * 0.012, U * 0.006, U * 0.012);
      c.fillStyle = col; circle(c, dir * U * 0.03, 0, U * 0.015);
      tri(c, dir * U * 0.028, -U * 0.01, dir * U * 0.038, -U * 0.024, dir * U * 0.042, -U * 0.006); c.fill();
      tri(c, dir * U * 0.028, U * 0.01, dir * U * 0.038, U * 0.024, dir * U * 0.042, U * 0.006); c.fill();
    } else {
      // sitzend, schaut zur Straße, Schwanz wippt
      c.strokeStyle = col; c.lineWidth = U * 0.008;
      const sw2 = Math.sin(t * 5 + i) * U * 0.012;
      line(c, 0, U * 0.015, -dir * U * 0.02 + sw2, U * 0.032);
      c.fillStyle = col; circle(c, 0, U * 0.006, U * 0.02);
      circle(c, dir * U * 0.004, -U * 0.016, U * 0.016);
      tri(c, -U * 0.015, -U * 0.022, -U * 0.012, -U * 0.04, -U * 0.002, -U * 0.028); c.fill();
      tri(c, U * 0.015, -U * 0.022, U * 0.012, -U * 0.04, U * 0.002, -U * 0.028); c.fill();
      c.fillStyle = "#2a2a2a";
      circle(c, -U * 0.006, -U * 0.016, U * 0.003); circle(c, U * 0.008, -U * 0.016, U * 0.003);
      c.fillStyle = "#f28aa0"; circle(c, U * 0.001, -U * 0.009, U * 0.0025);
    }
    if (oS[i] === 2 && oA[i] < 0.7) { // gesträubtes Fell
      c.strokeStyle = col; c.lineWidth = U * 0.004;
      for (let j = 0; j < 8; j++) {
        const a = j * 0.785 + t * 2;
        line(c, Math.cos(a) * U * 0.02, Math.sin(a) * U * 0.014, Math.cos(a) * U * 0.036, Math.sin(a) * U * 0.026);
      }
    }
    c.restore();
  }

  function drawOma(c, i, t) {
    const x = ox[i], y = oy[i];
    const crossing = oV[i] === 0;
    const walking = (crossing && oS[i] === 1) || !crossing;
    const bob = walking ? Math.sin(t * 8 + i) * U * 0.003 : 0;
    c.save(); c.translate(x, y + bob); c.scale(1.3, 1.3);
    // Rollator vor ihr (in Laufrichtung)
    const fdx = crossing ? (ovx[i] > 0 ? 1 : -1) : 0;
    const fdy = crossing ? 0 : 1;
    c.save();
    if (crossing) c.rotate((fdx > 0 ? -90 : 90) * RAD);
    // lokale Achse: Laufrichtung = +y
    c.fillStyle = "rgba(0,0,0,0.267)"; oval(c, -U * 0.04, -U * 0.02, U * 0.045, U * 0.075);
    c.strokeStyle = "#9aa6b5"; c.lineWidth = U * 0.006;
    c.strokeRect(-U * 0.03, U * 0.022, U * 0.06, U * 0.04);
    c.fillStyle = "#404040";
    circle(c, -U * 0.03, U * 0.062, U * 0.006); circle(c, U * 0.03, U * 0.062, U * 0.006);
    circle(c, -U * 0.03, U * 0.022, U * 0.006); circle(c, U * 0.03, U * 0.022, U * 0.006);
    // Korb mit Brot
    c.fillStyle = "#c79a5a"; fillRect(c, -U * 0.018, U * 0.035, U * 0.018, U * 0.058);
    c.fillStyle = "#e8c07a"; oval(c, -U * 0.014, U * 0.03, U * 0.004, U * 0.062);
    // Körper (Kleid) + Schal
    c.fillStyle = "#9b6fc2"; oval(c, -U * 0.03, -U * 0.024, U * 0.03, U * 0.022);
    c.fillStyle = "#e87aa0"; fillRect(c, -U * 0.02, -U * 0.004, U * 0.02, U * 0.008);
    // Arme zum Rollator
    c.strokeStyle = "#9b6fc2"; c.lineWidth = U * 0.008;
    line(c, -U * 0.022, U * 0.004, -U * 0.026, U * 0.024); line(c, U * 0.022, U * 0.004, U * 0.026, U * 0.024);
    c.restore();
    // Kopf: graue Haare mit Dutt, Gesicht Richtung Spieler
    c.fillStyle = "#f2c9a8"; circle(c, 0 + fdx * U * 0.006, U * 0.004 + fdy * U * 0.004, U * 0.016);
    c.fillStyle = "#dadadf"; circle(c, -fdx * U * 0.004, -U * 0.004 - fdy * U * 0.004, U * 0.015);
    circle(c, -fdx * U * 0.014, -U * 0.012 - fdy * U * 0.01, U * 0.008);
    // Brille
    c.strokeStyle = "#404040"; c.lineWidth = U * 0.0025;
    ring(c, -U * 0.006 + fdx * U * 0.008, U * 0.01, U * 0.005); ring(c, U * 0.006 + fdx * U * 0.008, U * 0.01, U * 0.005);
    // schimpfend: Fäustchen/Handtasche schwingt
    if (oS[i] === 2 && oA[i] < 1.4) {
      const sw2 = Math.sin(oA[i] * 18) * U * 0.012;
      c.fillStyle = "#7a3e5a"; roundRect(c, U * 0.03 + sw2, -U * 0.03, U * 0.05 + sw2, -U * 0.012, U * 0.004);
    }
    c.restore();
  }

  function drawRowdy(c, i, t) {
    const x = ox[i], y = oy[i];
    c.save(); c.translate(x, y); c.scale(1.2, 1.2);
    // fährt nach unten (auf den Spieler zu): Kopf zeigt nach unten
    c.rotate(Math.cos(oA[i] * (2.2 + diff * 1.4)) * 14 * RAD);
    c.fillStyle = "rgba(0,0,0,0.267)"; oval(c, -U * 0.03, -U * 0.055, U * 0.036, U * 0.068);
    if (oV[i] === 0) {
      c.fillStyle = "#222222";
      roundRect(c, -U * 0.009, -U * 0.064, U * 0.009, -U * 0.034, U * 0.006);
      roundRect(c, -U * 0.009, U * 0.034, U * 0.009, U * 0.064, U * 0.006);
      c.fillStyle = "#3fb0a0"; oval(c, -U * 0.022, -U * 0.048, U * 0.022, U * 0.05);
      c.strokeStyle = "#333333"; c.lineWidth = U * 0.007;
      line(c, -U * 0.03, U * 0.036, U * 0.03, U * 0.036);
      c.fillStyle = "#fff2b0"; circle(c, 0, U * 0.055, U * 0.007);
    } else {
      c.fillStyle = "#e8a030"; roundRect(c, -U * 0.017, -U * 0.055, U * 0.017, U * 0.055, U * 0.015);
      c.fillStyle = "#222222";
      circle(c, -U * 0.014, -U * 0.038, U * 0.005); circle(c, U * 0.014, -U * 0.038, U * 0.005);
      circle(c, -U * 0.014, U * 0.038, U * 0.005); circle(c, U * 0.014, U * 0.038, U * 0.005);
    }
    // Fahrer mit verkehrter Kappe, grinst
    c.fillStyle = "#f2c14a"; oval(c, -U * 0.026, -U * 0.012, U * 0.026, U * 0.016);
    c.fillStyle = "#e9b48e"; circle(c, 0, U * 0.008, U * 0.016);
    c.fillStyle = "#2850b0"; circle(c, 0, U * 0.001, U * 0.015);
    fillRect(c, -U * 0.01, -U * 0.024, U * 0.01, -U * 0.008);
    c.fillStyle = "#222222";
    circle(c, -U * 0.006, U * 0.014, U * 0.0028); circle(c, U * 0.006, U * 0.014, U * 0.0028);
    c.strokeStyle = "#702020"; c.lineWidth = U * 0.003;
    ovalArc(c, -U * 0.008, U * 0.012, U * 0.008, U * 0.024, 20, 140);
    c.restore();
  }

  function drawWorks(c, i, t) {
    const x0 = ox[i] - ow[i] * 0.5, x1 = ox[i] + ow[i] * 0.5;
    const y0 = oy[i] - ol[i] * 0.5, y1 = oy[i] + ol[i] * 0.5;
    // Vorwarnschild auf dem Gehweg weiter vorne
    const sx = oV[i] === 1 ? roadR + sw * 0.5 : roadL - sw * 0.5;
    const sgY = y1 + U * 0.38;
    if (sgY > -U * 0.05 && sgY < H + U * 0.05) drawSign(c, sx, sgY, t);
    if (oV[i] === 2) drawSign(c, roadR + sw * 0.5, sgY, t);
    // Grube
    c.fillStyle = "#2a1e18"; oval(c, x0 + ow[i] * 0.18, y0 + ol[i] * 0.22, x1 - ow[i] * 0.18, y1 - ol[i] * 0.22);
    c.fillStyle = "#8a6a4a"; oval(c, x0 + ow[i] * 0.55, y0 + ol[i] * 0.15, x1 - ow[i] * 0.05, y0 + ol[i] * 0.5);
    // Absperrbaken rot/weiß (oben und unten)
    const bh = U * 0.022;
    drawBarrier(c, x0, y0, x1, y0 + bh);
    drawBarrier(c, x0, y1 - bh, x1, y1);
    // Kegel an den Ecken
    drawCone(c, x0 + U * 0.012, oy[i]); drawCone(c, x1 - U * 0.012, oy[i]);
    // Blinklampen
    const on = (Math.trunc(t * 3 + i) % 2) === 0;
    c.fillStyle = on ? "#ffd34a" : "#8a6a20";
    circle(c, x0 + U * 0.01, y0 + bh * 0.5, U * 0.008); circle(c, x1 - U * 0.01, y0 + bh * 0.5, U * 0.008);
  }

  function drawBarrier(c, x0, y0, x1, y1) {
    c.fillStyle = "#ffffff"; fillRect(c, x0, y0, x1, y1);
    c.fillStyle = "#e0302a";
    const sw2 = U * 0.03;
    let x = x0, j = 0;
    while (x < x1) {
      if (j % 2 === 0) fillRect(c, x, y0, Math.min(x1, x + sw2), y1);
      x += sw2; j++;
    }
    c.strokeStyle = "rgba(0,0,0,0.4)"; c.lineWidth = U * 0.003; c.strokeRect(x0, y0, x1 - x0, y1 - y0);
  }

  function drawCone(c, x, y) {
    c.fillStyle = "rgba(0,0,0,0.267)"; circle(c, x + U * 0.004, y + U * 0.005, U * 0.018);
    c.fillStyle = "#ff7a1a"; circle(c, x, y, U * 0.017);
    c.fillStyle = "#ffffff"; circle(c, x, y, U * 0.011);
    c.fillStyle = "#ff7a1a"; circle(c, x, y, U * 0.006);
  }

  function drawSign(c, x, y, t) {
    const s = U * 0.03 * (1 + 0.08 * Math.sin(t * 8));
    tri(c, x, y - s, x + s * 1.05, y + s * 0.8, x - s * 1.05, y + s * 0.8);
    c.fillStyle = "#ffffff"; c.fill();
    c.strokeStyle = "#e0302a"; c.lineWidth = U * 0.006; c.stroke();
    // Bauarbeiter-Symbol: Schaufel-Strich
    c.strokeStyle = "#222222"; c.lineWidth = U * 0.005;
    line(c, x - s * 0.3, y + s * 0.5, x + s * 0.3, y - s * 0.2);
    c.fillStyle = "#222222"; circle(c, x + s * 0.1, y - s * 0.1, s * 0.14);
  }

  function drawWarn(c, x, y, t) {
    const a = (Math.trunc(t * 6) % 2) === 0 ? 255 : 150;
    const s = U * 0.035;
    c.globalAlpha = a / 255;
    tri(c, x, y - s, x + s * 1.1, y + s * 0.85, x - s * 1.1, y + s * 0.85);
    c.fillStyle = "#ffd34a"; c.fill();
    c.strokeStyle = "#2a1a10"; c.lineWidth = U * 0.005; c.stroke();
    c.lineWidth = U * 0.008;
    line(c, x, y - s * 0.4, x, y + s * 0.25);
    c.fillStyle = "#2a1a10"; circle(c, x, y + s * 0.55, U * 0.0045);
    c.globalAlpha = 1;
  }

  function drawVan(c, i, t) {
    const x0 = ox[i] - ow[i] * 0.5, x1 = ox[i] + ow[i] * 0.5;
    const y0 = oy[i] - ol[i] * 0.5, y1 = oy[i] + ol[i] * 0.5;
    c.fillStyle = "rgba(0,0,0,0.333)"; roundRect(c, x0 + U * 0.008, y0 + U * 0.01, x1 + U * 0.008, y1 + U * 0.01, U * 0.02);
    c.fillStyle = "#f4f1ea"; roundRect(c, x0, y0, x1, y1, U * 0.02);
    // Fahrerhaus vorne (oben) mit Scheibe
    c.fillStyle = "#2f6fa8"; roundRect(c, x0, y0, x1, y0 + ol[i] * 0.28, U * 0.02);
    c.fillStyle = "#9ed4f0"; roundRect(c, x0 + U * 0.012, y0 + ol[i] * 0.06, x1 - U * 0.012, y0 + ol[i] * 0.17, U * 0.008);
    // Ladefläche: Gemüsekisten
    const cw = (ow[i] - U * 0.03) / 2;
    for (let r = 0; r < 3; r++) for (let q = 0; q < 2; q++) {
      const cx0 = x0 + U * 0.015 + q * cw, cy0 = y0 + ol[i] * 0.33 + r * ol[i] * 0.2;
      c.fillStyle = "#c79a5a"; fillRect(c, cx0 + U * 0.003, cy0, cx0 + cw - U * 0.003, cy0 + ol[i] * 0.18);
      c.fillStyle = (r + q) % 2 === 0 ? "#e0412e" : "#5daa3e";
      circle(c, cx0 + cw * 0.3, cy0 + ol[i] * 0.06, U * 0.01); circle(c, cx0 + cw * 0.65, cy0 + ol[i] * 0.11, U * 0.01);
    }
    // Warnblinker
    const on = (Math.trunc(t * 2.5) % 2) === 0;
    c.fillStyle = on ? "#ffa21a" : "#8a5a20";
    circle(c, x0 + U * 0.008, y0 + U * 0.01, U * 0.008); circle(c, x1 - U * 0.008, y0 + U * 0.01, U * 0.008);
    circle(c, x0 + U * 0.008, y1 - U * 0.01, U * 0.008); circle(c, x1 - U * 0.008, y1 - U * 0.01, U * 0.008);
  }

  function drawSlick(c, i, t) {
    const x = ox[i], y = oy[i], w2 = ow[i] * 0.5, l2 = ol[i] * 0.5;
    const oil = oT[i] === OIL;
    c.fillStyle = oil ? "#231c2c" : "#6fb6e0";
    oval(c, x - w2, y - l2 * 0.8, x + w2 * 0.7, y + l2);
    oval(c, x - w2 * 0.4, y - l2, x + w2, y + l2 * 0.6);
    if (oil) {
      c.lineWidth = U * 0.004;
      c.strokeStyle = "rgba(102,224,255,0.533)"; ovalArc(c, x - w2 * 0.6, y - l2 * 0.5, x + w2 * 0.4, y + l2 * 0.5, 200, 80);
      c.strokeStyle = "rgba(255,102,208,0.533)"; ovalArc(c, x - w2 * 0.4, y - l2 * 0.3, x + w2 * 0.6, y + l2 * 0.7, 210, 70);
      c.strokeStyle = "rgba(255,224,102,0.533)"; ovalArc(c, x - w2 * 0.2, y - l2 * 0.6, x + w2 * 0.5, y + l2 * 0.2, 190, 90);
    } else {
      c.fillStyle = "rgba(255,255,255,0.533)"; oval(c, x - w2 * 0.5, y - l2 * 0.5, x - w2 * 0.1, y - l2 * 0.25);
      const ph = (t * 0.8 + i * 0.3) % 1;
      c.strokeStyle = "#ffffff"; c.globalAlpha = Math.trunc(120 * (1 - ph)) / 255; c.lineWidth = U * 0.003;
      ring(c, x + w2 * 0.2, y + l2 * 0.1, U * 0.03 * ph + U * 0.005); c.globalAlpha = 1;
    }
  }

  function drawPigeons(c, i, t) {
    c.save(); c.translate(ox[i], oy[i]); c.scale(1.5, 1.5); c.translate(-ox[i], -oy[i]);
    drawPigeons0(c, i, t);
    c.restore();
  }
  function drawPigeons0(c, i, t) {
    const nP = oV[i];
    for (let j = 0; j < nP; j++) {
      const bxj = ox[i] + ((j * 37) % 11 - 5) * U * 0.012;
      const byj = oy[i] + ((j * 23) % 9 - 4) * U * 0.011;
      if (oS[i] === 3) { // fliegen weg
        const f = oA[i];
        const dx = j % 2 === 0 ? 1 : -1;
        const xx = bxj + dx * f * U * 0.35 * (0.6 + j * 0.2);
        const yyy = byj - f * U * 0.5;
        const sc = 1 + f * 1.2;
        const al = Math.trunc(255 * Math.max(0, 1 - f / 1.2));
        if (al <= 0) continue;
        const wing = Math.sin(t * 40 + j) * U * 0.02 * sc;
        c.globalAlpha = al / 255;
        c.fillStyle = "#9aa0ac";
        oval(c, xx - U * 0.03 * sc, yyy - U * 0.006 + wing * 0.3, xx + U * 0.03 * sc, yyy + U * 0.006 + wing * 0.3);
        c.fillStyle = "#7a808c";
        oval(c, xx - U * 0.008 * sc, yyy - U * 0.014 * sc, xx + U * 0.008 * sc, yyy + U * 0.014 * sc);
        c.globalAlpha = 1;
      } else {
        const peck = Math.sin(t * 6 + j * 1.7) > 0.6 ? U * 0.005 : 0;
        c.fillStyle = "#8a909c";
        oval(c, bxj - U * 0.009, byj - U * 0.013, bxj + U * 0.009, byj + U * 0.013);
        c.fillStyle = "#6a6f7a"; circle(c, bxj, byj - U * 0.014 - peck, U * 0.0065);
        c.fillStyle = "#5bbe9a"; circle(c, bxj, byj - U * 0.008, U * 0.004);
      }
    }
  }

  function drawBall(c, i, t) {
    // Kind am Straßenrand (bleibt stehen)
    const kx = oV[i] === 0 ? roadL - sw * 0.5 : roadR + sw * 0.5;
    drawKid(c, kx, oy[i], t, i);
    const x = ox[i], y = oy[i];
    c.fillStyle = "rgba(0,0,0,0.267)"; circle(c, x + U * 0.004, y + U * 0.006, U * 0.022);
    c.fillStyle = "#ffffff"; circle(c, x, y, U * 0.021);
    c.fillStyle = "#222222";
    const a = oR[i];
    circle(c, x + Math.cos(a) * U * 0.008, y + Math.sin(a) * U * 0.004, U * 0.007);
    circle(c, x + Math.cos(a + 2.1) * U * 0.014, y + Math.sin(a + 2.1) * U * 0.012, U * 0.004);
    circle(c, x + Math.cos(a + 4.2) * U * 0.014, y + Math.sin(a + 4.2) * U * 0.012, U * 0.004);
  }

  function drawKid(c, x, y, t, i) {
    const yy = y + U * 0.05;
    c.save(); c.translate(x, yy); c.scale(1.3, 1.3); c.translate(-x, -yy);
    c.fillStyle = "rgba(0,0,0,0.267)"; circle(c, x + U * 0.004, yy + U * 0.006, U * 0.02);
    c.fillStyle = i % 2 === 0 ? "#3a7bd5" : "#e8a030";
    oval(c, -U * 0.02 + x, yy - U * 0.012, U * 0.02 + x, yy + U * 0.014);
    c.fillStyle = "#6b4226"; circle(c, x, yy, U * 0.012);
    const wave = Math.sin(t * 12) * U * 0.008;
    c.strokeStyle = "#e9b48e"; c.lineWidth = U * 0.006;
    line(c, x + U * 0.016, yy, x + U * 0.026, yy - U * 0.016 + wave);
    c.restore();
  }

  function drawPickup(c, i, t) {
    const x = ox[i], y = oy[i] + Math.sin(t * 4 + i) * U * 0.004;
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    c.fillStyle = "#ffd34a"; c.globalAlpha = Math.trunc(70 + 80 * pulse) / 255;
    circle(c, x, y, U * 0.055); c.globalAlpha = 1;
    // Stapel aus Kartons auf einer Holzkiste
    c.fillStyle = "#9c6b3f"; roundRect(c, x - U * 0.04, y - U * 0.035, x + U * 0.04, y + U * 0.04, U * 0.006);
    for (let j = 0; j < 3; j++) drawBox(c, x - U * 0.004 + j * U * 0.004, y - j * U * 0.006, 1, 0, 255);
    // Plus-Zeichen (Form-codiert)
    c.fillStyle = "#2e9d4f"; circle(c, x + U * 0.035, y - U * 0.035, U * 0.016);
    c.strokeStyle = "#ffffff"; c.lineWidth = U * 0.005;
    line(c, x + U * 0.027, y - U * 0.035, x + U * 0.043, y - U * 0.035);
    line(c, x + U * 0.035, y - U * 0.043, x + U * 0.035, y - U * 0.027);
  }

  function drawBubble(c, i) {
    const x = clamp(ox[i] + U * 0.05, roadL, roadR), y = oy[i] - U * 0.085;
    const a = Math.trunc(255 * Math.min(1, (1.4 - oA[i]) * 3));
    c.globalAlpha = Math.max(0, a) / 255;
    c.fillStyle = "#ffffff";
    roundRect(c, x - U * 0.045, y - U * 0.03, x + U * 0.045, y + U * 0.03, U * 0.02);
    tri(c, x - U * 0.02, y + U * 0.025, x - U * 0.04, y + U * 0.05, x - U * 0.005, y + U * 0.028); c.fill();
    switch (oT[i]) {
      case OMA: // Gewitterwolke + Blitz
        c.fillStyle = "#6a6a78";
        circle(c, x - U * 0.016, y - U * 0.005, U * 0.011); circle(c, x, y - U * 0.01, U * 0.014); circle(c, x + U * 0.017, y - U * 0.004, U * 0.01);
        c.fillStyle = "#ffc21a";
        c.beginPath(); c.moveTo(x + U * 0.002, y); c.lineTo(x - U * 0.008, y + U * 0.018); c.lineTo(x, y + U * 0.014); c.lineTo(x - U * 0.004, y + U * 0.026);
        c.lineTo(x + U * 0.01, y + U * 0.008); c.lineTo(x + U * 0.003, y + U * 0.011); c.closePath(); c.fill();
        break;
      case CAT: // Zickzack-Fauchen
        c.strokeStyle = "#e0302a"; c.lineWidth = U * 0.005;
        c.beginPath(); c.moveTo(x - U * 0.03, y);
        for (let j = 1; j <= 6; j++) c.lineTo(x - U * 0.03 + j * U * 0.01, y + (j % 2 === 0 ? U * 0.01 : -U * 0.01));
        c.stroke();
        break;
      case ROWDY: // breites Grinsen
        c.strokeStyle = "#222222"; c.lineWidth = U * 0.005;
        ovalArc(c, x - U * 0.022, y - U * 0.02, x + U * 0.022, y + U * 0.016, 15, 150);
        c.fillStyle = "#222222";
        circle(c, x - U * 0.01, y - U * 0.01, U * 0.004); circle(c, x + U * 0.01, y - U * 0.01, U * 0.004);
        break;
      default: // Sterne
        c.fillStyle = "#ffc21a";
        circle(c, x - U * 0.015, y, U * 0.007); circle(c, x + U * 0.015, y - U * 0.006, U * 0.006); circle(c, x, y + U * 0.01, U * 0.005);
    }
    c.globalAlpha = 1;
  }

  // ---------------- HUD ----------------
  function drawHud(c, t) {
    const y = H * 0.1;
    // Leben als Pizzastücke (links)
    for (let j = 0; j < 3; j++) {
      const x = W * 0.055 + j * U * 0.075;
      const s = U * 0.032;
      tri(c, x - s, y - s * 0.75, x + s, y - s * 0.75, x, y + s);
      if (j < lives) {
        c.fillStyle = "#f5c94a"; c.fill();
        c.fillStyle = "#d89a4a"; roundRect(c, x - s * 1.05, y - s * 0.95, x + s * 1.05, y - s * 0.6, s * 0.2);
        c.fillStyle = "#e0412e"; circle(c, x - s * 0.3, y - s * 0.25, s * 0.18); circle(c, x + s * 0.25, y - s * 0.2, s * 0.16); circle(c, x, y + s * 0.3, s * 0.14);
      } else {
        c.strokeStyle = "rgba(255,255,255,0.533)"; c.lineWidth = U * 0.004; c.stroke();
      }
    }
    // Kartonvorrat (rechts)
    const bxh = W * 0.86;
    const low = boxes <= 2;
    const blink = (low || flashEmpty > 0) && (Math.trunc(t * 6) % 2 === 0);
    c.fillStyle = "rgba(0,0,0,0.533)"; roundRect(c, bxh - U * 0.1, y - U * 0.04, bxh + U * 0.095, y + U * 0.04, U * 0.04);
    drawBox(c, bxh - U * 0.05, y, 1, 0, 255);
    c.fillStyle = blink ? "#ff5a4a" : "#fff1d6";
    c.font = FONT_N;
    c.fillText(boxNums[clamp(boxes, 0, MAXBOX)], bxh + U * 0.035, y + U * 0.018);
  }

  const game = {
    info: { id: 24, key: "pizzarush", title: "Pizza Rush", inspiredBy: "Paperboy (1984)",
      howToDe: "Ziehe auf der Straße zum Ausweichen, tippe links oder rechts auf die Häuser zum Werfen.",
      howToEn: "Drag on the street to dodge, tap the houses left or right to throw a pizza." },
    theme: { bg: "#2a140e", panel: "rgba(90,42,26,0.867)", text: "#fff1d6", accent: "#e63b2e", accent2: "#4fb35a", font: "bold serif" },
    portrait: true,
    song: { bpm: 132, bpmMax: 176, root: 57, scale: Scales.HARM_MINOR,
      progression: [0, 3, 4, 0, 0, 3, 4, 0],
      leadWave: Wave.PULSE12, bassWave: Wave.TRI, arpWave: Wave.PULSE25,
      drums: Drums.SHUFFLE, bassStyle: BassStyle.OOMPAH, swing: 0.33, density: 0.8,
      leadOctave: 1, echo: 0.15, vibrato: 0.5, seed: 24 },
    sfx: [
      { wave: Wave.TRI, f0: 300, f1: 750, dur: 0.13, vol: 0.18, noise: 0.35 },                     // 0 Wurf
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.2, vol: 0.25, arp: [0, 4, 7, 12] },           // 1 Lieferung
      { wave: Wave.SINE, f0: 1320, f1: 1320, dur: 0.24, vol: 0.25, arp: [0, 7, 12, 19] },          // 2 Perfetto / Trinkgeld
      { wave: Wave.PULSE50, f0: 440, f1: 880, dur: 0.18, vol: 0.22, arp: [0, 5, 9] },              // 3 Kartons aufgenommen
      { wave: Wave.TRI, f0: 320, f1: 150, dur: 0.16, vol: 0.2 },                                   // 4 falsche Tür / leer
      { wave: Wave.SAW, f0: 330, f1: 110, dur: 0.45, vol: 0.25, vibrato: 0.5 },                    // 5 Bestellung verpasst
      { wave: Wave.NOISE, f0: 900, f1: 60, dur: 0.5, vol: 0.38, noise: 1, crush: 0.5 },            // 6 Crash
      { wave: Wave.PULSE12, f0: 950, f1: 520, dur: 0.25, vol: 0.16, vibrato: 0.8 },                // 7 Fauchen / Schimpfen
      { wave: Wave.SINE, f0: 700, f1: 250, dur: 0.35, vol: 0.18, noise: 0.25, vibrato: 0.6 },      // 8 Rutschen
      { wave: Wave.NOISE, f0: 2400, f1: 1200, dur: 0.22, vol: 0.12, noise: 0.8 }                   // 9 Tauben flattern
    ],
    host: null,
    reset, update, render, touchDown, touchMove, touchUp,
    intensity() { return diff; },
    debug() {
      return { ended, U, W, H, SY, speed, roadL, roadR, px, tx, diff, boxes, lives, deliveries, steerFx, steerPx, playTime,
        hUse, hy, hl, hOrd, oUse, oT, ox, oy, ow, ol, ovx, ovy, oS, oTrig, oA, oBx, oV };
    }
  };
  Arcade.register(game);
})();
