"use strict";
(function () {
  const COLS = 13, MAXR = 12, DEAD_ROW = 9, N = COLS * MAXR, MAXF = 96, MAXDOTS = 120, NDECO = 16, NBUT = 5, NSPARK = 24;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const BRGB = [0, 0xFF9EC7, 0xC3A6FF, 0x8FE3C0, 0xFFE27A, 0xFFB38A, 0x8CCBFF];
  const PETALS = [0, 5, 4, 6, 3, 8, 7];

  function css(c) { return "#" + (c & 0xFFFFFF).toString(16).padStart(6, "0"); }
  function mix(a, b, t) {
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255, br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return (((ar + (br - ar) * t) | 0) << 16) | (((ag + (bg - ag) * t) | 0) << 8) | ((ab + (bb - ab) * t) | 0);
  }
  const BCOL = BRGB.map(css);
  const BLIGHT = BRGB.map(c => css(mix(c, 0xFFFFFF, 0.4)));
  const BHI = BRGB.map(c => css(mix(c, 0xFFFFFF, 0.7)));
  const BLOW = BRGB.map(c => css(mix(c, 0x6A3E7A, 0.28)));
  const GLYC = BRGB.map(c => css(mix(c, 0x8A3E78, 0.38)));
  const RIMC = BRGB.map(c => css(mix(c, 0x6A3E7A, 0.45)));
  const WARN = []; for (let i = 0; i <= 64; i++) WARN.push(css(mix(0xFF9EC7, 0xFF4F7E, i / 64)));

  // kotlin.random.Random(seed) (XorWowRandom) – nur für die feste Deko, damit sie wie im Original liegt
  function kotlinRandom(seed) {
    let x = seed | 0, y = seed >> 31, z = 0, w = 0, v = ~seed, addend = (seed << 10) ^ (y >>> 4);
    function next() {
      let t = x; t ^= t >>> 2; x = y; y = z; z = w; const v0 = v; w = v0;
      t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4); v = t; addend = (addend + 362437) | 0;
      return (t + addend) | 0;
    }
    for (let i = 0; i < 64; i++) next();
    return {
      nextFloat() { return (next() >>> 8) / 16777216; },
      nextInt(n) {
        if ((n & -n) === n) { const bits = 31 - Math.clz32(n); return bits === 0 ? (next(), 0) : next() >>> (32 - bits); }
        let b, r; do { b = next() >>> 1; r = b % n; } while (((b - r + (n - 1)) | 0) < 0); return r;
      }
    };
  }

  // ---------- Geometrie ----------
  let u = 1, R = 1, rowH = 1, left = 0, right = 0, top = 0, cx = 0, shooterY = 0, deadY = 0, nxX = 0, nxY = 0, clkX = 0, clkY = 0;

  // ---------- Zustand ----------
  const grid = new Int32Array(N), jig = new Float32Array(N);
  let parity = 0, cur = 1, next = 2, nColors = 4, pushTimer = 12, pushInterval = 11.5, slide = 0, dead = false, streak = 0, danger = 0, loadAnim = 1, swapAnim = 1;
  let aiming = false, aimId = -1, aimA = Math.PI / 2, pendingShot = false;
  let flying = false, fX = 0, fY = 0, fVX = 0, fVY = 0, fCol = 1;
  const aimPts = new Float32Array(MAXDOTS * 2); let aimN = 0, ghostX = 0, ghostY = 0, ghostOn = false;
  const stack = new Int32Array(N + 8), mark = new Int32Array(N); let stamp = 1;
  const grp = new Int32Array(N), nbF = new Int32Array(6), nbH = new Int32Array(6), cnt = new Int32Array(7), present = new Int32Array(7);
  const fxX = new Float32Array(MAXF), fxY = new Float32Array(MAXF), fxVX = new Float32Array(MAXF), fxVY = new Float32Array(MAXF);
  const fxL = new Float32Array(MAXF), fxRot = new Float32Array(MAXF), fxC = new Int32Array(MAXF), fxK = new Int32Array(MAXF);
  const dX = new Float64Array(NDECO), dY = new Float64Array(NDECO), dS = new Float64Array(NDECO), dC = new Int32Array(NDECO), dP = new Float64Array(NDECO);
  const bX = new Float64Array(NBUT), bY = new Float64Array(NBUT), bAX = new Float64Array(NBUT), bAY = new Float64Array(NBUT),
    bSp = new Float64Array(NBUT), bPh = new Float64Array(NBUT), bC = new Int32Array(NBUT);
  const sX = new Float64Array(NSPARK), sPh = new Float64Array(NSPARK), sSp = new Float64Array(NSPARK);

  // ---------- Grafik (einmalig) ----------
  let gctx = null, skyG = null, sunG = null, hillG = null, hill2G = null, ceilG = null;
  const bubG = new Array(7).fill(null);
  const DASH = [0, 0], NODASH = [];
  const well = { x: 0, y: 0, w: 0, h: 0, b: 0 }, ceil_ = { x: 0, y: 0, w: 0, h: 0, r: 0 };

  function makeGradients(ctx, H) {
    gctx = ctx;
    skyG = ctx.createLinearGradient(0, 0, 0, H);
    skyG.addColorStop(0, "#bfe6ff"); skyG.addColorStop(0.55, "#ffe9f2"); skyG.addColorStop(1, "#fff6e0");
    sunG = ctx.createRadialGradient(0, 0, 0, 0, 0, u * 0.22);
    sunG.addColorStop(0, "rgba(255,243,176,0.8)"); sunG.addColorStop(0.5, "rgba(255,224,122,0.333)"); sunG.addColorStop(1, "rgba(255,224,122,0)");
    hillG = ctx.createLinearGradient(0, H * 0.7, 0, H); hillG.addColorStop(0, "#a8e6b4"); hillG.addColorStop(1, "#6cc48a");
    hill2G = ctx.createLinearGradient(0, H * 0.6, 0, H); hill2G.addColorStop(0, "#cff2c9"); hill2G.addColorStop(1, "#9ad9a6");
    ceilG = ctx.createLinearGradient(0, top - u * 0.035, 0, top); ceilG.addColorStop(0, "#9fddb0"); ceilG.addColorStop(1, "#5fb585");
    for (let i = 1; i <= 6; i++) {
      const g = ctx.createRadialGradient(-R * 0.35, -R * 0.4, 0, -R * 0.35, -R * 0.4, R * 1.55);
      g.addColorStop(0, BHI[i]); g.addColorStop(0.5, BCOL[i]); g.addColorStop(1, BLOW[i]); bubG[i] = g;
    }
  }

  // ---------- Gitter-Hilfen ----------
  function off(rr) { return ((rr + parity) & 1) === 1; }
  function rowCols(rr) { return off(rr) ? COLS - 1 : COLS; }
  function cellX(rr, cc) { return left + R + cc * 2 * R + (off(rr) ? R : 0); }
  function cellY(rr) { return top + R + rr * rowH; }
  function addN(out, n, rr, cc) {
    if (rr < 0 || rr >= MAXR || cc < 0 || cc >= rowCols(rr)) return n;
    out[n] = rr * COLS + cc; return n + 1;
  }
  function neighbors(rr, cc, out) {
    let n = addN(out, 0, rr, cc - 1);
    n = addN(out, n, rr, cc + 1);
    const a = off(rr) ? cc : cc - 1;
    n = addN(out, n, rr - 1, a); n = addN(out, n, rr - 1, a + 1);
    n = addN(out, n, rr + 1, a); n = addN(out, n, rr + 1, a + 1);
    return n;
  }
  function hasNeighbor(rr, cc) {
    const n = neighbors(rr, cc, nbH);
    for (let k = 0; k < n; k++) if (grid[nbH[k]] !== 0) return true;
    return false;
  }
  function fillRow(rr) {
    const base = rr * COLS;
    for (let cc = 0; cc < COLS; cc++) grid[base + cc] = 0;
    const rnd = game.host.rnd;
    for (let cc = 0; cc < rowCols(rr); cc++) grid[base + cc] = (cc > 0 && rnd.nextFloat() < 0.45) ? grid[base + cc - 1] : 1 + rnd.nextInt(nColors);
  }
  function pickColor() {
    cnt.fill(0);
    for (let i = 0; i < N; i++) if (grid[i] !== 0) cnt[grid[i]]++;
    let np = 0;
    for (let c = 1; c <= 6; c++) if (cnt[c] > 0) { present[np] = c; np++; }
    return np === 0 ? 1 + game.host.rnd.nextInt(nColors) : present[game.host.rnd.nextInt(np)];
  }
  function collides(x, y) {
    const d0 = 2 * R * 0.86, thr = d0 * d0;
    const rg = Math.trunc((y - top - R) / rowH);
    const r1 = Math.min(MAXR - 1, rg + 2);
    for (let rr = Math.max(0, rg - 1); rr <= r1; rr++) {
      const dy = y - cellY(rr);
      if (dy * dy > thr) continue;
      const base = rr * COLS;
      for (let cc = 0; cc < rowCols(rr); cc++) {
        if (grid[base + cc] === 0) continue;
        const dx = x - cellX(rr, cc);
        if (dx * dx + dy * dy < thr) return true;
      }
    }
    return false;
  }
  function findSnap(x, y) {
    let best = -1, bestD = Infinity;
    const rg = Math.max(0, Math.min(MAXR - 1, Math.round((y - top - R) / rowH)));
    for (let pass = 0; pass <= 1; pass++) {
      const r0 = pass === 0 ? Math.max(0, rg - 1) : 0;
      const r1 = pass === 0 ? Math.min(MAXR - 1, rg + 1) : MAXR - 1;
      for (let rr = r0; rr <= r1; rr++) for (let cc = 0; cc < rowCols(rr); cc++) {
        const i = rr * COLS + cc;
        if (grid[i] !== 0) continue;
        if (rr !== 0 && !hasNeighbor(rr, cc)) continue;
        const dx = x - cellX(rr, cc), dy = y - cellY(rr), d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; best = i; }
      }
      if (best >= 0) return best;
    }
    return best;
  }

  // ---------- Spiellogik ----------
  function shoot() {
    if (dead) return;
    const host = game.host;
    flying = true;
    fX = cx; fY = shooterY;
    const sp = u * 2.5;
    fVX = Math.cos(aimA) * sp; fVY = -Math.sin(aimA) * sp;
    fCol = cur; cur = next; next = pickColor();
    loadAnim = 0;
    host.sfx(0);
  }
  function stepFlying(dt) {
    const dist = Math.sqrt(fVX * fVX + fVY * fVY) * dt;
    const steps = Math.max(1, Math.ceil(dist / (R * 0.4)));
    const sdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      fX += fVX * sdt; fY += fVY * sdt;
      if (fX < left + R) { fX = 2 * (left + R) - fX; fVX = Math.abs(fVX); }
      if (fX > right - R) { fX = 2 * (right - R) - fX; fVX = -Math.abs(fVX); }
      if (fY - R <= top || collides(fX, fY)) { land(); return; }
    }
  }
  function land() {
    flying = false;
    const idx = findSnap(fX, fY);
    if (idx < 0) { die(); return; }
    grid[idx] = fCol;
    jig[idx] = 1;
    const rr = (idx / COLS) | 0, cc = idx % COLS;
    const n = neighbors(rr, cc, nbH);
    for (let k = 0; k < n; k++) if (grid[nbH[k]] !== 0) jig[nbH[k]] = 0.7;
    game.host.sfx(1);
    resolve(idx);
  }
  function resolve(idx) {
    const host = game.host;
    const col = grid[idx];
    // gleichfarbige Gruppe
    stamp++;
    let sp = 0, gn = 0;
    stack[sp++] = idx; mark[idx] = stamp;
    while (sp > 0) {
      const i = stack[--sp];
      grp[gn++] = i;
      const n = neighbors((i / COLS) | 0, i % COLS, nbF);
      for (let k = 0; k < n; k++) {
        const j = nbF[k];
        if (mark[j] !== stamp && grid[j] === col) { mark[j] = stamp; stack[sp++] = j; }
      }
    }
    const rr0 = (idx / COLS) | 0, px = cellX(rr0, idx % COLS), py = cellY(rr0);
    if (gn < 3) { streak = 0; checkDeath(); return; }

    for (let k = 0; k < gn; k++) {
      const i = grp[k], r = (i / COLS) | 0, x = cellX(r, i % COLS), y = cellY(r);
      grid[i] = 0;
      addFx(1, x, y, 0, 0, col);
      host.burst(x, y, BCOL[col], 8);
    }
    // freihängende Blasen finden
    stamp++;
    sp = 0;
    for (let cc = 0; cc < rowCols(0); cc++) if (grid[cc] !== 0) { mark[cc] = stamp; stack[sp++] = cc; }
    while (sp > 0) {
      const i = stack[--sp];
      const n = neighbors((i / COLS) | 0, i % COLS, nbF);
      for (let k = 0; k < n; k++) {
        const j = nbF[k];
        if (mark[j] !== stamp && grid[j] !== 0) { mark[j] = stamp; stack[sp++] = j; }
      }
    }
    let dropped = 0;
    for (let i = 0; i < N; i++) {
      if (grid[i] !== 0 && mark[i] !== stamp) {
        const r = (i / COLS) | 0;
        const vx = (host.rnd.nextFloat() - 0.5) * u * 0.5;
        const vy = -u * (0.2 + host.rnd.nextFloat() * 0.4);
        addFx(0, cellX(r, i % COLS), cellY(r), vx, vy, grid[i]);
        grid[i] = 0;
        dropped++;
      }
    }
    streak++;
    const mult = 2 + Math.min(streak - 1, 6);
    const pts = (((gn * 10 + dropped * 20 + dropped * dropped * 10) * mult) / 2) | 0;
    host.addScore(pts);
    host.popup(px, py - R, "+" + pts, game.theme.text);
    if (streak >= 2) host.popup(px, py - R * 3, "COMBO x" + ((mult / 2) | 0) + (mult % 2 === 1 ? ".5" : ""), game.theme.accent);
    if (dropped > 0) { host.sfx(3); host.shake(Math.min(0.5, 0.1 + dropped * 0.03)); }
    else host.sfx(2);

    let empty = true;
    for (let i = 0; i < N; i++) if (grid[i] !== 0) { empty = false; break; }
    if (empty) {
      const bonus = 1000 + Math.trunc(host.time * 10);
      host.addScore(bonus);
      host.popup(cx, top + u * 0.2, "GARDEN CLEAR! +" + bonus, game.theme.accent2);
      host.sfx(7); host.shake(0.3);
      for (let rr = 0; rr < 4; rr++) fillRow(rr);
      pushTimer = pushInterval;
    }
    // nächste Blase aktualisieren, falls Farbe nicht mehr vorhanden
    let has = false;
    for (let i = 0; i < N; i++) if (grid[i] === next) { has = true; break; }
    if (!has) next = pickColor();
    checkDeath();
  }
  function pushRow() {
    for (let rr = MAXR - 2; rr >= 0; rr--) {
      const a = rr * COLS, b = (rr + 1) * COLS;
      for (let cc = 0; cc < COLS; cc++) { grid[b + cc] = grid[a + cc]; jig[b + cc] = jig[a + cc]; }
    }
    parity ^= 1;
    for (let cc = 0; cc < COLS; cc++) jig[cc] = 0;
    fillRow(0);
    slide = rowH;
    game.host.sfx(4); game.host.shake(0.15);
    checkDeath();
  }
  function checkDeath() {
    for (let i = DEAD_ROW * COLS; i < N; i++) if (grid[i] !== 0) { die(); return; }
  }
  function die() {
    if (dead) return;
    const host = game.host;
    dead = true; aiming = false; flying = false;
    host.sfx(6); host.shake(0.8);
    let bursts = 0;
    for (let i = (DEAD_ROW - 1) * COLS; i < N; i++) {
      if (grid[i] !== 0 && bursts < 10) {
        const r = (i / COLS) | 0;
        host.burst(cellX(r, i % COLS), cellY(r), BCOL[grid[i]], 12); bursts++;
      }
    }
    host.gameOver();
  }
  function addFx(kind, x, y, vx, vy, col) {
    for (let i = 0; i < MAXF; i++) if (fxL[i] <= 0) {
      fxK[i] = kind; fxX[i] = x; fxY[i] = y; fxVX[i] = vx; fxVY[i] = vy; fxC[i] = col;
      fxL[i] = 1; fxRot[i] = 0;
      return;
    }
  }
  function simulateAim() {
    let x = cx, y = shooterY, vx = Math.cos(aimA), vy = -Math.sin(aimA);
    const step = R * 0.35;
    aimN = 0; ghostOn = false;
    let k = 0;
    while (k < 700) {
      x += vx * step; y += vy * step;
      if (x < left + R) { x = 2 * (left + R) - x; vx = Math.abs(vx); }
      if (x > right - R) { x = 2 * (right - R) - x; vx = -Math.abs(vx); }
      if (y - R <= top || collides(x, y)) {
        const idx = findSnap(x, y);
        if (idx >= 0) { const r = (idx / COLS) | 0; ghostX = cellX(r, idx % COLS); ghostY = cellY(r); ghostOn = true; }
        break;
      }
      if (k % 4 === 3 && aimN < MAXDOTS && k > 6) { aimPts[aimN * 2] = x; aimPts[aimN * 2 + 1] = y; aimN++; }
      k++;
    }
  }
  function setAim(x, y) {
    const dy = Math.max(shooterY - y, R * 0.5);
    aimA = Math.max(0.13, Math.min(Math.PI - 0.13, Math.atan2(dy, x - cx)));
  }

  // ---------- Zeichnen ----------
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ring(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, Math.abs(r - l) / 2, Math.abs(b - t) / 2, 0, 0, TAU); c.fill(); }
  function roundPath(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function leafPath(c) {
    c.beginPath(); c.moveTo(0, 0);
    c.quadraticCurveTo(R * 0.9, -R * 1.1, 0, -R * 2.2);
    c.quadraticCurveTo(-R * 0.9, -R * 1.1, 0, 0);
    c.closePath(); c.fill();
  }
  function drawBubble(c, x, y, col, s, alpha) {
    if (col <= 0) return;
    c.save(); c.translate(x, y);
    if (s !== 1) c.scale(s, s);
    const a = alpha / 255;
    c.globalAlpha = a; c.fillStyle = bubG[col]; circle(c, 0, 0, R);
    const k = PETALS[col], d = R * 0.3, pr = k <= 4 ? R * 0.2 : R * 0.16;
    c.fillStyle = GLYC[col]; c.beginPath();
    for (let j = 0; j < k; j++) {
      const an = TAU * j / k - Math.PI / 2, px = Math.cos(an) * d, py = Math.sin(an) * d;
      c.moveTo(px + pr, py); c.arc(px, py, pr, 0, TAU);
    }
    c.fill();
    c.fillStyle = "#fff8d8"; circle(c, 0, 0, R * 0.12);
    c.globalAlpha = ((alpha * 3 / 4) | 0) / 255; c.strokeStyle = RIMC[col]; c.lineWidth = R * 0.07; ring(c, 0, 0, R * 0.965);
    c.globalAlpha = ((alpha * 4 / 5) | 0) / 255; c.fillStyle = "#ffffff"; oval(c, -R * 0.58, -R * 0.68, -R * 0.12, -R * 0.38);
    c.restore();
  }
  function drawFlower(c, x, y, s, col, rot) {
    c.save(); c.translate(x, y); c.rotate(rot * DEG);
    c.fillStyle = BCOL[col];
    for (let j = 0; j < 5; j++) {
      const a = TAU * j / 5;
      circle(c, Math.cos(a) * s * 0.55, Math.sin(a) * s * 0.55, s * 0.45);
    }
    c.fillStyle = "#ffd45e"; circle(c, 0, 0, s * 0.32);
    c.fillStyle = "rgba(255,255,255,0.533)"; circle(c, -s * 0.08, -s * 0.1, s * 0.12);
    c.restore();
  }

  const game = {
    info: { id: 29, key: "bubblegarden", title: "Bubble Garden", inspiredBy: "Puzzle Bobble (1994)",
      howToDe: "Ziehe zum Zielen, lass los zum Schießen, drei gleiche Blüten platzen.",
      howToEn: "Drag to aim, release to shoot, three matching blossoms pop." },
    theme: { bg: "#fff1f6", panel: "rgba(255,255,255,0.867)", text: "#5a3d6b", accent: "#ff7eb6", accent2: "#5cc79a", font: "bold sans-serif" },
    portrait: false,
    song: { bpm: 112, bpmMax: 148, root: 65, scale: Scales.MAJOR, progression: [0, 5, 3, 4, 0, 5, 1, 4],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.SINE, drums: Drums.SHUFFLE, bassStyle: BassStyle.ARP,
      swing: 0.22, density: 0.55, leadOctave: 1, echo: 0.25, vibrato: 0.3, seed: 23 },
    sfx: [
      { wave: Wave.SINE, f0: 520, f1: 980, dur: 0.09, vol: 0.2 },                                   // 0 schießen
      { wave: Wave.TRI, f0: 330, f1: 210, dur: 0.07, vol: 0.18 },                                   // 1 andocken
      { wave: Wave.PULSE25, f0: 880, f1: 880, dur: 0.16, vol: 0.24, arp: [0, 4, 7, 12] },           // 2 platzen
      { wave: Wave.PULSE12, f0: 1046, f1: 1046, dur: 0.32, vol: 0.22, arp: [12, 7, 4, 0, -5] },     // 3 Abfallen-Bonus
      { wave: Wave.TRI, f0: 240, f1: 130, dur: 0.28, vol: 0.26, noise: 0.12 },                      // 4 neue Reihe
      { wave: Wave.SINE, f0: 700, f1: 1050, dur: 0.07, vol: 0.15 },                                 // 5 tauschen
      { wave: Wave.PULSE50, f0: 440, f1: 98, dur: 0.95, vol: 0.3, vibrato: 0.45 },                  // 6 Spielende
      { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.6, vol: 0.28, arp: [0, 4, 7, 12, 16, 19, 24] } // 7 Garten leer
    ],
    host: null,

    reset() {
      const host = this.host;
      u = host.u;
      R = u * 0.04;
      rowH = R * Math.sqrt(3);
      top = host.h * 0.135;
      left = (host.w - COLS * 2 * R) / 2;
      right = left + COLS * 2 * R;
      cx = host.w / 2;
      deadY = top + R + (DEAD_ROW - 1) * rowH + R + R * 0.15;
      shooterY = deadY + R * 2.4;
      nxX = cx - R * 3.8; nxY = shooterY + R * 0.6;
      clkX = cx + R * 3.8; clkY = shooterY + R * 0.6;
      gctx = null;
      DASH[0] = u * 0.018; DASH[1] = u * 0.014;
      well.x = left - u * 0.014; well.y = top - u * 0.01; well.w = right + u * 0.014 - well.x; well.b = host.h * 0.985; well.h = well.b - well.y;
      ceil_.x = left - u * 0.025; ceil_.y = top - u * 0.035; ceil_.w = right + u * 0.025 - ceil_.x; ceil_.h = top - ceil_.y; ceil_.r = right + u * 0.025;

      // Deko deterministisch
      const dr = kotlinRandom(29);
      const sideL = left - u * 0.09;
      for (let i = 0; i < NDECO; i++) {
        const onLeft = i % 2 === 0;
        dX[i] = onLeft ? u * 0.05 + dr.nextFloat() * (sideL - u * 0.08) : right + u * 0.09 + dr.nextFloat() * (host.w - right - u * 0.14);
        dY[i] = host.h * (0.6 + dr.nextFloat() * 0.3);
        dS[i] = u * (0.028 + dr.nextFloat() * 0.03);
        dC[i] = 1 + dr.nextInt(6);
        dP[i] = dr.nextFloat() * 6.28;
      }
      for (let i = 0; i < NBUT; i++) {
        const onLeft = i % 2 === 0;
        bX[i] = onLeft ? u * 0.15 + dr.nextFloat() * (left - u * 0.4) : right + u * 0.15 + dr.nextFloat() * (host.w - right - u * 0.45);
        bY[i] = host.h * (0.25 + dr.nextFloat() * 0.3);
        bAX[i] = u * (0.06 + dr.nextFloat() * 0.08);
        bAY[i] = u * (0.04 + dr.nextFloat() * 0.06);
        bSp[i] = 0.5 + dr.nextFloat() * 0.6;
        bPh[i] = dr.nextFloat() * 6.28;
        bC[i] = 1 + dr.nextInt(6);
      }
      for (let i = 0; i < NSPARK; i++) { sX[i] = dr.nextFloat(); sPh[i] = dr.nextFloat(); sSp[i] = 0.03 + dr.nextFloat() * 0.06; }

      // Spielzustand
      grid.fill(0); jig.fill(0); fxL.fill(0);
      parity = 0; nColors = 4; streak = 0; danger = 0;
      dead = false; flying = false; aiming = false; aimId = -1; pendingShot = false;
      aimA = Math.PI / 2; aimN = 0; ghostOn = false;
      pushInterval = 11.5; pushTimer = 12; slide = 0; loadAnim = 1; swapAnim = 1;
      for (let rr = 0; rr < 5; rr++) fillRow(rr);
      cur = pickColor(); next = pickColor();
    },

    update(dt) {
      if (dead) return;
      const host = this.host, t = host.time;
      nColors = t < 35 ? 4 : t < 75 ? 5 : 6;
      pushInterval = Math.max(4.8, 11.5 - t * 0.055);

      pushTimer -= dt;
      if (pushTimer <= 0) {
        pushRow(); if (dead) return;
        pushTimer = pushInterval;
      }
      slide = Math.max(0, slide - dt * rowH * 5);
      for (let i = 0; i < N; i++) if (jig[i] > 0) jig[i] = Math.max(0, jig[i] - dt * 4);
      loadAnim = Math.min(1, loadAnim + dt * 6);
      swapAnim = Math.min(1, swapAnim + dt * 7);

      if (flying) { stepFlying(dt); if (dead) return; }
      if (!flying && pendingShot && loadAnim >= 1) { pendingShot = false; shoot(); }

      // Effekte
      for (let i = 0; i < MAXF; i++) {
        if (fxL[i] <= 0) continue;
        if (fxK[i] === 0) {
          fxVY[i] += u * 3.2 * dt;
          fxX[i] += fxVX[i] * dt; fxY[i] += fxVY[i] * dt;
          fxRot[i] += dt * 4;
          if (fxY[i] > host.h * 0.96) {
            host.burst(fxX[i], fxY[i], BCOL[fxC[i]], 6);
            fxL[i] = 0;
          }
        } else {
          fxL[i] -= dt * 3.2;
        }
      }

      if (aiming) simulateAim(); else ghostOn = false;

      let lowest = -1;
      for (let i = N - 1; i >= 0; i--) if (grid[i] !== 0) { lowest = (i / COLS) | 0; break; }
      danger = Math.max(0, Math.min(1, (lowest + 1) / DEAD_ROW));
    },

    touchDown(id, x, y) {
      if (dead) return;
      const dx = x - nxX, dy = y - nxY;
      if (dx * dx + dy * dy < R * R * 2.6) {
        const tmp = cur; cur = next; next = tmp; swapAnim = 0;
        this.host.sfx(5);
        return;
      }
      aiming = true; aimId = id;
      setAim(x, y);
    },
    touchMove(id, x, y) {
      if (dead || !aiming || id !== aimId) return;
      setAim(x, y);
    },
    touchUp(id, x, y) {
      if (dead || !aiming || id !== aimId) return;
      setAim(x, y);
      aiming = false; aimId = -1;
      if (this.host.time < 0.4) return;
      if (!flying && loadAnim >= 1) shoot(); else pendingShot = true;
    },

    intensity() {
      const tn = Math.max(0, Math.min(1, this.host.time / 120));
      return Math.max(0, Math.min(1, 0.75 * tn + 0.25 * danger));
    },

    render(c) {
      const host = this.host, t = host.time, W = host.w, H = host.h;
      if (gctx !== c) makeGradients(c, H);
      c.globalAlpha = 1; c.lineCap = "butt"; c.setLineDash(NODASH);
      c.fillStyle = skyG; c.fillRect(0, 0, W, H);

      // Sonne
      const sunX = u * 0.3, sunY = H * 0.26;
      c.save(); c.translate(sunX, sunY);
      c.fillStyle = sunG; circle(c, 0, 0, u * 0.22);
      c.rotate(t * 8 * DEG);
      c.fillStyle = "rgba(255,229,138,0.533)";
      const rIn = u * 0.075, rOut = u * 0.16, da = 0.11;
      c.beginPath();
      for (let j = 0; j < 12; j++) {
        const a = TAU * j / 12;
        c.moveTo(Math.cos(a - da) * rIn, Math.sin(a - da) * rIn);
        c.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        c.lineTo(Math.cos(a + da) * rIn, Math.sin(a + da) * rIn);
        c.closePath();
      }
      c.fill();
      c.restore();
      c.fillStyle = "#ffe27a"; circle(c, sunX, sunY, u * 0.07);
      c.fillStyle = "#fff3b8"; circle(c, sunX - u * 0.015, sunY - u * 0.015, u * 0.04);

      // Wolke rechts
      c.fillStyle = "rgba(255,255,255,0.8)";
      const clx = W * 0.86 + Math.sin(t * 0.15) * u * 0.05, cly = H * 0.24;
      circle(c, clx, cly, u * 0.05); circle(c, clx + u * 0.06, cly + u * 0.01, u * 0.04);
      circle(c, clx - u * 0.06, cly + u * 0.015, u * 0.035);
      roundPath(c, clx - u * 0.1, cly + u * 0.005, u * 0.2, u * 0.045, u * 0.025); c.fill();

      c.fillStyle = hill2G; c.beginPath(); c.moveTo(0, H * 0.78);
      c.quadraticCurveTo(W * 0.12, H * 0.6, W * 0.27, H * 0.74);
      c.quadraticCurveTo(W * 0.5, H * 0.9, W * 0.73, H * 0.72);
      c.quadraticCurveTo(W * 0.88, H * 0.6, W, H * 0.76);
      c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();
      c.fillStyle = hillG; c.beginPath(); c.moveTo(0, H * 0.88);
      c.quadraticCurveTo(W * 0.15, H * 0.78, W * 0.3, H * 0.9);
      c.quadraticCurveTo(W * 0.5, H * 1.0, W * 0.7, H * 0.9);
      c.quadraticCurveTo(W * 0.86, H * 0.8, W, H * 0.9);
      c.lineTo(W, H); c.lineTo(0, H); c.closePath(); c.fill();

      // Blumen an den Seiten
      c.lineCap = "round";
      for (let i = 0; i < NDECO; i++) {
        const sway = Math.sin(t * 1.3 + dP[i]) * u * 0.012;
        c.strokeStyle = "#4fa772"; c.lineWidth = u * 0.007;
        c.beginPath(); c.moveTo(dX[i], H); c.lineTo(dX[i] + sway, dY[i]); c.stroke();
        drawFlower(c, dX[i] + sway, dY[i], dS[i], dC[i], t * 10 + dP[i] * 50);
      }

      // Schmetterlinge
      for (let i = 0; i < NBUT; i++) {
        const x = bX[i] + Math.sin(t * bSp[i] + bPh[i]) * bAX[i];
        const y = bY[i] + Math.sin(t * bSp[i] * 1.7 + bPh[i]) * bAY[i];
        const flap = 0.25 + 0.75 * Math.abs(Math.sin(t * 11 + bPh[i]));
        const ws = u * 0.028;
        c.save(); c.translate(x, y); c.rotate(Math.cos(t * bSp[i] + bPh[i]) * 15 * DEG);
        c.fillStyle = BCOL[bC[i]];
        oval(c, -ws * 1.1 * flap, -ws, 0, ws * 0.1);
        oval(c, 0, -ws, ws * 1.1 * flap, ws * 0.1);
        c.fillStyle = BLIGHT[bC[i]];
        oval(c, -ws * 0.8 * flap, 0, 0, ws * 0.7);
        oval(c, 0, 0, ws * 0.8 * flap, ws * 0.7);
        c.fillStyle = "#5a3d6b";
        oval(c, -ws * 0.12, -ws * 0.8, ws * 0.12, ws * 0.7);
        c.restore();
      }

      // Schacht
      c.fillStyle = "rgba(255,255,255,0.439)"; roundPath(c, well.x, well.y, well.w, well.h, u * 0.03); c.fill();
      c.strokeStyle = "#7cc896"; c.lineWidth = u * 0.01; c.stroke();
      // Blätter an der Ranke
      c.fillStyle = "#6bbf88";
      let ly = top + u * 0.03;
      while (ly < well.b - u * 0.03) {
        const sw = Math.sin(t * 1.5 + ly) * 8;
        c.save(); c.translate(well.x, ly); c.rotate((-60 + sw) * DEG); c.scale(0.45, 0.45); leafPath(c); c.restore();
        c.save(); c.translate(well.x + well.w, ly + u * 0.035); c.rotate((60 + sw) * DEG); c.scale(0.45, 0.45); leafPath(c); c.restore();
        ly += u * 0.075;
      }
      c.fillStyle = ceilG; roundPath(c, ceil_.x, ceil_.y, ceil_.w, ceil_.h, u * 0.015); c.fill();
      // Knospen am Dachbalken
      let bx = ceil_.x + u * 0.03, bi = 0;
      while (bx < ceil_.r - u * 0.02) {
        c.fillStyle = BCOL[1 + bi % 6]; circle(c, bx, ceil_.y + u * 0.004, u * 0.011);
        bx += u * 0.08; bi++;
      }

      // Gitter
      const shakeX = (pushTimer < 2 && !dead) ? Math.sin(t * 45) * R * 0.08 * (1 - pushTimer / 2) : 0;
      for (let rr = 0; rr < MAXR; rr++) {
        const y = cellY(rr) - slide;
        const base = rr * COLS;
        for (let cc = 0; cc < rowCols(rr); cc++) {
          const col = grid[base + cc];
          if (col === 0) continue;
          const j = jig[base + cc];
          const s = 1 + Math.sin(j * 9) * j * 0.1;
          drawBubble(c, cellX(rr, cc) + shakeX, y + (dead ? R * 0.2 : 0), col, s, dead ? 150 : 255);
        }
      }

      // Grenzlinie
      const dAlpha = danger > 0.75 ? Math.trunc(150 + 100 * Math.abs(Math.sin(t * 8))) : 150;
      c.strokeStyle = danger > 0.75 ? "#ff5c8a" : "#e58bb5";
      c.globalAlpha = dAlpha / 255; c.lineWidth = u * 0.006; c.lineCap = "round"; c.setLineDash(DASH);
      c.beginPath(); c.moveTo(left, deadY); c.lineTo(right, deadY); c.stroke();
      c.setLineDash(NODASH); c.globalAlpha = 1;

      // Zielhilfe
      if (aiming && !dead) {
        const n1 = Math.max(1, aimN);
        for (let k = 0; k < aimN; k++) {
          c.globalAlpha = (230 - ((k * 200 / n1) | 0)) / 255;
          c.fillStyle = "#ffffff"; circle(c, aimPts[k * 2], aimPts[k * 2 + 1], R * 0.17);
          c.fillStyle = BCOL[cur]; circle(c, aimPts[k * 2], aimPts[k * 2 + 1], R * 0.1);
        }
        c.globalAlpha = 1;
        if (ghostOn) {
          c.strokeStyle = BCOL[cur]; c.globalAlpha = 200 / 255; c.lineWidth = R * 0.12;
          ring(c, ghostX, ghostY - slide, R * 0.9);
          c.globalAlpha = 1;
        }
      }

      if (flying) drawBubble(c, fX, fY, fCol, 1, 255);

      // Abschussblume
      c.save(); c.translate(cx, shooterY);
      c.fillStyle = "#79cc92";
      for (let k = 0; k < 5; k++) {
        c.save(); c.rotate((-130 + k * 65 + Math.sin(t * 2 + k) * 3) * DEG); c.scale(0.8, 0.8); leafPath(c); c.restore();
      }
      c.fillStyle = "#ffc2dc";
      for (let k = 0; k < 8; k++) {
        const a = TAU * k / 8 + t * 0.3;
        circle(c, Math.cos(a) * R * 1.1, Math.sin(a) * R * 1.1, R * 0.5);
      }
      c.restore();
      // Stängel-Pfeil
      c.strokeStyle = "#3f9c66"; c.lineWidth = R * 0.28; c.lineCap = "round";
      const ax = Math.cos(aimA), ay = -Math.sin(aimA);
      c.beginPath(); c.moveTo(cx + ax * R * 1.2, shooterY + ay * R * 1.2); c.lineTo(cx + ax * R * 2.7, shooterY + ay * R * 2.7); c.stroke();
      c.fillStyle = "#3f9c66"; circle(c, cx + ax * R * 2.85, shooterY + ay * R * 2.85, R * 0.25);
      drawBubble(c, cx, shooterY, cur, 0.3 + 0.7 * loadAnim, 255);

      // Nächste Blase im Topf
      c.fillStyle = "#f2a98c"; c.beginPath();
      c.moveTo(nxX - R * 1.05, nxY + R * 0.35); c.lineTo(nxX + R * 1.05, nxY + R * 0.35);
      c.lineTo(nxX + R * 0.75, nxY + R * 1.35); c.lineTo(nxX - R * 0.75, nxY + R * 1.35);
      c.closePath(); c.fill();
      c.fillStyle = "#e08c72"; roundPath(c, nxX - R * 1.15, nxY + R * 0.25, R * 2.3, R * 0.35, R * 0.15); c.fill();
      drawBubble(c, nxX, nxY - R * 0.2, next, 0.72 * (0.6 + 0.4 * swapAnim), 255);

      // Blumenuhr: Zeit bis zur nächsten Reihe
      const frac = Math.max(0, Math.min(1, pushTimer / pushInterval));
      c.fillStyle = "rgba(255,255,255,0.667)"; circle(c, clkX, clkY, R * 1.05);
      c.fillStyle = pushTimer < 2 ? WARN[(Math.abs(Math.sin(t * 10)) * 64) | 0] : "#8fe3c0";
      if (frac > 0) {
        c.beginPath(); c.moveTo(clkX, clkY);
        c.arc(clkX, clkY, R * 1.05, -90 * DEG, (-90 + 360 * frac) * DEG);
        c.closePath(); c.fill();
      }
      c.strokeStyle = "#5a3d6b"; c.lineWidth = R * 0.1; ring(c, clkX, clkY, R * 1.05);
      c.fillStyle = "#ffe27a"; circle(c, clkX, clkY, R * 0.3);

      // Effekte
      for (let i = 0; i < MAXF; i++) {
        if (fxL[i] <= 0) continue;
        if (fxK[i] === 0) {
          c.save(); c.translate(fxX[i], fxY[i]); c.rotate(fxRot[i] * 57 * DEG);
          drawBubble(c, 0, 0, fxC[i], 1, 230);
          c.restore();
        } else {
          const l = fxL[i];
          c.strokeStyle = BCOL[fxC[i]]; c.globalAlpha = ((l * 255) | 0) / 255; c.lineWidth = R * 0.18 * l;
          ring(c, fxX[i], fxY[i], R * (1 + (1 - l) * 0.9));
          c.globalAlpha = 1;
        }
      }

      // Tau- und Pollenfunkeln
      c.fillStyle = "#ffffff";
      for (let i = 0; i < NSPARK; i++) {
        let ph = (t * sSp[i] + sPh[i]) % 1;
        if (ph < 0) ph += 1;
        const x = sX[i] * W + Math.sin(t * 0.8 + sPh[i] * 9) * u * 0.02;
        const y = H - ph * H * 0.9;
        const tw = 0.5 + 0.5 * Math.sin(t * 4 + sPh[i] * 20);
        c.globalAlpha = Math.max(0, Math.min(255, (tw * 200 * (1 - ph)) | 0)) / 255;
        circle(c, x, y, u * 0.004 * (1 + tw));
      }
      c.globalAlpha = 1;

      if (dead) { c.fillStyle = "rgba(184,160,184,0.333)"; roundPath(c, well.x, well.y, well.w, well.h, u * 0.03); c.fill(); }
    },

    debug() {
      return { dead, R, cx, shooterY, flying, loadAnim, slide, parity, grid, left, right, top, cur, next, nxX, nxY, collides, findSnap };
    }
  };
  Arcade.register(game);
})();
