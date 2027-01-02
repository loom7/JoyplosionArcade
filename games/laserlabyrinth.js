"use strict";
// Laser Labyrinth – eine Lichtkugel saust per Wisch durch zufällige Kammern voller Laser, verfolgt von einer Laserwand.
// Jede Kammer wird vor dem Betreten durchgerechnet: Von jedem erreichbaren Haltepunkt führt ein Weg zum Ausgang.
(function () {
  const R = 9, CS = 72, OY = 70, TAU = Math.PI * 2, DX = [1, 0, -1, 0], DY = [0, 1, 0, -1], TEMPO = 27;
  const OFFEN = 0, WAND = 1, SP1 = 2, SP2 = 3, PORTAL = 4;                       // SP1 = "/", SP2 = "\"
  const fl = Math.floor, clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, smooth = k => k * k * (3 - 2 * k);
  const ABL = { 2: [3, 2, 1, 0], 3: [1, 0, 3, 2] };                              // Ablenkung an Spiegeln je Richtung
  let host = null; const R0 = () => host.rnd.nextFloat(), RI = n => fl(R0() * n), R1 = () => R0() * 2 - 1;
  const mische = l => { for (let i = l.length - 1; i > 0; i--) { const j = RI(i + 1), q = l[i]; l[i] = l[j]; l[j] = q; } return l; };

  // ---------- Zustand ----------
  let kammern = [], bauNr = 0, beutel = [], bau = null, zeit = 0, schwer = 0;
  const P = { x: 0, y: 4, d: -1, g: 0, k: 0 }; let warte = [], leben = 3, inv = 0, kraft = 0, ruht = 0, zug = 0, serie = 0, letzterHalt = 0, ak = null, weite = 0;
  let wand = -12, wandV = 0, cam = 0, kanone = null, kanT = 0, ende = 0, aus = false, tod = 0, blitz = 0, stoss = 0, stossD = 0, platteT = 0, platte = null, geschafft = 0;
  const spur = [], funken = [], ringe = []; for (let i = 0; i < 260; i++) funken.push({ t: 0, x: 0, y: 0, vx: 0, vy: 0, l: 1, r: 4, c: "#fff" }); let fuI = 0;
  const stat = { kammern: 0, treffer: "", zuege: 0, licht: 0 };

  // ---------- Welt ----------
  const kammer = x => { for (let i = kammern.length - 1; i >= 0; i--) if (x >= kammern[i].x0) return x < kammern[i].x0 + kammern[i].w - (i < kammern.length - 1 ? 1 : 0) ? kammern[i] : null; return null; };
  function zelle(x, y) { const k = kammer(x); if (!k || y < 0 || y >= R) return WAND; const lx = x - k.x0; if (lx === 0) return y === k.r0 && !k.zu ? OFFEN : WAND; return k.g[y * k.w + lx]; }
  function sperrt(x, y) { const k = kammer(x); if (zelle(x, y) === WAND) return true; if (k && k.x0 === x) { const v = kammern[kammern.indexOf(k) - 1]; return !!v && v.soll !== v.hat; } return false; }

  // ---------- Kammer erzeugen ----------
  /** Gleitet in der fertigen Kammer von (x,y) in Richtung d. Liefert Halt, gesammelte Schlüssel und ob der Ausgang erreicht ist */
  function gleite(k, x, y, d, sl, cb) {
    const { g, w } = k; for (let n = 0; n < 90; n++) {
      const nx = x + DX[d], ny = y + DY[d]; if (nx <= 0 || ny < 0 || ny >= R) break; const z = g[ny * w + nx]; if (z === WAND || (nx === w - 1 && sl !== k.soll)) break;
      x = nx; y = ny; if (x === w - 1) return { x, y, sl, raus: true }; const i = y * w + x; if (k.key[i]) sl |= k.key[i]; if (cb) cb(i, d);
      if (z === SP1 || z === SP2) d = ABL[z][d]; else if (z === PORTAL) { const q = k.portal[0] === i ? k.portal[1] : k.portal[0]; x = q % w; y = fl(q / w); if (cb) cb(q, d); }
      if (n === 89) return null;
    } return { x, y, sl, raus: false };
  }
  /** Prüft die Kammer vollständig: alle Haltepunkte, kürzester Weg, keine Sackgasse */
  function pruefe(k) {
    const { w } = k, N = w * R, K = k.soll + 1, s0 = gleite(k, 0, k.r0, 0, 0); if (!s0 || s0.raus) return null; const a0 = (s0.y * w + s0.x) * K + s0.sl, idx = new Map([[a0, 0]]), l = [a0], kante = [], rueck = [[]], raus = [];
    for (let h = 0; h < l.length; h++) { const s = l[h], i = fl(s / K), x = i % w, y = fl(i / w); kante.push([-1, -1, -1, -1]); for (let d = 0; d < 4; d++) { const e = gleite(k, x, y, d, s % K); if (!e) return null; if (e.raus) { kante[h][d] = -2; raus.push(h); continue; } if (e.x === x && e.y === y && e.sl === s % K) continue; const q = (e.y * w + e.x) * K + e.sl; let j = idx.get(q); if (j === undefined) { j = l.length; idx.set(q, j); l.push(q); rueck.push([]); } kante[h][d] = j; rueck[j].push(h); } if (l.length > 420) return null; }
    const dist = new Array(l.length).fill(99), sch = []; for (const h of raus) if (dist[h] > 1) { dist[h] = 1; sch.push(h); } for (let q = 0; q < sch.length; q++) for (const v of rueck[sch[q]]) if (dist[v] > dist[sch[q]] + 1) { dist[v] = dist[sch[q]] + 1; sch.push(v); }
    for (const v of dist) if (v > 90) return null;
    const weg = new Map(); l.forEach((s, h) => { let b = -1, bd = 99; for (let d = 0; d < 4; d++) { const j = kante[h][d], v = j === -2 ? 0 : j < 0 ? 99 : dist[j]; if (v < bd) { bd = v; b = d; } } weg.set(s, b); });
    return { L: dist[0], halte: l.length, weg, K, start: a0, liste: l };
  }
  const KR = { schlicht: 0, takt: 1, drohnen: 2, spiegel: 3, platten: 4, scanner: 5, portale: 6, schloss: 7, dunkel: 8, kanone: 9, reaktor: 10 };
  function plan(n) { if (n === 0) return "schlicht"; if (n === 1) return "takt"; if (n === 2) return "drohnen"; if (n === 3) return "spiegel"; if (n % 6 === 4) return "reaktor"; if (!beutel.length) beutel = mische(["takt", "drohnen", "spiegel", "platten", "scanner", "portale", "schloss", "dunkel", "kanone"]); return beutel.pop(); }
  function beginneBau() { const art = plan(bauNr), v = kammern[kammern.length - 1], D = clamp(bauNr / 16, 0, 1); bau = { nr: bauNr++, art, D, x0: v ? v.x0 + v.w - 1 : 0, r0: v ? v.r1 : 4, n: 0 }; }
  const TMIN = { schlicht: 3, reaktor: 4 };
  /** Ein Versuch je Aufruf; liefert die Kammer oder null. Nach 260 Versuchen kommt eine feste, sicher lösbare Kammer */
  function versuch(b) {
    const re = b.art === "reaktor", w = re ? 15 : b.nr === 0 ? 11 : 11 + RI(4), N = w * R, g = new Uint8Array(N), k = { nr: b.nr, art: b.art, D: b.D, x0: b.x0, w, g, r0: b.r0, r1: 1 + RI(7), key: {}, portal: null, soll: 0, hat: 0, zu: false, zuT: 0, takt: [], drohnen: [], platten: [], scan: null, arme: null, kern: null, licht: new Uint8Array(N), auf: 0, farbe: fl(b.nr / 5) }; b.n++;
    for (let x = 0; x < w; x++) { g[x] = 1; g[(R - 1) * w + x] = 1; } for (let y = 0; y < R; y++) { g[y * w] = 1; g[y * w + w - 1] = 1; } g[k.r0 * w] = 0; g[k.r1 * w + w - 1] = 0;
    const fest = b.n > 260, set = (x, y) => { if (x > 0 && x < w - 1 && y > 0 && y < R - 1) g[y * w + x] = 1; };
    if (re) for (let y = 3; y < 6; y++) for (let x = 6; x < 9; x++) g[y * w + x] = 1;
    const st = fl(w * (re ? 0.75 : 0.85 + 0.5 * R0())); for (let i = 0; i < st; i++) { const x = 1 + RI(w - 2), y = 1 + RI(7), q = RI(5); set(x, y); if (q === 1 || q === 3) set(x + 1, y); if (q === 2 || q === 3) set(x, y + 1); if (q === 4) { set(x, y + 1); set(x, y + 2); } }
    if (g[k.r0 * w + 1] || g[k.r1 * w + w - 2]) return null;
    const frei = () => { for (let i = 0; i < 40; i++) { const x = 1 + RI(w - 2), y = 1 + RI(7), q = y * w + x; if (!g[q] && !k.key[q] && !(y === k.r0 && x < 3)) return q; } return -1; };
    if (b.art === "spiegel" || (b.D > 0.35 && !re && R0() < 0.25)) for (let i = 0, n = 2 + RI(2); i < n; i++) { const q = frei(); if (q >= 0) g[q] = 2 + RI(2); }
    if (b.art === "portale") { const a = frei(); if (a < 0) return null; g[a] = PORTAL; const c = frei(); if (c < 0 || Math.abs(c % w - a % w) + Math.abs(fl(c / w) - fl(a / w)) < 5) return null; g[c] = PORTAL; k.portal = [a, c]; }
    const ns = re ? 3 : b.art === "schloss" ? (b.D > 0.5 ? 2 : 1) : 0; k.soll = (1 << ns) - 1; for (let i = 0; i < ns; i++) { const q = frei(); if (q < 0 || g[q]) return null; k.key[q] = 1 << i; }
    const e = pruefe(k); if (!e) return null; const Lmin = b.nr === 0 ? 3 : re ? 5 : 3 + fl(b.D * 2), Lmax = b.nr === 0 ? 4 : re ? 9 : b.nr < 4 ? 5 : ns ? 9 : 7; if (!fest && (e.L < Lmin || e.L > Lmax || e.halte < e.L + 2)) return null;
    k.weg = e.weg; k.K = e.K; k.L = e.L;
    // Begangene Zellen; alles Übrige wird Wand, damit ein echtes Labyrinth entsteht
    const beg = new Uint8Array(N), halt = new Uint8Array(N), loes = [], lz = new Uint8Array(N); const ein = new Set(); gleite(k, 0, k.r0, 0, 0, i => { beg[i] = 1; lz[i] = 1; ein.add(i); }); for (const s of e.liste) { const i = fl(s / e.K); halt[i] = 1; for (let d = 0; d < 4; d++) gleite(k, i % w, fl(i / w), d, s % e.K, q => { beg[q] = 1; }); }
    for (let y = 1; y < R - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!beg[i]) { if (g[i] === 2 || g[i] === 3) { g[i] = 1; } else if (g[i] === PORTAL || k.key[i]) return null; g[i] = 1; } }
    if (b.art === "spiegel") { let n = 0; for (let i = 0; i < N; i++) if ((g[i] === 2 || g[i] === 3) && lz[i] + 1) n++; if (n < 1) return null; }
    { let s = e.start; for (let z = 0; z < 20; z++) { const d = e.weg.get(s), i = fl(s / e.K), zl = []; const r = gleite(k, i % w, fl(i / w), d, s % e.K, (q, dd) => { zl.push([q, dd]); lz[q] = 1; }); loes.push(zl); if (!r || r.raus) break; s = (r.y * w + r.x) * e.K + r.sl; } }
    if (b.art === "spiegel" && !loes.some(z => z.some(q => g[q[0]] === 2 || g[q[0]] === 3))) return null; if (b.art === "portale" && !loes.some(z => z.some(q => g[q[0]] === PORTAL))) return null;
    k.halt = halt; k.beg = beg; const s0 = fl(e.start / e.K); k.start = s0;
    for (let i = 0; i < N; i++) if (beg[i] && !g[i] && !k.key[i] && i !== s0 && (lz[i] || R0() < 0.55)) k.licht[i] = 1;
    // ---------- Gefahren ----------
    const D = b.D, linie = (q, dd) => { const sx = DX[(dd + 1) % 4], sy = DY[(dd + 1) % 4], l = [q]; for (const v of [1, -1]) { let x = q % w, y = fl(q / w); while (true) { x += sx * v; y += sy * v; const i = y * w + x; if (x <= 0 || x >= w - 1 || g[i] === 1) break; if (g[i] !== 0) return null; v > 0 ? l.push(i) : l.unshift(i); } } return l; };
    const kreuz = []; loes.forEach((z, zi) => z.forEach(([q, dd]) => { if (g[q] === 0 && !halt[q] && !k.key[q]) { const l = linie(q, dd); if (l && l.length < 7 && !l.some(i => halt[i] || ein.has(i)) && (zi > 0 || b.nr > 5)) kreuz.push({ q, l, senk: dd % 2 === 0, zi }); } })); mische(kreuz);
    const takt = n => { const nutz = new Set(), je = {}; for (const c of kreuz) { if (n <= 0) break; if (c.l.some(i => nutz.has(i))) continue; c.l.forEach(i => nutz.add(i)); n--; const J = je[c.zi] || (je[c.zi] = { T: lerp(2.5, 1.75, D) + R0() * 0.3, ph: R0() * 2 }), T = J.T, a = c.l[0], z = c.l[c.l.length - 1]; k.takt.push({ x: a % w, y: fl(a / w), x2: z % w, y2: fl(z / w), senk: c.senk, T, an: lerp(0.36, 0.5, D), ph: J.ph }); } return n; };
    if (b.art === "takt") { if (takt(2 + fl(D * 2.5)) > 0 && !fest && !k.takt.length) return null; } else if (b.art !== "schlicht" && !re && b.nr > 3 && R0() < 0.35 + 0.5 * D) takt(1);
    const bahnen = () => { const l = []; for (const senk of [0, 1]) for (let a = 1; a < (senk ? w - 1 : R - 1); a++) { let c = []; for (let p = 1; p <= (senk ? R - 1 : w - 1); p++) { const i = senk ? p * w + a : a * w + p; if (p < (senk ? R - 1 : w - 1) && g[i] === 0) c.push(i); else { if (c.length >= 3 && !c.includes(s0) && c.some(q => lz[q]) && c.filter(q => halt[q]).length <= 2 && !c.some(q => ein.has(q)) && !loes.some(z => z.some((q, j) => j && c.includes(q[0]) && c.includes(z[j - 1][0])))) l.push({ c, senk }); c = []; } } } return mische(l); };
    const drohne = n => { const nutz = new Set(); for (const q of bahnen()) { if (n <= 0) break; if (q.c.some(i => nutz.has(i))) continue; q.c.forEach(i => nutz.add(i)); n--; const a = q.c[0], z = q.c[q.c.length - 1]; k.drohnen.push({ x: a % w, y: fl(a / w), l: q.c.length - 1, senk: q.senk, v: lerp(2.6, 4.6, D) * (0.9 + R0() * 0.25), ph: R0() * 20, weg: false }); } return n; };
    if (b.art === "drohnen") { drohne(1 + RI(2) + fl(D * 1.6)); if (!k.drohnen.length && !fest) return null; } else if (b.nr > 5 && !re && R0() < 0.2 + 0.45 * D) drohne(1);
    if (b.art === "platten" || (b.nr > 8 && !re && R0() < 0.25)) { const l = mische([...new Set(loes.slice(0, -1).map(z => z.length ? z[z.length - 1][0] : -1))].filter(i => i >= 0 && i !== s0 && halt[i] && g[i] === 0)); k.platten = l.slice(0, b.art === "platten" ? 2 + RI(3) : 1); if (b.art === "platten" && k.platten.length < 2 && !fest) return null; }
    if (b.art === "scanner") { const a = Math.max(3, s0 % w + 2), z = w - 2; if (z - a < 4) return null; k.scan = { a, z, v: lerp(1.5, 2.6, D), ph: R0() * 8, T: 2.6, an: 1.6 }; }
    if (re) { k.kern = { x: 7, y: 4, hp: 3, t: 0 }; k.arme = { n: b.D > 0.6 ? 3 : 2, v: lerp(0.62, 0.95, D) * (R0() < 0.5 ? -1 : 1), ph: R0() * TAU, T: 3.6, an: 2.1 }; }
    if (b.nr % 3 === 2) { const l = e.liste.map(s => fl(s / e.K)).filter(i => i !== s0 && !g[i] && !k.platten.includes(i) && !k.key[i]), i = l.length ? l[RI(l.length)] : -1; if (i >= 0) k.licht[i] = 2; }
    k.t0 = -1; k.raus = [w - 1, k.r1]; return k;
  }
  function baue(sofort) { const r = P.x; while (kammern.length < 2 || kammern[kammern.length - 1].x0 < r + 24) { if (!bau) beginneBau(); let k = null; for (let i = 0; i < (sofort ? 4000 : 14) && !k; i++) k = versuch(bau); if (!k) { if (kammern.length && kammern[kammern.length - 1].x0 > r + 6 && !sofort) return; sofort = true; continue; } kammern.push(k); bau = null; if (malWand) malWand(k); } }
  let malWand = null;

  // ---------- Gefahren (reine Funktionen der Zeit T, damit Tests vorausrechnen können) ----------
  const taktAn = (o, T) => ((T + o.ph) % o.T) < o.an * o.T, taktWarn = (o, T) => { const q = (T + o.ph) % o.T; return clamp((q - (o.T - 0.45)) / 0.45, 0, 1); };
  const pendel = (l, s) => { const q = ((s % (2 * l)) + 2 * l) % (2 * l); return q < l ? q : 2 * l - q; };
  const drohneOrt = (o, T) => pendel(o.l, o.ph + T * o.v);
  const scanX = (o, T) => o.a + pendel(o.z - o.a, o.ph + T * o.v);
  function scanTief(k, x) { const c = clamp(Math.round(x), 1, k.w - 2); let y = 1; while (y < R - 1 && k.g[y * k.w + c] !== WAND) y++; return y; }
  const armAn = (o, T) => (((T % o.T) + o.T) % o.T) < o.an, armWarn = (o, T) => clamp((((T % o.T) + o.T) % o.T - (o.T - 0.6)) / 0.6, 0, 1);
  function armLaenge(k, w) { const c = Math.cos(w), s = Math.sin(w), cx = k.kern.x + 0.5, cy = k.kern.y + 0.5; let r = 1.5 / Math.max(Math.abs(c), Math.abs(s)) + 0.02; while (r < 16) { const x = fl(cx + c * r), y = fl(cy + s * r); if (x <= 0 || y < 0 || x >= k.w - 1 || y >= R || k.g[y * k.w + x] === WAND) break; r += 0.08; } return r; }
  const ARMZ = T => T * 1;
  /** Ist die Stelle (x,y) in Zellen zur Zeit T tödlich? Liefert den Verursacher */
  function gefahr(x, y, T) {
    for (const k of kammern) { const lx = x - k.x0; if (lx < 0.6 || lx > k.w - 1.4) continue;
      for (const o of k.takt) if (!o.weg && taktAn(o, T) && (o.senk ? Math.abs(lx - o.x) < 0.36 && y > o.y - 0.7 && y < o.y2 + 0.7 : Math.abs(y - o.y) < 0.36 && lx > o.x - 0.7 && lx < o.x2 + 0.7)) return o;
      for (const o of k.drohnen) { if (o.weg) continue; const p = drohneOrt(o, T), dx = o.senk ? o.x : o.x + p, dy = o.senk ? o.y + p : o.y; if (Math.abs(lx - dx) < 0.56 && Math.abs(y - dy) < 0.56) return o; }
      if (k.scan && !k.scan.weg && armAn(k.scan, T)) { const s = scanX(k.scan, T); if (Math.abs(lx - s) < 0.36 && y < scanTief(k, s) - 0.5) return k.scan; }
      if (k.arme && !k.arme.weg && armAn(k.arme, T)) { const ax = lx - k.kern.x, ay = y - k.kern.y; for (let i = 0; i < k.arme.n; i++) { const w = k.arme.ph + T * k.arme.v + i * TAU / k.arme.n, c = Math.cos(w), s = Math.sin(w), l = ax * c + ay * s, q = Math.abs(ay * c - ax * s); if (l > 0 && q < 0.33 && l < armLaenge(k, w) + 0.2) return k.arme; } }
    } return null;
  }

  // ---------- Ablauf ----------
  function reset() {
    host = game.host; kammern = []; bauNr = 0; beutel = []; bau = null; zeit = schwer = 0; P.x = 0; P.y = 4; P.d = 0; P.g = 0; warte = []; leben = 3; inv = 0; kraft = 0; zug = serie = 0; letzterHalt = 0; wand = -11; cam = -6.5; kanone = null; kanT = 4; ende = tod = blitz = stoss = platteT = geschafft = 0; platte = null; aus = false; weite = 0; spur.length = 0; ringe.length = 0; for (const f of funken) f.t = 0; stat.kammern = 0; stat.treffer = ""; stat.zuege = stat.licht = 0; fId = -1; baue(true); ak = kammern[0];
  }
  const funke = (x, y, vx, vy, l, r, c) => { const f = funken[fuI = (fuI + 1) % funken.length]; f.x = x; f.y = y; f.vx = vx; f.vy = vy; f.t = f.l = l; f.r = r; f.c = c; };
  const spruehe = (x, y, n, c, v = 9) => { for (let i = 0; i < n; i++) { const w = R0() * TAU, q = v * (0.25 + R0()); funke(x, y, Math.cos(w) * q, Math.sin(w) * q, 0.25 + R0() * 0.5, 3 + R0() * 6, i % 4 ? c : "#ffffff"); } };
  const ring = (x, y, r, c, l = 0.45) => ringe.push({ x, y, r, c, t: l, l });
  const ortX = () => P.x + (P.d >= 0 ? DX[P.d] * P.g : 0), ortY = () => P.y + (P.d >= 0 ? DY[P.d] * P.g : 0);

  function starte() {
    while (warte.length) { const d = warte.shift(); if (sperrt(P.x + DX[d], P.y + DY[d])) { stoss = 0.16; stossD = d; host.sfx(9); serie = 0; continue; }
      P.d = d; P.g = 0; stat.zuege++; zug++; host.sfx(8); platte = null; return; } P.d = -1;
  }
  function halte() {
    const d = P.d; P.d = -1; P.g = 0; stoss = 0.14; stossD = d; letzterHalt = zeit; host.sfx(10); for (let i = 0; i < 7; i++) funke(P.x + DX[d] * 0.45, P.y + DY[d] * 0.45, -DX[d] * 4 * R0() + DY[d] * R1() * 7, -DY[d] * 4 * R0() + DX[d] * R1() * 7, 0.2 + R0() * 0.2, 3 + R0() * 3, "#dffcff");
    if (ak) { const i = P.y * ak.w + P.x - ak.x0; if (ak.platten.includes(i)) { platte = { k: ak, i }; platteT = lerp(1.5, 0.95, ak.D); host.sfx(11); } } starte();
  }
  function ankunft() {
    P.x += DX[P.d]; P.y += DY[P.d]; const k = kammer(P.x); weite = Math.max(weite, P.x);
    if (k && k !== ak) { const v = ak; ak = k; stat.kammern++; host.addScore(5); geschafft = 0.5; blitz = Math.max(blitz, 0.16); host.sfx(13); ring(P.x, P.y, 2.4, "#ffffff"); kanT = k.art === "kanone" ? 1 : 99; if (v) v.fertig = true; }
    if (!k) return; const lx = P.x - k.x0; if (lx === 1 && !k.zu) { k.zu = true; }
    const i = P.y * k.w + lx, l = k.licht[i];
    if (l) { k.licht[i] = 0; if (l === 2) { kraft = 4.5; host.addScore(5); host.sfx(12); blitz = 0.25; ring(P.x, P.y, 4, "#ffd23c", 0.6); spruehe(P.x, P.y, 26, "#ffd23c", 12); } else { host.addScore(1); stat.licht++; serie++; if (serie % 2) host.sfx((serie >> 1) % 8); funke(P.x, P.y, R1() * 3, R1() * 3, 0.3, 5, "#fff3c0"); } }
    if (k.key[i]) { k.hat |= k.key[i]; delete k.key[i]; host.addScore(5); host.sfx(14); ring(P.x, P.y, 2.6, "#c8ff4a", 0.5); spruehe(P.x, P.y, 20, "#c8ff4a"); if (k.kern) kernTreffer(k); else if (k.hat === k.soll) oeffne(k); }
    const z = k.g[i]; if (z === SP1 || z === SP2) { P.d = ABL[z][P.d]; host.sfx(15); ring(P.x, P.y, 1.1, "#ffffff", 0.25); for (let q = 0; q < 6; q++) funke(P.x, P.y, DX[P.d] * 8 * R0() + R1() * 3, DY[P.d] * 8 * R0() + R1() * 3, 0.25, 4, "#dff4ff"); }
    else if (z === PORTAL) { const q = k.portal[0] === i ? k.portal[1] : k.portal[0]; ring(P.x, P.y, 1.6, "#b58cff"); spur.push(null); P.x = k.x0 + q % k.w; P.y = fl(q / k.w); ring(P.x, P.y, 1.6, "#b58cff"); spruehe(P.x, P.y, 12, "#b58cff", 6); host.sfx(16); }
    if (sperrt(P.x + DX[P.d], P.y + DY[P.d])) halte();
  }
  function oeffne(k) { k.auf = 0.01; host.sfx(13); host.shake(0.25); ring(k.x0 + k.w - 1, k.r1, 2, "#c8ff4a", 0.5); }
  function kernTreffer(k) { k.kern.hp--; k.kern.t = 0.5; host.shake(0.5); host.sfx(18); if (k.kern.hp > 0) return; k.arme.weg = true; k.kern.tot = 0.01; host.addScore(25); host.sfx(20); blitz = 0.6; host.shake(1); const x = k.x0 + 7, y = 4; for (let i = 0; i < 4; i++) ring(x, y, 4 + i * 3, ["#ffffff", "#ffd23c", "#ff5470", "#ffd23c"][i], 0.5 + i * 0.16); spruehe(x, y, 90, "#ffd23c", 20); if (leben < 3) { leben++; host.sfx(12); } oeffne(k); }

  function treffer(o, art) {
    if (inv > 0 || tod || aus) return; stat.treffer += art; leben--; inv = 1.6; host.shake(0.9); host.sfx(17); blitz = 0.4; serie = 0; const x = ortX(), y = ortY(); ring(x, y, 3, "#ff2347", 0.5); spruehe(x, y, 34, "#ff2347", 14); if (leben <= 0) { tod = 0.01; host.sfx(19); P.d = -1; warte.length = 0; spruehe(x, y, 70, "#bffbff", 18); }
  }
  function update(dt) {
    if (aus) return; zeit += dt; blitz = Math.max(0, blitz - dt); stoss = Math.max(0, stoss - dt); geschafft = Math.max(0, geschafft - dt); inv = Math.max(0, inv - dt); kraft = Math.max(0, kraft - dt);
    for (const f of funken) if (f.t > 0) { f.t -= dt; f.x += f.vx * dt; f.y += f.vy * dt; f.vx *= 1 - 3 * dt; f.vy *= 1 - 3 * dt; } for (let i = ringe.length - 1; i >= 0; i--) if ((ringe[i].t -= dt) <= 0) ringe.splice(i, 1);
    for (const k of kammern) { if (k.auf) k.auf = Math.min(1, k.auf + dt * 4); if (k.zu) k.zuT = Math.min(1, k.zuT + dt * 6); if (k.kern) { k.kern.t = Math.max(0, k.kern.t - dt); if (k.kern.tot) k.kern.tot = Math.min(1, k.kern.tot + dt * 1.4); } }
    if (tod) { tod += dt; wand += dt * 34; if (tod > 1.15) { aus = true; host.gameOver(); } return; }
    // Bewegung in kleinen Schritten: Nichts wird übersprungen
    if (P.d < 0) { if (warte.length) starte(); } let rest = TEMPO * dt;
    while (rest > 0) { const s = Math.min(rest, 0.2); rest -= s; if (P.d >= 0) { P.g += s; if (P.g >= 1) { const u = P.g - 1; P.g = 0; ankunft(); if (P.d >= 0) P.g = u; } } if (P.d >= 0 || rest <= 0) pruefeTreffer(); if (tod) return; }
    spur.push({ x: ortX(), y: ortY(), t: zeit }); while (spur.length && (!spur[0] || spur[0].t < zeit - 0.26)) spur.shift();
    if (platte) { platteT -= dt; if (platteT <= 0) { const k = platte.k, x = k.x0 + platte.i % k.w, y = fl(platte.i / k.w); ring(x, y, 1.6, "#ff2347"); spruehe(x, y, 22, "#ff2347"); host.sfx(18); platte = null; if (!kraft) treffer(null, "P"); } }
    // Kanone: zielt auf die Zeile oder Spalte, warnt, feuert durch alle Wände
    if (ak && ak.art === "kanone") { if (!kanone) { kanT -= dt; if (kanT <= 0) { const q = R0() < 0.5; kanone = { zeile: q, p: q ? P.y : P.x, t: lerp(1.25, 0.9, ak.D), an: 0 }; host.sfx(11); } } }
    if (kanone) { kanone.t -= dt; if (!kanone.an && kanone.t <= 0) { kanone.an = 1; kanone.t = 0.3; host.sfx(18); host.shake(0.5); } else if (kanone.an && kanone.t <= 0) { kanone = null; kanT = lerp(1.5, 0.8, ak ? ak.D : 0); } if (kanone && kanone.an && !kraft && Math.abs((kanone.zeile ? ortY() : ortX()) - kanone.p) < 0.45) treffer(null, "K"); }
    // Laserwand: folgt immer spürbar, im Reaktor wartet sie am Eingang
    const px = ortX(), abst = px - wand; wandV = (1.25 + 1.75 * (1 - Math.exp(-zeit / 55)) + 0.006 * zeit) * clamp(0.55 + abst / 16, 0.6, 1.25) * (zeit < 2.5 ? 0 : clamp((zeit - 2.5) / 9, 0, 1)); let w = wand + wandV * dt; if (ak && ak.kern && !ak.auf) w = Math.min(w, Math.max(wand, ak.x0 - 0.6)); wand = Math.max(w, px - 13.5);
    if (px - wand < 0.55) { if (inv <= 0) { treffer(null, "W"); } wand = Math.min(wand, px - 7); }
    schwer = clamp(stat.kammern / 16, 0, 1); cam += (px - 7.2 - cam) * Math.min(1, dt * 6.5);
    while (kammern.length > 3 && kammern[1].x0 + kammern[1].w < Math.min(wand, cam) - 2) kammern.shift(); baue(false);
  }
  function pruefeTreffer() { const x = ortX(), y = ortY(); const o = inv > 0 && !kraft ? null : gefahr(x, y, zeit); if (!o) return; if (kraft > 0) { if (o.weg || ak.arme === o) return; o.weg = true; host.addScore(10); host.sfx(18); host.shake(0.35); ring(x, y, 2.4, "#ffd23c"); spruehe(x, y, 30, "#ff5470", 13); return; } treffer(o, ak.scan === o ? "S" : ak.arme === o ? "A" : o.T ? "T" : "D"); }

  // ---------- Eingabe: Richtung zählt, sobald der Finger weit genug ist; weiterwischen ohne Absetzen geht auch ----------
  let fId = -1, fx = 0, fy = 0, fd = -1;
  function touchDown(id, x, y) { fId = id; fx = x; fy = y; fd = -1; }
  function touchMove(id, x, y) { if (id !== fId) return; const a = x - fx, b = y - fy, th = host.u * 0.034, m = Math.max(Math.abs(a), Math.abs(b)); if (m < th) return; if (Math.min(Math.abs(a), Math.abs(b)) > m * 0.8 && m < th * 2) return; const d = Math.abs(a) > Math.abs(b) ? (a > 0 ? 0 : 2) : (b > 0 ? 1 : 3); fx = x; fy = y; if (d === fd) return; fd = d; if (tod || aus) return; if (warte.length > 1) warte.length = 1; warte.push(d); }
  function touchUp(id, x, y) { touchMove(id, x, y); if (id === fId) fId = -1; }
  /** Beste Richtung vom aktuellen Halt aus (für den Wegweiser am Anfang und die Testspieler) */
  function rat() { if (P.d >= 0 || !ak) return -1; const s = (P.y * ak.w + P.x - ak.x0) * ak.K + ak.hat, d = ak.weg.get(s); return d === undefined ? -1 : d; }

  // ---------- Farben: Rot tötet immer, helles Gold sammelt man, Limette öffnet ----------
  const ROT = "#ff2347", GOLD = "#ffd23c", LICHT = "#fff3c0", LIM = "#c8ff4a";
  const FB = [{ k: "#00dcff", w: "#0b2a44", w2: "#123e5e", b: "#040a16", b2: "#081426" }, { k: "#9a7bff", w: "#22164a", w2: "#332268", b: "#080414", b2: "#110a26" }, { k: "#35e6b4", w: "#0a3532", w2: "#125048", b: "#03100f", b2: "#071f1c" }, { k: "#5aa2ff", w: "#12245a", w2: "#1c377e", b: "#040817", b2: "#09122c" }, { k: "#e48bff", w: "#35164a", w2: "#4d2268", b: "#0c0414", b2: "#190a26" }];
  const hatOC = typeof OffscreenCanvas !== "undefined", mk = (w, h) => new OffscreenCanvas(w, h), pool = []; const schein = {};
  function glut(f) { if (!hatOC) return null; if (schein[f]) return schein[f]; const o = mk(128, 128), c = o.getContext("2d"), g = c.createRadialGradient(64, 64, 2, 64, 64, 64); g.addColorStop(0, f); g.addColorStop(0.35, f + "66"); g.addColorStop(1, f + "00"); c.fillStyle = g; c.fillRect(0, 0, 128, 128); return schein[f] = o; }
  const gl = (c, f, x, y, r, a = 1) => { const g = glut(f), v = c.globalAlpha; c.globalAlpha = v * a; if (g) c.drawImage(g, x - r, y - r, r * 2, r * 2); else { c.globalAlpha = v * a * 0.25; c.fillStyle = f; c.beginPath(); c.arc(x, y, r * 0.7, 0, TAU); c.fill(); } c.globalAlpha = v; };
  const sb = (c, f, x, y, r) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); };

  /** Wände, Boden und Spiegel einer Kammer: einmal vorgezeichnet */
  function zeichneWand(c, k) {
    const F = FB[k.farbe % FB.length], { w, g } = k, W = w * CS, istW = (x, y) => x < 0 || y < 0 || x >= w || y >= R || g[y * w + x] === WAND; c.clearRect(0, 0, W, R * CS); c.globalAlpha = 1; c.fillStyle = F.b; c.fillRect(0, 0, W, R * CS);
    for (let y = 0; y < R; y++) for (let x = 0; x < w; x++) { if (istW(x, y)) continue; const X = x * CS, Y = y * CS; c.fillStyle = F.b2; c.fillRect(X + 2, Y + 2, CS - 4, CS - 4); c.fillStyle = F.k; c.globalAlpha = 0.07; c.fillRect(X + CS / 2 - 1, Y, 2, CS); c.fillRect(X, Y + CS / 2 - 1, CS, 2); c.globalAlpha = 1; }
    for (const [d, a] of [[13, 0.1], [7, 0.24], [3, 1]]) { c.globalAlpha = a; c.fillStyle = F.k; for (let y = 0; y < R; y++) for (let x = 0; x < w; x++) if (istW(x, y)) c.fillRect(x * CS - d, y * CS - d, CS + 2 * d, CS + 2 * d); } c.globalAlpha = 1;
    c.fillStyle = F.w; for (let y = 0; y < R; y++) for (let x = 0; x < w; x++) if (istW(x, y)) c.fillRect(x * CS, y * CS, CS + 0.5, CS + 0.5);
    for (let y = 0; y < R; y++) for (let x = 0; x < w; x++) { if (!istW(x, y)) continue; const X = x * CS, Y = y * CS, q = (x * 7 + y * 13 + k.nr * 5) % 7; c.fillStyle = F.w2; if (!istW(x, y + 1)) c.fillRect(X, Y + CS - 12, CS, 9); if (q < 2) { c.fillRect(X + 16, Y + 20, 40, 5); c.fillRect(X + 16, Y + 34, 24, 5); } else if (q === 2) { c.fillRect(X + 22, Y + 22, 28, 28); c.fillStyle = F.w; c.fillRect(X + 28, Y + 28, 16, 16); } else if (q === 3) { c.fillRect(X + 34, Y, 4, CS); c.fillRect(X + 28, Y + 30, 16, 12); } else if (q === 4) { c.fillRect(X, Y + 34, CS, 4); } }
    c.lineCap = "round"; for (let i = 0; i < g.length; i++) if (g[i] === SP1 || g[i] === SP2) { const x = (i % w + 0.5) * CS, y = (fl(i / w) + 0.5) * CS, s = g[i] === SP1 ? -1 : 1, r = 27; for (const [lw, f, a] of [[20, "#bfe8ff", 0.16], [11, "#7fb9e6", 1], [5, "#ffffff", 1]]) { c.globalAlpha = a; c.strokeStyle = f; c.lineWidth = lw; c.beginPath(); c.moveTo(x - r, y - r * s); c.lineTo(x + r, y + r * s); c.stroke(); } c.globalAlpha = 1; }
  }
  malWand = k => { if (!hatOC) return; k.bild = pool.pop() || mk(15 * CS, R * CS); zeichneWand(k.bild.getContext("2d"), k); };

  const X = x => (x - cam + 0.5) * CS, Y = y => OY + (y + 0.5) * CS;
  /** Ein Laserstrahl zwischen zwei Punkten: a = 0..1 Stärke */
  function strahl(c, x1, y1, x2, y2, br, a) { const z = 0.85 + 0.15 * Math.sin(zeit * 50); c.strokeStyle = ROT; c.lineCap = "butt"; for (const [w, q] of [[3.4, 0.14], [2.1, 0.26], [1, 1]]) { c.globalAlpha = a * q; c.lineWidth = br * w * z; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); } c.strokeStyle = "#ffe3e8"; c.globalAlpha = a; c.lineWidth = br * 0.42; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.globalAlpha = 1; }
  function zielstrich(c, x1, y1, x2, y2, warn) { c.strokeStyle = ROT; c.lineCap = "butt"; c.globalAlpha = 0.2 + 0.8 * warn; c.lineWidth = 2 + 3 * warn; if (warn === 0 && c.setLineDash) c.setLineDash([7, 11]); c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); if (c.setLineDash) c.setLineDash([]); c.globalAlpha = 1; }
  function sender(c, x, y, an, warn) { c.fillStyle = "#1a0810"; c.fillRect(x - 15, y - 15, 30, 30); c.strokeStyle = an || warn ? ROT : "#8a2a3c"; c.lineWidth = 4; c.strokeRect(x - 15, y - 15, 30, 30); sb(c, an ? "#ffffff" : warn ? ROT : "#5c1826", x, y, 7); if (an || warn) gl(c, ROT, x, y, 30 + 16 * warn, 0.8); }

  function kammerBild(c, k) {
    const ox = k.x0 - cam, W = host.w; if (ox * CS > W + 20 || (ox + k.w) * CS < -20) return; const w = k.w, xx = i => X(k.x0 + i % w), yy = i => Y(fl(i / w));
    if (k.bild) c.drawImage(k.bild, 0, 0, w * CS, R * CS, ox * CS, OY, w * CS, R * CS); else { c.save(); c.translate(ox * CS, OY); zeichneWand(c, k); c.restore(); }
  }
  function kammerInhalt(c, k) {
    const ox = k.x0 - cam, W = host.w; if (ox * CS > W + 20 || (ox + k.w) * CS < -20) return; const w = k.w, F = FB[k.farbe % FB.length], xx = i => X(k.x0 + i % w), yy = i => Y(fl(i / w));
    // Lichter
    const pu = 0.5 + 0.5 * Math.sin(zeit * 5); for (let i = 0; i < k.licht.length; i++) { const l = k.licht[i]; if (!l) continue; const x = xx(i), y = yy(i); if (x < -40 || x > W + 40) continue; if (l === 1) { gl(c, GOLD, x, y, 17, 0.5); sb(c, LICHT, x, y, 5.5); } else { gl(c, GOLD, x, y, 52 + 8 * pu, 0.9); c.fillStyle = GOLD; c.beginPath(); for (let q = 0; q < 10; q++) { const r = q % 2 ? 11 : 24, a = zeit * 1.6 + q * TAU / 10; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.fill(); sb(c, "#ffffff", x, y, 8); } }
    // Schlüsselkristalle
    for (const s in k.key) { const i = +s, x = xx(i), y = yy(i) + Math.sin(zeit * 4 + i) * 4; gl(c, LIM, x, y, 50 + 10 * pu, 0.9); c.fillStyle = LIM; c.beginPath(); c.moveTo(x, y - 25); c.lineTo(x + 17, y); c.lineTo(x, y + 25); c.lineTo(x - 17, y); c.fill(); c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(x, y - 17); c.lineTo(x + 6, y); c.lineTo(x, y + 8); c.lineTo(x - 9, y); c.fill(); }
    if (k.portal) for (const i of k.portal) { const x = xx(i), y = yy(i); gl(c, "#b58cff", x, y, 48, 0.9); c.strokeStyle = "#e6d8ff"; c.lineCap = "round"; for (let q = 0; q < 3; q++) { c.globalAlpha = 1 - q * 0.25; c.lineWidth = 5 - q; const a = -zeit * (3 + q) + q * 2; c.beginPath(); c.arc(x, y, 27 - q * 8, a, a + 4.2); c.stroke(); } c.globalAlpha = 1; }
    // Fallplatten
    for (const i of k.platten) { const x = xx(i), y = yy(i), a = platte && platte.k === k && platte.i === i, q = a ? 1 - platteT / lerp(1.5, 0.95, k.D) : 0; c.strokeStyle = ROT; c.globalAlpha = 0.75; c.lineWidth = 4; c.strokeRect(x - 27, y - 27, 54, 54); c.globalAlpha = 0.16 + 0.5 * q; c.fillStyle = ROT; c.fillRect(x - 27, y - 27, 54, 54); c.globalAlpha = 1; for (const [a1, b1] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) sb(c, a ? "#ffffff" : ROT, x + a1 * 27, y + b1 * 27, 5); if (a) { c.strokeStyle = "#ffffff"; c.lineWidth = 7; c.beginPath(); c.arc(x, y, 42, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - q)); c.stroke(); } }
    // Taktlaser
    for (const o of k.takt) { if (o.weg) continue; const e = CS * 0.5, x1 = X(k.x0 + o.x) - (o.senk ? 0 : e), y1 = Y(o.y) - (o.senk ? e : 0), x2 = X(k.x0 + o.x2) + (o.senk ? 0 : e), y2 = Y(o.y2) + (o.senk ? e : 0), an = taktAn(o, zeit), wa = an ? 0 : taktWarn(o, zeit); if (an) strahl(c, x1, y1, x2, y2, 13, 1); else zielstrich(c, x1, y1, x2, y2, wa); sender(c, x1, y1, an, wa); sender(c, x2, y2, an, wa); }
    // Scanner: fährt an der Decke, Wände werfen Schatten
    if (k.scan && !k.scan.weg) { const s = scanX(k.scan, zeit), x = X(k.x0 + s), y2 = Y(scanTief(k, s)) - CS / 2, y1 = OY + CS * 0.5; c.fillStyle = "#3a1020"; c.fillRect(X(k.x0 + k.scan.a) - 20, OY + CS * 0.42, (k.scan.z - k.scan.a) * CS + 40, 8); const an = armAn(k.scan, zeit), wa = an ? 0 : armWarn(k.scan, zeit); if (y2 > OY + CS) { if (an) { strahl(c, x, y1, x, y2, 15, 1); gl(c, ROT, x, y2, 44, 0.9); } else zielstrich(c, x, y1, x, y2, wa); } sender(c, x, y1, an, wa); const v = Math.sign(scanX(k.scan, zeit + 0.02) - s); c.strokeStyle = "#ff8a9c"; c.lineWidth = 4; c.lineCap = "round"; c.beginPath(); c.moveTo(x + v * 24, y1 - 8); c.lineTo(x + v * 32, y1); c.lineTo(x + v * 24, y1 + 8); c.stroke(); }
    // Drohnen
    for (const o of k.drohnen) { if (o.weg) continue; const p = drohneOrt(o, zeit), x = X(k.x0 + o.x + (o.senk ? 0 : p)), y = Y(o.y + (o.senk ? p : 0)), v = Math.sign(drohneOrt(o, zeit + 0.02) - p); c.strokeStyle = ROT; c.globalAlpha = 0.28; c.lineWidth = 2; c.beginPath(); c.moveTo(X(k.x0 + o.x), Y(o.y)); c.lineTo(X(k.x0 + o.x + (o.senk ? 0 : o.l)), Y(o.y + (o.senk ? o.l : 0))); c.stroke(); c.globalAlpha = 1; gl(c, ROT, x, y, 52, 0.85); c.fillStyle = "#26060f"; c.strokeStyle = ROT; c.lineWidth = 5; c.beginPath(); for (let q = 0; q < 8; q++) { const r = q % 2 ? 19 : 29, a = zeit * 3 + q * TAU / 8; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); sb(c, "#ffffff", x, y, 11); sb(c, ROT, x + (o.senk ? 0 : v * 4), y + (o.senk ? v * 4 : 0), 6); }
    // Reaktor
    if (k.kern) { const x = X(k.x0 + 7), y = Y(4), t = k.kern.tot || 0; if (!t) { const an = armAn(k.arme, zeit), wa = armWarn(k.arme, zeit); for (let i = 0; i < k.arme.n; i++) { const a = k.arme.ph + zeit * k.arme.v + i * TAU / k.arme.n, l = armLaenge(k, a) * CS, x1 = x + Math.cos(a) * 70, y1 = y + Math.sin(a) * 70, x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; if (an) { strahl(c, x1, y1, x2, y2, 14, 1); gl(c, ROT, x2, y2, 40, 0.9); } else zielstrich(c, x1, y1, x2, y2, wa); } const r = 78 + 5 * Math.sin(zeit * 7) + 20 * k.kern.t; gl(c, ROT, x, y, r * 2, 0.75); c.fillStyle = "#1c0710"; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.strokeStyle = ROT; c.lineWidth = 7; c.stroke(); for (let i = 0; i < 3; i++) { c.strokeStyle = i < k.kern.hp ? "#ff8a9c" : "#40202a"; c.lineWidth = 11; c.lineCap = "round"; c.beginPath(); c.arc(x, y, 56, zeit * 1.3 + i * TAU / 3 + 0.25, zeit * 1.3 + (i + 1) * TAU / 3 - 0.25); c.stroke(); } sb(c, k.kern.t > 0 ? "#ffffff" : ROT, x, y, 27 + 5 * Math.sin(zeit * 11)); sb(c, "#ffffff", x, y, 13); } else if (t < 1) { c.globalAlpha = 1 - t; sb(c, "#ffffff", x, y, 90 + 420 * t); c.globalAlpha = 1; } else { sb(c, "#1a1016", x, y, 66); c.strokeStyle = "#4a2a34"; c.lineWidth = 6; c.beginPath(); c.arc(x, y, 66, 0, TAU); c.stroke(); } }
    // Türen: verschlossener Ausgang in Limette, hinter dem Spieler schließt das Schott
    if (k.soll && k.auf < 1) { const x = X(k.x0 + w - 1), y = Y(k.r1), q = k.auf * CS * 0.5; c.fillStyle = LIM; gl(c, LIM, x, y, 56, 0.5 * (1 - k.auf)); for (let i = -1; i < 2; i++) { c.fillRect(x + i * 17 - 4, y - CS / 2, 8, CS / 2 - q); c.fillRect(x + i * 17 - 4, y + q, 8, CS / 2 - q); } }
    else { const x = X(k.x0 + w - 1), y = Y(k.r1), n = (zeit * 2.4) % 1; c.strokeStyle = "#ffffff"; c.lineCap = "round"; c.lineJoin = "round"; c.lineWidth = 6; for (let i = 0; i < 2; i++) { c.globalAlpha = 0.25 + 0.6 * Math.max(0, Math.sin((n - i * 0.3) * Math.PI)); c.beginPath(); c.moveTo(x - 18 + i * 20, y - 13); c.lineTo(x - 6 + i * 20, y); c.lineTo(x - 18 + i * 20, y + 13); c.stroke(); } c.globalAlpha = 1; }
    if (k.zu) { const x = X(k.x0), y = Y(k.r0), q = CS * 0.5 * k.zuT; c.fillStyle = F.w2; c.fillRect(x - CS / 2, y - CS / 2, CS, q); c.fillRect(x - CS / 2, y + CS / 2 - q, CS, q); c.fillStyle = F.k; c.fillRect(x - CS / 2, y - CS / 2 + q - 4, CS, 4); c.fillRect(x - CS / 2, y + CS / 2 - q, CS, 4); }
  }

  function laserwand(c) { const x = X(wand) + CS * 0.5, W = host.w; if (x < -60) { const q = clamp(1 - (-60 - x) / (CS * 5), 0, 1); if (q > 0 && !tod) { c.globalAlpha = 0.34 * q; c.fillStyle = ROT; c.fillRect(0, OY, 26, R * CS); c.globalAlpha = 0.5 * q; c.fillRect(0, OY, 9, R * CS); c.globalAlpha = 1; } return; }
    c.fillStyle = "#14040a"; c.globalAlpha = 0.8; c.fillRect(0, 0, x, 720); c.globalAlpha = 1; c.fillStyle = ROT; for (let i = 0; i < 14; i++) { const h = ((i * 137 + zeit * (180 + i * 23)) % 760) - 20, l = 60 + (i * 53) % 190; c.globalAlpha = 0.16; c.fillRect(x - l - 10, h, l, 3); } c.globalAlpha = 1;
    for (let i = 0; i < 3; i++) { c.globalAlpha = 0.12; c.fillRect(x - 12 - i * 22, 0, 30 + i * 44, 720); } c.globalAlpha = 1; strahl(c, x, 0, x, 720, 22, 1); c.fillStyle = "#ffe3e8"; for (let i = 0; i < 9; i++) { const h = (i * 89 + zeit * 420) % 740 - 10; c.globalAlpha = 0.8; c.fillRect(x + 8 + (i * 31) % 22, h, 5, 16); } c.globalAlpha = 1; if (x > 30) for (const y of [OY + 8, OY + R * CS - 8]) sender(c, x, y, true, 0); }

  function kugel(c) {
    const px = X(ortX()), py = Y(ortY()), kr = kraft > 0, f = kr ? GOLD : "#00e5ff"; c.lineCap = "round";
    if (spur.length > 1) for (const [w, a, q] of [[46, 0.2, f], [26, 0.5, f], [10, 1, "#ffffff"]]) { c.strokeStyle = q; for (let i = 1; i < spur.length; i++) { const u = spur[i - 1], v = spur[i]; if (!u || !v) continue; const k = i / spur.length; c.globalAlpha = a * k * k; c.lineWidth = w * k; c.beginPath(); c.moveTo(X(u.x), Y(u.y)); c.lineTo(X(v.x), Y(v.y)); c.stroke(); } } c.globalAlpha = 1;
    if (tod) return; if (inv > 0 && !kr && fl(zeit * 16) % 2) c.globalAlpha = 0.35; const q = stoss / 0.16, sx = 1 - (stossD % 2 === 0 ? 0.34 : -0.24) * q + (P.d >= 0 && P.d % 2 === 0 ? 0.3 : 0), sy = 1 - (stossD % 2 === 0 ? -0.24 : 0.34) * q + (P.d >= 0 && P.d % 2 === 1 ? 0.3 : 0), r = 22, vx = stoss > 0 && P.d < 0 ? DX[stossD] * 9 * q : 0, vy = stoss > 0 && P.d < 0 ? DY[stossD] * 9 * q : 0; gl(c, f, px, py, 78 + 6 * Math.sin(zeit * 8), 0.95);
    c.save(); c.translate(px + vx, py + vy); c.scale(sx, sy); sb(c, f, 0, 0, r + 4); sb(c, "#ffffff", 0, 0, r - 3); const d = P.d >= 0 ? P.d : stossD; c.fillStyle = "#08303c"; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(DX[d] * 5 + s * 7, DY[d] * 5 - 1, 3.4, zeit % 3.4 < 0.12 ? 0.8 : 5.4, 0, 0, TAU); c.fill(); } c.restore();
    for (let i = 0; i < leben - 1; i++) { const a = zeit * 3.2 + i * TAU / Math.max(1, leben - 1); sb(c, "#ffffff", px + Math.cos(a) * 41, py + Math.sin(a) * 41, 6.5); gl(c, "#00e5ff", px + Math.cos(a) * 41, py + Math.sin(a) * 41, 17, 0.9); }
    if (kr) { c.strokeStyle = GOLD; c.lineWidth = 6; c.beginPath(); c.arc(px, py, 50, -Math.PI / 2, -Math.PI / 2 + TAU * kraft / 4.5); c.stroke(); } c.globalAlpha = 1;
  }
  /** Wegweiser ohne Text: wischende Hand und Pfeile in die Richtung, die weiterführt */
  function weiser(c) { const r = rat(); if (r < 0 || tod) return; const wz = zeit - letzterHalt, a = stat.zuege < 4 ? clamp(wz * 6, 0, 1) : ak && ak.nr < 4 ? clamp((wz - 2.2) * 3, 0, 1) : 0; if (a <= 0) return; if (platte) return; const px = X(P.x), py = Y(P.y), vx = DX[r], vy = DY[r]; c.strokeStyle = "#ffffff"; c.lineCap = "round"; c.lineJoin = "round"; c.lineWidth = 9; for (let i = 0; i < 3; i++) { const q = (i + zeit * 3.4) % 3, l = 56 + q * 34; c.globalAlpha = a * Math.min(1, q * 2, 3 - q); c.beginPath(); c.moveTo(px + vx * (l - 11) - vy * 17, py + vy * (l - 11) - vx * 17); c.lineTo(px + vx * l, py + vy * l); c.lineTo(px + vx * (l - 11) + vy * 17, py + vy * (l - 11) + vx * 17); c.stroke(); }
    const q = (zeit * 1.1) % 1, s = smooth(clamp(q * 1.6, 0, 1)), hx = host.w * 0.66 + vx * (s - 0.5) * 210, hy = 400 + vy * (s - 0.5) * 210, h = a * clamp((1 - q) * 5, 0, 1); c.globalAlpha = h * 0.3; c.lineWidth = 26; c.beginPath(); c.moveTo(host.w * 0.66 - vx * 105, 400 - vy * 105); c.lineTo(hx, hy); c.stroke(); c.save(); c.translate(hx, hy); c.fillStyle = "#ffffff"; c.globalAlpha = h * 0.3; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.fill(); c.globalAlpha = h * 0.96; c.beginPath(); c.arc(0, 8, 15, Math.PI, 0); c.lineTo(15, 62); c.quadraticCurveTo(52, 64, 48, 100); c.lineTo(40, 132); c.lineTo(-16, 132); c.lineTo(-42, 88); c.quadraticCurveTo(-34, 74, -15, 88); c.closePath(); c.fill(); c.restore(); c.globalAlpha = 1; }

  function render(c) {
    if (!host) host = game.host; const W = host.w, H = host.h; c.globalAlpha = 1; c.fillStyle = FB[(ak ? ak.farbe : 0) % FB.length].w; c.fillRect(0, 0, W, H); if (!ak) return;
    for (const k of kammern) kammerBild(c, k); for (const k of kammern) kammerInhalt(c, k);
    if (kanone) { const z = kanone.zeile, p = z ? Y(kanone.p) : X(kanone.p), x1 = z ? 0 : p, y1 = z ? p : OY, x2 = z ? W : p, y2 = z ? p : OY + R * CS; if (kanone.an) strahl(c, x1, y1, x2, y2, 34, 1); else { const q = clamp(1 - kanone.t / 1.25, 0, 1); c.fillStyle = ROT; c.globalAlpha = 0.12 + 0.2 * q * (0.5 + 0.5 * Math.sin(zeit * 30)); if (z) c.fillRect(0, p - 32, W, 64); else c.fillRect(p - 32, OY, 64, R * CS); c.globalAlpha = 1; zielstrich(c, x1, y1, x2, y2, 0.25 + 0.75 * q); } }
    // Stromausfall: nur ein Lichtkreis um die Kugel, Laser leuchten weiter
    if (ak.art === "dunkel" && !tod && hatOC) { const x = X(ortX()), y = Y(ortY()), a = clamp((ortX() - ak.x0) / 2, 0, 1) * clamp((ak.x0 + ak.w - 1.5 - ortX()) / 1.5, 0, 1) * 0.3 + 0.62; const g = c.createRadialGradient(x, y, CS * 1.7, x, y, CS * 5.2); g.addColorStop(0, "rgba(1,2,8,0)"); g.addColorStop(1, "rgba(1,2,8," + a.toFixed(2) + ")"); c.fillStyle = g; c.fillRect(0, 0, W, H); for (const o of ak.takt) if (!o.weg && taktAn(o, zeit)) strahl(c, X(ak.x0 + o.x), Y(o.y) - (o.senk ? 36 : 0), X(ak.x0 + o.x2), Y(o.y2) + (o.senk ? 36 : 0), 13, 1); }
    kugel(c); laserwand(c);
    for (const r of ringe) { const k = 1 - r.t / r.l; c.globalAlpha = 1 - k; c.strokeStyle = r.c; c.lineWidth = 10 * (1 - k) + 2; c.beginPath(); c.arc(X(r.x), Y(r.y), r.r * CS * 0.5 * (0.3 + 0.7 * Math.sqrt(k)), 0, TAU); c.stroke(); }
    for (const f of funken) if (f.t > 0) { c.globalAlpha = f.t / f.l; c.fillStyle = f.c; const r = f.r * (0.4 + 0.6 * f.t / f.l); c.fillRect(X(f.x) - r / 2, Y(f.y) - r / 2, r, r); } c.globalAlpha = 1;
    weiser(c); if (blitz > 0) { c.globalAlpha = Math.min(0.5, blitz); c.fillStyle = inv > 1.2 ? ROT : "#ffffff"; c.fillRect(0, 0, W, H); } c.globalAlpha = 1;
    // Leben oben links
    for (let i = 0; i < 3; i++) { const x = 46 + i * 46; if (i < leben) { gl(c, "#00e5ff", x, 36, 27, 0.8); sb(c, "#ffffff", x, 36, 11); } else { c.strokeStyle = "rgba(255,255,255,.35)"; c.lineWidth = 3; c.beginPath(); c.arc(x, 36, 10, 0, TAU); c.stroke(); } }
  }

  const ton = (wave, f0, f1, dur, vol, x) => Object.assign({ wave, f0, f1, dur, vol }, x);
  const SFX = [0, 2, 4, 7, 9, 12, 14, 16].map(n => { const f = 523.25 * Math.pow(2, n / 12); return ton(Wave.TRI, f, f * 1.01, 0.07, 0.17); }).concat([
    ton(Wave.SINE, 260, 900, 0.1, 0.16, { noise: 0.12 }),                     // 8 Sausen
    ton(Wave.PULSE25, 170, 130, 0.07, 0.14),                                  // 9 gegen die Wand gewischt
    ton(Wave.TRI, 210, 90, 0.07, 0.24, { noise: 0.25 }),                      // 10 Aufprall
    ton(Wave.PULSE12, 880, 880, 0.24, 0.16, { arp: [0, 0, 5] }),              // 11 Warnung
    ton(Wave.SAW, 440, 440, 0.42, 0.24, { arp: [0, 4, 7, 12, 16, 19] }),      // 12 Kraftstern, neues Leben
    ton(Wave.PULSE25, 523, 523, 0.3, 0.2, { arp: [0, 7, 12] }),               // 13 neue Kammer, Tür
    ton(Wave.SINE, 784, 784, 0.34, 0.26, { arp: [0, 5, 9, 12] }),             // 14 Schlüsselkristall
    ton(Wave.SINE, 1500, 2300, 0.08, 0.16),                                   // 15 Spiegel
    ton(Wave.SINE, 300, 1400, 0.22, 0.2, { vibrato: 0.6 }),                   // 16 Portal
    ton(Wave.SAW, 420, 70, 0.4, 0.32, { noise: 0.5, crush: 0.5 }),            // 17 Treffer
    ton(Wave.SAW, 300, 55, 0.34, 0.28, { noise: 0.45, crush: 0.6 }),          // 18 Laser feuert, Drohne zerplatzt
    ton(Wave.SAW, 900, 40, 1, 0.35, { noise: 0.6, crush: 0.4 }),              // 19 Ende
    ton(Wave.NOISE, 500, 60, 0.9, 0.4, { noise: 1, crush: 0.3 })]);           // 20 Reaktor explodiert

  const game = {
    info: { id: 12, key: "laserlabyrinth", title: "Laser Labyrinth", inspiredBy: "Pac-Man (1980), Tomb of the Mask (2016)",
      howToDe: "Wische: Du saust bis zur Wand. Alles Rote ist gefährlich.", howToEn: "Swipe to dash to the next wall. Everything red is deadly." },
    theme: { bg: "#05030f", panel: "rgba(20,10,46,0.8)", text: "#e8f6ff", accent: "#00f0ff", accent2: "#ff2bd6", font: "bold monospace" },
    portrait: false,
    song: { bpm: 132, bpmMax: 172, root: 57, scale: Scales.HARM_MINOR, progression: [0, 5, 3, 4, 0, 5, 1, 4], leadWave: Wave.PULSE12, bassWave: Wave.TRI, arpWave: Wave.PULSE25, drums: Drums.BREAK, bassStyle: BassStyle.ARP, swing: 0, density: 0.62, leadOctave: 1, echo: 0.28, vibrato: 0.2, seed: 1980 },
    sfx: SFX, host: null, reset, update, render, touchDown, touchMove, touchUp,
    intensity() { return clamp(schwer * 0.8 + (ortX() - wand < 5 ? 0.2 : 0), 0, 1); },
    debug() { return { P, kammern, stat, gefahr, rat, sperrt, zelle, DX, DY, ABL, TEMPO, get ak() { return ak; }, get zeit() { return zeit; }, get wand() { return wand; }, get wandV() { return wandV; }, get leben() { return leben; }, set leben(v) { leben = v; }, get platte() { return platte; }, get platteT() { return platteT; }, get kanone() { return kanone; }, get kraft() { return kraft; }, get warte() { return warte; }, get cam() { return cam; }, set erste(v) { bauNr = v; }, get tod() { return tod; }, get letzterHalt() { return letzterHalt; }, versuch, pruefe, plan }; }
  };
  Arcade.register(game);
})();
