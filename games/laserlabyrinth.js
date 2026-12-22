"use strict";
// Laser Labyrinth – Neon-Rasterlabyrinth (Portierung von games/LaserLabyrinth.kt).
(function () {
  const C = 27, R = 11, N = C * R, MAXD = 5, TRAIL = 14;
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  const NEON = ["#00f0ff", "#ff2bd6", "#7cff3a", "#ffa21f", "#8a5cff", "#00ffa8"];
  const DRONE_COL = ["#ff3355", "#ff8a1f", "#ff2bd6", "#ffe03a", "#b4ff2e"];
  const SPAWN_X = 13, SPAWN_Y = 5, START_X = 13, START_Y = 9;
  const WHITE = "#ffffff", RED = "#ff1e4b", FRIGHT = "#2f5bff";
  const ACCENT = "#00f0ff", ACCENT2 = "#ff2bd6";
  const TAU = Math.PI * 2;

  const wall = new Array(N).fill(false), dot = new Array(N).fill(false), crystal = new Array(N).fill(false);
  const visited = new Array(65).fill(false), stack = new Int32Array(70), opts = new Int32Array(4);
  let dotsLeft = 0, dotsTotal = 1;

  // Geometrie
  let cs = 0, ox = 0, oy = 0;

  // Spieler
  let px = 0, py = 0, pDir = -1, pProg = 0, queued = -1, pSpeed = 5, eatToggle = false;
  const trailX = new Float32Array(TRAIL), trailY = new Float32Array(TRAIL);
  let trailHead = 0;

  // Drohnen: state 0 = wartet, 1 = aktiv, 2 = zerstört (Respawn)
  const dState = new Array(MAXD).fill(0), dx = new Array(MAXD).fill(0), dy = new Array(MAXD).fill(0);
  const dDir = new Array(MAXD).fill(0), dProg = new Array(MAXD).fill(0), dTimer = new Array(MAXD).fill(0);
  const dFright = new Array(MAXD).fill(false), dTx = new Array(MAXD).fill(0), dTy = new Array(MAXD).fill(0);
  const dRetarget = new Array(MAXD).fill(0);
  let droneCount = 3, dSpeed = 4, frightT = 0, combo = 0, modeT = 0, scatter = false;

  // Laser
  let laserMode = 0, laserRow = true, laserIdx = 0, laserT = 0, laserNext = 8;

  let level = 1, levelPause = 0, levelTime = 0, over = false, anim = 0, neon = NEON[0];

  // Ausgabe von pos()
  let outX = 0, outY = 0;

  // Zeichenmittel: Wandpfade als Koordinatenlisten (Rechtecke bzw. Linienstücke)
  const wallFill = new Float32Array(N * 2), wallEdge = new Float32Array(N * 16);
  let fillLen = 0, edgeLen = 0;
  let bgShader = null, shaderH = -1;

  // Eingabe
  let tX = 0, tY = 0, tId = -1;

  let host = null;

  // ---------------------------------------------------------------- Hilfen
  function open(x, y) { return x >= 0 && x < C && y >= 0 && y < R && !wall[y * C + x]; }

  function carve(x, y) { wall[y * C + x] = false; wall[y * C + (C - 1 - x)] = false; }

  function pos(tx, ty, dir, prog) {
    const fx = dir >= 0 ? DX[dir] * prog : 0;
    const fy = dir >= 0 ? DY[dir] * prog : 0;
    outX = ox + (tx + fx + 0.5) * cs;
    outY = oy + (ty + fy + 0.5) * cs;
  }

  function layout() {
    cs = Math.min(host.w * 0.865 / C, host.h * 0.835 / R);
    ox = (host.w - C * cs) / 2;
    oy = host.h * 0.14 + (host.h * 0.845 - R * cs) / 2;
  }

  // ---------------------------------------------------------------- Labyrinth
  // Zellen auf ungeraden Koordinaten: 13 × 5
  function cell(cx, cy) { return cy * 13 + cx; }

  function generate() {
    const rnd = host.rnd;
    wall.fill(true); visited.fill(false);
    let sp = 0;
    const sx = 6, sy = 4;
    carve(2 * sx + 1, 2 * sy + 1);
    visited[cell(sx, sy)] = true; visited[cell(12 - sx, sy)] = true;
    stack[sp++] = cell(sx, sy);
    while (sp > 0) {
      const cur = stack[sp - 1];
      const cx = cur % 13, cy = (cur / 13) | 0;
      let n = 0;
      for (let d = 0; d < 4; d++) {
        const nx = cx + DX[d], ny = cy + DY[d];
        if (nx >= 0 && nx <= 12 && ny >= 0 && ny <= 4 && !visited[cell(nx, ny)]) opts[n++] = d;
      }
      if (n === 0) { sp--; continue; }
      const d = opts[rnd.nextInt(n)];
      const nx = cx + DX[d], ny = cy + DY[d];
      carve(2 * cx + 1 + DX[d], 2 * cy + 1 + DY[d]);
      carve(2 * nx + 1, 2 * ny + 1);
      visited[cell(nx, ny)] = true; visited[cell(12 - nx, ny)] = true;
      if (sp < stack.length) stack[sp++] = cell(nx, ny);
    }
    // Sackgassen entfernen (Labyrinth mit Schleifen wie beim Vorbild)
    for (let pass = 0; pass < 3; pass++) for (let cy = 0; cy < 5; cy++) for (let cx = 0; cx < 7; cx++) {
      const x = 2 * cx + 1, y = 2 * cy + 1;
      let links = 0, n = 0;
      for (let d = 0; d < 4; d++) {
        if (open(x + DX[d], y + DY[d])) links++;
        else if (x + 2 * DX[d] >= 1 && x + 2 * DX[d] < C - 1 && y + 2 * DY[d] >= 1 && y + 2 * DY[d] < R - 1) opts[n++] = d;
      }
      if (links < 2 && n > 0) { const d = opts[rnd.nextInt(n)]; carve(x + DX[d], y + DY[d]); }
    }
    // Zusätzliche Schleifen
    let extra = 5 + rnd.nextInt(4);
    let guard = 0;
    while (extra > 0 && guard++ < 200) {
      const cx = rnd.nextInt(7), cy = rnd.nextInt(5), d = rnd.nextInt(4);
      const x = 2 * cx + 1, y = 2 * cy + 1;
      const wx = x + DX[d], wy = y + DY[d];
      if (x + 2 * DX[d] >= 1 && x + 2 * DX[d] < C - 1 && y + 2 * DY[d] >= 1 && y + 2 * DY[d] < R - 1 && !open(wx, wy)) { carve(wx, wy); extra--; }
    }
    // Punkte und Kristalle
    dotsLeft = 0;
    for (let i = 0; i < N; i++) { dot[i] = !wall[i]; crystal[i] = false; }
    dot[START_Y * C + START_X] = false;
    dot[SPAWN_Y * C + SPAWN_X] = false;
    const cIdx1 = 1 * C + 1, cIdx2 = 1 * C + (C - 2), cIdx3 = 9 * C + 1, cIdx4 = 9 * C + (C - 2);
    crystal[cIdx1] = true; crystal[cIdx2] = true; crystal[cIdx3] = true; crystal[cIdx4] = true;
    dot[cIdx1] = false; dot[cIdx2] = false; dot[cIdx3] = false; dot[cIdx4] = false;
    for (let i = 0; i < N; i++) if (dot[i]) dotsLeft++;
    dotsTotal = dotsLeft + 4;
    dotsLeft += 4;
    buildWallPaths();
  }

  function seg(x1, y1, x2, y2) {
    wallEdge[edgeLen++] = x1; wallEdge[edgeLen++] = y1; wallEdge[edgeLen++] = x2; wallEdge[edgeLen++] = y2;
  }

  function buildWallPaths() {
    fillLen = 0; edgeLen = 0;
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      if (!wall[y * C + x]) continue;
      const l = ox + x * cs, t = oy + y * cs;
      wallFill[fillLen++] = l; wallFill[fillLen++] = t;
      const ins = cs * 0.18;
      if (open(x + 1, y)) seg(l + cs - ins, t, l + cs - ins, t + cs);
      if (open(x - 1, y)) seg(l + ins, t, l + ins, t + cs);
      if (open(x, y + 1)) seg(l, t + cs - ins, l + cs, t + cs - ins);
      if (open(x, y - 1)) seg(l, t + ins, l + cs, t + ins);
    }
  }

  // ---------------------------------------------------------------- Rundenlogik
  function reset() {
    host = game.host;
    layout();
    level = 1; over = false; anim = 0;
    levelPause = 0; eatToggle = false; trailHead = 0; tId = -1;
    startLevel(true);
  }

  function startLevel(first) {
    generate();
    neon = NEON[(level - 1) % NEON.length];
    px = START_X; py = START_Y; pDir = -1; pProg = 0; queued = -1;
    pSpeed = Math.min(7, 5.2 + 0.25 * (level - 1));
    dSpeed = Math.min(7.1, 4.0 + 0.42 * (level - 1));
    droneCount = Math.min(MAXD, 2 + level);
    const delay = first ? 1.6 : 1.2;
    for (let i = 0; i < MAXD; i++) {
      dState[i] = 0; dx[i] = SPAWN_X; dy[i] = SPAWN_Y; dDir[i] = -1; dProg[i] = 0;
      dTimer[i] = delay + i * 1.4; dFright[i] = false; dRetarget[i] = 0;
    }
    frightT = 0; combo = 0; modeT = 0; scatter = false;
    laserMode = 0; laserNext = 6 + host.rnd.nextFloat() * 3;
    levelTime = 0;
    pos(px, py, -1, 0);
    for (let i = 0; i < TRAIL; i++) { trailX[i] = outX; trailY[i] = outY; }
    host.popup(outX, outY - cs, first ? "GO!" : "LEVEL " + level, neon);
  }

  function update(dt) {
    if (over) return;
    anim += dt;
    if (levelPause > 0) {
      levelPause -= dt;
      if (levelPause <= 0) { level++; startLevel(false); }
      return;
    }
    levelTime += dt;

    movePlayer(dt);
    if (over || levelPause > 0) return;
    updateMode(dt);
    if (frightT > 0) {
      frightT -= dt;
      if (frightT <= 0) { for (let i = 0; i < MAXD; i++) dFright[i] = false; }
    }
    for (let i = 0; i < droneCount; i++) updateDrone(i, dt);
    updateLaser(dt);
    if (!over) checkCollisions();

    pos(px, py, pDir, pProg);
    trailHead = (trailHead + 1) % TRAIL;
    trailX[trailHead] = outX; trailY[trailHead] = outY;
  }

  function movePlayer(dt) {
    if (pDir < 0) {
      if (queued >= 0 && open(px + DX[queued], py + DY[queued])) { pDir = queued; pProg = 0; } else return;
    }
    if (queued >= 0 && queued === (pDir + 2) % 4) {
      px += DX[pDir]; py += DY[pDir]; pDir = queued; pProg = 1 - pProg;
    }
    pProg += pSpeed * dt;
    while (pProg >= 1) {
      px += DX[pDir]; py += DY[pDir]; pProg -= 1;
      arrive();
      if (levelPause > 0) return;
      if (queued >= 0 && open(px + DX[queued], py + DY[queued])) pDir = queued;
      else if (!open(px + DX[pDir], py + DY[pDir])) { pDir = -1; pProg = 0; return; }
    }
  }

  function arrive() {
    const i = py * C + px;
    if (dot[i]) {
      dot[i] = false; dotsLeft--;
      host.addScore(1);
      eatToggle = !eatToggle;
      host.sfx(eatToggle ? 0 : 1);
    } else if (crystal[i]) {
      crystal[i] = false; dotsLeft--;
      host.addScore(5); host.sfx(2);
      pos(px, py, -1, 0);
      host.burst(outX, outY, ACCENT, 30);
      host.popup(outX, outY - cs * 0.6, "OVERCHARGE", ACCENT);
      frightT = Math.max(2.6, 6.2 - 0.45 * level); combo = 0;
      for (let k = 0; k < droneCount; k++) if (dState[k] === 1) {
        dFright[k] = true;
        if (dDir[k] >= 0) { dx[k] += DX[dDir[k]]; dy[k] += DY[dDir[k]]; dDir[k] = (dDir[k] + 2) % 4; dProg[k] = 1 - dProg[k]; }
      }
    }
    if (dotsLeft <= 0) levelClear();
  }

  function levelClear() {
    const bonus = 20 * level;
    host.addScore(bonus); host.sfx(4); host.shake(0.3);
    pos(px, py, -1, 0);
    host.popup(outX, outY - cs, "CLEAR +" + bonus, ACCENT2);
    for (let k = 0; k < 5; k++) {
      host.burst(ox + C * cs * (0.1 + 0.2 * k), oy + R * cs * 0.5, NEON[(level + k) % NEON.length], 18);
    }
    levelPause = 1.4; laserMode = 0;
  }

  function updateMode(dt) {
    modeT += dt;
    if (scatter && modeT > 4) { scatter = false; modeT = 0; }
    else if (!scatter && modeT > 17) { scatter = true; modeT = 0; }
  }

  function droneSpeed(i) {
    const elroy = 0.9 * (1 - dotsLeft / dotsTotal);
    const creep = Math.min(0.6, levelTime * 0.008);
    const s = dSpeed + elroy + creep;
    return dFright[i] ? s * 0.55 : s;
  }

  function updateDrone(i, dt) {
    if (dState[i] === 0 || dState[i] === 2) {
      dTimer[i] -= dt;
      if (dTimer[i] <= 0) {
        dState[i] = 1; dx[i] = SPAWN_X; dy[i] = SPAWN_Y; dDir[i] = -1; dProg[i] = 0; dFright[i] = false;
        chooseDir(i);
        pos(dx[i], dy[i], -1, 0);
        host.burst(outX, outY, DRONE_COL[i], 10);
      }
      return;
    }
    dRetarget[i] -= dt;
    if (dDir[i] < 0) { chooseDir(i); if (dDir[i] < 0) return; }
    dProg[i] += droneSpeed(i) * dt;
    while (dProg[i] >= 1) {
      dx[i] += DX[dDir[i]]; dy[i] += DY[dDir[i]]; dProg[i] -= 1;
      chooseDir(i);
      if (dDir[i] < 0) { dProg[i] = 0; return; }
    }
  }

  function target(i) {
    if (scatter) {
      dTx[i] = i % 2 === 0 ? 1 : C - 2; dTy[i] = i < 2 ? 1 : R - 2;
      if (i === 4) { dTx[i] = (C / 2) | 0; dTy[i] = R - 2; }
      return;
    }
    if (i === 1) {
      const d = pDir >= 0 ? pDir : 0;
      dTx[i] = px + DX[d] * 4; dTy[i] = py + DY[d] * 4;
    } else if (i === 2) {
      if (dRetarget[i] <= 0 || (dx[i] === dTx[i] && dy[i] === dTy[i])) {
        dTx[i] = host.rnd.nextInt(C); dTy[i] = host.rnd.nextInt(R); dRetarget[i] = 3.5;
      }
    } else if (i === 3) {
      const far = Math.abs(dx[i] - px) + Math.abs(dy[i] - py) > 7;
      if (far) { dTx[i] = px; dTy[i] = py; } else { dTx[i] = 1; dTy[i] = R - 2; }
    } else { dTx[i] = px; dTy[i] = py; }
  }

  function chooseDir(i) {
    const x = dx[i], y = dy[i];
    const back = dDir[i] >= 0 ? (dDir[i] + 2) % 4 : -1;
    let n = 0;
    for (let d = 0; d < 4; d++) if (d !== back && open(x + DX[d], y + DY[d])) opts[n++] = d;
    if (n === 0) { dDir[i] = back >= 0 && open(x + DX[back], y + DY[back]) ? back : -1; return; }
    if (n === 1) { dDir[i] = opts[0]; return; }
    const rnd = host.rnd;
    const randomness = dFright[i] ? 0.35 : 0.14;
    if (rnd.nextFloat() < randomness) { dDir[i] = opts[rnd.nextInt(n)]; return; }
    target(i);
    let best = opts[0], bestV = dFright[i] ? -1 : 2147483647;
    for (let k = 0; k < n; k++) {
      const d = opts[k];
      const ex = x + DX[d] - (dFright[i] ? px : dTx[i]);
      const ey = y + DY[d] - (dFright[i] ? py : dTy[i]);
      const v = ex * ex + ey * ey;
      if (dFright[i] ? v > bestV : v < bestV) { bestV = v; best = d; }
    }
    dDir[i] = best;
  }

  function updateLaser(dt) {
    if (level < 2) return;
    if (laserMode === 0) {
      laserNext -= dt;
      if (laserNext <= 0) {
        laserMode = 1; laserT = 1.6;
        laserRow = host.rnd.nextBoolean();
        laserIdx = laserRow ? 1 + 2 * host.rnd.nextInt(5) : 1 + 2 * host.rnd.nextInt(13);
        host.sfx(5);
      }
    } else if (laserMode === 1) {
      laserT -= dt;
      if (laserT <= 0) { laserMode = 2; laserT = 0.55; host.sfx(6); host.shake(0.35); }
    } else if (laserMode === 2) {
      laserT -= dt;
      // Treffer prüfen
      pos(px, py, pDir, pProg);
      const beam = laserRow ? oy + (laserIdx + 0.5) * cs : ox + (laserIdx + 0.5) * cs;
      const p = laserRow ? outY : outX;
      if (Math.abs(p - beam) < cs * 0.42) { die(); return; }
      for (let k = 0; k < droneCount; k++) if (dState[k] === 1) {
        pos(dx[k], dy[k], dDir[k], dProg[k]);
        const q = laserRow ? outY : outX;
        if (Math.abs(q - beam) < cs * 0.42) zap(k, 15);
      }
      if (laserT <= 0) {
        laserMode = 0;
        laserNext = Math.max(3.8, 9.5 - 0.6 * level) + host.rnd.nextFloat() * 2.5;
      }
    }
  }

  function zap(k, pts) {
    pos(dx[k], dy[k], dDir[k], dProg[k]);
    host.addScore(pts); host.sfx(3); host.shake(0.25);
    host.burst(outX, outY, DRONE_COL[k], 26);
    host.burst(outX, outY, WHITE, 10);
    host.popup(outX, outY - cs * 0.5, "+" + pts, DRONE_COL[k]);
    dState[k] = 2; dTimer[k] = 3.5; dFright[k] = false;
  }

  function checkCollisions() {
    pos(px, py, pDir, pProg);
    const pX = outX, pY = outY;
    const lim = cs * 0.62;
    for (let k = 0; k < droneCount; k++) {
      if (dState[k] !== 1) continue;
      pos(dx[k], dy[k], dDir[k], dProg[k]);
      if (Math.abs(outX - pX) < lim && Math.abs(outY - pY) < lim) {
        if (dFright[k]) {
          const pts = 10 << Math.min(combo, 3); combo++;
          zap(k, pts);
        } else { die(); return; }
      }
    }
  }

  function die() {
    if (over) return;
    over = true;
    pos(px, py, pDir, pProg);
    host.sfx(7); host.shake(1);
    host.burst(outX, outY, WHITE, 40);
    host.burst(outX, outY, ACCENT2, 30);
    host.gameOver();
  }

  // ---------------------------------------------------------------- Eingabe
  function touchDown(id, x, y) { tId = id; tX = x; tY = y; }

  function touchMove(id, x, y) {
    if (id !== tId) return;
    const ddx = x - tX, ddy = y - tY;
    const th = game.host.u * 0.035;
    if (Math.abs(ddx) < th && Math.abs(ddy) < th) return;
    queued = Math.abs(ddx) > Math.abs(ddy) ? (ddx > 0 ? 0 : 2) : (ddy > 0 ? 1 : 3);
    tX = x; tY = y;
  }

  function touchUp(id, x, y) { touchMove(id, x, y); if (id === tId) tId = -1; }

  function intensity() {
    return Math.max(0, Math.min(1, (level - 1) * 0.16 + (1 - dotsLeft / dotsTotal) * 0.14));
  }

  // ---------------------------------------------------------------- Zeichnen
  function alpha(ctx, a) { ctx.globalAlpha = Math.max(0, Math.min(255, a)) / 255; }

  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }

  function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  function render(ctx) {
    host = game.host;
    const w = host.w, h = host.h;
    if (shaderH !== h || bgShader === null) {
      bgShader = ctx.createLinearGradient(0, 0, 0, h);
      bgShader.addColorStop(0, "#0a0420");
      bgShader.addColorStop(1, "#02010a");
      shaderH = h;
      if (cs === 0) layout();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = bgShader;
    ctx.fillRect(0, 0, w, h);
    ctx.lineCap = "round"; ctx.lineJoin = "miter"; ctx.miterLimit = 4;

    // Hintergrundraster (Cyberpunk-Gitter)
    ctx.lineWidth = h * 0.0018;
    ctx.strokeStyle = "#8a5cff";
    alpha(ctx, 0x1A);
    for (let gx = ox % cs; gx < w; gx += cs) line(ctx, gx, 0, gx, h);
    for (let gy = oy % cs; gy < h; gy += cs) line(ctx, 0, gy, w, gy);

    const flash = levelPause > 0 && ((anim * 10) | 0) % 2 === 0;
    const wallCol = flash ? WHITE : neon;

    // Wände
    ctx.fillStyle = wallCol;
    alpha(ctx, 0x22);
    ctx.beginPath();
    for (let i = 0; i < fillLen; i += 2) ctx.rect(wallFill[i], wallFill[i + 1], cs, cs);
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < edgeLen; i += 4) { ctx.moveTo(wallEdge[i], wallEdge[i + 1]); ctx.lineTo(wallEdge[i + 2], wallEdge[i + 3]); }
    ctx.strokeStyle = wallCol;
    alpha(ctx, 0x38); ctx.lineWidth = cs * 0.26;
    ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = cs * 0.07;
    ctx.stroke();

    // Energiepunkte (Höfe und Kerne überlappen nicht und werden gebündelt)
    const pulse = 0.75 + 0.25 * Math.sin(anim * 6);
    ctx.fillStyle = "#00f0ff";
    alpha(ctx, 0x33);
    dots(ctx, cs * 0.2 * pulse);
    ctx.fillStyle = "#bffbff";
    ctx.globalAlpha = 1;
    dots(ctx, cs * 0.075);
    for (let i = 0; i < N; i++) {
      if (!dot[i] && crystal[i]) drawCrystal(ctx, ox + (i % C + 0.5) * cs, oy + (((i / C) | 0) + 0.5) * cs);
    }

    drawLaser(ctx);

    // Drohnen
    for (let k = 0; k < droneCount; k++) drawDrone(ctx, k);

    drawPlayer(ctx);

    // Scanlines-Vignette am Rand
    ctx.fillStyle = "#000000";
    alpha(ctx, 0x14);
    const step = h * 0.012;
    for (let sy = 0; sy < h; sy += step) ctx.fillRect(0, sy, w, step * 0.4);
    ctx.globalAlpha = 1;
  }

  function dots(ctx, r) {
    ctx.beginPath();
    for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
      if (!dot[y * C + x]) continue;
      const cx = ox + (x + 0.5) * cs, cy = oy + (y + 0.5) * cs;
      ctx.moveTo(cx + r, cy);
      ctx.arc(cx, cy, r, 0, TAU);
    }
    ctx.fill();
  }

  function drawCrystal(ctx, cx, cy) {
    const r = cs * (0.32 + 0.05 * Math.sin(anim * 5));
    const a = anim * 2;
    ctx.fillStyle = ACCENT2;
    alpha(ctx, 0x40);
    circle(ctx, cx, cy, r * 1.4);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let k = 0; k < 4; k++) {
      const ang = a + k * 1.5708;
      const rr = k % 2 === 0 ? r : r * 0.6;
      const xx = cx + Math.cos(ang) * rr, yy = cy + Math.sin(ang) * rr;
      if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = WHITE; ctx.lineWidth = cs * 0.04;
    ctx.stroke();
  }

  function beamLines(ctx, beam, a0, a1) {
    if (laserRow) line(ctx, a0, beam, a1, beam); else line(ctx, beam, a0, beam, a1);
  }

  function drawLaser(ctx) {
    if (laserMode === 0) return;
    const beam = laserRow ? oy + (laserIdx + 0.5) * cs : ox + (laserIdx + 0.5) * cs;
    const a0 = laserRow ? ox : oy;
    const a1 = laserRow ? ox + C * cs : oy + R * cs;
    if (laserMode === 1) {
      const blink = ((laserT * 12) | 0) % 2 === 0;
      ctx.strokeStyle = RED;
      alpha(ctx, 0x30); ctx.lineWidth = cs * (0.9 - laserT * 0.4);
      beamLines(ctx, beam, a0, a1);
      alpha(ctx, blink ? 0xC0 : 0x50); ctx.lineWidth = cs * 0.04;
      beamLines(ctx, beam, a0, a1);
    } else {
      const wob = 1 + 0.15 * Math.sin(anim * 60);
      ctx.strokeStyle = RED;
      alpha(ctx, 0x60); ctx.lineWidth = cs * 0.85 * wob;
      beamLines(ctx, beam, a0, a1);
      ctx.strokeStyle = "#ffd0dc";
      ctx.globalAlpha = 1; ctx.lineWidth = cs * 0.16;
      beamLines(ctx, beam, a0, a1);
    }
    // Emitter an beiden Enden
    ctx.globalAlpha = 1;
    ctx.fillStyle = RED;
    if (laserRow) {
      circle(ctx, a0 - cs * 0.05, beam, cs * 0.22); circle(ctx, a1 + cs * 0.05, beam, cs * 0.22);
    } else {
      circle(ctx, beam, a0 - cs * 0.05, cs * 0.22); circle(ctx, beam, a1 + cs * 0.05, cs * 0.22);
    }
  }

  function drawDrone(ctx, k) {
    if (dState[k] !== 1) {
      if (dState[k] === 0 || dState[k] === 2) {
        // Ladeanzeige im Startfeld
        if (dTimer[k] < 1) {
          const cx = ox + (SPAWN_X + 0.5) * cs, cy = oy + (SPAWN_Y + 0.5) * cs;
          ctx.strokeStyle = DRONE_COL[k]; alpha(ctx, (200 * (1 - dTimer[k])) | 0); ctx.lineWidth = cs * 0.05;
          ctx.beginPath(); ctx.arc(cx, cy, Math.max(0, cs * 0.45 * dTimer[k] + cs * 0.1), 0, TAU); ctx.stroke();
          ctx.globalAlpha = 1;
        }
      }
      return;
    }
    pos(dx[k], dy[k], dDir[k], dProg[k]);
    const cx = outX, cy = outY;
    const r = cs * 0.36;
    let col = DRONE_COL[k];
    if (dFright[k]) col = frightT < 1.6 && ((anim * 8) | 0) % 2 === 0 ? WHITE : FRIGHT;
    // Schweben
    const bob = Math.sin(anim * 7 + k) * cs * 0.04;
    const by = cy + bob;
    ctx.fillStyle = col; alpha(ctx, 0x30);
    circle(ctx, cx, by, r * 1.5);
    // Rotoren
    const spin = anim * 22 + k;
    ctx.strokeStyle = col; alpha(ctx, 0xB0); ctx.lineWidth = cs * 0.05;
    for (let q = 0; q < 2; q++) {
      const ang = spin + q * 1.5708;
      const ex = Math.cos(ang) * r * 1.25, ey = Math.sin(ang) * r * 0.45;
      line(ctx, cx - ex, by - r * 0.55 - ey, cx + ex, by - r * 0.55 + ey);
    }
    // Körper: Sechseck
    ctx.globalAlpha = 1;
    ctx.beginPath();
    for (let q = 0; q < 6; q++) {
      const ang = q * 1.0472 + 0.5236;
      const xx = cx + Math.cos(ang) * r, yy = by + Math.sin(ang) * r;
      if (q === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.closePath();
    ctx.fillStyle = "#120818";
    ctx.fill();
    ctx.lineWidth = cs * 0.07;
    ctx.stroke();
    // Auge in Blickrichtung
    const d = dDir[k];
    const ex = d >= 0 ? DX[d] * r * 0.3 : 0;
    const ey = d >= 0 ? DY[d] * r * 0.3 : 0;
    ctx.fillStyle = col;
    circle(ctx, cx + ex, by + ey, r * 0.32);
    ctx.fillStyle = WHITE;
    circle(ctx, cx + ex * 1.3, by + ey * 1.3, r * 0.12);
  }

  function drawPlayer(ctx) {
    // Leuchtspur
    ctx.fillStyle = ACCENT;
    for (let q = 1; q < TRAIL; q++) {
      const idx = (trailHead - q + TRAIL) % TRAIL;
      const f = 1 - q / TRAIL;
      alpha(ctx, (120 * f) | 0);
      circle(ctx, trailX[idx], trailY[idx], cs * 0.26 * f);
    }
    pos(px, py, pDir, pProg);
    const cx = outX, cy = outY;
    const pul = 1 + 0.12 * Math.sin(anim * 10);
    const core = frightT > 0 ? ACCENT2 : ACCENT;
    ctx.fillStyle = core;
    alpha(ctx, 0x30);
    circle(ctx, cx, cy, cs * 0.62 * pul);
    alpha(ctx, 0x70);
    circle(ctx, cx, cy, cs * 0.42 * pul);
    ctx.globalAlpha = 1;
    ctx.fillStyle = WHITE;
    circle(ctx, cx, cy, cs * 0.24);
    // rotierende Lichtzacken
    ctx.strokeStyle = core; ctx.lineWidth = cs * 0.05;
    const a = anim * 4;
    for (let q = 0; q < 3; q++) {
      const ang = a + q * 2.0944;
      line(ctx, cx + Math.cos(ang) * cs * 0.3, cy + Math.sin(ang) * cs * 0.3,
        cx + Math.cos(ang) * cs * 0.48, cy + Math.sin(ang) * cs * 0.48);
    }
  }

  const game = {
    info: { id: 12, key: "laserlabyrinth", title: "Laser Labyrinth", inspiredBy: "Pac-Man (1980)",
      howToDe: "Wische, um die Richtung zu wählen, sammle alle Energiepunkte und meide die Drohnen.",
      howToEn: "Swipe to steer, collect every energy dot and dodge the drones." },
    theme: { bg: "#05030f", panel: "rgba(20,10,46,0.8)", text: "#e8f6ff", accent: ACCENT, accent2: ACCENT2, font: "bold monospace" },
    portrait: false,
    song: { bpm: 132, bpmMax: 172, root: 57, scale: Scales.HARM_MINOR,
      progression: [0, 5, 3, 4, 0, 5, 1, 4], leadWave: Wave.PULSE12, bassWave: Wave.TRI,
      arpWave: Wave.PULSE25, drums: Drums.BREAK, bassStyle: BassStyle.ARP, swing: 0,
      density: 0.62, leadOctave: 1, echo: 0.28, vibrato: 0.2, seed: 1980 },
    sfx: [
      { wave: Wave.PULSE12, f0: 1180, f1: 1420, dur: 0.045, vol: 0.12 },                                   // 0 Punkt A
      { wave: Wave.PULSE12, f0: 990, f1: 1180, dur: 0.045, vol: 0.12 },                                    // 1 Punkt B
      { wave: Wave.SAW, f0: 440, f1: 440, dur: 0.4, vol: 0.24, arp: [0, 3, 7, 12, 15, 19] },               // 2 Kraftkristall
      { wave: Wave.PULSE50, f0: 1800, f1: 160, dur: 0.28, vol: 0.28, noise: 0.3, crush: 0.5 },             // 3 Drohne gezappt
      { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.7, vol: 0.26, arp: [0, 7, 12, 15, 19, 24] },          // 4 Level geschafft
      { wave: Wave.SINE, f0: 620, f1: 660, dur: 0.3, vol: 0.16, vibrato: 0.8 },                            // 5 Laser-Warnung
      { wave: Wave.SAW, f0: 260, f1: 55, dur: 0.5, vol: 0.3, noise: 0.45, crush: 0.6 },                    // 6 Laser feuert
      { wave: Wave.SAW, f0: 900, f1: 40, dur: 0.9, vol: 0.35, noise: 0.6, crush: 0.4 }                     // 7 Tod
    ],
    host: null,
    reset, update, render, touchDown, touchMove, touchUp, intensity,
    debug() {
      return { C, R, DX, DY, wall, dot, crystal, px, py, pDir, pProg, queued, dState, dx, dy, dDir, dFright, droneCount,
        frightT, laserMode, laserRow, laserIdx, laserT, level, levelPause, dotsLeft, dotsTotal };
    }
  };
  Arcade.register(game);
})();
