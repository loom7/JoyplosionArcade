"use strict";
// Spiel 0 – Shape Runner (Neon Metal): Endless Runner im Cyberpunk-Stil. Portierung von ShapeRunnerGame.kt.
(function () {
  const PI = Math.PI, TAU = Math.PI * 2;
  const WHITE = "#ffffff";
  const neonPink = "#ff2a6d", neonCyan = "#05d9e8", neonViolet = "#b026ff", neonYellow = "#f9f002";
  const palette = ["#ff2a6d", "#05d9e8", "#f9f002", "#b026ff", "#39ff14", "#ff6c11", "#ff00e4"];
  const windowColors = ["rgba(249,240,2," + (0x66 / 255) + ")", "rgba(5,217,232," + (0x55 / 255) + ")", "rgba(255,42,109," + (0x55 / 255) + ")"];
  const CIRCLE = 0, TRIANGLE = 1, SQUARE = 2, DIAMOND = 3, PENTAGON = 4, HEXAGON = 5, STAR = 6, KINDS = 7;
  const SIDES = [0, 3, 4, 4, 5, 6, 5];
  const HIT = [0.92, 0.62, 0.85, 0.72, 0.85, 0.85, 0.65];
  const GROUND = 0, HIGH = 1, BOB = 2, BOUNCE = 3;

  const gravityU = 3.4, jumpVelU = 1.40, doubleJumpVelU = 1.15, baseSpeedU = 0.75, maxSpeedFactor = 2.8;

  let host = null;
  let w = 1600, h = 720, u = 720;
  let groundY = 0, worldSeed = 0, distance = 0, speed = 0, playTime = 0, globalTime = 0, touchHeld = false;
  // Spieler (px = Mitte, py = Fußlinie)
  let px = 0, py = 0, pvy = 0, pSize = 0, onGround = true, jumpsLeft = 2, runPhase = 0, squash = 0, playerAlive = true;
  const obstacles = [], particles = [], rings = [], popups = [], trail = [];
  let nextSpawnWorldX = 0, shake = 0, flash = 0, trailTimer = 0, glitch = 0;
  let skyShader = null;

  const rainHx = [], rainHy = [];
  for (let k = 0; k < 70; k++) {
    rainHx.push((hash(k, 77) & 0xFFFF) / 65535);
    rainHy.push((hash(k, 91) & 0xFFFF) / 65535);
  }

  function hash(x, seed) {
    let hh = (Math.imul(x, 374761393) + Math.imul(seed, 668265263)) | 0;
    hh = Math.imul(hh ^ (hh >>> 13), 1274126177);
    return (hh ^ (hh >>> 16)) & 0x7FFFFFFF;
  }
  function rnd01(a, b, salt) { return (hash((Math.imul(a, 31) + salt) | 0, b) & 0xFFFF) / 65535; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function alpha(a) { return (a < 0 ? 0 : a > 255 ? 255 : a) / 255; }

  // =====================================================================
  // Logik
  // =====================================================================
  function jump() {
    if (!playerAlive) return;
    if (onGround) {
      pvy = -jumpVelU * u;
      onGround = false;
      jumpsLeft = 1;
      squash = -0.25;
      host.sfx(0);
      spawnDust(px, groundY, 6);
    } else if (jumpsLeft > 0) {
      pvy = -doubleJumpVelU * u;
      jumpsLeft--;
      squash = -0.2;
      host.sfx(1);
      rings.push({ x: px, y: py - pSize * 0.5, r: pSize * 0.3, maxR: pSize * 1.1, life: 0.35, color: WHITE });
    }
  }

  function stepWorld(dt) {
    playTime += dt;

    // Langsame Beschleunigung: mit Zeit und mit jeder ausgewichenen Form
    const factor = Math.min(maxSpeedFactor, 1 + playTime * 0.010 + host.score * 0.018);
    speed = baseSpeedU * u * factor;
    distance += speed * dt;
    runPhase += dt * (6 + factor * 4);

    // Spielerphysik – kurzer Tipp = niedriger Sprung, Halten = hoher Sprung
    if (!onGround) {
      const g = (pvy < 0 && !touchHeld) ? gravityU * 2.1 : gravityU;
      pvy += g * u * dt;
      py += pvy * dt;
      if (py >= groundY) {
        py = groundY; pvy = 0; onGround = true; jumpsLeft = 2;
        squash = 0.3;
        spawnDust(px, groundY, 5);
      }
    }
    squash *= (1 - Math.min(1, dt * 10));

    // Leuchtspur
    trailTimer += dt;
    if (trailTimer > 0.03) {
      trailTimer = 0;
      trail.push({ x: px - pSize * 0.3, y: py - pSize * 0.5, life: 0.35 });
    }

    // Prozedurale Hindernis-Erzeugung
    while (nextSpawnWorldX < distance + w + u * 0.3) spawnPattern(nextSpawnWorldX);

    // Hindernisse bewegen
    const pTop = py - pSize;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (!o.alive) continue;
      o.rot += o.rotSpeed * dt;
      if (o.motion === GROUND) {
        // Rollende Formen drehen sich passend zur Geschwindigkeit
        o.rot -= (speed / o.r) * dt * 0.6;
      } else if (o.motion === HIGH || o.motion === BOB) {
        o.y = o.baseY + Math.sin(globalTime * o.freq + o.phase) * o.amp;
      } else {
        o.vy += gravityU * u * 0.9 * dt;
        o.y += o.vy * dt;
        const floorY = groundY - o.r;
        if (o.y > floorY) { o.y = floorY; o.vy = -o.amp; }
      }
      const sx = o.worldX - distance;

      // Kollision: Kreis (Form) gegen Rechteck (Spieler), etwas nachsichtig
      if (playerAlive) {
        const hitR = o.r * HIT[o.kind];
        const cx = clamp(sx, px - pSize * 0.42, px + pSize * 0.42);
        const cy = clamp(o.y, pTop + pSize * 0.08, py);
        const dx = sx - cx, dy = o.y - cy;
        if (dx * dx + dy * dy < hitR * hitR) {
          die(o);
          return;
        }
      }

      // Ausgewichen -> Explosion
      if (sx + o.r < px - pSize * 0.5) explode(o, sx);
    }
    let n = 0;
    for (let i = 0; i < obstacles.length; i++) {
      const o = obstacles[i];
      if (o.alive && !(o.worldX - distance < -u)) obstacles[n++] = o;
    }
    obstacles.length = n;

    stepEffects(dt, speed);
  }

  function stepEffects(dt, scroll) {
    const g = gravityU * u;
    let n = 0;
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy += g * 0.6 * dt;
      p.vx *= (1 - dt * 0.8);
      p.x += (p.vx - scroll * 0.35) * dt;
      p.y += p.vy * dt;
      p.rot += p.rotSpeed * dt;
      if (p.y > groundY && p.vy > 0) { p.y = groundY; p.vy *= -0.35; p.vx *= 0.6; }
      particles[n++] = p;
    }
    particles.length = n;
    n = 0;
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      r.life -= dt;
      if (r.life <= 0) continue;
      r.r += (r.maxR - r.r) * Math.min(1, dt * 9);
      r.x -= scroll * 0.35 * dt;
      rings[n++] = r;
    }
    rings.length = n;
    n = 0;
    for (let i = 0; i < popups.length; i++) {
      const p = popups[i];
      p.life -= dt;
      if (p.life <= 0) continue;
      p.y -= u * 0.15 * dt;
      popups[n++] = p;
    }
    popups.length = n;
    n = 0;
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      t.life -= dt;
      t.x -= scroll * dt;
      if (t.life <= 0) continue;
      trail[n++] = t;
    }
    trail.length = n;
  }

  // ---------- Prozedurale Generierung ----------
  function spawnPattern(atX) {
    const rnd = host.rnd;
    const factor = speed / (baseSpeedU * u);
    const roll = rnd.nextFloat();
    const score = host.score;

    // Neue Hindernisarten werden mit steigendem Punktestand freigeschaltet
    const canHigh = score >= 4;
    const canBob = score >= 10;
    const canBounce = score >= 16;
    const canDouble = score >= 22;

    const baseGapTime = (1.05 + rnd.nextFloat() * 0.85) * Math.max(0.82, 1.08 - factor * 0.06);
    let gap = baseGapTime * speed;

    if (canDouble && roll < 0.14) {
      // Zwei Bodenformen dicht hintereinander -> weiter Sprung nötig
      const r = u * 0.05;
      addObstacle(atX, GROUND, r);
      addObstacle(atX + r * 2.6, GROUND, r);
      gap += r * 2.6;
    } else if (canBounce && roll < 0.30) addObstacle(atX, BOUNCE, u * (0.045 + rnd.nextFloat() * 0.02));
    else if (canBob && roll < 0.48) addObstacle(atX, BOB, u * (0.05 + rnd.nextFloat() * 0.02));
    else if (canHigh && roll < 0.68) addObstacle(atX, HIGH, u * (0.05 + rnd.nextFloat() * 0.03));
    else addObstacle(atX, GROUND, u * (0.04 + rnd.nextFloat() * 0.035));
    nextSpawnWorldX = atX + gap;
  }

  function addObstacle(x, motion, r) {
    const rnd = host.rnd;
    const kind = rnd.nextInt(KINDS);
    const color = palette[rnd.nextInt(palette.length)];
    const rotSpeed = (rnd.nextFloat() - 0.5) * 4;
    let y = groundY - r;
    let baseY = y, amp = 0, freq = 0;
    if (motion === HIGH) {
      // Schwebt über Kopfhöhe – nicht springen!
      baseY = groundY - pSize * 1.55 - r;
      amp = u * 0.012; freq = 3;
      y = baseY;
    } else if (motion === BOB) {
      // Pendelt zwischen Boden und Kopfhöhe – Timing gefragt
      const low = groundY - r;
      const high = groundY - pSize * 1.7 - r;
      baseY = (low + high) / 2;
      amp = (low - high) / 2;
      freq = 2.2 + rnd.nextFloat() * 1.2;
      y = baseY;
    } else if (motion === BOUNCE) {
      amp = u * (1.0 + rnd.nextFloat() * 0.25);   // Absprunggeschwindigkeit
      y = groundY - r - u * 0.2;
    }
    const rot = rnd.nextFloat() * 6.28;
    obstacles.push({
      worldX: x, y: y, r: r, kind: kind, color: color, rot: rot, rotSpeed: motion === GROUND ? 0 : rotSpeed,
      motion: motion, baseY: baseY, amp: amp, freq: freq, phase: rnd.nextFloat() * 6.28, vy: 0, alive: true
    });
  }

  // ---------- Explosionen & Tod ----------
  function explode(o, sx) {
    const rnd = host.rnd;
    o.alive = false;
    host.addScore();
    host.sfx(2); host.sfx(4);
    const n = 26 + Math.trunc(o.r / u * 120);
    for (let i = 0; i < n; i++) {
      const a = rnd.nextFloat() * 2 * PI;
      const s = u * (0.35 + rnd.nextFloat() * 1.1);
      const size = o.r * (0.12 + rnd.nextFloat() * 0.25);
      const rot = rnd.nextFloat() * 6;
      const rotSpeed = (rnd.nextFloat() - 0.5) * 20;
      const life = 0.6 + rnd.nextFloat() * 0.6;
      const color = rnd.nextFloat() < 0.2 ? WHITE : o.color;
      particles.push({
        x: sx + Math.cos(a) * o.r * 0.4, y: o.y + Math.sin(a) * o.r * 0.4,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - u * 0.3,
        size: size, rot: rot, rotSpeed: rotSpeed, life: life, maxLife: 1.2, color: color, ca: 255, kind: rnd.nextInt(3)
      });
    }
    rings.push({ x: sx, y: o.y, r: o.r * 0.5, maxR: o.r * 3, life: 0.45, color: o.color });
    popups.push({ x: sx, y: o.y - o.r, life: 0.8, text: "+1", color: o.color });
    shake = Math.max(shake, 0.25);
    glitch = Math.max(glitch, 0.25);
    if (particles.length > 900) particles.splice(0, particles.length - 900);
  }

  function die(o) {
    const rnd = host.rnd;
    playerAlive = false;
    host.sfx(3);
    shake = 1;
    flash = 1;
    glitch = 1;
    const cx = px, cy = py - pSize * 0.5;
    for (let i = 0; i < 60; i++) {
      const a = rnd.nextFloat() * 2 * PI;
      const s = u * (0.4 + rnd.nextFloat() * 1.4);
      particles.push({
        x: cx, y: cy, vx: Math.cos(a) * s, vy: Math.sin(a) * s - u * 0.4,
        size: pSize * (0.08 + rnd.nextFloat() * 0.18), rot: 0, rotSpeed: (rnd.nextFloat() - 0.5) * 20,
        life: 0.8 + rnd.nextFloat() * 0.8, maxLife: 1.6, color: i % 3 === 0 ? o.color : WHITE, ca: 255, kind: 1
      });
    }
    rings.push({ x: cx, y: cy, r: pSize * 0.3, maxR: pSize * 3, life: 0.6, color: WHITE });
    host.gameOver();
  }

  function spawnDust(x, y, n) {
    const rnd = host.rnd;
    for (let i = 0; i < n; i++) {
      particles.push({
        x: x, y: y - 2, vx: -u * (0.1 + rnd.nextFloat() * 0.3), vy: -u * rnd.nextFloat() * 0.3,
        size: pSize * 0.07, rot: 0, rotSpeed: 0, life: 0.3 + rnd.nextFloat() * 0.2, maxLife: 0.5, color: WHITE, ca: 0x88, kind: 2
      });
    }
  }

  // =====================================================================
  // Zeichnen
  // =====================================================================
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function roundRectPath(c, l, t, r, b, rad) {
    rad = Math.max(0, Math.min(rad, (r - l) / 2, (b - t) / 2));
    c.beginPath();
    c.moveTo(l + rad, t);
    c.arcTo(r, t, r, b, rad);
    c.arcTo(r, b, l, b, rad);
    c.arcTo(l, b, l, t, rad);
    c.arcTo(l, t, r, t, rad);
    c.closePath();
  }
  function ovalFill(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, TAU); c.fill(); }

  function buildShape(c, kind, cx, cy, r, rot) {
    c.beginPath();
    if (kind === CIRCLE) { c.arc(cx, cy, r, 0, TAU); c.closePath(); return; }
    if (kind === STAR) {
      for (let i = 0; i < 10; i++) {
        const rr = i % 2 === 0 ? r : r * 0.45;
        const a = rot + i * PI / 5 - PI / 2;
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
    } else if (kind === DIAMOND) {
      for (let i = 0; i < 4; i++) {
        const a = rot + i * PI / 2;
        const rr = i % 2 === 0 ? r : r * 0.65;
        const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
    } else {
      const n = SIDES[kind];
      const start = rot - PI / 2 + (kind === SQUARE ? PI / 4 : 0);
      for (let i = 0; i < n; i++) {
        const a = start + i * 2 * PI / n;
        const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
    }
    c.closePath();
  }

  function drawBackground(c) {
    if (skyShader === null) {
      skyShader = c.createLinearGradient(0, 0, 0, groundY);
      skyShader.addColorStop(0, "#04010c");
      skyShader.addColorStop(0.45, "#140a33");
      skyShader.addColorStop(0.8, "#3a0d4f");
      skyShader.addColorStop(1, "#7a1a5e");
    }
    c.fillStyle = skyShader;
    c.fillRect(0, 0, w, groundY + 2);

    // Großer Smog-Mond
    c.fillStyle = "#ff2a6d";
    c.globalAlpha = 0x22 / 255;
    circle(c, w * 0.78, groundY * 0.32, u * 0.2);
    c.fillStyle = "#ff6fa0";
    c.globalAlpha = 0x33 / 255;
    circle(c, w * 0.78, groundY * 0.32, u * 0.13);

    // Sterne (deterministisch aus Seed, kaum Parallaxe)
    const starScroll = distance * 0.02;
    const cell = u * 0.12;
    const firstCell = Math.floor(starScroll / cell);
    const cells = Math.trunc(w / cell) + 2;
    c.fillStyle = "#c8dcff";
    for (let i = 0; i <= cells; i++) {
      const ci = firstCell + i;
      const hsh = hash(ci, worldSeed);
      if (hsh % 4 !== 0) continue;
      const sx = ci * cell - starScroll + (hsh >>> 8 & 0xFF) / 255 * cell;
      const sy = (hsh >>> 16 & 0xFF) / 255 * groundY * 0.4;
      const tw = 0.5 + 0.5 * Math.sin(globalTime * 2 + (hsh & 0xFF));
      c.globalAlpha = alpha(Math.trunc(50 + 90 * tw));
      circle(c, sx, sy, u * 0.003 * (1 + tw));
    }
    c.globalAlpha = 1;

    // Prozedurale Skyline in drei Parallax-Ebenen
    drawCity(c, 0.12, 1, u * 0.11, 0.30, 0.55, "#1c0f3a", false, false);
    drawCity(c, 0.30, 2, u * 0.15, 0.20, 0.45, "#120828", true, true);
    drawCity(c, 0.55, 3, u * 0.20, 0.12, 0.32, "#08041a", true, true);
  }

  function drawCity(c, parallax, layer, cellW, minH, maxH, color, windows, signs) {
    const seed = (worldSeed + layer * 7919) | 0;
    const scroll = distance * parallax;
    const first = Math.floor(scroll / cellW) - 1;
    const count = Math.trunc(w / cellW) + 3;
    for (let k = 0; k <= count; k++) {
      const i = first + k;
      const bw = cellW * (0.6 + 0.4 * rnd01(i, seed, 1));
      const bh = u * (minH + (maxH - minH) * rnd01(i, seed, 2));
      const x0 = i * cellW - scroll + (cellW - bw) * rnd01(i, seed, 3);
      const top = groundY - bh;
      c.fillStyle = color;
      c.fillRect(x0, top, bw, groundY + 2 - top);

      // Antenne mit Blinklicht
      if (rnd01(i, seed, 4) < 0.3) {
        c.strokeStyle = color;
        c.lineWidth = u * 0.004;
        const ax = x0 + bw * 0.5;
        line(c, ax, top, ax, top - u * 0.05);
        if (Math.sin(globalTime * 3 + i) > 0.3) {
          c.fillStyle = "rgba(255,42,42,0.8)";
          circle(c, ax, top - u * 0.05, u * 0.005);
        }
      }

      // Fenster
      if (windows) {
        const gx = u * 0.022, gy = u * 0.03;
        const cols = Math.trunc((bw - gx * 0.5) / gx);
        const rows = Math.trunc((bh - gy) / gy);
        for (let r = 0; r < rows; r++) for (let col = 0; col < cols; col++) {
          const hh = hash((Math.imul(i, 977) + r * 31 + col) | 0, seed);
          if (hh % 6 !== 0) continue;
          c.fillStyle = windowColors[(hh >>> 4) % 3];
          c.fillRect(x0 + gx * 0.5 + col * gx, top + gy * 0.7 + r * gy, gx * 0.45, gy * 0.4);
        }
      }

      // Leuchtreklame (flackert gelegentlich)
      if (signs && rnd01(i, seed, 5) < 0.35) {
        const which = Math.trunc(rnd01(i, seed, 6) * 4);
        const col = which === 0 ? neonPink : which === 1 ? neonCyan : which === 2 ? neonViolet : neonYellow;
        if (Math.sin(globalTime * 23 + i * 1.7) > -0.92) {
          let l, t, r, b;
          if (rnd01(i, seed, 7) < 0.5) { l = x0 + bw * 0.1; t = top + bh * 0.15; r = x0 + bw * 0.22; b = top + bh * 0.6; }
          else { l = x0 + bw * 0.12; t = top + bh * 0.08; r = x0 + bw * 0.88; b = top + bh * 0.16; }
          const m = u * 0.008;
          c.fillStyle = col;
          c.globalAlpha = 50 / 255;
          c.fillRect(l - m, t - m, r - l + 2 * m, b - t + 2 * m);
          c.globalAlpha = 230 / 255;
          c.fillRect(l, t, r - l, b - t);
          c.globalAlpha = 1;
        }
      }
    }
  }

  function drawGround(c) {
    c.fillStyle = "#090214";
    c.fillRect(0, groundY, w, h - groundY);

    // Perspektivisches Neon-Raster, das mit voller Geschwindigkeit heranläuft
    const vpX = w * 0.5;
    const floorH = h - groundY;
    c.lineWidth = u * 0.003;
    c.strokeStyle = neonViolet;
    c.globalAlpha = 150 / 255;
    const phase = (distance / (u * 0.3)) % 1;
    for (let j = 0; j < 9; j++) {
      const t = ((j + 1 - phase) / 9);
      const y = groundY + floorH * t * t;
      line(c, 0, y, w, y);
    }
    const cell = u * 0.3;
    const off = distance % cell;
    let xb = -off - w;
    while (xb < w * 2) {
      const xTop = vpX + (xb - vpX) * 0.3;
      line(c, xTop, groundY, xb, h);
      xb += cell;
    }

    // Neon-Horizontlinie mit Glow
    c.fillStyle = neonPink;
    c.globalAlpha = 60 / 255;
    c.fillRect(0, groundY - u * 0.012, w, u * 0.026);
    c.globalAlpha = 1;
    c.fillRect(0, groundY - u * 0.003, w, u * 0.007);
  }

  function drawRain(c) {
    c.lineWidth = u * 0.0025;
    c.strokeStyle = "rgba(5,217,232,0.2)";
    const len = u * 0.05;
    for (let k = 0; k < 70; k++) {
      const hx = rainHx[k], hy = rainHy[k];
      const sp = 1.6 + hy;
      const x = ((hx * (w + u) - globalTime * u * 0.25 - distance * 0.15) % (w + u) + (w + u)) % (w + u);
      const y = ((hy * h + globalTime * u * sp) % h);
      line(c, x, y, x - len * 0.25, y + len);
    }
  }

  function drawTrail(c) {
    c.fillStyle = neonCyan;
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i];
      const a = clamp(t.life / 0.35, 0, 1);
      c.globalAlpha = alpha(Math.trunc(a * 110));
      c.fillRect(t.x - pSize * 0.16 * a, t.y - pSize * 0.06, pSize * 0.32 * a, pSize * 0.12);
    }
    c.globalAlpha = 1;
  }

  function drawPlayer(c) {
    const s = pSize;
    const sq = squash;
    const bw = s * 0.8 * (1 + sq * 0.5);
    const bh = s * 0.78 * (1 - sq * 0.5);
    const legH = s * 0.22;
    const bottom = py - legH * (onGround ? 1 : 0.6);
    const bob = onGround ? Math.abs(Math.sin(runPhase)) * s * 0.05 : 0;

    // Beine (Neon)
    c.lineCap = "round";
    const legSwing = onGround ? Math.sin(runPhase) * s * 0.18 : s * 0.12;
    c.strokeStyle = neonCyan;
    for (let pass = 0; pass < 2; pass++) {
      c.globalAlpha = pass === 0 ? 70 / 255 : 1;
      c.lineWidth = pass === 0 ? s * 0.2 : s * 0.08;
      line(c, px - s * 0.15, bottom - bob, px - s * 0.15 + legSwing, py - s * 0.02);
      line(c, px + s * 0.15, bottom - bob, px + s * 0.15 - legSwing, py - s * 0.02);
    }
    c.lineCap = "butt";

    // Körper: dunkel mit Neon-Kontur
    const l = px - bw / 2, t = bottom - bh - bob, r = px + bw / 2, b = bottom - bob;
    roundRectPath(c, l, t, r, b, s * 0.18);
    c.fillStyle = "#140a2e";
    c.fill();
    c.globalAlpha = 70 / 255;
    c.lineWidth = s * 0.16;
    c.stroke();
    c.globalAlpha = 1;
    c.lineWidth = s * 0.05;
    c.stroke();

    // Brustlinie
    c.fillStyle = neonYellow;
    c.globalAlpha = 200 / 255;
    c.fillRect(l + bw * 0.15, t + bh * 0.66, r - l - bw * 0.3, bh * 0.04);

    // Visier
    const vt = t + bh * 0.22, vb = t + bh * 0.46;
    c.fillStyle = neonPink;
    c.globalAlpha = 80 / 255;
    roundRectPath(c, px - bw * 0.05, vt - s * 0.04, px + bw * 0.55, vb + s * 0.04, s * 0.06);
    c.fill();
    c.globalAlpha = 1;
    roundRectPath(c, px + bw * 0.02, vt, px + bw * 0.48, vb, s * 0.05);
    c.fill();
    c.fillStyle = WHITE;
    c.fillRect(px + bw * 0.3, vt + (vb - vt) * 0.3, bw * 0.12, (vb - vt) * 0.25);
  }

  function drawObstacle(c, o) {
    if (!o.alive) return;
    const sx = o.worldX - distance;
    if (sx < -o.r * 2 || sx > w + o.r * 2) return;

    // Hologramm-Flackern
    const fl = (hash(Math.trunc(globalTime * 20), Math.trunc(o.worldX)) & 31) === 0 ? 0.4 : 1;

    buildShape(c, o.kind, sx, o.y, o.r, o.rot);
    c.fillStyle = o.color;
    c.globalAlpha = alpha(Math.trunc(40 * fl));
    c.fill();
    c.lineJoin = "round";
    c.strokeStyle = o.color;
    c.globalAlpha = alpha(Math.trunc(60 * fl));
    c.lineWidth = o.r * 0.38;
    c.stroke();
    c.globalAlpha = alpha(Math.trunc(255 * fl));
    c.lineWidth = o.r * 0.1;
    c.stroke();
    c.strokeStyle = WHITE;
    c.globalAlpha = alpha(Math.trunc(160 * fl));
    c.lineWidth = o.r * 0.03;
    c.stroke();

    // Neon-Spiegelung auf dem Boden
    const dist = Math.max(0, groundY - (o.y + o.r));
    const sh = clamp(1 - dist / (u * 0.5), 0.15, 1);
    c.globalAlpha = alpha(Math.trunc(70 * sh));
    ovalFill(c, sx - o.r * sh, groundY + o.r * 0.02, sx + o.r * sh, groundY + o.r * 0.22);
    c.globalAlpha = 1;
  }

  function drawEffects(c) {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const a = clamp(p.life / p.maxLife * 1.6, 0, 1);
      c.fillStyle = p.color;
      c.globalAlpha = alpha(Math.trunc(a * p.ca));
      if (p.kind === 0) { buildShape(c, TRIANGLE, p.x, p.y, p.size, p.rot); c.fill(); }
      else if (p.kind === 1) { buildShape(c, SQUARE, p.x, p.y, p.size, p.rot); c.fill(); }
      else circle(c, p.x, p.y, p.size * 0.7);
    }
    for (let i = 0; i < rings.length; i++) {
      const r = rings[i];
      const a = clamp(r.life / 0.45, 0, 1);
      c.strokeStyle = r.color;
      c.globalAlpha = alpha(Math.trunc(a * 220));
      c.lineWidth = u * 0.008 * (0.5 + a);
      c.beginPath(); c.arc(r.x, r.y, r.r, 0, TAU); c.stroke();
    }
    if (popups.length > 0) {
      c.font = "bold 36px monospace";   // u * 0.05
      c.textAlign = "center";
      for (let i = 0; i < popups.length; i++) {
        const p = popups[i];
        const a = clamp(p.life / 0.8, 0, 1);
        c.fillStyle = p.color;
        c.globalAlpha = alpha(Math.trunc(a * 255));
        c.fillText(p.text, p.x, p.y);
      }
    }
    c.globalAlpha = 1;
  }

  function drawGlitch(c) {
    const rnd = host.rnd;
    const n = Math.trunc(glitch * 10) + 1;
    for (let k = 0; k < n; k++) {
      const y = rnd.nextFloat() * h;
      const hh = u * (0.004 + rnd.nextFloat() * 0.03);
      const x = (rnd.nextFloat() - 0.5) * w * 0.3;
      c.fillStyle = rnd.nextBoolean() ? neonCyan : neonPink;
      c.globalAlpha = alpha(Math.trunc(glitch * 120));
      c.fillRect(x, y, w * (0.3 + rnd.nextFloat() * 0.7), hh);
    }
    c.globalAlpha = 1;
  }

  // Original: 1×4-Bitmap-Muster (2 Zeilen frei, 2 Zeilen 0x28 schwarz), hier als ein Pfad aus Streifen
  function drawScanlines(c) {
    c.beginPath();
    for (let y = 2; y < h; y += 4) c.rect(0, y, w, 2);
    c.fillStyle = "rgba(0,0,0," + (0x28 / 255) + ")";
    c.fill();
  }

  const game = {
    info: { id: 0, key: "shaperunner", title: "Shape Runner", inspiredBy: "Canabalt (2009) / Geometry Dash (2013)",
      howToDe: "Tippen = springen, halten = höher, zweimal = Doppelsprung.",
      howToEn: "Tap to jump, hold to jump higher, tap twice to double jump." },
    theme: { bg: "#0b0221", panel: "rgba(10,4,32," + (0xE0 / 255) + ")", text: "#ffffff", accent: "#05d9e8", accent2: "#ff2a6d", font: "bold monospace" },
    portrait: false,
    song: null,   // Synth-Metal-Musik des Hosts
    sfx: [
      { wave: Wave.PULSE50, f0: 300, f1: 960, dur: 0.13, vol: 0.16 },                 // 0 Sprung
      { wave: Wave.PULSE50, f0: 500, f1: 1600, dur: 0.16, vol: 0.16 },                // 1 Doppelsprung
      { wave: Wave.NOISE, f0: 3200, f1: 180, dur: 0.42, vol: 0.32, crush: 0.5 },      // 2 Explosion (Rauschen)
      { wave: Wave.SAW, f0: 420, f1: 35, dur: 0.9, vol: 0.32, noise: 0.5 },           // 3 Tod
      { wave: Wave.PULSE50, f0: 1300, f1: 160, dur: 0.25, vol: 0.1, crush: 0.4 }      // 4 Explosion (Zap)
    ],
    host: null,

    reset() {
      host = this.host;
      w = host.w; h = host.h; u = host.u;
      groundY = h * 0.80; pSize = h * 0.11; px = w * 0.22;
      obstacles.length = 0; particles.length = 0; rings.length = 0; popups.length = 0; trail.length = 0;
      worldSeed = host.rnd.nextInt(-2147483648, 2147483647) | 0;
      distance = 0;
      speed = baseSpeedU * u;
      playTime = 0;
      py = groundY; pvy = 0; onGround = true; jumpsLeft = 2;
      playerAlive = true;
      shake = 0; flash = 0; squash = 0; glitch = 0;
      nextSpawnWorldX = w * 1.1;
      skyShader = null;
    },

    update(dt) {
      globalTime += dt;
      if (playerAlive) stepWorld(dt); else stepEffects(dt, speed * 0.15);
      shake = Math.max(0, shake - dt * 3);
      flash = Math.max(0, flash - dt * 2.5);
      glitch = Math.max(0, glitch - dt * 2.2);
    },

    render(c) {
      c.save();
      if (shake > 0) {
        const m = shake * shake * u * 0.03;
        const dx = (host.rnd.nextFloat() - 0.5) * m;
        c.translate(dx, (host.rnd.nextFloat() - 0.5) * m);
      }
      drawBackground(c);
      drawGround(c);
      drawTrail(c);
      for (let i = 0; i < obstacles.length; i++) drawObstacle(c, obstacles[i]);
      if (playerAlive) drawPlayer(c);
      drawEffects(c);
      drawRain(c);
      c.restore();
      if (flash > 0) {
        c.fillStyle = neonPink;
        c.globalAlpha = alpha(Math.trunc(flash * 140));
        c.fillRect(0, 0, w, h);
        c.globalAlpha = 1;
      }
      if (glitch > 0) drawGlitch(c);
      drawScanlines(c);
    },

    touchDown(id, x, y) { touchHeld = true; jump(); },
    touchMove(id, x, y) {},
    touchUp(id, x, y) { touchHeld = false; },
    intensity() { return clamp((speed / (baseSpeedU * u) - 1) / 1.8, 0, 1); },

    debug() {
      return { px, py, pvy, pSize, onGround, jumpsLeft, playerAlive, groundY, speed, distance, globalTime, touchHeld, obstacles, HIT };
    }
  };
  Arcade.register(game);
})();
