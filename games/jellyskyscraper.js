"use strict";
(function () {
  // Jelly Skyscraper – nach dem Prinzip von Tower Bloxx (2005). 1:1-Übertragung aus JellySkyscraper.kt.
  const PI = Math.PI, TAU = Math.PI * 2, DEG = Math.PI / 180;
  const min = Math.min, max = Math.max, abs = Math.abs, sin = Math.sin, cos = Math.cos, sqrt = Math.sqrt, trunc = Math.trunc;

  // ---------------- Farben ----------------
  const fruit = [0xFF3D6E, 0xFF9A2E, 0xFFD93B, 0x7BDB3A, 0xA35BFF, 0x3FA9FF, 0xFF6FC8, 0x2ED3B5];
  const NC = 8;
  const R = c => (c >> 16) & 255, G = c => (c >> 8) & 255, B = c => c & 255;
  const rgb = (r, g, b) => "rgb(" + r + "," + g + "," + b + ")";
  const rgba = (r, g, b, a) => "rgba(" + r + "," + g + "," + b + "," + (a / 255).toFixed(4) + ")";
  const shade = (c, f) => (trunc(R(c) * f) << 16) | (trunc(G(c) * f) << 8) | trunc(B(c) * f);
  const tint = (c, f) => (trunc(R(c) + (255 - R(c)) * f) << 16) | (trunc(G(c) + (255 - G(c)) * f) << 8) | trunc(B(c) + (255 - B(c)) * f);
  const dark = fruit.map(c => shade(c, 0.62));
  const light = fruit.map(c => tint(c, 0.5));
  const fruitMain = fruit.map(c => rgb(R(c), G(c), B(c)));
  const fruitDark = dark.map(c => rgb(R(c), G(c), B(c)));
  const fruitLight = light.map(c => rgb(R(c), G(c), B(c)));
  const TEXT = "#4a2350", ACCENT2 = "#22b8a0", WHITE = "#ffffff";

  // ---------------- Turm ----------------
  const MAXF = 400;
  const baseX = new Float32Array(MAXF), lo = new Float32Array(MAXF), loV = new Float32Array(MAXF);
  const sq = new Float32Array(MAXF), sqV = new Float32Array(MAXF);
  const col = new Int32Array(MAXF), perfectF = new Uint8Array(MAXF), cherry = new Uint8Array(MAXF);
  const bxA = new Float32Array(MAXF), txA = new Float32Array(MAXF), ybA = new Float32Array(MAXF), hA = new Float32Array(MAXF);
  let n = 0, placed = 0, nS = 0;
  let swA = 0, swV = 0, swW = 4;
  let fw = 0, fh = 0, camX = 0, camY = 0, baseY = 0, centerX = 0;
  let pivotY = 0, ropeL = 0, cab = 0, swingT = 0, theta = 0, swingW = 2.3, swingAmp = 0.5;
  let reel = 0, trolley = 0, trolleyPh = 0, nextCol = 0, dropTimer = 0, dropMax = 5;
  let falling = false, fAuto = false, fx = 0, fy = 0, fvx = 0, fvy = 0, frot = 0, fcol = 0;

  const DM = 24;
  const dX = new Float32Array(DM), dY = new Float32Array(DM), dVX = new Float32Array(DM), dVY = new Float32Array(DM);
  const dR = new Float32Array(DM), dVR = new Float32Array(DM), dC = new Int32Array(DM), dOn = new Uint8Array(DM), dT = new Float32Array(DM);

  const GM = 10;
  const gOn = new Uint8Array(GM), gT = new Float32Array(GM), gFloor = new Int32Array(GM);
  const gSX = new Float32Array(GM), gSY = new Float32Array(GM), gC = new Int32Array(GM);

  let windT = 0, windDir = 1, windStr = 0, windNext = 8;
  const WS = 14;
  const streakX = new Float32Array(WS), streakY = new Float32Array(WS), streakL = new Float32Array(WS);

  let danger = 0, dangerDir = 1, lives = 3, combo = 0, lifeBlink = 0;
  let over = false, overDelay = -1, flash = 0, glowFloor = -1;
  let floorLabel = "0", labelN = -1, labelFont = "", warnFont = "";

  const CL = 12;
  const cloudX = new Float32Array(CL), cloudP = new Float32Array(CL), cloudS = new Float32Array(CL);
  const ST = 60;
  const starX = new Float32Array(ST), starY = new Float32Array(ST), starS = new Float32Array(ST);
  const BL = 18;
  const bldX = new Float32Array(BL), bldW = new Float32Array(BL), bldH = new Float32Array(BL);

  // Verläufe (einmal je Kontext angelegt)
  let gradCtx = null, gradH = -1, gradFh = -1, skyGrad = null;
  const jellyGrad = new Array(NC);

  let host = null;

  // ---------------- Hilfen ----------------
  const sy = wy => baseY - (wy - camY);
  const sx = wx => centerX + (wx - camX);
  /** Modalform des Schwankens: 0 am Boden, 1 an der Spitze. */
  function phi(level) {
    if (nS < 0.5) return 0;
    const s = min(1.2, max(0, level / nS));
    return s * sqrt(s);
  }
  const towerPeriod = () => min(3.0, 1.5 + n * 0.03);
  const minSway = () => min(fw * 0.42, max(0, n - 3) * host.u * 0.0028);
  const topY = () => n === 0 ? 0 : ybA[n - 1] + hA[n - 1];
  const topX = () => n === 0 ? 0 : txA[n - 1];
  const swayEnv = () => sqrt(swA * swA + (swV / swW) * (swV / swW));

  function computeShape() {
    let y = 0;
    for (let i = 0; i < n; i++) {
      const s = sq[i];
      bxA[i] = baseX[i] + swA * phi(i) + (i > 0 ? lo[i - 1] : 0);
      txA[i] = baseX[i] + swA * phi(i + 1) + lo[i];
      ybA[i] = y;
      hA[i] = fh * (1 - s);
      y += hA[i];
    }
  }

  function reset() {
    host = game.host;
    const u = host.u, rnd = host.rnd;
    fw = u * 0.25; fh = u * 0.1;
    baseY = host.h * 0.9; centerX = host.w * 0.5;
    pivotY = host.h * 0.06; ropeL = host.h * 0.19; cab = host.h * 0.045;
    n = 0; placed = 0; nS = 0; camX = 0; camY = 0;
    baseX.fill(0); lo.fill(0); loV.fill(0); sq.fill(0); sqV.fill(0);
    swA = 0; swV = 0; swW = 4;
    swingT = 0; theta = 0; swingW = 2.4; swingAmp = 0.5;
    reel = -0.6; trolley = 0; trolleyPh = 0;
    dropMax = 5.5; dropTimer = dropMax + 1.5;   // Schonfrist beim ersten Stockwerk
    nextCol = rnd.nextInt(NC);
    falling = false; fAuto = false;
    dOn.fill(0); gOn.fill(0);
    windT = 0; windNext = 8; windStr = 0;
    lives = 3; combo = 0; lifeBlink = 0; over = false; overDelay = -1; flash = 0; glowFloor = -1;
    labelN = -1; danger = 0;
    for (let i = 0; i < CL; i++) {
      cloudX[i] = rnd.nextFloat() * host.w; cloudP[i] = host.h * 0.15 + i * host.h * 0.17;
      cloudS[i] = 0.7 + rnd.nextFloat() * 0.7;
    }
    for (let i = 0; i < ST; i++) { starX[i] = rnd.nextFloat() * host.w; starY[i] = rnd.nextFloat() * host.h; starS[i] = rnd.nextFloat(); }
    for (let i = 0; i < WS; i++) { streakX[i] = rnd.nextFloat() * host.w; streakY[i] = host.h * (0.15 + rnd.nextFloat() * 0.8); streakL[i] = 0.5 + rnd.nextFloat(); }
    let x = -host.w * 0.1;
    for (let i = 0; i < BL; i++) {
      bldW[i] = u * (0.12 + rnd.nextFloat() * 0.14); bldX[i] = x;
      bldH[i] = u * (0.12 + rnd.nextFloat() * 0.25); x += bldW[i] + u * 0.02;
    }
    labelFont = "bold " + (u * 0.042) + "px sans-serif";
    warnFont = "bold " + (u * 0.045) + "px sans-serif";
    computeShape();
  }

  function update(dt) {
    if (over) return;
    const u = host.u;
    flash = max(0, flash - dt * 2.5);
    lifeBlink = max(0, lifeBlink - dt);
    nS += (n - nS) * min(1, dt * 5);

    // Kamera
    const tgtY = max(0, n * fh - host.h * 0.34);
    camY += (tgtY - camY) * min(1, dt * 3);
    const tgtX = n === 0 ? 0 : baseX[n - 1] * 0.85;
    camX += (tgtX - camX) * min(1, dt * 2);

    // Wind (ab 12 Stockwerken)
    let windF = 0;
    if (n >= 12 && overDelay < 0) {
      if (windT > 0) {
        windT -= dt;
        const k = sin(PI * max(0, windT) / 2.4);
        windF = windDir * windStr * k;
      } else {
        windNext -= dt;
        if (windNext <= 0) {
          windT = 2.4; windDir = host.rnd.nextBoolean() ? 1 : -1;
          windStr = min(1, 0.4 + (n - 12) * 0.025);
          windNext = 6 + host.rnd.nextFloat() * 5;
        }
      }
    } else windT = 0;

    // Globales Schwanken
    swW = TAU / towerPeriod();
    const zeta = max(0.018, 0.06 - n * 0.0012);
    const acc = -swW * swW * swA - 2 * zeta * swW * swV + windF * u * 0.9;
    swV += acc * dt; swA += swV * dt;
    const env = swayEnv();
    const mn = minSway();
    if (mn > 0 && env < mn) {
      if (env < 1e-3) swV = swW * mn * 0.3;
      else { const g = 1 + dt * 0.9; swA *= g; swV *= g; }
    }

    // Lokale Wackelpudding-Kette (2 Unterschritte)
    const lo0 = max(0, n - 24);
    const h2 = dt * 0.5;
    for (let step = 0; step < 2; step++) {
      for (let i = lo0; i < n; i++) {
        const below = i > 0 ? lo[i - 1] : 0;
        const above = i < n - 1 ? lo[i + 1] : lo[i];
        const aL = -170 * lo[i] + 260 * (below + above - 2 * lo[i]) - 4.2 * loV[i];
        loV[i] += aL * h2;
        const sb = i > 0 ? sq[i - 1] : 0;
        const sa = i < n - 1 ? sq[i + 1] : sq[i];
        const aS = -330 * sq[i] + 300 * (sb + sa - 2 * sq[i]) - 6.5 * sqV[i];
        sqV[i] += aS * h2;
      }
      for (let i = lo0; i < n; i++) {
        lo[i] += loV[i] * h2;
        sq[i] = max(-0.3, min(0.42, sq[i] + sqV[i] * h2));
      }
    }
    computeShape();

    // Spitze abgeworfen, wenn der Turm zu stark schwingt
    if (overDelay < 0 && n >= 3 && swayEnv() > fw * 0.72) {
      const k = min(n - 1, 2 + trunc(n / 12));
      collapse(n - k - 1, swA > 0 ? 1 : -1, "TOO WOBBLY!");
    }
    // Schwerpunkt-Prüfung
    danger = 0;
    if (overDelay < 0 && n >= 2) {
      let sum = 0, cnt = 0, fail = -1, dir = 0;
      let j = n - 2;
      const jMin = max(0, n - 13);   // tiefere Stockwerke sind fest geworden
      while (j >= jMin) {
        const i = j + 1;
        sum += baseX[i] + swA * phi(i + 0.5); cnt++;
        const sup = baseX[j] + swA * phi(j + 1);
        const oh = sum / cnt - sup;
        const ratio = abs(oh) / (fw * 0.5);
        if (ratio > danger) { danger = ratio; dangerDir = oh > 0 ? 1 : -1; }
        if (ratio > 1) { fail = j; dir = oh > 0 ? 1 : -1; }
        j--;
      }
      if (fail >= 0) collapse(fail, dir, "SLIDE!");
    }

    // Kran
    if (reel < 1) {
      const before = reel;
      reel = min(1, reel + dt * 2.4);
      if (before < 0 && reel >= 0) host.sfx(6);
    }
    swingT += dt * swingW;
    theta = swingAmp * sin(swingT);
    if (placed >= 8) {
      trolleyPh += dt * (0.6 + min(0.8, placed * 0.012));
      trolley = sin(trolleyPh) * min(u * 0.13, (placed - 7) * u * 0.006);
    } else trolley *= 0.98;
    if (!falling && reel >= 1 && overDelay < 0) {
      dropTimer -= dt;
      if (dropTimer <= 0) drop(true);
    }

    // Fallender Block
    if (falling) {
      fvy -= u * 3.6 * dt;
      fvx += windF * u * 0.35 * dt;
      fx += fvx * dt; fy += fvy * dt;
      frot *= max(0, 1 - dt * 9);
      if (fy - fh * 0.5 <= topY()) land();
    }

    // Trümmer
    for (let k = 0; k < DM; k++) {
      if (!dOn[k]) continue;
      dT[k] += dt;
      dVY[k] -= u * 3.6 * dt;
      dX[k] += dVX[k] * dt; dY[k] += dVY[k] * dt; dR[k] += dVR[k] * dt;
      if (sy(dY[k]) > host.h + fh * 3) dOn[k] = 0;
    }
    // Bewohner
    for (let k = 0; k < GM; k++) {
      if (!gOn[k]) continue;
      gT[k] += dt / 1.6;
      if (gT[k] >= 1 || gFloor[k] >= n) {
        gOn[k] = 0;
        if (gFloor[k] < n) {
          const f = gFloor[k];
          host.burst(sx((bxA[f] + txA[f]) * 0.5), sy(ybA[f] + hA[f] * 0.5), WHITE, 5);
        }
      }
    }

    if (overDelay > 0) {
      overDelay -= dt;
      if (overDelay <= 0) { over = true; host.gameOver(); }
    }
  }

  function spawnDebris(x, y, vx, vy, vr, c, rot) {
    for (let k = 0; k < DM; k++) if (!dOn[k]) {
      dOn[k] = 1; dX[k] = x; dY[k] = y; dVX[k] = vx; dVY[k] = vy; dR[k] = rot; dVR[k] = vr; dC[k] = c; dT[k] = 0;
      return;
    }
  }

  function loseLife() {
    lives--; lifeBlink = 1; combo = 0;
    host.sfx(4); host.shake(0.55);
    if (lives <= 0) { overDelay = 1.3; host.sfx(7); }
  }

  /** Alle Stockwerke oberhalb von j rutschen ab. */
  function collapse(j, dir, label) {
    const u = host.u;
    const first = j + 1;
    if (first >= n) return;
    for (let i = first; i < n; i++) {
      const cx = (bxA[i] + txA[i]) * 0.5;
      const cy = ybA[i] + hA[i] * 0.5;
      if (sy(cy) > -fh * 2 && sy(cy) < host.h + fh * 2) {
        const up = i - first;
        const vx = dir * u * (0.35 + up * 0.12 + host.rnd.nextFloat() * 0.2);
        const vy = u * (0.3 + host.rnd.nextFloat() * 0.3);
        spawnDebris(cx, cy, vx, vy, dir * (120 + up * 40), col[i], 0);
      }
      lo[i] = 0; loV[i] = 0; sq[i] = 0; sqV[i] = 0;
    }
    const px = sx(topX()), py = sy(topY());
    host.popup(px, max(host.h * 0.2, py - fh), label, WHITE);
    host.burst(px, max(host.h * 0.15, py), fruitMain[col[n - 1]], 26);
    n = first;
    swA *= 0.35; swV *= 0.35;
    if (n > 0) { sqV[n - 1] += 3; loV[n - 1] -= dir * 2; }
    glowFloor = -1;
    host.sfx(3);
    loseLife();
    computeShape();
  }

  function drop(auto) {
    const d = ropeL + cab + fh * 0.5;
    const px = centerX + trolley;
    const cx = px - d * sin(theta);
    const cy = pivotY + d * cos(theta);
    fx = cx - centerX + camX;
    fy = baseY - cy + camY;
    const thetaDot = swingAmp * swingW * cos(swingT);
    fvx = -d * cos(theta) * thetaDot * 0.35;
    fvy = 0;
    frot = theta / DEG;
    fcol = nextCol;
    falling = true; fAuto = auto;
    host.sfx(0);
    if (auto) host.popup(sx(fx), sy(fy) + fh, "TOO SLOW!", "#ffe07a");
  }

  function land() {
    const u = host.u;
    const tx = topX();
    let dx = fx - tx;
    const tol = n === 0 ? fw * 0.7 : fw * 0.45;
    falling = false;
    reel = 0;
    nextCol = (nextCol + 1 + host.rnd.nextInt(NC - 1)) % NC;
    newSwing();
    if (abs(dx) > tol || n >= MAXF - 1) {
      // daneben – kippt über die Kante
      const s = dx > 0 ? 1 : -1;
      spawnDebris(fx, fy, s * u * 0.5 + fvx * 0.3, u * 0.35, s * 260, fcol, frot);
      host.sfx(3); host.shake(0.35);
      host.burst(sx(tx + s * fw * 0.5), sy(topY()), fruitMain[fcol], 14);
      host.popup(sx(fx), sy(topY()) - fh, "OOPS!", WHITE);
      if (n > 0) { loV[n - 1] += s * 3; sqV[n - 1] += 2; swV += s * swW * fw * 0.08; }
      loseLife();
      return;
    }
    const perfect = abs(dx) < fw * 0.065;
    if (perfect) dx = 0;
    const i = n;
    baseX[i] = (n === 0 ? 0 : baseX[n - 1]) + dx;
    col[i] = fcol; perfectF[i] = perfect ? 1 : 0;
    placed++;
    cherry[i] = (i + 1) % 10 === 0 ? 1 : 0;
    // Wackelpudding-Aufprall: Stauchen + Scherung, Welle läuft nach unten
    const impact = min(1, abs(fvy) / (u * 2.2));
    sq[i] = 0; sqV[i] = 4.5 + impact * 5;
    lo[i] = dx * 0.3; loV[i] = fvx * 0.7 + dx * 3;
    if (i > 0) { sqV[i - 1] += 2.5 * impact + 1; loV[i - 1] += dx * 1.5; }
    // globaler Stoß
    if (perfect) { swA *= 0.5; swV *= 0.5; }
    else swV += dx * swW * 0.55 + fvx * 0.08;
    n++;
    computeShape();
    const px = sx(fx), py = sy(ybA[i]);
    let pts = 0;
    if (fAuto) {
      combo = 0;
      host.sfx(1); host.shake(0.12);
      host.burst(px, py, fruitMain[fcol], 10);
      host.popup(px, py - fh * 1.2, "+0", "rgba(255,255,255,0.8)");
    } else if (perfect) {
      combo++;
      pts = 2 + min(combo, 8);
      host.sfx(2); flash = 1; glowFloor = i;
      host.burst(px, py, WHITE, 30);
      host.burst(px, py, fruitMain[fcol], 20);
      host.popup(px, py - fh * 1.3, combo > 1 ? "PERFECT x" + combo + "  +" + pts : "PERFECT +" + pts, "#fff27a");
      if (combo % 5 === 0 && lives < 3) {
        lives++; host.sfx(5);
        host.popup(px, py - fh * 2.2, "+1 LIFE", "#7cffb0");
      }
      spawnGummies(i, 3);
    } else {
      combo = 0;
      pts = 1;
      host.sfx(1);
      host.burst(px, py, fruitMain[fcol], 14);
      host.popup(px, py - fh * 1.2, "+1", fruitLight[fcol]);
      host.shake(0.1 + abs(dx) / fw * 0.4);
      spawnGummies(i, 1);
    }
    if (cherry[i] && !fAuto) {
      pts += 5;
      host.sfx(5);
      host.popup(px, py - fh * 2.4, "CHERRY FLOOR +5", "#ff7aa8");
      host.burst(px, py - fh, "#ff2d55", 22);
    }
    if (pts > 0) host.addScore(pts);
  }

  function newSwing() {
    const p = placed;
    const baseW = min(4.6, 2.4 + p * 0.045);
    const baseAmp = min(0.85, 0.5 + p * 0.009);
    swingW = baseW * (0.85 + host.rnd.nextFloat() * 0.3);
    swingAmp = baseAmp * (0.85 + host.rnd.nextFloat() * 0.3);
    dropMax = max(2.8, 5.5 - p * 0.06);
    dropTimer = dropMax;
  }

  function spawnGummies(floor, count) {
    let c = count;
    for (let k = 0; k < GM; k++) {
      if (c <= 0) return;
      if (gOn[k]) continue;
      gOn[k] = 1; gT[k] = -0.15 * (count - c); gFloor[k] = floor;
      const side = host.rnd.nextBoolean() ? 1 : -1;
      gSX[k] = side * host.u * (0.35 + host.rnd.nextFloat() * 0.25);
      gSY[k] = host.u * (0.45 + host.rnd.nextFloat() * 0.2);
      gC[k] = host.rnd.nextInt(NC);
      c--;
    }
  }

  // =====================================================================
  // Zeichnen
  // =====================================================================
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) * 0.5, (t + b) * 0.5, (r - l) * 0.5, (b - t) * 0.5, 0, 0, TAU); c.fill(); }
  function roundPath(c, l, t, r, b, rad) {
    const rx = min(rad, (r - l) * 0.5, (b - t) * 0.5);
    c.beginPath();
    c.moveTo(l + rx, t);
    c.arcTo(r, t, r, b, rx);
    c.arcTo(r, b, l, b, rx);
    c.arcTo(l, b, l, t, rx);
    c.arcTo(l, t, r, t, rx);
    c.closePath();
  }
  function roundRect(c, l, t, r, b, rad) { roundPath(c, l, t, r, b, rad); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }

  function makeGradients(c) {
    gradCtx = c; gradH = host.h; gradFh = fh;
    skyGrad = c.createLinearGradient(0, 0, 0, host.h);
    skyGrad.addColorStop(0, "#7ccbff"); skyGrad.addColorStop(1, "#ffe0ee");
    for (let i = 0; i < NC; i++) {
      const g = c.createLinearGradient(0, 0, 0, -fh);
      g.addColorStop(0, rgba(R(dark[i]), G(dark[i]), B(dark[i]), 235));
      g.addColorStop(0.45, rgba(R(fruit[i]), G(fruit[i]), B(fruit[i]), 215));
      g.addColorStop(1, rgba(R(light[i]), G(light[i]), B(light[i]), 225));
      jellyGrad[i] = g;
    }
  }

  function render(c) {
    const u = host.u, w = host.w, h = host.h;
    const alt = min(1, camY / (u * 6));
    if (gradCtx !== c || gradH !== h || gradFh !== fh) makeGradients(c);
    c.lineCap = "round"; c.lineJoin = "round"; c.globalAlpha = 1;

    // Himmel
    c.fillStyle = skyGrad; c.fillRect(0, 0, w, h);
    if (alt > 0) {
      c.fillStyle = "#2a1a5e"; c.globalAlpha = trunc(alt * 200) / 255;
      c.fillRect(0, 0, w, h);
      c.fillStyle = WHITE;
      for (let i = 0; i < ST; i++) {
        const tw = 0.5 + 0.5 * sin(host.time * 2 + starS[i] * 20);
        c.globalAlpha = trunc(alt * alt * 220 * tw) / 255;
        circle(c, starX[i], starY[i], u * (0.002 + starS[i] * 0.004));
      }
      c.globalAlpha = 1;
    }

    // Sonne
    c.fillStyle = "rgba(255,245,176,0.3333)"; circle(c, w * 0.16, h * 0.32 + camY * 0.05, u * 0.13);
    c.fillStyle = "#fff1a0"; circle(c, w * 0.16, h * 0.32 + camY * 0.05, u * 0.085);

    // Wolken (Parallaxe)
    for (let i = 0; i < CL; i++) {
      cloudX[i] += u * 0.012 * cloudS[i] * (1 / 60) * (1 + (windT > 0 ? windDir * 6 : 0));
      if (cloudX[i] > w + u * 0.3) cloudX[i] = -u * 0.3;
      if (cloudX[i] < -u * 0.3) cloudX[i] = w + u * 0.3;
      let cy = baseY - (cloudP[i] - camY * 0.55);
      if (cy > h + u * 0.2) { cloudP[i] += CL * h * 0.17; cy = baseY - (cloudP[i] - camY * 0.55); }
      if (cy < -u * 0.2) continue;
      drawCloud(c, cloudX[i], cy, u * 0.06 * cloudS[i]);
    }

    // Stadt im Hintergrund
    const cityY = baseY + camY * 0.35;
    if (cityY - u * 0.4 < h) {
      c.fillStyle = "#c9a6e8";
      for (let i = 0; i < BL; i++) {
        const x = bldX[i] - camX * 0.2;
        c.fillRect(x, cityY - bldH[i], bldW[i], bldH[i] + u);
      }
      c.fillStyle = "#e5ccf5";
      c.beginPath();
      for (let i = 0; i < BL; i++) {
        const x = bldX[i] - camX * 0.2;
        let wy = cityY - bldH[i] + u * 0.03;
        while (wy < cityY - u * 0.02) {
          let wx = x + u * 0.02;
          while (wx < x + bldW[i] - u * 0.03) { c.rect(wx, wy, u * 0.015, u * 0.02); wx += u * 0.035; }
          wy += u * 0.045;
        }
      }
      c.fill();
    }

    // Boden mit Kuchenteller
    const gy = sy(0);
    if (gy < h + u * 0.2) {
      c.fillStyle = "#6fd66a"; c.fillRect(0, gy, w, h + u - gy);
      c.fillStyle = "#55b954"; c.fillRect(0, gy + u * 0.03, w, h + u - gy - u * 0.03);
      const fxs = sx(0);
      c.fillStyle = "#b8c6d8"; oval(c, fxs - fw * 0.85, gy - u * 0.01, fxs + fw * 0.85, gy + u * 0.04);
      c.fillStyle = "#f4f8ff"; oval(c, fxs - fw * 0.8, gy - u * 0.018, fxs + fw * 0.8, gy + u * 0.022);
    }

    // Turm
    for (let i = 0; i < n; i++) {
      const by = sy(ybA[i]);
      if (by < -fh * 0.2 || by - fh * 1.5 > h) continue;
      c.save();
      c.translate(sx(bxA[i]), by);
      // Gelee hinkt der Schwankbewegung leicht hinterher (nur Optik)
      const lag = -swV * 0.05 * (phi(i + 1) - phi(i)) * nS * 0.6;
      drawJelly(c, col[i], txA[i] - bxA[i] + lag, hA[i], sq[i], i, cherry[i] === 1, i === glowFloor && i === n - 1);
      c.restore();
    }

    // Bewohner (Gummibärchen mit Schirm)
    for (let k = 0; k < GM; k++) {
      if (!gOn[k] || gT[k] < 0 || gFloor[k] >= n) continue;
      const f = gFloor[k];
      const tx = (bxA[f] + txA[f]) * 0.5, ty = ybA[f] + hA[f] * 0.45;
      const t = gT[k], e = 1 - (1 - t) * (1 - t);
      const x = sx(tx + gSX[k] * (1 - e)) + sin(t * 9 + k) * u * 0.012 * (1 - t);
      const y = sy(ty + gSY[k] * (1 - e));
      drawGummy(c, x, y, gC[k], 1 - max(0, (t - 0.85) / 0.15));
    }

    // Stockwerk-Fähnchen
    if (n > 0) {
      if (labelN !== n) { labelN = n; floorLabel = String(n); }
      const lx = sx(bxA[n - 1]) - fw * 0.5 - u * 0.08;
      const ly = sy(ybA[n - 1]) - fh * 0.5;
      c.fillStyle = "rgba(255,255,255,0.8)";
      roundRect(c, lx - u * 0.045, ly - u * 0.03, lx + u * 0.045, ly + u * 0.03, u * 0.03);
      c.font = labelFont; c.textAlign = "center"; c.fillStyle = TEXT;
      c.fillText(floorLabel, lx, ly + u * 0.015);
    }

    // Warnung: Schwerpunkt nahe der Kante
    if (n > 1 && danger > 0.7 && overDelay < 0) {
      const pulse = 0.5 + 0.5 * sin(host.time * 14);
      const wx = sx(txA[n - 1]) + dangerDir * (fw * 0.5 + u * 0.07);
      const wy = sy(topY()) - fh * 0.7;
      c.fillStyle = "#ff3d6e"; c.globalAlpha = trunc(150 + 105 * pulse) / 255;
      c.beginPath();
      c.moveTo(wx, wy - u * 0.045); c.lineTo(wx + u * 0.04, wy + u * 0.028); c.lineTo(wx - u * 0.04, wy + u * 0.028); c.closePath();
      c.fill(); c.globalAlpha = 1;
      c.font = warnFont; c.textAlign = "center"; c.fillStyle = WHITE;
      c.fillText("!", wx, wy + u * 0.022);
    }

    // Trümmer
    for (let k = 0; k < DM; k++) {
      if (!dOn[k]) continue;
      c.save();
      c.translate(sx(dX[k]), sy(dY[k]));
      c.rotate(dR[k] * DEG);
      c.translate(0, fh * 0.5);
      const wob = 0.12 * sin(dT[k] * 18) * max(0, 1 - dT[k]);
      drawJelly(c, dC[k], wob * fw * 0.3, fh * (1 - wob), wob, -1, false, false);
      c.restore();
    }

    // Fallender Block (gestreckt durch die Geschwindigkeit)
    if (falling) {
      const st = min(0.16, abs(fvy) / (u * 14));
      c.save();
      c.translate(sx(fx), sy(fy));
      c.rotate(frot * DEG);
      c.translate(0, fh * 0.5 * (1 + st));
      drawJelly(c, fcol, -fvx / u * fw * 0.04, fh * (1 + st), -st, -1, (n + 1) % 10 === 0, false);
      c.restore();
    }

    // Wind
    if (windT > 0) {
      const k = sin(PI * windT / 2.4);
      c.strokeStyle = WHITE; c.lineWidth = u * 0.006;
      c.globalAlpha = max(0, trunc(k * 150)) / 255;
      for (let i = 0; i < WS; i++) {
        streakX[i] += windDir * u * 1.6 * (1 / 60) * (0.6 + streakL[i]);
        if (streakX[i] > w + u * 0.2) streakX[i] = -u * 0.2;
        if (streakX[i] < -u * 0.2) streakX[i] = w + u * 0.2;
        const l = u * 0.09 * streakL[i];
        line(c, streakX[i], streakY[i], streakX[i] - windDir * l, streakY[i]);
      }
      c.globalAlpha = 1;
    }

    // Kran
    drawCrane(c);

    // Versuche (Wackelpudding-Herzen)
    for (let i = 0; i < 3; i++) {
      const x = w * 0.035 + i * u * 0.075, y = h * 0.17;
      const alive = i < lives;
      const blink = i === lives && lifeBlink > 0 && (trunc(lifeBlink * 10) % 2 === 0);
      if (alive || blink) {
        c.fillStyle = "#ff3d6e"; roundRect(c, x - u * 0.028, y - u * 0.024, x + u * 0.028, y + u * 0.024, u * 0.014);
        c.fillStyle = "rgba(255,255,255,0.5333)";
        circle(c, x - u * 0.011, y - u * 0.009, u * 0.007);
      } else {
        c.strokeStyle = "rgba(255,255,255,0.5333)"; c.lineWidth = u * 0.005;
        roundPath(c, x - u * 0.028, y - u * 0.024, x + u * 0.028, y + u * 0.024, u * 0.014); c.stroke();
      }
    }
    // Windanzeige
    if (windT > 0) {
      const x = w * 0.035 + u * 0.075, y = h * 0.26;
      const k = sin(PI * windT / 2.4);
      c.fillStyle = "rgba(255,255,255,0.8)";
      roundRect(c, x - u * 0.1, y - u * 0.035, x + u * 0.1, y + u * 0.035, u * 0.035);
      c.strokeStyle = ACCENT2; c.lineWidth = u * 0.012;
      const al = u * 0.065 * (0.5 + 0.5 * k);
      line(c, x - windDir * al, y, x + windDir * al, y);
      line(c, x + windDir * al, y, x + windDir * (al - u * 0.025), y - u * 0.02);
      line(c, x + windDir * al, y, x + windDir * (al - u * 0.025), y + u * 0.02);
    }

    if (flash > 0) {
      c.fillStyle = WHITE; c.globalAlpha = trunc(flash * 60) / 255;
      c.fillRect(0, 0, w, h); c.globalAlpha = 1;
    }
  }

  function drawCloud(c, x, y, r) {
    c.fillStyle = "rgba(255,255,255,0.8)";
    circle(c, x, y, r);
    circle(c, x + r * 0.9, y + r * 0.2, r * 0.75);
    circle(c, x - r * 0.9, y + r * 0.25, r * 0.7);
    roundRect(c, x - r * 1.5, y + r * 0.1, x + r * 1.5, y + r * 0.8, r * 0.35);
  }

  /**
   * Wackelpudding-Stockwerk, Unterkante Mitte im Ursprung. shear = Versatz der Oberkante,
   * hgt = aktuelle Höhe, s = Stauchung (+ beult seitlich aus, − wird schmaler).
   */
  function drawJelly(c, ci, shear, hgt, s, idx, cherryTop, glow) {
    const hwB = fw * 0.5 * (1 + s * 0.12);
    const hwT = fw * 0.5 * (1 + s * 0.28);
    const bulge = s * fw * 0.28 + fw * 0.012;
    const r = min(fh * 0.26, hgt * 0.3);
    const sr = shear * r / hgt;
    // Schatten unten
    c.fillStyle = "rgba(0,0,0,0.2)";
    oval(c, -hwB * 0.9, -fh * 0.04, hwB * 0.9, fh * 0.05);
    // Umriss (bleibt als aktueller Pfad für Füllung und Kontur)
    jellyOutline(c, shear, hgt, hwB, hwT, bulge, r, sr);
    // Körper mit Verlauf (durchscheinend)
    c.fillStyle = jellyGrad[ci];
    c.fill();
    c.strokeStyle = fruitDark[ci]; c.lineWidth = fh * 0.045; c.globalAlpha = 200 / 255;
    c.stroke();
    // Fenster (wandern mit der Scherung)
    const wy = 0.48;
    const wx0 = shear * wy;
    const ww = fw * 0.12 * (1 + s * 0.25), wh = hgt * 0.3;
    c.fillStyle = fruitLight[ci]; c.globalAlpha = 150 / 255;
    for (let k = -1; k <= 1; k++) {
      const wx = wx0 + k * fw * 0.26 * (1 + s * 0.2);
      roundRect(c, wx - ww * 0.5, -hgt * wy - wh * 0.5, wx + ww * 0.5, -hgt * wy + wh * 0.5, ww * 0.35);
    }
    c.globalAlpha = 1;
    // Gummibärchen hinter einem Fenster
    if (idx >= 0 && idx % 3 === 1) {
      const wx = wx0 + fw * 0.26;
      c.fillStyle = "rgba(255,255,255,0.6667)";
      circle(c, wx, -hgt * wy + wh * 0.12, ww * 0.28);
      circle(c, wx - ww * 0.22, -hgt * wy - wh * 0.12, ww * 0.12);
      circle(c, wx + ww * 0.22, -hgt * wy - wh * 0.12, ww * 0.12);
    }
    // Bläschen im Gelee
    c.fillStyle = "rgba(255,255,255,0.4)";
    const bub = idx >= 0 ? idx * 7 : 3;
    for (let k = 0; k < 3; k++) {
      const fxk = ((bub + k * 37) % 17) / 17 - 0.5;
      const fyk = 0.15 + ((bub + k * 23) % 7) / 7 * 0.12;
      circle(c, fxk * fw * 0.8 + shear * fyk, -hgt * fyk, fh * (0.035 + 0.015 * k));
    }
    // Glanz: Streifen links oben + Lichtpunkt
    c.strokeStyle = "rgba(255,255,255,0.6667)"; c.lineWidth = fh * 0.07;
    const gx = shear * 0.78 - hwT * 0.62;
    line(c, gx, -hgt * 0.78, gx + fw * 0.2, -hgt * 0.8);
    c.fillStyle = "rgba(255,255,255,0.8667)";
    circle(c, shear * 0.8 + hwT * 0.78, -hgt * 0.78, fh * 0.055);
    // Sahne-Haube
    c.fillStyle = "#fffbf2";
    const tx = shear;
    roundRect(c, tx - hwT * 0.94, -hgt - fh * 0.07, tx + hwT * 0.94, -hgt + fh * 0.09, fh * 0.08);
    circle(c, tx - hwT * 0.55, -hgt + fh * 0.1, fh * 0.07);
    circle(c, tx + hwT * 0.05, -hgt + fh * 0.12, fh * 0.09);
    circle(c, tx + hwT * 0.6, -hgt + fh * 0.1, fh * 0.06);
    if (cherryTop) {
      c.strokeStyle = "#3f8a2e"; c.lineWidth = fh * 0.035;
      line(c, tx, -hgt - fh * 0.2, tx + fh * 0.12, -hgt - fh * 0.42);
      c.fillStyle = "#e0103c"; circle(c, tx, -hgt - fh * 0.17, fh * 0.15);
      c.fillStyle = "rgba(255,255,255,0.6667)"; circle(c, tx - fh * 0.05, -hgt - fh * 0.22, fh * 0.04);
    }
    if (glow && flash > 0) {
      jellyOutline(c, shear, hgt, hwB, hwT, bulge, r, sr);
      c.strokeStyle = "#fff27a"; c.lineWidth = fh * 0.07;
      c.globalAlpha = trunc(flash * 255) / 255;
      c.stroke();
      c.globalAlpha = 1;
    }
  }

  function jellyOutline(c, shear, hgt, hwB, hwT, bulge, r, sr) {
    c.beginPath();
    c.moveTo(-hwB + r, 0);
    c.lineTo(hwB - r, 0);
    c.quadraticCurveTo(hwB, 0, hwB + sr, -r);
    c.quadraticCurveTo(shear * 0.5 + (hwB + hwT) * 0.5 + bulge * 2, -hgt * 0.5, shear + hwT - sr, -hgt + r);
    c.quadraticCurveTo(shear + hwT, -hgt, shear + hwT - r, -hgt);
    c.lineTo(shear - hwT + r, -hgt);
    c.quadraticCurveTo(shear - hwT, -hgt, shear - hwT + sr, -hgt + r);
    c.quadraticCurveTo(shear * 0.5 - (hwB + hwT) * 0.5 - bulge * 2, -hgt * 0.5, -hwB - sr, -r);
    c.quadraticCurveTo(-hwB, 0, -hwB + r, 0);
    c.closePath();
  }

  /** Obere Halbellipse mit Mittelpunkt (wie drawArc 180°..360°, useCenter). */
  function dome(c, x, y, rx, ry) { c.beginPath(); c.moveTo(x, y); c.ellipse(x, y, rx, ry, 0, PI, TAU); c.closePath(); c.fill(); }

  function drawGummy(c, x, y, ci, a) {
    const u = host.u;
    const al = trunc(max(0, min(1, a)) * 255);
    // Schirm
    c.fillStyle = WHITE; c.globalAlpha = al / 255;
    dome(c, x, y - u * 0.06, u * 0.03, u * 0.025);
    c.fillStyle = fruitMain[(ci + 3) % NC];
    dome(c, x, y - u * 0.06, u * 0.012, u * 0.025);
    c.strokeStyle = TEXT; c.lineWidth = u * 0.0025;
    line(c, x, y - u * 0.06, x, y - u * 0.02);
    // Bärchen
    c.fillStyle = fruitMain[ci]; c.globalAlpha = trunc(al * 0.9) / 255;
    circle(c, x, y, u * 0.013);
    circle(c, x, y - u * 0.016, u * 0.01);
    circle(c, x - u * 0.008, y - u * 0.025, u * 0.004);
    circle(c, x + u * 0.008, y - u * 0.025, u * 0.004);
    c.globalAlpha = 1;
  }

  function drawCrane(c) {
    const u = host.u, w = host.w;
    const px = centerX + trolley;
    // Ausleger (Gitter)
    const y0 = pivotY - u * 0.035, y1 = pivotY - u * 0.005;
    const xEnd = min(w, px + u * 0.3);
    c.fillStyle = "#ffb627";
    c.fillRect(0, y0, xEnd, u * 0.008);
    c.fillRect(0, y1 - u * 0.008, xEnd, u * 0.008);
    c.strokeStyle = "#e59500"; c.lineWidth = u * 0.005;
    let x = 0, up = true;
    while (x < xEnd - u * 0.04) {
      line(c, x, up ? y1 : y0, x + u * 0.04, up ? y0 : y1);
      x += u * 0.04; up = !up;
    }
    // Laufkatze
    c.fillStyle = TEXT;
    roundRect(c, px - u * 0.03, y0 - u * 0.005, px + u * 0.03, y1 + u * 0.012, u * 0.008);

    if (falling || lives <= 0 || reel < 0) {
      const l = ropeL * 0.6;
      c.strokeStyle = "#3b2a44"; c.lineWidth = u * 0.004;
      line(c, px, pivotY, px, pivotY + l);
      drawHook(c, px, pivotY + l);
      return;
    }
    const k = reel;
    const ease = 1 - (1 - k) * (1 - k) * (1 - k);
    const l = ropeL * (0.25 + 0.75 * ease);
    c.save();
    c.translate(px, pivotY); c.rotate(theta * ease); c.translate(-px, -pivotY);
    c.strokeStyle = "#3b2a44"; c.lineWidth = u * 0.004;
    line(c, px, pivotY, px, pivotY + l);
    const top = pivotY + l + cab;
    c.lineWidth = u * 0.003;
    line(c, px, pivotY + l, px - fw * 0.38, top);
    line(c, px, pivotY + l, px + fw * 0.38, top);
    // hängender Block wackelt am Seil
    const jig = 0.06 * sin(host.time * 11) * (1 - ease * 0.6) + 0.025 * sin(host.time * 7);
    const shear = fw * 0.05 * sin(host.time * 6 + 1) * (0.4 + theta);
    c.save();
    c.translate(px, top + fh * (1 - jig));
    drawJelly(c, nextCol, shear, fh * (1 - jig), jig, -1, (n + 1) % 10 === 0, false);
    c.restore();
    // Abwurf-Timer als Ring am Haken
    if (k >= 1) {
      const frac = max(0, dropTimer / dropMax);
      const rr = u * 0.024;
      c.fillStyle = "rgba(255,255,255,0.8)"; circle(c, px, pivotY + l, rr);
      const warn = frac < 0.35;
      c.strokeStyle = warn ? "#ff3d6e" : ACCENT2;
      c.lineWidth = u * 0.008;
      if (frac > 0 && (!warn || (trunc(host.time * 8) % 2 === 0))) {
        c.beginPath(); c.arc(px, pivotY + l, rr * 0.72, -90 * DEG, (-90 + 360 * frac) * DEG); c.stroke();
      }
    } else drawHook(c, px, pivotY + l);
    c.restore();
  }

  function drawHook(c, x, y) {
    c.fillStyle = "#6b5a75";
    circle(c, x, y, host.u * 0.009);
  }

  const game = {
    info: {
      id: 15, key: "jellyskyscraper", title: "Jelly Skyscraper", inspiredBy: "Tower Bloxx (2005)",
      howToDe: "Tippe, um das schwingende Wackelpudding-Stockwerk genau auf die schwankende Turmspitze fallen zu lassen.",
      howToEn: "Tap to drop the swinging jelly floor right onto the wobbling tower top."
    },
    theme: { bg: "#ffe6f1", panel: "rgba(255,255,255,0.902)", text: TEXT, accent: "#ff3d7f", accent2: ACCENT2, font: "bold sans-serif" },
    portrait: false,
    song: {
      bpm: 104, bpmMax: 150, root: 60, scale: Scales.MAJOR,
      progression: [0, 5, 3, 4, 0, 3, 1, 4],
      leadWave: Wave.SINE, bassWave: Wave.TRI, arpWave: Wave.PULSE50,
      drums: Drums.SHUFFLE, bassStyle: BassStyle.OOMPAH, swing: 0.3, density: 0.55,
      leadOctave: 1, echo: 0.3, vibrato: 0.85, seed: 23
    },
    sfx: [
      { wave: Wave.SINE, f0: 700, f1: 350, dur: 0.12, vol: 0.2 },                              // 0 loslassen
      { wave: Wave.SINE, f0: 240, f1: 110, dur: 0.22, vol: 0.35, vibrato: 0.9 },               // 1 Platsch-Landung
      { wave: Wave.PULSE25, f0: 880, f1: 880, dur: 0.22, vol: 0.25, arp: [0, 4, 7, 12] },      // 2 perfekt
      { wave: Wave.TRI, f0: 600, f1: 80, dur: 0.6, vol: 0.3, vibrato: 0.5 },                   // 3 fällt runter
      { wave: Wave.NOISE, f0: 900, f1: 100, dur: 0.35, vol: 0.3, noise: 0.8, crush: 0.4 },     // 4 Versuch verloren
      { wave: Wave.SINE, f0: 660, f1: 660, dur: 0.4, vol: 0.25, arp: [0, 4, 7, 12, 16] },      // 5 Extraversuch / Kirsche
      { wave: Wave.PULSE12, f0: 300, f1: 520, dur: 0.15, vol: 0.12 },                          // 6 Seilwinde
      { wave: Wave.TRI, f0: 400, f1: 60, dur: 1.0, vol: 0.35, vibrato: 0.7, crush: 0.3 }       // 7 Spielende / Einsturz
    ],
    host: null,
    reset, update, render,
    touchDown(id, x, y) {
      if (over || overDelay > 0 || falling || reel < 1) return;
      drop(false);
    },
    touchMove(id, x, y) {},
    touchUp(id, x, y) {},
    intensity() { return min(1, placed / 40); },
    debug() {
      return { n, placed, falling, reel, over, overDelay, lives, combo, fw, fh, swingW, swingAmp, swingT, ropeL, cab, centerX, trolley,
        pivotY, camX, camY, baseY, swW, swA, swV, nS, baseX, ybA, hA, windT, danger };
    }
  };
  Arcade.register(game);
})();
