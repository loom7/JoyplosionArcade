"use strict";
/* Ninja Dojo – Portierung von games/NinjaDojo.kt */
(function () {
  const PI2 = Math.PI * 2;
  const DEG = Math.PI / 180;

  // ---------------------------------------------------------------- Farben
  const cSkyTop = "#0b0820", cSkyMid = "#2a1850", cSkyLow = "#5a2a5e";
  const cMoon = "#fff3d6", cMoonSpot = "#eaddbe";
  const cFar = "#2a2048", cMid = "#1a1433", cNear = "#0e0a1e";
  const cWindow = "#ffc266";
  const cLantern = "#e8402e", cLanternHi = "#ff8a4c";
  const cGold = "#ffd36b", cRope = "#e9d9b0";
  const cNinja = "#07060d", cScarf = "#e8302a";
  const cBamboo = "#2e6b3c", cBambooHi = "#4e9a5a";
  const cPetal = "#ffb7d0", cMist = "#7a4fb0", cDrum = "#8a3a22";
  const cWaterLine = "rgba(168,184,255,0.333)", cCord = "rgba(0,0,0,0.6)", cRib = "rgba(80,10,8,0.4)";
  const cPost = "#2a1a12", cSkin = "#f0e2c0", cCap = "#1a1010", cSplash = "#9fc4ff";

  // ---------------------------------------------------------------- Verläufe
  let shaderH = -1, shaderCtx = null, skyGrad = null, waterGrad = null, mistGrad = null;

  // ---------------------------------------------------------------- Zustand Ninja
  let px = 0, py = 0, vx = 0, vy = 0;
  let ang = 0, spin = 0, spinAcc = 0;
  let attached = -1, ropeL = 0;
  let holding = false, autoHold = true;
  let airTime = 0, highGiven = false, flipsThisAir = 0;
  let dead = false, deadT = 0;
  let ropeFlash = 0, missX = 0, missY = 0;

  // Schal-Spur
  const trailN = 10;
  const trailX = new Float64Array(trailN), trailY = new Float64Array(trailN);
  let trailTick = 0;

  // ---------------------------------------------------------------- Welt
  const hookN = 20;
  const hookX = new Float64Array(hookN), hookY = new Float64Array(hookN);
  const hookOn = new Array(hookN).fill(false);
  const hookSway = new Float64Array(hookN);
  let nextHookX = 0, lastHookY = 0, target = -1;

  const drumN = 6;
  const drumX = new Float64Array(drumN), drumOn = new Array(drumN).fill(false);
  const drumHit = new Float64Array(drumN);

  const petalN = 36;
  const petX = new Float64Array(petalN), petY = new Float64Array(petalN);
  const petPh = new Float64Array(petalN), petS = new Float64Array(petalN);

  let camX = 0, scrollX = 0, scrollV = 0, startX = 0, distTicks = 0, maxX = 0, diff = 0;

  // ---------------------------------------------------------------- Konstanten (in u)
  const G = 4.0, MAX_ROPE = 0.95, MIN_ROPE = 0.22, REEL = 0.18, MAX_SPEED = 3.6, NINJA_R = 0.028;

  let host = null;
  const dbg = { dead: false, px: 0, py: 0, vx: 0, vy: 0, attached: -1, target: -1, camX: 0, diff: 0, hookX: hookX, hookY: hookY };

  function waterY() { return host.h * 0.9; }

  // ================================================================= Lebenszyklus
  function reset() {
    const u = host.u;
    dead = false; deadT = 0;
    hookOn.fill(false); drumOn.fill(false);
    camX = 0; scrollX = 0; scrollV = 0; diff = 0;
    distTicks = 0;
    // Erster Haken + Startschwung
    hookX[0] = u * 0.75; hookY[0] = host.h * 0.28; hookOn[0] = true; hookSway[0] = 0;
    nextHookX = hookX[0]; lastHookY = hookY[0];
    for (let i = 1; i < hookN; i++) spawnHook(i);
    for (let d = 0; d < drumN; d++) drumOn[d] = false;
    attached = 0;
    ropeL = u * 0.42;
    const a = -0.9; // links unten am Haken
    px = hookX[0] + Math.sin(a) * ropeL; py = hookY[0] + Math.cos(a) * ropeL;
    vx = u * 1.3; vy = 0;
    ang = 0; spin = 0; spinAcc = 0;
    holding = true; autoHold = true;
    airTime = 0; highGiven = false; flipsThisAir = 0;
    ropeFlash = 0;
    startX = px; maxX = px;
    for (let i = 0; i < trailN; i++) { trailX[i] = px; trailY[i] = py; }
    for (let i = 0; i < petalN; i++) {
      petX[i] = host.rnd.nextFloat() * host.w; petY[i] = host.rnd.nextFloat() * host.h;
      petPh[i] = host.rnd.nextFloat() * 6.28; petS[i] = 0.6 + host.rnd.nextFloat() * 0.8;
    }
    target = -1;
  }

  function spawnHook(i) {
    const u = host.u;
    const gapBase = u * (0.55 + 0.55 * diff);
    const gap = gapBase * (0.85 + host.rnd.nextFloat() * 0.3);
    nextHookX += gap;
    let y = lastHookY + (host.rnd.nextFloat() - 0.5) * host.h * 0.22;
    y = Math.min(Math.max(y, host.h * 0.19), host.h * (0.46 + 0.06 * diff));
    hookX[i] = nextHookX; hookY[i] = y; hookOn[i] = true;
    hookSway[i] = host.rnd.nextFloat() * 6.28;
    lastHookY = y;
    // Taiko-Trommel als Rettungsinsel (wird mit der Zeit seltener)
    if (diff < 0.85 && host.rnd.nextFloat() < 0.28 * (1 - diff)) {
      for (let d = 0; d < drumN; d++) if (!drumOn[d]) {
        drumOn[d] = true; drumX[d] = nextHookX - gap * 0.5; drumHit[d] = 0; break;
      }
    }
  }

  function intensity() {
    return Math.min(1, Math.max(0, Math.max(diff, (scrollV / host.u - 0.22) / 0.5)));
  }

  // ================================================================= Eingabe
  function touchDown() {
    if (dead) return;
    autoHold = false;
    holding = true;
    if (attached < 0) tryAttach(true);
  }

  function touchUp() {
    if (dead) return;
    autoHold = false;
    holding = false;
    if (attached >= 0) release();
  }

  function findTarget() {
    const u = host.u;
    let best = -1, bestS = Infinity;
    for (let i = 0; i < hookN; i++) if (hookOn[i]) {
      const dx = hookX[i] - px;
      if (dx < -u * 0.08) continue;
      const dy = hookY[i] - py;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > u * MAX_ROPE || d < u * 0.12) continue;
      const s = d - dx * 0.45;
      if (s < bestS) { bestS = s; best = i; }
    }
    return best;
  }

  function tryAttach(fromTap) {
    const t = findTarget();
    if (t >= 0) {
      attached = t;
      const dx = px - hookX[t], dy = py - hookY[t];
      ropeL = Math.sqrt(dx * dx + dy * dy);
      ropeFlash = 0;
      host.sfx(0); host.sfx(1);
      host.burst(hookX[t], hookY[t], cGold, 8);
      // Landen beendet die Luftphase
      airTime = 0;
    } else if (fromTap) {
      host.sfx(7);
      ropeFlash = 0.18;
      missX = px + host.u * 0.35; missY = py - host.u * 0.3;
    }
  }

  function release() {
    attached = -1;
    host.sfx(2);
    const sp = Math.sqrt(vx * vx + vy * vy) / host.u;
    spin = (vx >= 0 ? 1 : -1) * (1.5 + sp * 2.6);
    spinAcc = 0; flipsThisAir = 0; highGiven = false; airTime = 0;
    // kleiner Schwungbonus beim Absprung nach vorn oben
    if (vx > 0 && vy < 0) { vx *= 1.06; vy *= 1.04; }
  }

  // ================================================================= Spiellogik
  function update(dt) {
    const u = host.u;
    updatePetals(dt);
    for (let i = 0; i < drumN; i++) if (drumHit[i] > 0) drumHit[i] -= dt;
    if (ropeFlash > 0) ropeFlash -= dt;
    if (dead) return;

    const t = host.time;
    // Schwierigkeit: wächst mit Strecke und Zeit
    const dist = (maxX - startX) / u;
    diff = Math.min(1, dist / 110 + t / 240);

    // Nebel-Wand (zwingt zum Vorankommen), Schonfrist am Anfang
    if (t > 1.8) {
      scrollV = u * (0.22 + 0.5 * Math.min(1, t / 110) * (0.4 + 0.6 * diff));
      scrollX += scrollV * dt;
    }

    // Halten: solange gehalten und kein Haken, weiter versuchen
    if (holding && attached < 0) tryAttach(false);
    target = attached < 0 ? findTarget() : attached;

    // Physik in 2 Unterschritten
    const sub = 2;
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      vy += G * u * h;
      if (attached >= 0) {
        const hx = hookX[attached], hy = hookY[attached];
        // leichtes Pumpen in Bewegungsrichtung, solange unter dem Haken
        if (py > hy) {
          const dx = px - hx, dy = py - hy;
          const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
          const tx = dy / d, ty = -dx / d; // Tangente (gegen den Uhrzeigersinn)
          const vt = vx * tx + vy * ty;
          const pump = (vt >= 0 ? 1 : -1) * u * 0.55 * h;
          vx += tx * pump; vy += ty * pump;
        }
        ropeL = Math.max(u * MIN_ROPE, ropeL - u * REEL * h);
      }
      px += vx * h; py += vy * h;
      if (attached >= 0) {
        const hx = hookX[attached], hy = hookY[attached];
        const dx = px - hx, dy = py - hy;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > ropeL && d > 0.0001) {
          const nx = dx / d, ny = dy / d;
          px = hx + nx * ropeL; py = hy + ny * ropeL;
          const vr = vx * nx + vy * ny;
          if (vr > 0) { vx -= vr * nx; vy -= vr * ny; }
        }
      }
      const sp = Math.sqrt(vx * vx + vy * vy);
      if (sp > u * MAX_SPEED) { const k = u * MAX_SPEED / sp; vx *= k; vy *= k; }
    }

    // Ausrichtung / Saltos
    if (attached >= 0) {
      const tgt = Math.atan2(hookX[attached] - px, -(hookY[attached] - py));
      let dA = tgt - ang;
      while (dA > 3.14159) dA -= 6.28318;
      while (dA < -3.14159) dA += 6.28318;
      ang += dA * Math.min(1, dt * 14);
    } else {
      airTime += dt;
      const dAng = spin * dt;
      ang += dAng;
      spinAcc += Math.abs(dAng);
      if (spinAcc >= 6.28318 && airTime > 0.15) {
        spinAcc -= 6.28318;
        flipsThisAir++;
        const bonus = 15 * flipsThisAir;
        host.addScore(bonus);
        host.sfx(3);
        host.popup(px, py - u * 0.08, flipsThisAir > 1 ? "SALTO x" + flipsThisAir + " +" + bonus : "SALTO +" + bonus, cGold);
        host.burst(px, py, cPetal, 14);
      }
      if (!highGiven && py < host.h * 0.2 && vy < 0) {
        highGiven = true;
        host.addScore(10);
        host.sfx(6);
        host.popup(px, Math.max(host.h * 0.16, py + u * 0.1), "HIGH +10", cPetal);
      }
    }
    while (ang > 6.28318) ang -= 6.28318;
    while (ang < -6.28318) ang += 6.28318;

    // Trommeln
    const wy = waterY();
    for (let d = 0; d < drumN; d++) if (drumOn[d]) {
      const top = wy - u * 0.075;
      if (vy > 0 && Math.abs(px - drumX[d]) < u * 0.085 && py > top - u * NINJA_R && py < top + u * 0.04 && attached < 0) {
        py = top - u * NINJA_R;
        vy = -Math.max(Math.abs(vy) * 0.85, u * 2.4);
        vx = Math.max(vx, u * 0.9);
        drumHit[d] = 0.3;
        host.sfx(4); host.shake(0.25);
        host.burst(drumX[d], top, cGold, 16);
        host.addScore(5);
        host.popup(drumX[d], top - u * 0.08, "+5", cGold);
        spin = 4; spinAcc = 0; flipsThisAir = 0; highGiven = false; airTime = 0;
      }
      if (drumX[d] < camX - u * 0.4) drumOn[d] = false;
    }

    // Strecke → Punkte
    if (px > maxX) maxX = px;
    const ticks = Math.trunc((maxX - startX) / (u * 0.2));
    if (ticks > distTicks) { host.addScore(ticks - distTicks); distTicks = ticks; }

    // Kamera
    const want = px - host.w * 0.32;
    if (want > camX) camX += (want - camX) * Math.min(1, dt * 4);
    if (camX < scrollX) camX = scrollX;

    // Haken nachladen
    for (let i = 0; i < hookN; i++) if (hookOn[i] && hookX[i] < camX - u * 0.6 && i !== attached) spawnHook(i);

    // Schal-Spur
    trailTick += dt;
    if (trailTick > 0.016) {
      trailTick = 0;
      for (let i = trailN - 1; i >= 1; i--) { trailX[i] = trailX[i - 1]; trailY[i] = trailY[i - 1]; }
    }
    trailX[0] = px; trailY[0] = py;

    // Tod
    if (py > wy - u * 0.01) { die(true); return; }
    if (px < camX - u * 0.02) { die(false); return; }
  }

  function die(water) {
    dead = true;
    attached = -1;
    host.sfx(5);
    host.shake(0.8);
    if (water) {
      host.burst(px, waterY(), cSplash, 34);
      host.burst(px, waterY(), cScarf, 10);
    } else {
      host.burst(Math.max(px, camX + host.u * 0.05), py, cMist, 34);
    }
    host.gameOver();
  }

  function updatePetals(dt) {
    const u = host.u;
    for (let i = 0; i < petalN; i++) {
      petPh[i] += dt * 2.2 * petS[i];
      petX[i] -= dt * u * (0.12 + 0.1 * petS[i]) + Math.sin(petPh[i]) * dt * u * 0.05;
      petY[i] += dt * u * 0.07 * petS[i];
      if (petX[i] < -u * 0.05 || petY[i] > host.h) {
        petX[i] = host.w + host.rnd.nextFloat() * u * 0.3;
        petY[i] = host.rnd.nextFloat() * host.h * 0.8;
      }
    }
  }

  // ================================================================= Grafik
  function ensureShaders(c) {
    if (shaderH === host.h && shaderCtx === c) return;
    shaderH = host.h; shaderCtx = c;
    skyGrad = c.createLinearGradient(0, 0, 0, host.h * 0.9);
    skyGrad.addColorStop(0, cSkyTop); skyGrad.addColorStop(0.55, cSkyMid); skyGrad.addColorStop(1, cSkyLow);
    waterGrad = c.createLinearGradient(0, host.h * 0.9, 0, host.h);
    waterGrad.addColorStop(0, "#1c2350"); waterGrad.addColorStop(1, "#05081a");
    mistGrad = c.createLinearGradient(0, 0, host.u * 0.35, 0);
    mistGrad.addColorStop(0, "rgba(58,30,102,0.933)"); mistGrad.addColorStop(1, "rgba(58,30,102,0)");
  }

  // 32-Bit-Ganzzahlrechnung wie in Kotlin
  function hash(i) {
    let x = (Math.imul(i, 374761393) + 668265263) | 0;
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    x = x ^ (x >>> 16);
    return (x & 0xFFFF) / 65535;
  }

  // ---------------- kleine Zeichenhilfen
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, PI2); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, PI2); }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function roundRect(c, l, t, r, b, rad) {
    const k = Math.min(rad, (r - l) / 2, (b - t) / 2);
    c.beginPath();
    c.moveTo(l + k, t);
    c.arcTo(r, t, r, b, k); c.arcTo(r, b, l, b, k); c.arcTo(l, b, l, t, k); c.arcTo(l, t, r, t, k);
    c.closePath();
  }

  function render(c) {
    ensureShaders(c);
    const u = host.u, w = host.w, hh = host.h;
    const t = host.time;
    c.lineCap = "round"; c.lineJoin = "round";
    c.globalAlpha = 1;

    // Himmel
    c.fillStyle = skyGrad;
    c.fillRect(0, 0, w, hh);

    // Sterne
    c.fillStyle = cMoon;
    for (let i = 0; i < 40; i++) {
      const sx = (hash(i) * w * 1.3 - camX * 0.02) % (w * 1.3);
      const xx = sx < 0 ? sx + w * 1.3 : sx;
      const sy = hash(i + 500) * hh * 0.55;
      const tw = 0.5 + 0.5 * Math.sin(t * (1 + hash(i + 77) * 2) + i);
      c.globalAlpha = Math.trunc(60 + 140 * tw) / 255;
      circle(c, xx, sy, u * (0.002 + 0.003 * hash(i + 9))); c.fill();
    }

    // Mond mit Glanz
    const mx = w * 0.72 - (camX * 0.01) % (w * 0.1), my = hh * 0.3;
    c.globalAlpha = 14 / 255;
    for (let k = 4; k >= 1; k--) { circle(c, mx, my, u * (0.1 + k * 0.045)); c.fill(); }
    c.globalAlpha = 1;
    circle(c, mx, my, u * 0.1); c.fill();
    c.fillStyle = cMoonSpot;
    circle(c, mx - u * 0.03, my - u * 0.02, u * 0.018); c.fill();
    circle(c, mx + u * 0.035, my + u * 0.03, u * 0.012); c.fill();

    // Ferne Berge
    drawMountains(c, 0.08, hh * 0.62, u * 0.28, cFar, 0);
    // Pagoden-Dächer (mittel)
    drawRoofs(c, 0.25, u * 0.55, hh * 0.66, cMid, 100, false);
    // Dächer nah
    drawRoofs(c, 0.5, u * 0.75, hh * 0.76, cNear, 300, true);

    // Wasser
    const wy = waterY();
    c.fillStyle = waterGrad;
    c.fillRect(0, wy, w, hh - wy);
    // Mondspiegelung
    c.fillStyle = cMoon;
    for (let k = 0; k < 6; k++) {
      const yy = wy + u * 0.012 + k * u * 0.014;
      const ww = u * (0.09 - k * 0.01) * (0.8 + 0.2 * Math.sin(t * 2 + k));
      c.globalAlpha = (110 - k * 15) / 255;
      c.fillRect(mx - ww, yy, ww * 2, u * 0.004);
    }
    c.globalAlpha = 1;
    c.strokeStyle = cWaterLine; c.lineWidth = u * 0.003;
    for (let k = 0; k < 8; k++) {
      const wx = ((k * 0.37 * w - camX * 0.9) % w + w) % w;
      const yy = wy + u * (0.02 + (k % 3) * 0.022);
      line(c, wx, yy, wx + u * 0.08, yy);
    }

    // Bambus im Vordergrund (Wasserkante)
    drawBamboo(c, 1.0);

    // Trommeln
    for (let d = 0; d < drumN; d++) if (drumOn[d]) drawDrum(c, drumX[d] - camX, wy, drumHit[d]);

    // Haken/Laternen
    for (let i = 0; i < hookN; i++) if (hookOn[i]) {
      const sx = hookX[i] - camX;
      if (sx < -u * 0.2 || sx > w + u * 0.2) continue;
      drawLantern(c, sx, hookY[i], i, i === target && attached < 0, i === attached);
    }

    // Reichweite-Hilfe: gestrichelte Linie zum Ziel
    if (!dead && attached < 0 && target >= 0) {
      const sx = px - camX;
      c.strokeStyle = cGold; c.globalAlpha = 90 / 255; c.lineWidth = u * 0.004;
      const tx = hookX[target] - camX, ty = hookY[target];
      for (let k = 0; k < 8; k++) {
        const a0 = k / 8, a1 = a0 + 0.05;
        line(c, sx + (tx - sx) * a0, py + (ty - py) * a0, sx + (tx - sx) * a1, py + (ty - py) * a1);
      }
      c.globalAlpha = 1;
    }

    // Seil
    if (attached >= 0) {
      c.strokeStyle = cRope; c.lineWidth = u * 0.006;
      line(c, px - camX, py, hookX[attached] - camX, hookY[attached] + u * 0.035);
    } else if (ropeFlash > 0) {
      c.strokeStyle = cRope; c.globalAlpha = Math.max(0, Math.min(1, Math.trunc(255 * ropeFlash / 0.18) / 255)); c.lineWidth = u * 0.004;
      line(c, px - camX, py, missX - camX, missY);
      c.globalAlpha = 1;
    }

    // Ninja
    drawNinja(c);

    // Kirschblüten
    c.fillStyle = cPetal; c.globalAlpha = 200 / 255;
    for (let i = 0; i < petalN; i++) {
      c.save();
      c.translate(petX[i], petY[i]);
      c.rotate(petPh[i] * 40 * DEG);
      oval(c, -u * 0.008 * petS[i], -u * 0.004 * petS[i], u * 0.008 * petS[i], u * 0.004 * petS[i]);
      c.fill();
      c.restore();
    }

    // Nebelwand links
    const near = Math.min(1, Math.max(0, (px - camX) / (u * 0.5)));
    c.globalAlpha = Math.trunc(120 + 135 * (1 - near)) / 255;
    c.fillStyle = mistGrad;
    c.fillRect(0, 0, u * 0.35, hh);
    c.fillStyle = cMist;
    c.globalAlpha = Math.trunc(50 + 70 * (1 - near)) / 255;
    for (let k = 0; k < 7; k++) {
      const yy = hh * (0.15 + k * 0.12);
      const r = u * (0.05 + 0.02 * Math.sin(t * 1.7 + k * 1.3));
      circle(c, u * 0.02 + r * 0.4 * Math.sin(t + k), yy, r); c.fill();
    }

    // Ninja oberhalb des Bildes: Pfeil-Indikator
    if (!dead && py < host.h * 0.05) {
      const sx = px - camX;
      c.fillStyle = cGold; c.globalAlpha = 220 / 255;
      c.beginPath();
      c.moveTo(sx, hh * 0.13);
      c.lineTo(sx - u * 0.018, hh * 0.16);
      c.lineTo(sx + u * 0.018, hh * 0.16);
      c.closePath();
      c.fill();
    }
    c.globalAlpha = 1;
  }

  function drawMountains(c, par, base, amp, col, seed) {
    const u = host.u;
    const step = u * 0.45;
    const off = camX * par;
    let i = Math.trunc(off / step) - 1;
    c.beginPath();
    c.moveTo(0, waterY());
    while (true) {
      const x = i * step - off;
      const y = base - amp * (0.35 + 0.65 * hash(i + seed));
      c.lineTo(x, y);
      if (x > host.w + step) break;
      i++;
    }
    c.lineTo(host.w, waterY());
    c.closePath();
    c.fillStyle = col;
    c.fill();
  }

  function drawRoofs(c, par, spacing, base, col, seed, near) {
    const u = host.u;
    const off = camX * par;
    let i = Math.trunc(off / spacing) - 1;
    const wy = waterY();
    while (true) {
      const x0 = i * spacing - off;
      if (x0 > host.w + spacing) break;
      const r = hash(i + seed);
      if (r > 0.12) {
        const bw = spacing * (0.55 + 0.3 * hash(i + seed + 1));
        const top = base - u * (0.05 + 0.12 * hash(i + seed + 2));
        const cx = x0 + spacing * 0.5;
        c.fillStyle = col;
        // Gebäudekörper
        c.fillRect(cx - bw * 0.42, top, bw * 0.84, wy - top);
        // geschwungenes Dach
        const rh = u * 0.06;
        c.beginPath();
        c.moveTo(cx - bw * 0.62, top + u * 0.012);
        c.quadraticCurveTo(cx - bw * 0.4, top, cx - bw * 0.22, top - rh);
        c.lineTo(cx + bw * 0.22, top - rh);
        c.quadraticCurveTo(cx + bw * 0.4, top, cx + bw * 0.62, top + u * 0.012);
        c.lineTo(cx + bw * 0.5, top + u * 0.02);
        c.lineTo(cx - bw * 0.5, top + u * 0.02);
        c.closePath();
        c.fill();
        // zweites Stockwerk bei manchen
        if (hash(i + seed + 3) > 0.55) {
          const t2 = top - rh - u * 0.06;
          c.fillRect(cx - bw * 0.22, t2, bw * 0.44, top - rh - t2);
          c.beginPath();
          c.moveTo(cx - bw * 0.38, t2 + u * 0.008);
          c.quadraticCurveTo(cx - bw * 0.25, t2, cx - bw * 0.12, t2 - rh * 0.8);
          c.lineTo(cx + bw * 0.12, t2 - rh * 0.8);
          c.quadraticCurveTo(cx + bw * 0.25, t2, cx + bw * 0.38, t2 + u * 0.008);
          c.closePath();
          c.fill();
        }
        // Fenster mit warmem Licht
        if (near) {
          c.fillStyle = cWindow;
          const nWin = 2 + Math.trunc(hash(i + seed + 4) * 2);
          for (let k = 0; k < nWin; k++) {
            if (hash(i * 7 + k + seed) < 0.4) continue;
            const wx = cx - bw * 0.3 + k * (bw * 0.6 / Math.max(1, nWin - 1));
            const wyy = top + u * 0.05;
            c.globalAlpha = Math.trunc(150 + 60 * Math.sin(host.time * 1.3 + k + i)) / 255;
            c.fillRect(wx - u * 0.012, wyy, u * 0.024, u * 0.03);
          }
          c.globalAlpha = 1;
        } else {
          c.fillStyle = cWindow; c.globalAlpha = 70 / 255;
          c.fillRect(cx - u * 0.008, top + u * 0.04, u * 0.016, u * 0.02);
          c.globalAlpha = 1;
        }
      }
      i++;
    }
  }

  function drawBamboo(c, par) {
    const u = host.u;
    const spacing = u * 0.9;
    const off = camX * par;
    let i = Math.trunc(off / spacing) - 1;
    const wy = waterY();
    while (true) {
      const x0 = i * spacing - off;
      if (x0 > host.w + spacing) break;
      if (hash(i + 900) > 0.4) {
        const n = 2 + Math.trunc(hash(i + 901) * 3);
        for (let k = 0; k < n; k++) {
          const bx = x0 + k * u * 0.025 + hash(i * 3 + k) * u * 0.03;
          const topY = wy - u * (0.1 + 0.14 * hash(i * 5 + k + 3));
          const sway = Math.sin(host.time * 1.2 + i + k) * u * 0.006;
          c.strokeStyle = cBamboo; c.lineWidth = u * 0.011;
          line(c, bx, wy + u * 0.02, bx + sway, topY);
          c.strokeStyle = cBambooHi; c.lineWidth = u * 0.013;
          let yy = wy - u * 0.035;
          while (yy > topY + u * 0.01) {
            const f = (wy - yy) / (wy - topY);
            line(c, bx + sway * f - u * 0.007, yy, bx + sway * f + u * 0.007, yy);
            yy -= u * 0.045;
          }
          // Blatt
          c.fillStyle = cBambooHi;
          c.beginPath();
          c.moveTo(bx + sway, topY);
          c.quadraticCurveTo(bx + sway + u * 0.03, topY - u * 0.02, bx + sway + u * 0.05, topY + u * 0.005);
          c.quadraticCurveTo(bx + sway + u * 0.025, topY + u * 0.005, bx + sway, topY);
          c.fill();
        }
      }
      i++;
    }
  }

  function drawDrum(c, x, wy, hit) {
    const u = host.u;
    const squash = hit > 0 ? hit / 0.3 : 0;
    const top = wy - u * 0.075 + squash * u * 0.012;
    // Pfahl
    c.fillStyle = cPost;
    c.fillRect(x - u * 0.01, top + u * 0.04, u * 0.02, wy + u * 0.03 - (top + u * 0.04));
    // Trommelkörper
    c.fillStyle = cDrum;
    roundRect(c, x - u * 0.07, top, x + u * 0.07, top + u * 0.05, u * 0.02); c.fill();
    c.strokeStyle = cGold; c.lineWidth = u * 0.004;
    line(c, x - u * 0.065, top + u * 0.012, x + u * 0.065, top + u * 0.012);
    line(c, x - u * 0.065, top + u * 0.04, x + u * 0.065, top + u * 0.04);
    // Fell
    c.fillStyle = cSkin;
    oval(c, x - u * 0.075, top - u * 0.012, x + u * 0.075, top + u * 0.012); c.fill();
    // Tomoe-Punkt
    c.fillStyle = cScarf;
    circle(c, x, top, u * 0.008); c.fill();
    if (hit > 0) {
      c.globalAlpha = Math.max(0, Math.min(1, Math.trunc(255 * squash) / 255));
      const rx = u * (0.08 + 0.06 * (1 - squash));
      oval(c, x - rx, top - u * 0.02, x + rx, top + u * 0.02); c.stroke();
      c.globalAlpha = 1;
    }
  }

  function drawLantern(c, x, y, i, isTarget, isAttached) {
    const u = host.u;
    const t = host.time;
    // Aufhängung
    c.strokeStyle = cCord; c.lineWidth = u * 0.003;
    line(c, x, 0, x, y - u * 0.02);
    // Glanz
    const pulse = 0.5 + 0.5 * Math.sin(t * 3 + hookSway[i]);
    c.fillStyle = cLanternHi;
    c.globalAlpha = Math.trunc((isTarget ? 36 : 20) + 8 * pulse) / 255;
    for (let k = 3; k >= 1; k--) { circle(c, x, y + u * 0.04, u * (0.04 + k * 0.022)); c.fill(); }
    c.globalAlpha = 1;
    // Haken-Ring
    c.strokeStyle = cGold; c.lineWidth = u * 0.005;
    circle(c, x, y, u * 0.012); c.stroke();
    // Laternenkörper
    const ly = y + u * 0.04;
    c.fillStyle = cLantern;
    oval(c, x - u * 0.032, ly - u * 0.026, x + u * 0.032, ly + u * 0.028); c.fill();
    c.fillStyle = cLanternHi; c.globalAlpha = 180 / 255;
    oval(c, x - u * 0.016, ly - u * 0.02, x + u * 0.012, ly + u * 0.02); c.fill();
    c.globalAlpha = 1;
    // Rippen
    c.strokeStyle = cRib; c.lineWidth = u * 0.002;
    line(c, x - u * 0.03, ly - u * 0.008, x + u * 0.03, ly - u * 0.008);
    line(c, x - u * 0.03, ly + u * 0.01, x + u * 0.03, ly + u * 0.01);
    // Kappen
    c.fillStyle = cCap;
    c.fillRect(x - u * 0.016, ly - u * 0.032, u * 0.032, u * 0.008);
    c.fillRect(x - u * 0.016, ly + u * 0.026, u * 0.032, u * 0.008);
    // Quaste
    c.strokeStyle = cGold; c.lineWidth = u * 0.003;
    const sw = Math.sin(t * 2 + hookSway[i]) * u * 0.006;
    line(c, x, ly + u * 0.034, x + sw, ly + u * 0.055);
    if (isTarget) {
      c.globalAlpha = Math.trunc(140 + 115 * pulse) / 255; c.lineWidth = u * 0.004;
      circle(c, x, y, u * (0.03 + 0.008 * pulse)); c.stroke();
    }
    if (isAttached) {
      c.strokeStyle = cMoon; c.globalAlpha = 200 / 255; c.lineWidth = u * 0.003;
      circle(c, x, y, u * 0.022); c.stroke();
    }
    c.globalAlpha = 1;
  }

  function drawNinja(c) {
    if (dead) return;
    const u = host.u;
    const sx = px - camX;
    // Schal (Spur)
    c.strokeStyle = cScarf;
    for (let i = 1; i < trailN; i++) {
      c.lineWidth = u * 0.012 * (1 - i / trailN) + u * 0.002;
      line(c, trailX[i - 1] - camX, trailY[i - 1] - u * 0.02, trailX[i] - camX, trailY[i] - u * 0.02);
    }
    c.save();
    c.translate(sx, py);
    c.rotate(ang * 57.2958 * DEG);
    const r = u * NINJA_R;
    const swing = attached >= 0;
    // Körper (Kopf oben = Richtung Seil)
    c.strokeStyle = cNinja; c.lineWidth = u * 0.016;
    line(c, 0, -r * 0.2, 0, r * 1.3);                       // Rumpf
    c.lineWidth = u * 0.011;
    if (swing) {
      line(c, 0, 0, r * 0.3, -r * 1.6);                     // Arm am Seil
      line(c, 0, r * 0.2, -r * 0.8, r * 0.7);
      line(c, 0, r * 1.3, r * 0.6, r * 2.2);                // Beine
      line(c, 0, r * 1.3, -r * 0.4, r * 2.3);
    } else {
      line(c, 0, 0, r * 1.0, -r * 0.6);                     // Hocke/Salto
      line(c, 0, 0, -r * 0.9, -r * 0.3);
      line(c, 0, r * 1.3, r * 0.9, r * 1.0);
      line(c, r * 0.9, r * 1.0, r * 0.5, r * 1.9);
      line(c, 0, r * 1.3, -r * 0.5, r * 1.9);
    }
    // Kopf
    c.fillStyle = cNinja;
    circle(c, 0, -r * 0.9, r * 0.75); c.fill();
    // Stirnband
    c.fillStyle = cScarf;
    c.fillRect(-r * 0.75, -r * 1.25, r * 1.5, r * 0.25);
    // Augenschlitz
    c.fillStyle = cMoon;
    c.fillRect(r * 0.05, -r * 0.95, r * 0.57, r * 0.17);
    c.fillStyle = cNinja;
    circle(c, r * 0.42, -r * 0.865, r * 0.07); c.fill();
    c.restore();
  }

  const game = {
    info: {
      id: 27, key: "ninjadojo", title: "Ninja Dojo", inspiredBy: "Stickman Hook (2018)",
      howToDe: "Halten schwingt am Seil zur nächsten Laterne, loslassen springt ab.",
      howToEn: "Hold to swing from the next lantern, release to leap."
    },
    theme: { bg: "#120e2a", panel: "rgba(30,23,64,0.867)", text: "#f6eedc", accent: "#e8402e", accent2: "#ffb7d0", font: "bold serif" },
    portrait: false,
    song: {
      bpm: 104, bpmMax: 148, root: 57, scale: Scales.PHRYGIAN,
      progression: [0, 1, 0, 6, 0, 1, 5, 4],
      leadWave: Wave.PULSE50, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.MARCH, bassStyle: BassStyle.OOMPAH,
      swing: 0, density: 0.5, leadOctave: 1, echo: 0.3, vibrato: 0.8, seed: 314
    },
    sfx: [
      { wave: Wave.PULSE12, f0: 700, f1: 1600, dur: 0.07, vol: 0.16, noise: 0.35 },                   // 0 Seil werfen
      { wave: Wave.TRI, f0: 1100, f1: 520, dur: 0.06, vol: 0.26 },                                    // 1 Haken greift
      { wave: Wave.PULSE25, f0: 420, f1: 980, dur: 0.10, vol: 0.18 },                                 // 2 Absprung
      { wave: Wave.PULSE50, f0: 880, f1: 880, dur: 0.22, vol: 0.24, arp: [0, 3, 5, 7, 12] },          // 3 Salto
      { wave: Wave.TRI, f0: 170, f1: 55, dur: 0.20, vol: 0.36, noise: 0.25 },                         // 4 Taiko-Sprung
      { wave: Wave.NOISE, f0: 1400, f1: 90, dur: 0.65, vol: 0.34, crush: 0.3 },                       // 5 Platsch / Ende
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.25, vol: 0.22, arp: [0, 5, 7, 10, 12, 17], vibrato: 0.4 }, // 6 hoher Bogen
      { wave: Wave.PULSE12, f0: 320, f1: 180, dur: 0.08, vol: 0.12 }                                  // 7 Fehlwurf
    ],
    host: null,
    reset() { host = this.host; reset(); },
    update(dt) { update(dt); },
    render(ctx) { render(ctx); },
    touchDown(id, x, y) { touchDown(); },
    touchMove(id, x, y) {},
    touchUp(id, x, y) { touchUp(); },
    intensity() { return intensity(); },
    debug() {
      dbg.dead = dead; dbg.px = px; dbg.py = py; dbg.vx = vx; dbg.vy = vy;
      dbg.attached = attached; dbg.target = target; dbg.camX = camX; dbg.diff = diff;
      return dbg;
    }
  };
  Arcade.register(game);
})();
