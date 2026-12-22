"use strict";
(function () {
  // Zustände
  const ORBIT = 0, FLY = 1, DEAD = 2;
  const MAXP = 10, MAXS = 8, NSTARS = 150, TRAIL = 18;
  const TAU = Math.PI * 2, RAD2DEG = 180 / Math.PI, DEG2RAD = Math.PI / 180;
  const PAL_LIGHT = ["#ffb199", "#9ff3e0", "#d9c2ff", "#ffe7a0", "#ccffb8", "#ffc2e2", "#b8e4ff", "#ffd3a0"];
  const PAL_BASE = ["#ff6f61", "#2ec4b6", "#9b72f2", "#ffc145", "#6bd66b", "#ff6fb5", "#4fa8ff", "#ff9636"];
  const PAL_DARK = ["#8e2a3a", "#0e5e66", "#432a86", "#9a5a12", "#1f6b3a", "#8a1f5c", "#1b3f8f", "#8f3a0e"];
  const ACCENT = "#ffc857", ACCENT2 = "#7df9ff";

  // ---------------------------------------------------------------- Verläufe (einmal je Kontext)
  let gCtx = null, bgGrad = null, bgH = -1;
  const bodyGrads = [], haloGrads = [], nebulaGrads = [];
  const NEBULA = [["rgba(58,28,113," + 0x55 / 255 + ")", "rgba(58,28,113,0)"],
    ["rgba(17,126,135," + 0x40 / 255 + ")", "rgba(17,126,135,0)"],
    ["rgba(215,38,61," + 0x40 / 255 + ")", "rgba(215,38,61,0)"]];
  function rgba(hex, a) { const n = parseInt(hex.slice(1), 16); return "rgba(" + (n >> 16) + "," + ((n >> 8) & 255) + "," + (n & 255) + "," + a + ")"; }
  function makeGradients(ctx, h) {
    gCtx = ctx; bgH = h;
    bgGrad = ctx.createLinearGradient(0, 0, 0, h); bgGrad.addColorStop(0, "#060619"); bgGrad.addColorStop(1, "#1c1040");
    for (let i = 0; i < 8; i++) {
      const b = ctx.createRadialGradient(-0.35, -0.4, 0, -0.35, -0.4, 1.55);
      b.addColorStop(0, PAL_LIGHT[i]); b.addColorStop(0.45, PAL_BASE[i]); b.addColorStop(1, PAL_DARK[i]);
      bodyGrads[i] = b;
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0.55, rgba(PAL_BASE[i], 0x55 / 255)); g.addColorStop(1, rgba(PAL_BASE[i], 0));
      haloGrads[i] = g;
    }
    for (let i = 0; i < 3; i++) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, NEBULA[i][0]); g.addColorStop(1, NEBULA[i][1]);
      nebulaGrads[i] = g;
    }
  }

  // ---------------------------------------------------------------- Hintergrundsterne (normiert), Zufall wie kotlin.random.Random(9)
  const stX = new Float64Array(NSTARS), stY = new Float64Array(NSTARS), stDepth = new Float64Array(NSTARS),
    stSize = new Float64Array(NSTARS), stPh = new Float64Array(NSTARS);
  const nebX = [0.2, 0.75, 1.3], nebY = [0.35, 0.7, 0.25], nebR = [0.6, 0.5, 0.45];
  const starPX = new Float64Array(10), starPY = new Float64Array(10);
  (function init() {
    let x = 9, y = 0, z = 0, w = 0, v = ~9, addend = (9 << 10) ^ (0 >>> 4);
    function nextInt() {
      let t = x; t ^= t >>> 2; x = y; y = z; z = w; const v0 = v; w = v0;
      t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4); v = t; addend = (addend + 362437) | 0; return (t + addend) | 0;
    }
    for (let i = 0; i < 64; i++) nextInt();
    const f = () => (nextInt() >>> 8) / 16777216;
    for (let i = 0; i < NSTARS; i++) {
      stX[i] = f(); stY[i] = f(); stDepth[i] = 0.05 + f() * 0.3;
      stSize[i] = f() < 0.08 ? 2.2 : 0.6 + f() * 0.9; stPh[i] = f() * TAU;
    }
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + k * Math.PI / 5;
      const rr = k % 2 === 0 ? 1 : 0.45;
      starPX[k] = Math.cos(a) * rr; starPY[k] = Math.sin(a) * rr;
    }
  })();

  // ---------------------------------------------------------------- Planeten
  const F = () => new Float64Array(MAXP);
  const pOn = new Array(MAXP).fill(false);
  const px = F(), py = F(), pBaseY = F(), pr = F(), pOrb = F(), pCap = F();
  const pPal = new Int32Array(MAXP), pType = new Int32Array(MAXP), pRing = new Array(MAXP).fill(false);
  const pTilt = F(), pMoons = new Int32Array(MAXP), pMoonPh = F(), pMoonW = F(), pBobA = F(), pBobW = F(), pBobPh = F(), pSeq = new Int32Array(MAXP);
  const pFlag = new Array(MAXP).fill(false), pFlagA = F(), pC1x = F(), pC1y = F(), pC2x = F(), pC2y = F(), pPulse = F();

  // Bonussterne
  const sOn = new Array(MAXS).fill(false), sx = new Float64Array(MAXS), sy = new Float64Array(MAXS);

  // Spur
  const trX = new Float64Array(TRAIL), trY = new Float64Array(TRAIL);
  let trHead = 0, trCount = 0;

  // ---------------------------------------------------------------- Spielzustand
  let host = null;
  let state = ORBIT, over = false, t = 0, camX = 0, cur = 0, from = -1;
  let ang = 0, omega = 0, orbR = 0, orbTarget = 0, orbitT = 0, decayAt = 0, warned = false;
  let ax = 0, ay = 0, vx = 0, vy = 0, flyT = 0, deadT = 0, crashed = false, rot = 0, spin = 0;
  let bestSeq = 0, nextSeq = 0, lastX = 0, lastY = 0, lastCap = 0, hinted = false, stars = 0;

  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  const omegaFor = () => Math.min(1.9 + 0.055 * bestSeq, 3.8);
  const flySpeed = () => host.u * Math.min(1.15 + 0.015 * bestSeq, 1.75);

  function reset() {
    const u = host.u;
    pOn.fill(false); sOn.fill(false); pFlag.fill(false);
    state = ORBIT; over = false; t = 0; trCount = 0; trHead = 0;
    bestSeq = 0; nextSeq = 0; stars = 0; hinted = false;
    // Startplanet
    lastX = 0; lastY = host.h * 0.56; lastCap = 0;
    cur = spawnPlanet(host.w * 0.3, host.h * 0.56, true);
    camX = 0; from = -1;
    ang = -Math.PI / 2; omega = omegaFor(); orbR = pOrb[cur]; orbTarget = orbR;
    orbitT = 0; decayAt = 6.5; warned = false;
    ax = px[cur] + Math.cos(ang) * orbR; ay = py[cur] + Math.sin(ang) * orbR;
    rot = ang * RAD2DEG + 90;
    pFlag[cur] = true; pFlagA[cur] = Math.PI * 0.85;
    vx = 0; vy = 0; flyT = 0; deadT = 0; crashed = false; spin = 0;
    ensureAhead();
    void u;
  }

  /** Legt einen Planeten an (Position x/y nur für den Startplaneten genutzt). */
  function spawnPlanet(x0, y0, first) {
    let j = -1;
    for (let i = 0; i < MAXP; i++) if (!pOn[i]) { j = i; break; }
    if (j < 0) return -1;
    const u = host.u, rnd = host.rnd, n = nextSeq;
    const r = first ? u * 0.11 : u * Math.max(0.105 - 0.0019 * n, 0.045) * (0.9 + rnd.nextFloat() * 0.2);
    pr[j] = r;
    pOrb[j] = r + u * 0.06;
    pCap[j] = pOrb[j] + u * Math.max(0.062 - 0.001 * n, 0.035);
    pBobA[j] = n > 12 ? u * Math.min(0.09, (n - 12) * 0.006) : 0;
    pBobW[j] = 0.6 + rnd.nextFloat() * 0.7; pBobPh[j] = rnd.nextFloat() * TAU;
    if (first) { px[j] = x0; pBaseY[j] = y0; } else {
      const base = u * Math.min(0.5 + 0.012 * n, 0.9) * (0.92 + rnd.nextFloat() * 0.2);
      const gap = Math.max(base, lastCap + pCap[j] + u * 0.1);
      const lo = host.h * 0.13 + pCap[j] + pBobA[j];
      const hi = host.h * 0.98 - pCap[j] - pBobA[j];
      let y = host.h * (0.22 + rnd.nextFloat() * 0.62);
      y = clamp(y, lo, hi);
      const dy = y - lastY;
      const dx = Math.sqrt(Math.max(gap * gap - dy * dy, gap * gap * 0.35));
      px[j] = lastX + dx; pBaseY[j] = y;
    }
    py[j] = pBaseY[j] + pBobA[j] * Math.sin(pBobPh[j]);
    pPal[j] = first ? 1 : (nextSeq * 3 + rnd.nextInt(3)) % 8;
    pType[j] = rnd.nextInt(3);
    pRing[j] = !first && rnd.nextFloat() < 0.42;
    pTilt[j] = -25 + rnd.nextFloat() * 50;
    pMoons[j] = first ? 1 : rnd.nextInt(3);
    pMoonPh[j] = rnd.nextFloat() * TAU;
    const mw = 0.5 + rnd.nextFloat() * 0.8;
    pMoonW[j] = mw * (rnd.nextBoolean() ? 1 : -1);
    pC1x[j] = -0.4 + rnd.nextFloat() * 0.3; pC1y[j] = -0.2 + rnd.nextFloat() * 0.5;
    pC2x[j] = 0.2 + rnd.nextFloat() * 0.3; pC2y[j] = -0.5 + rnd.nextFloat() * 0.4;
    pSeq[j] = nextSeq; pFlag[j] = false; pPulse[j] = 0;
    pOn[j] = true;
    // Bonusstern in der Lücke zum Vorgänger
    if (!first && nextSeq > 1 && rnd.nextFloat() < 0.55) {
      for (let k = 0; k < MAXS; k++) if (!sOn[k]) {
        sOn[k] = true;
        sx[k] = (lastX + px[j]) * 0.5;
        sy[k] = clamp((lastY + pBaseY[j]) * 0.5 + (rnd.nextFloat() - 0.5) * u * 0.22, host.h * 0.16, host.h * 0.94);
        break;
      }
    }
    lastX = px[j]; lastY = pBaseY[j]; lastCap = pCap[j];
    nextSeq++;
    return j;
  }

  function ensureAhead() {
    let guard = 0;
    while (lastX < camX + host.w * 1.25 && guard < MAXP) {
      if (spawnPlanet(0, 0, false) < 0) break;
      guard++;
    }
  }

  // ---------------------------------------------------------------- Eingabe
  function touchDown() {
    if (over || state !== ORBIT || t < 0.3) return;
    const sgn = omega >= 0 ? 1 : -1;
    const spd = flySpeed();
    vx = -Math.sin(ang) * sgn * spd; vy = Math.cos(ang) * sgn * spd;
    from = cur; state = FLY; flyT = 0;
    host.sfx(0);
    host.burst(ax - camX - vx * 0.03, ay - vy * 0.03, "#ffb347", 10);
  }

  // ---------------------------------------------------------------- Logik
  function update(dt) {
    if (over) return;
    t += dt;
    const u = host.u;
    if (!hinted && t > 0.4) {
      hinted = true;
      host.popup(ax - camX, ay - u * 0.12, "TAP!", ACCENT2);
    }
    for (let i = 0; i < MAXP; i++) if (pOn[i]) {
      py[i] = pBaseY[i] + pBobA[i] * Math.sin(t * pBobW[i] + pBobPh[i]);
      if (pPulse[i] > 0) pPulse[i] = Math.max(pPulse[i] - dt * 2, 0);
    }

    if (state === ORBIT) {
      ang += omega * dt;
      if (ang > TAU) ang -= TAU; else if (ang < -TAU) ang += TAU;
      orbitT += dt;
      if (orbitT > decayAt) {
        if (!warned) { warned = true; host.sfx(4); host.shake(0.15); }
        orbTarget -= u * 0.045 * dt;
      }
      orbR += (orbTarget - orbR) * Math.min(1, dt * 6);
      ax = px[cur] + Math.cos(ang) * orbR; ay = py[cur] + Math.sin(ang) * orbR;
      rot = lerpAngle(rot, ang * RAD2DEG + 90, dt * 12);
      if (orbR < pr[cur] + u * 0.02) crash();
    } else if (state === FLY) {
      flyT += dt;
      // leichte Anziehung durch nahe Planeten
      for (let j = 0; j < MAXP; j++) if (pOn[j] && j !== from) {
        const dx = px[j] - ax, dy = py[j] - ay;
        const d2 = dx * dx + dy * dy;
        const lim = pCap[j] * 2.2;
        if (d2 < lim * lim && d2 > 1) {
          const d = Math.sqrt(d2);
          const a = u * u * u * 0.02 / d2;
          vx += dx / d * a * dt; vy += dy / d * a * dt;
        }
      }
      ax += vx * dt; ay += vy * dt;
      rot = lerpAngle(rot, Math.atan2(vy, vx) * RAD2DEG + 90, dt * 10);
      collectStars();
      if (state === FLY) tryCapture();
      if (state === FLY) {
        const scrX = ax - camX;
        if (scrX < -u * 0.1 || scrX > host.w * 0.94 || ay < host.h * 0.03 || ay > host.h * 1.02 || flyT > 2.4) lose();
      }
    } else {
      deadT += dt;
      if (!crashed) { ax += vx * dt; ay += vy * dt; vx *= 0.995; vy *= 0.995; rot += spin * dt; }
      if (deadT > 1.1) { over = true; host.gameOver(); return; }
    }
    if (state === ORBIT) collectStars();

    // Kamera folgt dem aktuellen Planeten
    if (state === ORBIT) {
      const target = px[cur] - host.w * 0.3;
      camX += (target - camX) * Math.min(1, dt * 2.6);
    }
    // Aufräumen + Nachschub
    for (let j = 0; j < MAXP; j++) if (pOn[j] && j !== cur && j !== from && px[j] + pCap[j] < camX - u * 0.3) pOn[j] = false;
    for (let k = 0; k < MAXS; k++) if (sOn[k] && sx[k] < camX - u * 0.3) sOn[k] = false;
    ensureAhead();

    // Spur
    if (state !== DEAD || !crashed) {
      trX[trHead] = ax; trY[trHead] = ay;
      trHead = (trHead + 1) % TRAIL; if (trCount < TRAIL) trCount++;
    }
  }

  function collectStars() {
    const rr = host.u * 0.065;
    for (let k = 0; k < MAXS; k++) if (sOn[k]) {
      const dx = sx[k] - ax, dy = sy[k] - ay;
      if (dx * dx + dy * dy < rr * rr) {
        sOn[k] = false; stars++;
        host.addScore(1); host.sfx(3);
        host.burst(sx[k] - camX, sy[k], ACCENT, 14);
        host.popup(sx[k] - camX, sy[k] - host.u * 0.05, "+1", ACCENT);
      }
    }
  }

  function tryCapture() {
    const u = host.u;
    for (let j = 0; j < MAXP; j++) if (pOn[j] && j !== from) {
      const rx = ax - px[j], ry = ay - py[j];
      const d2 = rx * rx + ry * ry;
      if (d2 < pCap[j] * pCap[j]) {
        const d = Math.sqrt(d2);
        const cross = rx * vy - ry * vx;
        const sgn = cross >= 0 ? 1 : -1;
        cur = j; state = ORBIT; from = -1;
        ang = Math.atan2(ry, rx); orbR = d; orbTarget = pOrb[j];
        omega = sgn * omegaFor();
        orbitT = 0; warned = false;
        decayAt = Math.max(4.0 - 0.07 * bestSeq, 2.0);
        pPulse[j] = 1;
        if (pSeq[j] > bestSeq) {
          bestSeq = pSeq[j];
          const perfect = Math.abs(d - pOrb[j]) < u * 0.022;
          pFlag[j] = true; pFlagA[j] = ang;
          if (perfect) {
            host.addScore(2); host.sfx(2); host.shake(0.25);
            host.burst(ax - camX, ay, ACCENT, 26);
            host.popup(px[j] - camX, py[j] - pCap[j] - u * 0.02, "PERFECT +2", ACCENT);
          } else {
            host.addScore(1); host.sfx(1); host.shake(0.12);
            host.burst(ax - camX, ay, PAL_LIGHT[pPal[j]], 16);
            host.popup(px[j] - camX, py[j] - pCap[j] - u * 0.02, "+1", PAL_LIGHT[pPal[j]]);
          }
        } else host.sfx(1);
        return;
      }
    }
  }

  function crash() {
    state = DEAD; crashed = true; deadT = 0;
    host.sfx(5); host.shake(0.6);
    host.burst(ax - camX, ay, "#ffffff", 30);
    host.burst(ax - camX, ay, PAL_BASE[pPal[cur]], 20);
  }

  function lose() {
    state = DEAD; crashed = false; deadT = 0;
    spin = vx >= 0 ? 420 : -420;
    host.sfx(6); host.shake(0.3);
    host.popup(clamp(ax - camX, host.u * 0.2, host.w * 0.85), clamp(ay, host.h * 0.2, host.h * 0.9), "LOST IN SPACE", ACCENT2);
  }

  function lerpAngle(a, b, k) {
    let d = (b - a) % 360;
    if (d > 180) d -= 360; else if (d < -180) d += 360;
    return a + d * Math.min(1, k);
  }

  // ---------------------------------------------------------------- Zeichnen
  const NODASH = [];
  let dashPat = NODASH, dashU = -1;

  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  function ring(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); }
  function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }
  function oval(ctx, l, top, r, b) { ctx.beginPath(); ctx.ellipse((l + r) / 2, (top + b) / 2, (r - l) / 2, (b - top) / 2, 0, 0, TAU); ctx.fill(); }
  function roundRect(ctx, l, top, r, b, rad) {
    const k = Math.min(rad, (r - l) / 2, (b - top) / 2);
    ctx.beginPath();
    ctx.moveTo(l + k, top);
    ctx.arcTo(r, top, r, b, k); ctx.arcTo(r, b, l, b, k); ctx.arcTo(l, b, l, top, k); ctx.arcTo(l, top, r, top, k);
    ctx.closePath(); ctx.fill();
  }

  function render(ctx) {
    const w = host.w, h = host.h, u = host.u;
    if (gCtx !== ctx || bgH !== h) makeGradients(ctx, h);
    if (dashU !== u) { dashU = u; dashPat = [u * 0.018, u * 0.014]; }
    ctx.globalAlpha = 1;
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Nebel (Parallaxe)
    const span = w * 1.6;
    for (let i = 0; i < 3; i++) {
      let nx = (nebX[i] * w - camX * 0.08) % span;
      if (nx < -w * 0.3) nx += span;
      ctx.save(); ctx.translate(nx, nebY[i] * h); ctx.scale(nebR[i] * u * 1.4, nebR[i] * u);
      ctx.fillStyle = nebulaGrads[i]; circle(ctx, 0, 0, 1); ctx.restore();
    }

    // Sterne
    ctx.fillStyle = "#ffffff"; ctx.strokeStyle = "#cfe8ff"; ctx.lineWidth = u * 0.002; ctx.lineCap = "round";
    for (let i = 0; i < NSTARS; i++) {
      let x = (stX[i] * w - camX * stDepth[i]) % w;
      if (x < 0) x += w;
      const y = stY[i] * h;
      const tw = 0.55 + 0.45 * Math.sin(t * (1.2 + stDepth[i] * 6) + stPh[i]);
      const s = stSize[i] * u * 0.0022;
      ctx.globalAlpha = Math.floor(tw * 230) / 255;
      circle(ctx, x, y, s);
      if (stSize[i] > 2) {
        ctx.globalAlpha = Math.floor(tw * 160) / 255;
        const l = s * 3.2 * tw;
        line(ctx, x - l, y, x + l, y); line(ctx, x, y - l, x, y + l);
      }
    }
    ctx.globalAlpha = 1;

    ctx.save();
    ctx.translate(-camX, 0);

    // Fangbereiche + Orbitbahn
    for (let j = 0; j < MAXP; j++) if (pOn[j]) {
      const sxp = px[j] - camX;
      if (sxp < -u * 0.6 || sxp > w + u * 0.6) continue;
      if (j === cur && state === ORBIT) {
        const danger = orbitT > decayAt;
        ctx.lineWidth = u * 0.006; ctx.lineCap = "butt"; ctx.setLineDash(dashPat);
        ctx.strokeStyle = danger ? "#ff4d6d" : ACCENT2;
        ctx.globalAlpha = (danger ? ((Math.floor(t * 8) & 1) === 0 ? 255 : 90) : 150) / 255;
        ring(ctx, px[j], py[j], orbTarget);
        ctx.setLineDash(NODASH);
        // Restzeit bis zum Orbitzerfall
        if (!danger) {
          const frac = 1 - orbitT / decayAt;
          ctx.strokeStyle = ACCENT; ctx.globalAlpha = 200 / 255; ctx.lineWidth = u * 0.008; ctx.lineCap = "round";
          const rr = pCap[j] + u * 0.012;
          if (frac > 0) { ctx.beginPath(); ctx.arc(px[j], py[j], rr, -90 * DEG2RAD, (-90 + 360 * frac) * DEG2RAD); ctx.stroke(); }
        }
      } else if (pSeq[j] > bestSeq) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3 + pSeq[j]);
        ctx.lineWidth = u * 0.004; ctx.lineCap = "butt"; ctx.setLineDash(dashPat);
        ctx.strokeStyle = PAL_LIGHT[pPal[j]]; ctx.globalAlpha = Math.floor(60 + 70 * pulse) / 255;
        ring(ctx, px[j], py[j], pCap[j]);
        ctx.setLineDash(NODASH);
      }
    }
    ctx.globalAlpha = 1;

    // Planeten
    for (let j = 0; j < MAXP; j++) if (pOn[j]) {
      const sxp = px[j] - camX;
      if (sxp < -u * 0.6 || sxp > w + u * 0.6) continue;
      drawPlanet(ctx, j);
    }

    // Bonussterne
    for (let k = 0; k < MAXS; k++) if (sOn[k]) {
      const s = u * (0.032 + 0.005 * Math.sin(t * 5 + k));
      ctx.fillStyle = ACCENT; ctx.globalAlpha = 60 / 255;
      circle(ctx, sx[k], sy[k], s * 1.7);
      ctx.globalAlpha = 1;
      ctx.save(); ctx.translate(sx[k], sy[k]); ctx.rotate((t * 60 + k * 40) * DEG2RAD); ctx.scale(s, s);
      ctx.beginPath(); ctx.moveTo(starPX[0], starPY[0]);
      for (let i = 1; i < 10; i++) ctx.lineTo(starPX[i], starPY[i]);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }

    // Spur
    if (!(state === DEAD && crashed)) {
      ctx.fillStyle = state === FLY ? "#ffd27f" : ACCENT2;
      for (let i = 0; i < trCount; i++) {
        const idx = (trHead - 1 - i + TRAIL * 2) % TRAIL;
        const k = 1 - i / TRAIL;
        ctx.globalAlpha = Math.floor(k * (state === FLY ? 170 : 70)) / 255;
        circle(ctx, trX[idx], trY[idx], u * 0.009 * k);
      }
      ctx.globalAlpha = 1;
      drawAstronaut(ctx);
    }

    // Zielpfeil im Orbit
    if (state === ORBIT) {
      const sgn = omega >= 0 ? 1 : -1;
      const dx = -Math.sin(ang) * sgn, dy = Math.cos(ang) * sgn;
      const pa = 0.5 + 0.5 * Math.sin(t * 7);
      ctx.strokeStyle = ACCENT2; ctx.globalAlpha = Math.floor(110 + 120 * pa) / 255; ctx.lineWidth = u * 0.006; ctx.lineCap = "round";
      const bx = ax + dx * u * 0.07, by = ay + dy * u * 0.07;
      const tx = bx + dx * u * 0.04, ty = by + dy * u * 0.04;
      const nx = -dy * u * 0.018, ny = dx * u * 0.018;
      line(ctx, bx + nx, by + ny, tx, ty);
      line(ctx, bx - nx, by - ny, tx, ty);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawRingArc(ctx, pal, start, alpha1, alpha2) {
    ctx.lineCap = "round";
    ctx.strokeStyle = PAL_LIGHT[(pal + 3) % 8]; ctx.globalAlpha = alpha1 / 255; ctx.lineWidth = 0.22;
    ctx.beginPath(); ctx.ellipse(0, 0, 1.95, 0.42, 0, start, start + Math.PI); ctx.stroke();
    ctx.strokeStyle = "#ffffff"; ctx.globalAlpha = alpha2 / 255; ctx.lineWidth = 0.04;
    ctx.beginPath(); ctx.ellipse(0, 0, 1.95, 0.42, 0, start, start + Math.PI); ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawPlanet(ctx, j) {
    const u = host.u;
    const r = pr[j];
    const pal = pPal[j];
    const pulse = pPulse[j];
    ctx.save();
    ctx.translate(px[j], py[j]);
    ctx.scale(r, r);
    // Halo
    ctx.fillStyle = haloGrads[pal];
    circle(ctx, 0, 0, 1.6 + pulse * 0.5);
    // Ring + Monde hinten
    ctx.save(); ctx.rotate(pTilt[j] * DEG2RAD);
    if (pRing[j]) drawRingArc(ctx, pal, Math.PI, 170, 90);
    drawMoons(ctx, j, false);
    ctx.restore();
    // Körper
    ctx.fillStyle = bodyGrads[pal];
    circle(ctx, 0, 0, 1);
    // Oberfläche
    ctx.save(); ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.clip();
    ctx.fillStyle = PAL_DARK[pal];
    if (pType[j] === 0) { // Gasbänder
      ctx.globalAlpha = 70 / 255;
      ctx.fillRect(-1, -0.45, 2, 0.15);
      ctx.fillRect(-1, 0.05, 2, 0.2);
      ctx.fillStyle = PAL_LIGHT[pal]; ctx.globalAlpha = 60 / 255;
      ctx.fillRect(-1, 0.45, 2, 0.1);
      ctx.fillStyle = PAL_DARK[pal]; ctx.globalAlpha = 120 / 255;
      oval(ctx, 0.15, 0.1, 0.55, 0.24);
    } else if (pType[j] === 1) { // Krater
      ctx.globalAlpha = 90 / 255;
      circle(ctx, pC1x[j], pC1y[j], 0.2);
      circle(ctx, pC2x[j], pC2y[j], 0.13);
      circle(ctx, pC1x[j] + 0.45, pC1y[j] + 0.4, 0.09);
      ctx.fillStyle = PAL_LIGHT[pal]; ctx.globalAlpha = 70 / 255;
      circle(ctx, pC1x[j] - 0.04, pC1y[j] - 0.04, 0.13);
    } else { // Eiskappe
      ctx.fillStyle = "#ffffff"; ctx.globalAlpha = 150 / 255;
      circle(ctx, 0, -1.05, 0.42);
      ctx.globalAlpha = 70 / 255;
      circle(ctx, 0, 1.1, 0.35);
    }
    // Schattenseite
    ctx.fillStyle = "#000018"; ctx.globalAlpha = 70 / 255;
    circle(ctx, 0.35, 0.4, 1);
    ctx.restore();
    ctx.globalAlpha = 1;
    // Flagge
    if (pFlag[j]) {
      ctx.save(); ctx.rotate((pFlagA[j] * RAD2DEG + 90) * DEG2RAD);
      ctx.strokeStyle = "#ededed"; ctx.lineCap = "round"; ctx.lineWidth = 0.05 * clamp(0.11 / (r / u), 1, 2.2);
      line(ctx, 0, -0.98, 0, -1.5);
      ctx.fillStyle = ACCENT;
      ctx.beginPath(); ctx.moveTo(0, -1.5); ctx.lineTo(0.42, -1.39); ctx.lineTo(0, -1.28); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    // Ring + Monde vorne
    ctx.save(); ctx.rotate(pTilt[j] * DEG2RAD);
    if (pRing[j]) drawRingArc(ctx, pal, 0, 220, 120);
    drawMoons(ctx, j, true);
    ctx.restore();
    // Einschlag-Puls
    if (pulse > 0) {
      ctx.strokeStyle = PAL_LIGHT[pal]; ctx.globalAlpha = Math.floor(pulse * 200) / 255; ctx.lineWidth = 0.06;
      ring(ctx, 0, 0, 1 + (1 - pulse) * 1.2);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawMoons(ctx, j, front) {
    for (let m = 0; m < pMoons[j]; m++) {
      const a = pMoonPh[j] + t * pMoonW[j] * (1 + m * 0.4) + m * 2.4;
      const sn = Math.sin(a);
      if ((sn >= 0) !== front) continue;
      const rad = 2.25 + m * 0.45;
      const mx = Math.cos(a) * rad, my = sn * rad * 0.28;
      ctx.fillStyle = m === 0 ? "#d8d4e8" : "#b8c8d8";
      ctx.globalAlpha = (front ? 255 : 200) / 255;
      circle(ctx, mx, my, 0.17 - m * 0.03);
      ctx.fillStyle = "#000018"; ctx.globalAlpha = 70 / 255;
      circle(ctx, mx + 0.05, my + 0.05, 0.13 - m * 0.03);
    }
    ctx.globalAlpha = 1;
  }

  function flame(ctx) { ctx.beginPath(); ctx.moveTo(-0.32, 0); ctx.lineTo(0.32, 0); ctx.lineTo(0, 1); ctx.closePath(); ctx.fill(); }

  function drawAstronaut(ctx) {
    const s = host.u * 0.021;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rot * DEG2RAD);
    ctx.scale(s, s);
    ctx.translate(0, -0.4);
    // Düsenflamme
    if (state === FLY && flyT < 0.35) {
      const len = (1.6 + 0.6 * Math.sin(t * 60)) * (1 - flyT / 0.35);
      ctx.save(); ctx.translate(0, 1.25); ctx.scale(1, len);
      ctx.fillStyle = "#ffb347"; flame(ctx);
      ctx.scale(0.55, 0.6); ctx.fillStyle = "#fff3b0"; flame(ctx);
      ctx.restore();
    }
    // Rucksack
    ctx.fillStyle = "#9aa3c7";
    roundRect(ctx, -0.85, -0.15, 0.85, 0.75, 0.2);
    // Beine
    ctx.fillStyle = "#e4e7f5";
    roundRect(ctx, -0.5, 0.55, -0.1, 1.3, 0.18);
    roundRect(ctx, 0.1, 0.55, 0.5, 1.3, 0.18);
    // Körper
    ctx.fillStyle = "#ffffff";
    roundRect(ctx, -0.62, -0.25, 0.62, 0.85, 0.35);
    // Arme
    ctx.fillStyle = "#e4e7f5";
    circle(ctx, -0.78, 0.3, 0.24); circle(ctx, 0.78, 0.3, 0.24);
    // Brustlicht
    ctx.fillStyle = (Math.floor(t * 3) & 1) === 0 ? ACCENT : "#ff6f61";
    ctx.fillRect(-0.22, 0.12, 0.44, 0.24);
    // Helm
    ctx.fillStyle = "#ffffff";
    circle(ctx, 0, -0.62, 0.64);
    ctx.fillStyle = "#1b2450";
    oval(ctx, -0.44, -0.92, 0.44, -0.36);
    ctx.fillStyle = ACCENT2; ctx.globalAlpha = 140 / 255;
    oval(ctx, -0.3, -0.85, -0.02, -0.68);
    ctx.globalAlpha = 1;
    // Antenne
    ctx.strokeStyle = "#cdd3ea"; ctx.lineWidth = 0.09; ctx.lineCap = "round";
    line(ctx, 0.35, -1.15, 0.48, -1.5);
    ctx.fillStyle = (Math.floor(t * 2) & 1) === 0 ? "#ff4d6d" : "#7a2033";
    circle(ctx, 0.48, -1.55, 0.12);
    ctx.restore();
  }

  const game = {
    info: { id: 9, key: "planets", title: "Planets", inspiredBy: "Lunar Lander (1979) / One-Tap Orbit Hoppers (2015)",
      howToDe: "Tippe, um dich abzustoßen, und fliege in den Orbit des nächsten Planeten.",
      howToEn: "Tap to launch and fly into the orbit of the next planet." },
    theme: { bg: "#0b0b2a", panel: "rgba(28,26,74,0.8)", text: "#f3f0ff", accent: ACCENT, accent2: ACCENT2, font: "bold cursive" },
    portrait: false,
    song: { bpm: 100, bpmMax: 138, root: 62, scale: Scales.LYDIAN, progression: [0, 1, 0, 1, 5, 1, 4, 4],
      leadWave: Wave.TRI, bassWave: Wave.TRI, arpWave: Wave.PULSE12, drums: Drums.HALF, bassStyle: BassStyle.ARP,
      swing: 0, density: 0.45, leadOctave: 1, echo: 0.42, vibrato: 0.5, seed: 23 },
    sfx: [
      { wave: Wave.SINE, f0: 300, f1: 900, dur: 0.18, vol: 0.25 },                               // 0 Absprung
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.22, vol: 0.22, arp: [0, 4, 7, 11] },        // 1 Orbit erreicht
      { wave: Wave.SINE, f0: 880, f1: 880, dur: 0.32, vol: 0.28, arp: [0, 4, 7, 12, 18] },       // 2 Perfekt
      { wave: Wave.PULSE12, f0: 1320, f1: 1320, dur: 0.13, vol: 0.2, arp: [0, 7, 12] },          // 3 Stern
      { wave: Wave.TRI, f0: 440, f1: 330, dur: 0.28, vol: 0.22, vibrato: 0.6 },                  // 4 Orbit-Warnung
      { wave: Wave.NOISE, f0: 1200, f1: 80, dur: 0.5, vol: 0.35, noise: 1, crush: 0.4 },         // 5 Absturz
      { wave: Wave.SINE, f0: 600, f1: 90, dur: 1.0, vol: 0.28, vibrato: 0.5 }                    // 6 ins All getrieben
    ],
    host: null,
    reset() { host = game.host; reset(); },
    update,
    render,
    touchDown,
    touchMove() {},
    touchUp() {},
    intensity() { return clamp(bestSeq / 32, 0, 1); },
    debug() {
      return { state, t, camX, cur, from, ang, omega, orbitT, decayAt, ax, ay, bestSeq, stars, speed: flySpeed(),
        MAXP, pOn, px, py, pBaseY, pBobA, pBobW, pBobPh, pCap, pOrb, pSeq, MAXS, sOn, sx, sy };
    }
  };
  Arcade.register(game);
})();
