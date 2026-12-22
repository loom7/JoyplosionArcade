"use strict";
// Cakeworld – Port von games/CakeWorld.kt (Inspiriert von Fruit Ninja, 2010)
(function () {
  const PI = Math.PI, TAU = Math.PI * 2, RAD = Math.PI / 180, fr = Math.fround;

  // ---------------------------------------------------------------- Typen
  const T_CUP = 0, T_TORTE = 1, T_BERRY = 2, T_DONUT = 3, T_GOLD = 4, T_BOMB = 5;

  // ---------------------------------------------------------------- Farben
  const cCream = "#fff6e6", cBerry = "#e8304a", cBerryDark = "#b01e36", cLeaf = "#3dbb5c", cChoco = "#6b3a2a",
    cGold = "#ffc93c", cDough = "#e0a262", cBurnt = "#2b1b17";
  const frostCols = ["#ff8fc0", "#8fe3c8", "#c7a6ff", "#fff1b8"];
  const wrapCols = ["#6fd0e8", "#ffd45c", "#ff9fb8", "#b79cf2"];
  const torteCols = ["#ff9ec4", "#8a4b35", "#9ee6cf", "#ffe27a"];
  const icingCols = ["#ff6fae", "#7b4430", "#ffffff", "#9ad8ff"];
  const sprinkleCols = ["#ff3b6b", "#35c6f4", "#ffe14d", "#6be07a", "#b66bff", "#ffffff"];
  const sprX = [-0.45, 0.3, -0.1, 0.5, -0.3, 0.15, 0.42, -0.55];
  const sprY = [-0.2, -0.45, -0.6, -0.05, -0.42, -0.15, -0.3, -0.02];
  const sprA = [20, -40, 75, 10, -70, 45, -15, 60];
  const accent = "#ff4f9a", accent2 = "#2fb8a0";
  const cWrapLine = "rgba(0,0,0,0.2)", cShade = "rgba(0,0,0,0.133)";
  const cWhite40 = "rgba(255,255,255,0.4)", cWhite60 = "rgba(255,255,255,0.6)", cWhite33 = "rgba(255,255,255,0.333)";
  const cGoldGlow = "rgba(255,226,122,0.333)", cTrail = "rgba(255,111,174,0.533)", cWarn = "rgba(255,45,45,0.8)";

  // ---------------------------------------------------------------- Kuchen
  const N = 18;
  const cx = new Float32Array(N), cy = new Float32Array(N), cvx = new Float32Array(N), cvy = new Float32Array(N);
  const crot = new Float32Array(N), cvrot = new Float32Array(N), cr = new Float32Array(N), cage = new Float32Array(N);
  const ctype = new Int32Array(N), cvar = new Int32Array(N);
  const con = new Array(N).fill(false);

  // ---------------------------------------------------------------- Hälften
  const P = 40;
  const px = new Float32Array(P), py = new Float32Array(P), pvx = new Float32Array(P), pvy = new Float32Array(P);
  const prot = new Float32Array(P), pvrot = new Float32Array(P), pcut = new Float32Array(P), pcake = new Float32Array(P);
  const ptype = new Int32Array(P), pvar = new Int32Array(P), pside = new Int32Array(P);
  const pr = new Float32Array(P);
  const pon = new Array(P).fill(false);

  // ---------------------------------------------------------------- Sahne-Spritzer
  const S = 24;
  const sx = new Float32Array(S), sy = new Float32Array(S), sr = new Float32Array(S), slife = new Float32Array(S), sseed = new Float32Array(S);
  const scol = new Array(S).fill(cBurnt);
  const son = new Array(S).fill(false);
  let sNext = 0;

  // ---------------------------------------------------------------- Schnittspur
  const TN = 24;
  const tx = new Float32Array(TN), ty = new Float32Array(TN), tt = new Float64Array(TN);
  let tHead = 0, tCount = 0;

  // ---------------------------------------------------------------- Zustand
  let fingerId = -1, lastX = 0, lastY = 0, lastSwoosh = -1;
  let comboCount = 0, comboTimer = 0, comboX = 0, comboY = 0;
  let misses = 0, missFlash = 0;
  let dead = false, deathTimer = 0, overCalled = false;
  let bombFlash = 0, bombX = 0, bombY = 0;
  let elapsed = 0, waveTimer = 0, waveLeft = 0, staggerTimer = 0, waveBombs = 0;
  let g = 1, clock = 0;

  // Torten-Hügel (statisch): je Bogen Kontroll- und Endpunkt
  const hill1 = [], hill2 = [];
  // Verläufe (einmal je Canvas angelegt)
  let gradCtx = null, bgGrad = null, glowGrad = null;

  const coerce = (v, a, b) => (v < a ? a : v > b ? b : v);
  const diff = () => coerce(elapsed / 100, 0, 1);

  function reset() {
    const w = game.host.w, h = game.host.h, u = game.host.u;
    con.fill(false); pon.fill(false); son.fill(false);
    tCount = 0; tHead = 0; fingerId = -1; lastSwoosh = -1;
    comboCount = 0; comboTimer = 0; misses = 0; missFlash = 0;
    dead = false; deathTimer = 0; overCalled = false; bombFlash = 0;
    elapsed = 0; clock = 0;
    waveTimer = 1.3; waveLeft = 0; staggerTimer = 0; waveBombs = 0;
    g = u * 1.7;
    gradCtx = null;
    hill1.length = 0; hill2.length = 0;
    let x = 0;
    while (x < w) {
      const nx = x + u * 0.5;
      hill1.push(x + u * 0.25, h * (0.62 + 0.04 * Math.sin(x / u * 1.7)), nx, h * 0.72);
      x = nx;
    }
    x = 0;
    let k = 0;
    while (x < w) {
      const nx = x + u * 0.16;
      const drip = k % 3 === 0 ? h * 0.86 : h * 0.82;
      hill2.push(x + u * 0.08, drip, nx, h * 0.8);
      x = nx; k++;
    }
  }

  // ---------------------------------------------------------------- Logik
  function update(dt) {
    if (overCalled) return;
    const host = game.host, u = host.u, w = host.w, h = host.h;
    clock += dt;
    if (dead) {
      deathTimer -= dt;
      animate(dt * 0.35);
      bombFlash = Math.max(0, bombFlash - dt * 0.9);
      if (deathTimer <= 0) { overCalled = true; host.gameOver(); }
      return;
    }
    elapsed += dt;
    const speed = 1 + 0.4 * diff();
    const sdt = dt * speed;
    missFlash = Math.max(0, missFlash - dt * 2);

    // Wellen
    waveTimer -= dt;
    if (waveTimer <= 0 && waveLeft === 0) {
      const maxSize = Math.min(6, 1 + Math.trunc(elapsed / 14));
      waveLeft = 1 + host.rnd.nextInt(maxSize);
      waveBombs = 0;
      staggerTimer = 0;
      waveTimer = Math.max(0.75, 2.3 - elapsed * 0.018) + waveLeft * 0.12;
    }
    if (waveLeft > 0) {
      staggerTimer -= dt;
      if (staggerTimer <= 0) {
        spawnCake(waveLeft);
        waveLeft--;
        staggerTimer = host.rnd.nextFloat() < 0.35 ? 0.02 : 0.12 + host.rnd.nextFloat() * 0.18;
      }
    }

    // Kuchen bewegen
    for (let i = 0; i < N; i++) if (con[i]) {
      cvy[i] += g * sdt;
      cx[i] += cvx[i] * sdt; cy[i] += cvy[i] * sdt;
      crot[i] += cvrot[i] * sdt;
      cage[i] += dt;
      if (cvy[i] > 0 && cy[i] > h + cr[i] * 1.3) {
        con[i] = false;
        if (ctype[i] !== T_BOMB) {
          misses++; missFlash = 1;
          host.sfx(3); host.shake(0.35);
          host.popup(coerce(cx[i], u * 0.1, w * 0.88), h * 0.86, "✕", cBerry);
          if (misses >= 3) { die(false); return; }
        }
      }
    }
    animate(sdt);

    // Combo auswerten
    if (comboCount > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) finishCombo();
    }
  }

  function animate(sdt) {
    const h = game.host.h;
    for (let i = 0; i < P; i++) if (pon[i]) {
      pvy[i] += g * sdt;
      px[i] += pvx[i] * sdt; py[i] += pvy[i] * sdt;
      prot[i] += pvrot[i] * sdt;
      if (py[i] > h + pr[i] * 2) pon[i] = false;
    }
    for (let i = 0; i < S; i++) if (son[i]) {
      slife[i] -= sdt * 0.4;
      if (slife[i] <= 0) son[i] = false;
    }
  }

  function spawnCake(remaining) {
    let i = -1;
    for (let k = 0; k < N; k++) if (!con[k]) { i = k; break; }
    if (i < 0) return;
    const host = game.host, u = host.u, w = host.w, h = host.h, r = host.rnd;
    const bombChance = elapsed < 7 ? 0 : Math.min(0.3, 0.08 + elapsed * 0.0035);
    let t;
    if (r.nextFloat() < bombChance && waveBombs < 2 && !(remaining === 1 && waveBombs === 0 && waveLeft === 1 && elapsed < 15)) { waveBombs++; t = T_BOMB; }
    else if (elapsed > 10 && r.nextFloat() < 0.04) t = T_GOLD;
    else t = r.nextInt(4);
    ctype[i] = t; cvar[i] = r.nextInt(4);
    cr[i] = u * (t === T_TORTE ? 0.095 : t === T_BERRY ? 0.07 : t === T_GOLD ? 0.075 : t === T_BOMB ? 0.085 : 0.08);
    const x0 = w * (0.1 + r.nextFloat() * 0.68);
    const y0 = h + cr[i];
    const peak = h * (0.2 + r.nextFloat() * 0.28);
    const vy = -Math.sqrt(2 * g * (y0 - peak));
    const tUp = -vy / g;
    const target = x0 + (w * 0.45 - x0) * (0.25 + r.nextFloat() * 0.55);
    cx[i] = x0; cy[i] = y0;
    cvx[i] = (target - x0) / tUp; cvy[i] = vy;
    crot[i] = r.nextFloat() * 40 - 20;
    cvrot[i] = (r.nextBoolean() ? 1 : -1) * (25 + r.nextFloat() * 90);
    cage[i] = 0;
    con[i] = true;
    host.sfx(5);
  }

  function slice(i, dirX, dirY) {
    con[i] = false;
    const host = game.host, u = host.u;
    const t = ctype[i];
    if (t === T_BOMB) {
      bombX = cx[i]; bombY = cy[i];
      die(true);
      return;
    }
    const pts = t === T_GOLD ? 5 : 1;
    host.addScore(pts);
    const col = splatColor(t, cvar[i]);
    host.burst(cx[i], cy[i], col, 18);
    host.burst(cx[i], cy[i], sprinkleCols[(cvar[i] + t) % sprinkleCols.length], 10);
    if (t === T_GOLD) {
      host.sfx(6); host.popup(cx[i], cy[i] - cr[i], "+5", cGold); host.burst(cx[i], cy[i], cGold, 30);
    } else {
      host.sfx(1);
    }
    // Hälften
    const ang = Math.atan2(dirY, dirX) - PI / 2;
    const nx = Math.cos(ang), ny = Math.sin(ang);
    for (let s = 0; s < 2; s++) {
      let j = -1;
      for (let k = 0; k < P; k++) if (!pon[k]) { j = k; break; }
      if (j < 0) break;
      const side = s === 0 ? -1 : 1;
      px[j] = cx[i] + side * nx * cr[i] * 0.1; py[j] = cy[i] + side * ny * cr[i] * 0.1;
      pvx[j] = cvx[i] * 0.6 + side * nx * u * 0.32;
      pvy[j] = Math.min(cvy[i] * 0.4, 0) + side * ny * u * 0.32 - u * 0.12;
      prot[j] = 0;
      pvrot[j] = side * (120 + host.rnd.nextFloat() * 160);
      pcut[j] = ang * (180 / PI);
      pcake[j] = crot[i];
      ptype[j] = t; pvar[j] = cvar[i]; pside[j] = side; pr[j] = cr[i];
      pon[j] = true;
    }
    // Spritzer
    const k = sNext; sNext = (sNext + 1) % S;
    sx[k] = cx[i]; sy[k] = cy[i]; sr[k] = cr[i] * (0.9 + host.rnd.nextFloat() * 0.5);
    scol[k] = col; slife[k] = 1; sseed[k] = host.rnd.nextFloat() * 6.28; son[k] = true;
    // Combo
    comboCount++;
    comboTimer = 0.28;
    comboX = cx[i]; comboY = cy[i];
  }

  function finishCombo() {
    const host = game.host;
    if (comboCount >= 3) {
      const bonus = comboCount * 2;
      host.addScore(bonus);
      host.popup(comboX, comboY - host.u * 0.12, "COMBO ×" + comboCount + "  +" + bonus, accent);
      host.sfx(2);
      host.shake(0.25);
      host.burst(comboX, comboY, cGold, 30);
    } else if (comboCount === 2) {
      host.addScore(1);
      host.popup(comboX, comboY - host.u * 0.1, "DOUBLE +1", accent2);
    }
    comboCount = 0;
  }

  function die(bomb) {
    if (dead) return;
    const host = game.host;
    dead = true;
    if (comboCount > 0) comboCount = 0;
    if (bomb) {
      bombFlash = 1;
      host.sfx(4);
      host.shake(1);
      host.burst(bombX, bombY, "#3a3030", 40);
      host.burst(bombX, bombY, "#ff7a1a", 24);
      host.burst(bombX, bombY, "#8a8080", 30);
      deathTimer = 1.1;
    } else {
      host.sfx(7);
      host.shake(0.7);
      deathTimer = 0.8;
    }
  }

  // ---------------------------------------------------------------- Touch
  function touchDown(id, x, y) {
    if (fingerId !== -1 || dead) return;
    fingerId = id;
    lastX = x; lastY = y;
    tCount = 0;
    addTrail(x, y);
  }

  function touchMove(id, x, y) {
    if (id !== fingerId || dead || overCalled) return;
    const host = game.host, u = host.u;
    const dx = x - lastX, dy = y - lastY;
    const len = Math.hypot(dx, dy);
    if (len < u * 0.012) return;
    addTrail(x, y);
    if (len > u * 0.05 && clock - lastSwoosh > 0.22) { host.sfx(0); lastSwoosh = clock; }
    for (let i = 0; i < N; i++) if (con[i]) {
      // Abstand Punkt–Strecke
      const ex = cx[i] - lastX, ey = cy[i] - lastY;
      const tt0 = coerce((ex * dx + ey * dy) / (len * len), 0, 1);
      const qx = lastX + dx * tt0 - cx[i], qy = lastY + dy * tt0 - cy[i];
      const hit = ctype[i] === T_BOMB ? cr[i] * 0.8 : cr[i] * 1.05;
      if (qx * qx + qy * qy < hit * hit) {
        slice(i, dx, dy);
        if (dead) return;
      }
    }
    lastX = x; lastY = y;
  }

  function touchUp(id) {
    if (id !== fingerId) return;
    fingerId = -1;
    if (comboCount > 0) comboTimer = Math.min(comboTimer, 0.05);
  }

  function addTrail(x, y) {
    tx[tHead] = x; ty[tHead] = y; tt[tHead] = clock;
    tHead = (tHead + 1) % TN;
    if (tCount < TN) tCount++;
  }

  // ---------------------------------------------------------------- Zeichenhilfen
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ovalPath(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, TAU); }
  function oval(c, l, t, r, b) { ovalPath(c, l, t, r, b); c.fill(); }
  function roundRect(c, l, t, r, b, rad) {
    const q = Math.min(rad, (r - l) / 2, (b - t) / 2);
    c.beginPath();
    c.moveTo(l + q, t);
    c.arcTo(r, t, r, b, q); c.arcTo(r, b, l, b, q); c.arcTo(l, b, l, t, q); c.arcTo(l, t, r, t, q);
    c.closePath(); c.fill();
  }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }

  // ---------------------------------------------------------------- Zeichnen
  function render(c) {
    const host = game.host, w = host.w, h = host.h, u = host.u;
    if (gradCtx !== c) {
      gradCtx = c;
      bgGrad = c.createLinearGradient(0, 0, 0, h);
      bgGrad.addColorStop(0, "#ffd3e6"); bgGrad.addColorStop(0.5, "#ffe6f0"); bgGrad.addColorStop(1, "#fff5dd");
      glowGrad = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      glowGrad.addColorStop(0, "rgba(255,32,32,0.533)"); glowGrad.addColorStop(1, "rgba(255,32,32,0)");
    }
    c.save();
    c.lineCap = "round"; c.lineJoin = "round";
    c.fillStyle = bgGrad; c.fillRect(0, 0, w, h);

    // Polka-Punkte, langsam treibend
    c.fillStyle = cWhite33;
    const step = u * 0.16;
    const off = (clock * u * 0.03) % step;
    let row = 0;
    let yy = -step + off;
    while (yy < h * 0.75) {
      let xx = row % 2 === 0 ? 0 : step * 0.5;
      while (xx < w + step) {
        circle(c, xx, yy, u * 0.022);
        xx += step;
      }
      yy += step; row++;
    }

    // Torten-Hügel
    c.fillStyle = "#ffb8d2";
    drawHill(c, hill1, h * 0.72);
    c.fillStyle = "#fff1f6";
    c.save(); c.translate(0, -h * 0.04); drawHill(c, hill2, h * 0.8); c.restore();
    c.fillStyle = "#f79ac0";
    c.fillRect(0, h * 0.84, w, h - h * 0.84);
    // Streusel auf dem Hügel (deterministisch, Float-Rechnung wie im Original)
    for (let k = 0; k < 60; k++) {
      const sxk = fr(fr(fr(k * fr(97.13)) % 1) + fr(k * fr(0.0173))) % 1 * w;
      const syk = h * (0.86 + (fr(k * fr(37.7)) % 1) * 0.12);
      c.fillStyle = sprinkleCols[k % sprinkleCols.length];
      c.save(); c.translate(sxk, syk); c.rotate(k * 47 * RAD);
      roundRect(c, -u * 0.012, -u * 0.004, u * 0.012, u * 0.004, u * 0.004);
      c.restore();
    }

    // Sahne-Spritzer am Hintergrund
    for (let i = 0; i < S; i++) if (son[i]) {
      c.globalAlpha = Math.trunc(coerce(slife[i], 0, 1) * 200) / 255;
      c.fillStyle = scol[i];
      const r = sr[i] * (1.1 - 0.1 * slife[i]);
      circle(c, sx[i], sy[i], r * 0.6);
      for (let k = 0; k < 7; k++) {
        const an = sseed[i] + k * 0.9;
        const d = r * (0.6 + 0.35 * Math.sin(sseed[i] * 3 + k * 1.7));
        const rr = r * (0.18 + 0.12 * Math.cos(sseed[i] * 2 + k));
        circle(c, sx[i] + Math.cos(an) * d, sy[i] + Math.sin(an) * d, rr);
        circle(c, sx[i] + Math.cos(an) * d * 1.45, sy[i] + Math.sin(an) * d * 1.45 + r * 0.1 * (1 - slife[i]), rr * 0.45);
      }
    }
    c.globalAlpha = 1;

    // Hälften
    for (let i = 0; i < P; i++) if (pon[i]) {
      const r = pr[i];
      c.save();
      c.translate(px[i], py[i]);
      c.rotate((pcut[i] + prot[i]) * RAD);
      c.save();
      c.beginPath();
      if (pside[i] < 0) c.rect(-r * 1.6, -r * 1.6, r * 1.6, r * 3.2); else c.rect(0, -r * 1.6, r * 1.6, r * 3.2);
      c.clip();
      c.rotate((pcake[i] - pcut[i]) * RAD);
      drawCake(c, ptype[i], pvar[i], r, 0);
      c.restore();
      c.strokeStyle = cutColor(ptype[i], pvar[i]); c.lineWidth = r * 0.14;
      line(c, pside[i] * r * 0.05, -r * 0.45, pside[i] * r * 0.05, r * 0.45);
      c.restore();
    }

    // Kuchen
    for (let i = 0; i < N; i++) if (con[i]) {
      c.save();
      c.translate(cx[i], cy[i]);
      if (ctype[i] === T_BOMB) {
        const pulse = 1.6 + 0.25 * Math.sin(clock * 10);
        c.save(); c.scale(cr[i] * pulse, cr[i] * pulse);
        c.fillStyle = glowGrad; circle(c, 0, 0, 1); c.restore();
      } else if (ctype[i] === T_GOLD) {
        c.fillStyle = cGoldGlow;
        circle(c, 0, 0, cr[i] * (1.5 + 0.15 * Math.sin(clock * 8)));
      }
      c.rotate(crot[i] * RAD);
      drawCake(c, ctype[i], cvar[i], cr[i], cage[i]);
      c.restore();
    }

    // Schnittspur
    if (tCount > 1) {
      let prevIdx = (tHead - 1 + TN) % TN;
      for (let k = 1; k < tCount; k++) {
        const idx = (tHead - 1 - k + TN * 2) % TN;
        const age = clock - tt[prevIdx];
        if (age > 0.2) break;
        const f = 1 - age / 0.2;
        const taper = 1 - k / tCount;
        c.strokeStyle = cTrail;
        c.lineWidth = u * 0.03 * f * taper + 1;
        line(c, tx[idx], ty[idx], tx[prevIdx], ty[prevIdx]);
        c.strokeStyle = "#ffffff";
        c.lineWidth = u * 0.012 * f * taper + 1;
        line(c, tx[idx], ty[idx], tx[prevIdx], ty[prevIdx]);
        prevIdx = idx;
      }
    }

    // Leben: drei Cupcake-Symbole oben links
    for (let k = 0; k < 3; k++) {
      const ix = u * 0.09 + k * u * 0.1;
      const iy = h * 0.065;
      c.save(); c.translate(ix, iy);
      if (k < misses) {
        drawCake(c, T_CUP, 0, u * 0.032, 0);
        c.strokeStyle = cBerry; c.lineWidth = u * 0.012;
        const q = u * 0.035;
        line(c, -q, -q, q, q); line(c, -q, q, q, -q);
      } else {
        const bob = Math.sin(clock * 4 + k) * u * 0.004;
        c.translate(0, bob);
        drawCake(c, T_CUP, k + 1, u * 0.032, 0);
      }
      c.restore();
    }

    // Fehler-Blitz
    if (missFlash > 0) {
      c.globalAlpha = Math.trunc(missFlash * 70) / 255;
      c.fillStyle = cBerry;
      c.fillRect(0, h * 0.9, w, h - h * 0.9);
      c.globalAlpha = 1;
    }
    // Rauchbombe
    if (bombFlash > 0) {
      c.globalAlpha = coerce(Math.trunc(bombFlash * 230), 0, 255) / 255;
      c.fillStyle = "#fff8f0";
      c.fillRect(0, 0, w, h);
      const sm = 1 - bombFlash;
      c.globalAlpha = Math.trunc(Math.min(1, sm * 1.5) * 150) / 255;
      c.fillStyle = "#3a3030";
      for (let k = 0; k < 9; k++) {
        const an = k * 0.7;
        const d = u * (0.05 + sm * 0.35) * (1 + (k % 3) * 0.3);
        circle(c, bombX + Math.cos(an) * d, bombY + Math.sin(an) * d - sm * u * 0.1, u * (0.06 + sm * 0.12));
      }
      c.globalAlpha = 1;
    }
    c.restore();
  }

  function drawHill(c, pts, baseY) {
    const w = game.host.w, h = game.host.h;
    c.beginPath();
    c.moveTo(0, h);
    c.lineTo(0, baseY);
    for (let i = 0; i < pts.length; i += 4) c.quadraticCurveTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]);
    c.lineTo(w, h); c.closePath(); c.fill();
  }

  function splatColor(t, v) {
    switch (t) {
      case T_CUP: return frostCols[v];
      case T_TORTE: return v === 1 ? cChoco : cCream;
      case T_BERRY: return cBerry;
      case T_DONUT: return icingCols[v];
      case T_GOLD: return cGold;
      default: return cBurnt;
    }
  }

  function cutColor(t) {
    switch (t) {
      case T_CUP: return "#f2c98e";
      case T_TORTE: return cCream;
      case T_BERRY: return "#ff9aa8";
      case T_DONUT: return "#f6d3a0";
      case T_GOLD: return "#fff3b0";
      default: return "#ff6a1a";
    }
  }

  /** Zeichnet einen Kuchen am Ursprung mit Radius r. */
  function drawCake(c, t, v, r, age) {
    switch (t) {
      case T_CUP: drawCupcake(c, frostCols[v & 3], wrapCols[v & 3], r, false); break;
      case T_GOLD: drawCupcake(c, "#fff0a8", cGold, r, true); break;
      case T_TORTE: drawTorte(c, v, r); break;
      case T_BERRY: drawBerry(c, r); break;
      case T_DONUT: drawDonut(c, v, r); break;
      default: drawBomb(c, r, age);
    }
  }

  function drawCupcake(c, frost, wrap, r, gold) {
    // Förmchen
    c.beginPath();
    c.moveTo(-r * 0.72, r * 0.05); c.lineTo(r * 0.72, r * 0.05);
    c.lineTo(r * 0.52, r * 0.9); c.lineTo(-r * 0.52, r * 0.9); c.closePath();
    c.fillStyle = wrap; c.fill();
    c.strokeStyle = cWrapLine; c.lineWidth = r * 0.07;
    for (let k = -2; k <= 2; k++) line(c, k * r * 0.26, r * 0.12, k * r * 0.19, r * 0.84);
    // Sahnehaube
    c.fillStyle = frost;
    oval(c, -r * 0.86, -r * 0.22, r * 0.86, r * 0.24);
    oval(c, -r * 0.66, -r * 0.55, r * 0.66, -r * 0.05);
    oval(c, -r * 0.42, -r * 0.85, r * 0.42, -r * 0.38);
    c.fillStyle = cWhite40;
    oval(c, -r * 0.55, -r * 0.48, -r * 0.1, -r * 0.3);
    oval(c, -r * 0.7, -r * 0.12, -r * 0.15, r * 0.06);
    // Streusel
    for (let i = 0; i < 6; i++) {
      c.fillStyle = gold ? "#ffffff" : sprinkleCols[i];
      c.save(); c.translate(sprX[i] * r, sprY[i] * r + r * 0.05); c.rotate(sprA[i] * RAD);
      roundRect(c, -r * 0.1, -r * 0.035, r * 0.1, r * 0.035, r * 0.035);
      c.restore();
    }
    // Kirsche
    c.strokeStyle = cLeaf; c.lineWidth = r * 0.06;
    line(c, r * 0.05, -r * 0.95, r * 0.2, -r * 1.2);
    c.fillStyle = gold ? cGold : cBerry;
    circle(c, r * 0.03, -r * 0.92, r * 0.17);
    c.fillStyle = cWhite60;
    circle(c, -r * 0.03, -r * 0.98, r * 0.05);
    if (gold) {
      // Glitzerstern
      c.strokeStyle = "#ffffff"; c.lineWidth = r * 0.05;
      line(c, r * 0.6, -r * 0.9, r * 0.6, -r * 0.5);
      line(c, r * 0.4, -r * 0.7, r * 0.8, -r * 0.7);
    }
  }

  function drawTorte(c, v, r) {
    const body = torteCols[v & 3];
    const top = v === 1 ? "#5a2e20" : cCream;
    // Boden-Ellipse + Körper
    c.fillStyle = body;
    oval(c, -r * 0.9, r * 0.42, r * 0.9, r * 0.78);
    c.fillRect(-r * 0.9, -r * 0.3, r * 1.8, r * 0.9);
    // Sahneschicht
    c.fillStyle = v === 1 ? cCream : "#ffffff";
    c.fillRect(-r * 0.9, r * 0.1, r * 1.8, r * 0.12);
    c.fillStyle = cShade;
    c.fillRect(r * 0.45, -r * 0.3, r * 0.45, r * 0.9);
    // Oberseite
    c.fillStyle = top;
    oval(c, -r * 0.9, -r * 0.5, r * 0.9, -r * 0.1);
    // Glasur-Tropfen
    for (let i = 0; i < 5; i++) {
      const dx = -r * 0.72 + i * r * 0.36;
      const len = r * (0.12 + 0.1 * ((i * 3) % 4) / 3);
      roundRect(c, dx - r * 0.07, -r * 0.32, dx + r * 0.07, -r * 0.2 + len, r * 0.07);
    }
    // Erdbeeren oben
    for (let i = 0; i < 3; i++) {
      const bx = -r * 0.45 + i * r * 0.45;
      c.fillStyle = cBerry;
      circle(c, bx, -r * 0.45, r * 0.13);
      c.fillStyle = cLeaf;
      circle(c, bx, -r * 0.57, r * 0.05);
    }
  }

  function berryPath(c, r) {
    c.beginPath();
    c.moveTo(0, r * 0.95);
    c.bezierCurveTo(-r * 0.95, r * 0.3, -r * 0.9, -r * 0.7, 0, -r * 0.6);
    c.bezierCurveTo(r * 0.9, -r * 0.7, r * 0.95, r * 0.3, 0, r * 0.95);
    c.closePath();
  }

  function drawBerry(c, r) {
    c.fillStyle = cBerry; berryPath(c, r); c.fill();
    c.fillStyle = cBerryDark;
    c.save(); c.translate(r * 0.2, r * 0.1); c.scale(0.55, 0.75); berryPath(c, r); c.fill(); c.restore();
    c.fillStyle = cBerry;
    c.save(); c.translate(-r * 0.12, -r * 0.05); c.scale(0.7, 0.8); berryPath(c, r); c.fill(); c.restore();
    c.fillStyle = "#ffe680";
    for (let i = 0; i < 8; i++) circle(c, sprX[i] * r * 0.9, (sprY[i] + 0.35) * r * 1.1, r * 0.045);
    c.fillStyle = cWhite40;
    oval(c, -r * 0.5, -r * 0.4, -r * 0.2, -r * 0.05);
    // Blätter
    c.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = -PI / 2 + (i - 2) * 0.55;
      c.moveTo(-r * 0.08, -r * 0.6);
      c.lineTo(Math.cos(a) * r * 0.5, -r * 0.62 + Math.sin(a) * r * 0.25 + r * 0.18);
      c.lineTo(r * 0.08, -r * 0.6);
      c.closePath();
    }
    c.fillStyle = cLeaf; c.fill();
    c.strokeStyle = cLeaf; c.lineWidth = r * 0.08;
    line(c, 0, -r * 0.65, r * 0.08, -r * 0.92);
  }

  function drawDonut(c, v, r) {
    c.beginPath();
    c.moveTo(r * 0.9, 0); c.arc(0, 0, r * 0.9, 0, TAU);
    c.moveTo(r * 0.3, 0); c.arc(0, 0, r * 0.3, 0, TAU);
    c.fillStyle = cDough; c.fill("evenodd");
    // gewellte Glasur
    c.beginPath();
    for (let i = 0; i <= 16; i++) {
      const a = i / 16 * 2 * PI;
      const rr = r * (0.74 + 0.06 * Math.sin(i * 2.3));
      if (i === 0) c.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    c.closePath();
    c.moveTo(r * 0.38, 0); c.arc(0, 0, r * 0.38, 0, TAU);
    c.fillStyle = icingCols[v & 3]; c.fill("evenodd");
    c.fillStyle = cWhite33;
    oval(c, -r * 0.6, -r * 0.62, -r * 0.05, -r * 0.42);
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + 0.3;
      const d = r * (0.52 + (i % 2) * 0.1);
      c.fillStyle = sprinkleCols[(i + v) % sprinkleCols.length];
      c.save(); c.translate(Math.cos(a) * d, Math.sin(a) * d); c.rotate(sprA[i] * RAD);
      roundRect(c, -r * 0.09, -r * 0.03, r * 0.09, r * 0.03, r * 0.03);
      c.restore();
    }
  }

  function drawBomb(c, r, age) {
    // Rauchwolken
    const base = c.globalAlpha;
    c.fillStyle = "#707070";
    for (let i = 0; i < 3; i++) {
      const ph = (age * 0.9 + i / 3) % 1;
      c.globalAlpha = Math.trunc((1 - ph) * 120) / 255;
      circle(c, r * (0.45 + 0.15 * Math.sin(i + age * 3)), -r * (0.95 + ph * 0.8), r * (0.12 + ph * 0.25));
    }
    c.globalAlpha = base;
    // verbrannter Körper
    c.fillStyle = "#1a100d";
    oval(c, -r * 0.85, r * 0.4, r * 0.85, r * 0.75);
    c.fillStyle = cBurnt;
    c.fillRect(-r * 0.85, -r * 0.3, r * 1.7, r * 0.88);
    c.fillStyle = "#3d2620";
    oval(c, -r * 0.85, -r * 0.5, r * 0.85, -r * 0.1);
    // glühende Risse
    const glow = 0.6 + 0.4 * Math.sin(age * 12);
    c.globalAlpha = Math.trunc(glow * 255) / 255;
    c.strokeStyle = "#ff5a10";
    c.lineWidth = r * 0.07;
    line(c, -r * 0.6, -r * 0.05, -r * 0.3, r * 0.25);
    line(c, -r * 0.3, r * 0.25, -r * 0.45, r * 0.5);
    line(c, r * 0.2, -r * 0.2, r * 0.45, r * 0.15);
    line(c, r * 0.45, r * 0.15, r * 0.3, r * 0.45);
    line(c, -r * 0.1, -r * 0.35, r * 0.15, -r * 0.25);
    c.globalAlpha = base;
    // Zündschnur
    c.strokeStyle = "#8a7a60"; c.lineWidth = r * 0.07;
    c.beginPath();
    c.moveTo(0, -r * 0.35);
    c.quadraticCurveTo(r * 0.05, -r * 0.75, r * 0.3, -r * 0.8);
    c.stroke();
    const fl = r * (0.12 + 0.06 * Math.sin(age * 30));
    c.fillStyle = "#ffd23c"; circle(c, r * 0.32, -r * 0.82, fl * 1.3);
    c.fillStyle = "#ff5a10"; circle(c, r * 0.32, -r * 0.82, fl * 0.7);
    // Warnrand
    c.strokeStyle = cWarn; c.lineWidth = r * 0.06;
    ovalPath(c, -r * 0.85, -r * 0.5, r * 0.85, -r * 0.1); c.stroke();
  }

  const game = {
    info: {
      id: 13, key: "cakeworld", title: "Cakeworld", inspiredBy: "Fruit Ninja (2010)",
      howToDe: "Wische über die fliegenden Kuchen – aber nie über verbrannte!",
      howToEn: "Swipe across the flying cakes – but never the burnt ones!"
    },
    theme: { bg: "#ffe3ee", panel: "rgba(255,244,248,0.902)", text: "#7a2e4a", accent: accent, accent2: accent2, font: "bold cursive" },
    portrait: false,
    song: {
      bpm: 152, bpmMax: 192, root: 60, scale: Scales.MAJOR,
      progression: [0, 4, 4, 0, 0, 3, 4, 0],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.SINE,
      drums: Drums.ROCK, bassStyle: BassStyle.OOMPAH,
      swing: 0, density: 0.7, leadOctave: 1, echo: 0.05, vibrato: 0.15, seed: 21
    },
    sfx: [
      { wave: Wave.NOISE, f0: 3200, f1: 900, dur: 0.14, vol: 0.16, noise: 1 },                                   // 0 Wisch
      { wave: Wave.SINE, f0: 900, f1: 260, dur: 0.16, vol: 0.3, noise: 0.35 },                                   // 1 Schnitt/Sahne
      { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.42, vol: 0.26, arp: [0, 4, 7, 12, 16, 19] },                // 2 Combo
      { wave: Wave.PULSE50, f0: 440, f1: 110, dur: 0.35, vol: 0.28, vibrato: 0.4 },                              // 3 Kuchen fällt
      { wave: Wave.NOISE, f0: 900, f1: 40, dur: 0.9, vol: 0.45, noise: 1, crush: 0.6 },                          // 4 Rauchbombe
      { wave: Wave.TRI, f0: 180, f1: 420, dur: 0.12, vol: 0.12 },                                                // 5 Abschuss
      { wave: Wave.SINE, f0: 1046, f1: 1046, dur: 0.5, vol: 0.28, arp: [0, 7, 12, 19, 24], vibrato: 0.3 },       // 6 Goldkuchen
      { wave: Wave.PULSE12, f0: 330, f1: 82, dur: 0.8, vol: 0.3, arp: [7, 4, 0, -5] }                            // 7 Ende
    ],
    host: null,
    reset, update, render, touchDown, touchMove, touchUp,
    intensity: () => diff(),
    // nur für Test-Bots
    debug: () => ({ N, con, cx, cy, cvx, cvy, cr, ctype, misses, dead, elapsed, T_BOMB, T_GOLD })
  };
  Arcade.register(game);
})();
