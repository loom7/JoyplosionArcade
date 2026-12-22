"use strict";
(function () {
  const N = 56, STARS = 150, DP = 48, GRACE = 1.6, MAXT = 12;
  const TIER_LIM = [0.03, 0.07, 0.15, 0.35, 0.8, 2.0];
  const TIER_UP = ["", "SATELLITES!", "ASTEROIDS!", "COMETS!", "MOONS!", "PLANETS!", "STARS!"];
  const FOOD = ["FOOD: DEBRIS", "FOOD: SATELLITES", "FOOD: ASTEROIDS", "FOOD: COMETS", "FOOD: MOONS", "FOOD: PLANETS", "FOOD: STARS"];
  const TIER_POINTS = [1, 2, 3, 5, 8, 12, 20];
  const DEBRIS_COL = ["#8a8f9e", "#6f7585", "#a59a8c", "#7e8c99"];
  const ROCK_COL = ["#8b6a52", "#7a5c49", "#9c7b5e", "#6b5a50"];
  const MOON_COL = ["#c9c6d6", "#b8b0a0", "#d8d2e8", "#a8b4c0"];
  const PLANET_COL = ["#3fa7ff", "#e07a3f", "#5fd38f", "#d85fd0"];
  const STAR_COL = ["#fff2b0", "#ffc870", "#b8d8ff", "#ff8f6a"];
  const DISK_R = [2.35, 1.95, 1.6, 1.3], DISK_W = [0.5, 0.42, 0.3, 0.2], DISK_AL = [0.33, 0.6, 0.8, 1];
  const DISK_COL = ["#ff3d2e", "#ff7a1f", "#ffb347", "#fff1c4"];
  const RAD = Math.PI / 180, TAU = Math.PI * 2;
  const ACCENT = "#ff9a2e", ACCENT2 = "#8a6cff";

  // ---------- Objekte ----------
  const ox = new Float64Array(N), oy = new Float64Array(N), ovx = new Float64Array(N), ovy = new Float64Array(N);
  const orr = new Float64Array(N), orot = new Float64Array(N), orv = new Float64Array(N);
  const otype = new Int32Array(N), ovar = new Int32Array(N), oalive = new Uint8Array(N);
  const oeat = new Float64Array(N), oang = new Float64Array(N), odist = new Float64Array(N);
  // ---------- Sterne / Scheibe ----------
  const sx = new Float64Array(STARS), sy = new Float64Array(STARS), ss = new Float64Array(STARS), sp = new Float64Array(STARS), sl = new Float64Array(STARS);
  const dpa = new Float64Array(DP), dpr = new Float64Array(DP), dps = new Float64Array(DP);
  const dpc = new Array(DP);
  const nebX = new Float64Array(3), nebY = new Float64Array(3), nebR = new Float64Array(3);

  // ---------- Zustand ----------
  let hx = 0, hy = 0, pr = 0, tx = 0, ty = 0, offX = 0, offY = 0, activeId = -1, kvx = 0, kvy = 0, zoomAcc = 1;
  let timeLeft = 0, invuln = 0, hitFlash = 0, eatPulse = 0, dying = false, dieT = 0, over = false;
  let combo = 0, comboT = 0, holeTier = 0, diff = 0, tickT = 0, spawnT = 0;
  let host = null;

  // ---------- Formen (wie kotlin.random.Random(7), XorWow) ----------
  function kotlinRandom(seed) {
    let x = seed | 0, y = seed >> 31, z = 0, w = 0, v = ~x, addend = (x << 10) ^ (y >>> 4);
    function nextInt() {
      let t = x; t ^= t >>> 2; x = y; y = z; z = w; const v0 = v; w = v0;
      t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4); v = t; addend = (addend + 362437) | 0;
      return (t + addend) | 0;
    }
    for (let i = 0; i < 64; i++) nextInt();
    return () => (nextInt() >>> 8) / 16777216;
  }
  const rockPath = [];
  (function () {
    const r = kotlinRandom(7), pts = [7, 9, 12];
    for (let k = 0; k < 3; k++) {
      const n = pts[k], p = [];
      for (let j = 0; j < n; j++) {
        const a = (j / n) * TAU, rad = 0.72 + r() * 0.28;
        p.push(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      rockPath.push(p);
    }
  })();
  const tailPath = [0, -0.8, -4.8, 0, 0, 0.8];

  // ---------- Verläufe (einmal je Kontext) ----------
  let gCtx = null, bgGrad, bgH = 0, glowWarm, glowCyan, lensGlow, shade, neb;
  function radial(c, x, y, r, stops) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]);
    return g;
  }
  function makeGradients(c) {
    gCtx = c; bgH = host.h;
    bgGrad = c.createLinearGradient(0, 0, 0, bgH);
    bgGrad.addColorStop(0, "#0a0520"); bgGrad.addColorStop(0.55, "#05030c"); bgGrad.addColorStop(1, "#0b0418");
    glowWarm = radial(c, 0, 0, 1, [0, "rgba(255,230,160,0.8)", 0.45, "rgba(255,154,46,0.333)", 1, "rgba(255,106,0,0)"]);
    glowCyan = radial(c, 0, 0, 1, [0, "rgba(216,251,255,0.667)", 0.5, "rgba(99,214,255,0.267)", 1, "rgba(99,214,255,0)"]);
    lensGlow = radial(c, 0, 0, 1, [0.12, "rgba(0,0,0,0)", 0.3, "rgba(138,108,255,0.333)", 0.55, "rgba(255,122,31,0.133)", 1, "rgba(0,0,0,0)"]);
    shade = radial(c, -0.4, -0.4, 1.7, [0, "rgba(255,255,255,0.133)", 0.4, "rgba(0,0,0,0)", 1, "rgba(0,0,16,0.667)"]);
    neb = [
      radial(c, 0, 0, 1, [0, "rgba(90,42,158,0.2)", 1, "rgba(90,42,158,0)"]),
      radial(c, 0, 0, 1, [0, "rgba(30,90,168,0.165)", 1, "rgba(30,90,168,0)"]),
      radial(c, 0, 0, 1, [0, "rgba(168,35,110,0.149)", 1, "rgba(168,35,110,0)"])
    ];
  }
  const DASH_RING = [0, 0], DASH_DANGER = [0, 0], NO_DASH = [];

  function tierOf(trueR) {
    let t = 0;
    while (t < TIER_LIM.length && trueR >= TIER_LIM[t]) t++;
    return t;
  }

  function spawnObj(initial) {
    let idx = -1;
    for (let i = 0; i < N; i++) if (!oalive[i]) { idx = i; break; }
    if (idx < 0) return;
    const u = host.u, w = host.w, h = host.h, rnd = host.rnd;
    const fw = w;
    const danger = !initial && host.time > GRACE + 1 && rnd.nextFloat() < 0.16 + 0.24 * diff;
    const ratio = danger ? 1.12 + rnd.nextFloat() * 1.5 : 0.2 + rnd.nextFloat() * 0.64;
    const r = Math.max(u * 0.008, pr * ratio);
    let x, y, vx, vy;
    if (initial) {
      let tries = 0;
      do {
        x = u * 0.08 + rnd.nextFloat() * (fw - u * 0.16);
        y = h * 0.16 + rnd.nextFloat() * (h * 0.8);
        tries++;
      } while (tries < 10 && (x - hx) * (x - hx) + (y - hy) * (y - hy) < (u * 0.25) * (u * 0.25));
      const a = rnd.nextFloat() * 6.28;
      const s = u * (0.015 + rnd.nextFloat() * 0.03);
      vx = Math.cos(a) * s; vy = Math.sin(a) * s;
    } else {
      switch (rnd.nextInt(4)) {
        case 0: x = -r; y = h * 0.14 + rnd.nextFloat() * h * 0.84; break;
        case 1: x = w + r; y = h * 0.14 + rnd.nextFloat() * h * 0.84; break;
        case 2: x = rnd.nextFloat() * fw; y = -r; break;
        default: x = rnd.nextFloat() * fw; y = h + r;
      }
      const ax = fw * (0.15 + 0.7 * rnd.nextFloat());
      const ay = h * (0.25 + 0.65 * rnd.nextFloat());
      let dx = ax - x, dy = ay - y;
      const d = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      dx /= d; dy /= d;
      const s = u * (0.06 + rnd.nextFloat() * 0.1) * (1 + 0.7 * diff) * (danger ? 0.7 : 1);
      vx = dx * s; vy = dy * s;
    }
    ox[idx] = x; oy[idx] = y; ovx[idx] = vx; ovy[idx] = vy; orr[idx] = r;
    const type = tierOf(r / zoomAcc / u);
    otype[idx] = type;
    ovar[idx] = rnd.nextInt(4);
    if (type === 3) { orot[idx] = Math.atan2(vy, vx); orv[idx] = 0; }
    else { orot[idx] = rnd.nextFloat() * 6.28; orv[idx] = (rnd.nextFloat() - 0.5) * 2.4 / (1 + ratio); }
    oeat[idx] = -1;
    oalive[idx] = 1;
  }

  function applyZoom(f) {
    pr *= f; zoomAcc *= f;
    for (let i = 0; i < N; i++) if (oalive[i]) {
      ox[i] = hx + (ox[i] - hx) * f; oy[i] = hy + (oy[i] - hy) * f;
      orr[i] *= f; ovx[i] *= f; ovy[i] *= f; odist[i] *= f;
    }
  }

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function clampHole() {
    const h = host.h;
    const minX = pr, maxX = host.w - pr;
    const minY = h * 0.13 + pr, maxY = h - pr;
    if (hx < minX) { hx = minX; kvx = Math.max(kvx, 0); }
    if (hx > maxX) { hx = maxX; kvx = Math.min(kvx, 0); }
    if (hy < minY) { hy = minY; kvy = Math.max(kvy, 0); }
    if (hy > maxY) { hy = maxY; kvy = Math.min(kvy, 0); }
    tx = clamp(tx, minX, maxX); ty = clamp(ty, minY, maxY);
  }

  function moveObjects(dt, interact) {
    const u = host.u, w = host.w, h = host.h;
    for (let i = 0; i < N; i++) {
      if (!oalive[i]) continue;
      if (oeat[i] >= 0) {
        const e = Math.min(1, oeat[i] + dt / 0.4);
        oeat[i] = e;
        oang[i] += dt * (6 + 14 * e);
        const cd = odist[i] * Math.pow(1 - e, 1.4);
        ox[i] = hx + Math.cos(oang[i]) * cd; oy[i] = hy + Math.sin(oang[i]) * cd;
        if (e >= 1) oalive[i] = 0;
        continue;
      }
      ox[i] += ovx[i] * dt; oy[i] += ovy[i] * dt; orot[i] += orv[i] * dt;
      const r = orr[i];
      const m = r + u * 0.4;
      if (ox[i] < -m || ox[i] > w + m || oy[i] < -m || oy[i] > h + m) { oalive[i] = 0; continue; }
      if (!interact) continue;
      const dx = hx - ox[i], dy = hy - oy[i];
      const d = Math.max(0.001, Math.sqrt(dx * dx + dy * dy));
      if (r < pr * 0.9) {
        const range = pr * 3.4 + r;
        if (d < range) {
          const pull = pr * 7 * (1 - d / range);
          ovx[i] += (dx / d * pull - dy / d * pull * 0.35) * dt;
          ovy[i] += (dy / d * pull + dx / d * pull * 0.35) * dt;
        }
        if (d < pr + r * 0.15) startEat(i, d);
      } else {
        const minD = pr + r * 0.82;
        if (d < minD) {
          const nx = dx / d, ny = dy / d;
          const nhx = ox[i] + nx * minD, nhy = oy[i] + ny * minD;
          const ddx = nhx - hx, ddy = nhy - hy;
          hx = nhx; hy = nhy; tx += ddx; ty += ddy; offX += ddx; offY += ddy;
          clampHole();
          if (invuln <= 0) {
            invuln = 0.9; hitFlash = 1;
            timeLeft -= 2; combo = 0;
            kvx = nx * u * 1.4; kvy = ny * u * 1.4;
            ovx[i] -= nx * u * 0.08; ovy[i] -= ny * u * 0.08;
            host.shake(0.45); host.sfx(2);
            host.burst(ox[i] + nx * r, oy[i] + ny * r, "#ff5a3c", 14);
            host.popup(hx, hy - pr * 1.8, "-2s", "#ff4a5a");
          }
        }
      }
    }
  }

  function startEat(i, d) {
    const u = host.u;
    const r = orr[i];
    const ratio = r / pr;
    oeat[i] = 0;
    oang[i] = Math.atan2(oy[i] - hy, ox[i] - hx);
    odist[i] = d;
    pr = Math.sqrt(pr * pr + 0.28 * r * r);
    timeLeft = Math.min(MAXT, timeLeft + 0.3 + 0.75 * ratio);
    combo++; comboT = 1.2;
    const mult = Math.min(4, 1 + Math.trunc(combo / 4));
    const pts = Math.max(1, Math.trunc(TIER_POINTS[otype[i]] * (0.5 + ratio) + 0.5)) * mult;
    host.addScore(pts);
    const col = objColor(i);
    host.popup(ox[i], oy[i] - r, "+" + pts, col);
    host.sfx(ratio > 0.6 ? 1 : 0);
    host.burst(ox[i], oy[i], col, 8);
    eatPulse = 1;
    if (combo >= 5 && combo % 5 === 0) {
      host.sfx(4);
      host.popup(hx, hy - pr * 2.2, "COMBO x" + mult, ACCENT2);
    }
    const nt = tierOf(pr / zoomAcc / u * 0.55);
    if (nt > holeTier) {
      holeTier = nt;
      host.sfx(3); host.shake(0.2);
      host.popup(hx, hy - pr * 2.8, TIER_UP[nt], ACCENT);
      host.burst(hx, hy, ACCENT, 30);
    }
  }

  function objColor(i) {
    switch (otype[i]) {
      case 0: return DEBRIS_COL[ovar[i]];
      case 1: return "#e0b040";
      case 2: return ROCK_COL[ovar[i]];
      case 3: return "#9cebff";
      case 4: return MOON_COL[ovar[i]];
      case 5: return PLANET_COL[ovar[i]];
      default: return STAR_COL[ovar[i]];
    }
  }

  // ---------- Zeichenhilfen ----------
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ring(c, r) { c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); }
  function poly(c, p) {
    c.beginPath(); c.moveTo(p[0], p[1]);
    for (let j = 2; j < p.length; j += 2) c.lineTo(p[j], p[j + 1]);
    c.closePath(); c.fill();
  }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function roundRect(c, l, t, r, b, rad) {
    if (r <= l || b <= t) return;
    const q = Math.min(rad, (r - l) / 2, (b - t) / 2);
    c.beginPath(); c.moveTo(l + q, t);
    c.arcTo(r, t, r, b, q); c.arcTo(r, b, l, b, q); c.arcTo(l, b, l, t, q); c.arcTo(l, t, r, t, q);
    c.closePath(); c.fill();
  }

  function drawObj(c, i) {
    const r = orr[i], x = ox[i], y = oy[i];
    c.save();
    c.translate(x, y);
    const e = oeat[i];
    if (e >= 0) {
      const ang = Math.atan2(hy - y, hx - x);
      c.rotate(ang);
      const s = 1 - 0.75 * e;
      c.scale(s * (1 + 2.2 * e), s / (1 + 1.2 * e));
      c.rotate(-ang);
    }
    c.rotate(orot[i]);
    c.scale(r, r);
    const v = ovar[i];
    switch (otype[i]) {
      case 0: // Weltraumschrott
        if (v < 2) {
          c.fillStyle = DEBRIS_COL[v]; poly(c, rockPath[v]);
          c.fillStyle = "rgba(255,255,255,0.267)"; c.save(); c.translate(-0.2, -0.2); c.scale(0.45, 0.45); poly(c, rockPath[v]); c.restore();
        } else {
          c.fillStyle = DEBRIS_COL[v];
          c.fillRect(-0.9, -0.45, 1.8, 0.9);
          c.strokeStyle = "#3c4250"; c.lineWidth = 0.1; c.lineCap = "round";
          line(c, -0.6, -0.45, -0.6, 0.45); line(c, 0.2, -0.45, 0.2, 0.45);
          c.fillStyle = "#ff6a3c"; circle(c, 0.6, 0, 0.14);
        }
        break;
      case 1: // Satellit
        c.fillStyle = "#2d5bd8";
        c.fillRect(-1, -0.3, 0.58, 0.6); c.fillRect(0.42, -0.3, 0.58, 0.6);
        c.strokeStyle = "#8fb4ff"; c.lineWidth = 0.05; c.lineCap = "round";
        line(c, -0.71, -0.3, -0.71, 0.3); line(c, 0.71, -0.3, 0.71, 0.3);
        line(c, -1, 0, -0.42, 0); line(c, 0.42, 0, 1, 0);
        c.strokeStyle = "#b0b4c0"; c.lineWidth = 0.08;
        line(c, -0.42, 0, 0.42, 0);
        line(c, 0, -0.34, 0, -0.72);
        c.fillStyle = "#e0b040"; roundRect(c, -0.34, -0.34, 0.34, 0.34, 0.1);
        c.fillStyle = "#ffe08a"; c.fillRect(-0.34, -0.34, 0.68, 0.16);
        c.fillStyle = (Math.trunc(host.time * 3) + i) % 2 === 0 ? "#ff3b4a" : "#5a1018";
        circle(c, 0, -0.75, 0.1);
        break;
      case 2: // Asteroid
        c.fillStyle = ROCK_COL[v]; poly(c, rockPath[2]);
        c.fillStyle = "rgba(32,14,4,0.333)";
        circle(c, 0.3, -0.2, 0.22); circle(c, -0.35, 0.25, 0.16); circle(c, 0.1, 0.45, 0.12);
        c.fillStyle = shade; poly(c, rockPath[2]);
        break;
      case 3: // Komet (Kopf in Flugrichtung)
        c.fillStyle = "rgba(99,214,255,0.2)"; poly(c, tailPath);
        c.save(); c.scale(0.7, 0.55); c.fillStyle = "rgba(144,230,255,0.333)"; poly(c, tailPath); c.restore();
        c.save(); c.scale(1.9, 1.9); c.fillStyle = glowCyan; circle(c, 0, 0, 1); c.restore();
        c.fillStyle = "#cff6ff"; circle(c, 0, 0, 0.75);
        c.fillStyle = "#7fa8c0"; c.save(); c.scale(0.45, 0.45); poly(c, rockPath[1]); c.restore();
        break;
      case 4: // Mond
        c.fillStyle = MOON_COL[v]; circle(c, 0, 0, 1);
        c.fillStyle = "rgba(0,0,0,0.2)";
        circle(c, -0.35, -0.3, 0.24); circle(c, 0.4, 0.1, 0.18);
        circle(c, -0.05, 0.5, 0.14); circle(c, 0.25, -0.55, 0.1);
        c.fillStyle = shade; circle(c, 0, 0, 1);
        break;
      case 5: { // Planet
        const ringed = v % 2 === 1;
        if (ringed) {
          c.strokeStyle = "rgba(232,216,176,0.6)"; c.lineWidth = 0.14; c.lineCap = "round";
          c.beginPath(); c.ellipse(0, 0, 1.8, 0.42, 0, Math.PI, TAU); c.stroke();
        }
        c.save(); c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.clip();
        c.fillStyle = PLANET_COL[v]; circle(c, 0, 0, 1);
        c.fillStyle = "rgba(255,255,255,0.2)"; c.fillRect(-1, -0.55, 2, 0.2); c.fillRect(-1, 0.3, 2, 0.12);
        c.fillStyle = "rgba(0,0,0,0.165)"; c.fillRect(-1, -0.1, 2, 0.22); c.fillRect(-1, 0.6, 2, 0.15);
        c.restore();
        c.fillStyle = shade; circle(c, 0, 0, 1);
        if (ringed) {
          c.strokeStyle = "rgba(242,228,192,0.8)"; c.lineWidth = 0.14; c.lineCap = "round";
          c.beginPath(); c.ellipse(0, 0, 1.8, 0.42, 0, 0, Math.PI); c.stroke();
        }
        break;
      }
      default: // Stern
        c.save(); c.scale(2.6, 2.6); c.fillStyle = glowWarm; circle(c, 0, 0, 1); c.restore();
        c.strokeStyle = STAR_COL[v]; c.globalAlpha = 150 / 255; c.lineWidth = 0.1; c.lineCap = "round";
        line(c, -2.3, 0, 2.3, 0); line(c, 0, -2.3, 0, 2.3);
        c.globalAlpha = 1;
        c.fillStyle = STAR_COL[v]; circle(c, 0, 0, 1);
        c.fillStyle = "rgba(255,255,255,0.867)"; circle(c, 0, 0, 0.6);
    }
    c.restore();
  }

  function diskArcs(c, R, start, a) {
    const boost = 1 + 0.6 * eatPulse;
    c.lineCap = "butt";
    for (let j = 0; j < 4; j++) {
      c.globalAlpha = Math.max(0, Math.min(255, Math.trunc(255 * DISK_AL[j] * boost * a))) / 255;
      c.strokeStyle = DISK_COL[j];
      c.lineWidth = DISK_W[j] * R;
      c.beginPath(); c.arc(0, 0, R * DISK_R[j], start, start + Math.PI); c.stroke();
    }
    c.globalAlpha = 1;
  }

  function diskParticles(c, R, front, a) {
    c.globalAlpha = Math.trunc(220 * a) / 255;
    for (let k = 0; k < DP; k++) {
      const s = Math.sin(dpa[k]);
      if ((s > 0) !== front) continue;
      c.fillStyle = dpc[k];
      circle(c, Math.cos(dpa[k]) * dpr[k] * R, s * dpr[k] * R, R * 0.06);
    }
    c.globalAlpha = 1;
  }

  const holeAlpha = () => dying ? Math.max(0, 1 - dieT / 1.1) : 1;

  function drawHoleBack(c, t) {
    const R = pr, a = holeAlpha();
    c.save(); c.translate(hx, hy);
    c.save(); c.scale(R * 5.5, R * 5.5); c.fillStyle = lensGlow; circle(c, 0, 0, 1); c.restore();
    // Gravitationslinsen-Ringe
    c.save(); c.rotate(t * 25 * RAD);
    c.setLineDash(DASH_RING); c.lineCap = "butt"; c.lineWidth = host.u * 0.004;
    c.strokeStyle = "#7fe8ff"; c.globalAlpha = Math.trunc(110 * a) / 255; ring(c, R * 1.9);
    c.rotate(-t * 55 * RAD);
    c.strokeStyle = "#8a6cff"; c.globalAlpha = Math.trunc(85 * a) / 255; ring(c, R * 2.7);
    c.rotate(t * 18 * RAD);
    c.strokeStyle = "#ff9a2e"; c.globalAlpha = Math.trunc(55 * a) / 255; ring(c, R * 3.6);
    c.setLineDash(NO_DASH); c.globalAlpha = 1;
    c.restore();
    // hintere Scheibe
    c.save(); c.rotate(-14 * RAD); c.scale(1, 0.3);
    diskArcs(c, R, Math.PI, a);
    diskParticles(c, R, false, a);
    c.restore();
    c.restore();
  }

  function drawHoleFront(c, t) {
    const R = pr, a = holeAlpha();
    c.save(); c.translate(hx, hy);
    // gelinstes Licht der Scheibe rund um den Horizont
    c.lineCap = "butt";
    c.lineWidth = R * 0.22;
    c.strokeStyle = "#ff9a2e"; c.globalAlpha = Math.trunc(150 * a * (0.8 + 0.2 * Math.sin(t * 3))) / 255;
    ring(c, R * 1.2);
    c.globalAlpha = 1;
    c.fillStyle = "#000000"; circle(c, 0, 0, R);
    c.lineWidth = R * 0.07; c.strokeStyle = "#fff4dc"; c.globalAlpha = Math.trunc(255 * a) / 255;
    ring(c, R * 1.03);
    c.globalAlpha = 1;
    c.save(); c.rotate(-14 * RAD); c.scale(1, 0.3);
    diskArcs(c, R, 0, a);
    diskParticles(c, R, true, a);
    c.restore();
    if (hitFlash > 0) {
      c.strokeStyle = "#ff3b4a"; c.globalAlpha = Math.trunc(220 * hitFlash) / 255;
      c.lineWidth = R * 0.15;
      ring(c, R * (1.4 + (1 - hitFlash) * 1.2));
      c.globalAlpha = 1;
    }
    c.restore();
  }

  function drawUi(c, t) {
    const u = host.u, h = host.h, w = host.w;
    const x0 = u * 0.05, bw = w * 0.32, bh = u * 0.022;
    const y0 = h - u * 0.05;
    c.fillStyle = "rgba(22,11,42,0.6)";
    roundRect(c, x0 - u * 0.006, y0 - u * 0.006, x0 + bw + u * 0.006, y0 + bh + u * 0.006, u * 0.014);
    const frac = clamp(timeLeft / MAXT, 0, 1);
    let col = frac > 0.5 ? "#4fe3ff" : frac > 0.25 ? "#ff9a2e" : "#ff3b4a";
    if (frac <= 0.25 && Math.sin(t * 18) > 0) col = "#ffe0e0";
    c.fillStyle = col;
    roundRect(c, x0, y0, x0 + bw * frac, y0 + bh, u * 0.01);
    c.font = "bold 24.48px sans-serif"; c.textAlign = "left";
    c.fillStyle = "rgba(243,233,255,0.8)";
    c.fillText("TIME", x0, y0 - u * 0.016);
    c.fillStyle = ACCENT;
    c.fillText(FOOD[holeTier], x0 + bw + u * 0.04, y0 + bh);
  }

  const game = {
    info: { id: 10, key: "blackhole", title: "Black Hole", inspiredBy: "Hole.io (2018) / Agar.io (2015)",
      howToDe: "Ziehe das Schwarze Loch, verschlucke Kleineres und weiche Größerem aus.",
      howToEn: "Drag the black hole, swallow smaller things and avoid bigger ones." },
    theme: { bg: "#06030e", panel: "rgba(22,11,42,0.8)", text: "#f3e9ff", accent: ACCENT, accent2: ACCENT2, font: "bold sans-serif" },
    portrait: false,
    song: { bpm: 84, bpmMax: 122, root: 52, scale: Scales.PHRYGIAN, progression: [0, 1, 0, 6, 0, 1, 5, 6],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.SINE, drums: Drums.HALF, bassStyle: BassStyle.ROOT8, swing: 0, density: 0.45,
      leadOctave: 1, echo: 0.45, vibrato: 0.4, seed: 23 },
    sfx: [
      { wave: Wave.SINE, f0: 700, f1: 140, dur: 0.16, vol: 0.22 },
      { wave: Wave.TRI, f0: 320, f1: 55, dur: 0.38, vol: 0.32, vibrato: 0.5 },
      { wave: Wave.NOISE, f0: 500, f1: 70, dur: 0.32, vol: 0.33, noise: 0.8, crush: 0.5 },
      { wave: Wave.PULSE25, f0: 330, f1: 330, dur: 0.55, vol: 0.25, arp: [0, 1, 5, 7, 12, 13] },
      { wave: Wave.PULSE12, f0: 880, f1: 880, dur: 0.14, vol: 0.18, arp: [0, 7, 12] },
      { wave: Wave.PULSE50, f0: 1250, f1: 1250, dur: 0.05, vol: 0.15 },
      { wave: Wave.SAW, f0: 420, f1: 28, dur: 1.2, vol: 0.34, noise: 0.2, vibrato: 0.6 }
    ],
    host: null,

    reset() {
      host = this.host;
      const u = host.u, w = host.w, h = host.h, rnd = host.rnd;
      hx = w * 0.5; hy = h * 0.58; tx = hx; ty = hy; offX = 0; offY = 0; activeId = -1;
      pr = 0.035 * u; zoomAcc = 1;
      kvx = 0; kvy = 0;
      timeLeft = 10; invuln = 0; hitFlash = 0; eatPulse = 0;
      dying = false; dieT = 0; over = false;
      combo = 0; comboT = 0; holeTier = 0; diff = 0; tickT = 0; spawnT = 0.5;
      oalive.fill(0); gCtx = null;
      const dash = u * 0.02;
      DASH_RING[0] = dash; DASH_RING[1] = dash * 0.8;
      DASH_DANGER[0] = dash * 0.7; DASH_DANGER[1] = dash * 0.45;
      for (let i = 0; i < STARS; i++) {
        sx[i] = rnd.nextFloat() * w; sy[i] = rnd.nextFloat() * h;
        sl[i] = 0.2 + rnd.nextFloat() * 0.8;
        ss[i] = u * (0.0018 + sl[i] * 0.0035);
        sp[i] = rnd.nextFloat() * 6.28;
      }
      for (let k = 0; k < DP; k++) {
        dpa[k] = rnd.nextFloat() * 6.28;
        dpr[k] = 1.3 + rnd.nextFloat() * 1.15;
        dps[k] = 3.2 / dpr[k];
        dpc[k] = rnd.nextFloat() < 0.5 ? "#ffe2a0" : rnd.nextFloat() < 0.5 ? "#ff8a3a" : "#ffffff";
      }
      for (let k = 0; k < 3; k++) {
        nebX[k] = w * (0.15 + 0.35 * k) + rnd.nextFloat() * w * 0.1;
        nebY[k] = h * (0.3 + rnd.nextFloat() * 0.5);
        nebR[k] = u * (0.5 + rnd.nextFloat() * 0.35);
      }
      for (let k = 0; k < 12; k++) spawnObj(true);
    },

    update(dt) {
      if (over) return;
      const u = host.u, w = host.w, t = host.time;
      diff = clamp(t / 100, 0, 1);
      for (let k = 0; k < DP; k++) dpa[k] += dt * dps[k] * (dying ? 3 : 1);
      for (let i = 0; i < STARS; i++) {
        sx[i] -= u * 0.012 * sl[i] * dt;
        if (sx[i] < 0) sx[i] += w;
      }
      if (dying) {
        dieT += dt;
        pr *= Math.max(0, 1 - 1.6 * dt);
        moveObjects(dt, false);
        if (dieT >= 1.1) { over = true; host.gameOver(); }
        return;
      }
      // Zeit
      if (t > GRACE) timeLeft -= dt * (1 + 0.9 * diff);
      comboT -= dt; if (comboT <= 0) combo = 0;
      invuln -= dt;
      hitFlash = Math.max(0, hitFlash - dt * 2.5);
      eatPulse = Math.max(0, eatPulse - dt * 3);
      if (timeLeft < 3 && timeLeft > 0) {
        tickT -= dt;
        if (tickT <= 0) { tickT = timeLeft < 1.5 ? 0.25 : 0.5; host.sfx(5); }
      }
      if (timeLeft <= 0) {
        timeLeft = 0; dying = true; dieT = 0;
        host.sfx(6); host.shake(0.7); host.burst(hx, hy, ACCENT2, 40); host.burst(hx, hy, ACCENT, 24);
        return;
      }
      // Loch bewegen (folgt dem Finger relativ)
      const k = Math.min(1, 14 * dt);
      hx += (tx - hx) * k + kvx * dt;
      hy += (ty - hy) * k + kvy * dt;
      const damp = Math.max(0, 1 - 4 * dt);
      kvx *= damp; kvy *= damp;
      clampHole();
      // Zoom heraus, sobald das Loch zu groß wird
      const target = 0.07 * u;
      if (pr > target) applyZoom(1 - (1 - target / pr) * Math.min(1, 1.8 * dt));
      moveObjects(dt, true);
      // Nachschub
      spawnT -= dt;
      let cnt = 0;
      for (let i = 0; i < N; i++) if (oalive[i] && oeat[i] < 0) cnt++;
      if (spawnT <= 0 && cnt < 14 + Math.trunc(10 * diff)) { spawnT = 0.22; spawnObj(false); }
    },

    render(c) {
      const u = host.u, w = host.w, h = host.h, t = host.time;
      if (c !== gCtx || bgH !== h) makeGradients(c);
      c.fillStyle = bgGrad; c.fillRect(0, 0, w, h);
      for (let k = 0; k < 3; k++) {
        c.save(); c.translate(nebX[k] + Math.sin(t * 0.05 + k) * u * 0.05, nebY[k]); c.scale(nebR[k] * 1.6, nebR[k]);
        c.fillStyle = neb[k]; circle(c, 0, 0, 1); c.restore();
      }
      // Sterne mit Gravitationslinsen-Verschiebung
      const lensR = pr * 5;
      c.fillStyle = "#ebe1ff";
      for (let i = 0; i < STARS; i++) {
        let x = sx[i], y = sy[i];
        const dx = x - hx, dy = y - hy;
        const d2 = dx * dx + dy * dy;
        if (d2 < lensR * lensR) {
          const d = Math.max(1, Math.sqrt(d2));
          const push = Math.min(pr * pr * 1.6 / d, pr * 1.4);
          x += dx / d * push; y += dy / d * push;
        }
        const tw = 0.55 + 0.45 * Math.sin(t * (1.5 + sl[i] * 2) + sp[i]);
        c.globalAlpha = clamp(Math.trunc(90 + 160 * tw * sl[i]), 0, 255) / 255;
        circle(c, x, y, ss[i]);
      }
      c.globalAlpha = 1;
      // Objekte (nicht im Verschlucken)
      for (let i = 0; i < N; i++) if (oalive[i] && oeat[i] < 0) {
        drawObj(c, i);
        if (orr[i] >= pr * 0.9 && !dying) {
          const pulse = 0.5 + 0.5 * Math.sin(t * 7 + i);
          c.save(); c.translate(ox[i], oy[i]); c.rotate(t * 40 * RAD);
          c.strokeStyle = "#ff3b4a"; c.globalAlpha = Math.trunc(120 + 110 * pulse) / 255;
          c.lineWidth = u * 0.007; c.lineCap = "butt"; c.setLineDash(DASH_DANGER);
          ring(c, orr[i] * 1.18 + u * 0.006 * pulse);
          c.setLineDash(NO_DASH); c.globalAlpha = 1;
          c.restore();
        }
      }
      drawHoleBack(c, t);
      for (let i = 0; i < N; i++) if (oalive[i] && oeat[i] >= 0) drawObj(c, i);
      drawHoleFront(c, t);
      drawUi(c, t);
    },

    touchDown(id, x, y) {
      if (activeId !== -1) return;
      activeId = id;
      offX = hx - x; offY = hy - y;
      tx = hx; ty = hy;
    },
    touchMove(id, x, y) {
      if (id !== activeId) return;
      tx = x + offX; ty = y + offY;
      if (pr > 0) { tx = clamp(tx, pr, host.w - pr); ty = clamp(ty, host.h * 0.13 + pr, host.h - pr); }
    },
    touchUp(id) { if (id === activeId) activeId = -1; },

    intensity() { return clamp(0.55 * diff + 0.45 * holeTier / 6, 0, 1); },

    debug() {
      return { hx, hy, pr, timeLeft, dying, holeTier, zoomAcc, n: N, ox, oy, ovx, ovy, orr, otype, oalive, oeat };
    }
  };
  Arcade.register(game);
})();
