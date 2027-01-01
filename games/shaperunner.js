"use strict";
// Shape Runner (Neon Metal) – Läufer durch vier Stadtviertel. Jede Form hat ihr eigenes Verhalten, und der Läufer nimmt selbst Formen an:
// Kugel (Tippen wechselt zwischen Boden und Decke), Dreieck (Halten steigt), Stern (zerschmettert alles, Lohn für den besiegten Riesen).
// Aufbau: teil1 Regeln und Strecke, teil2 Zeichnen und Töne. Bewegung und Kollision sind reine Funktionen von (Spieler, Weg, Zeit) – Testspieler können vorausrechnen.
(function () {
  const PI = Math.PI, TAU = PI * 2, W = 1600, H = 720, U = 720, GY = 576, PX = 352, PS = 79;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, fl = Math.floor, smooth = k => k * k * (3 - 2 * k);
  const hash = (a, b) => { const s = Math.sin(a * 127.1 + (b || 0) * 311.7) * 43758.5453; return s - fl(s); };
  let host = null; const R0 = () => host.rnd.nextFloat(), R1 = () => R0() * 2 - 1, RI = n => host.rnd.nextInt(n);

  // ---------- Formen: Aussehen = Verhalten ----------
  const KREIS = 0, DREI = 1, QUAD = 2, RAUTE = 3, FUENF = 4, SECHS = 5, SAEGE = 6, LASER = 7;
  const FARBE = ["#05d9e8", "#ff2a6d", "#f9f002", "#ff4df0", "#39ff14", "#ff8c11", "#b98cff", "#ff3b3b"], HIT = [0.9, 0.6, 1, 0.72, 0.82, 0.82, 0.9, 1];
  const FEST = 0, ROLLT = 1, SCHWEBT = 2, PENDELT = 3, HUEPFT = 4, GLEITET = 5, FAELLT = 6;
  // ---------- Gestalten des Läufers ----------
  const LAEUFER = 0, KUGEL = 1, GLEITER = 2, STERN = 3, GFARBE = ["#05d9e8", "#05d9e8", "#ff2a6d", "#ffd23c"];
  const GR = 3.4 * U, V1 = 1.40 * U, V2 = 1.15 * U, DECKE = 202, DACH = 70, BALL = 34;

  const neuP = () => ({ f: LAEUFER, y: GY, vy: 0, boden: true, sp: 1, g: 1, coy: 0, puf: 0, hold: false, pad: false, ev: 0 });
  const P = neuP(), segs = [], obs = [], pads = [], lichter = [], ereig = [], zonen = [];
  const boss = { on: false, kind: 0, hp: 0, max: 1, x: 0, y: 0, t: 0, puls: 0, tot: 0, weg: 0, n: 0 };
  let d = 0, t = 0, clock = 0, lebt = true, schild = false, inv = 0, sternT = 0, sternK = 0, endeT = 0, kapitel = 0, viertel = 0, vAlt = 0, grenze = -1e9, gx = 0, plan = [], akt = null, rest = 0, zuletzt = -1, beutel = [], runPhase = 0, squash = 0, kette = 0, ketteT = 0, spurT = 0, dreh = 0, lastRoll = 0;
  const gesehen = [0, 0, 0, 0], stat = { lichter: 0, formen: 0, boss: 0, weg: "" };

  // ---------- Tempo ----------
  const TV = [0.82, 1.0, 32, 0.013, 44];
  const tempoV = T => TV[0] * U * (1 + TV[1] * (1 - Math.exp(-T / TV[2])) + TV[3] * T);

  // ---------- Lage der Dinge zu (Weg D, Zeit T) ----------
  const Q = { x: 0, y: 0 };
  function lage(o, D, T) {
    let x = o.x - D, y = o.y;
    switch (o.m) {
      case ROLLT: x = PX + (x - PX) * 1.28; break;
      case SCHWEBT: y += Math.sin(T * 3 + o.ph) * 8; break;
      case PENDELT: y += Math.sin(T * o.fr + o.ph) * o.amp; break;
      case HUEPFT: { const Z = 2 * o.amp / GR, q = (T + o.ph) % Z; y -= o.amp * q - GR / 2 * q * q; break; }
      case GLEITET: x += Math.sin(T * 2.4 + o.ph) * o.amp; break;
      case FAELLT: { const k = clamp((x - PX - o.amp) / 460, 0, 1); y -= 700 * k * k; break; }
    }
    Q.x = x; Q.y = y; return Q;
  }
  const segY = (s, X, T) => s.y + (s.amp ? Math.sin(T * 1.7 + s.ph) * s.amp : 0) + (s.br ? Math.max(0, X - s.a - s.br) * 0.4 : 0);
  function seg(X) { for (let i = 0; i < segs.length; i++) { const s = segs[i]; if (X >= s.a - 16 && X <= s.b + 16) return s; } return null; }

  // ---------- Eingabe und Bewegung (rein: ändern nur q) ----------
  function tippen(q) {
    q.hold = true;
    if (q.f === KUGEL) { q.g = -q.g; q.vy = q.g * 0.55 * U; q.boden = false; q.ev |= 4; return; }
    if (q.f === GLEITER) return;
    if (q.boden || q.coy > 0) { q.vy = -V1; q.boden = false; q.coy = 0; q.sp = 1; q.pad = false; q.ev |= 1; }
    else if (q.sp > 0) { q.vy = -V2; if (q.f !== STERN) q.sp--; q.pad = false; q.ev |= 2; }
    else q.puf = 0.13;                                         // kurz vor der Landung getippt: zählt beim Aufkommen
  }
  const loslassen = q => { q.hold = false; };
  /** Ein Schritt; Ergebnis 0 = frei, -1 = abgestürzt, sonst Nummer des getroffenen Hindernisses + 1 */
  function schritt(q, dt, v, D, T) {
    const X = D + PX;
    if (q.f === KUGEL) {
      q.vy += 5.2 * U * q.g * dt; q.y += q.vy * dt; const u = GY - BALL, o = DECKE + BALL; if (q.y > u) { q.y = u; if (!q.boden && q.vy > 300) q.ev |= 8; q.vy = 0; q.boden = true; } else if (q.y < o) { q.y = o; if (!q.boden && q.vy < -300) q.ev |= 8; q.vy = 0; q.boden = true; } else if (q.y < u - 4 && q.y > o + 4) q.boden = false;
    } else if (q.f === GLEITER) {
      q.vy = clamp(q.vy + (q.hold ? -2.7 : 2.5) * U * dt, -0.6 * U, 0.6 * U); q.y += q.vy * dt; if (q.y > GY - 24) { q.y = GY - 24; q.vy = Math.min(0, q.vy); } if (q.y < DACH + 24) { q.y = DACH + 24; q.vy = Math.max(0, q.vy); }
    } else {
      q.coy = Math.max(0, q.coy - dt); q.puf = Math.max(0, q.puf - dt); const s = seg(X);
      if (q.boden) { if (!s) { q.boden = false; q.coy = 0.1; q.vy = 0; q.sp = 1; q.pad = false; } else { q.y = segY(s, X, T); q.vy = 0; } }
      if (!q.boden) {
        const alt = q.y; if (q.f === STERN && q.y < 230) { q.y = 230; q.vy = Math.max(0, q.vy); } q.vy += GR * (q.vy < 0 && !q.hold && !q.pad ? 2.1 : 1) * dt; q.y += q.vy * dt;
        if (s) { const Y = segY(s, X, T); if (q.vy >= 0 && q.y >= Y && (alt <= Y + 14 || q.y - Y < (s.art === 2 ? 104 : 84) && X - s.a < 90)) { q.y = Y; q.vy = 0; q.boden = true; q.sp = 1; q.pad = false; q.ev |= 8; if (q.puf > 0) { const h = q.hold; q.puf = 0; tippen(q); q.hold = h; } } }   // Kantenhilfe: knapp zu tief zieht er sich hoch
      }
      if (q.boden) for (const p of pads) if (Math.abs(X - p.x) < 40) { q.vy = -p.v; q.boden = false; q.pad = true; q.sp = 1; q.ev |= 16; break; }
      if (q.y > H + 60) return -1;
    }
    return trifft(q, D, T);
  }
  function trifft(q, D, T) {
    for (let i = 0; i < obs.length; i++) {
      const o = obs[i]; if (o.weg) continue; if (o.x - D > PX + 620 || o.x - D < PX - 420) continue; const l = lage(o, D, T), rw = o.w ? o.w / 2 : o.r; if (l.x - rw > PX + 60 || l.x + rw < PX - 60) continue;
      let hx = PS * 0.34, top = q.y - PS * 0.9, bot = q.y - 2; if (q.f === KUGEL) { hx = 24; top = q.y - 24; bot = q.y + 24; } else if (q.f === GLEITER) { hx = 24; top = q.y - 15; bot = q.y + 15; }
      if (o.w) { const a = o.w / 2 - 5, b = o.h / 2 - 5; if (l.x - a < PX + hx && l.x + a > PX - hx && l.y - b < bot && l.y + b > top) return i + 1; }
      else { const cx = clamp(l.x, PX - hx, PX + hx), cy = clamp(l.y, top, bot), r = o.r * HIT[o.k], dx = l.x - cx, dy = l.y - cy; if (dx * dx + dy * dy < r * r) return i + 1; }
    }
    return 0;
  }

  // ---------- Strecke bauen ----------
  let vG = 500, D0 = 0, imBoss = false;   // Tempo am Bauort, Schwierigkeit 0–1
  const weg = (s, y = GY, art = 0) => { const b = gx + s * vG, l = segs[segs.length - 1]; if (l && l.b === gx && l.y === y && l.art === art && !l.amp && !l.br) l.b = b; else segs.push({ a: gx, b, y, art, amp: 0, ph: 0, br: 0 }); gx = b; };
  const ding = (k, m, x, y, r, e) => { const o = { k, m, x, y, r, w: 0, h: 0, amp: 0, fr: 0, ph: R0() * 6.28, rot: R0() * 6.28, weg: false, boss: imBoss, stumm: false }; if (e) Object.assign(o, e); obs.push(o); return o; };
  const licht = (x, y, k = 0) => lichter.push({ x, y, k, weg: false });
  /** Lichterbogen, der genau die Flugbahn eines Sprungs zeigt */
  function bogen(x, y, v0, n, s) { for (let i = 0; i < n; i++) { const T = s * (i + 0.5) / n; licht(x + T * vG, y - PS * 0.5 - Math.max(0, v0 * T - GR / 2 * T * T)); } }
  const pause = () => lerp(1.08, 0.74, D0) + R0() * lerp(0.34, 0.2, D0);
  const M = {   // Muster für den Läufer, jedes verlangt eine andere Antwort
    spitzen(n = 1 + RI(D0 > 0.35 ? 3 : 2)) { for (let i = 0; i < n; i++) ding(DREI, FEST, gx + i * 54, GY - 25, 36, { rot: 0, stumm: i < n - 1 }); if (R0() < 0.5) bogen(gx + (n - 1) * 27 - 0.24 * vG, GY, V1 * 0.72, 4, 0.5); gx += 0; weg(n * 54 / vG); },
    turm(n = D0 > 0.5 && R0() < 0.35 ? 3 : 1 + RI(2)) { ding(QUAD, FEST, gx, GY - 31 * n, 31, { w: 62, h: 62 * n, rot: 0 }); if (n > 1) bogen(gx - 0.41 * vG, GY, n > 2 ? V1 * 1.18 : V1, 5, 0.82); weg(0.1); },
    rolle() { const r = 30 + RI(14); ding(KREIS, ROLLT, gx, GY - r, r); weg(0.1); },
    dach(n = 1 + RI(3)) { for (let i = 0; i < n; i++) { ding(SECHS, SCHWEBT, gx + i * 100, GY - PS * 1.62 - 42, 42, { stumm: i < n - 1 }); licht(gx + i * 100, GY - PS * 0.45); } weg(n * 100 / vG); },
    huepfer() { const r = 32 + RI(10); ding(FUENF, HUEPFT, gx, GY - r, r, { amp: U * (1.02 + R0() * 0.22) }); weg(0.1); },
    pendel() { const r = 36 + RI(10), lo = GY - r, hi = GY - PS * 1.75 - r; ding(RAUTE, PENDELT, gx, (lo + hi) / 2, r, { amp: (lo - hi) / 2, fr: 2.3 + R0() }); weg(0.1); },
    knapp() { ding(DREI, FEST, gx, GY - 25, 36, { rot: 0 }); ding(SECHS, SCHWEBT, gx + 10, GY - 282, 38, { stumm: true }); bogen(gx - 0.22 * vG, GY, V1 * 0.72, 4, 0.46); weg(0.1); },          // nur ein kurzer Tipp passt
    saege() { ding(SAEGE, GLEITET, gx, GY + 8, 70, { amp: 34 }); weg(0.22); },
    bodenlaser(s = 0.34 + 0.16 * R0()) { const w = s * vG; ding(LASER, FEST, gx + w / 2, GY - 20, 0, { w, h: 24 }); bogen(gx + w / 2 - 0.41 * vG, GY, V1, 6, 0.82); weg(s); },
    deckenlaser(s = 0.7 + 0.5 * R0()) { const w = s * vG; ding(LASER, FEST, gx + w / 2, GY - PS * 1.52, 0, { w, h: 24 }); for (let i = 0; i < 4; i++) licht(gx + w * (i + 0.5) / 4, GY - PS * 0.45); weg(s); },
    regen() { const k = RI(3), a = 0.86 * vG; if (k === 0) { const n = 1 + RI(2); for (let i = 0; i < n; i++) ding(DREI, FAELLT, gx + i * 54, GY - 25, 36, { rot: 0, amp: a, stumm: i < n - 1 }); } else if (k === 1) ding(QUAD, FAELLT, gx, GY - 31, 31, { w: 62, h: 62, rot: 0, amp: a }); else ding(FUENF, FAELLT, gx, GY - 38, 38, { amp: a }); weg(0.1); }
  };
  /** Zufällig, aber nie zweimal dasselbe hintereinander */
  const ziehe = l => { let i = RI(l.length); if (l[i] === zuletzt) i = (i + 1) % l.length; zuletzt = l[i]; return l[i]; };
  const AB = {
    start() { M[ziehe(["spitzen", "rolle", "turm", "dach"])](); weg(pause()); },
    formen() { const l = ["spitzen", "turm", "rolle", "dach", "huepfer", "pendel", "knapp"]; M[ziehe(l)](); weg(pause()); },
    daecher() { const s = lerp(0.27, 0.42, R0()) + 0.05 * D0, y0 = segs[segs.length - 1].y, y = clamp(y0 + [-72, -36, 0, 0, 40, 76][RI(6)], 436, 606); bogen(gx - 0.1 * vG, y0, V1, 5, 0.78); gx += s * vG; const L = (1.0 + R0() * 0.55 - 0.12 * D0), x0 = gx; weg(L, y, 1); if (L > 1.22 && R0() < 0.6) ding(R0() < 0.6 ? DREI : SECHS, FEST, x0 + L * 0.62 * vG, 0, 36, { rot: 0 }).y = obs[obs.length - 1].k === DREI ? y - 25 : y - PS * 1.62 - 40; },
    felder() { weg(0.5); const x = gx, hoch = R0() < 0.5; pads.push({ x, y: GY, v: (hoch ? 2.02 : 1.95) * U }); bogen(x, GY, (hoch ? 2.02 : 1.95) * U, 7, 1.15); weg(0.12); if (hoch) { weg(0.28); const n = 4 + RI(2); ding(QUAD, FEST, gx, GY - 31 * n, 31, { w: 62, h: 62 * n, rot: 0 }); weg(0.85); } else { gx += (0.72 + 0.14 * R0()) * vG; weg(0.5); } weg(pause() * 0.55); if (R0() < 0.55) { M[ziehe(["spitzen", "rolle", "dach"])](); weg(pause() * 0.9); } },
    inseln() { const s = lerp(0.24, 0.34, R0()), y0 = segs[segs.length - 1].y; gx += s * vG; const L = (0.56 + R0() * 0.16) * vG, y = clamp(y0 + [-60, -30, 0, 30, 60][RI(5)], 440, 590), bew = R0(); segs.push({ a: gx, b: gx + L, y, art: 2, amp: bew < 0.4 ? 26 : 0, ph: R0() * 6, br: bew > 0.72 ? 0.34 * vG : 0 }); licht(gx + L / 2, y - PS * 0.5); if (R0() < 0.4) licht(gx - s * vG / 2, y - 170); gx += L; },
    regen() { M.regen(); weg(pause() * 0.95); },
    werk() { M[ziehe(["saege", "bodenlaser", "deckenlaser", "saege", "turm"])](); weg(pause() * 1.02); },
    kugel() { const n = 1 + RI(D0 > 0.3 ? 4 : 3), unten = lastRoll ? R0() < 0.22 : R0() < 0.78; lastRoll = unten ? 1 : 0; const q = RI(4); for (let i = 0; i < n; i++) { ding(q ? DREI : QUAD, FEST, gx + i * 56, unten ? GY - 26 : DECKE + 26, 34, { rot: unten ? 0 : PI, stumm: i < n - 1, ...(q ? {} : { w: 56, h: 52 }) }); licht(gx + i * 56, unten ? DECKE + 40 : GY - 40); } if (D0 > 0.45 && R0() < 0.3) ding(SAEGE, FEST, gx + n * 28, (GY + DECKE) / 2, 36, { stumm: true }); weg(n * 56 / vG); weg(lerp(0.86, 0.6, D0) + R0() * 0.2); },
    gleiter() { const gap = lerp(0.37, 0.28, D0) * U, c = clamp(tor + (R0() < 0.5 ? -1 : 1) * (70 + 120 * R0()), DACH + gap / 2 + 24, GY - gap / 2 - 24), a = c - gap / 2, b = c + gap / 2; licht(gx - 0.42 * vG, (c + tor) / 2); tor = c; ding(QUAD, FEST, gx, (DACH + a) / 2, 29, { w: 58, h: a - DACH, rot: 0, stumm: true }); ding(QUAD, FEST, gx, (GY + b) / 2, 29, { w: 58, h: GY - b, rot: 0 }); for (let i = -1; i < 2; i++) licht(gx + i * 70, c); weg(lerp(1.0, 0.76, D0)); },
    stern() { for (let i = 0; i < 3; i++) if (R0() < 0.8) ding(RI(7), FEST, gx + R0() * 40, GY - 40 - i * 122, 32 + RI(10)); weg(0.115); },
    boss() { const l = [["turm", "dach", "regen", "rolle"], ["spitzen", "knapp", "bodenlaser", "regen"], ["huepfer", "rolle", "pendel", "spitzen"], ["dach", "pendel", "saege", "deckenlaser"]][boss.kind]; M[ziehe(l)](); weg(pause() * 0.58); licht(gx, GY - 205, 1); weg(pause() * 0.7); boss.n++; }
  };
  let tor = 340;
  const event = (fn, a) => ereig.push({ x: gx, fn, a });
  function ruhe(s, y) { weg(s, y); }
  /** Ein Kapitel: Läufer – Gestalt – Läufer – Riese – (Stern) – neues Viertel */
  function kapitelPlan() {
    const n = kapitel++; gewechselt = false; if (beutel.length < 2) { const l = ["daecher", "felder", "inseln", "regen", "werk"]; while (l.length) beutel.push(l.splice(RI(l.length), 1)[0]); }
    const form = (n + formStart) % 2 ? "gleiter" : "kugel", p = []; p.push(n ? ["formen", 4] : ["start", 3.6]);
    p.push([beutel.pop(), 4.4], [form, 5.6], [beutel.pop(), 4.4]); if (n) p.push([form === "gleiter" ? "kugel" : "gleiter", 4.6]); p.push(["boss", 99], ["wechsel", 0]); return p;
  }
  let formStart = 0, gewechselt = false;
  function beginne(typ) {
    imBoss = false;
    if (typ === "kugel" || typ === "gleiter") { const f = typ === "kugel" ? KUGEL : GLEITER; ruhe(0.55); event("form", f); zonen.push({ a: gx - 130, b: 1e12, f }); if (f === KUGEL) { for (let i = 0; i < 9; i++) { const k = i / 8; licht(gx + (0.35 + k * 1.25) * vG, k < 0.25 || k > 0.8 ? GY - 40 : k > 0.35 && k < 0.7 ? DECKE + 40 : (GY + DECKE) / 2); } lastRoll = 0; weg(1.85); } else { tor = 340; for (let i = 0; i < 10; i++) licht(gx + (0.25 + i * 0.15) * vG, 350 + Math.sin(i * 0.75) * 95); weg(2.05); } }
    else if (typ === "boss") { ruhe(0.3); event("boss", 0); boss.n = 0; boss.tot = 0; weg(1.05); }
    else if (typ === "stern") { ruhe(0.35); event("form", STERN); weg(0.5); }
    else if (typ === "wechsel") { ruhe(0.5); event("viertel", 0); weg(0.7); }
    else ruhe(0.35);
  }
  function beende(typ) { if (typ === "kugel" || typ === "gleiter") { weg(0.5); event("form", LAEUFER); zonen[zonen.length - 1].b = gx + 130; if (!gewechselt) { gewechselt = true; weg(0.25); event("viertel", 0); } weg(0.75); } else if (typ === "stern") { weg(0.25); event("form", LAEUFER); weg(1.3); } else if (typ === "boss") { event("bossweg", 0); weg(0.6); } else if (typ === "daecher" || typ === "inseln") { if (typ === "inseln") gx += 0.27 * vG; weg(0.7); } }
  function baue() {
    while (gx < d + W * 1.3) {
      const T = t + Math.max(0, gx - d - PX) / tempoV(t); vG = tempoV(T); D0 = clamp((T - 4) / TV[4], 0, 1);
      if (!akt) { if (!plan.length) plan = kapitelPlan(); const q = plan.shift(); akt = q[0]; rest = q[1] * vG + gx; beginne(akt); rest = Math.max(rest, gx + q[1] * vG * 0.72); if (akt === "stern") vG *= 1.3; if (akt === "wechsel") { akt = null; continue; } }
      if (akt === "stern") vG *= 1.3;
      const voll = akt === "boss" ? boss.tot || boss.n >= 7 : gx >= rest; if (voll) { beende(akt); akt = null; continue; }
      imBoss = akt === "boss"; AB[akt](); imBoss = false;
    }
  }

  function reset() {
    host = game.host; Object.assign(P, neuP()); for (const l of [segs, obs, pads, lichter, ereig, zonen]) l.length = 0; for (const l of [teile, ringe, spur, zahlen]) l.length = 0;
    d = 0; t = 0; lebt = true; schild = true; inv = sternT = sternK = endeT = kapitel = viertel = vAlt = 0; grenze = -1e9; gx = -400; plan = []; akt = null; rest = 0; zuletzt = ""; beutel = []; runPhase = squash = kette = ketteT = spurT = dreh = lastRoll = 0; formStart = RI(2); viertel = vAlt = RI(4); boss.on = false; boss.tot = boss.n = 0; ruck = blitz = stoer = 0; gesehen.fill(0); for (const k in stat) stat[k] = 0; stat.weg = "";
    finger.clear(); boss.lohn = 0; strahlT = 0; vG = tempoV(0); segs.push({ a: -500, b: -400, y: GY, art: 0, amp: 0, ph: 0, br: 0 }); weg((W * 0.62 + 400) / vG); baue(); bilder();
  }

  // ---------- Ablauf ----------
  function touchDown(id) { if (!lebt) return; finger.add(id); tippen(P); toene(); }
  function touchUp(id) { finger.delete(id); if (!finger.size) loslassen(P); }
  const finger = new Set();
  function toene() { const e = P.ev; P.ev = 0; if (e & 1) { host.sfx(0); squash = -0.25; staub(6); } if (e & 2) { host.sfx(1); squash = -0.2; ring(PX, P.y - PS * 0.5, 24, 88, "#ffffff", 0.35); } if (e & 4) { host.sfx(7); ring(PX, P.y, 20, 70, GFARBE[KUGEL], 0.3); } if (e & 8) { squash = 0.3; staub(5); } if (e & 16) { host.sfx(5); squash = -0.35; ring(PX, P.y, 20, 130, "#39ff14", 0.4); staub(10, "#39ff14"); } }
  function update(dt) {
    clock += dt; ruck = Math.max(0, ruck - dt * 3); blitz = Math.max(0, blitz - dt * 2.6); stoer = Math.max(0, stoer - dt * 2.4); boss.puls = Math.max(0, boss.puls - dt * 4);
    if (!lebt) { wirkung(dt, 60); return; }
    t += dt; inv = Math.max(0, inv - dt); sternK += ((P.f === STERN ? 1 : 0) - sternK) * Math.min(1, dt * 5); const v = tempoV(t) * (1 + 0.3 * sternK); d += v * dt; squash *= 1 - Math.min(1, dt * 10); runPhase += dt * (7 + v / U * 7); dreh += v * dt / BALL * (P.f === KUGEL ? P.g : 1); ketteT -= dt; if (ketteT <= 0) kette = 0;
    baue();
    for (let i = 0; i < ereig.length; i++) { const e = ereig[i]; if (e.x - d <= PX) { ereig.splice(i--, 1); loese(e.fn, e.a); } }
    const e = schritt(P, dt, v, d, t); toene();
    if (e && P.f === STERN) { if (e > 0) zerschlage(obs[e - 1]); else rette(); }
    else if (e && inv <= 0) { if (schild) { schild = false; inv = 1.3; host.sfx(17); blitz = 0.5; ruck = 0.8; ring(PX, P.y - 30, 40, 260, "#7df3ff", 0.5); if (e > 0) zerplatze(obs[e - 1], false); else rette(); } else { stirb(e > 0 ? obs[e - 1] : null); return; } }
    else if (e < 0) rette();
    if (P.f === STERN) for (const o of obs) if (!o.weg) { const l = lage(o, d, t); if (Math.abs(l.x - PX) < 60 && Math.abs(l.y - (P.y - 40)) < 92) zerschlage(o); }
    // Lichter und Ladungen
    const my = P.f === LAEUFER || P.f === STERN ? P.y - PS * 0.5 : P.y; for (const l of lichter) if (!l.weg) { const x = l.x - d - PX; if (x < 70 && x > -60 && Math.abs(l.y - my) < (l.k ? 104 : 74)) { l.weg = true; if (l.k) ladung(l); else { stat.lichter++; host.addScore(1); kette = ketteT > 0 ? Math.min(5, kette + 1) : 0; ketteT = 0.7; host.sfx(8 + kette); for (let i = 0; i < 4; i++) funke(PX + x, l.y, R1() * 200, R1() * 200, 5, 0.3, "#fff3b0"); } } }
    // Vorbei: die Form zerplatzt
    for (const o of obs) if (!o.weg) { const l = lage(o, d, t), rw = o.w ? o.w / 2 : o.r; if (l.x + rw < PX - 44) zerplatze(o, true); }
    if (boss.on) { boss.t += dt; const k = smooth(clamp(boss.t / 1.1, 0, 1)); boss.x = lerp(W + 260, 1330, k) + Math.sin(boss.t * 1.1) * 24 + boss.weg * 700; boss.y = 270 + Math.sin(boss.t * 1.7) * 34 - boss.weg * 200; if (boss.weg) { boss.weg += dt * 1.1; if (boss.weg > 1.4) boss.on = false; } }
    spurT += dt; if (spurT > 0.028) { spurT = 0; spur.push({ x: PX - 20, y: P.f === LAEUFER || P.f === STERN ? P.y - 40 : P.y, l: 0.38, f: P.f }); }
    raeume(obs, o => o.weg || o.x - d < -700); raeume(segs, s => s.b - d < -300); raeume(pads, p => p.x - d < -200); raeume(lichter, l => l.weg || l.x - d < -100); raeume(zonen, z => z.b - d < -300);
    wirkung(dt, v);
  }
  function raeume(l, weg) { let n = 0; for (let i = 0; i < l.length; i++) if (!weg(l[i])) l[n++] = l[i]; l.length = n; }
  function loese(fn, a) {
    if (fn === "form") { const mitte = P.f === LAEUFER || P.f === STERN ? P.y - 40 : P.y; P.f = a; P.pad = false; P.puf = 0; P.coy = 0; gesehen[a]++; if (a === KUGEL) { P.g = 1; P.y = mitte; P.boden = false; } else if (a === GLEITER) { P.y = Math.min(mitte, GY - 60); P.vy = -120; } else { P.y = Math.min(mitte + 40, GY); P.boden = false; P.sp = 1; P.vy = Math.min(P.vy, 0); } if (a === LAEUFER) inv = Math.max(inv, 0.5);
      host.sfx(a === STERN ? 20 : 6); blitz = 0.35; ring(PX, mitte, 30, 300, GFARBE[a], 0.5); for (let i = 0; i < 26; i++) { const w = R0() * TAU, s = 200 + R0() * 500; funke(PX, mitte, Math.cos(w) * s, Math.sin(w) * s, 9, 0.5, GFARBE[a]); } if (a === LAEUFER && boss.lohn) { schild = true; boss.lohn = 0; } stat.weg += "LKGS"[a]; }
    else if (fn === "boss") { boss.on = true; boss.kind = (kapitel + viertel) % 4; boss.max = boss.hp = 3 + Math.min(2, fl(kapitel / 2)); boss.t = 0; boss.weg = 0; boss.tot = 0; boss.lohn = 0; host.sfx(19); ruck = 0.6; }
    else if (fn === "bossweg") { if (boss.on && !boss.tot) boss.weg = 0.01; }
    else if (fn === "viertel") { vAlt = viertel; viertel = (viertel + 1) % 4; grenze = d + W; host.sfx(6); }
  }
  /** Ladung eingesammelt: sie schießt auf den Riesen */
  function ladung(l) {
    host.sfx(14); if (!boss.on || boss.weg || boss.tot) { host.addScore(1); return; } boss.hp--; boss.puls = 1; ruck = 0.5; strahlT = 0.28; strahlY = l.y; for (let i = 0; i < 24; i++) { const a = R0() * TAU, s = 150 + R0() * 500; funke(boss.x, boss.y, Math.cos(a) * s, Math.sin(a) * s, 11, 0.6, i % 2 ? "#ffffff" : FARBE[BK[boss.kind]]); }
    if (boss.hp <= 0) { boss.tot = 1; boss.on = false; boss.lohn = 1; stat.boss++; host.addScore(10); zahl(boss.x, boss.y, "+10", "#ffd23c"); host.sfx(15); ruck = 1; blitz = 0.8; stoer = 0.6; for (const r of [[200, 900, "#ffffff"], [100, 620, "#ffd23c"], [60, 420, FARBE[BK[boss.kind]]]]) ring(boss.x, boss.y, r[0], r[1], r[2], 0.8); for (let i = 0; i < 90; i++) { const a = R0() * TAU, s = 200 + R0() * 1100; funke(boss.x, boss.y, Math.cos(a) * s, Math.sin(a) * s - 200, 10 + R0() * 18, 1.1, [FARBE[BK[boss.kind]], "#ffffff", "#ffd23c"][i % 3]); }
      for (const o of obs) if (!o.weg && o.boss) { o.stumm = true; zerplatze(o, true); } raeume(lichter, q => q.k === 1); plan.unshift(["stern", 3.4]); }
  }
  const BK = [QUAD, DREI, FUENF, SECHS]; let strahlT = 0, strahlY = 0;
  function rette() { P.y = H; P.vy = -2.15 * U; P.boden = false; P.pad = true; P.sp = 1; inv = Math.max(inv, 1.3); host.sfx(5); }
  function zerschlage(o) { if (o.weg) return; o.stumm = false; host.sfx(16); zerplatze(o, true); ruck = Math.max(ruck, 0.35); }
  function zerplatze(o, punkt) { const l = lage(o, d, t), n = o.w ? 16 : 12 + fl(o.r / 5), x = l.x, y = l.y; o.weg = true; if (punkt) { stat.formen++; if (!o.stumm) { host.addScore(1); host.sfx(2); host.sfx(4); stoer = Math.max(stoer, 0.16); ruck = Math.max(ruck, 0.22); } } if (x < -80 || x > W + 80) return; const f = FARBE[o.k]; for (let i = 0; i < n; i++) { const a = R0() * TAU, s = 200 + R0() * 700, by = o.w ? y + R1() * o.h * 0.45 : y; funke(o.w ? x + R1() * Math.min(60, o.w * 0.5) : x, by, Math.cos(a) * s, Math.sin(a) * s - 200, 6 + R0() * 12, 0.5 + R0() * 0.5, R0() < 0.2 ? "#ffffff" : f); } ring(x, y, 20, Math.min(150, (o.r || 30) * 3), f, 0.4); }
  function stirb(o) { lebt = false; host.sfx(3); ruck = 1; blitz = 1; stoer = 1; const y = Math.min(H - 30, P.f === LAEUFER ? P.y - 40 : P.y); for (let i = 0; i < 60; i++) { const a = R0() * TAU, s = 250 + R0() * 1000; funke(PX, y, Math.cos(a) * s, Math.sin(a) * s - 250, 6 + R0() * 14, 0.8 + R0() * 0.8, i % 3 ? "#ffffff" : o ? FARBE[o.k] : GFARBE[P.f]); } ring(PX, y, 24, 240, "#ffffff", 0.6); stat.weg += o ? "!" + o.k : "!F"; host.gameOver(); }

  // ---------- Kleine Wirkungen ----------
  const teile = [], ringe = [], spur = [], zahlen = []; let ruck = 0, blitz = 0, stoer = 0;
  const funke = (x, y, vx, vy, z, l, f) => { if (teile.length < 320) teile.push({ x, y, vx, vy, z, l, m: l, f, r: R0() * 6, vr: R1() * 9 }); };
  const ring = (x, y, r, z, f, l) => { if (ringe.length < 24) ringe.push({ x, y, r, z, f, l, m: l }); }, zahl = (x, y, s, f) => zahlen.push({ x, y, s, f, l: 1 });
  const staub = (n, f) => { for (let i = 0; i < n; i++) funke(PX + R1() * 16, (P.f === LAEUFER || P.f === STERN ? P.y : P.y + P.g * BALL) - 3, -60 - R0() * 260, -R0() * 220 * (P.f === KUGEL ? P.g : 1), 5, 0.3, f || "#9fb4d8"); };
  function wirkung(dt, v) {
    for (const p of teile) { p.l -= dt; p.vy += 1500 * dt; p.vx *= 1 - dt * 0.9; p.x += (p.vx - v * 0.4) * dt; p.y += p.vy * dt; p.r += p.vr * dt; } raeume(teile, p => p.l <= 0 || p.y > H + 30);
    for (const r of ringe) { r.l -= dt; r.r += (r.z - r.r) * Math.min(1, dt * 8); r.x -= v * 0.35 * dt; } raeume(ringe, r => r.l <= 0); for (const s of spur) { s.l -= dt; s.x -= v * dt; } raeume(spur, s => s.l <= 0); for (const z of zahlen) { z.l -= dt; z.y -= 90 * dt; } raeume(zahlen, z => z.l <= 0); strahlT = Math.max(0, strahlT - dt);
  }

  // =====================================================================
  // Bilder: vier Viertel, einmal vorab gezeichnet
  // =====================================================================
  const OC = typeof OffscreenCanvas !== "undefined"; let welt = null, raster = null, glut = null;
  const VT = [   // Himmel, Gestirn, Ebenen (fern, mittel, nah), Kante der Straße, Körper der Häuser, Lichter
    { h: ["#04010c", "#140a33", "#3a0d4f", "#8a1f66"], e: ["#2a1552", "#170a35", "#0a0520"], k: "#ff2a6d", b: "#0d0524", n: ["#ff2a6d", "#05d9e8", "#b026ff", "#f9f002"], w: ["rgba(249,240,2,.5)", "rgba(5,217,232,.42)", "rgba(255,42,109,.42)"] },
    { h: ["#01100f", "#03211f", "#06423c", "#0f7a62"], e: ["#0a3b38", "#062725", "#031615"], k: "#2bffb0", b: "#04201d", n: ["#2bffb0", "#ffd23c", "#35c6f4", "#ff8c11"], w: ["rgba(255,214,90,.6)", "rgba(70,255,190,.4)", "rgba(255,150,50,.5)"] },
    { h: ["#2a1250", "#8a2f7a", "#ff6f61", "#ffc56e"], e: ["#a5407c", "#6d2a6c", "#351450"], k: "#ffd23c", b: "#2b0f45", n: ["#ffd23c", "#ff4df0", "#ffffff", "#ff8c11"], w: ["rgba(255,230,150,.7)", "rgba(255,160,120,.5)", "rgba(255,255,255,.45)"] },
    { h: ["#000309", "#02102a", "#052a5c", "#0a5fa0"], e: ["#08254f", "#051835", "#020c1d"], k: "#05d9e8", b: "#03122a", n: ["#05d9e8", "#ffffff", "#39ff14", "#4f7bff"], w: ["rgba(5,217,232,.6)", "rgba(120,255,140,.45)", "rgba(255,255,255,.5)"] }];
  const verlauf = (c, x0, y0, x1, y1, f) => { const g = c.createLinearGradient(x0, y0, x1, y1); f.forEach((v, i) => g.addColorStop(i / (f.length - 1), v)); return g; };
  const scheibe = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };
  const leuchte = (c, x, y, r, f) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, f); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); };
  function himmel(c, v) {
    c.fillStyle = verlauf(c, 0, 0, 0, GY, VT[v].h); c.fillRect(0, 0, W, H);
    if (v === 0) { for (let i = 0; i < 90; i++) { c.globalAlpha = 0.2 + 0.5 * hash(i, 1); scheibe(c, hash(i, 2) * W, hash(i, 3) * 260, 1 + 1.6 * hash(i, 4), "#c8dcff"); } c.globalAlpha = 1; leuchte(c, 1210, 190, 330, "rgba(255,70,130,.5)"); scheibe(c, 1210, 190, 104, "#ff6a9a"); c.fillStyle = "rgba(60,8,60,.5)"; for (let i = 0; i < 5; i++) c.fillRect(1090, 176 + i * 22, 240, 3 + i * 2.4); }
    else if (v === 1) { for (let i = 0; i < 6; i++) { const x = 130 + i * 290; leuchte(c, x, 120, 260, "rgba(60,255,190,.16)"); } c.strokeStyle = "rgba(60,220,170,.28)"; for (let i = 0; i < 7; i++) { c.lineWidth = 10 + i * 5; c.beginPath(); c.ellipse(800, 620, 130 + i * 120, 110 + i * 92, 0, PI, TAU); c.stroke(); } leuchte(c, 800, 560, 260, "rgba(190,255,220,.55)"); }
    else if (v === 2) { leuchte(c, 1080, 350, 520, "rgba(255,240,170,.75)"); c.fillStyle = verlauf(c, 0, 150, 0, 550, ["#fff3a8", "#ffb04a", "#ff4f86"]); c.beginPath(); c.arc(1080, 350, 190, 0, TAU); c.fill(); c.globalCompositeOperation = "source-atop"; for (let i = 0; i < 7; i++) { c.fillStyle = ["#d9567a", "#e5666f", "#ee7566", "#f58462", "#fa9562", "#fda765", "#ffb86a"][i]; c.fillRect(880, 372 + i * 27, 400, 5 + i * 2.6); } c.globalCompositeOperation = "source-over"; for (const [x, y, s] of [[200, 150, 1], [620, 90, 0.7], [1420, 130, 0.9], [420, 260, 0.6]]) { c.fillStyle = "rgba(255,215,190,.4)"; for (const [a, b, r] of [[-110, 8, 30], [-50, -12, 44], [20, -18, 50], [90, 2, 36]]) { c.beginPath(); c.ellipse(x + a * s, y + b * s, r * 1.7 * s, r * 0.6 * s, 0, 0, TAU); c.fill(); } } }
    else { c.strokeStyle = "rgba(20,120,220,.35)"; c.lineWidth = 2; for (let i = 0; i < 26; i++) { let x = hash(i, 5) * W, y = hash(i, 6) * 480; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { if (k & 1) y += (hash(i, 7 + k) - 0.5) * 180; else x += 60 + 160 * hash(i, 9 + k); c.lineTo(x, y); } c.stroke(); scheibe(c, x, y, 5, "rgba(90,200,255,.7)"); } leuchte(c, 860, 300, 420, "rgba(30,150,255,.35)"); }
  }
  /** Ebene e (0 fern, 1 mittel, 2 nah) als nahtlos wiederholbare Kachel, 1600×480, Unterkante = Straße */
  function ebene(c, v, e) {
    const S = VT[v], f = S.e[e], B = 480, n = [13, 10, 7][e], cw = W / n; c.lineCap = "butt";
    for (let i = 0; i < n; i++) {
      const r = s => hash(i * 7 + e * 131 + v * 977, s), x0 = i * cw;
      if (v === 1) { // Untergrund: Pfeiler, Rohre, Züge, Lampen
        if (e === 0) { c.fillStyle = f; c.fillRect(x0 + cw * 0.3, 60, cw * 0.36, B); c.fillRect(x0, 96 + r(1) * 30, cw + 1, 26); c.fillStyle = "rgba(90,255,200,.35)"; c.fillRect(x0 + cw * 0.44, 150, cw * 0.06, B - 190); }
        else if (e === 1) { c.fillStyle = f; c.beginPath(); c.moveTo(x0, 0); c.lineTo(x0 + cw + 1, 0); c.lineTo(x0 + cw + 1, 70); c.quadraticCurveTo(x0 + cw * 0.9, 70, x0 + cw * 0.84, 190); c.lineTo(x0 + cw * 0.84, B); c.lineTo(x0 + cw * 0.58, B); c.lineTo(x0 + cw * 0.58, 190); c.quadraticCurveTo(x0 + cw * 0.5, 70, x0, 70); c.fill(); if (i % 2) { c.fillStyle = "#08322e"; c.fillRect(x0 - cw * 0.1, B - 190, cw * 0.62, 120); for (let k = 0; k < 3; k++) { c.fillStyle = S.w[(i + k) % 3]; c.fillRect(x0 + (k - 0.1) * cw * 0.18, B - 172, cw * 0.12, 46); } } leuchte(c, x0 + cw * 0.71, 120, 90, "rgba(255,214,90,.5)"); c.fillStyle = "#ffe9a0"; c.fillRect(x0 + cw * 0.66, 112, cw * 0.1, 8); }
        else { c.fillStyle = f; const h = 90 + r(2) * 120; c.fillRect(x0, B - h, cw * 0.72, h); c.strokeStyle = f; c.lineWidth = 24; c.beginPath(); c.moveTo(x0 + cw * 0.36, B - h); c.lineTo(x0 + cw * 0.36, B - h - 60); c.lineTo(x0 + cw, B - h - 60); c.lineTo(x0 + cw, B); c.stroke(); c.strokeStyle = "rgba(43,255,176,.35)"; c.lineWidth = 3; c.strokeRect(x0 + 8, B - h + 8, cw * 0.72 - 16, h); for (let k = 0; k < 3; k++) scheibe(c, x0 + 26 + k * 24, B - h + 28, 5, S.n[(i + k) % 4]); }
        continue;
      }
      if (v === 3) { // Datenkern: Blöcke, Säulen, Schränke mit Leuchtdioden
        const h = [150 + r(1) * 230, 120 + r(1) * 200, 70 + r(1) * 150][e], bw = cw * (0.5 + 0.4 * r(2)), x = x0 + (cw - bw) * r(3), y = B - h; c.fillStyle = f; c.fillRect(x, y, bw, h); c.strokeStyle = e === 2 ? "rgba(5,217,232,.5)" : "rgba(40,140,230,.35)"; c.lineWidth = e + 1; c.strokeRect(x, y, bw, h + 4); const g = [0, 20, 26][e]; if (g) for (let a = 0; a * g < bw - g; a++) for (let b = 0; b * g < h - g; b++) { const q = hash(a + b * 41 + i * 977, v + e); if (q < 0.2) { c.fillStyle = S.w[fl(q * 15)]; c.fillRect(x + 8 + a * g, y + 10 + b * g, g * 0.5, 4); } } if (r(5) < 0.5) { c.fillStyle = S.n[i % 4]; for (let k = 0; k < 9; k++) { c.globalAlpha = 0.5 * (1 - k / 9); c.fillRect(x + bw * (0.2 + 0.5 * r(6)), y - 14 - k * 15, 5, 9); } c.globalAlpha = 1; } continue; }
      const turm = v === 2, h = [190 + r(1) * 220, 150 + r(1) * 210, 80 + r(1) * 170][e], bw = cw * (turm ? 0.34 + 0.3 * r(2) : 0.62 + 0.36 * r(2)), x = x0 + (cw - bw) * r(3), y = B - h; c.fillStyle = f;
      if (turm) { c.beginPath(); c.moveTo(x, B); c.lineTo(x, y + 40); c.lineTo(x + bw * 0.5, y - 30 * r(4)); c.lineTo(x + bw, y + 40); c.lineTo(x + bw, B); c.fill(); c.fillRect(x - bw * 0.3, y + 90 + 60 * r(5), bw * 1.6, 12); } else { c.fillRect(x, y, bw, h); if (r(4) < 0.4) c.fillRect(x + bw * 0.2, y - 26, bw * 0.45, 28); }
      if (r(8) < 0.5) { c.fillRect(x + bw * 0.5 - 2, y - 74, 4, 78); scheibe(c, x + bw * 0.5, y - 74, 4, "#ff4a4a"); }
      if (e) { const a = 16, b = 21; for (let m = 0; m * a < bw - a; m++) for (let k = turm ? 3 : 0; k * b < h - b; k++) { const q = hash(m + k * 37 + i * 911, v * 5 + e); if (q < 0.2) { c.fillStyle = S.w[fl(q * 15)]; c.fillRect(x + 7 + m * a, y + 12 + k * b, 7, 9); } }
        if (r(9) < 0.55) { const s = S.n[fl(r(10) * 4)], hoch = r(11) < 0.5, X = x + bw * 0.14, Y = y + 24, w = hoch ? 16 : bw * 0.66, z = hoch ? Math.min(h * 0.55, 120) : 16; c.fillStyle = s; c.globalAlpha = 0.14; c.fillRect(X - 6, Y - 6, w + 12, z + 12); c.globalAlpha = e === 2 ? 0.42 : 0.32; c.fillRect(X, Y, w, z); c.globalAlpha = 1; c.fillStyle = f; for (let k = 0; k < 4; k++) hoch ? c.fillRect(X + 4, Y + 8 + k * z / 4, 8, z / 9) : c.fillRect(X + 8 + k * w / 4, Y + 4, w / 9, 8); } }
      if (turm && e < 2) { c.fillStyle = e ? "rgba(255,190,150,.35)" : "rgba(255,205,160,.4)"; c.beginPath(); c.ellipse(x0 + cw / 2, B - 20 - 30 * r(12), cw * 0.5, 34, 0, 0, TAU); c.fill(); }
    }
  }
  function bilder() {
    if (welt || !OC) return; const mk = (w, h, f) => { const o = new OffscreenCanvas(w, h), c = o.getContext("2d"); if (!c) return null; f(c); return o; };
    if (!mk(2, 2, () => {})) return; welt = VT.map((_, v) => [mk(W * 0.6, H * 0.6, c => { c.scale(0.6, 0.6); himmel(c, v); }), mk(W / 2, 240, c => { c.scale(0.5, 0.5); ebene(c, v, 0); }), mk(W, 480, c => ebene(c, v, 1)), mk(W, 480, c => ebene(c, v, 2))]);
    raster = mk(W, H, c => { c.fillStyle = "rgba(0,0,0,.14)"; for (let y = 2; y < H; y += 4) c.fillRect(0, y, W, 2); }); glut = mk(1024, 128, c => { [...FARBE.slice(0, 7), "#ffffff"].forEach((f, i) => { const g = c.createRadialGradient(i * 128 + 64, 64, 0, i * 128 + 64, 64, 64); g.addColorStop(0, f + "b0"); g.addColorStop(0.45, f + "38"); g.addColorStop(1, f + "00"); c.fillStyle = g; c.fillRect(i * 128, 0, 128, 128); }); });
  }
  const gluh = (c, i, x, y, r) => { if (glut) c.drawImage(glut, i * 128, 0, 128, 128, x - r, y - r, r * 2, r * 2); };

  // =====================================================================
  // Zeichnen
  // =====================================================================
  function kulisse(c, v) {
    const S = VT[v]; if (!welt) { c.fillStyle = S.h[1]; c.fillRect(0, 0, W, H); return; } const b = welt[v]; c.drawImage(b[0], 0, 0, W, H);
    [0.07, 0.2, 0.42].forEach((p, e) => { const x = -((d * p + v * 377) % W); c.drawImage(b[e + 1], x, GY - 480, W, 480); if (x < 0) c.drawImage(b[e + 1], x + W - 1, GY - 480, W, 480); });
    if (v === 2) { c.fillStyle = "rgba(255,190,140,.16)"; c.fillRect(0, GY - 90, W, 90); }
    // Verkehr am Himmel
    for (let i = 0; i < 5; i++) { const s = 70 + 60 * hash(i, 21), x = ((hash(i, 22) * 2200 + clock * s * (i & 1 ? 1 : -1) - d * 0.1) % 2200 + 2200) % 2200 - 300, y = 90 + hash(i, 23) * 190; c.fillStyle = S.n[i % 4]; if (v === 3) { c.globalAlpha = 0.5; c.fillRect(x, y, 60, 3); } else if (v === 1) { c.globalAlpha = 0.35 + 0.35 * Math.sin(clock * 9 + i * 2); c.fillRect(x, y * 0.6, 4, 4); } else { c.globalAlpha = 0.9; c.fillRect(x, y, 12, 3); c.fillStyle = "#ff3b3b"; c.fillRect(x + (i & 1 ? -6 : 14), y, 4, 3); } } c.globalAlpha = 1;
  }
  function wetter(c, v) {
    c.strokeStyle = ["rgba(5,217,232,.22)", "rgba(255,200,90,.35)", "rgba(255,240,210,.4)", "rgba(60,200,255,.35)"][v]; c.lineWidth = v === 1 ? 2.5 : 2; c.beginPath(); const n = [60, 16, 26, 34][v];
    for (let i = 0; i < n; i++) { const a = hash(i, 31), b = hash(i, 32), x = ((a * 1900 - d * [0.2, 0.5, 0.35, 0.1][v] - clock * 60) % 1900 + 1900) % 1900 - 150, s = [1200 + 700 * b, -90 - 60 * b, 30 + 30 * b, 260 + 300 * b][v], y = ((b * H + clock * s) % H + H) % H; if (v === 0) { c.moveTo(x, y); c.lineTo(x - 9, y + 36); } else if (v === 2) { c.moveTo(x, y); c.lineTo(x + 16, y - 3); } else { c.moveTo(x, y); c.lineTo(x, y + (v === 1 ? 5 : 26)); } } c.stroke();
  }
  function boden(c, S) {
    c.fillStyle = S.b; c.fillRect(0, GY + 60, W, H); c.fillStyle = verlaufB(c, S); c.fillRect(0, GY - 30, W, H - GY + 30);   // Abgrund mit Neonnebel
    for (const s of segs) {
      const x0 = s.a - d, x1 = s.b - d; if (x1 < -20 || x0 > W + 20) continue; const y = segY(s, d + PX, t), a = Math.max(x0, -20), b = Math.min(x1, W + 20), k = S.k;
      if (s.art === 2) { const br = s.br ? "#ff8c11" : k; c.fillStyle = S.b; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.lineTo(x1 - 26, y + 30); c.lineTo(x0 + 26, y + 30); c.closePath(); c.fill(); c.strokeStyle = br; c.lineWidth = 3; c.stroke(); c.fillStyle = br; c.globalAlpha = 0.3; c.fillRect(x0, y - 7, x1 - x0, 14); c.globalAlpha = 1; if (s.br) { for (let q = x0; q < x1 - 8; q += 26) c.fillRect(q, y - 3, 15, 6); } else c.fillRect(x0, y - 3, x1 - x0, 6); for (const q of [x0 + 40, x1 - 40]) { gluh(c, 0, q, y + 40, 26 + 7 * Math.sin(clock * 30 + q)); } continue; }
      c.fillStyle = S.b; c.fillRect(a, y, b - a, H - y); c.save(); c.beginPath(); c.rect(a, y, b - a, H - y); c.clip();
      const z = 92, i0 = fl((a + d) / z); for (let i = i0; i * z - d < b; i++) { const x = i * z - d; c.fillStyle = "rgba(255,255,255,.045)"; c.fillRect(x, y + 14, 3, H); for (let r = 0; r < 2; r++) { const q = hash(i * 3 + r, 41); if (q < 0.5) { c.fillStyle = S.w[fl(q * 6)]; c.fillRect(x + 16 + 40 * hash(i, 42 + r), y + 34 + r * 38, 26, 12); } } } c.restore();
      c.fillStyle = k; c.globalAlpha = 0.24; c.fillRect(a, y - 9, b - a, 20); c.globalAlpha = 1; c.fillRect(a, y - 3, b - a, 6); c.fillStyle = "rgba(255,255,255,.75)"; c.fillRect(a, y - 1, b - a, 1.6); if (x0 > -20) { c.fillStyle = k; c.fillRect(x0, y, 4, H - y); } if (x1 < W + 20) { c.fillStyle = k; c.fillRect(x1 - 4, y, 4, H - y); }
      const f = (d % 46); c.strokeStyle = k; c.globalAlpha = 0.5; c.lineWidth = 2; c.beginPath(); for (let x = Math.ceil((a + f) / 46) * 46 - f; x < b; x += 46) { c.moveTo(x, y + 4); c.lineTo(x - 12, y + 16); } c.stroke(); c.globalAlpha = 1;
    }
    for (const p of pads) { const x = p.x - d; if (x < -80 || x > W + 80) continue; const q = 0.5 + 0.5 * Math.sin(clock * 9); c.fillStyle = "#39ff14"; c.globalAlpha = 0.35; c.fillRect(x - 52, p.y - 20, 104, 24); c.globalAlpha = 1; c.fillRect(x - 46, p.y - 10, 92, 9); c.strokeStyle = "#d6ffcf"; c.lineWidth = 5; c.beginPath(); for (let i = 0; i < 3; i++) { const y = p.y - 26 - i * 22 - q * 8; c.moveTo(x - 20, y); c.lineTo(x, y - 14); c.lineTo(x + 20, y); } c.globalAlpha = 0.7; c.stroke(); c.globalAlpha = 1; }
    for (const z of zonen) { const a = Math.max(-20, z.a - d), b = Math.min(W + 20, z.b - d), y = z.f === KUGEL ? DECKE : DACH; if (b < 0 || a > W) continue; c.fillStyle = S.b; c.fillRect(a, -10, b - a, y + 10); const f = GFARBE[z.f]; c.fillStyle = f; c.globalAlpha = 0.24; c.fillRect(a, y - 11, b - a, 20); c.globalAlpha = 1; c.fillRect(a, y - 3, b - a, 6); c.globalAlpha = 0.4; c.strokeStyle = f; c.lineWidth = 3; c.beginPath(); const q = d % 60; for (let x = Math.ceil((a + q) / 60) * 60 - q; x < b; x += 60) { c.moveTo(x, y - 12); c.lineTo(x - 24, y - 44); } c.stroke(); c.globalAlpha = 1; }
  }
  let vbC = null, vbS = null, vbG = null; function verlaufB(c, S) { if (vbC !== c || vbS !== S) { vbC = c; vbS = S; vbG = c.createLinearGradient(0, GY - 30, 0, H); vbG.addColorStop(0, "rgba(0,0,0,0)"); vbG.addColorStop(0.3, S.e[2]); vbG.addColorStop(1, S.h[2]); } return vbG; }
  function pfad(c, k, x, y, r, w) {
    c.beginPath(); if (k === KREIS) { c.arc(x, y, r, 0, TAU); return; }
    if (k === SAEGE) { for (let i = 0; i < 24; i++) { const a = w + i / 24 * TAU, q = i % 2 ? r * 0.8 : r * 1.04; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); return; }
    if (k === RAUTE) { for (let i = 0; i < 4; i++) { const a = w * 0.35 + i * PI / 2 + PI / 2, q = i % 2 ? r * 0.72 : r * 1.05; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); return; }
    const n = k === DREI ? 3 : k === QUAD ? 4 : k === FUENF ? 5 : 6, s = w - PI / 2 + (k === QUAD ? PI / 4 : 0); for (let i = 0; i < n; i++) c.lineTo(x + Math.cos(s + i * TAU / n) * r, y + Math.sin(s + i * TAU / n) * r); c.closePath();
  }
  function neon(c, f, z, a = 1) { c.lineJoin = "round"; c.fillStyle = "#0a0418"; c.globalAlpha = 0.62 * a; c.fill(); c.fillStyle = f; c.globalAlpha = 0.24 * a; c.fill(); c.strokeStyle = f; c.globalAlpha = 0.26 * a; c.lineWidth = z * 3.4; c.stroke(); c.globalAlpha = a; c.lineWidth = z; c.stroke(); c.strokeStyle = "#ffffff"; c.globalAlpha = 0.6 * a; c.lineWidth = z * 0.3; c.stroke(); c.globalAlpha = 1; }
  function kaesten(c, l, T, w, h, f) { const n = Math.max(1, Math.round(h / w)), q = h / n; for (let i = 0; i < n; i++) { c.beginPath(); c.rect(l + 4, T + i * q + 4, w - 8, q - 8); neon(c, f, 5); c.strokeStyle = f; c.globalAlpha = 0.45; c.lineWidth = 2; c.beginPath(); c.moveTo(l + 12, T + i * q + 12); c.lineTo(l + w - 12, T + (i + 1) * q - 12); c.moveTo(l + w - 12, T + i * q + 12); c.lineTo(l + 12, T + (i + 1) * q - 12); c.stroke(); c.globalAlpha = 1; } }
  function hindernis(c, o) {
    if (o.weg || o.x - d > W * 1.5) return; const l = lage(o, d, t), x = l.x, y = l.y, f = FARBE[o.k], rw = o.w ? o.w / 2 : o.r; if (x - rw > W + 30 || x + rw < -30) return;
    if (o.boss && boss.on && !boss.weg) { if (x - rw > boss.x + 30) return; const k = (boss.x - x) / 130; if (k > -0.3 && k < 1) { boss.puls = Math.max(boss.puls, 0.5); c.strokeStyle = f; c.lineWidth = 5; c.globalAlpha = 0.8 * (1 - Math.max(0, k)); c.beginPath(); c.moveTo(boss.x, boss.y); c.lineTo(x + 20 * Math.sin(clock * 60), (boss.y + y) / 2); c.lineTo(x, y); c.stroke(); c.globalAlpha = 1; } }
    if (o.m === FAELLT && y < GY - o.r - 60) { const Y = GY, q = 0.5 + 0.5 * Math.sin(clock * 16); c.strokeStyle = f; c.globalAlpha = 0.35 + 0.5 * q; c.lineWidth = 4; c.beginPath(); c.ellipse(x, Y, o.r * (1 + 0.25 * q), 9, 0, 0, TAU); c.stroke(); c.globalAlpha = 0.16; c.fillStyle = f; c.fillRect(x - o.r * 0.5, y, o.r, Y - y); c.globalAlpha = 1; }
    if (o.k === LASER) { const a = x - o.w / 2, b = x + o.w / 2, hoch = y < GY - 60, q = 0.75 + 0.25 * Math.sin(clock * 50); c.fillStyle = "#2b3350"; for (const e of [a, b]) { c.fillRect(e - 9, hoch ? 0 : y - 22, 18, hoch ? y + 20 : 44); } c.fillStyle = f; c.globalAlpha = 0.22 * q; c.fillRect(a, y - 20, o.w, 40); c.globalAlpha = q; c.fillRect(a, y - 7, o.w, 14); c.globalAlpha = 1; c.fillStyle = "#fff"; c.fillRect(a, y - 2.5, o.w, 5); scheibe(c, a, y, 11, f); scheibe(c, b, y, 11, f); return; }
    if (o.w) { kaesten(c, x - o.w / 2, y - o.h / 2, o.w, o.h, f); return; }
    const rot = o.m === ROLLT ? -d * 1.3 / o.r : o.k === DREI ? o.rot : o.k === SAEGE ? -clock * 9 : o.rot + clock * (o.k === RAUTE ? 1.4 : 1.1); pfad(c, o.k, x, o.k === DREI ? y + (o.rot ? -7 : 7) : y, o.r, rot); neon(c, f, o.r * 0.12);
    if (o.k === KREIS) { c.strokeStyle = f; c.globalAlpha = 0.6; c.lineWidth = 3; c.beginPath(); for (let i = 0; i < 3; i++) { const a = rot + i * PI / 3; c.moveTo(x - Math.cos(a) * o.r * 0.7, y - Math.sin(a) * o.r * 0.7); c.lineTo(x + Math.cos(a) * o.r * 0.7, y + Math.sin(a) * o.r * 0.7); } c.stroke(); c.globalAlpha = 1; } else if (o.k === SAEGE) scheibe(c, x, y, o.r * 0.24, f);
    if (o.m === PENDELT || o.m === HUEPFT || o.m === SCHWEBT) { const s = clamp(1 - (GY - y - o.r) / 380, 0.2, 1); c.fillStyle = f; c.globalAlpha = 0.28 * s; c.beginPath(); c.ellipse(x, GY + 5, o.r * s, 7, 0, 0, TAU); c.fill(); c.globalAlpha = 1; }
  }
  function symbol(c, f, x, y, r, w = 0) { if (f === KUGEL) { pfad(c, KREIS, x, y, r, 0); neon(c, GFARBE[f], r * 0.16); } else if (f === GLEITER) { dreieck(c, x, y, r, w); neon(c, GFARBE[f], r * 0.16); } else if (f === STERN) { stern(c, x, y, r, w); neon(c, GFARBE[f], r * 0.16); } else { c.beginPath(); c.rect(x - r * 0.7, y - r * 0.7, r * 1.4, r * 1.4); neon(c, GFARBE[0], r * 0.16); } }
  const dreieck = (c, x, y, r, w) => { c.beginPath(); for (const [a, q] of [[0, 1.25], [2.45, 1.05], [PI, 0.42], [-2.45, 1.05]]) c.lineTo(x + Math.cos(w + a) * r * q, y + Math.sin(w + a) * r * q); c.closePath(); };
  const stern = (c, x, y, r, w) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = w - PI / 2 + i * PI / 5, q = i % 2 ? r * 0.5 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); };
  function tore(c) { for (const e of ereig) { if (e.fn !== "form" && e.fn !== "viertel") continue; const x = e.x - d; if (x > W + 160 || x < -160) continue; const f = e.fn === "viertel" ? VT[(viertel + 1) % 4].k : GFARBE[e.a], y = 350; for (let i = 0; i < 3; i++) { c.strokeStyle = f; c.globalAlpha = [0.2, 0.5, 1][i]; c.lineWidth = [34, 16, 6][i]; c.beginPath(); c.ellipse(x, y, 52 + 5 * Math.sin(clock * 5), 222, 0, 0, TAU); c.stroke(); } c.globalAlpha = 0.14; c.fillStyle = f; c.fill(); c.globalAlpha = 1; if (e.fn === "form") symbol(c, e.a, x, y - 8 + 8 * Math.sin(clock * 4), 34, e.a === STERN ? clock * 2 : 0); } }
  function riese(c) {
    if (!boss.on) return; const k = BK[boss.kind], f = FARBE[k], x = boss.x, y = boss.y, r = 140 * (1 + 0.16 * boss.puls), w = clock * 0.5; gluh(c, k, x, y, r * 2.1); pfad(c, k, x, y, r, w); c.fillStyle = "#0a0418"; c.globalAlpha = 0.85; c.fill(); c.globalAlpha = 1; neon(c, boss.puls > 0.6 ? "#ffffff" : f, 12); pfad(c, k, x, y, r * 0.66, -w * 1.7); neon(c, f, 6);
    const a = Math.atan2(P.y - y, PX - x); scheibe(c, x, y, 42, "#0a0418"); c.beginPath(); c.arc(x, y, 42, 0, TAU); neon(c, f, 5); scheibe(c, x + Math.cos(a) * 17, y + Math.sin(a) * 17, 18, "#ffffff"); scheibe(c, x + Math.cos(a) * 23, y + Math.sin(a) * 23, 8, "#0a0418");
    for (let i = 0; i < boss.max; i++) { const q = -PI / 2 + (i - (boss.max - 1) / 2) * 0.34, X = x + Math.cos(q) * 200, Y = y + Math.sin(q) * 200; scheibe(c, X, Y, 13, i < boss.hp ? "#ffd23c" : "rgba(255,255,255,.15)"); if (i < boss.hp) gluh(c, 7, X, Y, 30); }
  }
  function strahl(c) { if (strahlT <= 0) return; const k = strahlT / 0.28; c.strokeStyle = "#ffd23c"; c.globalAlpha = k; for (const w of [26, 9]) { c.lineWidth = w * k; c.beginPath(); c.moveTo(PX, strahlY); c.lineTo(boss.x || 1330, boss.y || 270); c.stroke(); c.strokeStyle = "#ffffff"; } c.globalAlpha = 1; }
  function sammel(c) { for (const l of lichter) { if (l.weg) continue; const x = l.x - d; if (x < -40 || x > W + 40) continue; if (l.k) { const q = 0.5 + 0.5 * Math.sin(clock * 10); gluh(c, 2, x, l.y, 70 + 12 * q); scheibe(c, x, l.y, 20, "#ffd23c"); scheibe(c, x, l.y, 11, "#ffffff"); c.strokeStyle = "#ffd23c"; c.lineWidth = 4; c.beginPath(); c.arc(x, l.y, 32 + 5 * q, clock * 4, clock * 4 + 4.4); c.stroke(); } else { const y = l.y + Math.sin(clock * 4 + l.x * 0.01) * 4; gluh(c, 7, x, y, 24); c.fillStyle = "#fff6c8"; c.beginPath(); c.moveTo(x, y - 12); c.lineTo(x + 8, y); c.lineTo(x, y + 12); c.lineTo(x - 8, y); c.fill(); } } }
  function laeufer(c) {
    if (inv > 0 && fl(clock * 22) % 2 && P.f !== STERN) c.globalAlpha = 0.45; const s = PS, x = PX;
    if (P.f === KUGEL) { const y = P.y; gluh(c, 0, x, y, 78); scheibe(c, x, y, BALL, "#140a2e"); c.beginPath(); c.arc(x, y, BALL - 3, 0, TAU); neon(c, "#05d9e8", 6); c.save(); c.translate(x, y); c.rotate(dreh); c.fillStyle = "#ff2a6d"; c.fillRect(3, -8, 20, 15); c.fillStyle = "#fff"; c.fillRect(15, -4, 5, 5); c.fillStyle = "#f9f002"; c.fillRect(-24, -2, 14, 4); c.restore(); }
    else if (P.f === GLEITER) { const y = P.y, w = clamp(P.vy / (0.6 * U), -1, 1) * 0.5; if (P.hold) { c.fillStyle = "#ffb020"; c.beginPath(); c.moveTo(x - 20, y - 8); c.lineTo(x - 62 - 22 * R0(), y - Math.sin(w) * 40); c.lineTo(x - 20, y + 8); c.fill(); } gluh(c, 1, x, y, 74); dreieck(c, x, y, 34, w); c.fillStyle = "#140a2e"; c.fill(); neon(c, "#ff2a6d", 6); scheibe(c, x + 10 * Math.cos(w), y + 10 * Math.sin(w), 7, "#05d9e8"); }
    else if (P.f === STERN) { const y = P.y - 42; gluh(c, 2, x, y, 130 + 14 * Math.sin(clock * 20)); stern(c, x, y, 52, clock * 7); c.fillStyle = "#ffd23c"; c.fill(); neon(c, "#ffd23c", 7); scheibe(c, x - 10, y - 4, 6, "#4a2a00"); scheibe(c, x + 14, y - 4, 6, "#4a2a00"); }
    else {
      const luft = !P.boden, bw = s * 0.74 * (1 + squash * 0.5), bh = s * 0.66 * (1 - squash * 0.5), hue = s * 0.28, bob = luft ? 0 : Math.abs(Math.sin(runPhase)) * 4, B = P.y - hue - bob, T = B - bh, nei = luft ? clamp(P.vy / 1400, -0.25, 0.22) : 0.06; gluh(c, 0, x, P.y - s * 0.5, 74); c.lineCap = "round"; c.lineJoin = "round";
      const bein = (o, a) => { const q = luft ? (o > 0 ? -0.7 : 0.9) : Math.sin(runPhase + a), kx = x + o + q * 15, ky = B + hue * 0.5 - Math.max(0, luft ? 0.7 : Math.cos(runPhase + a)) * 7, fx = x + o + q * 22 - 5, fy = luft ? P.y - 8 - (o > 0 ? 8 : 0) : P.y - 3 - Math.max(0, Math.cos(runPhase + a)) * 15; c.beginPath(); c.moveTo(x + o, B - 2); c.lineTo(kx, ky); c.lineTo(fx, fy); c.lineTo(fx + 9, fy); c.strokeStyle = "#05d9e8"; const g = c.globalAlpha; c.globalAlpha = g * 0.3; c.lineWidth = 14; c.stroke(); c.globalAlpha = g; c.lineWidth = 6; c.stroke(); }; bein(-9, 0); bein(9, PI);
      c.save(); c.translate(x, B); c.rotate(nei); c.beginPath(); const l = -bw / 2, R = 13; c.moveTo(l + R, -bh); c.arcTo(-l, -bh, -l, 0, R); c.arcTo(-l, 0, l, 0, R); c.arcTo(l, 0, l, -bh, R); c.arcTo(l, -bh, -l, -bh, R); c.closePath(); c.fillStyle = "#140a2e"; c.fill(); const g = c.globalAlpha; neon(c, "#05d9e8", 4.5, g); c.globalAlpha = g; c.fillStyle = "#f9f002"; c.fillRect(l + 9, -bh * 0.3, bw - 18, 3); c.fillStyle = "#ff2a6d"; c.fillRect(0, -bh * 0.8, bw * 0.48, bh * 0.3); c.fillStyle = "#fff"; c.fillRect(bw * 0.3, -bh * 0.72, 7, 5); c.strokeStyle = "#ff2a6d"; c.lineWidth = 5; c.beginPath(); c.moveTo(l + 2, -bh * 0.92); for (let i = 1; i < 5; i++) c.lineTo(l - i * 11, -bh * 0.92 + Math.sin(clock * 14 - i) * 5 - (luft ? clamp(-P.vy / 900, -1, 1) * -i * 4 : 0)); c.stroke(); const am = luft ? -0.9 : Math.sin(runPhase + PI) * 0.8; c.strokeStyle = "#05d9e8"; c.beginPath(); c.moveTo(-2, -bh * 0.42); c.lineTo(Math.sin(am) * 16 - 2, -bh * 0.42 + Math.cos(am) * 16); c.lineTo(Math.sin(am) * 16 + 10, -bh * 0.42 + Math.cos(am) * 16 - 5); c.stroke(); c.restore();
    }
    c.globalAlpha = 1; if (schild) { const y = P.f === LAEUFER || P.f === STERN ? P.y - 42 : P.y; pfad(c, SECHS, x, y, 66 + 2 * Math.sin(clock * 6), clock * 0.8); c.fillStyle = "#7df3ff"; c.globalAlpha = 0.07; c.fill(); c.strokeStyle = "#7df3ff"; c.globalAlpha = 0.22; c.lineWidth = 10; c.stroke(); c.globalAlpha = 0.75; c.lineWidth = 2.5; c.stroke(); c.globalAlpha = 1; }
  }
  /** Steuerzeichen ohne Text: ein Finger, der tippt oder hält – nur bei den ersten zwei Malen je Gestalt */
  function finger2(c) {
    if (P.f !== KUGEL && P.f !== GLEITER || gesehen[P.f] > 2) return; const z = zonen.find(q => q.a - d < PX + 200 && q.b - d > PX); if (!z) return; const s = (d + PX - z.a) / tempoV(t); if (s > 2.5) return; const a = clamp((2.5 - s) * 2, 0, 1), q = P.f === KUGEL ? (s * 1.5) % 1 : (s * 0.8) % 1, an = P.f === KUGEL ? q < 0.25 : q < 0.55, x = W * 0.5, B = GY + 42, y = B + (an ? 0 : -12); c.save(); c.translate(x, B); c.scale(0.72, 0.72); c.translate(-x, -B); c.globalAlpha = a * 0.9; c.strokeStyle = "#ffffff"; c.fillStyle = "#ffffff"; c.lineWidth = 6; if (an) { c.globalAlpha = a * 0.5; c.beginPath(); c.arc(x, B, P.f === KUGEL ? 40 + q * 180 : 52, 0, TAU); c.stroke(); c.globalAlpha = a * 0.9; }
    c.beginPath(); c.arc(x, y + 8, 15, PI, 0); c.lineTo(x + 15, y + 62); c.quadraticCurveTo(x + 52, y + 64, x + 48, y + 100); c.lineTo(x + 40, y + 132); c.lineTo(x - 16, y + 132); c.lineTo(x - 42, y + 88); c.quadraticCurveTo(x - 34, y + 74, x - 15, y + 88); c.closePath(); c.globalAlpha = a * 0.85; c.fill(); c.restore();
  }
  function render(c) {
    c.save(); if (ruck > 0) { const m = ruck * ruck * 20; c.translate(R1() * m, R1() * m); }
    const gr = grenze - d; if (gr > -40 && gr < W + 10) { c.save(); c.beginPath(); c.rect(-30, -30, gr + 30, H + 60); c.clip(); szene(c, vAlt); c.restore(); c.save(); c.beginPath(); c.rect(gr, -30, W - gr + 30, H + 60); c.clip(); szene(c, viertel); c.restore(); const f = VT[viertel].k; for (const [w, a] of [[40, 0.2], [14, 0.5], [4, 1]]) { c.fillStyle = f; c.globalAlpha = a; c.fillRect(gr - w / 2, -30, w, H + 60); } c.globalAlpha = 1; } else szene(c, gr <= -40 ? viertel : vAlt);
    tore(c); riese(c); for (const o of obs) hindernis(c, o); sammel(c);
    for (const s of spur) { const a = s.l / 0.38; c.globalAlpha = a * 0.5; c.fillStyle = GFARBE[s.f]; if (s.f === STERN) { c.fillStyle = ["#ff2a6d", "#f9f002", "#39ff14", "#05d9e8"][fl(s.l * 40) % 4]; c.fillRect(s.x - 20, s.y - 30 * a, 24, 60 * a); } else c.fillRect(s.x - 14 * a, s.y - 6, 30 * a, 12 * a); } c.globalAlpha = 1;
    if (lebt) laeufer(c); strahl(c);
    for (const p of teile) { c.globalAlpha = clamp(p.l / p.m * 1.6, 0, 1); c.fillStyle = p.f; if (p.z > 11) { const a = Math.cos(p.r) * p.z * 0.7, b = Math.sin(p.r) * p.z * 0.7; c.beginPath(); c.moveTo(p.x + a, p.y + b); c.lineTo(p.x - b, p.y + a); c.lineTo(p.x - a, p.y - b); c.lineTo(p.x + b, p.y - a); c.fill(); } else c.fillRect(p.x - p.z / 2, p.y - p.z / 2, p.z, p.z); }
    for (const r of ringe) { const a = clamp(r.l / r.m, 0, 1); c.strokeStyle = r.f; c.globalAlpha = a * 0.85; c.lineWidth = 3 + 7 * a; c.beginPath(); c.arc(r.x, r.y, r.r, 0, TAU); c.stroke(); } c.globalAlpha = 1;
    if (zahlen.length) { c.font = "bold 64px monospace"; c.textAlign = "center"; for (const z of zahlen) { c.globalAlpha = clamp(z.l * 1.5, 0, 1); c.fillStyle = z.f; c.fillText(z.s, z.x, z.y); } c.globalAlpha = 1; }
    wetter(c, viertel); if (lebt) finger2(c); c.restore();
    if (blitz > 0) { c.fillStyle = lebt ? "#dff8ff" : "#ff2a6d"; c.globalAlpha = blitz * 0.5; c.fillRect(0, 0, W, H); c.globalAlpha = 1; }
    if (stoer > 0) { const n = fl(stoer * 9) + 1; for (let i = 0; i < n; i++) { c.fillStyle = R0() < 0.5 ? "#05d9e8" : "#ff2a6d"; c.globalAlpha = clamp(stoer * 0.45, 0, 1); c.fillRect(R1() * 240, R0() * H, W * (0.3 + R0() * 0.7), 3 + R0() * 18); } c.globalAlpha = 1; }
    if (raster) c.drawImage(raster, 0, 0);
  }
  function szene(c, v) { kulisse(c, v); boden(c, VT[v]); }

  const hoch = [0, 2, 4, 7, 9, 12];
  const game = {
    info: { id: 0, key: "shaperunner", title: "Shape Runner", inspiredBy: "Canabalt (2009) / Geometry Dash (2013)",
      howToDe: "Tippen: springen, halten: höher. Zweimal: Doppelsprung.",
      howToEn: "Tap: jump, hold: higher. Tap twice: double jump." },
    theme: { bg: "#0b0221", panel: "rgba(10,4,32," + (0xE0 / 255) + ")", text: "#ffffff", accent: "#05d9e8", accent2: "#ff2a6d", font: "bold monospace" },
    portrait: false, song: null,   // Synth-Metal-Musik des Hosts
    sfx: [
      { wave: Wave.PULSE50, f0: 300, f1: 960, dur: 0.13, vol: 0.16 }, { wave: Wave.PULSE50, f0: 500, f1: 1600, dur: 0.16, vol: 0.16 },                                          // 0 Sprung, 1 Doppelsprung
      { wave: Wave.NOISE, f0: 3200, f1: 180, dur: 0.36, vol: 0.26, crush: 0.5 }, { wave: Wave.SAW, f0: 420, f1: 35, dur: 0.9, vol: 0.32, noise: 0.5 },                          // 2 Form zerplatzt, 3 Ende
      { wave: Wave.PULSE50, f0: 1300, f1: 160, dur: 0.22, vol: 0.08, crush: 0.4 }, { wave: Wave.PULSE25, f0: 220, f1: 1500, dur: 0.3, vol: 0.2 },                               // 4 Zap, 5 Sprungfeld
      { wave: Wave.SAW, f0: 180, f1: 1400, dur: 0.45, vol: 0.2, arp: [0, 7, 12] }, { wave: Wave.TRI, f0: 700, f1: 260, dur: 0.12, vol: 0.24 },                                  // 6 Tor, 7 Seitenwechsel
      ...hoch.map(k => ({ wave: Wave.SINE, f0: 880 * Math.pow(2, k / 12), f1: 1320 * Math.pow(2, k / 12), dur: 0.12, vol: 0.14 })),                                             // 8–13 Lichter
      { wave: Wave.PULSE25, f0: 900, f1: 120, dur: 0.4, vol: 0.26, noise: 0.3 }, { wave: Wave.NOISE, f0: 1600, f1: 30, dur: 1.2, vol: 0.46, noise: 0.8 },                       // 14 Treffer, 15 Riese platzt
      { wave: Wave.NOISE, f0: 2600, f1: 500, dur: 0.14, vol: 0.24, noise: 1 }, { wave: Wave.SAW, f0: 900, f1: 90, dur: 0.5, vol: 0.26, noise: 0.4 },                            // 16 Stern schmettert, 17 Schild bricht
      { wave: Wave.TRI, f0: 120, f1: 80, dur: 0.1, vol: 0.2 }, { wave: Wave.SAW, f0: 70, f1: 240, dur: 0.9, vol: 0.3, noise: 0.25 },                                            // 18 frei, 19 Riese kommt
      { wave: Wave.PULSE25, f0: 523, f1: 523, dur: 0.6, vol: 0.24, arp: [0, 4, 7, 12, 16, 19] }                                                                                 // 20 Stern
    ],
    host: null, reset, update, render, touchDown, touchMove() {}, touchUp,
    intensity: () => clamp(0.06 + t / 110 + (boss.on ? 0.22 : 0) + (P.f === STERN ? 0.3 : 0), 0, 1),
    debug: () => ({ P, obs, segs, pads, lichter, zonen, boss, stat, schritt, tippen, loslassen, lage, tempoV, seg, segY, W, H, GY, PX, DECKE, get d() { return d; }, get t() { return t; }, get lebt() { return lebt; }, get schild() { return schild; }, set schild(v) { schild = v; }, get akt() { return akt; }, get kapitel() { return kapitel; }, get viertel() { return viertel; }, set plan(p) { plan = p; akt = null; }, get inv() { return inv; }, set inv(v) { inv = v; }, set zeit(v) { t = v; }, get ereig() { return ereig; }, TV, get laser() { return LASER; } })
  };
  Arcade.register(game);
})();
