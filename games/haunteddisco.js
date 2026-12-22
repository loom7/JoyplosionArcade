"use strict";
// Haunted Disco – Hochkant-Rhythmusspiel, Zeitbasis ausschließlich host.beat (Port von HauntedDisco.kt).
(function () {
  const BPM0 = 116, BPM1 = 140, LANES = 4, MAXT = 64, FACETS = 64, SPOTS = 22, WINDOWS = 9, NPAT = 8;
  const LANE_COL = ["#3dffa8", "#ff4fc8", "#ffd640", "#45d8ff"];
  const WHITE = "#ffffff", ACCENT = "#3dffa8", ACCENT2 = "#ff4fc8";
  // Rhythmus-Vorlagen je Takt: 8 Achtel, 'x' = Gespenst. Offbeats erst ab Stufe 2.
  const TPL = [
    ["x...x...", "x...x...", "x.x.x...", "x...x.x."],
    ["x.x.x.x.", "x.x.x...", "x...x.x.", "x.x.x.x."],
    ["x.x.x.xx", "x.xxx.x.", "x.x.xxx.", "x.x.x.x."],
    ["x.xxx.xx", "xxx.x.xx", "x.xxxxx.", "x.xxx.x."],
    // Stufe 4 (erst nach ~100 s): lange Achtelketten
    ["xxxxx.xx", "x.xxxxxx", "xxxxxxx.", "xxx.xxxx"]
  ];
  // Bahn-Motive (wie Melodiekonturen)
  const PAT = [[0, 1, 2, 3], [3, 2, 1, 0], [0, 2, 1, 3], [1, 2, 1, 2], [0, 3, 1, 2], [0, 1, 2, 1], [3, 1, 2, 0], [2, 0, 3, 1]];

  // Facettenfarben vorab: 5 Varianten x Grauwert
  const FACET_COL = [];
  for (let v = 0; v < 5; v++) {
    const row = [];
    for (let g = 0; g < 256; g++) {
      const c = v === 0 ? [g, g >> 1, g] : v === 1 ? [g >> 1, g, Math.trunc(g * 3 / 4)] : v === 2 ? [g, Math.trunc(g * 5 / 6), Math.trunc(g / 3)] : [g, g, g];
      row.push("rgb(" + c[0] + "," + c[1] + "," + c[2] + ")");
    }
    FACET_COL.push(row);
  }

  // Deko-Zufall wie kotlin.random.Random(seed) (XorWow) – feste Anordnung wie im Original
  function kotlinRandom(seed) {
    let x = seed | 0, y = seed >> 31, z = 0, w = 0, v = ~x, addend = (x << 10) ^ (y >>> 4);
    function next() {
      let t = x; t ^= t >>> 2; x = y; y = z; z = w; const v0 = v; w = v0;
      t = (t ^ (t << 1)) ^ v0 ^ (v0 << 4); v = t; addend = (addend + 362437) | 0;
      return (t + addend) | 0;
    }
    for (let i = 0; i < 64; i++) next();
    return { nextFloat: () => (next() >>> 8) / 16777216, nextBoolean: () => (next() >>> 31) !== 0 };
  }

  // ---- Gespenster ----
  const tBeat = new Float64Array(MAXT);    // Ziel-Schlag
  const tLane = new Int32Array(MAXT);
  const tState = new Int32Array(MAXT);     // 0 aus, 1 aktiv, 2 getroffen, 3 verpasst
  const tTimer = new Float64Array(MAXT);
  const tPhase = new Float64Array(MAXT);
  const tPair = new Int32Array(MAXT);      // Partner bei Doppel-Gespenst, sonst -1
  const tPerfect = new Array(MAXT).fill(false);

  // ---- Deko ----
  const facetX = new Float64Array(FACETS), facetY = new Float64Array(FACETS);
  let facetN = 0;
  const spotX = new Float64Array(SPOTS), spotY = new Float64Array(SPOTS), spotV = new Float64Array(SPOTS);
  const winX = new Float64Array(WINDOWS), winY = new Float64Array(WINDOWS), winPh = new Float64Array(WINDOWS);
  const padFlash = new Float64Array(LANES), padErr = new Float64Array(LANES);
  const padPerfect = new Array(LANES).fill(false);

  // ---- Zustand ----
  let elapsed = 0, nextMeasure = 1;
  let patA = 0, patB = 1, mirA = false;
  let prevLane = -1, prevBeat = -10;
  let lives = 3, combo = 0, bestCombo = 0;
  let invul = 0, redFlash = 0, ballFlash = 0, dead = false;
  let castlePath = null;                   // flache Liste x,y
  let bgShader = null, bgCtx = null, shaderH = -1;
  // HUD-Zwischenspeicher
  let comboVal = -1, comboStr = "", multVal = -1, multStr = "", multW = -1;
  const comboFonts = [];
  let fontU = -1, fontSmall = "", fontMult = "";

  let G = null, host = null;
  // ---- Geometrie (Hochkant 9:20) ----
  const fieldL = () => host.w * 0.05;
  const laneW = () => host.w * 0.9 / LANES;
  const laneTop = () => host.h * 0.145;
  const laneBot = () => host.h * 0.965;
  const hitY = () => host.h * 0.745;
  const ghostR = () => laneW() * 0.33;
  const laneX = l => fieldL() + laneW() * (l + 0.5);

  // ---- Takt / Tempo ----
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const intensityRaw = () => clamp((elapsed - 2) / 100, 0, 1);
  const bpm = () => BPM0 + (BPM1 - BPM0) * intensityRaw();
  // Zweite, tempounabhängige Steigerung ab ~100 s: 0 bei 100 s, 1 bei 250 s, max 1.3
  const over = () => clamp((elapsed - 100) / 150, 0, 1.3);
  const travelBeats = () => 3.2 - 0.7 * intensityRaw() - 0.69 * over();
  const pxPerBeat = () => (hitY() - laneTop()) / travelBeats();
  const goodSec = () => 0.150 - 0.030 * intensityRaw() - 0.06 * over();
  const perfectSec = () => Math.max(0.025, 0.060 - 0.015 * intensityRaw() - 0.015 * over());
  const floorMod = (a, b) => ((a % b) + b) % b;

  function reset() {
    host = G.host;
    const w = host.w, h = host.h, u = host.u;
    tState.fill(0); tPair.fill(-1);
    padFlash.fill(0); padErr.fill(0);
    elapsed = 0; nextMeasure = 1; prevLane = -1; prevBeat = -10;
    lives = 3; combo = 0; bestCombo = 0; invul = 0; redFlash = 0; ballFlash = 0; dead = false;
    patA = host.rnd.nextInt(NPAT); patB = (patA + 1 + host.rnd.nextInt(NPAT - 1)) % NPAT; mirA = false;
    if (shaderH !== h) { shaderH = h; bgShader = null; }

    // Schloss-Silhouette (symmetrisch, hinter den Bahnen)
    const P = castlePath = [];
    const pt = (x, y) => { P.push(x, y); };
    const base = h * 0.74, cx = w * 0.5;
    pt(0, base); pt(0, h * 0.50); pt(w * 0.06, h * 0.47); pt(w * 0.12, h * 0.50); pt(w * 0.12, h * 0.56);
    // Zinnen links
    let mx = w * 0.12, up = true;
    const mer = u * 0.035;
    while (mx < w * 0.32) { pt(mx, up ? h * 0.555 : h * 0.565); mx += mer; pt(mx, up ? h * 0.555 : h * 0.565); up = !up; }
    pt(w * 0.32, h * 0.43); pt(w * 0.30, h * 0.43); pt(cx, h * 0.33); pt(w * 0.70, h * 0.43); pt(w * 0.68, h * 0.43); pt(w * 0.68, h * 0.555);
    mx = w * 0.68; up = true;
    while (mx < w * 0.88) { pt(mx, up ? h * 0.555 : h * 0.565); mx += mer; pt(mx, up ? h * 0.555 : h * 0.565); up = !up; }
    pt(w * 0.88, h * 0.50); pt(w * 0.94, h * 0.47); pt(w, h * 0.50); pt(w, base);

    const wx = [0.06, 0.5, 0.5, 0.94, 0.42, 0.58, 0.2, 0.8, 0.5];
    const wy = [0.52, 0.40, 0.47, 0.52, 0.50, 0.50, 0.62, 0.62, 0.66];
    const rr = kotlinRandom(2121);
    for (let i = 0; i < WINDOWS; i++) { winX[i] = w * wx[i]; winY[i] = h * wy[i]; winPh[i] = rr.nextFloat() * 6; }

    // Facetten der Diskokugel
    const br = u * 0.075, fs = br * 0.34;
    facetN = 0;
    for (let fy = -br; fy < br && facetN < FACETS; fy += fs)
      for (let fx = -br; fx < br && facetN < FACETS; fx += fs) {
        const px = fx + fs * 0.5, py = fy + fs * 0.5;
        if (px * px + py * py < br * br * 0.85) { facetX[facetN] = px; facetY[facetN] = py; facetN++; }
      }
    for (let i = 0; i < SPOTS; i++) {
      spotX[i] = rr.nextFloat() * w;
      spotY[i] = h * (0.15 + rr.nextFloat() * 0.6);
      const sp = u * (0.04 + rr.nextFloat() * 0.1);
      spotV[i] = sp * (rr.nextBoolean() ? 1 : -1);
    }

    comboVal = -1; multVal = -1; multW = -1;
    if (fontU !== u) {
      fontU = u;
      fontSmall = "italic 900 " + (u * 0.04) + "px sans-serif";
      fontMult = "italic 900 " + (u * 0.045) + "px sans-serif";
      comboFonts.length = 0;
      for (let i = 0; i <= 32; i++) comboFonts.push("italic 900 " + (u * (0.07 + 0.012 * i / 32)).toFixed(2) + "px sans-serif");
    }
  }

  // ======================= Logik =======================

  function update(dt) {
    if (dead) return;
    elapsed += dt;
    const beat = host.beat;
    const inten = intensityRaw();
    invul = Math.max(0, invul - dt);
    redFlash = Math.max(0, redFlash - dt * 2.5);
    ballFlash = Math.max(0, ballFlash - dt * 2);
    for (let l = 0; l < LANES; l++) { padFlash[l] = Math.max(0, padFlash[l] - dt * 4); padErr[l] = Math.max(0, padErr[l] - dt * 3); }
    for (let i = 0; i < SPOTS; i++) {
      spotX[i] += spotV[i] * dt * (1 + inten);
      if (spotX[i] < 0) spotX[i] += host.w; else if (spotX[i] > host.w) spotX[i] -= host.w;
    }

    // Noten takteweise vorausplanen (nur über host.beat)
    while (nextMeasure * 4 < beat + travelBeats() + 2) { genMeasure(nextMeasure, beat); nextMeasure++; }

    const goodBeats = goodSec() * bpm() / 60;
    for (let i = 0; i < MAXT; i++) {
      const st = tState[i];
      if (st === 1) {
        if (beat - tBeat[i] > goodBeats) {
          tState[i] = 3; tTimer[i] = 0;
          padErr[tLane[i]] = 1;
          host.popup(laneX(tLane[i]), hitY() - ghostR() * 1.6, "MISS", "#ff6080");
          loseLife(4);
          if (dead) return;
        }
      } else if (st === 2) { tTimer[i] += dt; if (tTimer[i] > 0.35) tState[i] = 0; }
      else if (st === 3) { tTimer[i] += dt; if (tTimer[i] > 0.7) tState[i] = 0; }
    }
  }

  /** Erzeugt einen Takt (4 Schläge ab Schlag m*4) aus Rhythmus-Vorlage und Bahn-Motiv. */
  function genMeasure(m, beatNow) {
    const rnd = host.rnd;
    const inten = intensityRaw();
    const pos = m % 4;                       // Position in der 4-Takt-Phrase
    if (pos === 0) {
      patA = rnd.nextInt(NPAT);
      patB = (patA + 1 + rnd.nextInt(NPAT - 1)) % NPAT;
      mirA = rnd.nextBoolean();
    }
    const ov = over();
    let lvl = clamp(Math.trunc(inten * 4 + rnd.nextFloat() * 0.6 - 0.3), 0, 3);
    if (lvl === 3 && rnd.nextFloat() < ov) lvl = 4;
    if (m <= 2) lvl = 0;
    if (pos === 3 && lvl < 3 && ov < 0.3) lvl = Math.max(0, lvl - 1);  // Atempause am Phrasenende
    const tpl = TPL[lvl][pos === 3 ? 0 : rnd.nextInt(4)];
    const pat = PAT[pos === 2 ? patB : patA];
    const mirror = (pos === 1) !== mirA;
    const shift = pos === 3 ? 1 : 0;
    const pDouble = Math.max(0, inten - 0.25) * 0.7 + ov * 0.45;
    let idx = 0;
    for (let s = 0; s < 8; s++) {
      if (tpl[s] !== "x") continue;
      const b = m * 4 + s * 0.5;
      if (b < beatNow + 1.2) { idx++; continue; }
      let lane = pat[(idx + shift) % 4];
      if (mirror) lane = 3 - lane;
      if (lane === prevLane && b - prevBeat < 0.75) lane = (lane + 1) % LANES;
      const a = spawn(lane, b);
      // Doppel-Gespenst nur auf Zählzeiten 1 und 3 (später auch 2 und 4); ab ov > 0.5 selten Dreifach
      const strong = s === 0 || s === 4 || (ov > 0.4 && (s === 2 || s === 6));
      const freeAround = (s === 0 || tpl[s - 1] !== "x") && (s === 7 || tpl[s + 1] !== "x");
      if (a >= 0 && strong && (freeAround || inten > 0.75) && rnd.nextFloat() < pDouble * (s === 0 ? 1.3 : 0.8)) {
        const triple = ov > 0.5 && s === 0 && freeAround && rnd.nextFloat() < 0.35 * ov;
        if (triple) {
          const c = spawn((lane + 1) % LANES, b);
          const d = spawn((lane + 2) % LANES, b);
          if (c >= 0 && d >= 0) { tPair[a] = c; tPair[c] = d; tPair[d] = a; }
          else if (c >= 0) { tPair[a] = c; tPair[c] = a; }
        } else {
          const l2 = ov > 0.2 && rnd.nextFloat() < 0.4 ? (lane + 1) % LANES : (lane + 2) % LANES;
          const c = spawn(l2, b);
          if (c >= 0) { tPair[a] = c; tPair[c] = a; }
        }
      }
      prevLane = lane; prevBeat = b;
      idx++;
    }
  }

  function spawn(lane, b) {
    for (let i = 0; i < MAXT; i++) if (tState[i] === 0) {
      tState[i] = 1; tBeat[i] = b; tLane[i] = lane; tTimer[i] = 0; tPair[i] = -1;
      tPhase[i] = host.rnd.nextFloat() * 6.28;
      return i;
    }
    return -1;
  }

  function loseLife(sound) {
    combo = 0;
    if (invul > 0) return;
    lives--;
    invul = 0.5;
    redFlash = 1;
    host.shake(0.45);
    if (lives <= 0) {
      dead = true;
      host.sfx(7);
      for (let l = 0; l < LANES; l++) host.burst(laneX(l), hitY(), LANE_COL[l], 22);
      host.shake(1);
      host.gameOver();
    } else host.sfx(sound);
  }

  function touchDown(id, x, y) {
    if (dead || y < host.h * 0.1) return;
    const lane = clamp(Math.trunc((x - fieldL()) / laneW()), 0, LANES - 1);
    const beat = host.beat;
    const secPerBeat = 60 / bpm();
    let best = -1, bestD = 99;
    for (let i = 0; i < MAXT; i++) if (tState[i] === 1 && tLane[i] === lane) {
      const d = (beat - tBeat[i]) * secPerBeat;
      if (Math.abs(d) < Math.abs(bestD)) { bestD = d; best = i; }
    }
    const lx = laneX(lane), py = hitY() - ghostR() * 1.7;
    if (best >= 0 && Math.abs(bestD) <= goodSec()) {
      const perfect = Math.abs(bestD) <= perfectSec();
      tState[best] = 2; tTimer[best] = 0; tPerfect[best] = perfect;
      combo++;
      if (combo > bestCombo) bestCombo = combo;
      const mult = Math.min(5, 1 + Math.trunc(combo / 20));
      host.addScore((perfect ? 3 : 1) * mult);
      padFlash[lane] = 1; padPerfect[lane] = perfect;
      // Synth-Stab im Akkord des Taktes, in dem das Gespenst liegt
      host.sfx(floorMod(Math.floor(tBeat[best] / 4), 4));
      if (perfect) {
        host.burst(lx, hitY(), LANE_COL[lane], 16);
        host.popup(lx, py, "PERFECT", LANE_COL[lane]);
      } else {
        host.burst(lx, hitY(), WHITE, 7);
        host.popup(lx, py, bestD < 0 ? "EARLY" : "LATE", "#fff4ff");
      }
      if (combo % 25 === 0) {
        host.sfx(6);
        ballFlash = 1;
        host.shake(0.15);
        if (combo % (over() > 0 ? 100 : 50) === 0 && lives < 3) {
          lives++;
          host.popup(host.w * 0.5, host.h * 0.3, "+1 LIFE", ACCENT);
        } else host.popup(host.w * 0.5, host.h * 0.3, "DISCO FEVER!", ACCENT2);
      }
    } else if (best >= 0 && bestD < 0 && bestD > -0.32) {
      // zu früh: nur Combo weg, Gespenst bleibt
      combo = 0;
      padErr[lane] = 0.6;
      host.popup(lx, py, "TOO EARLY", "#ffa0c0");
      host.sfx(5);
    } else if (best >= 0 && bestD > 0 && bestD < goodSec() + 0.1) {
      // knapp zu spät: dieses Gespenst gilt als verpasst
      tState[best] = 3; tTimer[best] = 0;
      padErr[lane] = 1;
      host.popup(lx, py, "MISS", "#ff6080");
      loseLife(4);
    } else if (beat < 3.5) {
      padErr[lane] = 0.5;                    // Schonfrist vor dem ersten Gespenst
    } else {
      padErr[lane] = 1;
      host.popup(lx, py, "OOPS", "#ff6080");
      loseLife(5);
    }
  }

  // ======================= Zeichnen =======================

  // Farbe + Alpha (0..255) ohne neue Strings pro Bild
  function fillA(c, col, a) { c.fillStyle = col; c.globalAlpha = a >= 255 ? 1 : a <= 0 ? 0 : a / 255; }
  function strokeA(c, col, a) { c.strokeStyle = col; c.globalAlpha = a >= 255 ? 1 : a <= 0 ? 0 : a / 255; }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function roundRect(c, l, t, r, b, rad) {
    rad = Math.max(0, Math.min(rad, (r - l) / 2, (b - t) / 2));
    c.beginPath();
    c.moveTo(l + rad, t);
    c.arcTo(r, t, r, b, rad);
    c.arcTo(r, b, l, b, rad);
    c.arcTo(l, b, l, t, rad);
    c.arcTo(l, t, r, t, rad);
    c.closePath();
  }
  // Gespenst in Einheitsgröße (Kopf-Radius 0.8)
  function ghostPath(c) {
    c.beginPath();
    c.moveTo(-0.8, 0);
    c.arc(0, 0, 0.8, Math.PI, Math.PI * 2, false);
    c.lineTo(0.8, 0.72);
    const seg = 1.6 / 3;
    let x0 = 0.8;
    for (let k = 0; k < 3; k++) {
      const x1 = x0 - seg;
      c.quadraticCurveTo((x0 + x1) * 0.5, 1.08, x1, 0.72);
      x0 = x1;
    }
    c.closePath();
  }

  function render(c) {
    const w = host.w, h = host.h, u = host.u;
    const beat = host.beat;
    const t = elapsed;
    const beatPhase = beat - Math.floor(beat);
    const pulse = (1 - beatPhase) * (1 - beatPhase);
    const beatIdx = Math.floor(beat);
    const top = laneTop(), bot = laneBot(), hy = hitY();
    const lw = laneW(), fl = fieldL();
    const gr = ghostR();
    const ppb = pxPerBeat();

    c.lineCap = "round";
    // Hintergrund
    if (bgShader === null || bgCtx !== c) {
      bgCtx = c;
      bgShader = c.createLinearGradient(0, 0, 0, h);
      bgShader.addColorStop(0, "#3a1268"); bgShader.addColorStop(0.35, "#22094a");
      bgShader.addColorStop(0.7, "#12052a"); bgShader.addColorStop(1, "#0a0318");
    }
    c.globalAlpha = 1;
    c.fillStyle = bgShader; c.fillRect(0, 0, w, h);
    // Mond
    const mxp = w * 0.22, myp = h * 0.24;
    fillA(c, "#f6e8ff", 0x30); circle(c, mxp, myp, u * 0.15);
    fillA(c, "#f4e9ff", 255); circle(c, mxp, myp, u * 0.095);
    c.fillStyle = "#dccbee";
    circle(c, mxp - u * 0.03, myp - u * 0.02, u * 0.02);
    circle(c, mxp + u * 0.03, myp + u * 0.03, u * 0.014);

    // Lichtstrahlen der Diskokugel
    const bx = w * 0.5, by = h * 0.108, br = u * 0.075;
    for (let k = 0; k < 8; k++) {
      const a = 1.5708 + Math.sin(t * 0.7 + k * 0.8) * 1.2;
      const spread = 0.045, len = h * 0.9;
      c.beginPath();
      c.moveTo(bx, by);
      c.lineTo(bx + Math.cos(a - spread) * len, by + Math.sin(a - spread) * len);
      c.lineTo(bx + Math.cos(a + spread) * len, by + Math.sin(a + spread) * len);
      c.closePath();
      fillA(c, LANE_COL[k % LANES], 16 + Math.trunc(16 * pulse) + Math.trunc(30 * ballFlash));
      c.fill();
    }

    // Schloss
    fillA(c, "#1e0b36", 255);
    c.beginPath();
    c.moveTo(castlePath[0], castlePath[1]);
    for (let i = 2; i < castlePath.length; i += 2) c.lineTo(castlePath[i], castlePath[i + 1]);
    c.closePath();
    c.fill();
    for (let i = 0; i < WINDOWS; i++) {
      const g = 0.55 + 0.45 * Math.sin(t * 2.3 + winPh[i]);
      fillA(c, "#ffd640", 40 + Math.trunc(60 * g));
      roundRect(c, winX[i] - u * 0.016, winY[i] - u * 0.026, winX[i] + u * 0.016, winY[i] + u * 0.03, u * 0.016);
      c.fill();
    }

    // Reflexpunkte
    for (let i = 0; i < SPOTS; i++) {
      fillA(c, LANE_COL[i % LANES], 50 + Math.trunc(70 * pulse));
      circle(c, spotX[i], spotY[i], u * (0.007 + 0.005 * (i % 3)));
    }

    // Bahnen: halbtransparenter Leuchtboden, Kacheln laufen im Takt nach unten
    const tileH = ppb;
    let off = (beat * ppb) % tileH;
    if (off < 0) off += tileH;
    for (let l = 0; l < LANES; l++) {
      const x0 = fl + l * lw;
      const col = LANE_COL[l];
      fillA(c, "#100322", 0x55);
      c.fillRect(x0, top, lw, bot - top);
      let k = -1;
      for (;;) {
        const yb = hy - k * tileH + off;     // Unterkante dieser Kachel
        const yt = yb - tileH;
        if (yb < top) break;
        if (yt < hy) {
          const worldRow = beatIdx + k;      // zählt im Takt mit
          const lit = floorMod(worldRow + l, 4) === 0 || floorMod(worldRow - l, 4) === 0;
          const a = lit ? Math.trunc(18 + 34 * pulse) : 10;
          fillA(c, col, a);
          const rt = Math.max(top, yt) + u * 0.006, rb = Math.min(hy, yb) - u * 0.006;
          if (rb > rt) { roundRect(c, x0 + u * 0.008, rt, x0 + lw - u * 0.008, rb, u * 0.014); c.fill(); }
        }
        k++;
        if (k > 40) break;
      }
      c.lineWidth = u * 0.004;
      strokeA(c, col, 0x50 + Math.trunc(0x40 * pulse));
      line(c, x0, top, x0, bot);
    }
    strokeA(c, WHITE, 0x70);
    line(c, fl + LANES * lw, top, fl + LANES * lw, bot);
    // Ausblendkante oben
    fillA(c, "#2a0d55", 255);
    roundRect(c, fl - u * 0.01, top - u * 0.02, fl + LANES * lw + u * 0.01, top + u * 0.006, u * 0.01);
    c.fill();

    // Tanzfläche unter der Trefferlinie (Tipp-Felder) mit tanzenden Gespenstern
    const padTop = hy + gr * 1.25;
    const bounce = Math.abs(Math.sin(beat * 3.14159));
    for (let l = 0; l < LANES; l++) {
      const x0 = fl + l * lw;
      const col = LANE_COL[l];
      const a = Math.min(255, Math.trunc(40 + 40 * pulse + 150 * padFlash[l]));
      if (padErr[l] > 0) fillA(c, "#ff3050", Math.trunc(60 + 120 * padErr[l])); else fillA(c, col, a);
      roundRect(c, x0 + u * 0.012, padTop, x0 + lw - u * 0.012, bot - u * 0.01, u * 0.03);
      c.fill();
      c.lineWidth = u * 0.006;
      strokeA(c, col, 0xC0);
      c.stroke();
      // kleiner Tänzer
      const dx = laneX(l);
      const dy = bot - u * 0.12 - bounce * u * 0.03 - padFlash[l] * u * 0.03;
      const side = (beatIdx + l) % 2 === 0 ? 1 : -1;
      drawGhost(c, dx, dy, u * 0.055, col, 255, side * 10 * bounce, 0, pulse, side * bounce);
    }

    // Trefferlinie
    const lineA = Math.min(255, 90 + Math.trunc(120 * pulse));
    fillA(c, "#3dffa8", 30 + Math.trunc(40 * pulse));
    const band = u * (0.03 + 0.012 * pulse);
    c.fillRect(fl, hy - band, LANES * lw, band * 2);
    fillA(c, WHITE, lineA);
    c.fillRect(fl, hy - u * 0.005, LANES * lw, u * 0.01);

    // Empfänger (Umrisse)
    for (let l = 0; l < LANES; l++) {
      const lx = laneX(l);
      const sc = gr * (1.04 + 0.08 * pulse + 0.15 * padFlash[l]);
      c.save();
      c.translate(lx, hy);
      c.scale(sc, sc);
      ghostPath(c);
      if (padFlash[l] > 0) {
        fillA(c, padPerfect[l] ? LANE_COL[l] : WHITE, Math.trunc(padFlash[l] * 170));
        c.fill();
      }
      c.lineWidth = 0.09;
      if (padErr[l] > 0) strokeA(c, "#ff4060", 255); else strokeA(c, LANE_COL[l], 0xB8);
      c.stroke();
      c.restore();
    }

    // Verbindungslinien der Doppel-Gespenster
    for (let i = 0; i < MAXT; i++) {
      const j = tPair[i];
      if (j < 0 || j === i || tState[i] !== 1 || tState[j] !== 1 || (tPair[j] === i && j < i)) continue;
      const y = hy - (tBeat[i] - beat) * ppb;
      if (y < top) continue;
      c.lineWidth = u * 0.012;
      strokeA(c, WHITE, 0x90);
      line(c, laneX(tLane[i]), y, laneX(tLane[j]), y);
    }

    // Gespenster
    const wob = Math.sin(beat * 3.14159) * 8;
    for (let i = 0; i < MAXT; i++) {
      const st = tState[i];
      if (st === 0) continue;
      const l = tLane[i];
      const lx = laneX(l);
      let y = hy - (tBeat[i] - beat) * ppb;
      let scale = gr, alpha = 255, mood = 0, col = LANE_COL[l];
      if (st === 1) {
        if (y < top - gr) continue;
        alpha = Math.trunc(255 * clamp((y - (top - gr)) / (gr * 2.2), 0, 1));
        // Leuchtspur nach oben
        fillA(c, col, Math.trunc(alpha * 40 / 255));
        const rt = Math.max(top, y - gr * 3.2);
        if (y > rt) { roundRect(c, lx - gr * 0.6, rt, lx + gr * 0.6, y, gr * 0.6); c.fill(); }
      } else if (st === 2) {
        const k = tTimer[i] / 0.35; scale = gr * (1 + 0.7 * k); alpha = Math.trunc(255 * (1 - k)); y = hy - gr * 1.5 * k; mood = 1;
      } else {
        const k = tTimer[i] / 0.7; alpha = Math.trunc(210 * (1 - k)); y = Math.max(y, hy) + gr * 0.4 * k; mood = 2; col = "#8a7a9a";
      }
      if (alpha <= 0) continue;
      drawGhost(c, lx, y + Math.sin(t * 6 + tPhase[i]) * gr * 0.05, scale, col, alpha, st === 1 ? wob : 0, mood, pulse, Math.sin(beat * 3.14159 + tPhase[i]));
    }

    // Diskokugel (über allem, hängt unter der Punkteanzeige)
    c.lineWidth = u * 0.006; strokeA(c, "#a898c0", 255);
    line(c, bx, h * 0.07, bx, by - br);
    fillA(c, WHITE, Math.min(255, 30 + Math.trunc(60 * pulse) + Math.trunc(120 * ballFlash)));
    circle(c, bx, by, br * (1.2 + 0.12 * pulse));
    fillA(c, "#3a3150", 255); circle(c, bx, by, br);
    const fs = br * 0.34;
    const rot = t * 3;
    for (let i = 0; i < facetN; i++) {
      const v = 0.5 + 0.5 * Math.sin(rot + facetX[i] / fs * 1.3 + facetY[i] / fs * 0.4);
      const gray = Math.min(255, Math.trunc(100 + 155 * v));
      c.fillStyle = FACET_COL[i % 5][gray];
      c.fillRect(bx + facetX[i] - fs * 0.42, by + facetY[i] - fs * 0.42, fs * 0.84, fs * 0.84);
    }
    fillA(c, WHITE, 0x90); circle(c, bx - br * 0.35, by - br * 0.35, br * 0.18);

    // HUD links: Leben (kleine Gespenster)
    const iconR = u * 0.034;
    const hudY = h * 0.045;
    for (let k = 0; k < 3; k++) {
      const ix = u * 0.08 + k * u * 0.095;
      if (k < lives) {
        const blink = invul > 0 && Math.trunc(invul * 12) % 2 === 0;
        drawGhost(c, ix, hudY, iconR, blink ? WHITE : ACCENT, 255, 0, 0, pulse, 0);
      } else {
        c.save(); c.translate(ix, hudY); c.scale(iconR, iconR);
        c.lineWidth = 0.12; strokeA(c, WHITE, 0x66);
        ghostPath(c);
        c.stroke();
        c.restore();
      }
    }
    // HUD rechts: Combo + Multiplikator
    if (combo >= 2) {
      c.globalAlpha = 1;
      c.textAlign = "right";
      const rx = w * 0.95;
      c.font = fontSmall;
      c.fillStyle = ACCENT2;
      c.fillText("COMBO", rx, h * 0.03);
      if (comboVal !== combo) { comboVal = combo; comboStr = String(combo); }
      c.font = comboFonts[Math.round(clamp(pulse, 0, 1) * 32)];
      c.fillStyle = WHITE;
      c.fillText(comboStr, rx, h * 0.066);
      const mult = Math.min(5, 1 + Math.trunc(combo / 20));
      if (mult > 1) {
        c.font = fontMult;
        c.fillStyle = ACCENT;
        if (multVal !== mult) { multVal = mult; multStr = String(mult); multW = c.measureText(multStr).width; }
        c.fillText(multStr, rx - u * 0.17, h * 0.066);
        c.fillText("x", rx - u * 0.17 - multW, h * 0.066);
      }
      c.textAlign = "left";
    }

    if (redFlash > 0) {
      fillA(c, "#ff2040", Math.trunc(redFlash * 80));
      c.fillRect(0, 0, w, h);
    }
    c.globalAlpha = 1;
  }

  /** Fröhliches Gespenst mit Ärmchen. mood: 0 froh, 1 jubelnd, 2 traurig. */
  function drawGhost(c, x, y, r, col, alpha, rot, mood, pulse, arm) {
    c.save();
    c.translate(x, y);
    c.rotate(rot * Math.PI / 180);
    c.scale(r, r);
    fillA(c, col, Math.trunc(alpha * 50 / 255));
    circle(c, 0, 0.1, 1.3);
    // Ärmchen
    c.lineWidth = 0.28;
    strokeA(c, col, alpha);
    const la = mood === 1 ? -0.9 : -0.2 - 0.5 * arm;
    const ra = mood === 1 ? -0.9 : -0.2 + 0.5 * arm;
    if (mood !== 2) {
      line(c, -0.7, 0.2, -1.15, 0.2 + la);
      line(c, 0.7, 0.2, 1.15, 0.2 + ra);
    }
    fillA(c, col, alpha);
    ghostPath(c);
    c.fill();
    fillA(c, WHITE, Math.trunc(alpha * 100 / 255));
    circle(c, -0.38, -0.48, 0.17);
    const dark = "#1a0628";
    if (mood === 1) {
      c.lineWidth = 0.12; strokeA(c, dark, alpha);
      line(c, -0.48, -0.1, -0.3, -0.25); line(c, -0.3, -0.25, -0.12, -0.1);
      line(c, 0.12, -0.1, 0.3, -0.25); line(c, 0.3, -0.25, 0.48, -0.1);
      fillA(c, dark, alpha); circle(c, 0, 0.28, 0.17);
    } else if (mood === 2) {
      c.lineWidth = 0.1; strokeA(c, dark, alpha);
      line(c, -0.45, -0.25, -0.15, -0.02); line(c, -0.45, -0.02, -0.15, -0.25);
      line(c, 0.15, -0.25, 0.45, -0.02); line(c, 0.15, -0.02, 0.45, -0.25);
    } else {
      fillA(c, WHITE, alpha);
      circle(c, -0.3, -0.15, 0.21); circle(c, 0.3, -0.15, 0.21);
      fillA(c, dark, alpha);
      circle(c, -0.27, -0.12, 0.11); circle(c, 0.33, -0.12, 0.11);
      // Lächeln
      c.lineWidth = 0.1; strokeA(c, dark, alpha);
      const ry = (0.30 + 0.06 * pulse) / 2;
      c.beginPath();
      c.ellipse(0, 0.02 + ry, 0.22, ry, 0, 20 * Math.PI / 180, 160 * Math.PI / 180);
      c.stroke();
      // Bäckchen
      fillA(c, "#ff7ab0", Math.trunc(alpha * 120 / 255));
      circle(c, -0.5, 0.12, 0.1); circle(c, 0.5, 0.12, 0.1);
    }
    c.restore();
  }

  // Zustand für Test-Bots
  const dbg = { tState, tBeat, tLane, get lives() { return lives; }, get combo() { return combo; }, get bestCombo() { return bestCombo; }, get elapsed() { return elapsed; } };

  G = {
    info: { id: 21, key: "haunteddisco", title: "Haunted Disco", inspiredBy: "Piano Tiles (2014)",
      howToDe: "Tippe die Bahn, wenn ein Gespenst die Leuchtlinie erreicht.",
      howToEn: "Tap the lane when a ghost reaches the glowing line." },
    theme: { bg: "#1a0830", panel: "rgba(46,16,80,0.8)", text: "#fff4ff", accent: ACCENT, accent2: ACCENT2, font: "italic 900 sans-serif" },
    portrait: true,
    // C-Dur, I–V–vi–IV (C G Am F), Four-on-the-floor, Oktav-Bass
    song: { bpm: BPM0, bpmMax: BPM1, root: 60, scale: Scales.MAJOR, progression: [0, 4, 5, 3],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12, drums: Drums.DISCO, bassStyle: BassStyle.OCTAVE,
      swing: 0, density: 0.6, leadOctave: 1, echo: 0.22, vibrato: 0.25, seed: 12 },
    sfx: [
      // 0–3: Synth-Stabs passend zum gerade klingenden Akkord (C, G, Am, F)
      { wave: Wave.PULSE25, f0: 523.25, f1: 523.25, dur: 0.09, vol: 0.20, arp: [0, 4, 7, 12] },
      { wave: Wave.PULSE25, f0: 392.00, f1: 392.00, dur: 0.09, vol: 0.20, arp: [0, 4, 7, 12] },
      { wave: Wave.PULSE25, f0: 440.00, f1: 440.00, dur: 0.09, vol: 0.20, arp: [0, 3, 7, 12] },
      { wave: Wave.PULSE25, f0: 349.23, f1: 349.23, dur: 0.09, vol: 0.20, arp: [0, 4, 7, 12] },
      { wave: Wave.PULSE50, f0: 392, f1: 196, dur: 0.28, vol: 0.22, vibrato: 0.4 },                       // 4 verpasst
      { wave: Wave.NOISE, f0: 900, f1: 300, dur: 0.08, vol: 0.22, noise: 1 },                             // 5 ins Leere
      { wave: Wave.PULSE12, f0: 523.25, f1: 523.25, dur: 0.32, vol: 0.24, arp: [0, 4, 7, 12, 16] },       // 6 Combo / Extra-Leben
      { wave: Wave.TRI, f0: 523.25, f1: 130.8, dur: 1.0, vol: 0.30, arp: [7, 4, 0], vibrato: 0.6 }        // 7 Spielende
    ],
    host: null,
    reset, update, render, touchDown,
    touchMove() {}, touchUp() {},
    intensity: intensityRaw,
    debug() { return dbg; }
  };
  Arcade.register(G);
})();
