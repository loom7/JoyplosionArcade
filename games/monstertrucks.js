"use strict";
(function () {
  // Monster Trucks – Portierung von games/MonsterTrucks.kt
  const LANES = 4, MAXO = 40, MAXP = 64;
  const T_CAR = 0, T_BAR = 1, T_OIL = 2, T_RAMP = 3;
  const TAU = Math.PI * 2, DEG = Math.PI / 180;
  const AIR_DUR = 0.85;

  const ACCENT = "#ff6a00", ACCENT2 = "#ffd21a";
  const carColors = ["#3e7c7a", "#a8432e", "#c9a030", "#6b7a3a", "#6e4a8a", "#8a8f96"];
  const crowdColors = ["#e04a2a", "#f2c14e", "#3c8ddb", "#eeeeee", "#55b85a", "#d9632b", "#9a5bd0"];
  const ptsStr = ["+0", "+10", "+20", "+30", "+40", "+50"];
  const comboStr = ["COMBO x0", "COMBO x1", "COMBO x2", "COMBO x3", "COMBO x4", "COMBO x5"];

  const C_SHADOW_BAR = "rgba(0,0,0,0.333)", C_SHADOW_CAR = "rgba(0,0,0,0.267)", C_SHADOW_TRUCK = "rgba(0,0,0,0.4)";
  const C_MUDSPOT = "rgba(38,20,8,0.251)", C_TRACKMARK = "rgba(0,0,0,0.133)", C_DIVIDER = "rgba(244,226,192,0.4)";
  const C_SPIN = "rgba(154,230,255,0.667)", C_OIL = "rgba(16,16,20,0.941)", C_OIL_A = "rgba(154,91,255,0.439)";
  const C_OIL_B = "rgba(63,216,224,0.439)", C_OIL_GLINT = "rgba(255,224,102,0.314)", C_BLINK_GLOW = "rgba(255,42,26,0.333)";
  const C_RUST = "rgba(122,58,22,0.8)", C_WINSHINE = "rgba(255,255,255,0.333)", C_BEAM = "rgba(255,244,176,0.133)";

  // ---------- Geometrie ----------
  let trackTop = 0, laneH = 0, tx = 0, r = 0;

  // ---------- Zustand ----------
  let runT = 0, speed = 0, dist = 0, distPts = 0, rowAcc = 0, safeLane = 1, rows = 0, lane = 1, tl = 1;
  let spinT = 0, air = false, airT = 0, bounceT = 0, combo = 0, comboT = 0, wheelA = 0, dead = false, deadT = 0, tilt = 0;

  const ox = new Float64Array(MAXO), ol = new Int32Array(MAXO), ot = new Int32Array(MAXO);
  const oOn = new Array(MAXO).fill(false), oHit = new Array(MAXO).fill(false), oCol = new Int32Array(MAXO);
  const oSq = new Float64Array(MAXO), oPh = new Float64Array(MAXO);

  const px = new Float64Array(MAXP), py = new Float64Array(MAXP), pvx = new Float64Array(MAXP);
  const pvy = new Float64Array(MAXP), pl = new Float64Array(MAXP), ps = new Float64Array(MAXP);
  let pNext = 0, emitAcc = 0;

  // Schlamm-Deko
  const mudX = new Float64Array(24), mudY = new Float64Array(24), mudR = new Float64Array(24);

  // ---------- Touch ----------
  let tId = -1, tY0 = 0, tMoved = false;

  // ---------- Verläufe (einmal je Runde/Kontext angelegt) ----------
  let gCtx = null, gSky = null, gTrack = null, gCone = null, gGlow = null, gFlame = null;

  let game;

  function makeGradients(c) {
    const u = game.host.u, h = game.host.h;
    gCtx = c;
    gSky = c.createLinearGradient(0, 0, 0, trackTop);
    gSky.addColorStop(0, "#05030c"); gSky.addColorStop(1, "#2a1430");
    gTrack = c.createLinearGradient(0, trackTop, 0, h);
    gTrack.addColorStop(0, "#5a3a22"); gTrack.addColorStop(1, "#3a2414");
    gCone = c.createLinearGradient(0, h * 0.04, 0, h);
    gCone.addColorStop(0, "rgba(255,244,200,0.4)"); gCone.addColorStop(1, "rgba(255,244,200,0)");
    gGlow = c.createRadialGradient(0, 0, 0, 0, 0, u * 0.09);
    gGlow.addColorStop(0, "rgba(255,246,208,0.8)"); gGlow.addColorStop(1, "rgba(255,246,208,0)");
    gFlame = c.createLinearGradient(u * 0.15, 0, -u * 0.14, 0);
    gFlame.addColorStop(0, "#fff27a"); gFlame.addColorStop(1 / 3, "#ffb000");
    gFlame.addColorStop(2 / 3, "#ff5a00"); gFlame.addColorStop(1, "#d01a10");
  }

  const groundY = (laneF) => trackTop + laneH * (laneF + 0.5) + laneH * 0.32;
  const diff = () => Math.max(0, Math.min(1, (speed / game.host.u - 0.95) / 1.4));

  function changeLane(d) {
    if (dead || spinT > 0) return;
    const n = Math.max(0, Math.min(LANES - 1, lane + d));
    if (n !== lane) { lane = n; game.host.sfx(2); }
  }

  function freeSlot() { for (let i = 0; i < MAXO; i++) if (!oOn[i]) return i; return -1; }

  function spawn(type, ln, x) {
    const i = freeSlot(); if (i < 0) return;
    const rnd = game.host.rnd;
    oOn[i] = true; ot[i] = type; ol[i] = ln; ox[i] = x; oHit[i] = false;
    oCol[i] = rnd.nextInt(carColors.length); oSq[i] = 1; oPh[i] = rnd.nextFloat() * 6.28;
  }

  function spawnRow() {
    const host = game.host, rnd = host.rnd, u = host.u;
    const d = diff();
    rows++;
    const x0 = host.w + u * 0.25;
    // sicherer Pfad: höchstens eine Spur Versatz zur vorherigen Reihe
    safeLane = Math.max(0, Math.min(LANES - 1, safeLane + rnd.nextInt(3) - 1));
    const pBar = rows < 4 ? 0 : 0.22 + 0.38 * d;
    let bars = 0;
    const maxBars = d < 0.25 ? 1 : d < 0.6 ? 2 : 3;
    for (let ln = 0; ln < LANES; ln++) {
      const x = x0 + (rnd.nextFloat() - 0.5) * u * 0.18;
      const rv = rnd.nextFloat();
      if (ln === safeLane) {
        if (rv < 0.55) spawn(T_CAR, ln, x);
        else if (rv < 0.63 && rows > 6) spawn(T_RAMP, ln, x);
        continue;
      }
      if (rv < pBar && bars < maxBars) { spawn(T_BAR, ln, x); bars++; }
      else if (rv < pBar + 0.3) spawn(T_CAR, ln, x);
      else if (rv < pBar + 0.3 + 0.08 + 0.08 * d && rows > 5) spawn(T_OIL, ln, x);
      else if (rv < pBar + 0.3 + 0.16 + 0.08 * d && rows > 6) spawn(T_RAMP, ln, x);
    }
  }

  function emit(x, y, vx, vy, size) {
    const i = pNext; pNext = (pNext + 1) % MAXP;
    px[i] = x; py[i] = y; pvx[i] = vx; pvy[i] = vy; pl[i] = 0.5 + game.host.rnd.nextFloat() * 0.3; ps[i] = size;
  }

  function mudSplash(x, y, n, power) {
    const u = game.host.u, rnd = game.host.rnd;
    for (let k = 0; k < n; k++) {
      const vx = -u * (0.2 + rnd.nextFloat() * 0.8) * power;
      const vy = -u * (0.3 + rnd.nextFloat() * 0.9) * power;
      const size = u * (0.008 + rnd.nextFloat() * 0.014);
      emit(x, y, vx, vy, size);
    }
  }

  // ================= Zeichenhilfen =================
  function rectLTRB(c, l, t, ri, b) { c.fillRect(l, t, ri - l, b - t); }
  function circle(c, x, y, rad) { c.beginPath(); c.arc(x, y, rad, 0, TAU); c.fill(); }
  function oval(c, l, t, ri, b) { c.beginPath(); c.ellipse((l + ri) / 2, (t + b) / 2, (ri - l) / 2, (b - t) / 2, 0, 0, TAU); c.fill(); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function roundRect(c, l, t, ri, b, rad) {
    c.beginPath();
    c.moveTo(l + rad, t);
    c.arcTo(ri, t, ri, b, rad); c.arcTo(ri, b, l, b, rad); c.arcTo(l, b, l, t, rad); c.arcTo(l, t, ri, t, rad);
    c.closePath(); c.fill();
  }

  // Lichtkegel (lokal: Spitze bei 0,0)
  function conePath(c, u, h) {
    c.beginPath();
    c.moveTo(-u * 0.04, 0); c.lineTo(u * 0.04, 0);
    c.lineTo(u * 0.55, h); c.lineTo(-u * 0.25, h); c.closePath();
  }
  // Truck-Karosserie (lokal: Bodenlinie y=0, Mitte x=0)
  function bodyPath(c, u) {
    c.beginPath();
    c.moveTo(-u * 0.155, -u * 0.108);
    c.lineTo(-u * 0.158, -u * 0.165);
    c.lineTo(-u * 0.035, -u * 0.165);
    c.lineTo(-u * 0.02, -u * 0.225);
    c.lineTo(u * 0.06, -u * 0.225);
    c.lineTo(u * 0.09, -u * 0.17);
    c.quadraticCurveTo(u * 0.15, -u * 0.168, u * 0.162, -u * 0.145);
    c.lineTo(u * 0.165, -u * 0.108);
    c.closePath();
  }
  function winPath(c, u) {
    c.beginPath();
    c.moveTo(-u * 0.008, -u * 0.168);
    c.lineTo(u * 0.003, -u * 0.215);
    c.lineTo(u * 0.053, -u * 0.215);
    c.lineTo(u * 0.077, -u * 0.17);
    c.closePath();
  }
  // Flammen-Lackierung: Zungen lecken von vorne nach hinten
  function flamePath(c, u) {
    c.beginPath();
    c.moveTo(u * 0.16, -u * 0.112);
    c.lineTo(-u * 0.06, -u * 0.112);
    c.quadraticCurveTo(-u * 0.10, -u * 0.118, -u * 0.145, -u * 0.128);
    c.quadraticCurveTo(-u * 0.08, -u * 0.13, -u * 0.05, -u * 0.138);
    c.quadraticCurveTo(-u * 0.10, -u * 0.15, -u * 0.13, -u * 0.158);
    c.quadraticCurveTo(-u * 0.05, -u * 0.152, u * 0.0, -u * 0.146);
    c.quadraticCurveTo(-u * 0.02, -u * 0.158, -u * 0.03, -u * 0.168);
    c.quadraticCurveTo(u * 0.04, -u * 0.16, u * 0.08, -u * 0.15);
    c.quadraticCurveTo(u * 0.12, -u * 0.152, u * 0.16, -u * 0.14);
    c.closePath();
  }
  // Betonbarriere (Jersey-Profil)
  function barrierPath(c, u) {
    c.beginPath();
    c.moveTo(-u * 0.085, 0);
    c.lineTo(-u * 0.07, -u * 0.035);
    c.lineTo(-u * 0.04, -u * 0.05);
    c.lineTo(-u * 0.035, -u * 0.12);
    c.lineTo(u * 0.035, -u * 0.12);
    c.lineTo(u * 0.04, -u * 0.05);
    c.lineTo(u * 0.07, -u * 0.035);
    c.lineTo(u * 0.085, 0);
    c.closePath();
  }
  // Rampe: niedrig links (Truck kommt von links), hoch rechts
  function rampPath(c, u) {
    c.beginPath();
    c.moveTo(-u * 0.11, 0);
    c.quadraticCurveTo(u * 0.02, -u * 0.02, u * 0.1, -u * 0.085);
    c.lineTo(u * 0.11, 0);
    c.closePath();
  }

  function drawOil(c, x, gy, ph) {
    const u = game.host.u;
    c.fillStyle = C_OIL;
    oval(c, x - u * 0.1, gy - u * 0.04, x + u * 0.1, gy + u * 0.012);
    oval(c, x - u * 0.06, gy - u * 0.055, x + u * 0.03, gy - u * 0.015);
    c.fillStyle = Math.sin(ph * 2) > 0 ? C_OIL_A : C_OIL_B;
    oval(c, x - u * 0.05, gy - u * 0.03, x + u * 0.02, gy - u * 0.012);
    c.fillStyle = C_OIL_GLINT;
    oval(c, x + u * 0.01, gy - u * 0.022, x + u * 0.06, gy - u * 0.008);
  }

  function drawRamp(c, x, gy) {
    const u = game.host.u;
    c.save(); c.translate(x, gy);
    c.fillStyle = "#2e2a28";
    rampPath(c, u); c.fill();
    c.strokeStyle = ACCENT2; c.lineWidth = u * 0.01;
    line(c, -u * 0.04, -u * 0.012, -u * 0.015, -u * 0.03);
    line(c, -u * 0.015, -u * 0.03, -u * 0.04, -u * 0.048 + u * 0.006);
    line(c, u * 0.02, -u * 0.025, u * 0.045, -u * 0.045);
    line(c, u * 0.045, -u * 0.045, u * 0.025, -u * 0.062 + u * 0.012);
    c.strokeStyle = ACCENT; c.lineWidth = u * 0.007;
    line(c, -u * 0.1, -u * 0.002, u * 0.1, -u * 0.083);
    c.restore();
  }

  function drawBarrier(c, x, gy, t) {
    const u = game.host.u;
    c.save(); c.translate(x, gy);
    c.fillStyle = C_SHADOW_BAR;
    oval(c, -u * 0.1, -u * 0.012, u * 0.1, u * 0.012);
    c.fillStyle = "#b8b2a8"; barrierPath(c, u); c.fill();
    c.fillStyle = "#8e887e"; rectLTRB(c, -u * 0.085, -u * 0.01, u * 0.085, 0);
    // Warnstreifen
    c.fillStyle = "#1a1a1a"; rectLTRB(c, -u * 0.035, -u * 0.105, u * 0.035, -u * 0.075);
    c.fillStyle = "#ffc400";
    for (let k = 0; k < 3; k++) {
      const sx = -u * 0.035 + k * u * 0.025;
      rectLTRB(c, sx, -u * 0.105, sx + u * 0.012, -u * 0.075);
    }
    // Blinklicht
    const on = Math.sin(t * 10) > 0;
    c.fillStyle = on ? "#ff2a1a" : "#601008";
    circle(c, 0, -u * 0.128, u * 0.01);
    if (on) { c.fillStyle = C_BLINK_GLOW; circle(c, 0, -u * 0.128, u * 0.025); }
    c.restore();
  }

  function drawCar(c, x, gy, i) {
    const u = game.host.u;
    const sq = oSq[i];
    c.save(); c.translate(x, gy);
    c.fillStyle = C_SHADOW_CAR;
    oval(c, -u * 0.1, -u * 0.01, u * 0.1, u * 0.01);
    c.scale(1 + (1 - sq) * 0.3, sq);
    // Räder
    c.fillStyle = "#151515";
    circle(c, -u * 0.055, -u * 0.026, u * 0.026);
    circle(c, u * 0.055, -u * 0.026, u * 0.026);
    c.fillStyle = "#5a5a5a";
    circle(c, -u * 0.055, -u * 0.026, u * 0.01);
    circle(c, u * 0.055, -u * 0.026, u * 0.01);
    // Karosserie
    c.fillStyle = carColors[oCol[i]];
    roundRect(c, -u * 0.09, -u * 0.085, u * 0.09, -u * 0.03, u * 0.012);
    roundRect(c, -u * 0.052, -u * 0.125, u * 0.035, -u * 0.08, u * 0.014);
    // Fenster (eins kaputt)
    c.fillStyle = "#9fc4cc";
    rectLTRB(c, -u * 0.043, -u * 0.117, -u * 0.01, -u * 0.088);
    c.fillStyle = "#2a2a2a";
    rectLTRB(c, -u * 0.004, -u * 0.117, u * 0.026, -u * 0.088);
    // Rost
    c.fillStyle = C_RUST;
    circle(c, -u * 0.06, -u * 0.06, u * 0.012);
    circle(c, u * 0.03, -u * 0.045, u * 0.009);
    circle(c, u * 0.07, -u * 0.07, u * 0.007);
    // Scheinwerfer
    c.fillStyle = "#e8e0b0"; rectLTRB(c, u * 0.08, -u * 0.075, u * 0.09, -u * 0.062);
    c.restore();
    if (oHit[i]) {
      // Funken/Splitter auf platten Autos
      c.fillStyle = ACCENT2;
      circle(c, x - u * 0.06, gy - u * 0.04, u * 0.005);
      circle(c, x + u * 0.05, gy - u * 0.045, u * 0.004);
    }
  }

  function drawWheel(c, x, y) {
    const u = game.host.u;
    c.save(); c.translate(x, y); c.rotate(wheelA * DEG);
    c.fillStyle = "#0e0e0e"; circle(c, 0, 0, r);
    // Profilstollen
    c.fillStyle = "#262626";
    for (let k = 0; k < 10; k++) {
      rectLTRB(c, r * 0.82, -r * 0.12, r * 1.07, r * 0.12);
      c.rotate(36 * DEG);
    }
    c.fillStyle = "#1c1c1c"; circle(c, 0, 0, r * 0.78);
    c.fillStyle = "#b0b4ba"; circle(c, 0, 0, r * 0.45);
    c.strokeStyle = "#55585e"; c.lineWidth = u * 0.006;
    for (let k = 0; k < 5; k++) { line(c, 0, 0, r * 0.42, 0); c.rotate(72 * DEG); }
    c.fillStyle = ACCENT; circle(c, 0, 0, r * 0.13);
    c.restore();
  }

  function drawTruck(c, t) {
    const u = game.host.u;
    const gy = groundY(tl);
    const airH = air ? Math.sin(Math.PI * (airT / AIR_DUR)) * u * 0.2 : 0;
    const bob = bounceT > 0 ? -Math.abs(Math.sin(bounceT * 20)) * u * 0.025 : Math.sin(t * 30) * u * 0.003;
    // Schatten
    const sh = 1 - airH / (u * 0.3);
    c.fillStyle = C_SHADOW_TRUCK;
    oval(c, tx - u * 0.17 * sh, gy - u * 0.014, tx + u * 0.17 * sh, gy + u * 0.014);

    c.save();
    c.translate(tx, gy - airH);
    let rot = tilt * 57.3;
    if (air) rot -= Math.sin(Math.PI * (airT / AIR_DUR)) * 8 - 4 * (airT / AIR_DUR);
    if (dead) rot = -25;
    c.translate(0, -u * 0.1); c.rotate(rot * DEG); c.translate(0, u * 0.1);

    // Räder
    drawWheel(c, -u * 0.1, -r);
    drawWheel(c, u * 0.1, -r);

    c.save(); c.translate(0, bob);
    // Fahrwerk / Federn
    c.strokeStyle = ACCENT2; c.lineWidth = u * 0.008;
    line(c, -u * 0.1, -r, -u * 0.08, -u * 0.108);
    line(c, u * 0.1, -r, u * 0.08, -u * 0.108);
    c.fillStyle = "#2a2a2e";
    rectLTRB(c, -u * 0.13, -u * 0.115, u * 0.13, -u * 0.1);
    // Karosserie
    c.fillStyle = "#14182e"; bodyPath(c, u); c.fill();
    c.fillStyle = gFlame; flamePath(c, u); c.fill();
    c.fillStyle = "#7fd4ff"; winPath(c, u); c.fill();
    c.fillStyle = C_WINSHINE; rectLTRB(c, u * 0.008, -u * 0.21, u * 0.02, -u * 0.175);
    // Überrollbügel + Ladefläche
    c.strokeStyle = "#c8ccd2"; c.lineWidth = u * 0.007;
    line(c, -u * 0.04, -u * 0.165, -u * 0.06, -u * 0.2);
    line(c, -u * 0.06, -u * 0.2, -u * 0.12, -u * 0.2);
    line(c, -u * 0.12, -u * 0.2, -u * 0.135, -u * 0.165);
    // Auspuffrohre
    c.fillStyle = "#b0b4ba";
    rectLTRB(c, -u * 0.03, -u * 0.245, -u * 0.02, -u * 0.165);
    const inten = diff();
    if (inten > 0.15 && !dead) {
      const fl = u * (0.02 + 0.03 * inten) * (0.7 + 0.3 * Math.sin(t * 40));
      c.fillStyle = "#ff7a00"; circle(c, -u * 0.025, -u * 0.25 - fl * 0.4, fl * 0.6);
      c.fillStyle = "#ffe066"; circle(c, -u * 0.025, -u * 0.25 - fl * 0.2, fl * 0.3);
    }
    // Scheinwerfer + Lichtstrahl
    c.fillStyle = "#fff4b0"; circle(c, u * 0.158, -u * 0.13, u * 0.01);
    c.fillStyle = C_BEAM;
    oval(c, u * 0.16, -u * 0.16, u * 0.5, -u * 0.1);
    // Stoßstange
    c.fillStyle = "#c8ccd2";
    rectLTRB(c, u * 0.15, -u * 0.115, u * 0.175, -u * 0.1);
    c.restore();
    c.restore();
  }

  game = {
    info: {
      id: 11, key: "monstertrucks", title: "Monster Trucks", inspiredBy: "Spy Hunter (1983)",
      howToDe: "Wische hoch oder runter (oder tippe über/unter den Truck), um die Spur zu wechseln. Walze Schrottautos platt, meide Beton und Öl!",
      howToEn: "Swipe up or down (or tap above/below the truck) to change lanes. Crush junk cars, avoid concrete and oil!"
    },
    theme: { bg: "#140b06", panel: "rgba(42,21,8,0.867)", text: "#fff1dc", accent: ACCENT, accent2: ACCENT2, font: "italic bold sans-serif" },
    portrait: false,
    song: {
      bpm: 132, bpmMax: 172, root: 52, scale: Scales.MIXOLYDIAN, progression: [0, 6, 3, 0, 0, 6, 3, 4],
      leadWave: Wave.SAW, bassWave: Wave.PULSE50, arpWave: Wave.PULSE25, drums: Drums.ROCK, bassStyle: BassStyle.ROOT8,
      swing: 0, density: 0.6, leadOctave: 1, echo: 0.15, vibrato: 0.35, seed: 23
    },
    sfx: [
      { wave: Wave.NOISE, f0: 420, f1: 55, dur: 0.28, vol: 0.35, noise: 0.8, crush: 0.6 },          // 0 Auto zerquetscht
      { wave: Wave.PULSE25, f0: 660, f1: 660, dur: 0.22, vol: 0.22, arp: [0, 4, 7, 12] },            // 1 Combo-Jingle
      { wave: Wave.SAW, f0: 170, f1: 250, dur: 0.09, vol: 0.14, crush: 0.3 },                        // 2 Spurwechsel (Motor)
      { wave: Wave.NOISE, f0: 1900, f1: 800, dur: 0.55, vol: 0.2, noise: 1, vibrato: 0.7 },          // 3 Öl-Schleudern
      { wave: Wave.SAW, f0: 140, f1: 620, dur: 0.38, vol: 0.27, crush: 0.2 },                        // 4 Rampe / Sprung
      { wave: Wave.NOISE, f0: 220, f1: 45, dur: 0.22, vol: 0.3, noise: 0.9 },                        // 5 Landung
      { wave: Wave.NOISE, f0: 650, f1: 35, dur: 0.85, vol: 0.45, noise: 1, crush: 0.8 },             // 6 Crash
      { wave: Wave.PULSE50, f0: 880, f1: 880, dur: 0.3, vol: 0.22, arp: [0, 7, 12, 19] }             // 7 Barriere übersprungen
    ],
    host: null,

    reset() {
      const host = this.host, u = host.u, w = host.w, h = host.h;
      trackTop = h * 0.30;
      laneH = (h * 0.98 - trackTop) / LANES;
      tx = w * 0.17;
      r = u * 0.068;

      runT = 0; speed = u * 0.95; dist = 0; distPts = 0; rowAcc = 0; safeLane = 1; rows = 0;
      lane = 2; tl = 2; spinT = 0; air = false; airT = 0; bounceT = 0; combo = 0; comboT = 0;
      wheelA = 0; dead = false; deadT = 0; tilt = 0;
      oOn.fill(false); pl.fill(0); pNext = 0; emitAcc = 0;
      tId = -1;

      for (let i = 0; i < 24; i++) {
        mudX[i] = host.rnd.nextFloat() * (w + u * 0.5);
        mudY[i] = trackTop + host.rnd.nextFloat() * (h - trackTop);
        mudR[i] = u * (0.02 + host.rnd.nextFloat() * 0.05);
      }
      gCtx = null;     // Verläufe beim nächsten render() neu anlegen
    },

    intensity() { return diff(); },

    update(dt) {
      if (dead) return;
      const host = this.host, rnd = host.rnd, u = host.u;
      runT += dt;
      speed = u * (0.95 + 1.35 * (1 - Math.exp(-runT / 55)) + 0.003 * runT);
      const move = speed * dt;
      dist += move;
      wheelA += move / r * 57.3;

      // Fahrpunkte
      distPts += move;
      while (distPts >= u * 1.2) { distPts -= u * 1.2; host.addScore(1); }

      // Spur
      const target = lane;
      const dl = target - tl;
      const step = 7.5 * dt;
      tl = Math.abs(dl) <= step ? target : tl + (dl > 0 ? step : -step);

      if (spinT > 0) { spinT -= dt; if (spinT < 0) spinT = 0; }
      if (bounceT > 0) bounceT -= dt;
      if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
      tilt = spinT > 0 ? Math.sin(runT * 26) * 0.22 * Math.min(1, spinT * 1.5) : 0;

      const gy = groundY(tl);
      if (air) {
        airT += dt;
        if (airT >= AIR_DUR) {
          air = false; host.sfx(5); host.shake(0.35);
          mudSplash(tx, gy, 10, 1.2);
        }
      }

      // Schlammspritzer
      if (!air) {
        emitAcc += dt * (14 + 22 * diff());
        while (emitAcc >= 1) {
          emitAcc -= 1;
          const vx = -u * (0.4 + rnd.nextFloat() * 0.6);
          const vy = -u * (0.15 + rnd.nextFloat() * 0.45);
          const size = u * (0.006 + rnd.nextFloat() * 0.01);
          emit(tx - u * 0.1, gy - u * 0.01, vx, vy, size);
        }
      }
      for (let i = 0; i < MAXP; i++) if (pl[i] > 0) {
        pl[i] -= dt; pvy[i] += u * 2.4 * dt;
        px[i] += (pvx[i] - speed * 0.3) * dt; py[i] += pvy[i] * dt;
      }

      // Spawns (Schonfrist 1.6 s)
      if (runT > 1.6) {
        rowAcc += move;
        const gapT = 1.25 - 0.6 * diff();
        if (rowAcc >= speed * gapT) { rowAcc = 0; spawnRow(); }
      }

      // Objekte
      const halfT = u * 0.15;
      for (let i = 0; i < MAXO; i++) if (oOn[i]) {
        ox[i] -= move;
        if (ot[i] === T_CAR && oHit[i] && oSq[i] > 0.28) oSq[i] = Math.max(0.28, oSq[i] - dt * 6);
        if (ox[i] < -u * 0.4) { oOn[i] = false; continue; }
        if (oHit[i]) continue;
        if (Math.abs(tl - ol[i]) > 0.45) continue;
        const type = ot[i];
        const half = type === T_CAR ? u * 0.09 : type === T_BAR ? u * 0.07 : u * 0.08;
        if (Math.abs(ox[i] - tx) > (halfT + half) * 0.78) continue;
        if (type === T_BAR) {
          if (air) {
            oHit[i] = true; host.addScore(15); host.sfx(7);
            host.popup(ox[i], gy - u * 0.32, "CLEAR +15", this.theme.accent2);
          } else {
            dead = true;
            host.sfx(6); host.shake(1);
            host.burst(tx + u * 0.12, gy - u * 0.1, this.theme.accent, 40);
            host.burst(ox[i], gy - u * 0.06, "#b8b2a8", 28);
            host.gameOver();
            return;
          }
        } else if (type === T_CAR) {
          if (air) continue;
          oHit[i] = true;
          combo = comboT > 0 ? Math.min(combo + 1, 5) : 1;
          comboT = 2.4;
          const pts = 10 * combo;
          host.addScore(pts); host.sfx(0);
          if (combo >= 2) host.sfx(1);
          host.shake(0.25 + 0.05 * combo);
          host.burst(ox[i], gy - u * 0.05, carColors[oCol[i]], 22);
          host.popup(ox[i], gy - u * 0.28, ptsStr[combo], this.theme.accent2);
          if (combo >= 2) host.popup(ox[i], gy - u * 0.38, comboStr[combo], this.theme.accent);
          bounceT = 0.3;
          mudSplash(ox[i], gy, 6, 0.8);
        } else if (type === T_OIL) {
          if (air) continue;
          oHit[i] = true;
          spinT = 1.1; host.sfx(3); host.shake(0.2);
          host.popup(tx, gy - u * 0.3, "OIL!", "#9ae6ff");
        } else {
          if (air) continue;
          oHit[i] = true;
          air = true; airT = 0; host.sfx(4);
          host.addScore(20);
          host.popup(tx, gy - u * 0.34, "BIG AIR +20", this.theme.accent);
        }
      }
    },

    // ================= Rendering =================
    render(c) {
      const host = this.host, rnd = host.rnd;
      const u = host.u, w = host.w, h = host.h;
      const t = host.time;
      if (gCtx !== c) makeGradients(c);

      // Himmel
      c.fillStyle = gSky; c.fillRect(0, 0, w, trackTop);
      // Flutlichtmasten
      for (let k = 0; k < 3; k++) {
        const lx = w * (0.12 + 0.36 * k);
        c.fillStyle = "#2a2630";
        rectLTRB(c, lx - u * 0.008, h * 0.06, lx + u * 0.008, h * 0.2);
        c.save(); c.translate(lx, h * 0.05);
        c.fillStyle = gCone; conePath(c, u, h); c.fill();
        c.fillStyle = gGlow; circle(c, 0, 0, u * 0.09);
        c.fillStyle = "#3a3640";
        roundRect(c, -u * 0.05, -u * 0.025, u * 0.05, u * 0.02, u * 0.006);
        c.fillStyle = "#fff8e0";
        for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) circle(c, -u * 0.034 + a * u * 0.023, -u * 0.011 + b * u * 0.02, u * 0.008);
        c.restore();
      }

      // Tribünen mit Publikum (langsame Parallaxe)
      const sTop = h * 0.15;
      c.fillStyle = "#1c1218"; rectLTRB(c, 0, sTop, w, trackTop);
      const sp = u * 0.032;
      const off = dist * 0.25;
      const k0 = Math.floor(off / sp);
      const fr = off - k0 * sp;
      const nHeads = Math.trunc(w / sp) + 2;
      const nc = crowdColors.length;
      for (let row = 0; row < 3; row++) {
        const ry = sTop + u * 0.025 + row * u * 0.035;
        c.fillStyle = "#2c1e26"; rectLTRB(c, 0, ry + u * 0.006, w, ry + u * 0.02);
        for (let i = 0; i < nHeads; i++) {
          const idx = i + k0 + row * 3;
          const hx = i * sp - fr + (row & 1) * sp * 0.5;
          const jump = ((idx * 7 + row) % 5) === 0 ? Math.abs(Math.sin(t * 9 + idx)) * u * 0.008 * (1 + diff()) : 0;
          c.fillStyle = crowdColors[((idx % nc) + nc) % nc];
          circle(c, hx, ry - jump, u * 0.009);
        }
      }
      // Blitzlichter
      if (rnd.nextFloat() < 0.25) {
        c.fillStyle = "#ffffff";
        const fx = rnd.nextFloat() * w;
        const fy = sTop + rnd.nextFloat() * (trackTop - sTop - u * 0.03);
        circle(c, fx, fy, u * 0.006);
      }
      // Bande rot/weiß
      const bh = u * 0.022;
      const bOff = dist % (u * 0.12);
      c.fillStyle = "#ede6da"; rectLTRB(c, 0, trackTop - bh, w, trackTop);
      c.fillStyle = "#d0251a";
      let bx = -bOff;
      while (bx < w) { rectLTRB(c, bx, trackTop - bh, bx + u * 0.06, trackTop); bx += u * 0.12; }

      // Piste
      c.fillStyle = gTrack; rectLTRB(c, 0, trackTop, w, h);
      c.fillStyle = C_MUDSPOT;
      const span = w + u * 0.5;
      for (let i = 0; i < 24; i++) {
        let mx = (mudX[i] - dist) % span; if (mx < 0) mx += span;
        oval(c, mx - mudR[i] * 1.8 - u * 0.25, mudY[i] - mudR[i] * 0.5, mx + mudR[i] * 1.8 - u * 0.25, mudY[i] + mudR[i] * 0.5);
      }
      // Reifenspuren je Spur
      c.fillStyle = C_TRACKMARK;
      for (let ln = 0; ln < LANES; ln++) {
        const gy = groundY(ln);
        rectLTRB(c, 0, gy - u * 0.012, w, gy + u * 0.006);
      }
      // Spurtrenner (gestrichelt)
      c.lineCap = "round";
      c.strokeStyle = C_DIVIDER; c.lineWidth = u * 0.008;
      const dSp = u * 0.2;
      const dOff = dist % dSp;
      for (let b = 1; b < LANES; b++) {
        const y = trackTop + laneH * b;
        let x = -dOff;
        while (x < w) { line(c, x, y, x + dSp * 0.5, y); x += dSp; }
      }

      // flache Objekte zuerst (Öl, Rampen)
      for (let i = 0; i < MAXO; i++) if (oOn[i] && (ot[i] === T_OIL || ot[i] === T_RAMP)) {
        const gy = groundY(ol[i]);
        if (ot[i] === T_OIL) drawOil(c, ox[i], gy, oPh[i] + t); else drawRamp(c, ox[i], gy);
      }

      // Partikel (Schlamm)
      c.fillStyle = "#6a4426";
      for (let i = 0; i < MAXP; i++) if (pl[i] > 0) circle(c, px[i], py[i], ps[i]);

      // Spuren von oben nach unten: Autos, Barrieren, Truck
      const truckLane = Math.floor(tl + 0.5);
      for (let ln = 0; ln < LANES; ln++) {
        const gy = groundY(ln);
        for (let i = 0; i < MAXO; i++) if (oOn[i] && ol[i] === ln) {
          if (ot[i] === T_CAR) drawCar(c, ox[i], gy, i); else if (ot[i] === T_BAR) drawBarrier(c, ox[i], gy, t);
        }
        if (ln === truckLane) drawTruck(c, t);
      }

      // Kontrollverlust-Hinweis
      if (spinT > 0) {
        c.strokeStyle = C_SPIN; c.lineWidth = u * 0.006;
        const gy = groundY(tl);
        c.beginPath(); c.arc(tx, gy - u * 0.12, u * (0.2 + 0.03 * Math.sin(t * 20)), 0, TAU); c.stroke();
      }
    },

    // ================= Touch =================
    touchDown(id, x, y) {
      if (tId !== -1) return;
      tId = id; tY0 = y; tMoved = false;
    },
    touchMove(id, x, y) {
      if (id !== tId) return;
      const th = laneH * 0.45;
      const dy = y - tY0;
      if (dy > th) { changeLane(1); tY0 += th; tMoved = true; }
      else if (dy < -th) { changeLane(-1); tY0 -= th; tMoved = true; }
    },
    touchUp(id, x, y) {
      if (id !== tId) return;
      tId = -1;
      if (!tMoved) {
        const ty = groundY(tl) - this.host.u * 0.1;
        if (y < ty - laneH * 0.25) changeLane(-1); else if (y > ty + laneH * 0.25) changeLane(1);
      }
    },

    // nur für Test-Bots
    debug() {
      return { lane, tl, spinT, air, airT, speed, tx, laneH, groundY: groundY(tl), runT, combo, MAXO, ox, ol, ot, oOn, oHit };
    }
  };
  Arcade.register(game);
})();
