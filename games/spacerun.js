"use strict";
(function () {
  // Space Run – Übertragung von games/SpaceRun.kt
  const MAX_A = 48, NV = 10, MAX_B = 40, MAX_S = 110;
  const TAU = Math.PI * 2;
  const BG = "#05030f", ACCENT = "#3cf2ff", ACCENT2 = "#ff3ca8", WHITE = "#ffffff";

  // Schiff
  let shipX = 0, shipY = 0, targetY = 0;
  let touchId = -1, touchY0 = 0, shipY0 = 0;
  let fireT = 0, shotCount = 0, triple = 0, tilt = 0, dead = false, grace = 0;
  // Welt
  let scroll = 0, spawnT = 0, crystalT = 0, survT = 0, stage = 0, bandTop = 0, bandBot = 0;
  // Asteroiden
  const aOn = new Array(MAX_A).fill(false);
  const aX = new Float32Array(MAX_A), aY = new Float32Array(MAX_A), aVx = new Float32Array(MAX_A), aVy = new Float32Array(MAX_A);
  const aR = new Float32Array(MAX_A), aSize = new Int32Array(MAX_A), aHp = new Int32Array(MAX_A);
  const aRot = new Float32Array(MAX_A), aSpin = new Float32Array(MAX_A), aFlash = new Float32Array(MAX_A);
  const aShape = new Float32Array(MAX_A * NV);
  const vCos = new Float32Array(NV), vSin = new Float32Array(NV);
  for (let k = 0; k < NV; k++) { const a = (k / NV) * TAU; vCos[k] = Math.cos(a); vSin[k] = Math.sin(a); }
  // Kristall (Power-up)
  let cOn = false, cX = 0, cY = 0, cPh = 0;
  // Schüsse
  const bOn = new Array(MAX_B).fill(false);
  const bX = new Float32Array(MAX_B), bY = new Float32Array(MAX_B), bVy = new Float32Array(MAX_B);
  // Sterne
  const sX = new Float32Array(MAX_S), sY = new Float32Array(MAX_S), sD = new Float32Array(MAX_S);
  const sCol = new Array(MAX_S);
  // Nebel
  const NEB_COL = [[0xFF, 0x2A, 0x9A, 0x55], [0x3C, 0x5C, 0xFF, 0x44], [0x22, 0xE0, 0xC8, 0x33]];
  const nebGrad = [null, null, null], nebImg = [null, null, null];
  let nebCtx = null;
  const nebX = new Float32Array(3), nebY = new Float32Array(3), nebR = new Float32Array(3);
  let scanN = 0, scanStep = 0;

  const ptsText = ["", "+100", "+50", "+20"];
  // Brockenfarben je Größe: Linie, Fläche (0x18), Schein (0x40), Krater (0x77)
  const colRock = ["#000000", "#ffd23c", "#9cff5a", "#3cf2ff"];
  const rockRgb = ["0,0,0", "255,210,60", "156,255,90", "60,242,255"];
  const rockFill = rockRgb.map(c => "rgba(" + c + "," + (0x18 / 255) + ")");
  const rockGlow = rockRgb.map(c => "rgba(" + c + "," + (0x40 / 255) + ")");
  const rockCrater = rockRgb.map(c => "rgba(" + c + "," + (0x77 / 255) + ")");
  const FLASH_FILL = "rgba(255,255,255," + (0x88 / 255) + ")";
  const PINK55 = "rgba(255,60,168," + (0x55 / 255) + ")";
  const PINK66 = "rgba(255,60,168," + (0x66 / 255) + ")";
  const PINKAA = "rgba(255,60,168," + (0xAA / 255) + ")";
  const CYAN55 = "rgba(60,242,255," + (0x55 / 255) + ")";
  const CYAN66 = "rgba(60,242,255," + (0x66 / 255) + ")";
  const SCAN = "rgba(0,0,0," + (0x14 / 255) + ")";
  const FLAME = "#ffb03c";

  function spawnRock(host, size, x, y, vx, vy) {
    let i = -1;
    for (let k = 0; k < MAX_A; k++) if (!aOn[k]) { i = k; break; }
    if (i < 0) return -1;
    const u = host.u;
    aOn[i] = true; aSize[i] = size;
    aR[i] = size === 3 ? u * 0.085 : size === 2 ? u * 0.055 : u * 0.032;
    aHp[i] = size === 3 ? 3 : size === 2 ? 2 : 1;
    aX[i] = x; aY[i] = y; aVx[i] = vx; aVy[i] = vy;
    aRot[i] = host.rnd.nextFloat() * 6.28;
    aSpin[i] = (host.rnd.nextFloat() - 0.5) * (4.5 - size);
    aFlash[i] = 0;
    for (let k = 0; k < NV; k++) aShape[i * NV + k] = 0.72 + host.rnd.nextFloat() * 0.38;
    return i;
  }

  function fireBullet(host, vy) {
    for (let i = 0; i < MAX_B; i++) if (!bOn[i]) {
      bOn[i] = true; bX[i] = shipX + host.u * 0.04; bY[i] = shipY; bVy[i] = vy; return;
    }
  }

  function breakRock(host, i) {
    const size = aSize[i], x = aX[i], y = aY[i], vx = aVx[i];
    aOn[i] = false;
    host.addScore(size === 3 ? 20 : size === 2 ? 50 : 100);
    host.popup(x, y - aR[i], ptsText[size], colRock[size]);
    host.burst(x, y, colRock[size], size === 3 ? 28 : 16);
    if (size === 3) { host.sfx(1); host.shake(0.25); } else host.sfx(2);
    if (size > 1) {
      const u = host.u;
      const sp = u * (0.28 + host.rnd.nextFloat() * 0.12);
      spawnRock(host, size - 1, x, y - aR[i] * 0.3, vx * 0.9, -sp);
      spawnRock(host, size - 1, x, y + aR[i] * 0.3, vx * 0.9, sp);
    }
  }

  function die(host) {
    dead = true;
    host.sfx(4); host.shake(1);
    host.burst(shipX, shipY, ACCENT, 40);
    host.burst(shipX, shipY, ACCENT2, 30);
    host.burst(shipX, shipY, WHITE, 20);
    host.gameOver();
  }

  // Android mischt Verlaufsfarben nicht vormultipliziert: Farbe und Deckkraft laufen beide gegen 0.
  // Canvas mischt vormultipliziert, daher Zwischenstufen.
  function buildNebulae(ctx) {
    for (let k = 0; k < 3; k++) {
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, nebR[k]), c = NEB_COL[k];
      for (let s = 0; s <= 8; s++) {
        const f = 1 - s / 8;
        g.addColorStop(s / 8, "rgba(" + Math.round(c[0] * f) + "," + Math.round(c[1] * f) + "," + Math.round(c[2] * f) + "," + (c[3] / 255 * f) + ")");
      }
      nebGrad[k] = g;
      // wenn möglich einmal in halber Auflösung vorzeichnen (weicher Verlauf, spart Füllzeit)
      nebImg[k] = null;
      if (typeof OffscreenCanvas !== "undefined") {
        const half = Math.ceil(nebR[k]), img = new OffscreenCanvas(half * 2, half * 2), c2 = img.getContext("2d");
        c2.scale(half / nebR[k], half / nebR[k]); c2.translate(nebR[k], nebR[k]);
        c2.fillStyle = g; c2.beginPath(); c2.arc(0, 0, nebR[k], 0, TAU); c2.fill();
        nebImg[k] = img;
      }
    }
    nebCtx = ctx;
  }

  function line(ctx, x1, y1, x2, y2) { ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); }

  function drawShip(ctx, host, u) {
    if (grace > 0 && (Math.trunc(host.time * 12) & 1) === 0) return;
    const s = u * 0.04, sw = u * 0.0045;
    ctx.save();
    ctx.translate(shipX, shipY);
    ctx.rotate(tilt * 57.3 * Math.PI / 180);
    // Triebwerksflamme
    const fl = s * (0.9 + 0.5 * Math.sin(host.time * 40) + 0.4 * (scroll / u));
    ctx.beginPath();
    ctx.moveTo(-s * 0.55, -s * 0.28); ctx.lineTo(-s * 0.55 - fl, 0); ctx.lineTo(-s * 0.55, s * 0.28);
    ctx.strokeStyle = PINK66; ctx.lineWidth = sw * 4.5; ctx.stroke();
    ctx.strokeStyle = FLAME; ctx.lineWidth = sw; ctx.stroke();
    // Rumpf
    ctx.beginPath();
    ctx.moveTo(s, 0); ctx.lineTo(-s * 0.7, -s * 0.62); ctx.lineTo(-s * 0.45, 0); ctx.lineTo(-s * 0.7, s * 0.62); ctx.closePath();
    ctx.fillStyle = CYAN55; ctx.fill();
    ctx.strokeStyle = CYAN66; ctx.lineWidth = sw * 4.5; ctx.stroke();
    ctx.strokeStyle = ACCENT; ctx.lineWidth = sw; ctx.stroke();
    ctx.strokeStyle = WHITE; line(ctx, -s * 0.1, 0, s * 0.55, 0);
    ctx.restore();
  }

  const game = {
    info: { id: 8, key: "spacerun", title: "Space Run", inspiredBy: "Asteroids (1979)",
      howToDe: "Ziehe nach oben oder unten zum Steuern – dein Schiff schießt von selbst.",
      howToEn: "Drag up or down to steer – your ship fires on its own." },
    theme: { bg: BG, panel: "rgba(18,10,42,0.8)", text: "#e8f6ff", accent: ACCENT, accent2: ACCENT2, font: "bold monospace" },
    portrait: false,
    song: { bpm: 132, bpmMax: 178, root: 45, scale: Scales.MINOR, progression: [0, 5, 6, 0, 0, 5, 3, 4],
      leadWave: Wave.SAW, bassWave: Wave.TRI, arpWave: Wave.PULSE25, drums: Drums.ROCK, bassStyle: BassStyle.ROOT8,
      swing: 0, density: 0.62, leadOctave: 1, echo: 0.22, vibrato: 0.25, seed: 23 },
    sfx: [
      { wave: Wave.PULSE12, f0: 1500, f1: 600, dur: 0.06, vol: 0.10 },                                  // 0 Schuss
      { wave: Wave.NOISE, f0: 900, f1: 80, dur: 0.45, vol: 0.32, noise: 1, crush: 0.5 },               // 1 großer Brocken platzt
      { wave: Wave.NOISE, f0: 2200, f1: 300, dur: 0.18, vol: 0.24, noise: 0.8, crush: 0.4 },           // 2 kleiner Brocken
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.30, vol: 0.26, arp: [0, 4, 7, 12, 16] },          // 3 Power-up
      { wave: Wave.SAW, f0: 420, f1: 40, dur: 1.0, vol: 0.35, noise: 0.6, crush: 0.6 },                // 4 Schiff zerstört
      { wave: Wave.PULSE50, f0: 220, f1: 880, dur: 0.35, vol: 0.18, vibrato: 0.3 },                    // 5 Warp-Stufe
      { wave: Wave.TRI, f0: 300, f1: 220, dur: 0.05, vol: 0.14 }                                       // 6 Treffer ohne Zerfall
    ],
    host: null,

    reset() {
      const host = this.host, u = host.u, w = host.w, h = host.h;
      bandTop = h * 0.15; bandBot = h * 0.96;
      shipX = w * 0.16; shipY = (bandTop + bandBot) * 0.5; targetY = shipY;
      touchId = -1; fireT = 0.4; shotCount = 0; triple = 0; tilt = 0;
      dead = false; grace = 1.8;
      scroll = u * 0.45; spawnT = 1.6; crystalT = 14; survT = 0; stage = 0;
      aOn.fill(false); bOn.fill(false); cOn = false;
      for (let i = 0; i < MAX_S; i++) {
        sX[i] = host.rnd.nextFloat() * w; sY[i] = host.rnd.nextFloat() * h;
        sD[i] = 0.15 + host.rnd.nextFloat() * host.rnd.nextFloat() * 0.85;
        const a = Math.trunc(60 + sD[i] * 195) / 255;
        sCol[i] = "rgba(" + (i % 7 === 0 ? "255,184,240" : i % 5 === 0 ? "156,232,255" : "255,255,255") + "," + a + ")";
      }
      for (let k = 0; k < 3; k++) {
        nebR[k] = u * (0.55 + 0.25 * k);
        nebX[k] = w * (0.25 + 0.35 * k); nebY[k] = h * (0.3 + 0.25 * (k % 2));
      }
      nebCtx = null;
      scanStep = u * 0.008;
      scanN = Math.trunc(h / scanStep);
    },

    // ------------------------------------------------------------------ Logik
    update(dt) {
      if (dead) return;
      const host = this.host, u = host.u, w = host.w, t = host.time;
      grace -= dt;

      // Tempo steigt stetig
      scroll = u * Math.min(1.45, 0.45 + 0.028 * t);
      const newStage = Math.trunc(t / 15);
      if (newStage > stage) {
        stage = newStage; host.sfx(5);
        host.popup(w * 0.5, host.h * 0.22, "WARP " + (stage + 1), ACCENT2);
      }

      // Überlebenspunkte
      survT += dt;
      if (survT >= 1) { survT -= 1; host.addScore(10); }

      // Schiff
      const prevY = shipY;
      shipY += (targetY - shipY) * Math.min(1, dt * 14);
      const vy = (shipY - prevY) / dt;
      tilt += (Math.max(-3, Math.min(3, vy / u)) * 0.12 - tilt) * Math.min(1, dt * 10);
      triple = Math.max(0, triple - dt);

      // Sterne
      for (let i = 0; i < MAX_S; i++) {
        sX[i] -= scroll * (0.3 + sD[i] * 2.2) * dt;
        if (sX[i] < -u * 0.3) { sX[i] = w + host.rnd.nextFloat() * u * 0.2; sY[i] = host.rnd.nextFloat() * host.h; }
      }
      for (let k = 0; k < 3; k++) {
        nebX[k] -= scroll * (0.06 + 0.04 * k) * dt;
        if (nebX[k] < -nebR[k]) { nebX[k] = w + nebR[k]; nebY[k] = host.h * (0.2 + host.rnd.nextFloat() * 0.6); }
      }

      // Automatisches Feuer
      fireT -= dt;
      if (fireT <= 0) {
        fireT = triple > 0 ? 0.15 : 0.19;
        fireBullet(host, 0);
        if (triple > 0) { fireBullet(host, -u * 0.55); fireBullet(host, u * 0.55); }
        shotCount++;
        if (shotCount % 2 === 0) host.sfx(0);
      }
      const bs = u * 2.4;
      for (let i = 0; i < MAX_B; i++) if (bOn[i]) {
        bX[i] += bs * dt; bY[i] += bVy[i] * dt;
        if (bX[i] > w + u * 0.05 || bY[i] < bandTop - u * 0.05 || bY[i] > host.h) bOn[i] = false;
      }

      // Spawnen
      spawnT -= dt;
      if (spawnT <= 0 && grace < 0.3) {
        spawnT = Math.max(0.38, 1.15 - t * 0.012) * (0.75 + host.rnd.nextFloat() * 0.5);
        const roll = host.rnd.nextFloat();
        const size = roll < 0.55 ? 3 : roll < 0.85 ? 2 : 1;
        const r = size === 3 ? u * 0.085 : size === 2 ? u * 0.055 : u * 0.032;
        const y = bandTop + r + host.rnd.nextFloat() * (bandBot - bandTop - 2 * r);
        const vx = -scroll * (0.75 + host.rnd.nextFloat() * 0.55) * (size === 1 ? 1.25 : 1);
        const vyy = (host.rnd.nextFloat() - 0.5) * u * 0.25;
        spawnRock(host, size, w + r * 1.3, y, vx, vyy);
      }
      crystalT -= dt;
      if (crystalT <= 0 && !cOn) {
        crystalT = 16 + host.rnd.nextFloat() * 8;
        cOn = true; cX = w + u * 0.05; cY = bandTop + u * 0.08 + host.rnd.nextFloat() * (bandBot - bandTop - u * 0.16); cPh = 0;
      }
      if (cOn) {
        cX -= scroll * 0.8 * dt; cPh += dt;
        if (cX < -u * 0.1) cOn = false;
        else {
          const dx = cX - shipX, dy = cY - shipY;
          if (dx * dx + dy * dy < (u * 0.07) * (u * 0.07)) {
            cOn = false; triple = 7; host.sfx(3);
            host.burst(cX, cY, ACCENT2, 30);
            host.popup(cX, cY - u * 0.05, "TRIPLE SHOT", ACCENT2);
            host.addScore(50);
          }
        }
      }

      // Asteroiden bewegen + Kollisionen
      const shipR = u * 0.026;
      for (let i = 0; i < MAX_A; i++) if (aOn[i]) {
        aX[i] += aVx[i] * dt; aY[i] += aVy[i] * dt; aRot[i] += aSpin[i] * dt;
        if (aFlash[i] > 0) aFlash[i] -= dt;
        const r = aR[i];
        if (aY[i] < bandTop + r) { aY[i] = bandTop + r; aVy[i] = Math.abs(aVy[i]); }
        if (aY[i] > bandBot - r) { aY[i] = bandBot - r; aVy[i] = -Math.abs(aVy[i]); }
        if (aX[i] < -r * 2) { aOn[i] = false; continue; }

        // Schüsse
        for (let b = 0; b < MAX_B; b++) if (bOn[b]) {
          const dx = bX[b] - aX[i], dy = bY[b] - aY[i];
          if (dx * dx + dy * dy < r * r * 0.95) {
            bOn[b] = false;
            aHp[i]--; aFlash[i] = 0.08;
            aX[i] += u * 0.01;
            if (aHp[i] <= 0) { breakRock(host, i); break; } else host.sfx(6);
          }
        }
        if (!aOn[i]) continue;

        // Schiff
        if (grace <= 0) {
          const dx = aX[i] - shipX, dy = aY[i] - shipY;
          const rr = r * 0.82 + shipR;
          if (dx * dx + dy * dy < rr * rr) { die(host); return; }
        }
      }
    },

    // ------------------------------------------------------------------ Grafik
    render(ctx) {
      const host = this.host, u = host.u, w = host.w, h = host.h;
      ctx.fillStyle = BG; ctx.fillRect(0, 0, w, h);

      // Nebel
      if (nebCtx !== ctx) buildNebulae(ctx);
      for (let k = 0; k < 3; k++) {
        if (nebImg[k]) { ctx.drawImage(nebImg[k], nebX[k] - nebR[k], nebY[k] - nebR[k], nebR[k] * 2, nebR[k] * 2); continue; }
        ctx.save(); ctx.translate(nebX[k], nebY[k]);
        ctx.fillStyle = nebGrad[k]; ctx.beginPath(); ctx.arc(0, 0, nebR[k], 0, TAU); ctx.fill();
        ctx.restore();
      }

      // Sternenstreifen
      ctx.lineCap = "round"; ctx.lineJoin = "round";
      const streak = scroll / u;
      for (let i = 0; i < MAX_S; i++) {
        const d = sD[i];
        ctx.strokeStyle = sCol[i];
        ctx.lineWidth = u * (0.002 + d * 0.004);
        const len = u * (0.004 + d * d * streak * 0.12);
        line(ctx, sX[i], sY[i], sX[i] + len, sY[i]);
      }

      const sw = u * 0.0045, gw = sw * 4.5;

      // Kristall
      if (cOn) {
        const pr = u * (0.032 + 0.006 * Math.sin(cPh * 8));
        ctx.beginPath();
        ctx.moveTo(cX, cY - pr * 1.3); ctx.lineTo(cX + pr, cY); ctx.lineTo(cX, cY + pr * 1.3); ctx.lineTo(cX - pr, cY); ctx.closePath();
        ctx.fillStyle = PINK55; ctx.fill();
        ctx.strokeStyle = PINK55; ctx.lineWidth = gw; ctx.stroke();
        ctx.strokeStyle = ACCENT2; ctx.lineWidth = sw; ctx.stroke();
        ctx.strokeStyle = WHITE; line(ctx, cX, cY - pr * 1.3, cX, cY + pr * 1.3);
      }

      // Asteroiden
      for (let i = 0; i < MAX_A; i++) if (aOn[i]) {
        const r = aR[i], x = aX[i], y = aY[i];
        const cr = Math.cos(aRot[i]), sr = Math.sin(aRot[i]);
        ctx.beginPath();
        for (let k = 0; k < NV; k++) {
          const m = aShape[i * NV + k] * r;
          const px = (vCos[k] * cr - vSin[k] * sr) * m;
          const py = (vSin[k] * cr + vCos[k] * sr) * m;
          if (k === 0) ctx.moveTo(x + px, y + py); else ctx.lineTo(x + px, y + py);
        }
        ctx.closePath();
        const size = aSize[i];
        const flash = aFlash[i] > 0;
        ctx.fillStyle = flash ? FLASH_FILL : rockFill[size]; ctx.fill();
        ctx.strokeStyle = rockGlow[size]; ctx.lineWidth = gw; ctx.stroke();
        ctx.strokeStyle = flash ? WHITE : colRock[size]; ctx.lineWidth = sw; ctx.stroke();
        // Krater-Strich für Tiefe
        ctx.strokeStyle = rockCrater[size];
        ctx.beginPath(); ctx.arc(x + r * 0.25 * cr, y + r * 0.2 * sr, r * 0.22, 0, TAU); ctx.stroke();
      }

      // Schüsse
      for (let i = 0; i < MAX_B; i++) if (bOn[i]) {
        ctx.strokeStyle = PINK66; ctx.lineWidth = gw; line(ctx, bX[i] - u * 0.03, bY[i], bX[i], bY[i]);
        ctx.strokeStyle = WHITE; ctx.lineWidth = sw; line(ctx, bX[i] - u * 0.025, bY[i], bX[i], bY[i]);
      }

      // Schiff
      if (!dead) drawShip(ctx, host, u);

      // Scanlines (Vektor-Monitor-Feeling)
      ctx.strokeStyle = SCAN; ctx.lineWidth = u * 0.003; ctx.lineCap = "butt";
      ctx.beginPath();
      for (let i = 0; i < scanN; i++) { const y = i * scanStep; ctx.moveTo(0, y); ctx.lineTo(w, y); }
      ctx.stroke();

      // Triple-Shot-Leiste
      if (triple > 0) {
        ctx.fillStyle = PINKAA;
        ctx.fillRect(shipX - u * 0.04, shipY + u * 0.05, u * 0.08 * (triple / 7), u * 0.006);
      }
    },

    // ------------------------------------------------------------------ Eingabe
    touchDown(id, x, y) {
      if (touchId !== -1) return;
      touchId = id; touchY0 = y; shipY0 = targetY;
    },
    touchMove(id, x, y) {
      if (id !== touchId) return;
      const host = this.host;
      targetY = Math.max(bandTop + host.u * 0.03, Math.min(bandBot - host.u * 0.03, shipY0 + (y - touchY0) * 1.35));
    },
    touchUp(id, x, y) { if (id === touchId) touchId = -1; },

    intensity() { return scroll === 0 ? 0 : Math.max(0, Math.min(1, (scroll / this.host.u - 0.45) / 1.0)); },

    debug() {
      return { shipX, shipY, targetY, bandTop, bandBot, grace, triple, stage, dead,
        crystal: cOn ? { x: cX, y: cY } : null, aOn, aX, aY, aVx, aVy, aR, aSize };
    }
  };
  Arcade.register(game);
})();
