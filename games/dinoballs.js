"use strict";
// Dinos Love Balls – Web-Portierung von DinoBalls.kt. Man schaut aus einem offenen Fenster; kleine Dinos spazieren
// vorbei und wünschen sich einen Ball. Netz antippen (oder vom Netz ziehen), dann den Dino antippen (bzw. dort loslassen).
(function () {
  // ---------- Soundtrack (Noten unverändert aus dem Original) ----------
  const song = {
    bpm: 150, bpmMax: 165, root: 53, scale: Scales.MAJOR,
    progression: [3, 0, 3, 3, 3, 0, 3, 4, 5, 0, 3, 0, 3, 3, 3, 0],
    leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
    drums: Drums.ROCK, bassStyle: BassStyle.OOMPAH,
    swing: 0, density: 0.55, leadOctave: 1, echo: 0.15, vibrato: 0.4, seed: 1,
    tune: {
      lead: `
                f5 . . . . . bb5 . - . f5 . - . g5 . |
                . . f5 . . . - . e5 . - . f5 . . . |
                bb5 . . . - . f5 . - . g5 . - . . . |
                e5 . - . f5 . . . bb5 . . . f5 . - . |
                g5 . . . f5 . . . c6 . - . d6 . . . |
                c6 . . . - . . . c6 . . . bb3 . . - |
                f4 . . - eb4 d4 . - . . . . . bb3 . - |
                f4 e4 . . c4 . - . g3 . . - . bb3 . - |
                f4 . . - eb4 . . - . . a3 . - d4 . . |
                - c4 . . a3 . . . . - . . . . . . |
                f5 . . . . . bb5 . - . f5 . - . g5 . |
                . . f5 . . . - . e5 . - . f5 . . . |
                bb5 . . . - . f5 . - . g5 . - . . . |
                e5 . - . f5 . . . bb5 . . . f5 . - . |
                g5 . . . f5 . . . c6 . - . d6 . . . |
                c6 . . . - . . . c6 . . . - . . .
            `,
      harmony: `
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                a5 . . - . . . . . . . . . . . . |
                - g5 . . - . . . bb4 . . - . . . . |
                a5 . . - f#5 . . - . . . . . f5 . . |
                - eb5 . . c5 . . . . - . . . . . . |
                d5 . . . . . g5 . - . d5 . - . e5 . |
                . . d5 . . . - . c5 . - . d5 . . . |
                g5 . . . - . d5 . - . e5 . - . . . |
                c5 . - . d5 . . . g5 . . . d5 . - . |
                e5 . . . d5 . . . a5 . - . bb5 . . . |
                a5 . . . - . . . a5 . . . - . . .
            `,
      bassBars: "x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . . . . . . . - 5 . . . - . | x . . . . . . . . - 5 . . . - . | x . . . . . . . . - 5 . . . - . | x . . . . . . . . - 5 . . . - . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X .",
      stabs: "................ | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x.",
      kickBars: "x.......x....... | x.......x....... | x.......x....... | x.....x.x....... | x.....x.x....... | x.....x.x....... | x.....x....x.... | x.....x....x.... | x.....x....x.... | x.....x....x.... | x.....x...x..... | x.....x...x..... | x.....x...x..... | x.....x...x..... | x.....x...x..... | x.....x...x.....",
      snareBars: "................ | ................ | ....x.......x... | ....x.......x... | ....x.......x... | ....x.......xxxx | ........x....... | ........x....... | ........x....... | ........x...xxxx | ....x.......x... | ....x.......x.x. | ....x.......x... | ....x.......x.x. | ....x.......x... | ....x.......xxxx",
      hatBars: "..o...o...o...o. | ..o...o...o...o. | ..o...o...o...o. | ..o...o...o...o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox",
      barTempo: [1, 1, 1, 1, 1, 1, 0.867, 0.867, 0.867, 0.867, 1, 1, 1, 1, 1, 1],
      barLeadWave: [Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE50, Wave.PULSE50, Wave.PULSE50, Wave.PULSE50, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25],
      harmonyWave: Wave.PULSE50, harmonyAlways: true, noArp: true, autoFill: false,
      bassOctave: 1, bassGain: 0.85, leadGain: 1.3, drumGain: 1.3, kickHz: 85
    }
  };
  // ---------- Effekte (wie das sfx-Array des Originals) ----------
  const SFX = [
    { wave: Wave.SINE, f0: 320, f1: 760, dur: 0.13, vol: 0.18, noise: 0.35 },                // 0 Wurf
    { wave: Wave.SINE, f0: 1150, f1: 1900, dur: 0.12, vol: 0.22, vibrato: 0.5 },             // 1 Fang-Quietschen
    { wave: Wave.PULSE50, f0: 660, f1: 660, dur: 0.32, vol: 0.2, arp: [0, 4, 7, 12, 16] },   // 2 Jubel
    { wave: Wave.TRI, f0: 260, f1: 120, dur: 0.08, vol: 0.25 },                              // 3 Plopp
    { wave: Wave.PULSE25, f0: 520, f1: 300, dur: 0.28, vol: 0.17, vibrato: 0.7 },            // 4 verdutzt
    { wave: Wave.TRI, f0: 520, f1: 230, dur: 0.55, vol: 0.28, vibrato: 0.45 },               // 5 traurig
    { wave: Wave.SINE, f0: 600, f1: 950, dur: 0.06, vol: 0.16 },                             // 6 Netz greifen
    { wave: Wave.TRI, f0: 523, f1: 523, dur: 0.9, vol: 0.3, arp: [12, 7, 4, 0] }             // 7 Ende
  ];

  // ---------- Farben ----------
  const BALL = ['#ff9a1f', '#2f80e8', '#ff4f9b'];
  const DINO = ['#86d654', '#f4d24e', '#4fd6b8', '#b7a0f5', '#e8c99a'];
  const DINO_DARK = ['#4e9e2e', '#c9a22a', '#2a9c84', '#7f66d0', '#b98f5c'];
  const BELLY = '#fff6dc', INK = '#2a2433', WHITE = '#ffffff', WOOD = '#c98b55', WOOD_D = '#8a5532', WOOD_L = '#e2b27c', PATH_C = '#f3e4bc';
  const SEL = '#ffd83a', ACCENT2 = '#ff8fb1', CLOUD = 'rgba(255,255,255,0.95)';
  const OL = 0.055;   // Konturbreite in lokalen Dino-Einheiten
  const PI = Math.PI, RAD = PI / 180, TAU = PI * 2;
  const sin = Math.sin, cos = Math.cos, abs = Math.abs, min = Math.min, max = Math.max, hypot = Math.hypot;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------- Geometrie ----------
  let host, w, h, u, fontQ = null, fontHud = '', fw, topB, sillTop, glassL, glassR, nearG, farG, netY, netS, sky = null;
  const netX = [0, 0, 0];

  // ---------- Zustand ----------
  let over, t, lives, streak, lastStreakShown, streakStr = '', sel, everThrown, spawnT, heartFlash, plopCd, dragId, dragging, dragX = 0, dragY = 0, ctx;
  const netCnt = [0, 0, 0], netRefill = [0, 0, 0], netWig = [0, 0, 0], netPop = [0, 0, 0];
  const arr = n => new Array(n).fill(0), bools = n => new Array(n).fill(false);
  // Dinos: type 0 normal, 1 Baby, 2 Raptor, 3 Langhals, 4 Doppelwunsch; lane 0 nah, 1 fern; state 0 laufen, 1 glücklich, 2 verdutzt
  const MAXD = 14;
  const dOn = bools(MAXD), dType = arr(MAXD), dLane = arr(MAXD), dX = arr(MAXD), dDir = arr(MAXD), dSpd = arr(MAXD), dS = arr(MAXD),
    dW1 = arr(MAXD), dW2 = arr(MAXD), dState = arr(MAXD), dT = arr(MAXD), dPh = arr(MAXD), dCol = arr(MAXD), dHold = arr(MAXD),
    dHopT = arr(MAXD), dStartX = arr(MAXD), dEndX = arr(MAXD), dCX = arr(MAXD), dCY = arr(MAXD), dCR = arr(MAXD), dAge = arr(MAXD);
  // fliegende Bälle
  const MAXF = 10;
  const fOn = bools(MAXF), fSX = arr(MAXF), fSY = arr(MAXF), fTX = arr(MAXF), fTY = arr(MAXF), fT = arr(MAXF), fDur = arr(MAXF),
    fArc = arr(MAXF), fC = arr(MAXF), fX = arr(MAXF), fY = arr(MAXF), fR = arr(MAXF);
  // kullernde Bälle
  const MAXL = 18;
  const lOn = bools(MAXL), lX = arr(MAXL), lY = arr(MAXL), lVX = arr(MAXL), lVY = arr(MAXL), lG = arr(MAXL), lLife = arr(MAXL),
    lC = arr(MAXL), lR = arr(MAXL), lRot = arr(MAXL);
  // Wolken
  const cloudX = arr(4), cloudY = arr(4), cloudS = arr(4);

  function reset() {
    host = game.host;
    w = host.w; h = host.h; u = host.u; sky = null;
    fontHud = 'bold ' + u * 0.05 + 'px sans-serif';
    fontQ = [1, 0.62, 0.95].map(m => [0.205, 0.135].map(k => 'bold ' + u * k * m * 0.5 + 'px sans-serif'));
    fw = w * 0.08; topB = h * 0.125; sillTop = h * 0.765;
    glassL = fw; glassR = w - fw;
    nearG = h * 0.73; farG = h * 0.505;
    netY = h * 0.87; netS = u * 0.1;
    netX[0] = w * 0.5 - w * 0.22; netX[1] = w * 0.5; netX[2] = w * 0.5 + w * 0.22;
    for (let i = 0; i < 3; i++) { cloudX[i] = glassL + (glassR - glassL) * (i * 0.36 + 0.1); cloudY[i] = h * (0.2 + (i % 2) * 0.06); cloudS[i] = u * (0.05 + (i % 3) * 0.012); }
    over = false; t = 0; lives = 3; streak = 0; lastStreakShown = -1; sel = -1; everThrown = false;
    for (let n = 0; n < 3; n++) { netCnt[n] = 5; netRefill[n] = 0; netWig[n] = 0; netPop[n] = 0; }
    spawnT = 0.8; heartFlash = 0; plopCd = 0;
    dragId = -1; dragging = false;
    dOn.fill(false); fOn.fill(false); lOn.fill(false);
  }

  // ================= Logik =================
  const diff = () => clamp(t / 100, 0, 1);
  const groundOf = i => dLane[i] === 0 ? nearG : farG;
  const sfx = i => host.sfx(i);

  function spawnDino() {
    let slot = -1, active = 0;
    for (let i = 0; i < MAXD; i++) { if (!dOn[i]) { if (slot < 0) slot = i; } else if (dW1[i] >= 0) active++; }
    const d = diff();
    const maxActive = Math.trunc(3 + d * 6 + clamp((t - 100) / 30, 0, 3));
    if (slot < 0 || active >= maxActive) return false;
    let type = 0;
    const r = host.rnd;
    const q = r.nextFloat();
    // Abwechslung kommt früh: Babys ab 8 s, Langhälse ab 16 s, Doppelwünsche ab 24 s, Raptoren ab 36 s
    if (t > 16 && q < 0.14) type = 3;
    else if (t > 36 && q < 0.29) type = 2;
    else if (t > 24 && q < 0.45) type = 4;
    else if (t > 8 && q < 0.58) type = 1;
    let lane = (t > 7 && r.nextFloat() < 0.45) ? 1 : 0;
    if (type === 3) lane = 0;
    const dir = (t < 10 || r.nextFloat() < 0.5) ? 1 : -1;
    const sizeMul = type === 1 ? 0.62 : type === 2 ? 0.95 : 1;
    const s = (lane === 0 ? u * 0.205 : u * 0.135) * sizeMul;
    const margin = type === 3 ? s * 1.9 : s * 1.3;
    const sx = dir > 0 ? glassL - margin : glassR + margin;
    // Abstand zu Dinos derselben Spur und Richtung
    for (let j = 0; j < MAXD; j++) if (dOn[j] && dLane[j] === lane && dDir[j] === dir) {
      if (abs(dX[j] - sx) < s * 1.6 + dS[j] * 0.9) return false;
    }
    const base = u * (0.225 + 0.255 * d + 0.2 * clamp((t - 100) / 60, 0, 1.5));
    const spMul = type === 1 ? 1.15 : type === 2 ? 1.75 : type === 3 ? 0.62 : type === 4 ? 0.9 : 1;
    const laneMul = lane === 1 ? 0.82 : 1;
    dOn[slot] = true; dType[slot] = type; dLane[slot] = lane; dX[slot] = sx; dDir[slot] = dir;
    dSpd[slot] = base * spMul * laneMul * (0.9 + 0.2 * r.nextFloat());
    dS[slot] = s; dW1[slot] = r.nextInt(3); dW2[slot] = type === 4 ? r.nextInt(3) : -1;
    dState[slot] = 0; dT[slot] = 0; dPh[slot] = r.nextFloat() * 6; dCol[slot] = r.nextInt(DINO.length);
    dHold[slot] = -1; dHopT[slot] = 0; dStartX[slot] = sx;
    dEndX[slot] = dir > 0 ? glassR + margin : glassL - margin;
    dAge[slot] = 0;
    updateCatch(slot);
    return true;
  }

  function hopOf(i) {
    if (dHopT[i] > 0) return abs(sin(dHopT[i] * 11)) * dS[i] * 0.28;
    // Trippeln: Dino mit Ball hüpft beim Weglaufen leicht im Schritttakt
    if (dW1[i] < 0) return abs(sin(dPh[i])) * dS[i] * 0.06;
    return 0;
  }

  function updateCatch(i) {
    const s = dS[i], g = groundOf(i) - hopOf(i);
    if (dType[i] === 3) { dCX[i] = dX[i] + dDir[i] * 1.18 * s; dCY[i] = g - 2.2 * s; dCR[i] = s * 0.42 + u * 0.025; }
    else { dCX[i] = dX[i] + dDir[i] * 0.4 * s; dCY[i] = g - 0.68 * s; dCR[i] = s * 0.46 + u * 0.025; }
  }

  const progress = i => clamp((dX[i] - dStartX[i]) / (dEndX[i] - dStartX[i]), 0, 1);

  function update(dt) {
    if (over) return;
    t = host.time;
    const d = diff();
    if (heartFlash > 0) heartFlash -= dt;
    if (plopCd > 0) plopCd -= dt;
    // Netze nachfüllen
    for (let n = 0; n < 3; n++) {
      if (netWig[n] > 0) netWig[n] -= dt;
      if (netPop[n] > 0) netPop[n] -= dt;
      if (netCnt[n] < 5) {
        netRefill[n] += dt;
        if (netRefill[n] >= 1.25) { netRefill[n] = 0; netCnt[n]++; netPop[n] = 0.25; }
      } else netRefill[n] = 0;
    }
    // Wolken
    for (let i = 0; i < 4; i++) {
      cloudX[i] += u * 0.012 * dt * (1 + i * 0.3);
      if (cloudX[i] > glassR + u * 0.2) cloudX[i] = glassL - u * 0.2;
    }
    // neue Dinos
    spawnT -= dt;
    if (spawnT <= 0) {
      if (spawnDino()) {
        const base = 1.9 - 1.35 * d - 0.25 * clamp((t - 100) / 50, 0, 1);
        spawnT = base * (0.8 + 0.4 * host.rnd.nextFloat());
      } else spawnT = 0.3;
    }
    // Dinos bewegen
    for (let i = 0; i < MAXD; i++) {
      if (!dOn[i]) continue;
      dAge[i] += dt;
      let sp = dSpd[i];
      if (dState[i] === 1) { dT[i] += dt; sp *= 1 + 0.8 * min(1, dT[i] / 0.3); }   // glücklich mit Ball: bis 1,8-fach
      else if (dState[i] === 2) { dT[i] -= dt; sp *= 0.25; if (dT[i] <= 0) dState[i] = 0; }
      if (dHopT[i] > 0) dHopT[i] -= dt;
      dX[i] += dDir[i] * sp * dt;
      dPh[i] += dt * (dState[i] === 1 ? (dType[i] === 3 ? 15 : 28) : dType[i] === 2 ? 13 : dType[i] === 3 ? 5 : 9);
      updateCatch(i);
      const out = dDir[i] > 0 ? dX[i] > dEndX[i] : dX[i] < dEndX[i];
      if (out) {
        dOn[i] = false;
        if (dW1[i] >= 0) { loseLife(i); if (over) return; }
      }
    }
    // fliegende Bälle
    for (let k = 0; k < MAXF; k++) {
      if (!fOn[k]) continue;
      fT[k] += dt;
      const s = min(1, fT[k] / fDur[k]);
      fX[k] = fSX[k] + (fTX[k] - fSX[k]) * s;
      fY[k] = fSY[k] + (fTY[k] - fSY[k]) * s - fArc[k] * 4 * s * (1 - s);
      const depthK = depthScale(fTY[k]);
      fR[k] = u * (0.042 + (0.032 * depthK - 0.042) * s);
      if (s >= 0.72) {
        let best = -1, bd = 1e9;
        for (let i = 0; i < MAXD; i++) {
          if (!dOn[i]) continue;
          const dd = hypot(fX[k] - dCX[i], fY[k] - dCY[i]);
          if (dd < dCR[i] + fR[k] * 0.5 && dd < bd) { bd = dd; best = i; }
        }
        if (best >= 0) { hitDino(best, k); continue; }
      }
      if (s >= 1) {
        fOn[k] = false;
        addLoose(fX[k], fY[k], (fTX[k] - fSX[k]) / fDur[k] * 0.35, -u * 0.55, groundForY(fY[k]), fC[k], fR[k]);
        if (plopCd <= 0) { sfx(3); plopCd = 0.12; }
      }
    }
    // kullernde Bälle
    for (let k = 0; k < MAXL; k++) {
      if (!lOn[k]) continue;
      lLife[k] -= dt;
      if (lLife[k] <= 0) { lOn[k] = false; continue; }
      lVY[k] += u * 3.2 * dt;
      lX[k] += lVX[k] * dt; lY[k] += lVY[k] * dt;
      lRot[k] += lVX[k] / max(1, lR[k]) * dt * 57;
      if (lY[k] > lG[k]) {
        lY[k] = lG[k];
        if (lVY[k] > u * 0.35 && plopCd <= 0) { sfx(3); plopCd = 0.15; }
        lVY[k] = -lVY[k] * 0.45;
        lVX[k] *= 0.8;
      }
    }
  }

  const depthScale = y => 0.68 + 0.32 * clamp((y - farG) / (nearG - farG), 0, 1);
  const groundForY = y => y < (farG + nearG) * 0.5 - u * 0.05 ? farG - u * 0.01 : nearG - u * 0.02;

  function addLoose(x, y, vx, vy, g, c, r) {
    let k = -1;
    for (let j = 0; j < MAXL; j++) if (!lOn[j]) { k = j; break; }
    if (k < 0) { let minL = 1e9; for (let j = 0; j < MAXL; j++) if (lLife[j] < minL) { minL = lLife[j]; k = j; } }
    lOn[k] = true; lX[k] = x; lY[k] = min(y, g); lVX[k] = vx; lVY[k] = vy; lG[k] = max(g, y); lC[k] = c; lR[k] = r;
    lLife[k] = 1.6; lRot[k] = 0;
  }

  const mult = () => 1 + Math.floor(min(streak, 20) / 5);

  function hitDino(i, k) {
    fOn[k] = false;
    const c = fC[k];
    if (dW1[i] < 0) {   // schon glücklich: Ball prallt freundlich ab
      addLoose(fX[k], fY[k], -dDir[i] * u * 0.3, -u * 0.6, groundOf(i), c, fR[k]);
      return;
    }
    if (c === dW1[i]) {
      streak++;
      const m = mult();
      let pts = (dType[i] === 1 ? 15 : dType[i] === 2 ? 20 : dType[i] === 3 ? 15 : 10) * m;
      dHold[i] = c;
      sfx(1);
      if (dW2[i] >= 0) {
        dW1[i] = dW2[i]; dW2[i] = -1; dHopT[i] = 0.3;
        host.burst(dCX[i], dCY[i], BALL[c], 10);
      } else {
        if (dType[i] === 4) pts += 20 * m;
        dW1[i] = -1; dState[i] = 1; dT[i] = 0; dHopT[i] = 0.57;
        sfx(2);
        host.burst(dCX[i], dCY[i] - dS[i] * 0.3, '#ff7fb0', 22);
        host.burst(dCX[i], dCY[i] - dS[i] * 0.3, BALL[c], 12);
      }
      host.addScore(pts);
      host.popup(dCX[i], dCY[i] - dS[i] * 0.9, '+' + pts, WHITE);
      if (streak % 5 === 0 && streak <= 20) host.popup(w * 0.5, h * 0.24, 'x' + mult() + '!', ACCENT2);
    } else {
      streak = 0;
      dState[i] = 2; dT[i] = 0.55;
      sfx(4);
      addLoose(fX[k], fY[k], -dDir[i] * u * 0.45 + (host.rnd.nextFloat() - 0.5) * u * 0.3, -u * 0.9, groundOf(i) - u * 0.005, c, fR[k]);
      host.popup(dCX[i], dCY[i] - dS[i] * 0.9, '?', '#fff2a8');
    }
  }

  function loseLife(i) {
    lives--;
    streak = 0;
    heartFlash = 0.6;
    sfx(5);
    host.shake(0.25);
    const ex = dDir[i] > 0 ? glassR - u * 0.06 : glassL + u * 0.06;
    host.burst(ex, groundOf(i) - dS[i] * 0.8, '#9fd8ff', 14);
    host.popup(ex - dDir[i] * u * 0.08, groundOf(i) - dS[i] * 1.2, 'aww', '#bfe6ff');
    if (lives <= 0) { over = true; sfx(7); host.gameOver(); }
  }

  function throwBall(n, tx, ty) {
    if (over) return;
    if (!(ty <= sillTop - h * 0.01 && ty >= topB)) return;
    if (netCnt[n] <= 0) { netWig[n] = 0.35; sfx(3); return; }
    let k = -1;
    for (let j = 0; j < MAXF; j++) if (!fOn[j]) { k = j; break; }
    if (k < 0) return;
    netCnt[n]--;
    everThrown = true;
    const sx = netX[n], sy = netY - u * 0.07;
    const dist = hypot(tx - sx, ty - sy);
    fOn[k] = true; fSX[k] = sx; fSY[k] = sy; fTX[k] = tx; fTY[k] = ty; fT[k] = 0;
    fDur[k] = 0.32 + 0.12 * dist / u;
    fArc[k] = u * 0.1 + dist * 0.15;
    fC[k] = n; fX[k] = sx; fY[k] = sy; fR[k] = u * 0.042;
    sfx(0);
  }

  function netAt(x, y) {
    if (y < sillTop - u * 0.05) return -1;
    let best = -1, bd = u * 0.2;
    for (let n = 0; n < 3; n++) { const d = abs(x - netX[n]); if (d < bd) { bd = d; best = n; } }
    return best;
  }

  // ================= Eingabe =================
  function touchDown(id, x, y) {
    if (over) return;
    const n = netAt(x, y);
    if (n >= 0) { sel = n; sfx(6); dragId = id; dragging = true; dragX = x; dragY = y; return; }
    if (sel >= 0 && !dragging) throwBall(sel, x, y);
  }
  function touchMove(id, x, y) { if (dragging && id === dragId) { dragX = x; dragY = y; } }
  function touchUp(id, x, y) {
    if (dragging && id === dragId) {
      dragging = false; dragId = -1;
      if (sel >= 0 && y < sillTop - u * 0.03) throwBall(sel, x, y);
    }
  }

  // ================= Zeichnen =================
  // --- Pfade (zeichnen in den aktuellen Kontext, ohne Objekte anzulegen) ---
  function starPath() {
    ctx.beginPath();
    for (let k = 0; k < 10; k++) { const a = -PI / 2 + k * PI / 5, r = k % 2 === 0 ? 1 : 0.45; if (k === 0) ctx.moveTo(cos(a) * r, sin(a) * r); else ctx.lineTo(cos(a) * r, sin(a) * r); }
    ctx.closePath();
  }
  function heartPath() { ctx.beginPath(); ctx.moveTo(0, 0.95); ctx.bezierCurveTo(-1.25, 0.05, -0.95, -1.05, 0, -0.45); ctx.bezierCurveTo(0.95, -1.05, 1.25, 0.05, 0, 0.95); ctx.closePath(); }
  function bagPath() { ctx.beginPath(); ctx.moveTo(-0.95, -0.55); ctx.bezierCurveTo(-1.15, 0.4, -0.55, 0.95, 0, 0.95); ctx.bezierCurveTo(0.55, 0.95, 1.15, 0.4, 0.95, -0.55); ctx.closePath(); }
  function tailPath() { ctx.beginPath(); ctx.moveTo(-0.3, -0.62); ctx.quadraticCurveTo(-0.75, -0.55, -0.98, -0.22); ctx.quadraticCurveTo(-0.6, -0.26, -0.3, -0.28); ctx.closePath(); }
  function raptorTail() { ctx.beginPath(); ctx.moveTo(-0.3, -0.6); ctx.quadraticCurveTo(-0.85, -0.62, -1.2, -0.5); ctx.quadraticCurveTo(-0.8, -0.38, -0.3, -0.34); ctx.closePath(); }
  function bandanaPath() { ctx.beginPath(); ctx.moveTo(0.12, -0.72); ctx.lineTo(0.42, -0.62); ctx.lineTo(0.2, -0.44); ctx.closePath(); }
  function shellPath() {
    ctx.beginPath(); ctx.moveTo(0.1, -1.12); ctx.quadraticCurveTo(0.12, -1.42, 0.38, -1.42); ctx.quadraticCurveTo(0.64, -1.42, 0.64, -1.12);
    ctx.lineTo(0.56, -1.2); ctx.lineTo(0.5, -1.1); ctx.lineTo(0.42, -1.2); ctx.lineTo(0.34, -1.1); ctx.lineTo(0.26, -1.2); ctx.lineTo(0.18, -1.1); ctx.closePath();
  }
  function neckPath() { ctx.beginPath(); ctx.moveTo(0.3, -0.95); ctx.bezierCurveTo(0.55, -1.4, 0.75, -1.9, 0.98, -2.15); ctx.lineTo(1.22, -2.05); ctx.bezierCurveTo(1.0, -1.7, 0.85, -1.1, 0.72, -0.55); ctx.closePath(); }
  function lnTail() { ctx.beginPath(); ctx.moveTo(-0.55, -0.85); ctx.quadraticCurveTo(-1.3, -0.75, -1.75, -0.2); ctx.quadraticCurveTo(-1.15, -0.4, -0.55, -0.45); ctx.closePath(); }
  function bubbleTail() { ctx.beginPath(); ctx.moveTo(-0.25, 0.8); ctx.lineTo(0, 1.35); ctx.lineTo(0.25, 0.8); ctx.closePath(); }
  function tipPath() { ctx.beginPath(); ctx.moveTo(-0.45, 1.0); ctx.lineTo(0, 2.1); ctx.lineTo(0.45, 1.0); ctx.closePath(); }
  function leafPath() { ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(0.5, -0.35, 1, 0.15); ctx.quadraticCurveTo(0.5, -0.05, 0, 0); ctx.closePath(); }
  function crownPath() {
    ctx.beginPath(); ctx.moveTo(0.2, -1.14); ctx.lineTo(0.2, -1.36); ctx.lineTo(0.29, -1.25); ctx.lineTo(0.36, -1.4);
    ctx.lineTo(0.43, -1.25); ctx.lineTo(0.52, -1.36); ctx.lineTo(0.52, -1.14); ctx.closePath();
  }
  function hills(base, step, amp, y1, y2, yEnd) {
    ctx.beginPath(); ctx.moveTo(glassL - 10, base);
    for (let x = glassL - 10, k = 0; x < glassR + 10; x += step, k++) ctx.quadraticCurveTo(x + amp, h * (k % 2 === 0 ? y1 : y2), x + step, yEnd);
    ctx.lineTo(glassR + 10, sillTop); ctx.lineTo(glassL - 10, sillTop); ctx.closePath();
  }

  // --- Grundformen ---
  function circle(x, y, r, col) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  function rect(l, tp, r, b, col) { ctx.fillStyle = col; ctx.fillRect(l, tp, r - l, b - tp); }
  function oval(l, tp, r, b) { ctx.beginPath(); ctx.ellipse((l + r) / 2, (tp + b) / 2, (r - l) / 2, (b - tp) / 2, 0, 0, TAU); }
  function fillOval(l, tp, r, b, col) { ctx.fillStyle = col; oval(l, tp, r, b); ctx.fill(); }
  function roundRect(l, tp, r, b, rad) {
    const q = max(0, min(rad, (r - l) / 2, (b - tp) / 2));
    ctx.beginPath(); ctx.moveTo(l + q, tp);
    ctx.arcTo(r, tp, r, b, q); ctx.arcTo(r, b, l, b, q); ctx.arcTo(l, b, l, tp, q); ctx.arcTo(l, tp, r, tp, q); ctx.closePath();
  }
  function arc(l, tp, r, b, start, sweep, center) {   // wie Android drawArc (Winkel in Grad)
    const cx = (l + r) / 2, cy = (tp + b) / 2;
    ctx.beginPath(); if (center) ctx.moveTo(cx, cy);
    ctx.ellipse(cx, cy, (r - l) / 2, (b - tp) / 2, 0, start * RAD, (start + sweep) * RAD);
    if (center) ctx.closePath();
  }
  function line(x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  function pen(col, width) { ctx.strokeStyle = col; ctx.lineWidth = width; }
  // füllt den aktuellen Pfad und zieht die Kontur
  function inked(col) { ctx.fillStyle = col; ctx.fill(); pen(INK, OL); ctx.stroke(); }
  function ovalO(l, tp, r, b, col) { oval(l, tp, r, b); inked(col); }
  function rrO(l, tp, r, b, rad, col) { roundRect(l, tp, r, b, rad); inked(col); }
  function circO(x, y, r, col) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); inked(col); }
  function rotateAt(deg, px, py) { ctx.translate(px, py); ctx.rotate(deg * RAD); ctx.translate(-px, -py); }

  function render(c) {
    ctx = c;
    const tt = host.time;
    ctx.save();
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.save();
    ctx.beginPath(); ctx.rect(glassL, topB, glassR - glassL, sillTop - topB); ctx.clip();
    drawOutside(tt);
    const mid = (farG + nearG) * 0.5;
    for (let i = 0; i < MAXD; i++) if (dOn[i] && dLane[i] === 1) drawDino(i, tt);            // ferne Spur
    for (let k = 0; k < MAXL; k++) if (lOn[k] && lG[k] < mid) drawLoose(k);
    for (let k = 0; k < MAXL; k++) if (lOn[k] && lG[k] >= mid) drawLoose(k);                 // nahe Spur
    for (let i = 0; i < MAXD; i++) if (dOn[i] && dLane[i] === 0) drawDino(i, tt);
    for (let i = 0; i < MAXD; i++) if (dOn[i] && dLane[i] === 1) drawBubble(i, tt);          // Wunschblasen immer ganz oben
    for (let i = 0; i < MAXD; i++) if (dOn[i] && dLane[i] === 0) drawBubble(i, tt);
    ctx.restore();
    drawFrame(tt);
    drawNets(tt);
    drawAim();
    for (let k = 0; k < MAXF; k++) if (fOn[k]) {
      circle(fX[k], fSY[k] + (fTY[k] - fSY[k]) * min(1, fT[k] / fDur[k]) + fR[k] * 0.6, fR[k] * 0.7, 'rgba(0,0,0,0.2)');   // Schatten
      drawBall(fX[k], fY[k], fR[k], fC[k], fT[k] * 720);
    }
    drawHud(tt);
    ctx.restore();
  }

  function drawOutside(tt) {
    if (!sky) { sky = ctx.createLinearGradient(0, topB, 0, sillTop); sky.addColorStop(0, '#8fd3f4'); sky.addColorStop(0.55, '#cff0f7'); sky.addColorStop(1, '#fff1c9'); }
    rect(glassL, topB, glassR, sillTop, sky);
    const sx = glassL + (glassR - glassL) * 0.16;                                             // Sonne
    circle(sx, h * 0.25, u * 0.1 + sin(tt * 1.3) * u * 0.005, 'rgba(255,243,160,0.333)');
    circle(sx, h * 0.25, u * 0.068, '#ffe27a');
    for (let i = 0; i < 3; i++) {                                                             // Wolken
      const x = cloudX[i], y = cloudY[i], s = cloudS[i];
      circle(x, y, s, CLOUD); circle(x + s * 1.1, y + s * 0.2, s * 0.8, CLOUD); circle(x - s * 1.05, y + s * 0.25, s * 0.7, CLOUD);
      roundRect(x - s * 1.7, y, x + s * 1.8, y + s * 0.9, s * 0.45); ctx.fill();
    }
    const vx = w * 0.66;                                                                      // Vulkan + Hügel
    ctx.fillStyle = '#c3b6dc'; ctx.beginPath(); ctx.moveTo(vx - u * 0.42, h * 0.44); ctx.lineTo(vx - u * 0.08, h * 0.25);
    ctx.quadraticCurveTo(vx, h * 0.235, vx + u * 0.08, h * 0.25); ctx.lineTo(vx + u * 0.42, h * 0.44); ctx.closePath(); ctx.fill();
    fillOval(vx - u * 0.08, h * 0.232, vx + u * 0.08, h * 0.262, '#e9b9ce');
    ctx.fillStyle = '#b4e3c6'; hills(h * 0.45, u * 0.8, u * 0.4, 0.33, 0.37, h * 0.42); ctx.fill();
    ctx.fillStyle = '#9ed8b2'; hills(h * 0.5, u * 1.1, u * 0.55, 0.4, 0.43, h * 0.49); ctx.fill();
    rect(glassL, farG - u * 0.035, glassR, sillTop, '#74c493');                               // Wiese + zwei Wege
    rect(glassL, farG - u * 0.03, glassR, farG + u * 0.035, PATH_C);
    rect(glassL, nearG - u * 0.035, glassR, sillTop, PATH_C);
    rect(glassL, farG - u * 0.03, glassR, farG - u * 0.026, '#d9c48e');
    rect(glassL, nearG - u * 0.035, glassR, nearG - u * 0.03, '#d9c48e');
  }

  function drawBall(x, y, r, col, rot) {
    circle(x, y, r, INK);
    const ri = r * 0.84;
    circle(x, y, ri, BALL[col]);
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = WHITE;
    if (col === 0) { ctx.rotate(rot * 0.3 * RAD); ctx.scale(ri * 0.74, ri * 0.74); starPath(); ctx.fill(); }
    else if (col === 1) {
      ctx.rotate(rot * 0.3 * RAD);
      ctx.beginPath(); ctx.arc(0, -ri * 0.46, ri * 0.23, 0, TAU);
      ctx.moveTo(-ri * 0.21, ri * 0.28); ctx.arc(-ri * 0.44, ri * 0.28, ri * 0.23, 0, TAU);
      ctx.moveTo(ri * 0.67, ri * 0.28); ctx.arc(ri * 0.44, ri * 0.28, ri * 0.23, 0, TAU);
      ctx.fill();
    } else {
      ctx.rotate((-20 + rot * 0.05) * RAD);
      const hl = ri * 0.66;
      pen(WHITE, ri * 0.28); line(-hl, -ri * 0.36, hl, -ri * 0.36); line(-hl, ri * 0.36, hl, ri * 0.36);
    }
    ctx.restore();
    circle(x - r * 0.45, y - r * 0.47, r * 0.13, 'rgba(255,255,255,0.6)');
  }

  function drawLoose(k) {
    const a = clamp(lLife[k] / 0.4, 0, 1);
    if (a < 1) { ctx.save(); ctx.globalAlpha = a; }
    fillOval(lX[k] - lR[k], lG[k] + lR[k] * 0.7, lX[k] + lR[k], lG[k] + lR[k] * 1.1, 'rgba(0,0,0,0.2)');
    drawBall(lX[k], lY[k], lR[k], lC[k], lRot[k]);
    if (a < 1) ctx.restore();
  }

  function drawDino(i, tt) {
    const s = dS[i], dir = dDir[i], ty = dType[i];
    const g = groundOf(i) - hopOf(i);
    const flee = dW1[i] < 0;
    const happy = dState[i] === 1 || dHopT[i] > 0;
    const confused = dState[i] === 2;
    const sad = !happy && dW1[i] >= 0 && progress(i) > 0.72;
    const lift = (groundOf(i) - g) / s;                                                       // Schatten (schrumpft beim Hüpfen)
    const shw = (ty === 3 ? 1.0 : 0.55) * (1 - lift * 0.8);
    fillOval(dX[i] - s * shw, groundOf(i) - s * 0.05, dX[i] + s * shw, groundOf(i) + s * 0.07, 'rgba(0,0,0,0.22)');
    ctx.save();
    ctx.translate(dX[i], g);
    ctx.scale(dir * s, s);
    if (confused) ctx.rotate(sin(tt * 14) * 4 * RAD);
    if (flee) ctx.rotate((ty === 3 ? 3 : 6) * RAD);   // Vorlage beim Rennen
    if (ty === 3) drawLongneck(i, tt, happy, sad, confused); else drawSmallDino(i, tt, happy, sad, confused);
    ctx.restore();
    if (confused) {
      ctx.font = fontQ[dType[i] === 1 ? 1 : dType[i] === 2 ? 2 : 0][dLane[i]]; ctx.textAlign = 'center';
      const qx = dX[i] + dir * s * 0.3, qy = g - (ty === 3 ? 2.6 : 1.4) * s;
      ctx.fillStyle = INK; ctx.fillText('?', qx + s * 0.03, qy + s * 0.03);
      ctx.fillStyle = WHITE; ctx.fillText('?', qx, qy);
    }
  }

  function drawDust(ph) {
    ctx.save();
    for (let k = 0; k < 3; k++) {
      const f = (ph * 0.16 + k / 3) % 1;
      ctx.globalAlpha = (1 - f) * 170 / 255;
      circle(-0.5 - f * 0.6, -0.07 - f * 0.16, 0.05 + f * 0.09, WHITE);
    }
    ctx.restore();
  }

  function drawSmallDino(i, tt, happy, sad, confused) {
    const ph = dPh[i], ty = dType[i];
    const body = DINO[dCol[i]], dark = DINO_DARK[dCol[i]];
    const flee = dW1[i] < 0;
    const bob = flee ? 0.01 : abs(sin(ph)) * 0.04;
    ctx.translate(0, -bob);
    if (flee) drawDust(ph);
    // Schwanz (wedelt)
    ctx.save(); rotateAt(sin(tt * (happy ? 18 : 7) + ph) * (happy ? 14 : 7), -0.3, -0.45);
    if (ty === 2) raptorTail(); else tailPath();
    inked(body);
    ctx.restore();
    // Beine (beim Weglaufen: kurze, schnelle, hohe Trippelschritte)
    const amp = flee ? 0.16 : 0.09;
    const l1 = max(0, sin(ph)) * amp, l2 = max(0, -sin(ph)) * amp;
    const sw = flee ? 0.07 : 0.02;
    const o1 = sin(ph) * sw, o2 = -sin(ph) * sw;
    rrO(-0.3 + o2, -0.32 - l2, -0.06 + o2, bob - l2, 0.09, dark);
    // Rückenplatten (hinter dem Körper)
    if (ty === 2) {
      pen(INK, OL * 2.2); line(-0.2, -0.7, -0.14, -0.54); line(0.0, -0.72, 0.05, -0.55);
      pen(dark, OL); line(-0.2, -0.7, -0.14, -0.54); line(0.0, -0.72, 0.05, -0.55);
    } else { circO(-0.3, -0.74, 0.085, dark); circO(-0.1, -0.84, 0.1, dark); circO(0.1, -0.84, 0.09, dark); }
    // Körper
    if (ty === 2) ovalO(-0.42, -0.74, 0.4, -0.2, body); else ovalO(-0.44, -0.8, 0.42, -0.12, body);
    fillOval(-0.1, -0.58, 0.34, -0.18, BELLY);
    rrO(0.04 + o1, -0.32 - l1, 0.26 + o1, bob - l1, 0.09, body);                              // vorderes Bein
    const wish = dW1[i];
    if (wish >= 0) { bandanaPath(); inked(BALL[wish]); }                                      // Halstuch in Wunschfarbe
    // Kopf + Schnauze als eine Silhouette
    const sn = ty === 2 ? 0.84 : 0.78;
    circle(0.36, -0.88, 0.28 + OL * 0.5, INK);
    fillOval(0.4 - OL * 0.5, -0.97 - OL * 0.5, sn + OL * 0.5, -0.7 + OL * 0.5, INK);
    circle(0.36, -0.88, 0.28 - OL * 0.5, body);
    fillOval(0.4, -0.97 + OL * 0.5, sn - OL * 0.5, -0.7 - OL * 0.5, body);
    circle(sn - 0.09, -0.89, 0.022, dark);                                                    // Nasenloch, Bäckchen
    circle(0.5, -0.76, 0.065, 'rgba(255,95,138,0.5)');
    if (ty === 2) { ovalO(0.06, -1.26, 0.2, -1.02, dark); ovalO(0.18, -1.32, 0.32, -1.08, dark); }   // Kopfschmuck je Typ
    if (ty === 1) { shellPath(); inked('#fffdf2'); }
    if (ty === 4) { crownPath(); inked('#ffd34d'); }
    drawEye(0.46, -0.95, 0.1, happy, sad, tt);
    // Mund
    pen(INK, 0.04);
    if (sad) { arc(0.55, -0.77, 0.7, -0.68, 200, 140, false); ctx.stroke(); }
    else if (confused) line(0.56, -0.76, 0.68, -0.74);
    else if (happy) { arc(0.52, -0.86, 0.72, -0.7, 0, 180, true); ctx.fillStyle = '#8e2a45'; ctx.fill(); ctx.stroke(); }
    else { arc(0.52, -0.86, 0.72, -0.72, 20, 130, false); ctx.stroke(); }
    // Ärmchen
    if (dHold[i] >= 0 && (happy || flee)) {   // Ball fest im Arm
      drawArm(0.28, -0.56, 36, dark);
      drawBall(0.5, -0.45, 0.155, dHold[i], 0);
      drawArm(0.3, -0.54, 24, body);
    } else {
      const armA = (dW1[i] >= 0 && !confused) ? -55 + sin(tt * 11 + ph) * 22 : 15;
      drawArm(0.28, -0.56, armA - 12, dark);
      drawArm(0.33, -0.54, armA, body);
    }
  }

  function drawArm(x, y, ang, col) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(ang * RAD);
    pen(INK, 0.13); line(0, 0, 0.15, 0);
    circle(0.16, 0, 0.075, INK);
    pen(col, 0.072); line(0, 0, 0.15, 0);
    circle(0.16, 0, 0.05, col);
    ctx.restore();
  }

  function drawEye(x, y, r, happy, sad, tt) {
    if (happy) { pen(INK, r * 0.5); arc(x - r, y - r * 0.5, x + r, y + r * 1.3, 200, 140, false); ctx.stroke(); return; }
    if (((tt * 0.7 + x * 3) % 4) < 0.12) { pen(INK, r * 0.45); line(x - r, y, x + r, y); return; }   // Blinzeln
    circle(x, y, r + r * 0.28, INK);
    circle(x, y, r, WHITE);
    const py = sad ? y + r * 0.3 : y - r * 0.05;
    circle(x + r * 0.22, py, r * 0.64, INK);
    circle(x + r * 0.4, py - r * 0.28, r * 0.24, WHITE);
    if (sad) {
      pen(INK, r * 0.36); line(x - r * 0.7, y - r * 1.55, x + r * 1.0, y - r * 1.25);
      circle(x + r * 0.2, y + r * 1.7 + ((tt * 1.5) % 1) * r * 0.8, r * 0.32, 'rgba(143,208,255,0.87)');
    }
  }

  function drawLongneck(i, tt, happy, sad, confused) {
    const ph = dPh[i];
    const body = DINO[dCol[i]], dark = DINO_DARK[dCol[i]];
    const flee = dW1[i] < 0;
    if (flee) drawDust(ph);
    ctx.save(); rotateAt(sin(tt * 3 + ph) * 5, -0.55, -0.6); lnTail(); inked(body); ctx.restore();
    // Beine
    const amp = flee ? 0.15 : 0.08;
    const l1 = max(0, sin(ph)) * amp, l2 = max(0, -sin(ph)) * amp;
    rrO(-0.5, -0.52 - l1, -0.26, -l1, 0.09, dark);
    rrO(0.3, -0.52 - l2, 0.54, -l2, 0.09, dark);
    const sway = sin(tt * 1.6 + ph * 0.3) * 3;
    ctx.save(); rotateAt(sway, 0.5, -0.8); neckPath(); inked(body); ctx.restore();            // Hals (hinter dem Körper)
    ovalO(-0.7, -1.2, 0.75, -0.35, body);                                                     // Körper
    fillOval(-0.45, -0.75, 0.55, -0.4, BELLY);
    circle(-0.3, -0.98, 0.09, dark); circle(0.0, -1.06, 0.11, dark); circle(0.3, -0.98, 0.08, dark);
    rrO(-0.38, -0.52 - l2, -0.14, -l2, 0.09, body);
    rrO(0.42, -0.52 - l1, 0.66, -l1, 0.09, body);
    ctx.save(); rotateAt(sway, 0.5, -0.8);                                                    // Kopf mit Hals-Wiegen
    const wish = dW1[i];
    if (wish >= 0) rrO(0.52, -1.3, 0.98, -1.08, 0.1, BALL[wish]);                             // Halstuch
    ovalO(0.9, -2.46, 1.48, -2.04, body);
    circle(1.3, -2.15, 0.06, 'rgba(255,95,138,0.5)');
    drawEye(1.12, -2.31, 0.09, happy, sad, tt);
    circle(1.42, -2.27, 0.02, dark);
    pen(INK, 0.04);
    if (sad) { arc(1.22, -2.17, 1.38, -2.08, 200, 140, false); ctx.stroke(); }
    else if (happy) { arc(1.2, -2.26, 1.4, -2.08, 0, 180, true); ctx.fillStyle = '#8e2a45'; ctx.fill(); ctx.stroke(); }
    else if (!confused) { arc(1.2, -2.24, 1.4, -2.1, 20, 130, false); ctx.stroke(); }
    if (dHold[i] >= 0 && (happy || dW1[i] < 0)) drawBall(1.52, -2.0, 0.17, dHold[i], 0);
    ctx.restore();
  }

  function bubblePass(bx, by, hw, hh, br, dir, t3, grow, col) {
    ctx.fillStyle = col;
    roundRect(bx - hw - grow, by - hh - grow, bx + hw + grow, by + hh + grow, hh + grow); ctx.fill();
    ctx.save();
    if (t3) { ctx.translate(bx - dir * hw * 0.9, by + hh * 0.2); ctx.rotate(dir * 70 * RAD); ctx.scale(br, br); ctx.translate(0, -0.8); }
    else { ctx.translate(bx, by); ctx.scale(br, br); }
    tipPath(); ctx.fill();
    if (grow > 0) { pen(col, 2 * grow / br); ctx.stroke(); }
    ctx.restore();
  }

  function drawBubble(i, tt) {
    if (dW1[i] < 0 || dState[i] === 2) return;
    const s = dS[i], g = groundOf(i) - hopOf(i);
    const two = dW2[i] >= 0;
    const br = u * (dLane[i] === 0 ? 0.052 : 0.042);
    const urgent = progress(i) > 0.72;
    const wob = urgent ? sin(tt * 20) * u * 0.004 : sin(tt * 3 + dPh[i]) * u * 0.003;
    const t3 = dType[i] === 3;
    const bx = t3 ? dX[i] + dDir[i] * (1.3 * s + br * 2.6) : dX[i] + dDir[i] * 0.3 * s;
    const by = t3 ? g - 2.3 * s + wob : g - 1.12 * s - br * 2.0 + wob;
    const hw = two ? br * 2.3 : br * 1.3, hh = br * 1.3;
    bubblePass(bx, by, hw, hh, br, dDir[i], t3, u * 0.0075, urgent ? '#e0304f' : INK);
    bubblePass(bx, by, hw, hh, br, dDir[i], t3, 0, urgent ? '#ffe6ec' : WHITE);
    if (two) { drawBall(bx - br * 1.05, by, br, dW1[i], 0); drawBall(bx + br * 1.05, by, br * 0.82, dW2[i], 0); }
    else drawBall(bx, by, br, dW1[i], 0);
  }

  function drawFrame(tt) {
    const ow = u * 0.014;
    rect(0, 0, w, topB, WOOD); rect(0, 0, fw, h, WOOD); rect(w - fw, 0, w, h, WOOD);          // Rahmen
    rect(fw * 0.12, 0, fw * 0.24, h, WOOD_L);                                                 // Leisten
    rect(w - fw * 0.24, 0, w - fw * 0.12, h, WOOD_L);
    rect(0, topB * 0.14, w, topB * 0.26, WOOD_L);
    rect(fw * 0.8, topB, fw, sillTop, WOOD_D); rect(w - fw, topB, w - fw * 0.8, sillTop, WOOD_D); rect(fw, topB * 0.8, w - fw, topB, WOOD_D);
    pen(INK, ow); ctx.strokeRect(fw, topB, w - fw * 2, sillTop - topB);                       // Kontur um die Glasöffnung
    rect(0, sillTop, w, sillTop + h * 0.04, WOOD_L);                                          // Fensterbank
    rect(0, sillTop + h * 0.04, w, h, '#f7e8ce');
    rect(0, sillTop + h * 0.04, w, sillTop + h * 0.055, 'rgba(0,0,0,0.133)');
    pen(INK, ow); line(0, sillTop, w, sillTop); line(0, sillTop + h * 0.04, w, sillTop + h * 0.04);
    drawPot(fw * 0.5, tt); drawPot(w - fw * 0.5, tt + 1);                                     // Topfpflänzchen
  }

  function drawPot(x, tt) {
    const y = sillTop + h * 0.025;
    for (let k = 0; k < 3; k++) {
      ctx.save(); ctx.translate(x, y - u * 0.03); ctx.rotate((-130 + k * 40 + sin(tt + k) * 3) * RAD); ctx.scale(u * 0.07, u * 0.07);
      leafPath(); ctx.fillStyle = '#4fb05a'; ctx.fill(); pen(INK, 0.07); ctx.stroke();
      ctx.restore();
    }
    pen(INK, u * 0.007);
    ctx.fillStyle = '#e0805a'; roundRect(x - u * 0.04, y - u * 0.035, x + u * 0.04, y + u * 0.04, u * 0.012); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c9694a'; roundRect(x - u * 0.047, y - u * 0.042, x + u * 0.047, y - u * 0.02, u * 0.008); ctx.fill(); ctx.stroke();
  }

  const NET_BX = [-0.42, 0.0, 0.42, -0.22, 0.22], NET_BY = [0.42, 0.5, 0.42, 0.02, 0.02];

  function drawNets(tt) {
    const hook = sillTop + h * 0.04;
    for (let n = 0; n < 3; n++) {
      const selected = n === sel, x = netX[n];
      const wig = netWig[n] > 0 ? sin(netWig[n] * 50) * 6 : 0;
      const bounce = selected ? sin(tt * 6) * u * 0.004 - u * 0.008 : 0;
      const ry = netY - netS * 0.55 + bounce;
      pen(INK, u * 0.014); line(x - netS * 0.8, ry, x - netS * 0.62, hook); line(x + netS * 0.8, ry, x + netS * 0.62, hook);
      pen(WOOD_D, u * 0.007); line(x - netS * 0.8, ry, x - netS * 0.62, hook); line(x + netS * 0.8, ry, x + netS * 0.62, hook);
      ctx.save();
      ctx.translate(x, netY + bounce); ctx.rotate(wig * RAD); ctx.scale(netS, netS);
      bagPath();
      if (selected) { pen(SEL, 0.34); ctx.stroke(); }
      ctx.fillStyle = '#fff3d6'; ctx.fill();
      const cnt = netCnt[n];
      const pop = netPop[n] > 0 ? 1 + netPop[n] * 1.2 : 1;
      for (let b = 0; b < cnt; b++) drawBall(NET_BX[b], NET_BY[b], b === cnt - 1 ? 0.3 * pop : 0.3, n, 0);
      // Maschen (zart, über den Bällen), alle in einem Pfad
      ctx.save(); bagPath(); ctx.clip();
      ctx.beginPath();
      for (let k = -1.6; k < 1.6; k += 0.34) { ctx.moveTo(k - 1, -0.6); ctx.lineTo(k + 1, 1.1); ctx.moveTo(k + 1, -0.6); ctx.lineTo(k - 1, 1.1); }
      pen('rgba(255,255,255,0.6)', 0.03); ctx.stroke();
      ctx.restore();
      bagPath(); pen(INK, 0.075); ctx.stroke();
      pen(INK, 0.22); line(-0.95, -0.55, 0.95, -0.55);                                        // Rand
      pen(selected ? SEL : WOOD_L, 0.1); line(-0.95, -0.55, 0.95, -0.55);
      ctx.restore();
      drawBall(x + netS * 1.22, netY - netS * 0.15 + bounce, netS * 0.26, n, 0);              // Kennzeichen-Ball
    }
    // Hinweis-Pfeil bis zum ersten Wurf
    if (!everThrown && sel < 0) {
      const ay = sillTop - u * 0.07 + sin(host.time * 6) * u * 0.015;
      for (let m = 0; m < 3; m++) for (let pass = 0; pass < 2; pass++) {
        const sc = u * (pass === 0 ? 0.05 : 0.04);
        ctx.save(); ctx.translate(netX[m], ay); ctx.scale(sc, sc);
        rect(-0.35, -1.4, 0.35, 0, pass === 0 ? INK : WHITE);
        ctx.translate(0, -0.3); bubbleTail(); ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawAim() {
    if (!dragging || sel < 0 || dragY >= sillTop - u * 0.03) return;
    const sx = netX[sel], sy = netY - u * 0.07;
    const a = u * 0.1 + hypot(dragX - sx, dragY - sy) * 0.15;
    for (let k = 1; k <= 9; k++) {
      const s = k / 10, x = sx + (dragX - sx) * s, y = sy + (dragY - sy) * s - a * 4 * s * (1 - s);
      circle(x, y, u * 0.0105, INK); circle(x, y, u * 0.0075, WHITE);
    }
    ctx.beginPath(); ctx.arc(dragX, dragY, u * 0.045, 0, TAU);
    pen(INK, u * 0.012); ctx.stroke(); pen(BALL[sel], u * 0.006); ctx.stroke();
    drawBall(dragX, dragY, u * 0.032, sel, 0);
  }

  function drawHud(tt) {
    for (let k = 0; k < 3; k++) {                                                             // Herzen unten links
      const x = w * 0.06 + k * u * 0.085, y = h * 0.93;
      const alive = k < lives;
      const pulse = alive && k === lives - 1 && lives === 1 ? 1 + sin(tt * 8) * 0.08 : 1;
      const flash = !alive && k === lives && heartFlash > 0 ? 1.3 : 1;
      ctx.save(); ctx.translate(x, y); ctx.scale(u * 0.03 * pulse * flash, u * 0.03 * pulse * flash);
      heartPath(); ctx.fillStyle = alive ? '#ff4f73' : '#e4d6bc'; ctx.fill(); pen(INK, 0.2); ctx.stroke();
      if (alive) circle(-0.4, -0.3, 0.17, 'rgba(255,255,255,0.67)');
      ctx.restore();
    }
    if (streak >= 2) {                                                                        // Serie unten rechts
      if (streak !== lastStreakShown) { lastStreakShown = streak; streakStr = 'x' + mult() + '  (' + streak + ')'; }
      ctx.font = fontHud; ctx.textAlign = 'right';
      const tx = w * 0.93, ty = h * 0.945;
      ctx.fillStyle = INK; ctx.fillText(streakStr, tx + u * 0.004, ty + u * 0.005);
      ctx.fillStyle = '#e8731a'; ctx.fillText(streakStr, tx, ty);
    }
  }

  // Lesezugriff für den Test-Bot (nur Verweise auf die Zustandsfelder)
  const dbg = { dOn, dType, dLane, dW1, dW2, dState, dAge, dCX, dCY, dDir, dSpd, dX, dEndX, netX, netCnt, netY: 0, sel: -1, glassL: 0, glassR: 0, lives: 3, streak: 0 };

  const game = {
    info: { id: 17, key: 'dinoballs', title: 'Dinos Love Balls', inspiredBy: 'Tapper (1983) / Carnival (1980)',
      howToDe: 'Tippe ein Netz an und dann den Dino, der diese Ballfarbe möchte.',
      howToEn: 'Tap a net, then tap the dino that wants that ball colour.' },
    theme: { bg: '#2f5d50', panel: 'rgba(31,61,53,0.8)', text: '#fff6e0', accent: '#ffb347', accent2: ACCENT2, font: 'bold sans-serif' },
    portrait: false,
    song, sfx: SFX,
    host: null,
    reset, update, render, touchDown, touchMove, touchUp,
    intensity: () => diff(),
    debug() { dbg.netY = netY; dbg.sel = sel; dbg.glassL = glassL; dbg.glassR = glassR; dbg.lives = lives; dbg.streak = streak; return dbg; }
  };
  Arcade.register(game);
})();
