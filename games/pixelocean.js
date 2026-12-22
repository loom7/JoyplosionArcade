"use strict";
(function () {
  const COLS = 10, ROWS = 5, N = COLS * ROWS, MAXT = 4, MAXB = 16, MAXD = 40, MAXTR = 48, NBUNK = 4, CW = 12, CH = 7, CELLS = CW * CH;

  // ---------------------------------------------------------------- Sprites
  const jellyA = ["..XXXX..", ".XhhXXX.", "XXXXXXXX", "XoXXXXoX", "XXXXXXXX", ".X.X.X.X", "X.X.X.X."];
  const jellyB = ["........", "..XXXX..", ".XhhXXX.", "XoXXXXoX", "XXXXXXXX", "X..XX..X", ".X.XX.X."];
  const fishA = ["...XXX.X", ".XXXXXXX", "XoXXhXXX", "XXXXXXX.", ".XXXXXXX", "...XXX.X"];
  const fishB = ["...XXX..", ".XXXXX.X", "XoXXhXXX", "XXXXXXXX", ".XXXXX.X", "...XXX.."];
  const crabA = ["XX....XX", "X.o..o.X", ".XXXXXX.", "XXhXXXXX", ".XXXXXX.", "X.X..X.X"];
  const crabB = ["XX....XX", "X.o..o.X", ".XXXXXX.", "XXhXXXXX", ".XXXXXX.", ".X.XX.X."];
  const subS = [".....XXX.....", ".....XhX.....", ".XXXXXXXXXXX.", "XXhXXXXXXXXXX", "XXoXXoXXoXXXX", ".XXXXXXXXXXX."];
  const mantaS = ["......XX......", "...XXXXXXXX...", "XXXXoXXXXoXXXX", ".XXXXhhXXXXXX.", "......XX......", "......X......."];
  const coralMask = ["..XXXXXXXX..", ".XXXXXXXXXX.", "XXXXXXXXXXXX", "XXXXXXXXXXXX", "XXXXXXXXXXXX", "XXXX....XXXX", "XXX......XXX"];

  // Sprite-Index: 0/1 Qualle, 2/3 Fisch, 4/5 Krabbe, 6 U-Boot, 7 Manta. Je 3 Ebenen: X, h, o (Rechtecke als x,y,w,h-Folge)
  const spPaths = [];
  const spCol = [
    ["#c77dff", "#f4d8ff", "#2a0a40"], ["#c77dff", "#f4d8ff", "#2a0a40"],
    ["#ffc23b", "#fff4c8", "#1a1205"], ["#ffc23b", "#fff4c8", "#1a1205"],
    ["#ff5a4e", "#ffb3a0", "#1a0505"], ["#ff5a4e", "#ffb3a0", "#1a0505"],
    ["#2ee6c8", "#e8fffb", "#fff59a"], ["#5ab0ff", "#d6ecff", "#ffffff"]
  ];
  const typeColor = ["#c77dff", "#ffc23b", "#ff5a4e"];
  const ACCENT = "#3bf0d6", ACCENT2 = "#ff7ab6";
  const CORAL = ["#ff6fa8", "#ff9e5e", "#d06bff", "#ffd1e6"];
  let builtU = -1;

  const bandCol = new Array(14);
  const sandX = new Float32Array(60), sandY = new Float32Array(60);
  const weedX = new Float32Array(7), weedH = new Int32Array(7);

  // ---------------------------------------------------------------- Zustand
  let host = null;
  let u = 1, ps = 1, left = 0, right = 0;
  let subX = 0, subY = 0, targetX = 0, grabX = 0, grabSub = 0, lives = 3, invul = 0, fireCd = 0, over = false;
  const alive = new Array(N).fill(false);
  let aliveCount = 0, fx = 0, fy = 0, sx = 0, sy = 0, dir = 1, dropLeft = 0, animT = 0, frame = 0, wave = 1, waveTimer = 0, bannerT = 0;
  let waveLabel = "WAVE 1", shootT = 0, bannerFont = "bold 54px monospace";

  const tx = new Float32Array(MAXT), ty = new Float32Array(MAXT), ton = new Array(MAXT).fill(false);
  const bx = new Float32Array(MAXB), by = new Float32Array(MAXB), bph = new Float32Array(MAXB), bon = new Array(MAXB).fill(false);
  let bubbleR = 0;
  const dx = new Float32Array(MAXD), dy = new Float32Array(MAXD), ds = new Float32Array(MAXD), dv = new Float32Array(MAXD);
  const trX = new Float32Array(MAXTR), trY = new Float32Array(MAXTR), trL = new Float32Array(MAXTR);
  let trIdx = 0, trT = 0;

  const cell = new Array(NBUNK * CELLS).fill(false);
  const cellCol = new Array(NBUNK * CELLS).fill(CORAL[0]);
  const bunkX = new Float32Array(NBUNK);
  let bunkY = 0, cs = 0;

  let mOn = false, mx = 0, mDir = 1, mTimer = 0, my = 0;

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------------------------------------------------------------- Aufbau
  function buildSprite(rows, size) {
    const out = [[], [], []];
    const cols = rows[0].length;
    const x0 = -cols * size / 2, y0 = -rows.length * size / 2;
    for (let r = 0; r < rows.length; r++) for (let c = 0; c < cols; c++) {
      const ch = rows[r][c];
      const layer = ch === 'X' ? 0 : ch === 'h' ? 1 : ch === 'o' ? 2 : -1;
      if (layer >= 0) out[layer].push(x0 + c * size, y0 + r * size, size * 1.02, size * 1.02);
    }
    return out;
  }

  function buildAll() {
    if (builtU === u) return;
    builtU = u;
    spPaths[0] = buildSprite(jellyA, ps); spPaths[1] = buildSprite(jellyB, ps);
    spPaths[2] = buildSprite(fishA, ps); spPaths[3] = buildSprite(fishB, ps);
    spPaths[4] = buildSprite(crabA, ps); spPaths[5] = buildSprite(crabB, ps);
    spPaths[6] = buildSprite(subS, u * 0.012);
    spPaths[7] = buildSprite(mantaS, ps * 1.25);
  }

  function lerpColor(a, b, t) {
    const ch = (s) => Math.trunc(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
    return "rgb(" + ch(16) + "," + ch(8) + "," + ch(0) + ")";
  }

  function reset() {
    host = game.host;
    u = host.u;
    ps = u * 0.011;
    const oldRight = host.w * 0.915 - u * 0.02;
    const fieldW = oldRight - u * 0.07;
    left = (host.w - fieldW) / 2;
    right = host.w - left;
    buildAll();
    bannerFont = "bold " + (u * 0.075) + "px monospace";
    for (let i = 0; i < bandCol.length; i++) bandCol[i] = lerpColor(0x0E4A82, 0x020816, i / (bandCol.length - 1));
    for (let i = 0; i < 60; i++) { sandX[i] = host.rnd.nextFloat() * host.w; sandY[i] = host.h * (0.945 + host.rnd.nextFloat() * 0.05); }
    for (let i = 0; i < 7; i++) { weedX[i] = host.w * (0.03 + i * 0.145) + host.rnd.nextFloat() * u * 0.05; weedH[i] = 6 + host.rnd.nextInt(6); }
    for (let i = 0; i < MAXD; i++) {
      dx[i] = host.rnd.nextFloat() * host.w; dy[i] = host.rnd.nextFloat() * host.h;
      ds[i] = u * (0.005 + host.rnd.nextFloat() * 0.01); dv[i] = u * (0.04 + host.rnd.nextFloat() * 0.08);
    }
    for (let i = 0; i < MAXTR; i++) trL[i] = 0;
    subY = host.h * 0.875;
    subX = host.w * 0.5; targetX = subX;
    lives = 3; invul = 0; fireCd = 1.2; over = false;
    wave = 1;
    bubbleR = u * 0.016;
    mOn = false; mTimer = 14;
    sx = u * 0.125; sy = u * 0.082;
    cs = u * 0.016;
    bunkY = host.h * 0.69;
    spawnWave();
  }

  function spawnWave() {
    for (let i = 0; i < N; i++) alive[i] = true;
    aliveCount = N;
    fx = left + u * 0.06;
    fy = host.h * 0.2 + Math.min(wave - 1, 5) * u * 0.022;
    dir = 1; dropLeft = 0; animT = 0; frame = 0;
    for (let i = 0; i < MAXT; i++) ton[i] = false;
    for (let i = 0; i < MAXB; i++) bon[i] = false;
    shootT = 2.0;
    waveTimer = 0;
    bannerT = 1.6;
    waveLabel = "WAVE " + wave;
    // Korallen
    const span = right - left;
    for (let b = 0; b < NBUNK; b++) {
      bunkX[b] = left + span * (b + 0.5) / NBUNK - CW * cs / 2;
      for (let r = 0; r < CH; r++) for (let c = 0; c < CW; c++) {
        const k = b * CELLS + r * CW + c;
        cell[k] = coralMask[r][c] === 'X';
        const pick = host.rnd.nextInt(10);
        cellCol[k] = CORAL[pick < 4 ? 0 : pick < 7 ? 1 : pick < 9 ? 2 : 3];
      }
    }
  }

  // ---------------------------------------------------------------- Hilfen
  const ex = (i) => fx + (i % COLS) * sx;
  const ey = (i) => fy + Math.trunc(i / COLS) * sy;
  const typeOf = (i) => { const r = Math.trunc(i / COLS); return r === 0 ? 0 : r <= 2 ? 1 : 2; };
  const halfH = (t) => t === 0 ? ps * 3.5 : ps * 3;

  const points = (t) => (t === 0 ? 30 : t === 1 ? 20 : 10) * (1 + Math.trunc((wave - 1) / 2));

  // Zerstört Korallenzelle an Punkt (x,y); radius in Zellen. Liefert true bei Treffer.
  function hitCoral(x, y, radius) {
    if (y < bunkY || y >= bunkY + CH * cs) return false;
    const r = Math.trunc((y - bunkY) / cs);
    for (let b = 0; b < NBUNK; b++) {
      const lx = x - bunkX[b];
      if (lx < 0 || lx >= CW * cs) continue;
      const c2 = Math.trunc(lx / cs);
      const k = b * CELLS + r * CW + c2;
      if (!cell[k]) return false;
      for (let rr = Math.max(0, r - radius); rr <= Math.min(CH - 1, r + radius); rr++)
        for (let cc = Math.max(0, c2 - radius); cc <= Math.min(CW - 1, c2 + radius); cc++) {
          const kk = b * CELLS + rr * CW + cc;
          if (Math.abs(rr - r) + Math.abs(cc - c2) <= radius && (rr === r && cc === c2 || host.rnd.nextFloat() < 0.7)) cell[kk] = false;
        }
      return true;
    }
    return false;
  }

  function clearCoralRect(l, t, r, b) {
    if (b < bunkY || t > bunkY + CH * cs) return;
    const r0 = Math.max(0, Math.trunc((t - bunkY) / cs)), r1 = Math.min(CH - 1, Math.trunc((b - bunkY) / cs));
    for (let bk = 0; bk < NBUNK; bk++) {
      const c0 = Math.trunc((l - bunkX[bk]) / cs), c1 = Math.trunc((r - bunkX[bk]) / cs);
      if (r - bunkX[bk] < 0 || c0 >= CW) continue;
      for (let rr = r0; rr <= r1; rr++) for (let cc = Math.max(0, c0); cc <= Math.min(CW - 1, c1); cc++) cell[bk * CELLS + rr * CW + cc] = false;
    }
  }

  function fire() {
    for (let i = 0; i < MAXT; i++) if (!ton[i]) {
      ton[i] = true; tx[i] = subX; ty[i] = subY - u * 0.045;
      fireCd = Math.max(0.3, 0.46 - (wave - 1) * 0.02);
      host.sfx(0);
      return;
    }
  }

  function die(x, y) {
    over = true;
    host.burst(x, y, "#2ee6c8", 48);
    host.burst(x, y, "#ffffff", 24);
    host.shake(1);
    host.sfx(6);
    host.gameOver();
  }

  // ---------------------------------------------------------------- Update
  function update(dt) {
    if (over) return;
    const t = host.time;

    // Deko-Blasen
    for (let i = 0; i < MAXD; i++) {
      dy[i] -= dv[i] * dt;
      if (dy[i] < host.h * 0.05) { dy[i] = host.h * 1.02; dx[i] = host.rnd.nextFloat() * host.w; }
    }
    for (let i = 0; i < MAXTR; i++) if (trL[i] > 0) { trL[i] -= dt; trY[i] -= u * 0.05 * dt; }

    // U-Boot
    const maxV = u * 2.4 * dt;
    const d = clamp(targetX - subX, -maxV, maxV);
    subX = clamp(subX + d, left + u * 0.02, right - u * 0.02);
    if (invul > 0) invul -= dt;
    fireCd -= dt;
    if (fireCd <= 0 && waveTimer <= 0) fire();
    if (bannerT > 0) bannerT -= dt;

    // Torpedos
    trT -= dt;
    const spawnTrail = trT <= 0;
    if (spawnTrail) trT = 0.035;
    for (let i = 0; i < MAXT; i++) if (ton[i]) {
      ty[i] -= u * 1.35 * dt;
      if (spawnTrail) {
        trX[trIdx] = tx[i] + (host.rnd.nextFloat() - 0.5) * u * 0.012; trY[trIdx] = ty[i] + u * 0.03; trL[trIdx] = 0.45;
        trIdx = (trIdx + 1) % MAXTR;
      }
      if (ty[i] < host.h * 0.11) { ton[i] = false; continue; }
      if (hitCoral(tx[i], ty[i], 1)) { ton[i] = false; host.sfx(7); host.burst(tx[i], ty[i], ACCENT2, 6); continue; }
      // Blasen abschießen
      let hit = false;
      for (let j = 0; j < MAXB; j++) if (bon[j] && Math.abs(bx[j] - tx[i]) < bubbleR * 1.4 && Math.abs(by[j] - ty[i]) < bubbleR * 1.6) {
        bon[j] = false; ton[i] = false; hit = true;
        host.addScore(5); host.sfx(4); host.burst(bx[j], by[j], "#bff6ff", 8);
        break;
      }
      if (hit) continue;
      // Manta
      if (mOn && Math.abs(mx - tx[i]) < ps * 8.5 && Math.abs(my - ty[i]) < ps * 4.5) {
        ton[i] = false; mOn = false;
        const n = host.rnd.nextInt(4);
        const v = (n === 0 ? 50 : n === 1 ? 100 : n === 2 ? 150 : 300) * (1 + Math.trunc((wave - 1) / 2));
        host.addScore(v); host.sfx(5); host.shake(0.3);
        host.burst(mx, my, "#5ab0ff", 36);
        host.popup(mx, my, "+" + v, "#5ab0ff");
        continue;
      }
      // Formation
      if (waveTimer <= 0) for (let e = 0; e < N; e++) if (alive[e]) {
        const tp = typeOf(e);
        if (Math.abs(ex(e) - tx[i]) < ps * 4 && Math.abs(ey(e) - ty[i]) < halfH(tp) + u * 0.01) {
          alive[e] = false; aliveCount--; ton[i] = false;
          const p = points(tp);
          host.addScore(p); host.sfx(1);
          host.burst(ex(e), ey(e), typeColor[tp], 18);
          host.popup(ex(e), ey(e), "+" + p, typeColor[tp]);
          break;
        }
      }
    }

    // Welle beendet?
    if (waveTimer > 0) {
      waveTimer -= dt;
      if (waveTimer <= 0) { wave++; spawnWave(); }
    } else if (aliveCount <= 0) {
      const bonus = 100 * wave;
      host.addScore(bonus); host.sfx(3);
      host.popup(host.w * 0.5, host.h * 0.45, "WAVE CLEAR +" + bonus, ACCENT);
      waveTimer = 1.4;
      for (let j = 0; j < MAXB; j++) bon[j] = false;
    } else {
      updateFormation(dt);
      if (over) return;
    }

    // Manta
    mTimer -= dt;
    if (!mOn && mTimer <= 0 && waveTimer <= 0) {
      mOn = true; mDir = host.rnd.nextBoolean() ? 1 : -1;
      mx = mDir > 0 ? -u * 0.1 : host.w + u * 0.1;
      my = host.h * 0.155;
      mTimer = 14 + host.rnd.nextFloat() * 10;
    }
    if (mOn) {
      mx += mDir * u * 0.38 * dt;
      my = host.h * 0.155 + Math.sin(t * 3) * u * 0.008;
      if (mx < -u * 0.15 || mx > host.w + u * 0.15) mOn = false;
    }

    // Feindliche Blasen
    const bv = u * (0.30 + Math.min(wave - 1, 8) * 0.03);
    for (let j = 0; j < MAXB; j++) if (bon[j]) {
      by[j] += bv * dt;
      bph[j] += dt * 5;
      bx[j] += Math.sin(bph[j]) * u * 0.08 * dt;
      if (by[j] > host.h * 0.95) { bon[j] = false; host.burst(bx[j], host.h * 0.94, "#bff6ff", 4); continue; }
      if (hitCoral(bx[j], by[j] + bubbleR, 1)) { bon[j] = false; host.sfx(7); host.burst(bx[j], by[j], ACCENT2, 6); continue; }
      if (invul <= 0 && Math.abs(bx[j] - subX) < u * 0.075 && Math.abs(by[j] - subY) < u * 0.03 + bubbleR) {
        bon[j] = false;
        lives--;
        host.shake(0.7); host.sfx(2);
        host.burst(subX, subY, "#2ee6c8", 30);
        if (lives <= 0) { die(subX, subY); return; }
        invul = 1.8;
        for (let k = 0; k < MAXB; k++) bon[k] = false;
        shootT = Math.max(shootT, 1.2);
        break;
      }
    }
  }

  function updateFormation(dt) {
    const killed = 1 - aliveCount / N;
    const speedMul = 1 + 3 * killed * killed + (aliveCount === 1 ? 1.5 : 0);
    const sp = u * (0.11 + Math.min(wave - 1, 10) * 0.022) * speedMul;

    // Grenzen der lebenden Spalten
    let minC = COLS, maxC = -1, maxR = -1;
    for (let e = 0; e < N; e++) if (alive[e]) {
      const c2 = e % COLS, r = Math.trunc(e / COLS);
      if (c2 < minC) minC = c2;
      if (c2 > maxC) maxC = c2;
      if (r > maxR) maxR = r;
    }
    if (dropLeft > 0) {
      const step = Math.min(dropLeft, u * 0.35 * dt);
      fy += step; dropLeft -= step;
    } else {
      fx += dir * sp * dt;
      const lx = fx + minC * sx - ps * 4;
      const rx = fx + maxC * sx + ps * 4;
      if (dir > 0 && rx > right) { fx -= rx - right; dir = -1; dropLeft = sy * 0.45; }
      else if (dir < 0 && lx < left) { fx += left - lx; dir = 1; dropLeft = sy * 0.45; }
    }
    animT += dt * speedMul;
    if (animT > 0.45) { animT = 0; frame = 1 - frame; }

    // Korallen zerdrücken, Boden erreicht?
    const bottom = fy + maxR * sy + ps * 3.5;
    if (bottom > bunkY) {
      for (let e = 0; e < N; e++) if (alive[e]) {
        const x = ex(e), y = ey(e);
        clearCoralRect(x - ps * 4, y - ps * 3.5, x + ps * 4, y + ps * 3.5);
      }
    }
    if (bottom > subY - u * 0.035) {
      host.popup(host.w * 0.5, host.h * 0.5, "OVERRUN!", ACCENT2);
      die(subX, subY);
      return;
    }

    // Schießen
    shootT -= dt;
    if (shootT <= 0) {
      shootT = Math.max(0.28, 1.25 - (wave - 1) * 0.1 - killed * 0.45) * (0.7 + host.rnd.nextFloat() * 0.6);
      for (let tries = 0; tries < 10; tries++) {
        const c2 = host.rnd.nextInt(COLS);
        let shooter = -1;
        for (let r = ROWS - 1; r >= 0; r--) if (alive[r * COLS + c2]) { shooter = r * COLS + c2; break; }
        if (shooter >= 0) {
          for (let j = 0; j < MAXB; j++) if (!bon[j]) {
            bon[j] = true; bx[j] = ex(shooter); by[j] = ey(shooter) + ps * 4; bph[j] = host.rnd.nextFloat() * 6;
            break;
          }
          break;
        }
      }
    }
  }

  // ---------------------------------------------------------------- Render
  function fillLayer(c, p) {
    if (!p.length) return;
    c.beginPath();
    for (let i = 0; i < p.length; i += 4) c.rect(p[i], p[i + 1], p[i + 2], p[i + 3]);
    c.fill();
  }

  function drawSprite(c, idx, x, y, mirror, alpha) {
    c.save();
    c.translate(x, y);
    if (mirror) c.scale(-1, 1);
    c.globalAlpha = alpha;
    const cols = spCol[idx];
    for (let l = 0; l < 3; l++) {
      c.fillStyle = cols[l];
      fillLayer(c, spPaths[idx][l]);
    }
    c.restore();
  }

  function render(c) {
    const w = host.w, h = host.h, t = host.time;
    c.globalAlpha = 1;
    // Hintergrund: gepixelte Farbbänder
    const bh = h / bandCol.length;
    for (let i = 0; i < bandCol.length; i++) {
      c.fillStyle = bandCol[i];
      c.fillRect(0, i * bh, w, bh + 1);
    }
    // Lichtstrahlen
    c.fillStyle = "#bff6ff";
    for (let i = 0; i < 5; i++) {
      const x0 = w * (0.08 + i * 0.2) + Math.sin(t * 0.3 + i * 1.7) * u * 0.06;
      const wd = u * (0.05 + (i % 3) * 0.025);
      const lean = u * 0.35;
      c.beginPath();
      c.moveTo(x0, 0);
      c.lineTo(x0 + wd, 0);
      c.lineTo(x0 + wd * 3 + lean, h * 0.95);
      c.lineTo(x0 + lean, h * 0.95);
      c.closePath();
      c.globalAlpha = clamp(Math.trunc(14 + 10 * Math.sin(t * 0.8 + i * 2.1)), 2, 40) / 255;
      c.fill();
    }
    c.globalAlpha = 1;
    // Deko-Blasen
    c.fillStyle = "rgba(191,246,255,0.333)";
    for (let i = 0; i < MAXD; i++) {
      const s = ds[i], x = dx[i] + Math.sin(t * 1.3 + i) * u * 0.01;
      c.fillRect(x - s, dy[i] - s, 2 * s, 2 * s);
    }
    // Seegras
    const wp = u * 0.014;
    for (let i = 0; i < 7; i++) {
      c.fillStyle = i % 2 === 0 ? "#1e7a4e" : "#2fa36a";
      for (let s = 0; s < weedH[i]; s++) {
        const ox = Math.sin(t * 1.4 + i + s * 0.45) * s * wp * 0.25;
        c.fillRect(weedX[i] + ox, h * 0.95 - (s + 1) * wp, wp, wp);
      }
    }
    // Sand
    c.fillStyle = "#2c2a4a";
    c.fillRect(0, h * 0.945, w, h - h * 0.945);
    c.fillStyle = "#4a3f66";
    for (let i = 0; i < 60; i++) c.fillRect(sandX[i], sandY[i], wp * 0.6, wp * 0.6);

    // Korallen
    for (let b = 0; b < NBUNK; b++) for (let r = 0; r < CH; r++) for (let c2 = 0; c2 < CW; c2++) {
      const k = b * CELLS + r * CW + c2;
      if (!cell[k]) continue;
      c.fillStyle = cellCol[k];
      c.fillRect(bunkX[b] + c2 * cs, bunkY + r * cs, cs + 0.5, cs + 0.5);
    }

    // Torpedo-Spur
    c.fillStyle = "#bff6ff";
    for (let i = 0; i < MAXTR; i++) if (trL[i] > 0) {
      c.globalAlpha = Math.min(255, Math.trunc(trL[i] / 0.45 * 160)) / 255;
      const s = u * 0.005;
      c.fillRect(trX[i] - s, trY[i] - s, 2 * s, 2 * s);
    }
    c.globalAlpha = 1;
    // Torpedos
    for (let i = 0; i < MAXT; i++) if (ton[i]) {
      const tw = u * 0.008;
      c.fillStyle = "#dde7ee";
      c.fillRect(tx[i] - tw, ty[i] - u * 0.02, 2 * tw, u * 0.045);
      c.fillStyle = "#ffe04a";
      c.fillRect(tx[i] - tw, ty[i] - u * 0.03, 2 * tw, u * 0.012);
    }

    // Formation
    if (waveTimer <= 0) {
      const mirrorFish = dir > 0;
      for (let e = 0; e < N; e++) if (alive[e]) {
        const tp = typeOf(e);
        const bob = Math.sin(t * 3 + (e % COLS) * 0.6) * ps * 0.5;
        drawSprite(c, tp * 2 + frame, ex(e), ey(e) + bob, tp === 1 && mirrorFish, 1);
      }
    }
    // Manta
    if (mOn) drawSprite(c, 7, mx, my, mDir < 0, 1);

    // Feindliche Blasen (pixelige Ringe)
    const r = bubbleR;
    for (let j = 0; j < MAXB; j++) if (bon[j]) {
      const x = bx[j], y = by[j];
      c.fillStyle = "#bff6ff";
      c.fillRect(x - r * 0.5, y - r, r, r * 0.5);
      c.fillRect(x - r * 0.5, y + r * 0.5, r, r * 0.5);
      c.fillRect(x - r, y - r * 0.5, r * 0.5, r);
      c.fillRect(x + r * 0.5, y - r * 0.5, r * 0.5, r);
      c.fillStyle = "rgba(79,216,255,0.4)";
      c.fillRect(x - r * 0.5, y - r * 0.5, r, r);
      c.fillStyle = "#ffffff";
      c.fillRect(x - r * 0.45, y - r * 0.45, r * 0.35, r * 0.35);
    }

    // U-Boot
    const blink = invul > 0 && Math.trunc(invul * 10) % 2 === 0;
    if (!over) {
      const bobY = subY + Math.sin(t * 2.5) * u * 0.004;
      drawSprite(c, 6, subX, bobY, false, blink ? 90 / 255 : 1);
      // Propeller
      c.fillStyle = "#ffe04a";
      const pr = Math.trunc(t * 14) % 2 === 0 ? u * 0.014 : u * 0.006;
      c.fillRect(subX + u * 0.08, bobY - pr, u * 0.01, 2 * pr);
    }

    // Leben
    for (let i = 0; i < lives; i++) {
      c.save(); c.translate(u * 0.06 + i * u * 0.075, h * 0.972); c.scale(0.4, 0.4);
      c.fillStyle = "#2ee6c8";
      fillLayer(c, spPaths[6][0]);
      c.restore();
    }

    // Wellen-Banner
    if (bannerT > 0) {
      c.globalAlpha = Math.trunc(Math.min(1, bannerT / 0.4) * 255) / 255;
      c.fillStyle = ACCENT;
      c.font = bannerFont;
      c.textAlign = "center";
      c.fillText(waveLabel, w * 0.5, h * 0.5);
      c.globalAlpha = 1;
    }
  }

  const game = {
    info: {
      id: 20, key: "pixelocean", title: "Pixel Ocean", inspiredBy: "Space Invaders (1978)",
      howToDe: "Ziehe das U-Boot nach links und rechts, es feuert von selbst. Tippen feuert sofort.",
      howToEn: "Drag the submarine left and right, it fires on its own. Tap to fire at once."
    },
    theme: { bg: "#04122a", panel: "rgba(10,42,74,0.8)", text: "#cff6ff", accent: ACCENT, accent2: ACCENT2, font: "bold monospace" },
    portrait: false,
    song: {
      bpm: 104, bpmMax: 150, root: 50, scale: Scales.DORIAN,
      progression: [0, 3, 0, 6, 0, 3, 5, 4],
      leadWave: Wave.TRI, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.HALF, bassStyle: BassStyle.OOMPAH,
      swing: 0.12, density: 0.5, leadOctave: 1, echo: 0.42, vibrato: 0.45, seed: 2020
    },
    sfx: [
      { wave: Wave.PULSE25, f0: 900, f1: 280, dur: 0.12, vol: 0.16, noise: 0.25 },                        // 0 Torpedo
      { wave: Wave.SINE, f0: 320, f1: 1300, dur: 0.09, vol: 0.26, arp: [0, 7, 12], crush: 0.3 },          // 1 Gegner platzt
      { wave: Wave.NOISE, f0: 900, f1: 70, dur: 0.6, vol: 0.36, crush: 0.6 },                             // 2 U-Boot getroffen
      { wave: Wave.TRI, f0: 523, f1: 523, dur: 0.55, vol: 0.28, arp: [0, 3, 7, 10, 14, 19], vibrato: 0.3 }, // 3 Welle geschafft
      { wave: Wave.SINE, f0: 1200, f1: 2400, dur: 0.05, vol: 0.14 },                                      // 4 Blase platzt
      { wave: Wave.TRI, f0: 440, f1: 440, dur: 0.45, vol: 0.3, arp: [0, 5, 7, 12, 17, 24] },              // 5 Manta erwischt
      { wave: Wave.TRI, f0: 420, f1: 55, dur: 1.1, vol: 0.34, vibrato: 0.6, crush: 0.3 },                 // 6 Spielende
      { wave: Wave.NOISE, f0: 400, f1: 120, dur: 0.12, vol: 0.14, crush: 0.4 }                            // 7 Koralle bröckelt
    ],
    host: null,
    reset, update, render,
    touchDown(id, x, y) {
      if (over) return;
      grabX = x; grabSub = subX; targetX = subX;
      if (fireCd < 0.2 && waveTimer <= 0) fire();
    },
    touchMove(id, x, y) {
      if (over) return;
      targetX = clamp(grabSub + (x - grabX) * 1.25, left + u * 0.02, right - u * 0.02);
    },
    touchUp(id, x, y) {},
    intensity() {
      const killed = 1 - aliveCount / N;
      return clamp((wave - 1) * 0.16 + killed * 0.35, 0, 1);
    },
    debug() {
      return { subX, subY, lives, wave, aliveCount, alive, fx, fy, sx, sy, cols: COLS, dir, waveTimer, bon, bx, by, mOn, mx, mDir, left, right, over };
    }
  };
  Arcade.register(game);
})();
