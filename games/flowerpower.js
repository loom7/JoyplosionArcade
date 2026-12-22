"use strict";
(function () {
  const SONG_SEED = 1969;
  const MAXC = 1600;
  const NONE = -1;
  const INTERVAL0 = 0.185;
  const INTERVAL_MIN = 0.075;
  const SPEEDUP = 0.978;
  const MAX_BUSH = 14;
  const BONUS_TIME = 6.5;
  const PETALS = 16;
  const QSIZE = 3;
  const DX = [1, 0, -1, 0];
  const DY = [0, 1, 0, -1];
  const RAINBOW = ["#ff5e7e", "#ff9f43", "#ffd93d", "#6bcb77", "#4d96ff", "#9b5de5", "#f15bb5", "#00bbf9"];
  const SWIRL = ["#3d1f5e", "#5a2373", "#2e1a47", "#6b2c5f"];
  const GROOVY = ["Groovy!", "Far out!", "Peace!", "Flower power!", "Right on!", "Love!"];
  const BONUS_TXT = [];
  for (let i = 0; i < 16; i++) BONUS_TXT.push("+" + i);

  const BG = "#2e1a47", ACCENT = "#ffc93c", ACCENT2 = "#ff6fb5";
  const DEG = Math.PI / 180, TAU = Math.PI * 2;

  // ---------------- Raster ----------------
  let cell = 0, cols = 0, rows = 0, offX = 0, offY = 0;
  let fieldL = 0, fieldT = 0, fieldW = 0, fieldH = 0, swirlX = 0, swirlY = 0, swirlR = 0;
  let borderW = 0, borderGrad = null, borderCtx = null, fontCache = "";

  // ---------------- Raupe (Ringpuffer, Kopf bei buf[head]) ----------------
  const buf = new Int32Array(MAXC);
  const occ = new Int32Array(MAXC);
  let head = 0, len = 0, oldTail = 0, lastGrew = false, pendingGrow = 0, dir = 0, dirAngle = 0;
  const queue = [0, 0, 0];
  let qn = 0;

  // ---------------- Objekte ----------------
  const bush = new Uint8Array(MAXC);
  const bushCells = new Int32Array(MAX_BUSH);
  const bushAge = new Float64Array(MAX_BUSH);
  let bushN = 0, food = NONE, foodAge = 0, bonus = NONE, bonusTimer = 0;

  // ---------------- Spielzustand ----------------
  let interval = INTERVAL0, stepTimer = 0, grace = 0, started = false, eaten = 0, chomp = 0, dead = false, groovyIdx = 0;

  // ---------------- Touch ----------------
  let tId = -1, tSX = 0, tSY = 0, swiped = false;

  // ---------------- Deko ----------------
  const pX = new Float64Array(PETALS), pY = new Float64Array(PETALS), pV = new Float64Array(PETALS), pR = new Float64Array(PETALS);

  let host = null;

  const seg = k => buf[(head - k + MAXC) % MAXC];
  const cx = c => offX + (c % cols + 0.5) * cell;
  const cy = c => offY + (Math.trunc(c / cols) + 0.5) * cell;
  const freeCell = c => occ[c] === 0 && !bush[c] && c !== food && c !== bonus;

  function randomFree(minDist) {
    const hc = seg(0), hx = hc % cols, hy = Math.trunc(hc / cols);
    const total = cols * rows;
    for (let tries = 0; tries < 300; tries++) {
      const c = host.rnd.nextInt(total);
      if (!freeCell(c)) continue;
      const x = c % cols, y = Math.trunc(c / cols);
      if (Math.abs(x - hx) + Math.abs(y - hy) < minDist) continue;
      // nicht direkt in Laufrichtung vor den Kopf setzen
      if (minDist > 0) {
        const ax = x - hx, ay = y - hy;
        const ahead = dir === 0 ? ay === 0 && ax > 0 : dir === 2 ? ay === 0 && ax < 0 : dir === 1 ? ax === 0 && ay > 0 : ax === 0 && ay < 0;
        if (ahead && Math.abs(ax) + Math.abs(ay) < 8) continue;
      }
      return c;
    }
    for (let c = 0; c < total; c++) if (freeCell(c)) return c;
    return NONE;
  }

  function placeFood() { food = randomFree(2); foodAge = 0; }

  function step() {
    if (qn > 0) {
      dir = queue[0];
      for (let i = 1; i < qn; i++) queue[i - 1] = queue[i];
      qn--;
    }
    const hc = seg(0);
    const nx = hc % cols + DX[dir], ny = Math.trunc(hc / cols) + DY[dir];
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) { die(); return; }
    const nc = ny * cols + nx;
    const grow = pendingGrow > 0;
    const tail = seg(len - 1);
    if (bush[nc]) { die(); return; }
    if (occ[nc] > 0 && !(nc === tail && !grow)) { die(); return; }

    oldTail = tail;
    if (grow) { pendingGrow--; len++; } else occ[tail]--;
    head = (head + 1) % MAXC;
    buf[head] = nc; occ[nc]++;
    lastGrew = grow;

    if (nc === food) eatFood(nc);
    else if (nc === bonus) eatBonus(nc);
  }

  function eatFood(c) {
    eaten++; pendingGrow++; chomp = 1;
    host.addScore(1);
    host.sfx(0);
    host.burst(cx(c), cy(c), "#ffffff", 14);
    host.burst(cx(c), cy(c), "#ffd93d", 8);
    host.popup(cx(c), cy(c) - cell, "+1", ACCENT);
    interval = Math.max(INTERVAL_MIN, interval * SPEEDUP);
    placeFood();
    if (eaten % 8 === 0) {
      host.sfx(5);
      host.popup(host.w * 0.5, host.h * 0.3, GROOVY[groovyIdx % GROOVY.length], ACCENT2);
      groovyIdx++;
    }
    if (eaten % 7 === 0 && bonus === NONE) {
      bonus = randomFree(4); bonusTimer = BONUS_TIME;
    }
    if (eaten >= 6 && eaten % 4 === 2 && bushN < MAX_BUSH) {
      const b = randomFree(6);
      if (b !== NONE) {
        bush[b] = 1; bushCells[bushN] = b; bushAge[bushN] = 0; bushN++;
        host.sfx(4);
        host.burst(cx(b), cy(b), "#7a2e5c", 10);
      }
    }
  }

  function eatBonus(c) {
    pendingGrow += 2; chomp = 1;
    const pts = 5 + Math.trunc(bonusTimer);
    host.addScore(pts);
    host.sfx(1);
    host.shake(0.2);
    for (let i = 0; i < 4; i++) host.burst(cx(c), cy(c), RAINBOW[i * 2], 10);
    host.popup(cx(c), cy(c) - cell, BONUS_TXT[Math.min(pts, BONUS_TXT.length - 1)], ACCENT2);
    bonus = NONE;
  }

  function die() {
    dead = true;
    host.sfx(3);
    host.shake(0.8);
    const hc = seg(0);
    host.burst(cx(hc), cy(hc), "#ff5e7e", 30);
    const n = Math.min(len, 12);
    for (let k = 1; k < n; k++) {
      const c = seg(Math.trunc(k * len / n));
      host.burst(cx(c), cy(c), RAINBOW[k % RAINBOW.length], 8);
    }
    host.gameOver();
  }

  // ---------------- Steuerung ----------------
  function pushDir(d) {
    const last = qn > 0 ? queue[qn - 1] : dir;
    if (d === last || d === (last + 2) % 4) return;
    if (qn < QSIZE) { queue[qn++] = d; host.sfx(2); }
  }

  // ---------------- Zeichenhelfer ----------------
  function rotateAt(c, deg, x, y) { c.translate(x, y); c.rotate(deg * DEG); c.translate(-x, -y); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ring(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  function line(c, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) / 2, (t + b) / 2, Math.abs(r - l) / 2, Math.abs(b - t) / 2, 0, 0, TAU); c.fill(); }
  function roundRectPath(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function drawDaisy(c, x, y, r, rot, petal, center, alpha) {
    if (r <= 0.5) return;
    const a = Math.max(0, Math.min(255, Math.trunc(255 * alpha))) / 255;
    c.save();
    rotateAt(c, rot, x, y);
    c.fillStyle = petal; c.globalAlpha = a;
    for (let i = 0; i < 8; i++) {
      oval(c, x - r * 0.2, y - r, x + r * 0.2, y - r * 0.15);
      rotateAt(c, 45, x, y);
    }
    c.restore();
    c.fillStyle = center; c.globalAlpha = a;
    circle(c, x, y, r * 0.3);
    c.fillStyle = "#b35c00"; c.globalAlpha = Math.max(0, Math.min(255, Math.trunc(64 * alpha))) / 255;
    circle(c, x + r * 0.07, y + r * 0.07, r * 0.16);
    c.globalAlpha = 1;
  }

  function drawBonus(c, t) {
    const x = cx(bonus), y = cy(bonus);
    const blink = bonusTimer < 2 && (Math.trunc(bonusTimer * 8) & 1) === 0;
    const r = cell * 0.55 * (1 + 0.1 * Math.sin(t * 9));
    // Glow
    c.fillStyle = "rgba(255,255,255,0.267)";
    circle(c, x, y, r * 1.25);
    if (!blink) {
      c.save();
      rotateAt(c, t * 120, x, y);
      for (let i = 0; i < 8; i++) {
        c.fillStyle = RAINBOW[i];
        oval(c, x - r * 0.22, y - r, x + r * 0.22, y - r * 0.15);
        rotateAt(c, 45, x, y);
      }
      c.restore();
      c.fillStyle = "#ffffff";
      circle(c, x, y, r * 0.3);
      c.fillStyle = "#ffc93c";
      circle(c, x, y, r * 0.2);
    }
    // Zeitring
    const frac = Math.max(0, Math.min(1, bonusTimer / BONUS_TIME));
    if (frac > 0) {
      c.strokeStyle = "#ffffff"; c.globalAlpha = 230 / 255; c.lineWidth = cell * 0.08;
      c.beginPath(); c.arc(x, y, r * 1.3, -90 * DEG, (-90 + 360 * frac) * DEG); c.stroke();
      c.globalAlpha = 1;
    }
  }

  function drawBush(c, b, age) {
    const x = cx(b), y = cy(b);
    const s = Math.min(1, age * 2.5);
    const pop = age < 0.4 ? 1 + 0.3 * Math.sin(age * 7.85) : 1;
    const r = cell * 0.48 * s * pop;
    if (r < 1) return;
    c.fillStyle = "rgba(0,0,0,0.188)";
    circle(c, x + cell * 0.06, y + cell * 0.1, r);
    // Dornen
    c.strokeStyle = "#4a1238"; c.lineWidth = cell * 0.06;
    for (let i = 0; i < 8; i++) {
      const ang = i * 0.785 + 0.3;
      line(c, x + Math.cos(ang) * r * 0.6, y + Math.sin(ang) * r * 0.6,
        x + Math.cos(ang) * r * 1.15, y + Math.sin(ang) * r * 1.15);
    }
    c.fillStyle = "#2f5d3a";
    circle(c, x, y, r * 0.85);
    c.fillStyle = "#3f7a4a";
    circle(c, x - r * 0.3, y - r * 0.25, r * 0.45);
    circle(c, x + r * 0.32, y - r * 0.1, r * 0.4);
    circle(c, x, y + r * 0.3, r * 0.42);
    // dunkle Beeren + Warnpuls
    c.fillStyle = "#b0154a";
    circle(c, x - r * 0.25, y + r * 0.15, r * 0.13);
    circle(c, x + r * 0.3, y + r * 0.3, r * 0.13);
    circle(c, x + r * 0.1, y - r * 0.4, r * 0.13);
    if (age < 1.5) {
      c.strokeStyle = "#ff3355";
      c.globalAlpha = Math.max(0, Math.min(255, Math.trunc(200 * (1 - age / 1.5)))) / 255;
      ring(c, x, y, r * (1.2 + age * 0.6));
      c.globalAlpha = 1;
    }
  }

  function drawPeace(c, x, y, r, color, rot) {
    c.save();
    rotateAt(c, rot, x, y);
    c.strokeStyle = color; c.lineWidth = r * 0.18;
    ring(c, x, y, r);
    line(c, x, y - r, x, y + r);
    line(c, x, y, x - r * 0.707, y + r * 0.707);
    line(c, x, y, x + r * 0.707, y + r * 0.707);
    c.restore();
  }

  function drawCaterpillar(c, t) {
    const p = started ? Math.max(0, Math.min(1, stepTimer / interval)) : 0;
    const r = cell * 0.47;
    // Körper vom Schwanz zum Kopf
    for (let k = len - 1; k >= 1; k--) {
      const cur = seg(k);
      const from = k < len - 1 ? seg(k + 1) : lastGrew ? cur : oldTail;
      const x = cx(from) + (cx(cur) - cx(from)) * p;
      const y = cy(from) + (cy(cur) - cy(from)) * p;
      const wob = 1 + 0.07 * Math.sin(t * 7 - k * 0.7);
      const rr = r * wob * (k === len - 1 ? 0.8 : 1);
      c.fillStyle = "rgba(0,0,0,0.188)";
      circle(c, x + cell * 0.06, y + cell * 0.1, rr);
      c.fillStyle = RAINBOW[k % RAINBOW.length];
      circle(c, x, y, rr);
      c.fillStyle = "rgba(255,255,255,0.333)";
      circle(c, x - rr * 0.3, y - rr * 0.3, rr * 0.35);
      if (k % 3 === 0) {
        // kleines weißes Blümchen auf dem Rücken
        c.fillStyle = "rgba(255,255,255,0.933)";
        const pr = rr * 0.2;
        for (let j = 0; j < 5; j++) {
          const ang = j * 1.2566 + t * 1.5;
          circle(c, x + Math.cos(ang) * pr * 1.4, y + Math.sin(ang) * pr * 1.4, pr);
        }
        c.fillStyle = "#ffd93d";
        circle(c, x, y, pr);
      }
    }
    // Kopf
    const hc = seg(0);
    const from = len > 1 ? seg(1) : hc;
    const hx = cx(from) + (cx(hc) - cx(from)) * p;
    const hy = cy(from) + (cy(hc) - cy(from)) * p;
    const hr = r * 1.15 * (1 + 0.18 * chomp);
    c.save();
    rotateAt(c, dirAngle, hx, hy);
    // Fühler mit Blüten
    c.strokeStyle = "#3d1f5e"; c.lineWidth = cell * 0.07;
    const sway = Math.sin(t * 6) * hr * 0.15;
    line(c, hx + hr * 0.3, hy - hr * 0.6, hx - hr * 0.2 + sway, hy - hr * 1.35);
    line(c, hx + hr * 0.3, hy + hr * 0.6, hx - hr * 0.2 - sway, hy + hr * 1.35);
    drawDaisy(c, hx - hr * 0.2 + sway, hy - hr * 1.35, hr * 0.3, t * 90, "#ff6fb5", "#ffd93d", 1);
    drawDaisy(c, hx - hr * 0.2 - sway, hy + hr * 1.35, hr * 0.3, -t * 90, "#00bbf9", "#ffd93d", 1);
    // Kopfkugel
    c.fillStyle = "rgba(0,0,0,0.188)";
    circle(c, hx + cell * 0.06, hy + cell * 0.1, hr);
    c.fillStyle = "#ffc93c";
    circle(c, hx, hy, hr);
    // Stirnband (Regenbogen-Streifen quer zur Laufrichtung)
    let l = hx - hr * 0.42, top = hy - hr * 0.97, rt = hx - hr * 0.18, bot = hy + hr * 0.97;
    c.fillStyle = "#ff5e7e"; roundRectPath(c, l, top, rt - l, bot - top, hr * 0.1); c.fill();
    l += hr * 0.12; top += hr * 0.06; bot -= hr * 0.06;
    c.fillStyle = "#9b5de5"; c.fillRect(l, top, hr * 0.08, bot - top);
    // runde Hippie-Brille
    c.strokeStyle = "#3d1f5e"; c.lineWidth = cell * 0.05;
    c.fillStyle = "rgba(255,159,214,0.8)";
    circle(c, hx + hr * 0.35, hy - hr * 0.38, hr * 0.27);
    circle(c, hx + hr * 0.35, hy + hr * 0.38, hr * 0.27);
    ring(c, hx + hr * 0.35, hy - hr * 0.38, hr * 0.27);
    ring(c, hx + hr * 0.35, hy + hr * 0.38, hr * 0.27);
    line(c, hx + hr * 0.35, hy - hr * 0.11, hx + hr * 0.35, hy + hr * 0.11);
    c.fillStyle = "#3d1f5e";
    circle(c, hx + hr * 0.42, hy - hr * 0.38, hr * 0.09);
    circle(c, hx + hr * 0.42, hy + hr * 0.38, hr * 0.09);
    // Lächeln / Mampfen
    if (chomp > 0.1) {
      c.fillStyle = "#8b1e3f";
      oval(c, hx + hr * 0.62, hy - hr * 0.25 * chomp, hx + hr * 0.9, hy + hr * 0.25 * chomp);
    } else {
      c.beginPath(); c.ellipse(hx + hr * 0.6, hy, hr * 0.25, hr * 0.3, 0, -60 * DEG, 60 * DEG); c.stroke();
    }
    // Wangen
    c.fillStyle = "rgba(255,94,126,0.4)";
    circle(c, hx + hr * 0.55, hy - hr * 0.68, hr * 0.13);
    circle(c, hx + hr * 0.55, hy + hr * 0.68, hr * 0.13);
    c.restore();
  }

  const game = {
    info: { id: 1, key: "flowerpower", title: "Flower Power", inspiredBy: "Snake (1976)",
      howToDe: "Wische, um die Blumenraupe zu lenken – sammle Blüten, meide Dornen, Rand und dich selbst.",
      howToEn: "Swipe to steer the flower caterpillar – collect blossoms, avoid thorns, walls and yourself." },
    theme: { bg: BG, panel: "rgba(91,42,134,0.8)", text: "#fff4d6", accent: ACCENT, accent2: ACCENT2, font: "bold cursive" },
    portrait: false,
    song: { bpm: 112, bpmMax: 152, root: 60, scale: Scales.MIXOLYDIAN,
      progression: [0, 6, 3, 0, 0, 6, 4, 4],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.SHUFFLE, bassStyle: BassStyle.WALK,
      swing: 0.3, density: 0.6, leadOctave: 1, echo: 0.25, vibrato: 0.4, seed: SONG_SEED },
    sfx: [
      { wave: Wave.PULSE25, f0: 660, f1: 990, dur: 0.12, vol: 0.24, arp: [0, 4, 7] },                       // 0 Blüte gefressen
      { wave: Wave.PULSE50, f0: 523, f1: 1046, dur: 0.42, vol: 0.26, arp: [0, 4, 7, 12, 16, 19], vibrato: 0.3 }, // 1 Regenbogenblüte
      { wave: Wave.TRI, f0: 520, f1: 620, dur: 0.04, vol: 0.14 },                                            // 2 Richtungswechsel
      { wave: Wave.NOISE, f0: 1400, f1: 90, dur: 0.6, vol: 0.34, noise: 0.7, crush: 0.4 },                   // 3 Aua / Ende
      { wave: Wave.SAW, f0: 180, f1: 110, dur: 0.22, vol: 0.18, crush: 0.3 },                                // 4 Dornbusch wächst
      { wave: Wave.SINE, f0: 880, f1: 1320, dur: 0.3, vol: 0.2, arp: [0, 7, 12, 7, 12], vibrato: 0.5 },      // 5 Groovy
      { wave: Wave.PULSE12, f0: 440, f1: 330, dur: 0.18, vol: 0.18 }                                         // 6 Bonus verwelkt
    ],
    host: null,

    reset() {
      host = this.host;
      const u = host.u, w = host.w, h = host.h;
      cell = u * 0.068;
      const top = h * 0.13, bottom = h * 0.97;
      const left = w * 0.055, right = w * 0.945;
      rows = Math.min(Math.trunc((bottom - top) / cell), 40);
      cols = Math.min(Math.trunc((right - left) / cell), Math.trunc(MAXC / Math.max(rows, 1)));
      offX = left + ((right - left) - cols * cell) / 2;
      offY = top + ((bottom - top) - rows * cell) / 2;
      fieldL = offX; fieldT = offY; fieldW = cols * cell; fieldH = rows * cell;
      swirlX = w * 0.5; swirlY = h * 0.55; swirlR = w;
      borderW = cell * 0.22;
      borderGrad = null; borderCtx = null;
      fontCache = "bold " + (u * 0.07) + "px cursive";

      occ.fill(0); bush.fill(0);
      bushN = 0;
      len = 3; head = 2;
      const sy = Math.trunc(rows / 2), sx = Math.max(4, Math.trunc(cols / 5));
      for (let k = 0; k < len; k++) {
        const c = sy * cols + (sx - (len - 1 - k));
        buf[k] = c; occ[c]++;
      }
      oldTail = buf[0]; lastGrew = true;
      pendingGrow = 0; dir = 0; dirAngle = 0; qn = 0;
      food = NONE; bonus = NONE; bonusTimer = 0;
      placeFood();
      interval = INTERVAL0; stepTimer = 0;
      grace = 1.4; started = false;
      eaten = 0; chomp = 0; dead = false; groovyIdx = 0;
      tId = -1; swiped = false;

      for (let i = 0; i < PETALS; i++) {
        pX[i] = host.rnd.nextFloat() * w; pY[i] = host.rnd.nextFloat() * h;
        pV[i] = u * (0.02 + host.rnd.nextFloat() * 0.04);
        pR[i] = host.rnd.nextFloat() * 360;
      }
    },

    update(dt) {
      if (dead) return;
      const u = host.u;
      chomp = Math.max(0, chomp - dt * 4);
      foodAge += dt;
      for (let i = 0; i < bushN; i++) bushAge[i] += dt;

      // Deko
      for (let i = 0; i < PETALS; i++) {
        pY[i] += pV[i] * dt; pX[i] += Math.sin(host.time * 0.8 + i) * u * 0.02 * dt; pR[i] += 40 * dt;
        if (pY[i] > host.h + u * 0.03) { pY[i] = -u * 0.03; pX[i] = host.rnd.nextFloat() * host.w; }
      }

      // Bonus-Blüte
      if (bonus !== NONE) {
        bonusTimer -= dt;
        if (bonusTimer <= 0) {
          host.burst(cx(bonus), cy(bonus), "#b0a0c0", 10);
          host.sfx(6); bonus = NONE;
        }
      }

      // Richtungswinkel weich nachführen
      const target = dir * 90;
      let diff = target - dirAngle;
      while (diff > 180) diff -= 360;
      while (diff < -180) diff += 360;
      dirAngle += diff * Math.min(1, dt * 18);

      if (!started) {
        grace -= dt;
        if (grace <= 0 || qn > 0) { started = true; stepTimer = interval; }
        return;
      }

      stepTimer += dt;
      while (stepTimer >= interval && !dead) {
        stepTimer -= interval;
        step();
      }
    },

    intensity() { return Math.max(0, Math.min(1, (INTERVAL0 - interval) / (INTERVAL0 - INTERVAL_MIN))); },

    touchDown(id, x, y) {
      if (tId !== -1) return;
      tId = id; tSX = x; tSY = y; swiped = false;
    },

    touchMove(id, x, y) {
      if (id !== tId) return;
      const dx = x - tSX, dy = y - tSY;
      const th = host.u * 0.045;
      if (Math.abs(dx) > th || Math.abs(dy) > th) {
        pushDir(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : 2) : (dy > 0 ? 1 : 3));
        tSX = x; tSY = y; swiped = true;
      }
    },

    touchUp(id, x, y) {
      if (id !== tId) return;
      tId = -1;
      if (swiped || dead) return;
      // Tipp als Alternative: zur Tippstelle hin abbiegen
      const hc = seg(0), hx = cx(hc), hy = cy(hc);
      const cur = qn > 0 ? queue[qn - 1] : dir;
      if (cur === 0 || cur === 2) pushDir(y > hy ? 1 : 3);
      else pushDir(x > hx ? 0 : 2);
    },

    render(c) {
      const t = host.time;
      const u = host.u;

      // --- psychedelischer Wirbel-Hintergrund ---
      c.globalAlpha = 1;
      c.fillStyle = BG;
      c.fillRect(0, 0, host.w, host.h);
      c.save();
      rotateAt(c, t * 9, swirlX, swirlY);
      for (let i = 0; i < 24; i++) {
        c.fillStyle = SWIRL[i % SWIRL.length];
        c.beginPath();
        c.moveTo(swirlX, swirlY);
        c.arc(swirlX, swirlY, swirlR, i * 15 * DEG, (i * 15 + 15.5) * DEG);
        c.closePath();
        c.fill();
      }
      c.restore();
      // pulsierende Ringe
      c.lineCap = "round";
      c.lineWidth = u * 0.025;
      for (let i = 0; i < 5; i++) {
        const r = ((t * 0.12 + i * 0.2) % 1) * host.w * 0.7;
        const a = Math.max(0, Math.min(255, Math.trunc(60 * (1 - r / (host.w * 0.7)))));
        if (a === 0 || r <= 0) continue;
        c.strokeStyle = RAINBOW[i * 2 % RAINBOW.length];
        c.globalAlpha = a / 255;
        ring(c, swirlX, swirlY, r);
      }
      c.globalAlpha = 1;
      // Peace-Zeichen im oberen Band (Deko)
      drawPeace(c, host.w * 0.12, host.h * 0.065, u * 0.04, "rgba(255,201,60,0.4)", t * 30);
      drawPeace(c, host.w * 0.78, host.h * 0.065, u * 0.04, "rgba(255,111,181,0.4)", -t * 30);

      // --- Blumenwiese ---
      c.fillStyle = "#9ed98f";
      roundRectPath(c, fieldL, fieldT, fieldW, fieldH, cell * 0.4);
      c.fill();
      c.fillStyle = "#b5e6a3";
      c.beginPath();
      for (let y = 0; y < rows; y++) for (let x = y & 1; x < cols; x += 2) c.rect(offX + x * cell, offY + y * cell, cell, cell);
      c.fill();
      // Regenbogen-Rand
      const tl = fieldL - borderW * 0.5, tt = fieldT - borderW * 0.5;
      const tr = fieldL + fieldW + borderW * 0.5, tb = fieldT + fieldH + borderW * 0.5;
      if (borderCtx !== c) {
        borderCtx = c;
        borderGrad = c.createLinearGradient(fieldL, 0, fieldL + fieldW, 0);
        for (let i = 0; i < RAINBOW.length; i++) borderGrad.addColorStop(i / (RAINBOW.length - 1), RAINBOW[i]);
      }
      c.strokeStyle = borderGrad; c.lineWidth = borderW;
      roundRectPath(c, tl, tt, tr - tl, tb - tt, cell * 0.5);
      c.stroke();
      // Eck-Blümchen
      const cr = cell * 0.32;
      drawDaisy(c, tl, tt, cr, t * 40, "#ffffff", "#ff9f43", 1);
      drawDaisy(c, tr, tt, cr, -t * 40, "#ffffff", "#ff9f43", 1);
      drawDaisy(c, tl, tb, cr, -t * 40, "#ffffff", "#ff9f43", 1);
      drawDaisy(c, tr, tb, cr, t * 40, "#ffffff", "#ff9f43", 1);

      // --- Dornbüsche ---
      for (let i = 0; i < bushN; i++) drawBush(c, bushCells[i], bushAge[i]);

      // --- Futter ---
      if (food !== NONE) {
        const s = Math.min(1, foodAge * 4);
        const bob = Math.sin(t * 4) * cell * 0.05;
        c.fillStyle = "rgba(0,0,0,0.2)";
        oval(c, cx(food) - cell * 0.3, cy(food) + cell * 0.28, cx(food) + cell * 0.3, cy(food) + cell * 0.42);
        drawDaisy(c, cx(food), cy(food) + bob, cell * 0.42 * s * (1 + 0.06 * Math.sin(t * 6)), t * 50,
          "#ffffff", "#ffd93d", s);
      }
      if (bonus !== NONE) drawBonus(c, t);

      // --- Raupe ---
      drawCaterpillar(c, t);

      // --- Startfrist-Hinweis ---
      if (!started) {
        const hc = seg(0);
        const a = 0.5 + 0.5 * Math.sin(t * 8);
        c.font = fontCache;
        c.textAlign = "center";
        c.fillStyle = ACCENT;
        c.globalAlpha = Math.trunc(255 * (0.6 + 0.4 * a)) / 255;
        c.fillText(grace > 0.7 ? "Peace & Love" : "Swipe!", host.w * 0.5, host.h * 0.42);
        // Pfeil vor dem Kopf
        c.strokeStyle = "#ffffff"; c.globalAlpha = Math.trunc(255 * a) / 255; c.lineWidth = cell * 0.12;
        const ax = cx(hc) + cell * 1.1, ay = cy(hc);
        line(c, ax, ay, ax + cell * 0.8, ay);
        line(c, ax + cell * 0.8, ay, ax + cell * 0.5, ay - cell * 0.3);
        line(c, ax + cell * 0.8, ay, ax + cell * 0.5, ay + cell * 0.3);
        c.globalAlpha = 1;
      }

      // --- fallende Blütenblätter (vorne, dezent) ---
      for (let i = 0; i < PETALS; i++) {
        c.save();
        rotateAt(c, pR[i], pX[i], pY[i]);
        c.fillStyle = RAINBOW[i % RAINBOW.length]; c.globalAlpha = 110 / 255;
        oval(c, pX[i] - u * 0.012, pY[i] - u * 0.006, pX[i] + u * 0.012, pY[i] + u * 0.006);
        c.restore();
      }
      c.globalAlpha = 1;
    },

    // nur für Test-Bots
    debug() {
      const body = [];
      for (let k = 0; k < len; k++) body.push(seg(k));
      const bushes = [];
      for (let i = 0; i < bushN; i++) bushes.push(bushCells[i]);
      return { cols, rows, body, bushes, food, bonus, bonusTimer, dir, queued: qn, pendingGrow, started, eaten };
    }
  };
  Arcade.register(game);
})();
