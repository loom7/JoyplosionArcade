"use strict";
(function () {
  // Dark Romance – Gedächtnisspiel nach dem Prinzip von Simon (1978). Portierung von DarkRomance.kt.
  const SONG_SEED = 13, N = 4, MAX_SEQ = 256;
  const GRACE = 0, SHOW = 1, INPUT = 2, WIN = 3, FAIL = 4;
  const PETALS = 18, BATS = 3, TAU = Math.PI * 2, RAD = Math.PI / 180;

  // --- Farbhilfen (ARGB wie im Original, CSS-Texte vorab berechnet) ----------
  const argb = (a, r, g, b) => ((a << 24) | (r << 16) | (g << 8) | b) >>> 0;
  const clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;
  function css(c) {
    const a = c >>> 24, r = (c >>> 16) & 255, g = (c >>> 8) & 255, b = c & 255;
    return a === 255 ? "#" + (c & 0xFFFFFF).toString(16).padStart(6, "0") : "rgba(" + r + "," + g + "," + b + "," + (a / 255).toFixed(4) + ")";
  }
  const withAlpha = (col, a) => ((col & 0x00FFFFFF) | (clamp(a, 0, 255) << 24)) >>> 0;
  function mix(a, b, t) {
    const k = clamp(t, 0, 1);
    const ch = (s) => { const x = (a >>> s) & 255, y = (b >>> s) & 255; return Math.trunc(x + (y - x) * k); };
    return argb(ch(24), ch(16), ch(8), ch(0));
  }
  // Tabelle mit 256 Stufen für einen Verlauf über 0..1
  const lut = (fn) => { const a = new Array(256); for (let i = 0; i < 256; i++) a[i] = css(fn(i / 255)); return a; };
  const li = (v) => v <= 0 ? 0 : v >= 1 ? 255 : (v * 255 + 0.5) | 0;
  const alphaLut = (col) => { const a = new Array(256); for (let i = 0; i < 256; i++) a[i] = css(withAlpha(col, i)); return a; };

  const ROSE = [0xFFD0102E, 0xFF9B4DCA, 0xFFE8B730, 0xFFEDE6F7];
  const WITHERED = 0xFF4A4448;
  const GOLD = 0xFFD4AF37, GOLD_DARK = 0xFF8C6A2A, STONE = 0xFF241419, WAX = 0xFFE8DCC4, LEAF = 0xFF1F3B22, BORDEAUX = 0xFF2B0711;
  const BLACK = 0xFF000000, WHITE = 0xFFFFFFFF, ACCENT2 = 0xFFC0142F;

  const ROSE_CSS = ROSE.map(css), GOLD_CSS = css(GOLD), GOLD_DARK_CSS = css(GOLD_DARK), STONE_CSS = css(STONE),
    BORDEAUX_CSS = css(BORDEAUX), ACCENT2_CSS = css(ACCENT2);
  const INNER_LINE = css(withAlpha(GOLD_DARK, 150));
  // je Rosenfarbe (Index 4 = verwelkt)
  const BASES = ROSE.concat([WITHERED]).map((base) => ({
    glass: lut((l) => withAlpha(mix(0xFF0C0408, base, 0.10 + 0.42 * l), 235)),
    outer: lut((l) => mix(mix(BLACK, base, 0.42 + 0.5 * l), WHITE, 0.18 * l)),
    mid: lut((l) => mix(mix(BLACK, base, 0.55 + 0.45 * l), WHITE, 0.28 * l)),
    inner: lut((l) => mix(mix(BLACK, base, 0.36 + 0.5 * l), WHITE, 0.12 * l)),
    bud: lut((l) => mix(BLACK, base, 0.3 + 0.45 * l))
  }));
  const FRAME = lut((l) => mix(GOLD_DARK, GOLD, l));
  const WAX_LUT = lut((l) => mix(WAX, 0xFFFFF4DE, l * 0.6));
  const LEAF_LUT = lut((l) => mix(LEAF, 0xFF3C6E40, l * 0.5));
  const TIMER_LINE = lut((f) => mix(ACCENT2, GOLD, f));
  const SHIMMER = alphaLut(0xFFB8B4D8), FLAME_GLOW = alphaLut(0xFFFF9A2E), GLOSS = alphaLut(WHITE),
    CUE = alphaLut(GOLD), FAILFLASH = alphaLut(0xFF6A0010);

  // --- Zustand -----------------------------------------------------------
  const seq = new Int32Array(MAX_SEQ);
  let len = 0, round = 1, state = GRACE, timer = 0, showIdx = 0, showOn = false, inputIdx = 0, idle = 0, idleLimit = 4;
  let failCol = -1, correctCol = -1, done = false, intens = 0, winT = 0, failFlash = 0, turnCue = 0, showLit = -1;
  const lit = new Float32Array(N), flash = new Float32Array(N);

  // --- Geometrie ----------------------------------------------------------
  let playW = 0, colW = 0, hw = 0, roseY = 0, roseR = 0, archBottom = 0, candleTop = 0, sizeW = -1, sizeH = -1, laceR = 0, laceCount = 0;
  let spring = 0, apex = 0;
  const cx = new Float32Array(N);
  const petX = new Float32Array(PETALS), petY = new Float32Array(PETALS), petVy = new Float32Array(PETALS),
    petRot = new Float32Array(PETALS), petSpin = new Float32Array(PETALS), petPh = new Float32Array(PETALS);
  const batX = new Float32Array(BATS), batY = new Float32Array(BATS), batV = new Float32Array(BATS);

  // Verläufe (einmal je Kontext/Größe angelegt)
  let gradCtx = null, bgGrad = null, moonGrad = null, vigGrad = null;
  const glow = new Array(N);

  function buildGeometry(host) {
    sizeW = host.w; sizeH = host.h; gradCtx = null;
    const u = host.u;
    playW = host.w;
    colW = playW / N;
    hw = Math.min(colW * 0.42, u * 0.21);
    roseY = u * 0.465;
    roseR = Math.min(u * 0.135, hw * 0.68);
    archBottom = u * 0.875;
    candleTop = u * 0.715;
    spring = u * 0.37;
    apex = u * 0.16;
    for (let i = 0; i < N; i++) cx[i] = colW * (i + 0.5);
    laceR = u * 0.026;
    laceCount = Math.trunc(host.w / (laceR * 2)) + 2;
  }

  function buildGradients(ctx, host) {
    gradCtx = ctx;
    const u = host.u;
    for (let i = 0; i < N; i++) {
      const g = ctx.createRadialGradient(cx[i], roseY, 0, cx[i], roseY, u * 0.42);
      g.addColorStop(0, css(withAlpha(ROSE[i], 200)));
      g.addColorStop(0.45, css(withAlpha(ROSE[i], 70)));
      g.addColorStop(1, css(withAlpha(ROSE[i], 0)));
      glow[i] = g;
    }
    bgGrad = ctx.createLinearGradient(0, 0, 0, host.h);
    bgGrad.addColorStop(0, "#1c0712"); bgGrad.addColorStop(0.55, "#12050c"); bgGrad.addColorStop(1, "#070205");
    moonGrad = ctx.createRadialGradient(u * 0.1, u * 0.085, 0, u * 0.1, u * 0.085, u * 0.3);
    moonGrad.addColorStop(0, css(0x55B8B4D8)); moonGrad.addColorStop(0.35, css(0x18B8B4D8)); moonGrad.addColorStop(1, "rgba(184,180,216,0)");
    vigGrad = ctx.createRadialGradient(host.w * 0.5, host.h * 0.5, 0, host.w * 0.5, host.h * 0.5, host.w * 0.62);
    vigGrad.addColorStop(0, "rgba(0,0,0,0)"); vigGrad.addColorStop(0.6, "rgba(0,0,0,0)"); vigGrad.addColorStop(1, css(0xC0000000));
  }

  const stepPeriod = () => Math.max(0.22, 0.62 * Math.pow(0.935, round - 1));

  function startShow() {
    state = SHOW; showIdx = 0; showOn = false; showLit = -1;
    timer = 0.35;
  }

  function fail(host, wrong) {
    state = FAIL; timer = 1.6;
    failCol = wrong;
    correctCol = seq[inputIdx];
    failFlash = 1;
    host.shake(0.7);
    if (wrong >= 0) {
      host.sfx(5);
      host.burst(cx[wrong], roseY, "#3a3a3a", 30);
    } else {
      host.sfx(7);
    }
  }

  function roundComplete(host) {
    const u = host.u;
    host.addScore(len);
    host.popup(playW * 0.5, u * 0.28, "+" + len, GOLD_CSS);
    host.sfx(4);
    for (let i = 0; i < N; i++) host.burst(cx[i], roseY, i % 2 === 0 ? GOLD_CSS : ROSE_CSS[i], 8);
    if (round % 5 === 0) {
      host.sfx(6); host.shake(0.25);
      host.burst(playW * 0.5, u * 0.5, GOLD_CSS, 40);
    }
    winT = 1;
    round++;
    if (len < MAX_SEQ) seq[len++] = host.rnd.nextInt(N);
    state = WIN; timer = 0.95;
  }

  // --- Zeichnen ------------------------------------------------------------
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }
  function oval(c, l, t, r, b) { c.beginPath(); c.ellipse((l + r) * 0.5, (t + b) * 0.5, (r - l) * 0.5, (b - t) * 0.5, 0, 0, TAU); }
  function line(c, x0, y0, x1, y1) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }
  function rotateAt(c, deg, x, y) { c.translate(x, y); c.rotate(deg * RAD); c.translate(-x, -y); }

  function archPath(c, x, half, sp, ap, bottom) {
    c.beginPath();
    c.moveTo(x - half, bottom);
    c.lineTo(x - half, sp);
    c.bezierCurveTo(x - half, sp - (sp - ap) * 0.6, x - half * 0.35, ap + (sp - ap) * 0.12, x, ap);
    c.bezierCurveTo(x + half * 0.35, ap + (sp - ap) * 0.12, x + half, sp - (sp - ap) * 0.6, x + half, sp);
    c.lineTo(x + half, bottom);
    c.closePath();
  }

  function flamePath(c) {
    c.beginPath();
    c.moveTo(0, -1);
    c.bezierCurveTo(0.35, -0.55, 0.6, -0.1, 0, 0.08);
    c.bezierCurveTo(-0.6, -0.1, -0.35, -0.55, 0, -1);
    c.closePath();
  }

  function lacePath(c, u) {
    c.beginPath();
    c.moveTo(0, 0);
    for (let k = 0; k < laceCount; k++) c.arc(k * laceR * 2 + laceR, 0, laceR, Math.PI, 0, true);
    c.lineTo(laceCount * laceR * 2, -u * 0.01);
    c.lineTo(0, -u * 0.01);
    c.closePath();
  }

  function drawLaceHoles(c, y0) {
    c.fillStyle = "#12060a";
    const r = laceR * 0.22;
    for (let k = 0; k < laceCount; k++) {
      circle(c, k * laceR * 2 + laceR, y0 + laceR * 0.45, r);
      c.fill();
    }
  }

  function drawWindow(c, host, i, t) {
    const u = host.u;
    const l = lit[i], q = li(l);
    const x = cx[i];
    const withered = state === FAIL && i === failCol;
    const pal = BASES[withered ? 4 : i];
    const innerHalf = hw - u * 0.024, innerSpring = spring + u * 0.01, innerApex = apex + u * 0.035, innerBottom = archBottom - u * 0.012;

    // Glas
    c.fillStyle = pal.glass[q];
    archPath(c, x, hw, spring, apex, archBottom); c.fill();
    // Mondlicht-Schimmer im Glas
    c.fillStyle = SHIMMER[14 + Math.trunc(8 * Math.sin(t * 0.8 + i))];
    archPath(c, x, innerHalf, innerSpring, innerApex, innerBottom); c.fill();

    // Maßwerk
    archPath(c, x, hw, spring, apex, archBottom);
    c.strokeStyle = STONE_CSS; c.lineWidth = u * 0.03; c.stroke();
    c.strokeStyle = FRAME[q]; c.lineWidth = u * 0.009; c.stroke();
    c.strokeStyle = INNER_LINE; c.lineWidth = u * 0.004;
    archPath(c, x, innerHalf, innerSpring, innerApex, innerBottom); c.stroke();
    const rosetteY = u * 0.255;
    circle(c, x, rosetteY, u * 0.03); c.stroke();
    for (let k = 0; k < 4; k++) {
      const ox = k === 0 ? -1 : k === 1 ? 1 : 0;
      const oy = k === 2 ? -1 : k === 3 ? 1 : 0;
      circle(c, x + ox * u * 0.014, rosetteY + oy * u * 0.014, u * 0.013); c.stroke();
    }

    // Rose
    const sway = Math.sin(t * 0.9 + i * 1.7) * 4 + (withered ? 18 : 0);
    drawRose(c, host, x, roseY + (withered ? u * 0.02 : 0), roseR * (1 + 0.07 * l) * (withered ? 0.85 : 1), pal, l, sway);

    // Kerze
    const cw = u * 0.022;
    c.fillStyle = WAX_LUT[q];
    c.fillRect(x - cw, candleTop, cw * 2, archBottom - u * 0.004 - candleTop);
    c.fillStyle = "#cfc0a6";
    circle(c, x - cw * 0.55, candleTop + u * 0.018, cw * 0.42); c.fill();
    oval(c, x - cw * 0.95, candleTop, x - cw * 0.15, candleTop + u * 0.045); c.fill();
    c.strokeStyle = "#2a1a12"; c.lineWidth = u * 0.004;
    line(c, x, candleTop, x, candleTop - u * 0.012);
    if (!withered) {
      const fl = 1 + 0.08 * Math.sin(t * 13 + i * 2.1) + 0.05 * Math.sin(t * 23 + i);
      const fh = u * 0.045 * (1 + l * 0.9) * fl;
      const fw = u * 0.016 * (1 + l * 0.45);
      const fy = candleTop - u * 0.008;
      c.fillStyle = FLAME_GLOW[clamp(40 + Math.trunc(l * 70), 0, 255)];
      circle(c, x, fy - fh * 0.45, fh * 0.9); c.fill();
      c.save(); c.translate(x, fy); c.scale(fw, fh);
      c.fillStyle = "#ff8a1e";
      flamePath(c); c.fill();
      c.scale(0.55, 0.6);
      c.fillStyle = "#fff3c0";
      flamePath(c); c.fill();
      c.restore();
    } else {
      // Rauchfaden
      c.strokeStyle = "rgba(144,144,144,0.3765)"; c.lineWidth = u * 0.003;
      const sy = candleTop - u * 0.012;
      line(c, x, sy, x + Math.sin(t * 3) * u * 0.01, sy - u * 0.04);
    }
  }

  function drawRose(c, host, x, y, r, pal, l, sway) {
    const u = host.u, q = li(l);
    // Blätter
    c.fillStyle = LEAF_LUT[q];
    for (let k = 0; k < 2; k++) {
      c.save();
      rotateAt(c, sway + (k === 0 ? 140 : 220), x, y);
      oval(c, x + r * 0.55, y - r * 0.2, x + r * 1.35, y + r * 0.2); c.fill();
      c.restore();
    }
    c.lineWidth = u * 0.0035;
    c.strokeStyle = "rgba(0,0,0,0.3137)";
    // äußere Blätter
    c.fillStyle = pal.outer[q];
    for (let j = 0; j < 6; j++) {
      c.save(); rotateAt(c, sway + j * 60, x, y);
      oval(c, x - r * 0.4, y - r * 0.95, x + r * 0.4, y - r * 0.25); c.fill(); c.stroke();
      c.restore();
    }
    // mittlere
    c.fillStyle = pal.mid[q];
    for (let j = 0; j < 5; j++) {
      c.save(); rotateAt(c, sway * 1.4 + 30 + j * 72, x, y);
      oval(c, x - r * 0.3, y - r * 0.62, x + r * 0.3, y - r * 0.1); c.fill(); c.stroke();
      c.restore();
    }
    // innere
    c.fillStyle = pal.inner[q];
    for (let j = 0; j < 4; j++) {
      c.save(); rotateAt(c, sway * 2 + 15 + j * 90, x, y);
      oval(c, x - r * 0.2, y - r * 0.36, x + r * 0.2, y - r * 0.02); c.fill(); c.stroke();
      c.restore();
    }
    // Knospe mit Spirale
    c.fillStyle = pal.bud[q];
    circle(c, x, y, r * 0.16); c.fill();
    c.strokeStyle = "rgba(0,0,0,0.4392)";
    let a = sway * 3;
    c.beginPath(); c.arc(x, y, r * 0.12, a * RAD, (a + 250) * RAD); c.stroke();
    a = sway * 3 + 180;
    c.beginPath(); c.arc(x, y, r * 0.06, a * RAD, (a + 220) * RAD); c.stroke();
    // Glanzpunkt
    if (l > 0.05) {
      c.fillStyle = GLOSS[clamp(Math.trunc(l * 120), 0, 255)];
      circle(c, x - r * 0.25, y - r * 0.35, r * 0.07); c.fill();
    }
  }

  function drawBat(c, x, y, s, flap) {
    const wy = -flap * s * 0.45;
    c.beginPath();
    c.moveTo(x, y - s * 0.12);
    c.lineTo(x - s * 0.35, y + wy - s * 0.12);
    c.lineTo(x - s, y + wy);
    c.lineTo(x - s * 0.72, y + wy * 0.4 + s * 0.1);
    c.lineTo(x - s * 0.45, y + wy * 0.2 + s * 0.05);
    c.lineTo(x - s * 0.2, y + s * 0.18);
    c.lineTo(x, y + s * 0.12);
    c.lineTo(x + s * 0.2, y + s * 0.18);
    c.lineTo(x + s * 0.45, y + wy * 0.2 + s * 0.05);
    c.lineTo(x + s * 0.72, y + wy * 0.4 + s * 0.1);
    c.lineTo(x + s, y + wy);
    c.lineTo(x + s * 0.35, y + wy - s * 0.12);
    c.closePath();
    c.fill();
    circle(c, x, y - s * 0.05, s * 0.13);
    c.fill();
  }

  // Perlenreihe auf dem Altartuch: Länge der Folge und Fortschritt.
  function drawProgress(c, host) {
    const u = host.u;
    const y = u * 0.95;
    const n = Math.min(len, 60);
    const spacing = Math.min(u * 0.04, playW * 0.8 / Math.max(1, n));
    const r = Math.min(u * 0.012, spacing * 0.36);
    const x0 = playW * 0.5 - spacing * (n - 1) * 0.5;
    if (turnCue > 0) {
      c.fillStyle = CUE[clamp(Math.trunc(turnCue * 90), 0, 255)];
      const l = x0 - u * 0.03, rt = x0 + spacing * (n - 1) + u * 0.03, h = u * 0.025;
      c.beginPath();
      c.moveTo(l + h, y - h);
      c.arcTo(rt, y - h, rt, y + h, h);
      c.arcTo(rt, y + h, l, y + h, h);
      c.arcTo(l, y + h, l, y - h, h);
      c.arcTo(l, y - h, rt, y - h, h);
      c.closePath(); c.fill();
    }
    for (let k = 0; k < n; k++) {
      let filled = false;
      if (state === SHOW) filled = k < showIdx || (k === showIdx && showOn);
      else if (state === INPUT || state === FAIL) filled = k < inputIdx;
      else if (state === WIN) filled = true;
      c.fillStyle = state === FAIL && k === inputIdx ? ACCENT2_CSS
        : filled && state === SHOW ? "#cfc8e0"
          : filled ? GOLD_CSS : "rgba(212,175,55,0.251)";
      circle(c, x0 + k * spacing, y, r); c.fill();
    }
    if (state === INPUT) {
      const f = clamp(idle / idleLimit, 0, 1);
      const half = playW * 0.18 * f;
      c.strokeStyle = TIMER_LINE[li(f)]; c.lineWidth = u * 0.005;
      line(c, playW * 0.5 - half, y + u * 0.03, playW * 0.5 + half, y + u * 0.03);
    }
  }

  const game = {
    info: {
      id: 4, key: "darkromance", title: "Dark Romance", inspiredBy: "Simon (1978)",
      howToDe: "Merke dir die Folge der leuchtenden Rosen und tippe sie nach.",
      howToEn: "Remember the order of the glowing roses and tap them back."
    },
    theme: { bg: "#12060a", panel: css(0xCC2A0A14), text: "#f3e6d0", accent: "#d4af37", accent2: "#c0142f", font: "italic bold serif" },
    portrait: false,
    song: {
      bpm: 84, bpmMax: 120, root: 57, scale: Scales.HARM_MINOR,
      progression: [0, 3, 4, 0, 5, 3, 4, 0],
      leadWave: Wave.TRI, bassWave: Wave.SINE, arpWave: Wave.SINE,
      drums: Drums.WALTZ, bassStyle: BassStyle.OOMPAH,
      swing: 0, density: 0.4, leadOctave: 1, echo: 0.35, vibrato: 0.8, seed: SONG_SEED,
      ambient: true   // keine Musik: nur leiser Klangteppich, damit man die Tonfolge der Rosen hört
    },
    sfx: [
      { wave: Wave.TRI, f0: 220.00, f1: 220.00, dur: 0.42, vol: 0.34, vibrato: 0.35 },   // 0 rote Rose (A3)
      { wave: Wave.TRI, f0: 261.63, f1: 261.63, dur: 0.42, vol: 0.33, vibrato: 0.35 },   // 1 violette Rose (C4)
      { wave: Wave.TRI, f0: 329.63, f1: 329.63, dur: 0.42, vol: 0.32, vibrato: 0.35 },   // 2 goldene Rose (E4)
      { wave: Wave.TRI, f0: 440.00, f1: 440.00, dur: 0.42, vol: 0.30, vibrato: 0.35 },   // 3 weiße Rose (A4)
      { wave: Wave.SINE, f0: 440, f1: 440, dur: 0.45, vol: 0.24, arp: [0, 3, 7, 12, 15] },      // 4 Runde geschafft
      { wave: Wave.SAW, f0: 130, f1: 62, dur: 0.7, vol: 0.30, noise: 0.15, crush: 0.35 },       // 5 Fehler
      { wave: Wave.SINE, f0: 880, f1: 880, dur: 0.9, vol: 0.22, arp: [0, 7, 12, 19, 24], vibrato: 0.4 }, // 6 Meilenstein-Glocke
      { wave: Wave.TRI, f0: 330, f1: 110, dur: 1.1, vol: 0.26, arp: [12, 8, 5, 3, 0, -1], vibrato: 0.5 } // 7 Zeit abgelaufen / verwelkt
    ],
    host: null,

    reset() {
      const host = this.host;
      if (host.w !== sizeW || host.h !== sizeH) buildGeometry(host);
      len = 0; round = 1;
      seq[len++] = host.rnd.nextInt(N);
      state = GRACE; timer = 1.4;
      showIdx = 0; showOn = false; inputIdx = 0; idle = 0; idleLimit = 4;
      failCol = -1; correctCol = -1; done = false;
      intens = 0; winT = 0; failFlash = 0; turnCue = 0; showLit = -1;
      lit.fill(0); flash.fill(0);
      const u = host.u;
      for (let i = 0; i < PETALS; i++) {
        petX[i] = host.rnd.nextFloat() * playW;
        petY[i] = host.rnd.nextFloat() * host.h;
        petVy[i] = u * (0.035 + host.rnd.nextFloat() * 0.04);
        petRot[i] = host.rnd.nextFloat() * 360;
        petSpin[i] = (host.rnd.nextFloat() - 0.5) * 120;
        petPh[i] = host.rnd.nextFloat() * 6.28;
      }
      for (let i = 0; i < BATS; i++) {
        batX[i] = host.rnd.nextFloat() * host.w;
        batY[i] = u * (0.05 + 0.06 * host.rnd.nextFloat());
        batV[i] = u * (0.05 + 0.05 * host.rnd.nextFloat());
      }
    },

    update(dt) {
      if (done) return;
      const host = this.host, u = host.u, t = host.time;

      // Deko: Blütenblätter und Fledermäuse
      for (let i = 0; i < PETALS; i++) {
        petY[i] += petVy[i] * dt * (1 + winT * 2);
        petX[i] += Math.sin(t * 1.3 + petPh[i]) * u * 0.03 * dt;
        petRot[i] += petSpin[i] * dt;
        if (petY[i] > host.h + u * 0.03) {
          petY[i] = -u * 0.03; petX[i] = host.rnd.nextFloat() * playW;
        }
      }
      for (let i = 0; i < BATS; i++) {
        batX[i] += batV[i] * dt;
        if (batX[i] > host.w + u * 0.1) { batX[i] = -u * 0.1; batY[i] = u * (0.04 + 0.07 * host.rnd.nextFloat()); }
      }

      for (let i = 0; i < N; i++) if (flash[i] > 0) flash[i] -= dt;
      winT = Math.max(0, winT - dt * 1.4);
      failFlash = Math.max(0, failFlash - dt * 1.5);
      turnCue = Math.max(0, turnCue - dt * 1.6);

      switch (state) {
        case GRACE:
          timer -= dt;
          if (timer <= 0) startShow();
          break;
        case SHOW:
          timer -= dt;
          if (timer <= 0) {
            const period = stepPeriod();
            if (!showOn) {
              if (showIdx >= len) {
                state = INPUT; inputIdx = 0;
                idleLimit = Math.max(2.3, 4.6 - round * 0.1); idle = idleLimit;
                turnCue = 1; showLit = -1;
              } else {
                showLit = seq[showIdx]; host.sfx(showLit);
                showOn = true; timer = period * 0.66;
              }
            } else {
              showOn = false; showLit = -1; showIdx++;
              timer = period * 0.34;
            }
          }
          break;
        case INPUT:
          idle -= dt;
          if (idle <= 0) fail(host, -1);
          break;
        case WIN:
          timer -= dt;
          if (timer <= 0) startShow();
          break;
        case FAIL:
          timer -= dt;
          if (timer <= 0) { done = true; host.gameOver(); return; }
          break;
      }

      // Leuchtstärken glätten
      for (let i = 0; i < N; i++) {
        let target = (i === showLit || flash[i] > 0) ? 1 : 0;
        if (winT > 0) target = Math.max(target, winT * 0.6);
        if (state === FAIL && i === correctCol) target = (Math.trunc(timer * 7) & 1) === 0 ? 1 : 0.1;
        const k = target > lit[i] ? 30 : 9;
        lit[i] += (target - lit[i]) * Math.min(1, dt * k);
      }

      let it = clamp((round - 1) / 16, 0, 1);
      if (state === INPUT) it *= 0.35;
      intens += (it - intens) * Math.min(1, dt * 1.2);
    },

    touchDown(id, x, y) {
      const host = this.host;
      if (done || state !== INPUT) return;
      if (y < host.h * 0.1) return;
      const col = clamp(Math.trunc(x / colW), 0, N - 1);
      flash[col] = 0.22;
      host.sfx(col);
      if (col === seq[inputIdx]) {
        inputIdx++;
        host.addScore(1);
        host.burst(cx[col], roseY, ROSE_CSS[col], 10);
        idle = idleLimit;
        if (inputIdx >= len) roundComplete(host);
      } else {
        fail(host, col);
      }
    },
    touchMove() {},
    touchUp() {},

    intensity() { return clamp(intens, 0, 1); },

    render(c) {
      const host = this.host;
      if (host.w !== sizeW || host.h !== sizeH) buildGeometry(host);
      if (gradCtx !== c) buildGradients(c, host);
      const u = host.u, t = host.time, W = host.w, H = host.h;
      c.lineCap = "round"; c.lineJoin = "miter"; c.miterLimit = 4;
      c.fillStyle = bgGrad; c.fillRect(0, 0, W, H);

      // Mond mit Schein
      c.fillStyle = moonGrad; circle(c, u * 0.1, u * 0.085, u * 0.3); c.fill();
      c.fillStyle = "#e4e0f0"; circle(c, u * 0.1, u * 0.085, u * 0.048); c.fill();
      c.fillStyle = "rgba(96,88,120,0.1882)";
      circle(c, u * 0.088, u * 0.075, u * 0.011); c.fill();
      circle(c, u * 0.115, u * 0.098, u * 0.008); c.fill();
      circle(c, u * 0.108, u * 0.068, u * 0.006); c.fill();

      // Fledermäuse
      c.fillStyle = "#060206";
      for (let i = 0; i < BATS; i++) drawBat(c, batX[i], batY[i] + Math.sin(t * 1.7 + i * 2) * u * 0.01, u * 0.028, Math.sin(t * 11 + i * 1.3));

      // Blütenblätter im Hintergrund
      for (let i = 0; i < PETALS; i++) {
        c.fillStyle = i % 3 === 0 ? "rgba(160,18,42,0.5647)" : "rgba(90,10,26,0.4392)";
        c.save();
        rotateAt(c, petRot[i], petX[i], petY[i]);
        oval(c, petX[i] - u * 0.012, petY[i] - u * 0.007, petX[i] + u * 0.012, petY[i] + u * 0.007); c.fill();
        c.restore();
      }

      // Altartuch
      c.fillStyle = BORDEAUX_CSS;
      c.fillRect(0, archBottom, W, H - archBottom);
      c.strokeStyle = GOLD_DARK_CSS; c.lineWidth = u * 0.006;
      line(c, 0, archBottom, W, archBottom);

      // Lichtschein hinter den Fenstern
      for (let i = 0; i < N; i++) {
        const l = lit[i];
        if (l > 0.02) {
          c.save();
          c.globalAlpha *= clamp(Math.trunc(l * 255), 0, 255) / 255;
          c.fillStyle = glow[i];
          circle(c, cx[i], roseY, u * 0.42); c.fill();
          c.restore();
        }
      }

      for (let i = 0; i < N; i++) drawWindow(c, host, i, t);

      // Spitzenbordüren
      c.fillStyle = "rgba(212,175,55,0.3137)";
      lacePath(c, u); c.fill();
      drawLaceHoles(c, 0);
      c.save();
      c.translate(0, archBottom + u * 0.006);
      c.fillStyle = "rgba(212,175,55,0.2745)";
      lacePath(c, u); c.fill();
      drawLaceHoles(c, 0);
      c.restore();

      drawProgress(c, host);

      c.fillStyle = vigGrad; c.fillRect(0, 0, W, H);

      if (failFlash > 0) {
        c.fillStyle = FAILFLASH[clamp(Math.trunc(failFlash * 110), 0, 255)];
        c.fillRect(0, 0, W, H);
      }
    },

    // Nur für Test-Bots
    debug() { return { state, seq, len, round, inputIdx, showIdx, cx, roseY, idle }; }
  };
  Arcade.register(game);
})();
