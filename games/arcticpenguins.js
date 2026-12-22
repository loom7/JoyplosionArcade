"use strict";
(function () {
  // Arctic Penguins – inspiriert von Tiny Wings (2011).
  // Halten = schwer (rutscht schneller bergab, klebt am Hang), Loslassen = leicht (hebt an Kuppen ab).
  // Saubere Landungen auf Abwärtshängen geben Schwung, die Nacht von links darf ihn nicht einholen.
  const PI = Math.PI, TAU = Math.PI * 2, DEG = Math.PI / 180;
  const clamp = (v, lo, hi) => v < lo ? lo : (v > hi ? hi : v);
  const WHITE = "#ffffff";

  const colBody = "#1c2333", colBelly = "#f8fbff", colBeak = "#ffa33a", colScarf = "#ff5d73", colNight = "#070818";
  const AURORA = ["#7cf5c4", "#5fd8ff", "#c88cff"];
  const VIGNETTE = "rgb(120,60,200)";

  // ---------- Terrain (Kuppen/Täler, Kosinus-Interpolation) ----------
  const KN = 64;
  const kx = new Float64Array(KN), ky = new Float64Array(KN);
  let kn = 0, hint = 0, crestNext = true, hillCount = 0, gY = 0, gS = 0;

  // ---------- Pinguin ----------
  let px = 0, py = 0, vx = 0, vy = 0, vt = 0, onGround = true, airTime = 0, touches = 0, streak = 0;
  let fever = 0, squash = 0, angle = 0, landFx = 0;

  // ---------- Welt ----------
  let t = 0, dead = false, nightX = 0, nightV = 0, gap = 0, warnT = 0, camX = 0, zoom = 1;
  let distAcc = 0, meters = 0, nextMilestone = 250, g = 0;

  // Hintergrund-Deko
  const STARS = 70;
  const starX = new Float64Array(STARS), starY = new Float64Array(STARS), starP = new Float64Array(STARS);
  const PEAKS = 10;
  const peakX = new Float64Array(PEAKS), peakH = new Float64Array(PEAKS);
  const FLOES = 7;
  const floeX = new Float64Array(FLOES), floeY = new Float64Array(FLOES), floeW = new Float64Array(FLOES);
  const FLAKES = 45;
  const flakeX = new Float64Array(FLAKES), flakeY = new Float64Array(FLAKES), flakeS = new Float64Array(FLAKES);
  // Schneespritzer
  const SP = 48;
  const spX = new Float64Array(SP), spY = new Float64Array(SP), spVX = new Float64Array(SP), spVY = new Float64Array(SP), spL = new Float64Array(SP);
  let spTimer = 0;
  // Fieber-Spur
  const TR = 22;
  const trX = new Float64Array(TR), trY = new Float64Array(TR);
  let trHead = 0;

  // Verläufe (einmal je Canvas/Größe angelegt)
  let gradCtx = null, gradH = 0, skyG = null, seaG = null, groundG = null, sunG = null, nightEdgeG = null, leftGlowG = null;

  function makeGradients(c, u, h) {
    gradCtx = c; gradH = h;
    skyG = c.createLinearGradient(0, 0, 0, h * 0.72);
    skyG.addColorStop(0, "#120e33"); skyG.addColorStop(0.35, "#2e2061"); skyG.addColorStop(0.62, "#6b3f86");
    skyG.addColorStop(0.85, "#e07d8c"); skyG.addColorStop(1, "#ffb98a");
    seaG = c.createLinearGradient(0, h * 0.6, 0, h);
    seaG.addColorStop(0, "#3c3e78"); seaG.addColorStop(1, "#0f1838");
    groundG = c.createLinearGradient(0, h * 0.42, 0, h * 1.05);
    groundG.addColorStop(0, "#ffffff"); groundG.addColorStop(0.35, "#e4eeff"); groundG.addColorStop(0.75, "#b5c6ee"); groundG.addColorStop(1, "#8c9cd6");
    sunG = c.createRadialGradient(0, 0, 0, 0, 0, u * 0.32);
    sunG.addColorStop(0, "rgba(255,226,168,1)"); sunG.addColorStop(0.3, "rgba(255,160,112,0.8)");
    sunG.addColorStop(0.6, "rgba(255,122,128,0.2)"); sunG.addColorStop(1, "rgba(255,122,128,0)");
    nightEdgeG = c.createLinearGradient(0, 0, u * 0.5, 0);
    nightEdgeG.addColorStop(0, "rgba(7,8,24,0.941)"); nightEdgeG.addColorStop(1, "rgba(7,8,24,0)");
    leftGlowG = c.createLinearGradient(0, 0, u * 0.35, 0);
    leftGlowG.addColorStop(0, "rgba(10,11,34,1)"); leftGlowG.addColorStop(1, "rgba(10,11,34,0)");
  }

  function genHill(host) {
    const u = host.u, h = host.h, r = host.rnd;
    if (kn >= KN) shiftTerrain();
    const d = Math.min(1, hillCount / 70);
    const halfW = u * (0.55 + r.nextFloat() * 0.45) * (1 + 0.55 * d);
    let amp = u * (0.07 + r.nextFloat() * 0.06 + 0.11 * d);
    if (hillCount % 9 === 8) amp *= 1.45;
    const base = h * 0.72;
    const y = crestNext ? base - amp : base + amp;
    kx[kn] = kx[kn - 1] + halfW;
    ky[kn] = clamp(y, h * 0.42, h * 0.97);
    kn++;
    crestNext = !crestNext;
    if (crestNext) hillCount++;
  }

  function shiftTerrain() {
    kx.copyWithin(0, 1, kn);
    ky.copyWithin(0, 1, kn);
    kn--;
    if (hint > 0) hint--;
  }

  function ensureTerrain(host) {
    const u = host.u;
    while (kn > 3 && kx[1] < camX - u * 1.5) shiftTerrain();
    const right = camX + host.w / 0.5 + u;
    while (kx[kn - 1] < right) genHill(host);
  }

  // Setzt gY (Bodenhöhe) und gS (Steigung dy/dx, positiv = bergab nach rechts).
  function ground(x) {
    let i = clamp(hint, 0, kn - 2);
    while (i > 0 && x < kx[i]) i--;
    while (i < kn - 2 && x > kx[i + 1]) i++;
    hint = i;
    const x0 = kx[i], x1 = kx[i + 1];
    const tt = clamp((x - x0) / (x1 - x0), 0, 1);
    const dy = ky[i + 1] - ky[i];
    gY = ky[i] + dy * (1 - Math.cos(PI * tt)) * 0.5;
    gS = dy * PI * 0.5 * Math.sin(PI * tt) / (x1 - x0);
  }

  function land(host, u) {
    const s = gS;
    const inv = 1 / Math.sqrt(1 + s * s);
    const speed = Math.max(1e-3, Math.sqrt(vx * vx + vy * vy));
    const cosA = clamp((vx + vy * s) * inv / speed, -1, 1);
    py = gY;
    onGround = true;
    const sx = (px - camX) * zoom;
    const sy = host.h + (py - host.h) * zoom;
    const accent = game.theme.accent, accent2 = game.theme.accent2;
    if (airTime < 0.25) {
      vt = speed * Math.max(0.5, cosA);
    } else {
      const airBonus = airTime > 0.6 ? Math.trunc(airTime * 12) : 0;
      if (s > 0.1 && cosA > 0.95) {
        streak++;
        vt = speed + u * (0.16 + 0.04 * Math.min(streak, 5));
        const bonus = 10 * Math.min(streak, 8) + airBonus;
        host.addScore(bonus);
        host.sfx(0);
        host.burst(sx, sy, accent, 18);
        host.popup(sx, sy - u * 0.12, streak > 1 ? "PERFECT x" + streak + " +" + bonus : "PERFECT +" + bonus, accent);
        landFx = 0.35;
        if (streak >= 3 && streak % 3 === 0) {
          fever = 5;
          host.sfx(3);
          host.popup(sx, sy - u * 0.24, "FEVER!", accent2);
          host.burst(sx, sy, accent2, 30);
          nightX -= u * 0.4;
        }
      } else if (cosA > 0.78) {
        vt = speed * cosA;
        streak = 0;
        if (airBonus > 0) { host.addScore(airBonus); host.popup(sx, sy - u * 0.12, "+" + airBonus, WHITE); }
      } else {
        vt = speed * Math.max(0, cosA) * 0.55;
        streak = 0; fever = 0;
        host.sfx(1);
        host.shake(0.35);
        host.burst(sx, sy, WHITE, 22);
      }
    }
    vt = Math.max(vt, u * 0.32);
  }

  function spawnSpray(host, x, y, v) {
    const u = host.u;
    for (let k = 0; k < 2; k++) {
      let idx = -1;
      for (let i = 0; i < SP; i++) if (spL[i] <= 0) { idx = i; break; }
      if (idx < 0) return;
      spX[idx] = x - u * 0.03; spY[idx] = y - u * 0.005;
      spVX[idx] = -v * (0.1 + host.rnd.nextFloat() * 0.25);
      spVY[idx] = -u * (0.25 + host.rnd.nextFloat() * 0.5);
      spL[idx] = 0.35 + host.rnd.nextFloat() * 0.25;
    }
  }

  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
  function oval(c, l, top, r, b) { c.beginPath(); c.ellipse((l + r) * 0.5, (top + b) * 0.5, (r - l) * 0.5, (b - top) * 0.5, 0, 0, TAU); c.fill(); }
  function roundRect(c, l, top, r, b, rad) {
    rad = Math.min(rad, (r - l) * 0.5, (b - top) * 0.5);
    c.beginPath();
    c.moveTo(l + rad, top);
    c.arcTo(r, top, r, b, rad); c.arcTo(r, b, l, b, rad); c.arcTo(l, b, l, top, rad); c.arcTo(l, top, r, top, rad);
    c.closePath(); c.fill();
  }

  function drawAurora(c, u, w, h, time) {
    const n = 26;
    for (let b = 0; b < 3; b++) {
      c.beginPath();
      const baseY = h * (0.2 + b * 0.07);
      const par = camX * (0.02 + b * 0.01);
      for (let i = 0; i <= n; i++) {
        const x = w * i / n;
        const y = baseY + Math.sin(i * 0.45 + time * (0.5 + b * 0.17) + b * 1.7 - par / u) * u * 0.05 +
          Math.sin(i * 0.17 - time * 0.3 + b) * u * 0.03;
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      const pulse = 0.75 + 0.25 * Math.sin(time * 0.9 + b * 2);
      c.strokeStyle = AURORA[b];
      c.lineWidth = u * 0.09; c.globalAlpha = Math.trunc(22 * pulse) / 255; c.stroke();
      c.lineWidth = u * 0.045; c.globalAlpha = Math.trunc(40 * pulse) / 255; c.stroke();
      c.lineWidth = u * 0.012; c.globalAlpha = Math.trunc(80 * pulse) / 255; c.stroke();
    }
    c.globalAlpha = 1;
  }

  function drawPenguin(c, u) {
    const r = u * 0.042;
    const sq = squash;
    const bw = r * (0.78 + 0.3 * sq);       // halbe Breite
    const bh = r * (2.0 - 0.45 * sq);       // Höhe
    c.save();
    c.translate(px - camX, py);
    c.rotate(angle);

    // Fieber-Glühen
    if (fever > 0 || landFx > 0) {
      const a = fever > 0 ? 0.35 + 0.15 * Math.sin(t * 12) : landFx * 1.5;
      c.fillStyle = "#7cf5c4"; c.globalAlpha = Math.trunc(clamp(a, 0, 0.6) * 255) / 255;
      circle(c, 0, -bh * 0.5, r * 1.8);
      c.globalAlpha = 1;
    }

    // Schal (flatternd, hinten)
    const wave = Math.sin(t * 18) * r * 0.25;
    c.beginPath();
    c.moveTo(-bw * 0.3, -bh * 0.66);
    c.lineTo(-bw - r * 0.9, -bh * 0.66 + wave);
    c.lineTo(-bw - r * 1.1, -bh * 0.5 + wave * 1.4);
    c.lineTo(-bw * 0.4, -bh * 0.55);
    c.closePath();
    c.fillStyle = colScarf;
    c.fill();

    // Füße
    c.fillStyle = colBeak;
    oval(c, -r * 0.35, -r * 0.12, r * 0.25, r * 0.1);
    oval(c, r * 0.05, -r * 0.12, r * 0.6, r * 0.1);

    // Körper
    c.fillStyle = colBody;
    oval(c, -bw, -bh, bw, 0);
    // Bauch
    c.fillStyle = colBelly;
    oval(c, -bw * 0.2, -bh * 0.78, bw * 0.92, -bh * 0.04);
    // Schal-Band
    c.fillStyle = colScarf;
    roundRect(c, -bw * 0.95, -bh * 0.7, bw * 0.95, -bh * 0.58, r * 0.08);

    // Flügel
    const flying = !onGround && touches === 0;
    const wingAng = flying ? -50 + 25 * Math.sin(t * 22) : (squash > 0.5 ? 8 : 18);
    c.save();
    c.translate(-bw * 0.1, -bh * 0.55);
    c.rotate(wingAng * DEG);
    c.fillStyle = "#2a3350";
    oval(c, -r * 0.22, 0, r * 0.22, r * (flying ? 1.1 : 0.85));
    c.restore();

    // Auge
    const eyeX = bw * 0.38, eyeY = -bh * 0.82;
    c.fillStyle = WHITE;
    circle(c, eyeX, eyeY, r * 0.2);
    c.fillStyle = "#0a0a14";
    circle(c, eyeX + r * 0.06, eyeY, squash > 0.5 ? r * 0.06 : r * 0.1);
    // Wangen
    c.fillStyle = "rgba(255,143,163,0.4)";
    circle(c, bw * 0.5, -bh * 0.7, r * 0.12);
    // Schnabel
    c.beginPath();
    c.moveTo(bw * 0.78, -bh * 0.8);
    c.lineTo(bw + r * 0.42, -bh * 0.74);
    c.lineTo(bw * 0.78, -bh * 0.68);
    c.closePath();
    c.fillStyle = colBeak;
    c.fill();
    c.restore();
  }

  const game = {
    info: { id: 28, key: "arcticpenguins", title: "Arctic Penguins", inspiredBy: "Tiny Wings (2011)",
      howToDe: "Halten zum Rutschen, loslassen zum Fliegen – lande sanft auf Abhängen.",
      howToEn: "Hold to dive and slide, release to fly – land smoothly on downhill slopes." },
    theme: { bg: "#1b1640", panel: "rgba(42,35,88,0.8)", text: "#f4f8ff", accent: "#7cf5c4", accent2: "#ff9e7a", font: "bold sans-serif" },
    portrait: false,
    song: { bpm: 112, bpmMax: 150, root: 62, scale: Scales.PENTA_MAJOR,
      progression: [0, 3, 5, 4, 0, 3, 1, 4],
      leadWave: Wave.SINE, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.SHUFFLE, bassStyle: BassStyle.OOMPAH,
      swing: 0.25, density: 0.6, leadOctave: 1, echo: 0.3, vibrato: 0.25, seed: 1107 },
    sfx: [
      { wave: Wave.SINE, f0: 1046, f1: 1046, dur: 0.28, vol: 0.28, arp: [0, 4, 7, 12] },            // 0 perfekte Landung
      { wave: Wave.NOISE, f0: 420, f1: 90, dur: 0.22, vol: 0.32, noise: 0.8, crush: 0.3 },          // 1 harte Landung
      { wave: Wave.NOISE, f0: 500, f1: 2200, dur: 0.18, vol: 0.12, noise: 0.6 },                    // 2 Abheben (Wusch)
      { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.45, vol: 0.24, arp: [0, 4, 7, 12, 16, 19] },   // 3 Fieber
      { wave: Wave.TRI, f0: 240, f1: 170, dur: 0.16, vol: 0.26 },                                   // 4 Nacht naht (Herzschlag)
      { wave: Wave.TRI, f0: 660, f1: 110, dur: 0.9, vol: 0.32, vibrato: 0.4 },                      // 5 Spielende
      { wave: Wave.SINE, f0: 1318, f1: 1318, dur: 0.3, vol: 0.22, arp: [0, 7, 12] }                 // 6 Meilenstein
    ],
    host: null,

    reset() {
      const host = this.host, u = host.u, h = host.h, w = host.w;
      g = u * 2.4;
      t = 0; dead = false;
      touches = 0; streak = 0; fever = 0; squash = 0; landFx = 0;
      distAcc = 0; meters = 0; nextMilestone = 250;
      zoom = 1;
      gradCtx = null;

      const r = host.rnd;
      for (let i = 0; i < STARS; i++) { starX[i] = r.nextFloat() * w; starY[i] = r.nextFloat() * h * 0.5; starP[i] = r.nextFloat() * 6.28; }
      for (let i = 0; i < PEAKS; i++) { peakX[i] = (i + r.nextFloat() * 0.6) * (u * 0.42); peakH[i] = u * (0.08 + r.nextFloat() * 0.14); }
      for (let i = 0; i < FLOES; i++) { floeX[i] = r.nextFloat() * u * 5; floeY[i] = h * (0.63 + r.nextFloat() * 0.1); floeW[i] = u * (0.06 + r.nextFloat() * 0.1); }
      for (let i = 0; i < FLAKES; i++) { flakeX[i] = r.nextFloat() * w; flakeY[i] = r.nextFloat() * h; flakeS[i] = 0.4 + r.nextFloat(); }
      spL.fill(0); spTimer = 0;

      // Terrain: Start auf einer Kuppe, dann bergab
      kn = 0; hint = 0; hillCount = 0;
      kx[0] = -u * 3; ky[0] = h * 0.62;
      kx[1] = -u * 1.2; ky[1] = h * 0.6;
      kx[2] = u * 0.0; ky[2] = h * 0.56;
      kn = 3; crestNext = false;
      px = u * 0.05;
      ground(px);
      py = gY;
      vt = u * 0.9; vx = vt; vy = 0; onGround = true; airTime = 0; angle = 0;
      camX = px - 0.28 * w;
      ensureTerrain(host);

      nightX = px - u * 1.6;
      nightV = 0; gap = px - nightX; warnT = 0;
      for (let i = 0; i < TR; i++) { trX[i] = px; trY[i] = py; }
      trHead = 0;
    },

    update(dt) {
      if (dead) return;
      const host = this.host, u = host.u, h = host.h, w = host.w;
      t += dt;
      const hold = touches > 0;
      const G = g * (hold ? 2.7 : 1);
      const vMin = u * 0.32;
      const vMax = u * (fever > 0 ? 5.2 : 4.4);

      squash += ((hold ? 1 : 0) - squash) * Math.min(1, dt * 12);
      if (fever > 0) fever -= dt;
      if (landFx > 0) landFx -= dt;

      if (onGround) {
        ground(px);
        const s = gS;
        const inv = 1 / Math.sqrt(1 + s * s);
        vt += G * s * inv * dt;
        if (fever > 0) vt += u * 0.25 * dt;
        vt -= vt * 0.035 * dt;
        vt = clamp(vt, vMin, vMax);
        vx = vt * inv; vy = vt * s * inv;
        const nx = px + vx * dt;
        ground(nx);
        const ballY = py + vy * dt + 0.5 * G * dt * dt;
        if (!hold && ballY < gY - u * 0.0025 && vt > u * 0.7) {
          onGround = false;
          px = nx; py = ballY; vy += G * dt;
          airTime = 0;
          if (vy < -u * 0.6) host.sfx(2);
        } else {
          px = nx; py = gY;
        }
        angle += (Math.atan2(vy, vx) - angle) * Math.min(1, dt * 18);
        // Schneespritzer beim schnellen Rutschen
        spTimer -= dt;
        if (vt > u * 1.1 && spTimer <= 0) { spTimer = hold ? 0.025 : 0.06; spawnSpray(host, px, py, vt); }
      } else {
        vy += G * dt;
        if (vy < -u * 3.2) vy = -u * 3.2;
        px += vx * dt; py += vy * dt;
        airTime += dt;
        const target = hold ? Math.atan2(vy, vx) : Math.atan2(vy, vx) * 0.6;
        angle += (target - angle) * Math.min(1, dt * 6);
        ground(px);
        if (py >= gY) land(host, u);
      }

      // Punkte für Strecke (1 Punkt je 0,1 u ≈ „Meter“)
      distAcc += Math.max(0, vx) * dt;
      const step = u * 0.1;
      if (distAcc >= step) {
        const n = Math.trunc(distAcc / step);
        distAcc -= n * step;
        meters += n;
        host.addScore(fever > 0 ? n * 2 : n);
        if (meters >= nextMilestone) {
          host.sfx(6);
          host.popup(px - camX, h * 0.3, nextMilestone + " m", this.theme.accent);
          nextMilestone += 250;
        }
      }

      // Kamera / Zoom: hohe Flüge zoomen heraus, Pinguin bleibt bei 28 % der Breite
      const zt = Math.max(0.5, Math.min(1, (h * 0.76) / Math.max(h * 0.05, h - py)));
      zoom += (zt - zoom) * Math.min(1, dt * 4);
      camX = px - 0.28 * w / zoom;
      ensureTerrain(host);

      // Die Nacht holt auf
      if (t > 1.8) {
        nightV = u * Math.min(2.1, 0.45 + 0.0105 * (t - 1.8));
        nightX += nightV * dt;
      }
      gap = px - nightX;
      if (gap > u * 3.2) { nightX = px - u * 3.2; gap = u * 3.2; }
      if (gap < u * 1.0) {
        warnT -= dt;
        if (warnT <= 0) { host.sfx(4); warnT = 0.3 + 0.6 * (gap / u); }
      }
      if (gap <= 0) {
        dead = true;
        host.sfx(5);
        host.shake(0.7);
        host.burst(0.28 * w, h + (py - h) * zoom, this.theme.accent, 40);
        host.gameOver();
        return;
      }

      // Spur
      trHead = (trHead + 1) % TR;
      trX[trHead] = px; trY[trHead] = py - u * 0.04;

      // Partikel
      for (let i = 0; i < SP; i++) if (spL[i] > 0) {
        spL[i] -= dt;
        spVY[i] += g * 0.8 * dt;
        spX[i] += spVX[i] * dt; spY[i] += spVY[i] * dt;
      }
      for (let i = 0; i < FLAKES; i++) {
        flakeY[i] += u * 0.06 * flakeS[i] * dt;
        flakeX[i] -= (u * 0.05 + vx * 0.08) * flakeS[i] * dt;
        if (flakeY[i] > h) flakeY[i] -= h;
        if (flakeX[i] < 0) flakeX[i] += w;
      }
    },

    render(c) {
      const host = this.host, u = host.u, h = host.h, w = host.w;
      const time = t;
      if (gradCtx !== c || gradH !== h) makeGradients(c, u, h);
      c.lineCap = "round"; c.lineJoin = "round";
      c.globalAlpha = 1;

      // Himmel
      c.fillStyle = skyG; c.fillRect(0, 0, w, h);
      // Sterne (oben, dezent)
      c.fillStyle = WHITE;
      for (let i = 0; i < STARS; i++) {
        const a = (0.35 + 0.35 * Math.sin(time * 2.2 + starP[i])) * (1 - starY[i] / (h * 0.55));
        if (a <= 0.02) continue;
        c.globalAlpha = clamp(Math.trunc(a * 255), 0, 255) / 255;
        circle(c, starX[i], starY[i], u * 0.0035);
      }
      c.globalAlpha = 1;
      // Polarlichter
      drawAurora(c, u, w, h, time);

      // Tief stehende Sonne
      const sunX = w * 0.74, sunY = h * 0.6;
      c.save(); c.translate(sunX, sunY);
      c.fillStyle = sunG; circle(c, 0, 0, u * 0.32);
      c.restore();
      c.fillStyle = "#ffd59a";
      circle(c, sunX, sunY, u * 0.085);

      // Ferne Eisberge (Parallaxe)
      const period = PEAKS * u * 0.42;
      const off = ((camX * 0.1) % period + period) % period;
      c.beginPath(); c.moveTo(0, h * 0.62);
      for (let rep = -1; rep < 3; rep++) {
        const bx = rep * period - off;
        for (let i = 0; i < PEAKS; i++) {
          const x = bx + peakX[i];
          if (x < -u * 0.6 || x > w + u * 0.6) continue;
          c.lineTo(x - u * 0.14, h * 0.62);
          c.lineTo(x, h * 0.62 - peakH[i]);
          c.lineTo(x + u * 0.16, h * 0.62);
        }
      }
      c.lineTo(w, h * 0.62); c.lineTo(w, h); c.lineTo(0, h); c.closePath();
      c.fillStyle = "#8a86c0";
      c.fill();
      // Meer
      c.fillStyle = seaG; c.fillRect(0, h * 0.62, w, h - h * 0.62);
      // Sonnenspiegelung
      c.fillStyle = "rgba(255,192,138,0.333)";
      for (let k = 0; k < 5; k++) {
        const yy = h * (0.645 + k * 0.03);
        const ww = u * (0.16 - k * 0.02) * (1 + 0.15 * Math.sin(time * 3 + k));
        c.fillRect(sunX - ww, yy, ww * 2, u * 0.006);
      }
      // Eisschollen
      const fper = u * 5;
      const foff = ((camX * 0.3) % fper + fper) % fper;
      for (let i = 0; i < FLOES; i++) {
        let x = floeX[i] - foff;
        if (x < -u * 0.3) x += fper;
        if (x > w + u * 0.3) continue;
        const y = floeY[i] + Math.sin(time * 1.3 + i) * u * 0.004;
        const fw = floeW[i];
        c.fillStyle = "#2b3466";
        oval(c, x - fw, y - u * 0.002, x + fw, y + u * 0.018);
        c.fillStyle = "#e8f0ff";
        c.beginPath();
        c.moveTo(x - fw, y); c.lineTo(x - fw * 0.7, y - u * 0.016);
        c.lineTo(x + fw * 0.8, y - u * 0.014); c.lineTo(x + fw, y); c.closePath();
        c.fill();
      }

      // ---------- Welt (mit Zoom) ----------
      c.save();
      c.translate(0, h); c.scale(zoom, zoom); c.translate(0, -h);
      // camX wird von jeder x-Koordinate selbst abgezogen: ein translate(-camX) mit großen Werten
      // lässt bei manchen Canvas-Implementierungen die Verlaufsfüllung des Bodens verschwinden.

      const left = camX - u * 0.1;
      const right = camX + w / zoom + u * 0.1;
      const stepW = u * 0.02 / zoom;
      c.beginPath();
      let x = left;
      ground(x);
      c.moveTo(x - camX, h + u);
      c.lineTo(x - camX, gY);
      while (x < right) {
        x += stepW;
        ground(x);
        c.lineTo(x - camX, gY);
      }
      c.lineTo(x - camX, h + u); c.closePath();
      c.fillStyle = groundG;
      c.fill();
      // Schneekante
      c.beginPath();
      x = left; ground(x); c.moveTo(x - camX, gY);
      while (x < right) { x += stepW; ground(x); c.lineTo(x - camX, gY); }
      c.strokeStyle = "#9fb4f0"; c.lineWidth = u * 0.018;
      c.save(); c.translate(0, u * 0.012); c.stroke(); c.restore();
      c.strokeStyle = WHITE; c.lineWidth = u * 0.01;
      c.stroke();   // der Pfad bleibt in den Koordinaten ohne Versatz liegen
      // Glitzer im Schnee
      c.fillStyle = "rgba(255,255,255,0.8)";
      const sp = u * 0.37;
      let gx = (Math.floor(left / sp) + 1) * sp;
      while (gx < right) {
        ground(gx);
        const tw = Math.sin(time * 4 + gx * 13 / u);
        if (tw > 0.6) circle(c, gx - camX, gY + u * (0.04 + 0.03 * Math.sin(gx * 7 / u)), u * 0.004 * tw);
        gx += sp;
      }

      // Fieber-Spur
      if (fever > 0) {
        const fa = Math.min(1, fever);
        c.fillStyle = "#7cf5c4";
        for (let k = 1; k < TR; k++) {
          const i = (trHead - k + TR) % TR;
          const a = (1 - k / TR) * 0.55 * fa;
          c.globalAlpha = clamp(Math.trunc(a * 255), 0, 255) / 255;
          circle(c, trX[i] - camX, trY[i], u * 0.03 * (1 - k / (TR * 1.3)));
        }
        c.globalAlpha = 1;
      }
      // Schneespritzer
      c.fillStyle = WHITE;
      for (let i = 0; i < SP; i++) if (spL[i] > 0) circle(c, spX[i] - camX, spY[i], u * 0.008 * Math.min(1, spL[i] * 3));

      drawPenguin(c, u);
      c.restore();

      // ---------- Schneeflocken (Bildschirm) ----------
      c.fillStyle = "rgba(255,255,255,0.667)";
      for (let i = 0; i < FLAKES; i++) circle(c, flakeX[i], flakeY[i], u * 0.004 * flakeS[i]);

      // ---------- Die Nacht ----------
      const nx = (nightX - camX) * zoom;
      if (nx > -u * 0.5) {
        if (nx > 0) {
          c.fillStyle = colNight;
          c.fillRect(0, 0, nx, h);
          c.save(); c.beginPath(); c.rect(0, 0, nx, h); c.clip();
          c.fillStyle = "rgb(200,220,255)";
          for (let i = 0; i < STARS; i++) {
            const a = 0.5 + 0.5 * Math.sin(time * 3 + starP[i]);
            c.globalAlpha = Math.trunc(a * 200) / 255;
            circle(c, starX[i], (starY[i] * 1.9) % h, u * 0.004);
          }
          c.restore();
        }
        const x0 = Math.max(0, nx);
        c.save(); c.translate(nx, 0);
        c.fillStyle = nightEdgeG;
        c.fillRect(x0 - nx, 0, nx + u * 0.5 - x0, h);
        c.restore();
      } else {
        // Nacht außerhalb: Glühen am linken Rand je nach Abstand
        const a = clamp(1 + nx / (u * 1.6), 0.15, 1);
        const q = Math.trunc(a * 255) / 255;
        c.globalAlpha = q;
        c.fillStyle = leftGlowG;
        c.fillRect(0, 0, u * 0.35, h);
        // kleiner Mond als Verfolger
        const my = h * 0.5;
        c.fillStyle = "rgb(230,235,255)";
        circle(c, u * 0.06, my, u * 0.028);
        c.globalAlpha = 1;
        c.fillStyle = colNight;
        circle(c, u * 0.072, my - u * 0.008, u * 0.024);
      }
      // Warn-Vignette, wenn die Nacht nah ist
      if (gap < u * 1.0 && !dead) {
        const pulse = 0.5 + 0.5 * Math.sin(time * (8 + 10 * (1 - gap / u)));
        const a = clamp((1 - gap / u) * 0.35 * pulse, 0, 0.4);
        c.strokeStyle = VIGNETTE; c.globalAlpha = Math.trunc(a * 255) / 255;
        c.lineWidth = u * 0.06;
        c.strokeRect(0, 0, w, h);
        c.globalAlpha = 1;
      }

      // Halte-Hinweis in den ersten Sekunden
      if (time < 3.5) {
        const a = clamp((3.5 - time) / 1, 0, 1);
        const hx = w * 0.5, hy = h * 0.82;
        const pr = u * (0.035 + 0.01 * Math.sin(time * 6));
        c.fillStyle = WHITE; c.globalAlpha = Math.trunc(a * 120) / 255;
        circle(c, hx, hy, pr * 1.8);
        c.fillStyle = "#7cf5c4"; c.globalAlpha = Math.trunc(a * 230) / 255;
        circle(c, hx, hy, pr);
        c.globalAlpha = 1;
      }
    },

    touchDown(id, x, y) { touches++; },
    touchMove(id, x, y) {},
    touchUp(id, x, y) { touches = Math.max(0, touches - 1); },

    intensity() {
      const base = clamp((nightV / this.host.u - 0.45) / 1.4, 0, 1);
      return Math.min(1, base + (fever > 0 ? 0.15 : 0));
    },

    debug() { return { kx, ky, kn, px, py, vx, vy, vt, onGround, dead, t, gap, nightX, camX, zoom, fever, streak, touches, meters }; }
  };
  Arcade.register(game);
})();
