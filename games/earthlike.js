"use strict";
// Earth-like – Planetenabwehr nach Missile Command (1980). Portierung von games/EarthLike.kt.
(function () {
  const MAX_M = 64, MAX_E = 56, MAX_S = 8, CITIES = 6, BLD = 5, STARS = 90, TREES = 46, CLOUDS = 6;
  const K_SHIELD = 0, K_FIRE = 1, K_GROUND = 2;
  const T_ROCK = 0, T_SPLIT = 1, T_FAST = 2, T_ARMOR = 3, T_ZIG = 4, T_BOSS = 5;
  const RELOAD = 0.24, HIT_COOL = 1.05, ROOTS = 16;
  const PI = Math.PI, TAU = Math.PI * 2, DEG = Math.PI / 180;

  // Android-ARGB -> CSS
  function css(c) {
    const a = (c >>> 24) & 255, r = (c >>> 16) & 255, g = (c >>> 8) & 255, b = c & 255;
    if (a === 255) return "#" + (c & 0xFFFFFF).toString(16).padStart(6, "0");
    return "rgba(" + r + "," + g + "," + b + "," + (a / 255).toFixed(4) + ")";
  }

  const theme = { bg: css(0xFF061826), panel: css(0xCC0B2E3A), text: css(0xFFE8FFF4), accent: css(0xFF5CFFB0), accent2: css(0xFFFF8A3D), font: "bold sans-serif" };

  // feste Farben
  const C_WHITE = "#ffffff", C_STAR = "#e8fff4";
  const C_MOON_GLOW = css(0x22D8F0FF), C_MOON = css(0xFFCFDCE6), C_CRATER = css(0xFFA9BCC9);
  const C_WAVES = css(0x66BFF4FF), C_RIM = css(0xAAB8FF9A), C_HORIZON = css(0x6680FFE0);
  const C_TRUNK = css(0xFF6B4A2B), C_TREE_D = css(0xFF1E7A3C), C_TREE_L = css(0xFF2E9A4A), C_TREE_HI = css(0x5599FF99);
  const C_CLOUD = css(0x44FFFFFF);
  const C_AURA = css(0x1A5CFFB0), C_BLD_A = css(0xFF2B4D63), C_BLD_B = css(0xFF3A6680), C_ROOF = css(0xFF5D8FA8);
  const C_WIN = css(0xFFFFE07A), C_WIN_DIM = css(0x66FFE07A), C_BLINK = css(0xFFFF5050);
  const C_RUIN = css(0xFF3B2F2A), C_RUIN2 = css(0xFF54443A), C_SMOKE_CITY = "#808088", C_EMBER = "#ff7a2a";
  const C_BASE = css(0xFF27455A), C_BASE2 = css(0xFF3D6B85), C_GUN_DOWN = css(0xFF5A6A72), C_GUN = css(0xFF9FD8E8);
  const C_LAMP_BAD = css(0xFFFF5040), C_LAMP_WAIT = css(0x885CFFB0), C_SMOKE_GUN = "#707078", C_SPARK = css(0xFFFFD27A);
  const C_AMMO_WARN = css(0xCC4A1A14), C_AMMO_BG = css(0xCC08202C), C_AMMO_EDGE_WARN = css(0xAAFF8A3D), C_AMMO_EDGE = css(0x665CFFB0);
  const C_AMMO_EMPTY_SLOT = css(0x33A0C0C8), C_EMPTY_TXT = css(0xFFFF8A3D), C_CAPTIP = css(0xFFE8FFF4);
  const C_POD_GLOW = css(0x335CFFB0), C_POD_LINE = css(0x99E8FFF4), C_POD_HEART = css(0xFFFF7AA8), C_POD_GREEN = css(0xFF5CFFB0);
  const C_POD_BOX = css(0xFFE8FFF4), C_POD_HEART_IN = css(0xFFFF3A6E), C_POD_CROSS = css(0xFF1F9A62);
  const C_BEAM = css(0x22B7FF5C), C_UFO_LOW = css(0xFF8FA6B8), C_UFO_TOP = css(0xFFC9D8E4), C_UFO_DOME = css(0xCCB7FF5C);
  const C_UFO_GLINT = css(0x88FFFFFF), C_LAMP_ON = css(0xFFFFE07A), C_LAMP_OFF = css(0xFF6A4A20);
  const C_TRAIL_OUT = css(0x445CFFB0), C_TRAIL_IN = css(0xCCB0FFE0);
  const TAIL_FAST = [css(0x3360C8FF), css(0x7790DCFF), css(0xCCE8F8FF)];
  const TAIL_ZIG = [css(0x3370FF6A), css(0x77A0FF8A), css(0xCCE0FFB0)];
  const TAIL_SPLIT = [css(0x33C050FF), css(0x77D080FF), css(0xCCF0C8FF)];
  const TAIL_ROCK = [css(0x33FF6A2A), css(0x77FF8A3D), css(0xCCFFE08A)];
  const C_ZIGDOT = "#a0ff8a", C_GLOW_FAST = css(0x5590DCFF), C_GLOW_ZIG = css(0x5570FF6A), C_GLOW_ROCK = css(0x55FF8A3D);
  const C_ARMOR = css(0xFF6E7A86), C_ARMOR_FULL = css(0xFFC8D4E0), C_ARMOR_HURT = css(0xFF8A949E), C_HOT = css(0xFFFFC870), C_CRACK = css(0xFF2A2020);
  const C_BOSS1 = css(0xFF5A3A2C), C_BOSS2 = css(0xFF7A4A35), C_BOSS3 = css(0xFF4A2E22), C_BOSS_FLASH = css(0x99FFFFFF), C_BOSS_SEG_OFF = css(0x44FFFFFF);
  const C_M_SPLIT = css(0xFFD05AFF), C_M_FAST = css(0xFF4A7AA8), C_M_ZIG = css(0xFF3E9A4A), C_M_ROCK = css(0xFF7A4A35);
  const C_CORE_FAST = css(0xFFE8F8FF), C_CORE_ZIG = css(0xFFE0FFB0), C_SPECK = css(0x88402820);
  const C_SH1 = css(0x335CFFB0), C_SH2 = css(0x2229B6FF), C_SH_EDGE = css(0xDD8CFFD0), C_SH_RING = css(0x88FFFFFF), C_SH_GLINT = css(0x66FFFFFF);
  const C_FIRE1 = css(0x66FF5A1E), C_FIRE2 = css(0xAAFF9A3D), C_FIRE3 = css(0xDDFFE6A0), C_GR1 = "#ff7030", C_GR2 = "#ffe090";
  const C_FLASH = "#ff9a50", C_AUR_V = "#c06cff", C_AUR_G = "#5cffb0", C_AUR_LINE = "#b0ffda";
  const C_HUD = css(0xCCE8FFF4), C_HUD_BAR = css(0x44A0C0C8), C_BAN_SHADOW = "#021018", C_BAN = "#5cffb0", C_BAN_SUB = "#e8fff4";
  // Partikelfarben
  const P_CRACK = css(0xFFB8C4D0), P_UFO = css(0xFFB7FF5C), P_BOSS = css(0xFFFFE6A0), P_CITY = css(0xFFFFD27A), P_DIRT = css(0xFFB98A5A);

  // Planetengeometrie
  let pcx = 0, pcy = 0, pR = 0, horizon = 0, builtW = -1, builtH = -1;
  let gSky = null, gAtmo = null, gOcean = null, gLand = null, gradCtx = null, atmoImg = null;
  let fBig = "", fSub = "", fEmpty = "", fHud = "";
  const lands = [];

  const starX = new Float64Array(STARS), starY = new Float64Array(STARS), starS = new Float64Array(STARS), starP = new Float64Array(STARS);
  const treeX = new Float64Array(TREES), treeS = new Float64Array(TREES);
  const cloudX = new Float64Array(CLOUDS), cloudY = new Float64Array(CLOUDS), cloudS = new Float64Array(CLOUDS), cloudV = new Float64Array(CLOUDS);

  const cityX = new Float64Array(CITIES), cityAlive = new Array(CITIES).fill(false), cityFlash = new Float64Array(CITIES);
  const bldH = new Float64Array(CITIES * BLD), bldW = new Float64Array(CITIES * BLD), bldWin = new Int32Array(CITIES * BLD);
  let launcherX = 0, launcherY = 0, aimAngle = -1.5708;

  const mOn = new Array(MAX_M).fill(false), mType = new Int32Array(MAX_M);
  const mx = new Float64Array(MAX_M), my = new Float64Array(MAX_M), mBx = new Float64Array(MAX_M);
  const mdx = new Float64Array(MAX_M), mdy = new Float64Array(MAX_M), mv = new Float64Array(MAX_M), mr = new Float64Array(MAX_M);
  const mTx = new Float64Array(MAX_M), mHp = new Int32Array(MAX_M), mHitCool = new Float64Array(MAX_M);
  const mSpin = new Float64Array(MAX_M), mPh = new Float64Array(MAX_M), mShed = new Float64Array(MAX_M);

  const eOn = new Array(MAX_E).fill(false);
  const ex = new Float64Array(MAX_E), ey = new Float64Array(MAX_E), eT = new Float64Array(MAX_E), eLife = new Float64Array(MAX_E);
  const eMax = new Float64Array(MAX_E), eKind = new Int32Array(MAX_E), eChain = new Int32Array(MAX_E), eRoot = new Int32Array(MAX_E);
  const rootKills = new Int32Array(ROOTS);
  let shotCounter = 0;

  const sOn = new Array(MAX_S).fill(false);
  const sx0 = new Float64Array(MAX_S), sy0 = new Float64Array(MAX_S), stx = new Float64Array(MAX_S), sty = new Float64Array(MAX_S);
  const sT = new Float64Array(MAX_S), sDur = new Float64Array(MAX_S), sRoot = new Int32Array(MAX_S);

  let ufoOn = false, ufoX = 0, ufoY = 0, ufoV = 0, ufoDropT = 0, ufoPending = false;
  // Versorgungskapsel: 0 = Munition, 1 = Stadt-Reparatur
  let podOn = false, podX = 0, podY = 0, podV = 0, podKind = 0, podPending = false;

  let wave = 1, waveTotal = 0, toSpawn = 0, spawnTimer = 0, waveBreak = 0, inBreak = false;
  let ammo = 0, ammoMax = 0, reload = 0, launcherDown = 0;
  let bossOn = false, bossIdx = -1, bossHpMax = 1;
  let dying = false, dyingT = 0, over = false;
  let sfxCool = 0, noAmmoCool = 0, emptyFlash = 0, bannerT = 0, bannerText = "", bannerSub = "";
  let flashT = 0, clock = 0, waveLabel = "WAVE 1", waveKills = 0;

  let host = null;

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  // ---------------------------------------------------------------- Geometrie
  function groundY(x) {
    const dx = x - pcx;
    return pcy - Math.sqrt(Math.max(0, pR * pR - dx * dx));
  }

  function isLand(x) {
    const f = x / host.w;
    return (f >= 0.03 && f <= 0.37) || (f >= 0.44 && f <= 0.56) || (f >= 0.63 && f <= 0.97);
  }

  function buildScene() {
    const w = host.w, h = host.h, u = host.u;
    builtW = w; builtH = h;
    horizon = h * 0.80;
    pR = w * 3;
    pcx = w * 0.5;
    pcy = horizon + pR;
    gradCtx = null;
    fBig = "bold " + (u * 0.085) + "px sans-serif";
    fSub = "bold " + (u * 0.042) + "px sans-serif";
    fEmpty = "bold " + (u * 0.032) + "px sans-serif";
    fHud = "bold " + (u * 0.045) + "px sans-serif";

    lands.length = 0;
    addLand(0.03, 0.37, 1.3);
    addLand(0.44, 0.56, 2.1);
    addLand(0.63, 0.97, 3.7);

    const r = host.rnd;
    for (let i = 0; i < STARS; i++) {
      starX[i] = r.nextFloat() * w;
      starY[i] = r.nextFloat() * horizon * 0.95;
      starS[i] = u * (0.0015 + r.nextFloat() * 0.0035);
      starP[i] = r.nextFloat() * 6.28;
    }
    let t = 0;
    while (t < TREES) {
      const x = r.nextFloat() * w;
      if (isLand(x) && !nearCity(x, u * 0.07) && Math.abs(x - w * 0.5) > u * 0.06) {
        treeX[t] = x; treeS[t] = u * (0.010 + r.nextFloat() * 0.010); t++;
      }
    }
    for (let i = 0; i < CLOUDS; i++) {
      cloudX[i] = r.nextFloat() * w;
      cloudY[i] = horizon - u * (0.06 + r.nextFloat() * 0.14);
      cloudS[i] = u * (0.03 + r.nextFloat() * 0.03);
      cloudV[i] = u * (0.008 + r.nextFloat() * 0.015);
    }
  }

  function addLand(f0, f1, ph) {
    const w = host.w, u = host.u;
    const x0 = f0 * w, x1 = f1 * w;
    const step = u * 0.02;
    const pts = [];
    let x = x0;
    while (x <= x1 + 0.5) {
      const edge = Math.min(1, Math.min(x - x0, x1 - x) / (u * 0.06));
      const bump = u * (0.008 + 0.006 * Math.sin(x / u * 9 + ph) + 0.004 * Math.sin(x / u * 23 + ph * 2)) * edge;
      const y = groundY(x) - bump + (1 - edge) * u * 0.012;
      pts.push(x, y);
      x += step;
    }
    lands.push({ x0: x0, x1: x1, pts: pts });
  }

  function nearCity(x, d) {
    for (let i = 0; i < CITIES; i++) if (Math.abs(cityX[i] - x) < d) return true;
    return false;
  }

  // ---------------------------------------------------------------- Runde
  const FX = [0.08, 0.19, 0.30, 0.70, 0.81, 0.92];
  function reset() {
    host = game.host;
    const w = host.w, u = host.u;
    for (let i = 0; i < CITIES; i++) { cityX[i] = FX[i] * w; cityAlive[i] = true; cityFlash[i] = 0; }
    launcherX = w * 0.5;
    if (builtW !== host.w || builtH !== host.h) buildScene();
    launcherY = groundY(launcherX) - u * 0.012;
    const r = host.rnd;
    for (let i = 0; i < CITIES * BLD; i++) {
      bldH[i] = u * (0.028 + r.nextFloat() * 0.05);
      bldW[i] = u * (0.016 + r.nextFloat() * 0.01);
      bldWin[i] = r.nextInt(0, 65536);          // nur die unteren 16 Bit werden gelesen
    }
    mOn.fill(false); eOn.fill(false); sOn.fill(false); rootKills.fill(0);
    ufoOn = false; podOn = false; bossOn = false; bossIdx = -1;
    wave = 1; dying = false; dyingT = 0; over = false;
    sfxCool = 0; noAmmoCool = 0; flashT = 0; clock = 0; emptyFlash = 0;
    reload = 0; launcherDown = 0; shotCounter = 0;
    aimAngle = -1.5708;
    startWave(1.6);
  }

  const isBossWave = () => wave % 5 === 0;

  function startWave(delay) {
    inBreak = false;
    waveKills = 0;
    toSpawn = isBossWave() ? 3 + 2 * wave : 5 + 3 * wave;
    waveTotal = toSpawn;
    ammoMax = Math.min(30, 10 + 2 * wave);
    ammo = ammoMax;
    spawnTimer = delay;
    waveBreak = 0;
    ufoPending = wave >= 3;
    podPending = wave >= 2 && host.rnd.nextFloat() < 0.75;
    waveLabel = "WAVE " + wave;
    bannerText = isBossWave() ? "WAVE " + wave + " · GIANT ROCK" : "WAVE " + wave;
    bannerSub = wave === 1 ? ammoMax + " CAPSULES PER WAVE – AIM WELL" : ammoMax + " CAPSULES";
    bannerT = 2.2;
    if (isBossWave()) spawnBoss();
  }

  const waveSpeed = () => host.u * Math.min(0.60, 0.14 + 0.034 * (wave - 1));
  const spawnInterval = () => Math.max(0.30, 1.0 - 0.08 * (wave - 1));

  function freeM() { for (let i = 0; i < MAX_M; i++) if (!mOn[i]) return i; return -1; }
  function freeE() { for (let i = 0; i < MAX_E; i++) if (!eOn[i]) return i; return -1; }
  function aliveCount() { let a = 0; for (let i = 0; i < CITIES; i++) if (cityAlive[i]) a++; return a; }

  function pickTarget() {
    const r = host.rnd, u = host.u;
    if (wave >= 2 && r.nextFloat() < 0.08) return launcherX + (r.nextFloat() - 0.5) * u * 0.03;
    if (r.nextFloat() < 0.74) {
      const alive = aliveCount();
      if (alive > 0) {
        let k = r.nextInt(alive);
        for (let i = 0; i < CITIES; i++) if (cityAlive[i]) { if (k === 0) return cityX[i] + (r.nextFloat() - 0.5) * u * 0.05; k--; }
      }
    }
    return host.w * (0.03 + r.nextFloat() * 0.94);
  }

  function rollType() {
    const r = host.rnd.nextFloat();
    const w = wave;
    let acc = 0;
    if (w >= 2) { acc += Math.min(0.22, 0.08 + 0.02 * w); if (r < acc) return T_FAST; }
    if (w >= 3) { acc += Math.min(0.22, 0.08 + 0.02 * w); if (r < acc) return T_SPLIT; }
    if (w >= 4) { acc += Math.min(0.20, 0.04 + 0.02 * w); if (r < acc) return T_ARMOR; }
    if (w >= 5) { acc += Math.min(0.18, 0.02 + 0.02 * w); if (r < acc) return T_ZIG; }
    return T_ROCK;
  }

  function spawnMeteor(x, y, type, speedMul, tx0) {
    const i = freeM(); if (i < 0) return -1;
    const r = host.rnd, u = host.u;
    const tx = (tx0 !== undefined && tx0 >= 0) ? tx0 : pickTarget();
    const ty = groundY(tx);
    const dx = tx - x, dy = ty - y;
    const len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    mOn[i] = true; mType[i] = type;
    mx[i] = x; my[i] = y; mBx[i] = x; mTx[i] = tx;
    mdx[i] = dx / len; mdy[i] = dy / len;
    let sp = waveSpeed() * speedMul * (0.85 + r.nextFloat() * 0.3);
    let rad = u * (0.010 + r.nextFloat() * 0.008);
    mHp[i] = 1;
    switch (type) {
      case T_FAST: sp *= 1.65; rad = u * 0.009; break;
      case T_ARMOR: sp *= 0.72; rad = u * 0.019; mHp[i] = 2; break;
      case T_ZIG: sp *= 0.85; rad = u * 0.013; break;
      case T_SPLIT: rad = u * 0.015; break;
    }
    mv[i] = sp; mr[i] = rad;
    mHitCool[i] = 0;
    mSpin[i] = r.nextFloat() * 6.28;
    mPh[i] = r.nextFloat() * 6.28;
    mShed[i] = 0;
    return i;
  }

  function spawnBoss() {
    const u = host.u;
    // Ziel: die lebende Stadt, die der Mitte am nächsten ist
    let best = -1, bd = 1e9;
    for (let c = 0; c < CITIES; c++) if (cityAlive[c]) { const d = Math.abs(cityX[c] - launcherX); if (d < bd) { bd = d; best = c; } }
    const tx = best >= 0 ? cityX[best] : launcherX;
    const sx = clamp(tx + (host.rnd.nextFloat() - 0.5) * u * 0.6, host.w * 0.15, host.w * 0.85);
    const i = spawnMeteor(sx, -u * 0.04, T_ROCK, 1, tx);
    if (i < 0) return;
    mType[i] = T_BOSS;
    mv[i] = u * (0.045 + 0.003 * wave);
    mr[i] = u * 0.055;
    bossHpMax = 5 + Math.trunc(wave / 5);
    mHp[i] = bossHpMax;
    mShed[i] = 2.5;
    bossOn = true; bossIdx = i;
    host.sfx(4);
  }

  function addExplosion(x, y, kind, maxR, life, chain, root) {
    const i = freeE(); if (i < 0) return;
    eOn[i] = true; ex[i] = x; ey[i] = y; eT[i] = 0; eLife[i] = life; eMax[i] = maxR;
    eKind[i] = kind; eChain[i] = chain; eRoot[i] = root;
  }

  function radiusOf(i) {
    const p = eT[i] / eLife[i];
    let f;
    if (p < 0.3) { const q = p / 0.3; f = 1 - (1 - q) * (1 - q); }
    else if (p < 0.65) f = 1;
    else f = 1 - (p - 0.65) / 0.35;
    return eMax[i] * clamp(f, 0, 1);
  }

  /** Index einer aktiven Blase/Feuerkugel, die den Kreis (x,y,r) berührt, sonst -1. */
  function blastAt(x, y, r) {
    for (let e = 0; e < MAX_E; e++) if (eOn[e] && eKind[e] !== K_GROUND) {
      const rr = radiusOf(e) + r;
      const dx = x - ex[e], dy = y - ey[e];
      if (dx * dx + dy * dy < rr * rr) return e;
    }
    return -1;
  }

  // ---------------------------------------------------------------- Update
  function update(dt) {
    if (over) return;
    const u = host.u;
    clock += dt;
    if (sfxCool > 0) sfxCool -= dt;
    if (noAmmoCool > 0) noAmmoCool -= dt;
    if (emptyFlash > 0) emptyFlash -= dt;
    if (bannerT > 0) bannerT -= dt;
    if (flashT > 0) flashT -= dt;
    if (reload > 0) reload -= dt;
    if (launcherDown > 0) launcherDown -= dt;
    for (let i = 0; i < CITIES; i++) if (cityFlash[i] > 0) cityFlash[i] -= dt;
    for (let i = 0; i < CLOUDS; i++) {
      cloudX[i] += cloudV[i] * dt;
      if (cloudX[i] > host.w + u * 0.1) cloudX[i] = -u * 0.1;
    }

    // Wellensteuerung
    if (!dying) {
      if (toSpawn > 0) {
        spawnTimer -= dt;
        if (spawnTimer <= 0) {
          spawnTimer = spawnInterval() * (0.7 + host.rnd.nextFloat() * 0.6);
          const salvo = (wave >= 3 && host.rnd.nextFloat() < 0.3 + 0.02 * wave) ? 2 : 1;
          for (let k = 0; k < salvo; k++) if (toSpawn > 0) {
            spawnMeteor(host.w * (0.02 + host.rnd.nextFloat() * 0.96), host.h * 0.02, rollType(), 1);
            toSpawn--;
          }
          const prog = 1 - toSpawn / waveTotal;
          if (ufoPending && prog >= 0.35) { ufoPending = false; spawnUfo(); }
          if (podPending && prog >= 0.55) { podPending = false; spawnPod(); }
        }
      } else if (!inBreak) {
        let any = ufoOn;
        if (!any) for (let i = 0; i < MAX_M; i++) if (mOn[i]) { any = true; break; }
        if (!any) endWave();
      } else {
        waveBreak -= dt;
        if (waveBreak <= 0) { wave++; startWave(0.6); }
      }
    }

    // Schüsse
    for (let s = 0; s < MAX_S; s++) if (sOn[s]) {
      sT[s] += dt;
      if (sT[s] >= sDur[s]) {
        sOn[s] = false;
        rootKills[sRoot[s] % ROOTS] = 0;
        addExplosion(stx[s], sty[s], K_SHIELD, u * 0.095, 1.0, 0, sRoot[s]);
        if (sfxCool <= 0) { host.sfx(1); sfxCool = 0.04; }
      }
    }

    // Explosionen
    for (let e = 0; e < MAX_E; e++) if (eOn[e]) {
      eT[e] += dt;
      if (eT[e] >= eLife[e]) eOn[e] = false;
    }

    updateUfo(dt);
    updatePod(dt);

    // Meteore
    const splitY = host.h * 0.42;
    for (let i = 0; i < MAX_M; i++) if (mOn[i]) {
      if (mHitCool[i] > 0) mHitCool[i] -= dt;
      const t = mType[i];
      mBx[i] += mdx[i] * mv[i] * dt;
      my[i] += mdy[i] * mv[i] * dt;
      mSpin[i] += dt * (t === T_BOSS ? 0.8 : 4);
      if (t === T_ZIG) {
        mPh[i] += dt * 3.2;
        mx[i] = mBx[i] + Math.sin(mPh[i]) * u * 0.09 * zigEnv(mBx[i], my[i]);
      } else mx[i] = mBx[i];

      // Treffer durch Blasen / Feuerbälle
      const hit = mHitCool[i] > 0 ? -1 : blastAt(mx[i], my[i], mr[i]);
      if (hit >= 0) {
        mHp[i]--;
        if (mHp[i] <= 0) { destroyMeteor(i, eChain[hit] + 1, eRoot[hit]); continue; }
        mHitCool[i] = HIT_COOL;
        host.burst(mx[i], my[i], P_CRACK, 10);
        if (t === T_BOSS) {
          host.addScore(20);
          host.popup(mx[i], my[i] - mr[i] - u * 0.02, String(clamp(mHp[i], 0, 99)), theme.accent2);
          host.shake(0.25);
        } else host.popup(mx[i], my[i] - u * 0.03, "CRACK", P_CRACK);
        if (sfxCool <= 0) { host.sfx(5); sfxCool = 0.05; }
      }
      // Aufspaltung
      if (t === T_SPLIT && my[i] > splitY && host.rnd.nextFloat() < dt * 1.6) {
        mType[i] = T_ROCK;
        spawnMeteor(mx[i], my[i], T_ROCK, 1.1);
        if (wave >= 6) spawnMeteor(mx[i], my[i], T_ROCK, 1.15);
        host.burst(mx[i], my[i], C_M_SPLIT, 10);
      }
      // Boss wirft kleine Brocken ab
      if (t === T_BOSS && my[i] < host.h * 0.6) {
        mShed[i] -= dt;
        if (mShed[i] <= 0) {
          mShed[i] = Math.max(1.3, 3 - 0.12 * wave);
          spawnMeteor(mx[i], my[i] + mr[i] * 0.6, T_ROCK, 1.1);
          host.burst(mx[i], my[i] + mr[i] * 0.6, theme.accent2, 8);
        }
      }
      // Einschlag
      if (my[i] + (t === T_BOSS ? mr[i] * 0.6 : 0) >= groundY(mx[i])) { impact(i); continue; }
    }

    if (dying) {
      dyingT -= dt;
      if (dyingT <= 0) { over = true; host.gameOver(); }
    }
  }

  function spawnUfo() {
    const u = host.u;
    ufoOn = true;
    const fromLeft = host.rnd.nextBoolean();
    ufoX = fromLeft ? -u * 0.08 : host.w + u * 0.08;
    ufoY = host.h * (0.20 + host.rnd.nextFloat() * 0.06);
    const sp = u * (0.22 + 0.012 * wave);
    ufoV = fromLeft ? sp : -sp;
    ufoDropT = 1.0;
  }

  function updateUfo(dt) {
    if (!ufoOn) return;
    const u = host.u;
    ufoX += ufoV * dt;
    if ((ufoV > 0 && ufoX > host.w + u * 0.1) || (ufoV < 0 && ufoX < -u * 0.1)) { ufoOn = false; return; }
    ufoDropT -= dt;
    if (ufoDropT <= 0 && !dying && ufoX > u * 0.05 && ufoX < host.w - u * 0.05) {
      ufoDropT = Math.max(0.9, 1.7 - 0.06 * wave);
      spawnMeteor(ufoX, ufoY + u * 0.02, (wave >= 6 && host.rnd.nextFloat() < 0.3) ? T_FAST : T_ROCK, 1);
    }
    const e = blastAt(ufoX, ufoY, u * 0.04);
    if (e >= 0) {
      ufoOn = false;
      const pts = 150 * (eChain[e] + 1);
      host.addScore(pts);
      ammo = Math.min(99, ammo + 3);
      host.popup(ufoX, ufoY - u * 0.05, "UFO +" + pts, theme.accent);
      host.popup(ufoX, ufoY - u * 0.10, "+3 CAPSULES", theme.text);
      host.burst(ufoX, ufoY, P_UFO, 30);
      host.burst(ufoX, ufoY, C_WHITE, 12);
      addExplosion(ufoX, ufoY, K_FIRE, u * 0.09, 0.8, eChain[e] + 1, eRoot[e]);
      host.shake(0.35); host.sfx(7);
    }
  }

  function spawnPod() {
    const u = host.u;
    podOn = true;
    const fromLeft = host.rnd.nextBoolean();
    podX = fromLeft ? -u * 0.04 : host.w + u * 0.04;
    podY = host.h * (0.30 + host.rnd.nextFloat() * 0.1);
    const sp = u * 0.13;
    podV = fromLeft ? sp : -sp;
    podKind = (aliveCount() <= 3 && host.rnd.nextFloat() < 0.6) ? 1 : 0;
  }

  function updatePod(dt) {
    if (!podOn) return;
    const u = host.u;
    podX += podV * dt;
    if ((podV > 0 && podX > host.w + u * 0.06) || (podV < 0 && podX < -u * 0.06)) { podOn = false; return; }
    const y = podY + Math.sin(clock * 2.5) * u * 0.015;
    if (blastAt(podX, y, u * 0.025) >= 0) {
      podOn = false;
      host.burst(podX, y, theme.accent, 26);
      host.sfx(7);
      if (podKind === 1) {
        let best = -1, bd = 1e9;
        for (let c = 0; c < CITIES; c++) if (!cityAlive[c]) { const d = Math.abs(cityX[c] - podX); if (d < bd) { bd = d; best = c; } }
        if (best >= 0) {
          cityAlive[best] = true; cityFlash[best] = 0.8;
          host.burst(cityX[best], groundY(cityX[best]) - u * 0.03, theme.accent, 24);
          host.popup(cityX[best], groundY(cityX[best]) - u * 0.15, "CITY REBUILT", theme.accent);
          return;
        }
      }
      ammo = Math.min(99, ammo + 5);
      host.addScore(50);
      host.popup(podX, y - u * 0.04, "+5 CAPSULES", theme.accent);
    }
  }

  function zigEnv(bx, y) {
    const u = host.u;
    return Math.max(0, Math.min(1, (y - host.h * 0.02) / (u * 0.15))) * Math.max(0, Math.min(1, (groundY(bx) - y) / (u * 0.15)));
  }

  function baseValue(t) {
    return t === T_FAST ? 35 : t === T_SPLIT ? 30 : t === T_ARMOR ? 50 : t === T_ZIG ? 40 : t === T_BOSS ? 500 : 25;
  }

  function destroyMeteor(i, chain, root) {
    const u = host.u;
    mOn[i] = false;
    const t = mType[i];
    const pts = baseValue(t) * chain;
    host.addScore(pts);
    const rk = root % ROOTS;
    rootKills[rk]++;
    waveKills++;
    if (t === T_BOSS) {
      bossOn = false; bossIdx = -1;
      host.burst(mx[i], my[i], theme.accent2, 40);
      host.burst(mx[i], my[i], P_BOSS, 30);
      addExplosion(mx[i], my[i], K_FIRE, u * 0.17, 1.1, chain, root);
      host.popup(mx[i], my[i] - u * 0.06, "GIANT ROCK +" + pts, theme.accent);
      host.shake(0.8); host.sfx(4); flashT = 0.2;
      return;
    }
    host.burst(mx[i], my[i], t === T_SPLIT ? C_M_SPLIT : theme.accent2, 14);
    addExplosion(mx[i], my[i], K_FIRE, u * (0.05 + Math.min(0.03, 0.008 * chain)), 0.75, chain, root);
    if (chain >= 2) {
      host.popup(mx[i], my[i] - u * 0.03, "+" + pts + "  x" + chain, theme.accent);
      if (sfxCool <= 0) { host.sfx(7); sfxCool = 0.05; }
    } else {
      host.popup(mx[i], my[i] - u * 0.03, "+" + pts, theme.text);
      if (sfxCool <= 0) { host.sfx(2); sfxCool = 0.05; }
    }
    // Mehrfachtreffer mit einer einzigen Kapsel
    const n = rootKills[rk];
    if (n >= 3) {
      const bonus = 40 * (n - 2) * (n - 2);
      host.addScore(bonus);
      const label = n === 3 ? "TRIPLE" : n === 4 ? "QUAD" : "MEGA x" + n;
      host.popup(mx[i], my[i] - u * 0.08, label + " +" + bonus, theme.accent);
    }
  }

  function destroyCity(c, y) {
    const u = host.u;
    cityAlive[c] = false;
    cityFlash[c] = 0.6;
    addExplosion(cityX[c], y, K_GROUND, u * 0.11, 0.9, 0, 0);
    host.burst(cityX[c], y - u * 0.03, P_CITY, 34);
    host.burst(cityX[c], y - u * 0.03, theme.accent2, 20);
  }

  function impact(i) {
    const u = host.u;
    mOn[i] = false;
    const x = mx[i], y = groundY(x);
    const boss = mType[i] === T_BOSS;
    if (boss) { bossOn = false; bossIdx = -1; }
    const reach = boss ? u * 0.30 : u * 0.065;
    let hits = 0;
    for (let c = 0; c < CITIES; c++) if (cityAlive[c] && Math.abs(cityX[c] - x) < reach) {
      destroyCity(c, y); hits++;
      if (!boss) break;
    }
    if (Math.abs(x - launcherX) < (boss ? reach : u * 0.05)) {
      launcherDown = 2.5;
      const lost = Math.trunc((ammo + 1) / 2);
      ammo -= lost;
      host.burst(launcherX, launcherY - u * 0.03, P_CITY, 24);
      host.popup(launcherX, launcherY - u * 0.12, "TOWER HIT  -" + lost, theme.accent2);
      hits++;
    }
    if (boss) addExplosion(x, y, K_GROUND, u * 0.25, 1.2, 0, 0);
    if (hits > 0) {
      host.shake(boss ? 1 : 0.7); host.sfx(3); flashT = 0.25;
      if (aliveCount() === 0 && !dying) {
        dying = true; dyingT = 1.6;
        toSpawn = 0;
        host.sfx(6);
        bannerText = "PLANET LOST"; bannerSub = "WAVE " + wave; bannerT = 3;
      }
    } else {
      addExplosion(x, y, K_GROUND, u * 0.05, 0.6, 0, 0);
      host.burst(x, y, P_DIRT, 10);
      host.shake(0.2);
      if (sfxCool <= 0) { host.sfx(1); sfxCool = 0.05; }
    }
  }

  function endWave() {
    const u = host.u;
    inBreak = true;
    waveBreak = 2.6;
    sOn.fill(false);
    let alive = 0;
    const bonus = 50 + 10 * wave;
    for (let c = 0; c < CITIES; c++) if (cityAlive[c]) {
      alive++;
      host.addScore(bonus);
      host.popup(cityX[c], groundY(cityX[c]) - u * 0.1, "+" + bonus, theme.accent);
    }
    const per = 10 + 2 * wave;
    const ammoBonus = waveKills > 0 ? ammo * per : 0;
    if (ammoBonus > 0) {
      host.addScore(ammoBonus);
      host.popup(launcherX, launcherY - u * 0.14, ammo + " LEFT +" + ammoBonus, theme.accent);
    }
    ammo = 0;
    host.sfx(4);
    bannerText = "WAVE " + wave + " CLEAR";
    bannerSub = alive + " CITIES SAFE";
    bannerT = 2.4;
    // Alle drei Wellen wird eine zerstörte Stadt wieder aufgebaut
    if (wave % 3 === 0 && alive < CITIES) {
      for (let c = 0; c < CITIES; c++) if (!cityAlive[c]) {
        cityAlive[c] = true; cityFlash[c] = 0.8;
        host.burst(cityX[c], groundY(cityX[c]) - u * 0.03, theme.accent, 24);
        host.popup(cityX[c], groundY(cityX[c]) - u * 0.15, "NEW CITY", theme.accent);
        bannerSub = "A CITY IS REBUILT";
        break;
      }
    }
  }

  // ---------------------------------------------------------------- Eingabe
  function touchDown(id, x, y) {
    if (over || dying || inBreak) return;
    const u = host.u;
    if (ammo <= 0 || launcherDown > 0) {
      emptyFlash = 0.6;
      if (noAmmoCool <= 0) { host.sfx(5); noAmmoCool = 0.3; }
      return;
    }
    if (reload > 0) return;
    let s = -1;
    for (let k = 0; k < MAX_S; k++) if (!sOn[k]) { s = k; break; }
    if (s < 0) return;
    ammo--;
    reload = RELOAD;
    const tx = clamp(x, u * 0.02, host.w - u * 0.02);
    const ty = Math.max(u * 0.03, Math.min(y, groundY(tx) - u * 0.04));
    const sx = launcherX, sy = launcherY - u * 0.05;
    const dx = tx - sx, dy = ty - sy;
    const dist = Math.sqrt(dx * dx + dy * dy);
    shotCounter++;
    sOn[s] = true; sx0[s] = sx; sy0[s] = sy; stx[s] = tx; sty[s] = ty; sRoot[s] = shotCounter;
    sT[s] = 0; sDur[s] = 0.08 + dist / (u * 5.5);
    aimAngle = Math.atan2(dy, dx);
    host.sfx(0);
    if (ammo === 0) host.popup(launcherX, launcherY - u * 0.12, "EMPTY", theme.accent2);
  }

  // ---------------------------------------------------------------- Zeichnen
  function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
  function ring(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); }
  function line(ctx, x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
  function oval(ctx, l, t, r, b) { ctx.beginPath(); ctx.ellipse((l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2, 0, 0, TAU); ctx.fill(); }
  /** drawArc(oval, 180, 180, useCenter=true): obere Halbellipse */
  function dome(ctx, l, t, r, b) {
    const cx = (l + r) / 2, cy = (t + b) / 2;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.ellipse(cx, cy, (r - l) / 2, (b - t) / 2, 0, PI, TAU); ctx.closePath(); ctx.fill();
  }
  function roundRect(ctx, l, t, r, b, rad) {
    const q = Math.min(rad, (r - l) / 2, (b - t) / 2);
    ctx.beginPath();
    ctx.moveTo(l + q, t);
    ctx.arcTo(r, t, r, b, q); ctx.arcTo(r, b, l, b, q); ctx.arcTo(l, b, l, t, q); ctx.arcTo(l, t, r, t, q);
    ctx.closePath();
  }
  const a255 = (a) => clamp(Math.trunc(a), 0, 255) / 255;

  function buildGradients(ctx) {
    const h = host.h, u = host.u;
    gradCtx = ctx;
    gSky = ctx.createLinearGradient(0, 0, 0, horizon);
    gSky.addColorStop(0, css(0xFF02060F)); gSky.addColorStop(0.55, css(0xFF061A2E)); gSky.addColorStop(1, css(0xFF0E4A58));
    const outer = pR + u * 0.2;
    const inner = (pR - u * 0.01) / outer;
    gAtmo = ctx.createRadialGradient(pcx, pcy, 0, pcx, pcy, outer);
    gAtmo.addColorStop(0, css(0x9944FFD0)); gAtmo.addColorStop(inner, css(0x9944FFD0));
    gAtmo.addColorStop(inner + (1 - inner) * 0.35, css(0x3329B6FF)); gAtmo.addColorStop(1, css(0x0029B6FF));
    gOcean = ctx.createLinearGradient(0, horizon - u * 0.1, 0, h);
    gOcean.addColorStop(0, css(0xFF2A8FD8)); gOcean.addColorStop(0.45, css(0xFF0F4E8C)); gOcean.addColorStop(1, css(0xFF082A52));
    gLand = ctx.createLinearGradient(0, horizon - u * 0.06, 0, h);
    gLand.addColorStop(0, css(0xFF7EE070)); gLand.addColorStop(0.4, css(0xFF3FA84C)); gLand.addColorStop(1, css(0xFF1F5E33));
    atmoImg = null;
    if (typeof OffscreenCanvas !== "undefined") {
      atmoImg = new OffscreenCanvas(host.w, host.h);
      atmoBand(atmoImg.getContext("2d"));
    }
  }

  function render(ctx) {
    if (builtW !== host.w || builtH !== host.h) buildScene();
    if (gradCtx !== ctx) buildGradients(ctx);
    const w = host.w, h = host.h, u = host.u;
    ctx.lineCap = "round";
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = gSky;
    ctx.fillRect(0, 0, w, h);

    // Sterne
    ctx.fillStyle = C_STAR;
    for (let i = 0; i < STARS; i++) {
      const tw = 0.55 + 0.45 * Math.sin(clock * 2.2 + starP[i]);
      ctx.globalAlpha = a255(200 * tw);
      circle(ctx, starX[i], starY[i], starS[i]);
    }
    ctx.globalAlpha = 1;

    // Mond
    const moX = w * 0.12, moY = h * 0.26, moR = u * 0.055;
    ctx.fillStyle = C_MOON_GLOW;
    circle(ctx, moX, moY, moR * 1.6);
    ctx.fillStyle = C_MOON;
    circle(ctx, moX, moY, moR);
    ctx.fillStyle = C_CRATER;
    circle(ctx, moX - moR * 0.35, moY - moR * 0.2, moR * 0.22);
    circle(ctx, moX + moR * 0.3, moY + moR * 0.35, moR * 0.15);
    circle(ctx, moX + moR * 0.4, moY - moR * 0.4, moR * 0.1);

    drawAurora(ctx);

    // Atmosphäre + Planet
    drawAtmo(ctx);
    ctx.fillStyle = gOcean;
    circle(ctx, pcx, pcy, pR);
    ctx.lineWidth = u * 0.003;
    ctx.strokeStyle = C_WAVES;
    for (let k = 0; k < 14; k++) {
      const x = ((k * 0.073 + clock * 0.01 * ((k % 3) + 1)) % 1) * w;
      if (isLand(x)) continue;
      const y = groundY(x) + u * (0.03 + (k % 5) * 0.025);
      const l = u * (0.015 + 0.01 * Math.sin(clock * 2 + k));
      line(ctx, x - l, y, x + l, y);
    }
    ctx.fillStyle = gLand;
    ctx.beginPath();
    for (let j = 0; j < lands.length; j++) {
      const ld = lands[j], p = ld.pts;
      ctx.moveTo(ld.x0, h);
      for (let k = 0; k < p.length; k += 2) ctx.lineTo(p[k], p[k + 1]);
      ctx.lineTo(ld.x1, h);
      ctx.closePath();
    }
    ctx.fill();
    ctx.lineWidth = u * 0.004;
    ctx.strokeStyle = C_RIM;
    ctx.beginPath();
    for (let j = 0; j < lands.length; j++) {
      const p = lands[j].pts;
      ctx.moveTo(p[0], p[1]);
      for (let k = 2; k < p.length; k += 2) ctx.lineTo(p[k], p[k + 1]);
    }
    ctx.stroke();
    ctx.lineWidth = u * 0.006;
    ctx.strokeStyle = C_HORIZON;
    ctx.beginPath(); ctx.arc(pcx, pcy, pR + u * 0.008, 260 * DEG, 280 * DEG); ctx.stroke();

    // Bäume
    for (let i = 0; i < TREES; i++) {
      const x = treeX[i], y = groundY(x) - u * 0.008, s = treeS[i];
      ctx.fillStyle = C_TRUNK;
      ctx.fillRect(x - s * 0.15, y - s * 0.6, s * 0.3, s * 0.8);
      ctx.fillStyle = i % 3 === 0 ? C_TREE_D : C_TREE_L;
      circle(ctx, x, y - s * 1.0, s * 0.75);
      ctx.fillStyle = C_TREE_HI;
      circle(ctx, x - s * 0.2, y - s * 1.2, s * 0.3);
    }

    drawCities(ctx);
    drawLauncher(ctx);
    drawAmmo(ctx);

    // Wolken
    ctx.fillStyle = C_CLOUD;
    for (let i = 0; i < CLOUDS; i++) {
      const x = cloudX[i], y = cloudY[i], s = cloudS[i];
      oval(ctx, x - s * 1.4, y - s * 0.35, x + s * 1.4, y + s * 0.35);
      oval(ctx, x - s * 0.7, y - s * 0.6, x + s * 0.5, y + s * 0.2);
      oval(ctx, x - s * 0.1, y - s * 0.5, x + s * 0.9, y + s * 0.25);
    }

    drawPod(ctx);
    drawUfo(ctx);
    drawShots(ctx);
    drawMeteors(ctx);
    drawExplosions(ctx);

    if (flashT > 0) {
      ctx.globalAlpha = a255(flashT / 0.25 * 70);
      ctx.fillStyle = C_FLASH;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    drawHud(ctx);
    drawBanner(ctx);
  }

  /** Atmosphäre: nur der sichtbare Ringausschnitt (das Innere verdeckt der Ozean ohnehin). */
  function atmoBand(ctx) {
    const u = host.u;
    const half = Math.asin(Math.min(1, host.w * 0.6 / pR));
    ctx.fillStyle = gAtmo;
    ctx.beginPath();
    ctx.arc(pcx, pcy, pR + u * 0.2, -PI / 2 - half, -PI / 2 + half);
    ctx.arc(pcx, pcy, pR - u * 0.01, -PI / 2 + half, -PI / 2 - half, true);
    ctx.closePath();
    ctx.fill();
  }

  function drawAtmo(ctx) {
    // Unveränderlich: wenn möglich einmal vorzeichnen
    if (atmoImg) ctx.drawImage(atmoImg, 0, 0);
    else atmoBand(ctx);
  }

  function drawAurora(ctx) {
    const w = host.w, u = host.u;
    for (let band = 0; band < 3; band++) {
      const baseY = host.h * (0.30 + band * 0.07);
      const amp = u * (0.03 + band * 0.01);
      let x = 0;
      const step = w / 40;
      let first = true;
      ctx.beginPath();
      while (x <= w + step) {
        const y = baseY + amp * Math.sin(x / u * 2.1 + clock * (0.4 + band * 0.15) + band * 1.7) +
          amp * 0.5 * Math.sin(x / u * 5.3 - clock * 0.7);
        if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
        x += step;
      }
      const pulse = 0.6 + 0.4 * Math.sin(clock * 0.8 + band * 2);
      ctx.lineWidth = u * (0.035 - band * 0.007);
      ctx.strokeStyle = band === 1 ? C_AUR_V : C_AUR_G;
      ctx.globalAlpha = a255((band === 1 ? 26 : 34) * pulse);
      ctx.stroke();
      ctx.lineWidth = u * 0.004;
      ctx.strokeStyle = C_AUR_LINE;
      ctx.globalAlpha = a255(60 * pulse);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCities(ctx) {
    const u = host.u;
    for (let ci = 0; ci < CITIES; ci++) {
      const cx = cityX[ci];
      const gy = groundY(cx) - u * 0.006;
      if (cityAlive[ci]) {
        // kleine Schutzkuppel-Aura
        ctx.fillStyle = C_AURA;
        circle(ctx, cx, gy, u * 0.07);
        let x = cx - u * 0.05;
        for (let b = 0; b < BLD; b++) {
          const k = ci * BLD + b;
          const bw = bldW[k], bh = bldH[k];
          ctx.fillStyle = b % 2 === 0 ? C_BLD_A : C_BLD_B;
          ctx.fillRect(x, gy - bh, bw, bh + u * 0.01);
          ctx.fillStyle = C_ROOF;
          ctx.fillRect(x, gy - bh, bw, u * 0.004);
          // Fenster
          const bits = bldWin[k];
          let row = 0;
          let wy = gy - bh + u * 0.009;
          while (wy < gy - u * 0.006 && row < 8) {
            for (let col = 0; col < 2; col++) {
              const bit = (bits >> ((row * 2 + col) & 31)) & 1;
              if (bit === 1) {
                const dim = ((row + col + ci) % 7 === 0) && Math.sin(clock * 3 + k) > 0.6;
                ctx.fillStyle = dim ? C_WIN_DIM : C_WIN;
                const wx = x + bw * (0.18 + col * 0.45);
                ctx.fillRect(wx, wy, bw * 0.25, u * 0.005);
              }
            }
            wy += u * 0.01; row++;
          }
          x += bw + u * 0.003;
        }
        // Antennenlicht
        if (Math.sin(clock * 4 + ci) > 0) {
          ctx.fillStyle = C_BLINK;
          circle(ctx, cx - u * 0.05 + bldW[ci * BLD] * 0.5, gy - bldH[ci * BLD] - u * 0.004, u * 0.003);
        }
        if (cityFlash[ci] > 0) {
          ctx.globalAlpha = a255(cityFlash[ci] * 200);
          ctx.fillStyle = theme.accent;
          circle(ctx, cx, gy - u * 0.03, u * 0.08 * (1.4 - cityFlash[ci]));
          ctx.globalAlpha = 1;
        }
      } else {
        // Trümmer + Rauch
        ctx.fillStyle = C_RUIN;
        oval(ctx, cx - u * 0.06, gy - u * 0.015, cx + u * 0.06, gy + u * 0.012);
        ctx.fillStyle = C_RUIN2;
        ctx.fillRect(cx - u * 0.03, gy - u * 0.02, u * 0.012, u * 0.02);
        ctx.fillRect(cx + u * 0.01, gy - u * 0.014, u * 0.014, u * 0.014);
        for (let p = 0; p < 3; p++) {
          const ph = (clock * 0.35 + p / 3) % 1;
          ctx.globalAlpha = a255((1 - ph) * 90);
          ctx.fillStyle = C_SMOKE_CITY;
          circle(ctx, cx + u * 0.01 * Math.sin(ph * 6 + p), gy - u * 0.02 - ph * u * 0.09, u * (0.012 + ph * 0.02));
        }
        const ember = 0.5 + 0.5 * Math.sin(clock * 6 + ci);
        ctx.globalAlpha = a255(120 * ember);
        ctx.fillStyle = C_EMBER;
        circle(ctx, cx, gy - u * 0.006, u * 0.008);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawLauncher(ctx) {
    const u = host.u;
    const x = launcherX, y = launcherY;
    const down = launcherDown > 0;
    ctx.fillStyle = C_BASE;
    dome(ctx, x - u * 0.045, y - u * 0.035, x + u * 0.045, y + u * 0.035);
    ctx.fillStyle = C_BASE2;
    ctx.fillRect(x - u * 0.05, y - u * 0.004, u * 0.1, u * 0.014);
    ctx.save();
    ctx.translate(x, y - u * 0.03);
    ctx.rotate(aimAngle + PI / 2);
    ctx.fillStyle = down ? C_GUN_DOWN : C_GUN;
    ctx.fillRect(-u * 0.006, -u * 0.035, u * 0.012, u * 0.035);
    const ready = !down && reload <= 0 && ammo > 0 && !inBreak;
    ctx.fillStyle = ready ? theme.accent : (down || ammo <= 0) ? C_LAMP_BAD : C_LAMP_WAIT;
    circle(ctx, 0, -u * 0.036, u * (ready ? 0.009 : 0.006));
    ctx.restore();
    if (down) {
      ctx.fillStyle = C_SMOKE_GUN;
      for (let p = 0; p < 3; p++) {
        const ph = (clock * 0.8 + p / 3) % 1;
        ctx.globalAlpha = a255((1 - ph) * 110);
        circle(ctx, x + u * 0.01 * Math.sin(ph * 6 + p), y - u * 0.04 - ph * u * 0.08, u * (0.01 + ph * 0.018));
      }
      ctx.globalAlpha = 1;
      if (Math.sin(clock * 12) > 0) {
        ctx.fillStyle = C_SPARK;
        circle(ctx, x - u * 0.02, y - u * 0.02, u * 0.004);
        circle(ctx, x + u * 0.025, y - u * 0.012, u * 0.003);
      }
    }
  }

  /** Munitionsanzeige: Kapseln in einem Kästchen unter dem Turm. */
  function drawAmmo(ctx) {
    const u = host.u;
    const cx = launcherX;
    const perRow = 15;
    const gap = u * 0.019;
    const rows = ammoMax > perRow ? 2 : 1;
    const top = host.h * 0.845;
    const rowH = u * 0.042;
    const halfW = gap * perRow * 0.5 + u * 0.02;
    const warn = (ammo >= 1 && ammo <= 3) || ammo <= 0 || emptyFlash > 0;
    ctx.fillStyle = (warn && !inBreak && Math.sin(clock * 10) > 0) ? C_AMMO_WARN : C_AMMO_BG;
    roundRect(ctx, cx - halfW, top, cx + halfW, top + rows * rowH + u * 0.03, u * 0.02);
    ctx.fill();
    ctx.lineWidth = u * 0.003;
    ctx.strokeStyle = (warn && !inBreak) ? C_AMMO_EDGE_WARN : C_AMMO_EDGE;
    ctx.stroke();
    const shown = Math.min(ammo, perRow * 2);
    const cap = Math.min(Math.max(ammoMax, shown), perRow * 2);
    for (let k = 0; k < cap; k++) {
      const row = Math.trunc(k / perRow), col = k % perRow;
      const px = cx - gap * (perRow - 1) * 0.5 + col * gap;
      const py = top + u * 0.015 + row * rowH + rowH * 0.5;
      if (k < shown) {
        ctx.fillStyle = (row === 0 && col === 0 && reload > 0) ? C_LAMP_WAIT : theme.accent;
        roundRect(ctx, px - u * 0.005, py - u * 0.014, px + u * 0.005, py + u * 0.012, u * 0.005);
        ctx.fill();
        ctx.fillStyle = C_CAPTIP;
        circle(ctx, px, py - u * 0.009, u * 0.0035);
      } else {
        ctx.fillStyle = C_AMMO_EMPTY_SLOT;
        roundRect(ctx, px - u * 0.004, py - u * 0.012, px + u * 0.004, py + u * 0.01, u * 0.004);
        ctx.fill();
      }
    }
    if (ammo <= 0 && !inBreak) {
      ctx.font = fEmpty;
      ctx.textAlign = "center";
      ctx.fillStyle = C_EMPTY_TXT;
      ctx.fillText("EMPTY", cx, top + rows * rowH * 0.5 + u * 0.027);
    }
  }

  function drawPod(ctx) {
    if (!podOn) return;
    const u = host.u;
    const x = podX, y = podY + Math.sin(clock * 2.5) * u * 0.015;
    const s = u * 0.022;
    // Fallschirm-Ballon
    ctx.fillStyle = C_POD_GLOW;
    circle(ctx, x, y, s * 2.2);
    ctx.lineWidth = u * 0.002;
    ctx.strokeStyle = C_POD_LINE;
    line(ctx, x - s * 0.9, y - s * 1.6, x - s * 0.6, y - s * 0.4);
    line(ctx, x + s * 0.9, y - s * 1.6, x + s * 0.6, y - s * 0.4);
    ctx.fillStyle = podKind === 1 ? C_POD_HEART : C_POD_GREEN;
    dome(ctx, x - s * 1.3, y - s * 2.6, x + s * 1.3, y - s * 1.0);
    ctx.fillStyle = C_POD_BOX;
    roundRect(ctx, x - s * 0.7, y - s * 0.6, x + s * 0.7, y + s * 0.7, s * 0.25);
    ctx.fill();
    ctx.fillStyle = podKind === 1 ? C_POD_HEART_IN : C_POD_CROSS;
    if (podKind === 1) {
      // Herz = Stadt-Reparatur
      circle(ctx, x - s * 0.2, y - s * 0.05, s * 0.24);
      circle(ctx, x + s * 0.2, y - s * 0.05, s * 0.24);
      ctx.beginPath(); ctx.moveTo(x - s * 0.43, y); ctx.lineTo(x + s * 0.43, y); ctx.lineTo(x, y + s * 0.45); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillRect(x - s * 0.45, y - s * 0.1, s * 0.9, s * 0.3);
      ctx.fillRect(x - s * 0.15, y - s * 0.4, s * 0.3, s * 0.9);
    }
  }

  function drawUfo(ctx) {
    if (!ufoOn) return;
    const u = host.u;
    const x = ufoX, y = ufoY + Math.sin(clock * 3) * u * 0.006;
    const s = u * 0.04;
    // Zielstrahl-Schimmer
    ctx.fillStyle = C_BEAM;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, y + s * 0.2); ctx.lineTo(x + s * 0.3, y + s * 0.2);
    ctx.lineTo(x + s * 0.8, y + s * 1.6); ctx.lineTo(x - s * 0.8, y + s * 1.6); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = C_UFO_LOW;
    oval(ctx, x - s, y - s * 0.22, x + s, y + s * 0.28);
    ctx.fillStyle = C_UFO_TOP;
    oval(ctx, x - s, y - s * 0.22, x + s, y + s * 0.08);
    ctx.fillStyle = C_UFO_DOME;
    dome(ctx, x - s * 0.45, y - s * 0.6, x + s * 0.45, y + s * 0.1);
    ctx.fillStyle = C_UFO_GLINT;
    circle(ctx, x - s * 0.15, y - s * 0.38, s * 0.08);
    for (let k = 0; k < 5; k++) {
      const on = (Math.trunc(clock * 8) + k) % 5 === 0;
      ctx.fillStyle = on ? C_LAMP_ON : C_LAMP_OFF;
      circle(ctx, x + (k - 2) * s * 0.38, y + s * 0.08, s * 0.07);
    }
  }

  function drawShots(ctx) {
    const u = host.u;
    for (let s = 0; s < MAX_S; s++) if (sOn[s]) {
      const p = clamp(sT[s] / sDur[s], 0, 1);
      const x = sx0[s] + (stx[s] - sx0[s]) * p;
      const y = sy0[s] + (sty[s] - sy0[s]) * p;
      ctx.lineWidth = u * 0.006;
      ctx.strokeStyle = C_TRAIL_OUT;
      line(ctx, sx0[s], sy0[s], x, y);
      ctx.lineWidth = u * 0.0025;
      ctx.strokeStyle = C_TRAIL_IN;
      line(ctx, sx0[s], sy0[s], x, y);
      ctx.fillStyle = C_WHITE;
      circle(ctx, x, y, u * 0.006);
      const m = u * 0.012;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = u * 0.003;
      line(ctx, stx[s] - m, sty[s] - m, stx[s] + m, sty[s] + m);
      line(ctx, stx[s] - m, sty[s] + m, stx[s] + m, sty[s] - m);
    }
  }

  function drawMeteors(ctx) {
    const u = host.u;
    for (let i = 0; i < MAX_M; i++) if (mOn[i]) {
      const x = mx[i], y = my[i], r = mr[i];
      const tx = mdx[i], ty = mdy[i];
      const t = mType[i];
      const tail = t === T_FAST ? 1.6 : t === T_BOSS ? 2.2 : 1;
      const cols = t === T_FAST ? TAIL_FAST : t === T_ZIG ? TAIL_ZIG : t === T_SPLIT ? TAIL_SPLIT : TAIL_ROCK;
      if (t !== T_ZIG) {
        ctx.lineWidth = r * 2.2;
        ctx.strokeStyle = cols[0];
        line(ctx, x - tx * u * 0.16 * tail, y - ty * u * 0.16 * tail, x, y);
        ctx.lineWidth = r * 1.4;
        ctx.strokeStyle = cols[1];
        line(ctx, x - tx * u * 0.09 * tail, y - ty * u * 0.09 * tail, x, y);
        ctx.lineWidth = r * 0.7;
        ctx.strokeStyle = cols[2];
        line(ctx, x - tx * u * 0.04 * tail, y - ty * u * 0.04 * tail, x, y);
      } else {
        // Funkenspur als Punktkette entlang der Pendelbewegung
        ctx.fillStyle = C_ZIGDOT;
        for (let k = 1; k <= 6; k++) {
          const back = k * u * 0.018;
          const ph = mPh[i] - k * 0.22;
          const bx = mBx[i] - tx * back, by = y - ty * back;
          const px = bx + Math.sin(ph) * u * 0.09 * zigEnv(bx, by);
          const py = y - ty * back;
          ctx.globalAlpha = a255(200 - k * 30);
          circle(ctx, px, py, r * (1 - k * 0.12));
        }
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = t === T_FAST ? C_GLOW_FAST : t === T_ZIG ? C_GLOW_ZIG : C_GLOW_ROCK;
      circle(ctx, x, y, r * 2);
      if (t === T_ARMOR) {
        ctx.fillStyle = C_ARMOR;
        circle(ctx, x, y, r);
        ctx.lineWidth = r * 0.28;
        ctx.strokeStyle = mHp[i] >= 2 ? C_ARMOR_FULL : C_ARMOR_HURT;
        ring(ctx, x, y, r * 0.86);
        ctx.fillStyle = C_HOT;
        circle(ctx, x + tx * r * 0.35, y + ty * r * 0.35, r * 0.35);
        if (mHp[i] < 2) {
          ctx.lineWidth = u * 0.0025;
          ctx.strokeStyle = C_CRACK;
          line(ctx, x - r * 0.6, y - r * 0.5, x + r * 0.1, y + r * 0.1);
          line(ctx, x + r * 0.1, y + r * 0.1, x + r * 0.5, y - r * 0.2);
        }
      } else if (t === T_BOSS) {
        ctx.fillStyle = C_BOSS1;
        circle(ctx, x, y, r);
        ctx.fillStyle = C_BOSS2;
        circle(ctx, x - r * 0.12, y - r * 0.12, r * 0.82);
        ctx.fillStyle = C_BOSS3;
        for (let k = 0; k < 4; k++) {
          const a = mSpin[i] + k * 1.57;
          circle(ctx, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * (0.14 + 0.04 * k));
        }
        ctx.fillStyle = C_HOT;
        circle(ctx, x + tx * r * 0.55, y + ty * r * 0.55, r * 0.35);
        if (mHitCool[i] > HIT_COOL - 0.15) {
          ctx.fillStyle = C_BOSS_FLASH;
          circle(ctx, x, y, r);
        }
        // Trefferpunkte als Ring
        ctx.lineWidth = u * 0.006;
        const seg = 360 / bossHpMax;
        for (let k = 0; k < bossHpMax; k++) {
          ctx.strokeStyle = k < mHp[i] ? theme.accent2 : C_BOSS_SEG_OFF;
          const a0 = (-90 + k * seg + 4) * DEG;
          ctx.beginPath(); ctx.arc(x, y, r * 1.3, a0, a0 + (seg - 8) * DEG); ctx.stroke();
        }
      } else {
        ctx.fillStyle = t === T_SPLIT ? C_M_SPLIT : t === T_FAST ? C_M_FAST : t === T_ZIG ? C_M_ZIG : C_M_ROCK;
        circle(ctx, x, y, r);
        ctx.fillStyle = t === T_FAST ? C_CORE_FAST : t === T_ZIG ? C_CORE_ZIG : C_HOT;
        circle(ctx, x + tx * r * 0.4, y + ty * r * 0.4, r * 0.55);
        ctx.fillStyle = C_SPECK;
        circle(ctx, x + Math.sin(mSpin[i]) * r * 0.4, y + Math.cos(mSpin[i]) * r * 0.4, r * 0.25);
        if (t === T_SPLIT) {
          ctx.lineWidth = u * 0.002;
          ctx.strokeStyle = C_WHITE;
          line(ctx, x - r * 0.6, y, x + r * 0.6, y);
        }
      }
    }
  }

  function drawExplosions(ctx) {
    const u = host.u;
    for (let e = 0; e < MAX_E; e++) if (eOn[e]) {
      const r = radiusOf(e);
      if (r <= 0.5) continue;
      const p = eT[e] / eLife[e];
      const x = ex[e], y = ey[e];
      if (eKind[e] === K_SHIELD) {
        ctx.fillStyle = C_SH1;
        circle(ctx, x, y, r);
        ctx.fillStyle = C_SH2;
        circle(ctx, x, y, r * 0.7);
        ctx.lineWidth = u * 0.005;
        ctx.strokeStyle = C_SH_EDGE;
        ring(ctx, x, y, r);
        ctx.lineWidth = u * 0.0025;
        ctx.strokeStyle = C_SH_RING;
        ring(ctx, x, y, r * (0.55 + 0.3 * Math.sin(clock * 9)));
        ctx.fillStyle = C_SH_GLINT;
        circle(ctx, x - r * 0.35, y - r * 0.4, r * 0.15);
        if (p < 0.15) {
          ctx.globalAlpha = a255((0.15 - p) / 0.15 * 220);
          ctx.fillStyle = C_WHITE;
          circle(ctx, x, y, r * 0.6);
          ctx.globalAlpha = 1;
        }
      } else if (eKind[e] === K_FIRE) {
        ctx.fillStyle = C_FIRE1;
        circle(ctx, x, y, r);
        ctx.fillStyle = C_FIRE2;
        circle(ctx, x, y, r * 0.75);
        ctx.fillStyle = C_FIRE3;
        circle(ctx, x, y, r * 0.42);
      } else {
        ctx.globalAlpha = a255((1 - p) * 170);
        ctx.fillStyle = C_GR1;
        oval(ctx, x - r * 1.3, y - r, x + r * 1.3, y + r * 0.3);
        ctx.globalAlpha = a255((1 - p) * 200);
        ctx.fillStyle = C_GR2;
        circle(ctx, x, y - r * 0.2, r * 0.45);
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawHud(ctx) {
    const u = host.u;
    // Welle oben links (außerhalb der mittigen Punkteanzeige)
    ctx.font = fHud;
    ctx.textAlign = "left";
    ctx.fillStyle = C_HUD;
    const lx = host.w * 0.025, ly = host.h * 0.075;
    ctx.fillText(waveLabel, lx, ly);
    ctx.textAlign = "center";
    // Fortschritt der Welle
    if (!inBreak && waveTotal > 0) {
      const bw = u * 0.26;
      const by = ly + u * 0.025;
      ctx.fillStyle = C_HUD_BAR;
      ctx.fillRect(lx, by, bw, u * 0.008);
      ctx.fillStyle = theme.accent2;
      ctx.fillRect(lx, by, bw * (toSpawn / waveTotal), u * 0.008);
    }
  }

  function drawBanner(ctx) {
    if (bannerT <= 0) return;
    const u = host.u;
    const a = Math.min(1, bannerT / 0.4);
    const cx = host.w * 0.5, cy = host.h * 0.45;
    ctx.font = fBig;
    ctx.textAlign = "center";
    ctx.globalAlpha = a255(a * 160);
    ctx.fillStyle = C_BAN_SHADOW;
    ctx.fillText(bannerText, cx + u * 0.005, cy + u * 0.005);
    ctx.globalAlpha = a255(a * 255);
    ctx.fillStyle = C_BAN;
    ctx.fillText(bannerText, cx, cy);
    if (bannerSub.length > 0) {
      ctx.font = fSub;
      ctx.globalAlpha = a255(a * 230);
      ctx.fillStyle = C_BAN_SUB;
      ctx.fillText(bannerSub, cx, cy + u * 0.065);
    }
    ctx.globalAlpha = 1;
  }

  const game = {
    info: {
      id: 2, key: "earthlike", title: "Earth-like", inspiredBy: "Missile Command (1980)",
      howToDe: "Tippe in den Himmel: Schutzblasen zerstören Meteore – die Kapseln pro Welle sind begrenzt.",
      howToEn: "Tap the sky: shield bubbles destroy meteors – your capsules per wave are limited."
    },
    theme: theme,
    portrait: false,
    song: {
      bpm: 128, bpmMax: 172, root: 50, scale: Scales.HARM_MINOR,
      progression: [0, 5, 3, 4, 0, 5, 3, 4],
      leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12,
      drums: Drums.MARCH, bassStyle: BassStyle.OCTAVE, swing: 0, density: 0.6,
      leadOctave: 1, echo: 0.18, vibrato: 0.35, seed: 21
    },
    sfx: [
      { wave: Wave.PULSE25, f0: 900, f1: 1800, dur: 0.08, vol: 0.18 },                                   // 0 Abschuss
      { wave: Wave.NOISE, f0: 700, f1: 120, dur: 0.35, vol: 0.22, noise: 1 },                            // 1 Blase / Einschlag
      { wave: Wave.PULSE50, f0: 660, f1: 660, dur: 0.12, vol: 0.2, arp: [0, 7, 12] },                    // 2 Meteor zerstört
      { wave: Wave.NOISE, f0: 320, f1: 40, dur: 0.8, vol: 0.35, noise: 1, crush: 0.5 },                  // 3 Stadt zerstört
      { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.5, vol: 0.25, arp: [0, 4, 7, 12, 16] },             // 4 Welle geschafft / Boss
      { wave: Wave.PULSE50, f0: 160, f1: 120, dur: 0.08, vol: 0.15 },                                    // 5 leer / Panzer-Kratzer
      { wave: Wave.TRI, f0: 440, f1: 55, dur: 1.3, vol: 0.35, vibrato: 0.4 },                            // 6 Spielende
      { wave: Wave.SINE, f0: 880, f1: 1760, dur: 0.1, vol: 0.2, arp: [0, 5, 12] }                        // 7 Kette / Bonus
    ],
    host: null,
    reset: reset,
    update: update,
    render: render,
    touchDown: touchDown,
    touchMove() {},
    touchUp() {},
    intensity() { return clamp((wave - 1) / 10 + (toSpawn > 0 ? 0.05 : 0) + (bossOn ? 0.1 : 0), 0, 1); },
    debug() {
      return { wave, ammo, inBreak, launcherDown, reload, launcherX, launcherY, ufoOn, ufoX, ufoY, ufoV, podOn, podX, podY, podV,
        mOn, mx, my, mBx, mdx, mdy, mv, mTx, mType, mHitCool, cityX, cityAlive };
    }
  };
  Arcade.register(game);
})();
