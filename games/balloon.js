"use strict";
(function () {
  // Hit the Balloon – Portierung von games/HitTheBalloon.kt
  const PI = Math.PI, TAU = Math.PI * 2;

  // ---------------------------------------------------------------- Typen
  const T_SMALL = 0, T_MED = 1, T_LARGE = 2, T_CLUSTER = 3, T_SPIKY = 4, T_GOLD = 5, T_HEART = 6;

  // ---------------------------------------------------------------- Farben
  const balMain = ["#ff3b4e", "#ff9a1f", "#ffd620", "#3dd16b", "#2f8bff", "#9b5cff", "#ff5fb8"];
  function shade(c, f) {
    const n = parseInt(c.slice(1), 16);
    const r = Math.trunc(((n >> 16) & 255) * f), g = Math.trunc(((n >> 8) & 255) * f), b = Math.trunc((n & 255) * f);
    return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  const balDark = balMain.map(c => shade(c, 0.72));
  const balLine = balMain.map(c => shade(c, 0.45));
  const flagCols = ["#ff3b4e", "#ffd620", "#2f8bff", "#3dd16b", "#ff9a1f", "#ff5fb8"];
  const GOLD = "#ffc72c", GOLD_D = "#c98a00";
  const SPIKE = "#3a2348", SPIKE_D = "#1c0f26";
  const HEART = "#ff6fa8", HEART_D = "#d43c7a";
  const GOLD_L = shade(GOLD, 0.45), HEART_L = shade(HEART, 0.45);
  const STRING_COL = "rgba(74,58,58,0.6667)", SPIKY_STRING = "rgba(42,26,42,0.8)";
  const WHITE = "#ffffff", DANGER = "#ff2040";

  // ---------------------------------------------------------------- Ballons
  const MAX = 56;
  const bOn = new Array(MAX).fill(false);
  const bType = new Int32Array(MAX);
  const bX = new Float64Array(MAX), bY = new Float64Array(MAX), bR = new Float64Array(MAX);
  const bVx = new Float64Array(MAX), bVy = new Float64Array(MAX), bPh = new Float64Array(MAX);
  const bCol = new Int32Array(MAX);
  const bN = new Int32Array(MAX);          // Anzahl Ballons in einer Traube
  const bAge = new Float64Array(MAX);
  const bSubCol = new Int32Array(MAX * 5); // Farben der Traubenballons

  // ---------------------------------------------------------------- Plopp-Ringe
  const RMAX = 20;
  const rX = new Float64Array(RMAX), rY = new Float64Array(RMAX), rR = new Float64Array(RMAX), rT = new Float64Array(RMAX);
  const rC = new Array(RMAX).fill(WHITE);

  // ---------------------------------------------------------------- Wolken
  const CL = 6;
  const cX = new Float64Array(CL), cY = new Float64Array(CL), cS = new Float64Array(CL), cV = new Float64Array(CL);

  // Traubenversatz (Einheitskreis), für bis zu 5 Ballons
  const subDx = [-0.55, 0.55, 0, -0.9, 0.9];
  const subDy = [-0.2, -0.2, -0.85, 0.35, 0.35];

  // ---------------------------------------------------------------- Zustand
  let t = 0, diff = 0, spawnT = 0, lives = 3, escaped = 0;
  const MAX_ESC = 5;
  let combo = 0, comboT = 0, dead = false, wheelA = 0, escFlash = 0, hurtFlash = 0, lifeFlash = 0, lastBand = 0;

  let skyGrad = null, skyCtx = null, skyH = -1;

  // ---------------------------------------------------------------- Zeichenhelfer
  function disc(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function ringPath(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function ovalPath(c, l, top, r, b) { c.beginPath(); c.ellipse((l + r) * 0.5, (top + b) * 0.5, (r - l) * 0.5, (b - top) * 0.5, 0, 0, TAU); }
  function oval(c, l, top, r, b) { ovalPath(c, l, top, r, b); c.fill(); }
  function rrPath(c, l, top, r, b, rad) {
    const q = Math.min(rad, (r - l) * 0.5, (b - top) * 0.5);
    c.beginPath();
    c.moveTo(l + q, top);
    c.arcTo(r, top, r, b, q);
    c.arcTo(r, b, l, b, q);
    c.arcTo(l, b, l, top, q);
    c.arcTo(l, top, r, top, q);
    c.closePath();
  }
  function tri(c, x0, y0, x1, y1, x2, y2) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); c.fill(); }
  function heartPath(c, cx, cy, s) {
    c.beginPath();
    c.moveTo(cx, cy + s * 0.55);
    c.bezierCurveTo(cx - s * 1.1, cy - s * 0.15, cx - s * 0.5, cy - s * 0.95, cx, cy - s * 0.35);
    c.bezierCurveTo(cx + s * 0.5, cy - s * 0.95, cx + s * 1.1, cy - s * 0.15, cx, cy + s * 0.55);
    c.closePath();
  }

  const game = {
    info: {
      id: 14, key: "balloon", title: "Hit the Balloon", inspiredBy: "Pang (1989)",
      howToDe: "Tippe auf die Ballons, aber nie auf die Stachel-Ballons mit Totenkopf!",
      howToEn: "Tap the balloons to pop them, but never tap the spiky skull balloons!"
    },
    theme: { bg: "#5bb8f0", panel: "rgba(184,38,74,0.8667)", text: "#ffffff", accent: "#ffd23f", accent2: "#ff4f7b", font: "bold sans-serif" },
    portrait: false,
    // Jahrmarkt-Walzer in Dur, Drehorgel-artige Pulswellen, Umpa-Bass
    song: {
      bpm: 138, bpmMax: 178, root: 60, scale: Scales.MAJOR,
      progression: [0, 0, 4, 4, 3, 0, 4, 0],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.WALTZ, bassStyle: BassStyle.OOMPAH,
      swing: 0.1, density: 0.6, leadOctave: 1, echo: 0.18, vibrato: 0.45, seed: 1414
    },
    sfx: [
      { wave: Wave.PULSE50, f0: 2400, f1: 600, dur: 0.06, vol: 0.26, noise: 0.65 },                 // 0 Plopp klein
      { wave: Wave.PULSE50, f0: 1500, f1: 320, dur: 0.08, vol: 0.28, noise: 0.7 },                  // 1 Plopp mittel
      { wave: Wave.PULSE50, f0: 900, f1: 150, dur: 0.11, vol: 0.30, noise: 0.75 },                  // 2 Plopp groß
      { wave: Wave.SAW, f0: 220, f1: 55, dur: 0.45, vol: 0.32, noise: 0.35, crush: 0.5 },           // 3 Stachel-Treffer
      { wave: Wave.PULSE25, f0: 900, f1: 220, dur: 0.5, vol: 0.2, vibrato: 0.6 },                   // 4 Ballon entwischt
      { wave: Wave.PULSE25, f0: 1046, f1: 1046, dur: 0.3, vol: 0.24, arp: [0, 4, 7, 12, 16] },      // 5 Goldballon
      { wave: Wave.TRI, f0: 523, f1: 523, dur: 0.35, vol: 0.3, arp: [0, 7, 12, 19] },               // 6 Extraleben
      { wave: Wave.PULSE50, f0: 660, f1: 660, dur: 0.8, vol: 0.28, arp: [12, 7, 4, 0, -5, -12] }    // 7 Spielende
    ],
    host: null,

    // ==================================================================
    reset() {
      const host = this.host, w = host.w, h = host.h, u = host.u;
      skyGrad = null;
      bOn.fill(false); rT.fill(0);
      for (let i = 0; i < CL; i++) {
        cX[i] = host.rnd.nextFloat() * w;
        cY[i] = h * (0.16 + host.rnd.nextFloat() * 0.32);
        cS[i] = u * (0.05 + host.rnd.nextFloat() * 0.05);
        cV[i] = u * (0.01 + host.rnd.nextFloat() * 0.025);
      }
      t = 0; diff = 0; spawnT = 1.6;   // Schonfrist
      lives = 3; escaped = 0; combo = 0; comboT = 0;
      dead = false; wheelA = 0; escFlash = 0; hurtFlash = 0; lifeFlash = 0; lastBand = 0;
    },

    // ==================================================================
    update(dt) {
      if (dead) return;
      const host = this.host, u = host.u, w = host.w, h = host.h;
      t += dt;
      diff = Math.min(1, t / 95);
      wheelA += dt * 0.18;
      escFlash = Math.max(0, escFlash - dt * 2.5);
      hurtFlash = Math.max(0, hurtFlash - dt * 2);
      lifeFlash = Math.max(0, lifeFlash - dt * 1.5);
      if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }

      for (let k = 0; k < CL; k++) {
        cX[k] += cV[k] * dt;
        if (cX[k] - cS[k] * 3 > w) cX[k] = -cS[k] * 3;
      }
      for (let k = 0; k < RMAX; k++) if (rT[k] > 0) rT[k] -= dt * 3.2;

      // Spawnen
      spawnT -= dt;
      if (spawnT <= 0) {
        spawnOne(host);
        if (diff > 0.35 && host.rnd.nextFloat() < diff * 0.45) spawnOne(host);
        if (diff > 0.75 && host.rnd.nextFloat() < 0.2) spawnOne(host);
        spawnT = (1.05 - 0.6 * diff) * (0.75 + host.rnd.nextFloat() * 0.5);
      }

      // Kleine Belohnungs-Popups bei Fortschritt
      const band = Math.trunc(t / 30);
      if (band > lastBand) { lastBand = band; host.popup(w * 0.45, h * 0.3, "FASTER!", this.theme.accent); }

      // Bewegung
      for (let i = 0; i < MAX; i++) if (bOn[i]) {
        bAge[i] += dt;
        bPh[i] += dt * (bType[i] === T_GOLD ? 5 : 1.6);
        const drift = Math.sin(bPh[i]) * u * (bType[i] === T_GOLD ? 0.22 : 0.035);
        bVx[i] *= Math.exp(-2.2 * dt);
        bX[i] += (bVx[i] + drift) * dt;
        bY[i] += bVy[i] * dt;
        const r = bR[i];
        if (bX[i] < r) { bX[i] = r; bVx[i] = -bVx[i] * 0.5; }
        if (bX[i] > w - r) { bX[i] = w - r; bVx[i] = -bVx[i] * 0.5; }
        const top = bType[i] === T_CLUSTER ? bY[i] + r * 1.2 : bY[i] + r;
        if (top < 0) {
          bOn[i] = false;
          const ty = bType[i];
          if (ty !== T_SPIKY && ty !== T_GOLD && ty !== T_HEART) {
            escaped++;
            escFlash = 1;
            host.sfx(4); host.shake(0.25);
            host.popup(Math.min(Math.max(bX[i], w * 0.08), w * 0.92), h * 0.18, "ESCAPED!", "#ff3b4e");
            combo = 0; comboT = 0;
            if (escaped >= MAX_ESC) { endGame(host); return; }
          }
        }
      }
    },

    // ==================================================================
    touchDown(id, x, y) {
      if (dead) return;
      const u = this.host.u;
      let best = -1, bestD = 9;
      for (let i = 0; i < MAX; i++) if (bOn[i]) {
        const ty = bType[i];
        const hitR = ty === T_SPIKY ? bR[i] * 0.85 : ty === T_CLUSTER ? bR[i] * 2.3 : Math.max(bR[i] * 1.3, u * 0.065);
        const cy = ty === T_CLUSTER ? bY[i] - bR[i] * 0.2 : bY[i];
        const dx = x - bX[i], dy = y - cy;
        const d = Math.sqrt(dx * dx + dy * dy) / hitR;
        // Stachel-Ballons nur, wenn sie wirklich gemeint sind
        const dd = ty === T_SPIKY ? d * 1.15 : d;
        if (d < 1 && dd < bestD) { bestD = dd; best = i; }
      }
      if (best < 0) return;
      pop(this.host, this.theme, best);
    },
    touchMove(id, x, y) {},
    touchUp(id, x, y) {},

    intensity() { return diff; },

    // Nur für Test-Bots
    debug() {
      const balloons = [];
      for (let i = 0; i < MAX; i++) if (bOn[i]) balloons.push({ type: bType[i], x: bX[i], y: bY[i], r: bR[i], vy: bVy[i], age: bAge[i] });
      return { t, lives, escaped, combo, balloons };
    },

    // ==================================================================
    render(c) {
      const host = this.host, w = host.w, h = host.h, u = host.u;
      if (skyGrad === null || skyCtx !== c || skyH !== h) {
        skyCtx = c; skyH = h;
        skyGrad = c.createLinearGradient(0, 0, 0, h);
        skyGrad.addColorStop(0, "#3fa7ee");
        skyGrad.addColorStop(0.55, "#8fd3f7");
        skyGrad.addColorStop(1, "#ffe9b8");
      }
      c.lineCap = "round"; c.lineJoin = "round";
      c.fillStyle = skyGrad; c.fillRect(0, 0, w, h);
      drawSun(c, w * 0.1, h * 0.24, u * 0.075);
      for (let k = 0; k < CL; k++) drawCloud(c, cX[k], cY[k], cS[k]);

      drawWheel(c, h, w * 0.22, h * 0.6, h * 0.27);
      drawTent(c, w * 0.6, h * 0.93, u * 0.5, h * 0.24, h * 0.13, "#e8323f");
      drawTent(c, w * 0.8, h * 0.93, u * 0.3, h * 0.16, h * 0.09, "#2f7bef");
      drawTent(c, w * 0.4, h * 0.93, u * 0.26, h * 0.13, h * 0.08, "#27a85a");

      // Wiese + Zaun
      c.fillStyle = "#5cc264";
      c.fillRect(0, h * 0.92, w, h - h * 0.92);
      c.fillStyle = "#46a651";
      c.fillRect(0, h * 0.96, w, h - h * 0.96);
      c.strokeStyle = "#f6ebd0"; c.lineWidth = u * 0.008;
      line(c, 0, h * 0.935, w, h * 0.935);
      for (let fx = u * 0.03; fx < w; fx += u * 0.09) line(c, fx, h * 0.915, fx, h * 0.97);

      drawBunting(c, w, h, u);

      // Ballons
      for (let i = 0; i < MAX; i++) if (bOn[i]) {
        switch (bType[i]) {
          case T_CLUSTER: drawCluster(c, u, i); break;
          case T_SPIKY: drawSpiky(c, u, bX[i], bY[i], bR[i], bPh[i]); break;
          case T_GOLD: drawBalloon(c, u, bX[i], bY[i], bR[i], GOLD, GOLD_D, GOLD_L, bPh[i], true); break;
          case T_HEART:
            drawBalloon(c, u, bX[i], bY[i], bR[i], HEART, HEART_D, HEART_L, bPh[i], false);
            c.fillStyle = WHITE;
            heartPath(c, bX[i], bY[i] + bR[i] * 0.1, bR[i] * 0.5);
            c.fill();
            break;
          default: { const ci = bCol[i]; drawBalloon(c, u, bX[i], bY[i], bR[i], balMain[ci], balDark[ci], balLine[ci], bPh[i], false); }
        }
      }

      // Plopp-Ringe
      for (let k = 0; k < RMAX; k++) if (rT[k] > 0) {
        const f = 1 - rT[k];
        c.strokeStyle = rC[k];
        c.globalAlpha = Math.min(255, Math.max(0, Math.trunc(rT[k] * 220))) / 255;
        c.lineWidth = u * 0.012 * rT[k] + 1;
        ringPath(c, rX[k], rY[k], rR[k] * (0.4 + f));
        // kleine Strahlen
        for (let j = 0; j < 8; j++) {
          const a = j * (PI / 4);
          const r0 = rR[k] * (0.6 + f * 1.1), r1 = r0 + u * 0.02 * rT[k];
          line(c, rX[k] + Math.cos(a) * r0, rY[k] + Math.sin(a) * r0, rX[k] + Math.cos(a) * r1, rY[k] + Math.sin(a) * r1);
        }
      }
      c.globalAlpha = 1;

      // Bildschirmrand-Effekte
      if (escFlash > 0) {
        c.fillStyle = "#ff3b4e"; c.globalAlpha = Math.trunc(escFlash * 120) / 255;
        c.fillRect(0, 0, w, h * 0.035);
        c.globalAlpha = 1;
      }
      if (hurtFlash > 0) {
        c.strokeStyle = DANGER; c.globalAlpha = Math.trunc(hurtFlash * 160) / 255;
        c.lineWidth = u * 0.05;
        c.strokeRect(0, 0, w, h);
        c.globalAlpha = 1;
      }
      drawHud(c, this.theme, w, h, u);
    }
  };

  // ==================================================================
  function freeSlot() { for (let i = 0; i < MAX; i++) if (!bOn[i]) return i; return -1; }

  function radiusOf(u, type) {
    switch (type) {
      case T_SMALL: return u * 0.045;
      case T_MED: return u * 0.064;
      case T_LARGE: return u * 0.085;
      case T_CLUSTER: return u * 0.04;
      case T_SPIKY: return u * 0.068;
      case T_GOLD: return u * 0.04;
      default: return u * 0.06;
    }
  }

  function speedMul() { return 1 + 1.35 * diff + 0.012 * Math.max(0, t - 90); }

  function spawnOne(host) {
    const i = freeSlot(); if (i < 0) return;
    const rnd = host.rnd;
    const roll = rnd.nextFloat();
    const spikyP = 0.07 + 0.2 * diff;
    const clusterP = 0.06 + 0.08 * diff;
    let type;
    if (t > 6 && roll < spikyP) type = T_SPIKY;
    else if (t > 10 && roll < spikyP + clusterP) type = T_CLUSTER;
    else if (t > 15 && roll < spikyP + clusterP + 0.04) type = T_GOLD;
    else if (lives < 3 && t > 20 && roll < spikyP + clusterP + 0.06) type = T_HEART;
    else {
      const s = rnd.nextFloat();
      const smallP = 0.2 + 0.25 * diff;
      type = s < smallP ? T_SMALL : s < smallP + 0.4 ? T_MED : T_LARGE;
    }
    const r = radiusOf(host.u, type);
    const ext = type === T_CLUSTER ? r * 2 : r;
    const minX = host.w * 0.04 + ext;
    const maxX = host.w * 0.96 - ext;
    bOn[i] = true; bType[i] = type; bR[i] = r;
    bX[i] = minX + rnd.nextFloat() * (maxX - minX);
    bY[i] = host.h + r * 1.3 + (type === T_CLUSTER ? r * 1.5 : 0);
    bVx[i] = 0;
    const sizeF = type === T_SMALL ? 1.3 : type === T_MED ? 1.1 : type === T_LARGE ? 0.9 : type === T_CLUSTER ? 0.8 :
      type === T_SPIKY ? 0.95 : type === T_GOLD ? 1.65 : 1.05;
    bVy[i] = -host.u * (0.19 + rnd.nextFloat() * 0.07) * sizeF * speedMul();
    bPh[i] = rnd.nextFloat() * 6.28;
    bCol[i] = rnd.nextInt(balMain.length);
    bAge[i] = 0;
    if (type === T_CLUSTER) {
      bN[i] = 3 + rnd.nextInt(diff > 0.4 ? 3 : 2);
      for (let k = 0; k < 5; k++) bSubCol[i * 5 + k] = rnd.nextInt(balMain.length);
    }
  }

  function spawnChild(host, x, y, col, vx) {
    const i = freeSlot(); if (i < 0) return;
    bOn[i] = true; bType[i] = T_SMALL; bR[i] = radiusOf(host.u, T_SMALL) * 0.95;
    bX[i] = x; bY[i] = y; bVx[i] = vx;
    bVy[i] = -host.u * (0.24 + host.rnd.nextFloat() * 0.08) * speedMul();
    bPh[i] = host.rnd.nextFloat() * 6.28; bCol[i] = col; bAge[i] = 0;
  }

  function ring(x, y, r, col) {
    let best = 0, bt = 99;
    for (let k = 0; k < RMAX; k++) if (rT[k] < bt) { bt = rT[k]; best = k; }
    rX[best] = x; rY[best] = y; rR[best] = r; rT[best] = 1; rC[best] = col;
  }

  function endGame(host) {
    if (dead) return;
    dead = true;
    host.sfx(7);
    host.shake(0.6);
    host.gameOver();
  }

  function pop(host, theme, i) {
    const x = bX[i], y = bY[i], r = bR[i], ty = bType[i];
    bOn[i] = false;
    if (ty === T_SPIKY) {
      lives--;
      combo = 0; comboT = 0;
      hurtFlash = 1;
      host.sfx(3); host.shake(0.75);
      host.burst(x, y, DANGER, 30);
      host.burst(x, y, SPIKE, 16);
      ring(x, y, r * 1.6, DANGER);
      host.popup(x, y - r, "OUCH!", DANGER);
      if (lives <= 0) endGame(host);
      return;
    }
    combo++; comboT = 1.25;
    const mult = 1 + Math.trunc(Math.min(combo, 20) / 5);
    const base = ty === T_SMALL ? 30 : ty === T_MED ? 20 : ty === T_LARGE ? 10 : ty === T_CLUSTER ? 10 : ty === T_GOLD ? 100 : 25;
    const pts = base * mult;
    host.addScore(pts);
    switch (ty) {
      case T_CLUSTER: {
        host.sfx(1);
        const n = bN[i];
        for (let k = 0; k < n; k++) {
          const sx = x + subDx[k] * r * 1.4;
          const sy = y + subDy[k] * r * 1.4;
          spawnChild(host, sx, sy, bSubCol[i * 5 + k], subDx[k] * host.u * 0.9 + (k - n / 2) * host.u * 0.15);
        }
        host.burst(x, y + r * 1.8, WHITE, 10);
        ring(x, y, r * 2.4, WHITE);
        break;
      }
      case T_GOLD:
        host.sfx(5); host.shake(0.2);
        host.burst(x, y, GOLD, 34);
        host.burst(x, y, WHITE, 12);
        ring(x, y, r * 2.5, GOLD);
        break;
      case T_HEART:
        host.sfx(6);
        if (lives < 3) { lives++; lifeFlash = 1; }
        host.burst(x, y, HEART, 26);
        ring(x, y, r * 2, HEART);
        host.popup(x, y - r * 1.5, "+LIFE", HEART);
        break;
      default:
        host.sfx(ty);          // 0/1/2 = Plopp klein/mittel/groß
        host.burst(x, y, balMain[bCol[i]], ty === T_LARGE ? 26 : 18);
        ring(x, y, r * 1.8, balMain[bCol[i]]);
    }
    host.popup(x, y - r * 0.5, "+" + pts, ty === T_GOLD ? GOLD : WHITE);
    if (combo === 5 || combo === 10 || combo === 15 || combo === 20) {
      host.popup(x, y - r * 2.2, "COMBO x" + mult, theme.accent);
    }
  }

  // ---------------------------------------------------------------- Hintergrund
  function drawSun(c, x, y, r) {
    c.fillStyle = "rgba(255,242,168,0.3333)";
    disc(c, x, y, r * 1.6);
    c.strokeStyle = "rgba(255,224,102,0.6667)"; c.lineWidth = r * 0.12;
    for (let j = 0; j < 12; j++) {
      const a = j * (PI / 6) + t * 0.25;
      line(c, x + Math.cos(a) * r * 1.25, y + Math.sin(a) * r * 1.25, x + Math.cos(a) * r * 1.75, y + Math.sin(a) * r * 1.75);
    }
    c.fillStyle = "#ffe066"; disc(c, x, y, r);
    c.fillStyle = "#fff4b0"; disc(c, x - r * 0.25, y - r * 0.25, r * 0.45);
  }

  function drawCloud(c, x, y, s) {
    c.fillStyle = "rgba(255,255,255,0.8)";
    disc(c, x, y, s);
    disc(c, x - s * 1.1, y + s * 0.3, s * 0.7);
    disc(c, x + s * 1.2, y + s * 0.25, s * 0.8);
    rrPath(c, x - s * 1.8, y + s * 0.1, x + s * 2, y + s * 0.9, s * 0.4);
    c.fill();
  }

  function drawWheel(c, h, cx, cy, r) {
    // Stützen
    c.strokeStyle = "#8a6fb0"; c.lineWidth = r * 0.05;
    line(c, cx, cy, cx - r * 0.6, h * 0.93);
    line(c, cx, cy, cx + r * 0.6, h * 0.93);
    // Ring + Speichen
    c.strokeStyle = "#b49ad8"; c.lineWidth = r * 0.035;
    ringPath(c, cx, cy, r);
    c.lineWidth = r * 0.018;
    ringPath(c, cx, cy, r * 0.82);
    const n = 10;
    for (let j = 0; j < n; j++) {
      const a = wheelA + j * (TAU / n);
      line(c, cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    // Lichter
    for (let j = 0; j < 20; j++) {
      const a = wheelA + j * (PI / 10);
      const on = (Math.trunc(t * 4) + j) % 3 === 0;
      c.fillStyle = on ? "#fff2a0" : "#e0c8ff";
      disc(c, cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * (on ? 0.03 : 0.02));
    }
    // Gondeln (hängen immer senkrecht)
    c.globalAlpha = 200 / 255;
    for (let j = 0; j < n; j++) {
      const a = wheelA + j * (TAU / n);
      const gx = cx + Math.cos(a) * r, gy = cy + Math.sin(a) * r;
      c.fillStyle = flagCols[j % flagCols.length];
      rrPath(c, gx - r * 0.09, gy + r * 0.02, gx + r * 0.09, gy + r * 0.16, r * 0.04); c.fill();
      rrPath(c, gx - r * 0.1, gy - r * 0.01, gx + r * 0.1, gy + r * 0.04, r * 0.02); c.fill();
    }
    c.globalAlpha = 1;
    c.fillStyle = "#8a6fb0"; disc(c, cx, cy, r * 0.07);
  }

  function drawTent(c, cx, baseY, width, roofH, bodyH, col) {
    const hw = width * 0.5;
    const bodyTop = baseY - bodyH;
    const apexY = bodyTop - roofH;
    // Körper mit Streifen
    const stripes = 8;
    const sw = width / stripes;
    for (let s = 0; s < stripes; s++) {
      c.fillStyle = s % 2 === 0 ? col : "#fff7ec";
      c.fillRect(cx - hw + s * sw, bodyTop, sw + 0.5, bodyH);
    }
    // Eingang
    c.fillStyle = "#3a1f2a";
    tri(c, cx - width * 0.1, baseY, cx, bodyTop + bodyH * 0.25, cx + width * 0.1, baseY);
    // Dach mit Streifen (Clip)
    c.save();
    c.beginPath();
    c.moveTo(cx, apexY); c.lineTo(cx + hw * 1.12, bodyTop); c.lineTo(cx - hw * 1.12, bodyTop); c.closePath();
    c.clip();
    const rs = 10;
    for (let s = 0; s < rs; s++) {
      c.fillStyle = s % 2 === 0 ? col : "#fff7ec";
      const x0 = cx - hw * 1.12 + s * (hw * 2.24 / rs);
      const x1 = x0 + hw * 2.24 / rs;
      tri(c, cx, apexY - 2, x1, bodyTop + 1, x0, bodyTop + 1);
    }
    c.restore();
    // Zacken-Bordüre
    c.fillStyle = col;
    c.beginPath();
    const zn = 9;
    const zw = hw * 2.24 / zn;
    for (let z = 0; z < zn; z++) {
      const zx = cx - hw * 1.12 + z * zw;
      c.moveTo(zx, bodyTop); c.lineTo(zx + zw, bodyTop); c.lineTo(zx + zw * 0.5, bodyTop + zw * 0.55); c.closePath();
    }
    c.fill();
    // Fahne
    c.strokeStyle = "#5a3a2a"; c.lineWidth = width * 0.015;
    line(c, cx, apexY, cx, apexY - roofH * 0.35);
    c.fillStyle = "#ffd620";
    const fy = apexY - roofH * 0.35;
    const wave = Math.sin(t * 5 + cx) * width * 0.02;
    tri(c, cx, fy, cx + width * 0.16, fy + roofH * 0.07 + wave, cx, fy + roofH * 0.14);
  }

  function drawBunting(c, w, h, u) {
    for (let ln = 0; ln <= 1; ln++) {
      const y0 = h * (ln === 0 ? 0.015 : 0);
      const sag = h * (ln === 0 ? 0.07 : 0.1);
      const x0 = ln === 0 ? 0 : w * 0.35;
      const x1 = ln === 0 ? w * 0.6 : w;
      const span = x1 - x0;
      c.strokeStyle = "#6b4a3a"; c.lineWidth = u * 0.004;
      c.beginPath();
      c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) * 0.5, y0 + sag * 2, x1, y0);
      c.stroke();
      const n = Math.trunc(span / (u * 0.07));
      const fw = u * 0.022, fh = u * 0.05;
      for (let k = 1; k < n; k++) {
        const f = k / n;
        const x = x0 + span * f;
        const y = y0 + sag * 4 * f * (1 - f);
        const sway = Math.sin(t * 2.2 + k * 0.8 + ln) * u * 0.006;
        c.fillStyle = flagCols[(k + ln * 3) % flagCols.length];
        tri(c, x - fw, y, x + fw, y, x + sway, y + fh);
      }
    }
  }

  // ---------------------------------------------------------------- Ballons
  function drawString(c, u, x, y, len, ph, col) {
    c.strokeStyle = col; c.lineWidth = u * 0.004;
    const sw = len * 0.12;
    c.beginPath();
    c.moveTo(x, y);
    c.quadraticCurveTo(x + Math.sin(ph * 1.3) * sw, y + len * 0.33, x, y + len * 0.5);
    c.quadraticCurveTo(x - Math.sin(ph * 1.3 + 1) * sw, y + len * 0.75, x + Math.sin(ph) * sw * 0.5, y + len);
    c.stroke();
  }

  function drawBalloon(c, u, x, y, r, main, dark, lineCol, ph, sparkle) {
    drawString(c, u, x, y + r * 1.08, r * 2.1, ph, STRING_COL);
    // Knoten
    c.fillStyle = dark;
    tri(c, x, y + r * 0.95, x + r * 0.16, y + r * 1.14, x - r * 0.16, y + r * 1.14);
    // Körper: dunkle Seite, Hauptfarbe, Glanzlichter
    oval(c, x - r * 0.88, y - r, x + r * 0.88, y + r);
    c.fillStyle = main; oval(c, x - r * 0.84, y - r * 0.98, x + r * 0.7, y + r * 0.8);
    c.strokeStyle = lineCol; c.lineWidth = r * 0.05; c.globalAlpha = 140 / 255;
    ovalPath(c, x - r * 0.88, y - r, x + r * 0.88, y + r); c.stroke();
    c.globalAlpha = 1;
    c.fillStyle = "rgba(255,255,255,0.3333)";
    oval(c, x - r * 0.6, y - r * 0.78, x + r * 0.05, y + r * 0.1);
    c.fillStyle = "rgba(255,255,255,0.8667)";
    oval(c, x - r * 0.5, y - r * 0.66, x - r * 0.24, y - r * 0.22);
    disc(c, x - r * 0.2, y - r * 0.72, r * 0.07);
    if (sparkle) {
      const s = r * (0.35 + 0.2 * Math.sin(ph * 3));
      const sx = x + r * 0.55, sy = y - r * 0.75;
      c.fillStyle = WHITE;
      c.beginPath();
      c.moveTo(sx, sy - s); c.lineTo(sx + s * 0.22, sy - s * 0.22); c.lineTo(sx + s, sy);
      c.lineTo(sx + s * 0.22, sy + s * 0.22); c.lineTo(sx, sy + s); c.lineTo(sx - s * 0.22, sy + s * 0.22);
      c.lineTo(sx - s, sy); c.lineTo(sx - s * 0.22, sy - s * 0.22); c.closePath();
      c.fill();
    }
  }

  function drawCluster(c, u, i) {
    const x = bX[i], y = bY[i], r = bR[i], n = bN[i];
    const knotY = y + r * 2.4;
    c.strokeStyle = STRING_COL; c.lineWidth = u * 0.004;
    for (let k = 0; k < n; k++) line(c, x + subDx[k] * r * 1.4, y + subDy[k] * r * 1.4 + r, x, knotY);
    drawString(c, u, x, knotY, r * 2.2, bPh[i], STRING_COL);
    c.fillStyle = WHITE;
    // Schleife am Bündelpunkt
    oval(c, x - r * 0.35, knotY - r * 0.15, x, knotY + r * 0.15);
    oval(c, x, knotY - r * 0.15, x + r * 0.35, knotY + r * 0.15);
    // hinten zuerst (k = 2 oben hinten), damit es plastisch wirkt
    for (let o = 0; o < n; o++) {
      const k = o === 0 && n > 2 ? 2 : o <= 2 && n > 2 ? o - 1 : o;
      const ci = bSubCol[i * 5 + k];
      drawBalloonBody(c, x + subDx[k] * r * 1.4, y + subDy[k] * r * 1.4, r, balMain[ci], balDark[ci]);
    }
  }

  function drawBalloonBody(c, x, y, r, main, dark) {
    c.fillStyle = dark; oval(c, x - r * 0.88, y - r, x + r * 0.88, y + r);
    c.fillStyle = main; oval(c, x - r * 0.84, y - r * 0.98, x + r * 0.7, y + r * 0.8);
    c.fillStyle = "rgba(255,255,255,0.8667)";
    oval(c, x - r * 0.5, y - r * 0.66, x - r * 0.24, y - r * 0.22);
  }

  function drawSpiky(c, u, x, y, r, ph) {
    drawString(c, u, x, y + r * 1.05, r * 1.8, ph, SPIKY_STRING);
    // pulsierender Warnschein
    const pulse = 0.5 + 0.5 * Math.sin(t * 8 + ph);
    c.fillStyle = DANGER; c.globalAlpha = Math.trunc(50 + 60 * pulse) / 255;
    disc(c, x, y, r * (1.35 + 0.1 * pulse));
    c.globalAlpha = 1;
    // Stacheln
    const spikes = 14;
    c.fillStyle = "#b8b0c8";
    c.beginPath();
    for (let k = 0; k < spikes; k++) {
      const a = k * (TAU / spikes) + ph * 0.3;
      const a0 = a - 0.18, a1 = a + 0.18;
      c.moveTo(x + Math.cos(a0) * r * 0.85, y + Math.sin(a0) * r * 0.85);
      c.lineTo(x + Math.cos(a) * r * 1.3, y + Math.sin(a) * r * 1.3);
      c.lineTo(x + Math.cos(a1) * r * 0.85, y + Math.sin(a1) * r * 0.85);
      c.closePath();
    }
    c.fill();
    // Körper
    c.fillStyle = SPIKE_D; disc(c, x, y, r * 0.95);
    c.fillStyle = SPIKE; disc(c, x - r * 0.06, y - r * 0.06, r * 0.85);
    // Totenkopf
    c.fillStyle = "#f4f0e6";
    disc(c, x, y - r * 0.1, r * 0.45);
    rrPath(c, x - r * 0.26, y + r * 0.12, x + r * 0.26, y + r * 0.45, r * 0.08); c.fill();
    c.fillStyle = SPIKE_D;
    disc(c, x - r * 0.17, y - r * 0.12, r * 0.12);
    disc(c, x + r * 0.17, y - r * 0.12, r * 0.12);
    tri(c, x, y + r * 0.02, x + r * 0.06, y + r * 0.14, x - r * 0.06, y + r * 0.14);
    c.strokeStyle = SPIKE_D; c.lineWidth = r * 0.05;
    line(c, x - r * 0.09, y + r * 0.3, x - r * 0.09, y + r * 0.44);
    line(c, x + r * 0.09, y + r * 0.3, x + r * 0.09, y + r * 0.44);
    // rote Augenglut
    c.fillStyle = DANGER; c.globalAlpha = Math.trunc(120 + 120 * pulse) / 255;
    disc(c, x - r * 0.17, y - r * 0.12, r * 0.045);
    disc(c, x + r * 0.17, y - r * 0.12, r * 0.045);
    c.globalAlpha = 1;
    // Glanz
    c.fillStyle = "rgba(255,255,255,0.3333)";
    oval(c, x - r * 0.62, y - r * 0.7, x - r * 0.32, y - r * 0.35);
  }

  // ---------------------------------------------------------------- HUD (unten links)
  function drawHud(c, theme, w, h, u) {
    const px = u * 0.03, py = h * 0.855;
    const pw = u * 0.62, ph = h * 0.12;
    c.fillStyle = "rgba(42,22,48,0.6667)";
    rrPath(c, px, py, px + pw, py + ph, ph * 0.3); c.fill();
    c.strokeStyle = "#ffd620"; c.lineWidth = u * 0.005; c.globalAlpha = 180 / 255;
    c.stroke();
    c.globalAlpha = 1;
    // Leben
    const hs = u * 0.028;
    for (let k = 0; k < 3; k++) {
      const hx = px + u * 0.05 + k * u * 0.07;
      const hy = py + ph * 0.5;
      const on = k < lives;
      const grow = on && k === lives - 1 && lifeFlash > 0 ? 1 + 0.5 * lifeFlash : 1;
      c.fillStyle = on ? "#ff3b5c" : "rgba(255,255,255,0.3333)";
      heartPath(c, hx, hy, hs * grow);
      c.fill();
    }
    // Trennstrich
    c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = u * 0.004;
    line(c, px + u * 0.235, py + ph * 0.2, px + u * 0.235, py + ph * 0.8);
    // Entwisch-Anzeige: verbleibende Ballons
    const br = u * 0.02;
    for (let k = 0; k < MAX_ESC; k++) {
      const bx = px + u * 0.28 + k * u * 0.07;
      const by = py + ph * 0.42;
      if (k < MAX_ESC - escaped) {
        const ci = k % balMain.length;
        const warn = MAX_ESC - escaped <= 2;
        const bob = warn ? Math.sin(t * 10 + k) * u * 0.004 : 0;
        c.strokeStyle = "rgba(255,255,255,0.6667)"; c.lineWidth = u * 0.003;
        line(c, bx, by + br, bx, by + br * 2.3);
        drawBalloonBody(c, bx, by + bob, br, warn ? "#ff3b4e" : balMain[ci], warn ? "#b01e2e" : balDark[ci]);
      } else {
        c.strokeStyle = "rgba(255,255,255,0.5333)"; c.lineWidth = u * 0.005;
        line(c, bx - br * 0.6, by - br * 0.6, bx + br * 0.6, by + br * 0.6);
        line(c, bx + br * 0.6, by - br * 0.6, bx - br * 0.6, by + br * 0.6);
      }
    }
    // Kombo-Leiste
    if (combo >= 2 && comboT > 0) {
      const mult = 1 + Math.trunc(Math.min(combo, 20) / 5);
      c.fillStyle = theme.accent;
      const bw = u * 0.55 * (comboT / 1.25);
      c.fillRect(px + u * 0.035, py - h * 0.02, bw, h * 0.012);
      if (mult > 1) {
        c.fillStyle = WHITE;
        for (let k = 0; k < mult - 1; k++) disc(c, px + u * 0.6 - k * u * 0.025, py - h * 0.035, u * 0.008);
      }
    }
  }

  Arcade.register(game);
})();
