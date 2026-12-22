"use strict";
(function () {
  const PI = Math.PI, TAU = Math.PI * 2;
  const min = Math.min, max = Math.max, sin = Math.sin, cos = Math.cos, exp = Math.exp, abs = Math.abs, sqrt = Math.sqrt, atan2 = Math.atan2;
  const clamp = (v, a, b) => v < a ? a : (v > b ? b : v);

  // ---------------- Zustände ----------------
  const ROLL = 0, SIT = 1, LOOK = 2, WALK = 3, JUMP = 4, RING = 5, HOME = 6, PUSH = 7;

  // ---------------- Farben ----------------
  const bodyCol = ["#4f86d9", "#ffb547"];
  const bodyDark = ["#2f5fae", "#d9861e"];
  const fenceCol = ["#3c6fc4", "#f0902a"];
  const roofCol = ["#2c5aa8", "#e0781c"];
  const arrowCol = ["rgba(60,111,196,0.439)", "rgba(240,144,42,0.439)"];
  const stripeCol = "#8e4a1a";
  const flowers = ["#ffffff", "#ffe066", "#ffb3d1", "#e6d3ff"];

  const NC = 24, NP = 6, NH = 48, NF = 46, NT = 40;

  // ---------------- Layout ----------------
  let w = 0, h = 0, u = 0, s = 0;
  const penX0 = new Float32Array(2), penX1 = new Float32Array(2);
  let penT = 0, penB = 0, hutB = 0, meadL = 0, meadR = 0, meadT = 0, meadB = 0, poolR = 0;

  // ---------------- Kälbchen ----------------
  const cOn = new Uint8Array(NC);
  const cKind = new Int32Array(NC), cSpec = new Int32Array(NC), cState = new Int32Array(NC);
  const cT = new Float32Array(NC), cDur = new Float32Array(NC);
  const cx = new Float32Array(NC), cy = new Float32Array(NC);
  const sx = new Float32Array(NC), sy = new Float32Array(NC);
  const tx = new Float32Array(NC), ty = new Float32Array(NC);
  const cAng = new Float32Array(NC), cHead = new Float32Array(NC), cPhase = new Float32Array(NC);
  const cPool = new Int32Array(NC);
  const cWet = new Float32Array(NC), cBlink = new Float32Array(NC);
  const cCarry = new Int32Array(NC);
  const gOffX = new Float32Array(NC), gOffY = new Float32Array(NC);
  const pointerCalf = new Int32Array(16);
  const fingX = new Float32Array(16), fingY = new Float32Array(16);

  // ---------------- Planschbecken ----------------
  const pState = new Int32Array(NP);
  const pScale = new Float32Array(NP), px = new Float32Array(NP), py = new Float32Array(NP), pRip = new Float32Array(NP), pDuck = new Float32Array(NP);

  // ---------------- Herzchen / Tröpfchen ----------------
  const hOn = new Uint8Array(NH);
  const hx = new Float32Array(NH), hy = new Float32Array(NH), hvx = new Float32Array(NH), hvy = new Float32Array(NH), hLife = new Float32Array(NH);
  const hCol = new Array(NH).fill("#ffffff");
  const hType = new Int32Array(NH);

  // ---------------- Deko ----------------
  const fx = new Float32Array(NF), fy = new Float32Array(NF), fCol = new Array(NF).fill("#ffffff");
  const tuX = new Float32Array(NT), tuY = new Float32Array(NT);

  // ---------------- Spielzustand ----------------
  let t = 0, lives = 3, lifeFlash = 0, spawnT = 0, combo = 0, saved = 0, poolTimer = 0, ending = false, endT = 0, over = false;
  const penCount = new Int32Array(2), penJoy = new Float32Array(2);
  let host = null;

  // Zwischenspeicher
  let bgCanvas = null, bgDirty = true;
  const fontCache = [];
  const font = size => { const n = max(1, Math.round(size)); return fontCache[n] || (fontCache[n] = "bold " + n + "px sans-serif"); };
  const numCache = [];
  const numStr = v => numCache[v] || (numCache[v] = String(v));

  // ---------------- Schwierigkeit ----------------
  const spawnInterval = () => max(0.62, 2.5 - t * 0.024);
  const sitTime = () => max(0.55, 2.3 - t * 0.019);
  const lookTime = () => max(0.45, 1.35 - t * 0.01);
  const walkSpeed = () => u * min(0.19, 0.065 + t * 0.0013);
  const maxPools = () => t < 15 ? 2 : t < 40 ? 3 : t < 75 ? 4 : 5;

  // ---------------- Becken ----------------
  function placePool() {
    let slot = -1;
    for (let j = 0; j < NP; j++) if (pState[j] === 0) { slot = j; break; }
    if (slot < 0) return false;
    const r = host.rnd;
    for (let tries = 0; tries < 40; tries++) {
      const x = w * (0.31 + r.nextFloat() * 0.38);
      const y = h * (0.37 + r.nextFloat() * 0.3);
      let ok = true;
      for (let j = 0; j < NP; j++) if (pState[j] !== 0 && pState[j] !== 3) {
        const dx = px[j] - x, dy = py[j] - y;
        if (dx * dx + dy * dy < (poolR * 2.9) * (poolR * 2.9)) { ok = false; break; }
      }
      if (ok) for (let k = 0; k < NC; k++) if (cOn[k]) {
        const dx = cx[k] - x, dy = cy[k] - y;
        if (dx * dx + dy * dy < (poolR + s * 1.8) * (poolR + s * 1.8)) { ok = false; break; }
      }
      if (ok) { px[slot] = x; py[slot] = y; pState[slot] = 1; pScale[slot] = 0; pRip[slot] = r.nextFloat() * 6; return true; }
    }
    return false;
  }

  function activePools() { let n = 0; for (let j = 0; j < NP; j++) if (pState[j] === 1 || pState[j] === 2) n++; return n; }

  function nearestPool(x, y) {
    let best = -1, bd = Infinity;
    for (let j = 0; j < NP; j++) if (pState[j] === 2 || (pState[j] === 1 && pScale[j] > 0.5)) {
      const dx = px[j] - x, dy = py[j] - y, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = j; }
    }
    return best;
  }

  // ---------------- Kälbchen erzeugen ----------------
  function spawnCalf(fromTop, xx, kind, spec) {
    let i = -1;
    for (let k = 0; k < NC; k++) if (!cOn[k]) { i = k; break; }
    if (i < 0) return -1;
    cOn[i] = 1; cKind[i] = kind; cSpec[i] = spec; cCarry[i] = -1;
    cState[i] = ROLL; cT[i] = 0; cDur[i] = 0.95;
    sx[i] = xx; tx[i] = xx;
    if (fromTop) { sy[i] = -h * 0.08; ty[i] = h * (0.2 + host.rnd.nextFloat() * 0.04); }
    else { sy[i] = h * 1.08; ty[i] = h * (0.8 + host.rnd.nextFloat() * 0.04); }
    cx[i] = sx[i]; cy[i] = sy[i];
    cAng[i] = fromTop ? PI / 2 : -PI / 2;
    cHead[i] = 0; cPhase[i] = host.rnd.nextFloat() * 6; cPool[i] = -1; cWet[i] = 0;
    cBlink[i] = 1 + host.rnd.nextFloat() * 3;
    return i;
  }

  function spawnWave() {
    const r = host.rnd;
    const fromTop = r.nextBoolean();
    const kind = r.nextInt(2);
    let spec = 0;
    if (t > 20 && r.nextFloat() < 0.13) spec = 1;
    else if (t > 38 && r.nextFloat() < 0.16) spec = 2;
    const x = w * (0.28 + r.nextFloat() * 0.44);
    spawnCalf(fromTop, x, kind, spec);
    const twinP = t < 28 ? 0 : min(0.32, 0.1 + (t - 28) * 0.004);
    if (r.nextFloat() < twinP) {
      const x2 = x + (x < w * 0.5 ? 1 : -1) * s * 2.6;
      spawnCalf(fromTop, x2, r.nextFloat() < 0.6 ? kind : 1 - kind, 0);
    }
  }

  function startSit(i, dur) { cState[i] = SIT; cT[i] = 0; cDur[i] = dur; }
  const sitFor = i => sitTime() * (cSpec[i] === 1 ? 2.4 : cSpec[i] === 2 ? 0.5 : 1);

  function splash(i) {
    const j = cPool[i];
    cState[i] = RING; cT[i] = 0; cDur[i] = 1.5;
    if (j >= 0) { cx[i] = px[j]; cy[i] = py[j]; pDuck[j] = 1.6; pRip[j] = 0; }
    host.sfx(3); host.shake(0.35);
    host.burst(cx[i], cy[i], "#8fd3ff", 26);
    host.burst(cx[i], cy[i], "#ffffff", 10);
    host.popup(cx[i], cy[i] - s * 2, "Splash!", "#8fd3ff");
    combo = 0;
    lives--; lifeFlash = 0.8;
    if (lives <= 0) { ending = true; endT = 1.3; releaseAll(); }
  }

  function releaseAll() {
    for (let i = 0; i < NC; i++) if (cOn[i] && cCarry[i] >= 0) { cCarry[i] = -1; startSit(i, 1); }
    pointerCalf.fill(-1);
  }

  function updatePools(dt) {
    for (let j = 0; j < NP; j++) {
      pRip[j] += dt;
      pDuck[j] = max(0, pDuck[j] - dt);
      if (pState[j] === 1) { pScale[j] = min(1, pScale[j] + dt * 1.1); if (pScale[j] >= 1) pState[j] = 2; }
      else if (pState[j] === 3) { pScale[j] = max(0, pScale[j] - dt * 1.0); if (pScale[j] <= 0) pState[j] = 0; }
    }
  }

  // ---------------- Herzchen ----------------
  function emit(x, y, vx, vy, col, type) {
    let k = -1;
    for (let n = 0; n < NH; n++) if (!hOn[n]) { k = n; break; }
    if (k < 0) return;
    hOn[k] = 1; hx[k] = x; hy[k] = y; hvx[k] = vx; hvy[k] = vy; hLife[k] = 1; hCol[k] = col; hType[k] = type;
  }

  function updateHearts(dt) {
    for (let k = 0; k < NH; k++) if (hOn[k]) {
      hx[k] += hvx[k] * dt; hy[k] += hvy[k] * dt;
      hLife[k] -= dt * (hType[k] === 1 ? 2.2 : 1.1);
      if (hLife[k] <= 0) hOn[k] = 0;
    }
  }

  // ---------------- Eingabe ----------------
  function canGrab(i) {
    if (!cOn[i] || cCarry[i] >= 0) return false;
    const st = cState[i];
    if (st === ROLL || st === SIT || st === LOOK || st === WALK) return true;
    return st === JUMP && cT[i] < cDur[i] * 0.65;
  }

  function penAt(x, y) {
    const m = u * 0.05;
    for (let p = 0; p < 2; p++) if (x > penX0[p] - m && x < penX1[p] + m && y > penT - m && y < penB + m) return p;
    return -1;
  }

  function penSlotX(p, slot) {
    const mid = (penX0[p] + penX1[p]) * 0.5;
    const off = (penX1[p] - penX0[p]) * 0.22;
    return slot % 2 === 0 ? mid - off : mid + off;
  }

  function penSlotY(slot) {
    const top = hutB + h * 0.07, bot = penB - h * 0.12;
    return top + (bot - top) * (slot >> 1) / 4;
  }

  function drop(i) {
    const p = penAt(cx[i], cy[i]);
    if (p === cKind[i]) {
      // gerettet
      combo++; saved++;
      let pts = 1 + min(3, (combo / 5) | 0);
      if (cSpec[i] === 2) pts += 2;
      host.addScore(pts);
      host.sfx(1); host.sfx(2);
      host.popup(cx[i], cy[i] - s * 2, "+" + pts, p === 0 ? "#bfdbff" : "#ffd79a");
      host.burst(cx[i], cy[i], bodyCol[p], 18);
      for (let n = 0; n < 6; n++) {
        const vx = (host.rnd.nextFloat() - 0.5) * u * 0.5;
        const vy = -u * (0.2 + host.rnd.nextFloat() * 0.2);
        emit(cx[i], cy[i], vx, vy, "#ff6f9c", 0);
      }
      penJoy[p] = 1;
      if (combo > 0 && combo % 5 === 0) {
        host.sfx(6);
        host.popup(w * 0.5, h * 0.2, "Combo x" + combo + "!", "#fff27a");
      }
      cState[i] = HOME; cT[i] = 0; cDur[i] = 0.45;
      sx[i] = cx[i]; sy[i] = cy[i];
      const slot = penCount[p] % 10;
      tx[i] = penSlotX(p, slot); ty[i] = penSlotY(slot);
    } else if (p >= 0) {
      // falscher Stall – freundlich hinausgeschubst
      combo = 0;
      host.sfx(4); host.shake(0.12);
      host.popup(cx[i], cy[i] - s * 2, "Oops!", "#ffffff");
      cState[i] = PUSH; cT[i] = 0; cDur[i] = 0.55;
      sx[i] = cx[i]; sy[i] = cy[i];
      tx[i] = p === 0 ? meadL + s * 0.8 : meadR - s * 0.8;
      ty[i] = clamp(cy[i], meadT + s, meadB - s);
      cAng[i] = p === 0 ? 0 : PI;
    } else {
      // auf der Wiese abgesetzt
      let nx = clamp(cx[i], meadL, meadR), ny = clamp(cy[i], meadT, meadB);
      for (let j = 0; j < NP; j++) if (pState[j] !== 0) {
        const dx = nx - px[j], dy = ny - py[j], d = sqrt(dx * dx + dy * dy);
        const minD = poolR * pScale[j] + s * 1.1;
        if (d < minD) {
          if (d < 1) { nx = px[j]; ny = py[j] - minD; } else { nx = px[j] + dx / d * minD; ny = py[j] + dy / d * minD; }
        }
      }
      cx[i] = nx; cy[i] = ny;
      host.sfx(5);
      host.burst(cx[i], cy[i] + s * 0.5, "#b7e07a", 6);
      startSit(i, sitFor(i) * 0.6);
    }
  }

  // ---------------- Zeichenhilfen ----------------
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ring(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  // Oval wie Android drawOval(left, top, right, bottom)
  function oval(c, l, tp, r, b) { c.beginPath(); c.ellipse((l + r) * 0.5, (tp + b) * 0.5, (r - l) * 0.5, (b - tp) * 0.5, 0, 0, TAU); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function arcDeg(c, x, y, r, start, sweep) { c.beginPath(); c.arc(x, y, r, start * PI / 180, (start + sweep) * PI / 180); c.stroke(); }
  function roundRect(c, l, tp, r, b, rad) {
    c.beginPath();
    c.moveTo(l + rad, tp);
    c.arcTo(r, tp, r, b, rad);
    c.arcTo(r, b, l, b, rad);
    c.arcTo(l, b, l, tp, rad);
    c.arcTo(l, tp, r, tp, rad);
    c.closePath(); c.fill();
  }
  function heart(c, x, y, rot, scale) {
    c.save(); c.translate(x, y); if (rot !== 0) c.rotate(rot); c.scale(scale, scale);
    c.beginPath();
    c.moveTo(0, 0.35);
    c.bezierCurveTo(-0.9, -0.25, -0.45, -0.95, 0, -0.45);
    c.bezierCurveTo(0.45, -0.95, 0.9, -0.25, 0, 0.35);
    c.closePath(); c.fill(); c.restore();
  }

  // ---------------- Zeichnen ----------------
  function drawMeadow(c) {
    // Außenbereich (dunkler, mit Büschen)
    c.fillStyle = "#3a8a3f"; c.fillRect(0, 0, w, h);
    // Wiese mit Mähstreifen
    const bands = 8;
    const bw = (w * 0.56) / bands;
    for (let b = 0; b < bands; b++) {
      c.fillStyle = b % 2 === 0 ? "#6cc155" : "#63b84e";
      c.fillRect(w * 0.22 + b * bw, 0, bw, h);
    }
    // Wiesenränder (weicher Übergang)
    c.fillStyle = "#57a848";
    c.fillRect(w * 0.212, 0, w * 0.22 - w * 0.212, h);
    c.fillRect(w * 0.78, 0, w * 0.788 - w * 0.78, h);
    // Grasbüschel
    c.lineCap = "round";
    c.strokeStyle = "#4e9e40"; c.lineWidth = u * 0.005;
    for (let i = 0; i < NT; i++) {
      const x = tuX[i], y = tuY[i];
      line(c, x, y, x - u * 0.008, y - u * 0.016);
      line(c, x, y, x + u * 0.002, y - u * 0.02);
      line(c, x, y, x + u * 0.01, y - u * 0.014);
    }
    // Blumen
    for (let i = 0; i < NF; i++) {
      c.fillStyle = fCol[i];
      const r = u * 0.007;
      circle(c, fx[i] - r, fy[i], r); circle(c, fx[i] + r, fy[i], r);
      circle(c, fx[i], fy[i] - r, r); circle(c, fx[i], fy[i] + r, r);
      c.fillStyle = "#ffc93c"; circle(c, fx[i], fy[i], r * 0.8);
    }
    // Büsche außen
    for (let side = 0; side < 2; side++) {
      const bx = side === 0 ? w * 0.035 : w * 0.965;
      for (let k = 0; k < 6; k++) {
        const by = h * (0.12 + k * 0.16);
        c.fillStyle = "#2f7434"; circle(c, bx, by + u * 0.01, u * 0.055);
        c.fillStyle = "#3f9445"; circle(c, bx - u * 0.01, by, u * 0.048);
        c.fillStyle = "#56ae5a"; circle(c, bx - u * 0.02, by - u * 0.015, u * 0.02);
      }
    }
  }

  // Unveränderlicher Hintergrund: einmal in ein Offscreen-Canvas, sonst direkt
  function drawBackground(c) {
    if (typeof OffscreenCanvas === "undefined") { drawMeadow(c); return; }
    if (bgDirty) {
      if (!bgCanvas || bgCanvas.width !== w || bgCanvas.height !== h) bgCanvas = new OffscreenCanvas(w, h);
      drawMeadow(bgCanvas.getContext("2d"));
      bgDirty = false;
    }
    c.drawImage(bgCanvas, 0, 0);
  }

  function drawPen(c, p) {
    const x0 = penX0[p], x1 = penX1[p];
    const joy = penJoy[p];
    // Strohboden
    c.fillStyle = "#f2d58a";
    roundRect(c, x0, penT, x1, penB, u * 0.02);
    c.strokeStyle = "rgba(201,161,74,0.333)"; c.lineWidth = u * 0.004;
    let yy = hutB + u * 0.03;
    let n = 0;
    while (yy < penB - u * 0.01) {
      const xa = x0 + (x1 - x0) * (0.15 + 0.6 * ((n * 37) % 10) / 10);
      line(c, xa, yy, xa + u * 0.04, yy + u * 0.012);
      yy += u * 0.045; n++;
    }
    // Bewohner (schlafende Kälbchen)
    const shown = min(10, penCount[p]);
    for (let k = 0; k < shown; k++) {
      const bob = joy > 0 ? abs(sin(joy * 12 + k)) * u * 0.012 : 0;
      drawCalf(c, penSlotX(p, k), penSlotY(k) - bob, p === 0 ? 0 : PI, p, 0, 0.62, 1, 0, 2, 0, sin(t * 2 + k) * 0.4);
    }
    // Zaun
    c.strokeStyle = fenceCol[p]; c.lineWidth = u * 0.016;
    const inner = p === 0 ? x1 : x0;
    const outer = p === 0 ? x0 : x1;
    line(c, x0, penT, x1, penT);
    line(c, x0, penB, x1, penB);
    line(c, outer, penT, outer, penB);
    // Tor zur Wiese: Zaunstücke oben/unten, Mitte offen
    const gT = hutB + (penB - hutB) * 0.12, gB = penB - (penB - hutB) * 0.12;
    line(c, inner, penT, inner, gT);
    line(c, inner, gB, inner, penB);
    c.fillStyle = "#ffffff";
    for (let k = 0; k <= 6; k++) circle(c, outer, penT + (penB - penT) * k / 6, u * 0.012);
    circle(c, inner, gT, u * 0.014); circle(c, inner, gB, u * 0.014);
    // Pfeile im offenen Tor
    c.fillStyle = arrowCol[p];
    const dir = p === 0 ? -1 : 1;
    for (let k = 0; k < 3; k++) {
      const ay = gT + (gB - gT) * (0.25 + 0.25 * k);
      const pulse = (sin(t * 4 - k) * 0.5 + 0.5) * u * 0.01;
      c.beginPath();
      c.moveTo(inner + dir * (u * 0.03 + pulse), ay);
      c.lineTo(inner - dir * (u * 0.01 - pulse), ay - u * 0.03);
      c.lineTo(inner - dir * (u * 0.01 - pulse), ay + u * 0.03);
      c.closePath(); c.fill();
    }
    // Hütte (Dach von oben)
    const jump = joy > 0 ? sin(joy * PI) * u * 0.01 : 0;
    c.fillStyle = roofCol[p];
    roundRect(c, x0 - u * 0.01, penT - u * 0.03 - jump, x1 + u * 0.01, hutB - jump, u * 0.015);
    c.fillStyle = fenceCol[p];
    const midY = (penT - u * 0.03 + hutB) * 0.5 - jump;
    roundRect(c, x0 - u * 0.01, midY, x1 + u * 0.01, hutB - jump, u * 0.015);
    c.strokeStyle = "rgba(0,0,0,0.2)"; c.lineWidth = u * 0.004;
    let lx = x0 + u * 0.02;
    while (lx < x1) { line(c, lx, penT - u * 0.025 - jump, lx, hutB - u * 0.005 - jump); lx += u * 0.035; }
    c.strokeStyle = "rgba(255,255,255,0.333)"; c.lineWidth = u * 0.008;
    line(c, x0, midY, x1, midY);
    // Abzeichen mit Muster der Sorte
    const bx = (x0 + x1) * 0.5, by = midY;
    const br = u * 0.06 * (1 + joy * 0.15);
    c.fillStyle = "#ffffff"; circle(c, bx, by, br * 1.15);
    drawBadge(c, bx, by, br, p);
    // Zähler unter dem Abzeichen
    const cnt = penCount[p];
    if (cnt > 0) {
      c.font = font(u * 0.045); c.fillStyle = "#5a3a10"; c.textAlign = "center";
      c.fillText(numStr(cnt), bx, penB - u * 0.02);
    }
  }

  // Muster-Symbol: Sorte 0 = Punkte, Sorte 1 = Streifen + Herz
  function drawBadge(c, x, y, r, kind) {
    c.fillStyle = bodyCol[kind]; circle(c, x, y, r);
    if (kind === 0) {
      c.fillStyle = "#ffffff";
      circle(c, x - r * 0.35, y - r * 0.3, r * 0.26);
      circle(c, x + r * 0.38, y - r * 0.1, r * 0.2);
      circle(c, x - r * 0.05, y + r * 0.42, r * 0.24);
    } else {
      c.strokeStyle = stripeCol; c.lineWidth = r * 0.22;
      line(c, x - r * 0.45, y - r * 0.75, x - r * 0.45, y + r * 0.75);
      line(c, x + r * 0.45, y - r * 0.75, x + r * 0.45, y + r * 0.75);
      c.fillStyle = "#ffffff";
      heart(c, x, y + r * 0.08, 0, r * 0.55);
    }
    c.strokeStyle = "rgba(0,0,0,0.251)"; c.lineWidth = r * 0.08;
    ring(c, x, y, r);
  }

  function drawPool(c, j) {
    const sc = pScale[j];
    const wob = (pState[j] === 1 || pState[j] === 3) ? 1 + sin(pRip[j] * 18) * 0.05 * (1 - sc) : 1;
    const r = poolR * sc * wob;
    if (r < 1) return;
    const x = px[j], y = py[j];
    // Schatten
    c.fillStyle = "rgba(0,0,0,0.188)"; circle(c, x + u * 0.008, y + u * 0.012, r * 1.08);
    // Aufblasring: rosa/weiße Segmente
    const segs = 12;
    c.lineWidth = r * 0.26; c.lineCap = "butt";
    for (let k = 0; k < segs; k++) {
      c.strokeStyle = k % 2 === 0 ? "#ff7fa8" : "#fff4c2";
      arcDeg(c, x, y, r * 0.95, k * 360 / segs, 360 / segs + 0.5);
    }
    c.lineCap = "round";
    // Wasser
    c.fillStyle = "#54c6eb"; circle(c, x, y, r * 0.82);
    c.fillStyle = "#7fd8f2"; circle(c, x - r * 0.12, y - r * 0.12, r * 0.6);
    // Wellenringe
    c.lineWidth = u * 0.004; c.strokeStyle = "#ffffff";
    const ga = c.globalAlpha;
    for (let k = 0; k < 2; k++) {
      const ph = (pRip[j] * 0.5 + k * 0.5) % 1;
      c.globalAlpha = ga * ((((1 - ph) * 150) | 0) / 255);
      ring(c, x + r * 0.1, y + r * 0.05, r * (0.15 + 0.6 * ph));
    }
    c.globalAlpha = ga;
    // Glitzer
    c.fillStyle = "rgba(255,255,255,0.8)";
    circle(c, x - r * 0.38, y - r * 0.35, r * 0.07);
    circle(c, x - r * 0.22, y - r * 0.48, r * 0.04);
    // Glanz auf dem Ring
    c.strokeStyle = "rgba(255,255,255,0.533)"; c.lineWidth = r * 0.06;
    arcDeg(c, x, y, r * 0.95, 200, 50);
  }

  function drawRing(c, i) {
    const j = cPool[i];
    const p = clamp(cT[i] / cDur[i], 0, 1);
    const bob = sin(cT[i] * 9) * u * 0.006;
    const x = cx[i], y = cy[i] + bob;
    // Rettungsring
    c.lineWidth = s * 0.45; c.lineCap = "butt";
    for (let k = 0; k < 8; k++) {
      c.strokeStyle = k % 2 === 0 ? "#ff4d4d" : "#ffffff";
      arcDeg(c, x, y, s * 1.15, k * 45 + cT[i] * 40, 45.5);
    }
    c.lineCap = "round";
    drawCalf(c, x, y, -PI / 2 + sin(cT[i] * 5) * 0.2, cKind[i], cSpec[i], 0.85, 1, sin(cT[i] * 7) * 0.3, 1, 0, 0);
    // Bademeister-Ente schwimmt heran
    if (j >= 0) {
      const a = -0.6 + p * 0.9;
      const dr = s * 1.9;
      drawDuck(c, x + cos(a) * dr, y + sin(a) * dr * 0.6, cT[i]);
    }
  }

  function drawDuck(c, x, y, tt) {
    const d = s * 0.75;
    c.fillStyle = "rgba(0,0,0,0.188)"; circle(c, x + d * 0.1, y + d * 0.2, d * 0.95);
    c.fillStyle = "#ffd93b";
    oval(c, x - d, y - d * 0.7, x + d * 0.6, y + d * 0.7);
    circle(c, x + d * 0.55, y - d * 0.35, d * 0.5);
    c.fillStyle = "#ff8a1f";
    oval(c, x + d * 0.9, y - d * 0.45, x + d * 1.35, y - d * 0.2);
    c.fillStyle = "#222222"; circle(c, x + d * 0.7, y - d * 0.48, d * 0.08);
    // Bademeister-Mütze + Pfeife
    c.fillStyle = "#ff4d4d";
    oval(c, x + d * 0.2, y - d * 0.95, x + d * 0.85, y - d * 0.6);
    c.fillStyle = "#ffffff"; circle(c, x + d * 1.15, y - d * 0.05 + sin(tt * 20) * d * 0.04, d * 0.12);
  }

  function drawCalfState(c, i) {
    const st = cState[i];
    const carried = cCarry[i] >= 0;
    let ang = cAng[i], scale = 1, pose = 0, eyes = 0, headAng = 0, leg = 0;
    let tail = sin(cPhase[i] * 3) * 0.5;
    const x = cx[i];
    let y = cy[i];
    if (carried) {
      scale = 1.22 + sin(cT[i] * 8) * 0.03;
      eyes = 1;
      leg = cPhase[i] * 22;
      ang = -PI / 2 + sin(cT[i] * 6) * 0.25;
      tail = sin(cPhase[i] * 14) * 0.8;
    } else if (st === ROLL) {
      const p = min(1, cT[i] / cDur[i]);
      ang += (1 - p) * (1 - p) * 14 * (sy[i] < 0 ? 1 : -1);
      pose = 1; scale = 0.9 + 0.1 * abs(sin(cT[i] * 14));
      if (host.rnd.nextFloat() < 0.15) emit(x, y + s * 0.5, 0, -u * 0.03, "#dcefb0", 1);
    } else if (st === SIT) {
      pose = 1;
      if (cSpec[i] === 1) eyes = 2;
      if (cWet[i] > 0) headAng = sin(cPhase[i] * 25) * 0.25 * min(1, cWet[i]);
    } else if (st === LOOK) {
      pose = 1; headAng = cHead[i];
    } else if (st === WALK) {
      leg = cPhase[i] * (cSpec[i] === 2 ? 16 : 10);
      scale = 1 + sin(cPhase[i] * 20) * 0.02;
      if (cSpec[i] === 1) eyes = 2;
    } else if (st === JUMP) {
      const p = min(1, cT[i] / cDur[i]);
      scale = 1 + sin(p * PI) * 0.45;
      leg = 0; eyes = 1;
      y -= sin(p * PI) * u * 0.04;
    } else if (st === HOME) {
      const p = min(1, cT[i] / cDur[i]);
      scale = 1 + sin(p * PI) * 0.35 - p * 0.38;
      y -= sin(p * PI) * u * 0.05;
      eyes = 3; pose = 1;
    } else if (st === PUSH) {
      const p = min(1, cT[i] / cDur[i]);
      ang += (1 - p) * 6; pose = 1; eyes = 1;
    }
    if (!carried && st !== JUMP && st !== HOME) {
      // Bodenschatten
      c.fillStyle = "rgba(0,0,0,0.149)";
      oval(c, x - s * 1.0, y - s * 0.55 + s * 0.25, x + s * 1.0, y + s * 0.55 + s * 0.25);
    }
    if (cBlink[i] < 0 && eyes === 0) eyes = 2;
    if (cSpec[i] === 2 && st === WALK && host.rnd.nextFloat() < 0.3)
      emit(x - cos(ang) * s, y - sin(ang) * s, 0, 0, "#fff27a", 1);
    drawCalf(c, x, y, ang, cKind[i], cSpec[i], scale, pose, headAng, eyes, leg, tail);

    // Blasen über dem Kopf (nicht gedreht)
    if (!carried) {
      c.textAlign = "center";
      if (st === LOOK) {
        drawBubble(c, x + s * 0.9, y - s * 1.7);
        c.font = font(s * 0.9); c.fillStyle = "#3a6e2e";
        c.fillText("?", x + s * 0.9, y - s * 1.4);
      } else if (st === SIT && cSpec[i] === 1) {
        c.font = font(s * (0.6 + 0.2 * sin(cPhase[i] * 2))); c.fillStyle = "rgba(255,255,255,0.8)";
        c.fillText("z", x + s * 0.9, y - s * 1.1 - (cPhase[i] % 1.2) * s * 0.6);
      }
      if (st === WALK && cT[i] < 0.6) {
        // Vorfreude: kleines Wassertropfen-Symbol
        c.fillStyle = "#54c6eb";
        circle(c, x + s * 0.9, y - s * 1.5, s * 0.25);
      }
    }
  }

  function drawBubble(c, x, y) {
    c.fillStyle = "rgba(255,255,255,0.949)";
    circle(c, x, y, s * 0.62);
    circle(c, x - s * 0.45, y + s * 0.55, s * 0.13);
  }

  // Kälbchen von oben, Blick in Richtung ang. pose 0 = stehend/laufend, 1 = sitzend.
  // eyes: 0 normal, 1 überrascht, 2 geschlossen, 3 glücklich.
  function drawCalf(c, x, y, ang, kind, spec, scale, pose, headAng, eyes, legPhase, tail) {
    const k = s * scale * (spec === 2 ? 0.9 : 1);
    c.save();
    c.translate(x, y);
    c.rotate(ang);
    const body = bodyCol[kind], dark = bodyDark[kind];
    // Schwänzchen
    c.strokeStyle = dark; c.lineWidth = k * 0.13;
    const tx2 = -k * 1.25, ty2 = tail * k * 0.45;
    line(c, -k * 0.8, 0, tx2, ty2);
    c.fillStyle = "#5a3a2a"; circle(c, tx2, ty2, k * 0.14);
    // Beinchen
    if (pose === 0) {
      c.fillStyle = dark;
      for (let n = 0; n < 4; n++) {
        const fx0 = n < 2 ? k * 0.32 : -k * 0.52;
        const side = n % 2 === 0 ? -1 : 1;
        const swing = sin(legPhase + ((n === 0 || n === 3) ? 0 : PI)) * k * 0.2;
        oval(c, fx0 + swing - k * 0.17, side * k * 0.58 - k * 0.12, fx0 + swing + k * 0.17, side * k * 0.58 + k * 0.12);
        c.fillStyle = "#4a3426";
        circle(c, fx0 + swing + k * 0.1, side * k * 0.66, k * 0.07);
        c.fillStyle = dark;
      }
    }
    // Körper
    const bcx = -k * 0.15, ba = k * 0.78, bb = k * (pose === 1 ? 0.66 : 0.6);
    c.fillStyle = dark;
    oval(c, bcx - ba - k * 0.04, -bb - k * 0.04, bcx + ba + k * 0.04, bb + k * 0.04);
    c.fillStyle = body;
    oval(c, bcx - ba, -bb, bcx + ba, bb);
    if (kind === 0) {
      c.fillStyle = "#ffffff";
      circle(c, bcx - k * 0.35, -k * 0.22, k * 0.22);
      circle(c, bcx + k * 0.25, k * 0.25, k * 0.18);
      circle(c, bcx - k * 0.12, k * 0.33, k * 0.11);
      circle(c, bcx + k * 0.35, -k * 0.3, k * 0.1);
    } else {
      c.strokeStyle = stripeCol; c.lineWidth = k * 0.15;
      for (let n = 0; n < 3; n++) {
        const sxp = bcx - k * 0.42 + n * k * 0.36;
        const q = (sxp - bcx) / ba;
        const half = bb * sqrt(max(0, 1 - q * q)) * 0.78;
        line(c, sxp, -half, sxp, half);
      }
    }
    // Glanz
    c.fillStyle = "rgba(255,255,255,0.251)";
    oval(c, bcx - ba * 0.6, -bb * 0.85, bcx + ba * 0.3, -bb * 0.35);

    // Kopf (dreht sich um den Hals)
    c.save();
    c.translate(k * 0.45, 0); c.rotate(headAng); c.translate(-k * 0.45, 0);
    const hx0 = k * 0.88, hr = k * 0.5;
    // Öhrchen (wackeln)
    const wig = sin((legPhase + t * 3) * 1.3) * k * 0.06;
    c.fillStyle = dark;
    oval(c, hx0 - k * 0.22, -hr - k * 0.32 + wig, hx0 + k * 0.08, -hr + k * 0.12 + wig);
    oval(c, hx0 - k * 0.22, hr - k * 0.12 - wig, hx0 + k * 0.08, hr + k * 0.32 - wig);
    c.fillStyle = "#ffb3c7";
    oval(c, hx0 - k * 0.16, -hr - k * 0.22 + wig, hx0 + k * 0.03, -hr + k * 0.04 + wig);
    oval(c, hx0 - k * 0.16, hr - k * 0.04 - wig, hx0 + k * 0.03, hr + k * 0.22 - wig);
    c.fillStyle = dark; circle(c, hx0, 0, hr + k * 0.04);
    c.fillStyle = body; circle(c, hx0, 0, hr);
    // Blesse
    c.fillStyle = "#ffffff";
    if (kind === 1) heart(c, hx0 - k * 0.1, 0, -PI / 2, k * 0.4);
    else circle(c, hx0 - k * 0.15, -k * 0.15, k * 0.12);
    // Schnäuzchen
    c.fillStyle = "#ffc2cf";
    oval(c, hx0 + k * 0.18, -k * 0.3, hx0 + k * 0.62, k * 0.3);
    c.fillStyle = "#c9768a";
    circle(c, hx0 + k * 0.46, -k * 0.11, k * 0.05); circle(c, hx0 + k * 0.46, k * 0.11, k * 0.05);
    // Augen
    const ex = hx0 + k * 0.05, ey = k * 0.22;
    if (eyes === 1) {
      c.fillStyle = "#ffffff"; circle(c, ex, -ey, k * 0.14); circle(c, ex, ey, k * 0.14);
      c.fillStyle = "#222222"; circle(c, ex + k * 0.03, -ey, k * 0.07); circle(c, ex + k * 0.03, ey, k * 0.07);
    } else if (eyes === 2) {
      c.strokeStyle = "#222222"; c.lineWidth = k * 0.05;
      line(c, ex, -ey - k * 0.08, ex, -ey + k * 0.08);
      line(c, ex, ey - k * 0.08, ex, ey + k * 0.08);
    } else if (eyes === 3) {
      c.strokeStyle = "#222222"; c.lineWidth = k * 0.05;
      arcDeg(c, ex, -ey, k * 0.08, 90, 180);
      arcDeg(c, ex, ey, k * 0.08, 90, 180);
    } else {
      c.fillStyle = "#222222"; circle(c, ex, -ey, k * 0.09); circle(c, ex, ey, k * 0.09);
      c.fillStyle = "#ffffff"; circle(c, ex + k * 0.03, -ey - k * 0.03, k * 0.035);
      circle(c, ex + k * 0.03, ey - k * 0.03, k * 0.035);
    }
    // Bäckchen
    c.fillStyle = "rgba(255,111,156,0.333)";
    circle(c, hx0 + k * 0.05, -k * 0.38, k * 0.08); circle(c, hx0 + k * 0.05, k * 0.38, k * 0.08);
    c.restore();
    c.restore();
  }

  function drawLives(c) {
    const y = h * 0.075;
    for (let k = 0; k < 3; k++) {
      const x = w * 0.105 + k * u * 0.075;
      const alive = k < lives;
      const pop = (!alive && k === lives && lifeFlash > 0) ? 1 + lifeFlash * 0.6 : 1;
      c.fillStyle = alive ? "#ff5c8a" : "rgba(255,255,255,0.333)";
      heart(c, x, y, 0, u * 0.03 * pop);
    }
  }

  const dbg = { cOn, cState, cKind, cSpec, cT, cDur, cx, cy, cCarry, px, py, pState, penX0, penX1, penT: 0, penB: 0, t: 0, lives: 3, saved: 0 };

  const game = {
    info: {
      id: 22, key: "cowscantswim", title: "Cows Can Not Swim", inspiredBy: "Lemmings (1991) & Flight Control (2009)",
      howToDe: "Tippe ein Kälbchen an, zieh es in den Stall mit gleichem Muster, bevor es ins Planschbecken springt.",
      howToEn: "Tap and drag each calf into the barn with the same pattern before it jumps into a pool."
    },
    theme: { bg: "#3f8f45", panel: "rgba(44,106,49,0.8)", text: "#fffdf2", accent: "#ffb547", accent2: "#8ec1ff", font: "bold sans-serif" },
    portrait: false,
    song: {
      bpm: 118, bpmMax: 150, root: 60, scale: Scales.MAJOR,
      progression: [0, 3, 0, 4, 0, 3, 4, 0],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.SHUFFLE, bassStyle: BassStyle.OOMPAH,
      swing: 0.3, density: 0.6, leadOctave: 1, echo: 0.15, vibrato: 0.2, seed: 77
    },
    sfx: [
      { wave: Wave.SINE, f0: 520, f1: 980, dur: 0.11, vol: 0.22 },                             // 0 hochheben (Plopp)
      { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.26, vol: 0.22, arp: [0, 4, 7, 12] },      // 1 gerettet (Jubel)
      { wave: Wave.PULSE50, f0: 200, f1: 150, dur: 0.55, vol: 0.2, vibrato: 0.45, crush: 0.15 }, // 2 Muh
      { wave: Wave.NOISE, f0: 2200, f1: 260, dur: 0.45, vol: 0.3, noise: 0.9 },                // 3 Platsch
      { wave: Wave.TRI, f0: 330, f1: 160, dur: 0.24, vol: 0.28, vibrato: 0.6 },                // 4 falscher Stall (Boing)
      { wave: Wave.SINE, f0: 320, f1: 120, dur: 0.1, vol: 0.22 },                              // 5 abgesetzt (Plumps)
      { wave: Wave.SINE, f0: 1046, f1: 1046, dur: 0.42, vol: 0.24, arp: [0, 4, 7, 12, 16] },   // 6 Serie
      { wave: Wave.TRI, f0: 520, f1: 130, dur: 1.0, vol: 0.3, vibrato: 0.3 }                   // 7 Spielende
    ],
    host: null,

    reset() {
      host = this.host;
      w = host.w; h = host.h; u = host.u; s = u * 0.058;
      penX0[0] = w * 0.085; penX1[0] = w * 0.205;
      penX0[1] = w * 0.795; penX1[1] = w * 0.915;
      penT = h * 0.17; penB = h * 0.93; hutB = penT + h * 0.16;
      meadL = w * 0.235; meadR = w * 0.765; meadT = h * 0.17; meadB = h * 0.9;
      poolR = u * 0.085;

      cOn.fill(0); cCarry.fill(-1); pointerCalf.fill(-1);
      pState.fill(0); pScale.fill(0); pDuck.fill(0);
      hOn.fill(0);
      t = 0; lives = 3; lifeFlash = 0; spawnT = 1.0; combo = 0; saved = 0;
      penCount.fill(0); penJoy.fill(0); poolTimer = 0;
      ending = false; endT = 0; over = false;

      const r = host.rnd;
      for (let i = 0; i < NF; i++) {
        fx[i] = w * (0.03 + r.nextFloat() * 0.94); fy[i] = h * (0.04 + r.nextFloat() * 0.94);
        fCol[i] = flowers[r.nextInt(flowers.length)];
      }
      for (let i = 0; i < NT; i++) { tuX[i] = w * (0.22 + r.nextFloat() * 0.56); tuY[i] = h * (0.14 + r.nextFloat() * 0.82); }
      bgDirty = true;

      // Startbecken
      placePool(); placePool();
      for (let i = 0; i < NP; i++) if (pState[i] === 1) { pState[i] = 2; pScale[i] = 1; }
    },

    update(dt) {
      if (over) return;
      t += dt;
      lifeFlash = max(0, lifeFlash - dt);
      penJoy[0] = max(0, penJoy[0] - dt); penJoy[1] = max(0, penJoy[1] - dt);
      updateHearts(dt);
      updatePools(dt);

      if (ending) {
        endT -= dt;
        for (let i = 0; i < NC; i++) if (cOn[i] && cState[i] === RING) cT[i] += dt;
        if (endT <= 0) { over = true; host.sfx(7); host.gameOver(); }
        return;
      }

      // Spawnen
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnT = spawnInterval() * (0.8 + host.rnd.nextFloat() * 0.4);
        spawnWave();
      }
      // Becken wechseln
      poolTimer += dt;
      if (activePools() < maxPools()) placePool();
      if (poolTimer > 17 && t > 25) {
        poolTimer = 0;
        // ein aktives Becken ohne Badegast verschwindet, ein neues erscheint
        let pick = -1;
        for (let j = 0; j < NP; j++) if (pState[j] === 2) {
          let busy = false;
          for (let k = 0; k < NC; k++) if (cOn[k] && cState[k] === RING && cPool[k] === j) busy = true;
          if (!busy) { pick = j; if (host.rnd.nextBoolean()) break; }
        }
        if (pick >= 0 && placePool()) pState[pick] = 3;
      }

      const sp = walkSpeed();
      for (let i = 0; i < NC; i++) {
        if (!cOn[i]) continue;
        cPhase[i] += dt;
        cBlink[i] -= dt; if (cBlink[i] < -0.14) cBlink[i] = 1.5 + host.rnd.nextFloat() * 3;
        if (cWet[i] > 0) {
          cWet[i] -= dt;
          if (host.rnd.nextFloat() < dt * 6) emit(cx[i] + (host.rnd.nextFloat() - 0.5) * s * 1.6, cy[i], 0, u * 0.05, "#9fd8ff", 1);
        }
        if (cCarry[i] >= 0) {
          // schwebt dem Finger hinterher
          const id = cCarry[i];
          gOffX[i] *= exp(-dt * 6); gOffY[i] = gOffY[i] * exp(-dt * 6) + (-u * 0.035) * (1 - exp(-dt * 6));
          const txx = fingX[id] + gOffX[i], tyy = fingY[id] + gOffY[i];
          const k = 1 - exp(-dt * 18);
          cx[i] += (txx - cx[i]) * k; cy[i] += (tyy - cy[i]) * k;
          cT[i] += dt;
          if (host.rnd.nextFloat() < dt * 3.5) emit(cx[i], cy[i] - s * 1.1, (host.rnd.nextFloat() - 0.5) * u * 0.1, -u * 0.12, "#ff7fa8", 0);
          continue;
        }
        cT[i] += dt;
        const st = cState[i];
        if (st === ROLL) {
          const p = min(1, cT[i] / cDur[i]);
          const e = 1 - (1 - p) * (1 - p) * (1 - p);
          cx[i] = sx[i] + (tx[i] - sx[i]) * e; cy[i] = sy[i] + (ty[i] - sy[i]) * e;
          if (p >= 1) {
            host.burst(cx[i], cy[i] + s * 0.4, "#b7e07a", 6);
            startSit(i, sitFor(i));
            cAng[i] = cy[i] < h * 0.5 ? PI / 2 : -PI / 2;
          }
        } else if (st === SIT) {
          if (cT[i] >= cDur[i]) {
            cState[i] = LOOK; cT[i] = 0;
            cDur[i] = lookTime() * (cSpec[i] === 2 ? 0.6 : cSpec[i] === 1 ? 1.5 : 1);
          }
        } else if (st === LOOK) {
          cHead[i] = sin(cT[i] * 5.5) * 0.75;
          if (cT[i] >= cDur[i]) { cState[i] = WALK; cT[i] = 0; cHead[i] = 0; }
        } else if (st === WALK) {
          const j = nearestPool(cx[i], cy[i]);
          cPool[i] = j;
          if (j >= 0) {
            const dx = px[j] - cx[i], dy = py[j] - cy[i];
            const d = sqrt(dx * dx + dy * dy);
            const targetAng = atan2(dy, dx);
            let da = targetAng - cAng[i];
            while (da > PI) da -= TAU;
            while (da < -PI) da += TAU;
            cAng[i] += da * min(1, dt * 6);
            const v = sp * (cSpec[i] === 2 ? 1.55 : cSpec[i] === 1 ? 0.6 : 1) * (0.85 + 0.15 * sin(cPhase[i] * 9));
            if (d < poolR * pScale[j] + s * 0.7) {
              cState[i] = JUMP; cT[i] = 0; cDur[i] = 0.5;
              sx[i] = cx[i]; sy[i] = cy[i]; tx[i] = px[j]; ty[i] = py[j];
            } else { cx[i] += dx / d * v * dt; cy[i] += dy / d * v * dt; }
          }
        } else if (st === JUMP) {
          const p = min(1, cT[i] / cDur[i]);
          cx[i] = sx[i] + (tx[i] - sx[i]) * p; cy[i] = sy[i] + (ty[i] - sy[i]) * p;
          if (p >= 1) splash(i);
        } else if (st === RING) {
          // Bademeister-Ente fischt das Kälbchen heraus
          if (cT[i] >= cDur[i]) {
            const j = cPool[i];
            const a = atan2(cy[i] - h * 0.5, cx[i] - w * 0.5) + 0.6;
            let nx = (j >= 0 ? px[j] : cx[i]) + cos(a) * (poolR + s * 1.6);
            let ny = (j >= 0 ? py[j] : cy[i]) + sin(a) * (poolR + s * 1.6);
            nx = clamp(nx, meadL, meadR); ny = clamp(ny, meadT, meadB);
            cx[i] = nx; cy[i] = ny;
            cWet[i] = 2.6;
            startSit(i, max(2.2, sitFor(i) * 1.5));
            host.burst(cx[i], cy[i], "#9fd8ff", 10);
          }
        } else if (st === HOME) {
          const p = min(1, cT[i] / cDur[i]);
          cx[i] = sx[i] + (tx[i] - sx[i]) * p; cy[i] = sy[i] + (ty[i] - sy[i]) * p;
          if (p >= 1) { cOn[i] = 0; penCount[cKind[i]]++; }
        } else if (st === PUSH) {
          const p = min(1, cT[i] / cDur[i]);
          const e = 1 - (1 - p) * (1 - p);
          cx[i] = sx[i] + (tx[i] - sx[i]) * e; cy[i] = sy[i] + (ty[i] - sy[i]) * e;
          if (p >= 1) startSit(i, sitFor(i) * 0.8);
        }
      }
    },

    render(c) {
      drawBackground(c);
      c.lineCap = "round"; c.lineJoin = "round"; c.textAlign = "center"; c.textBaseline = "alphabetic";
      for (let p = 0; p < 2; p++) drawPen(c, p);
      for (let j = 0; j < NP; j++) if (pState[j] !== 0) drawPool(c, j);

      // Kälbchen am Boden, dann Schatten getragener, dann getragene obenauf
      for (let i = 0; i < NC; i++) if (cOn[i] && cState[i] !== RING && cCarry[i] < 0) drawCalfState(c, i);
      for (let i = 0; i < NC; i++) if (cOn[i] && cState[i] === RING) drawRing(c, i);
      for (let i = 0; i < NC; i++) if (cOn[i] && cCarry[i] >= 0) {
        c.fillStyle = "rgba(0,0,0,0.2)";
        oval(c, cx[i] - s * 1.1 + u * 0.03, cy[i] - s * 0.6 + u * 0.07, cx[i] + s * 1.1 + u * 0.03, cy[i] + s * 0.6 + u * 0.07);
      }
      for (let i = 0; i < NC; i++) if (cOn[i] && cCarry[i] >= 0) drawCalfState(c, i);

      // Herzchen / Tropfen
      const ga = c.globalAlpha;
      for (let k = 0; k < NH; k++) if (hOn[k]) {
        c.globalAlpha = ga * (((clamp(hLife[k], 0, 1) * 255) | 0) / 255);
        c.fillStyle = hCol[k];
        if (hType[k] === 0) heart(c, hx[k], hy[k], 0, u * 0.022);
        else circle(c, hx[k], hy[k], u * 0.008);
      }
      c.globalAlpha = ga;
      drawLives(c);
    },

    touchDown(id, x, y) {
      if (ending || over || id < 0 || id > 15) return;
      fingX[id] = x; fingY[id] = y;
      if (pointerCalf[id] >= 0) return;
      let best = -1, bd = (u * 0.12) * (u * 0.12);
      for (let i = 0; i < NC; i++) if (canGrab(i)) {
        const dx = cx[i] - x, dy = cy[i] - y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = i; }
      }
      if (best < 0) return;
      const i = best;
      if (cState[i] === JUMP) host.popup(cx[i], cy[i] - s * 2, "Phew!", "#ffffff");
      cCarry[i] = id; pointerCalf[id] = i;
      gOffX[i] = cx[i] - x; gOffY[i] = cy[i] - y;
      cT[i] = 0; cHead[i] = 0;
      host.sfx(0);
      for (let n = 0; n < 4; n++) {
        const ex = cx[i] + (host.rnd.nextFloat() - 0.5) * s * 2;
        const vx = (host.rnd.nextFloat() - 0.5) * u * 0.2;
        const vy = -u * (0.15 + host.rnd.nextFloat() * 0.1);
        emit(ex, cy[i] - s * 0.5, vx, vy, "#ff7fa8", 0);
      }
    },

    touchMove(id, x, y) {
      if (id < 0 || id > 15) return;
      fingX[id] = x; fingY[id] = y;
    },

    touchUp(id, x, y) {
      if (id < 0 || id > 15) return;
      fingX[id] = x; fingY[id] = y;
      const i = pointerCalf[id];
      pointerCalf[id] = -1;
      if (i < 0 || !cOn[i] || cCarry[i] !== id) return;
      cCarry[i] = -1;
      if (ending || over) return;
      drop(i);
    },

    intensity() { return clamp(t / 100, 0, 1); },

    debug() { dbg.penT = penT; dbg.penB = penB; dbg.t = t; dbg.lives = lives; dbg.saved = saved; return dbg; }
  };
  Arcade.register(game);
})();
