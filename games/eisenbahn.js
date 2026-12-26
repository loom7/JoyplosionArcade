"use strict";
// Die Eisenbahn kommt nie zu spät: Weichen stellen, Züge zum Bahnhof ihrer Farbe leiten, Zusammenstöße vermeiden.
// Vier Landschaften mit eigenem Kniff, Stoßzeiten, Volldampf (wischen), Beinahe-Treffer, Münzen, Aufträge, Fahrplanfieber, Goldexpress.
// Ende: 60 Minuten Gesamtverspätung oder Feierabend nach SHIFT Sekunden.
(function () {
  const W = 720, SHIFT = 80, LIMIT = 60;
  const COLS = [105, 275, 445, 615], NC = 4, NR = 5, ROW0 = 300, ROW = 200, BEND = 160, TOP = 236, STOP_Y = 1395, END_Y = 1475, CROSS_Y = 880;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const WHITE = "#ffffff", INK = "#2b2433", YELLOW = "#ffd23e", GREEN = "#3ecf6a", RED = "#ff4b4b", ORANGE = "#ff9a2e";
  // Ziele: Farbe und Zeichen (auch ohne Farbsehen unterscheidbar)
  const GOAL = [{ a: "#e8413c", d: "#9c1f22", l: "#ff8a80" }, { a: "#2f7df0", d: "#1a4a9c", l: "#8fc0ff" }, { a: "#f7b718", d: "#a87406", l: "#ffe28a" }, { a: "#2fae4e", d: "#176c2c", l: "#93e6a6" }];
  // Zugarten: Wagen, Tempofaktor, Punktefaktor
  const LOCAL = 0, STEAM = 1, EXPRESS = 2, HANDCAR = 3, GOLD = 4, PARTY = 5, GHOST = 6, BOMB = 7, ROYAL = 8;
  const KIND = [{ n: 3, v: 1, p: 1 }, { n: 5, v: 0.8, p: 1.5 }, { n: 3, v: 1.4, p: 1.3 }, { n: 1, v: 1.15, p: 1 }, { n: 2, v: 1.1, p: 2.5 }, { n: 3, v: 1, p: 1.5 }, { n: 3, v: 1.35, p: 2 }, { n: 3, v: 0.95, p: 3 }, { n: 7, v: 0.95, p: 5 }];
  const GAP = 58, HOLD = 3.2, COAL = 3, FEVER_AT = 7;
  // Landschaften: jede Runde eine andere, mit eigenem Kniff
  const MEADOW = 0, NIGHT = 1, WINTER = 2, WEST = 3;
  const LAND = [
    { de: "SCHAFWIESE", en: "SHEEP MEADOW", tipDe: "Vorsicht, Schafherde! Schafe antippen.", tipEn: "Beware of sheep! Tap to shoo them.", g: ["#7cc653", "#86d05d"], edge: "#5aa83c", water: ["#58b7e8", "#7fd0f5"], sky: ["#5b6b8c", "#8b94a8"], hill: ["#73809c", "#98a2b8"], sill: "#5fae3f", shade: "rgba(20,50,20,0.28)" },
    { de: "GEISTERNACHT", en: "GHOST NIGHT", tipDe: "Geisterzüge fahren durch alles hindurch!", tipEn: "Ghost trains pass through everything!", g: ["#2f5c5c", "#336464"], edge: "#264c4e", water: ["#2b5f96", "#3f7db8"], sky: ["#141a3c", "#3a3f78"], hill: ["#262c5a", "#343b70"], sill: "#2c5a50", shade: "rgba(5,10,30,0.4)" },
    { de: "EISZEIT", en: "DEEP FREEZE", tipDe: "Eingefrorene Weiche? Dreimal antippen!", tipEn: "Frozen switch? Tap it three times!", g: ["#dbe8f3", "#e6f1f9"], edge: "#c3d6e6", water: ["#9fd3ee", "#d2effb"], sky: ["#3f5a80", "#8fa8c2"], hill: ["#6f89a8", "#c9d8e6"], sill: "#e6f1f9", shade: "rgba(60,90,130,0.25)" },
    { de: "WILDER WESTEN", en: "WILD WEST", tipDe: "Dynamit! Schnell ans Ziel, sonst knallt es.", tipEn: "Dynamite! Hurry, or it goes boom.", g: ["#dfa866", "#e6b275"], edge: "#c78d4c", water: ["#c08347", "#cd9356"], sky: ["#5e2f4a", "#b5584a"], hill: ["#8a3f45", "#a94f45"], sill: "#cf9450", shade: "rgba(90,45,15,0.28)" }
  ];
  // Anzeigetafel
  const SAY = {
    late: [["Kuh wollte auch mitfahren", "a cow wanted a ride"], ["Lokführer suchte seine Brille", "driver lost his glasses"], ["Schaffner musste noch winken", "conductor had to wave"], ["Tunnel war so gemütlich", "the tunnel was so cozy"], ["Fahrplan falsch herum gehalten", "timetable was upside down"], ["Lok hatte Schluckauf", "engine had the hiccups"]],
    wrong: [["Falscher Bahnhof! Die Reisenden staunen.", "Wrong station! Everyone is puzzled."], ["Schöner Ausflug, nur leider falsch.", "Nice trip, just the wrong way."]],
    crash: [["Dieser Zug fällt heute aus. Der andere auch.", "This train is canceled. So is the other."], ["Bitte Abstand halten! Zu spät.", "Please keep your distance! Too late."], ["Der Speisewagen ist jetzt oben.", "The dining car is now upstairs."]]
  };
  // Aufträge: Zahl, Text
  const TASK = [
    { n: 2, de: "Zug nach unten wischen: Volldampf!", en: "Swipe a train down: full steam!" }, { n: 6, de: "Sammle Münzen ein", en: "Collect coins" }, { n: 2, de: "Lass Züge ganz knapp vorbei", en: "Let trains pass very closely" },
    { n: 5, de: "Bring Züge ohne Halt ans Ziel", en: "Deliver trains without a stop" }, { n: 8, de: "Schaffe Richtige in Folge", en: "Deliver in a row" }, { n: 3, de: "Bring Züge zum selben Bahnhof", en: "Deliver to the same station" }
  ];
  const F = {}; const font = n => F[n] || (F[n] = "bold " + n + "px sans-serif");

  // Bogenstück: Tabelle Weg → Lage (alle Bögen sind gleich, nur gespiegelt)
  const NS = 48, arcS = new Float32Array(NS + 1); const DX = COLS[1] - COLS[0], ease = t => t * t * (3 - 2 * t);
  for (let i = 1; i <= NS; i++) { const a = (i - 1) / NS, b = i / NS; arcS[i] = arcS[i - 1] + Math.hypot((ease(b) - ease(a)) * DX, (b - a) * BEND); }
  const ARC = arcS[NS], arcT = s => { let lo = 0, hi = NS; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arcS[m] <= s) lo = m; else hi = m; } return (lo + (s - arcS[lo]) / (arcS[hi] - arcS[lo])) / NS; };

  // ---------- Zustand ----------
  let host = null, time = 0, delay = 0, over = 0, overSent = false, combo = 0, best = 0, spawnCd = 0, count = 0, lastCol = -1, delivered = 0, shown = 0, lang = "de", eventCd = 0, warm = 0;
  let land = 0, lastLand = -1, coal = COAL, coalT = 0, fever = 0, heat = 0, rush = 0, rushN = 0, rushLeft = 0, royal = false, slow = 0, iceCd = 0, coinCd = 0, taught = false;
  const L = (de, en) => lang === "en" ? en : de;
  // Netz: branch[r][c] = Zielspalte der abzweigenden Weiche oder -1; turned = Stellung; ice = Schläge bis zum Auftauen
  const branch = [], turned = [], flip = [], ice = []; for (let r = 0; r < NR; r++) { branch.push([-1, -1, -1, -1]); turned.push([0, 0, 0, 0]); flip.push([0, 0, 0, 0]); ice.push([0, 0, 0, 0]); }
  const trains = []; for (let i = 0; i < 12; i++) trains.push({ on: false, kind: 0, goal: 0, n: 3, v: 0, s: 0, from: new Int8Array(NR), to: new Int8Array(NR), row: 0, start: 0, due: 0, hold: 0, wait: false, fade: 0, id: 0, puff: 0, boost: 0, stopped: false, late: 0, near: 0, nx: 0, ny: 0 });
  const cars = new Float32Array(12 * 8 * 3);        // je Zug bis 8 Wagen: x, y, Winkel
  const sheep = [], cross = { on: false, warn: 0, x: 0, dir: 1, cd: 0 }; for (let i = 0; i < 3; i++) sheep.push({ on: false, x: 0, y: 0, col: 0, go: 0, t: 0 });
  const puffs = []; for (let i = 0; i < 48; i++) puffs.push({ t: 0, x: 0, y: 0, r: 0, c: "" }); let puffI = 0;
  const wreck = []; for (let i = 0; i < 20; i++) wreck.push({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, a: 0, va: 0, i: 0, q: { kind: 0, goal: 0, n: 0, id: 0 } }); let wreckI = 0;
  const coins = []; for (let i = 0; i < 12; i++) coins.push({ on: false, clock: false, x: 0, y: 0, t: 0, fly: 0 });
  const cheer = [0, 0, 0, 0], sad = [0, 0, 0, 0], got = [0, 0, 0, 0], lift = [0, 0, 0, 0]; const goalAt = [0, 1, 2, 3], nearDone = new Set(), order = [0, 1, 2, 3];
  const task = { k: -1, n: 0, wait: 0, used: 0 }, board = { s: "", t: 0, c: WHITE }, shout = { s: "", sub: "", t: 0, c: YELLOW };
  const flakes = new Float32Array(40 * 3);
  const rnd = () => host.rnd.nextFloat(), irnd = n => Math.min(n - 1, Math.floor(rnd() * n));
  const mult = () => (fever > 0 ? 2 : 1) * (rush > 0 ? 2 : 1);
  function call(s, sub, col) { shout.s = s; shout.sub = sub || ""; shout.c = col || YELLOW; shout.t = 1.3; }
  function say(s, col, t) { board.s = s; board.c = col || WHITE; board.t = t || 3; }

  /** Zufälliges Netz: jede Einfahrt erreicht jeden Bahnhof, 9 bis 11 Weichen, nie zwei Bögen auf dasselbe Gleisstück. */
  function buildNet() {
    for (let tries = 0; tries < 4000; tries++) {
      let n = 0; for (let r = 0; r < NR; r++) { const inn = [0, 0, 0, 0]; for (let c = 0; c < NC; c++) branch[r][c] = -1; for (let k = 0; k < NC; k++) { const c = (k + tries) % NC; if (rnd() < 0.4) continue; const d = c + (rnd() < 0.5 ? -1 : 1); if (d < 0 || d >= NC || inn[d]) continue; branch[r][c] = d; inn[d] = 1; n++; } }
      if (n < 9 || n > 11) continue; let ok = true;
      for (let c = 0; ok && c < NC; c++) { let set = 1 << c; for (let r = 0; r < NR; r++) { let nx = set; for (let q = 0; q < NC; q++) if (set >> q & 1 && branch[r][q] >= 0) nx |= 1 << branch[r][q]; set = nx; } ok = set === 15; }
      let cr = 0; for (let r = 0; r < NR; r++) for (let c = 0; c < NC - 1; c++) if (branch[r][c] === c + 1 && branch[r][c + 1] === c) cr++; if (cr > 1) ok = false;
      if (ok) return;
    }
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) branch[r][c] = -1;            // Notnetz (praktisch nie nötig)
    [[0, 1, 0], [0, 3, 2], [1, 0, 1], [1, 2, 1], [2, 1, 2], [2, 3, 2], [3, 2, 3], [3, 1, 0], [4, 1, 2], [4, 0, 1]].forEach(q => { branch[q[0]][q[1]] = q[2]; });
  }

  // ---------- Zugweg ----------
  // Weg eines Zuges: Vorlauf bis ROW0, dann je Reihe entweder 200 gerade oder ARC + 40 gerade, zuletzt Auslauf in den Bahnhof
  const LEAD = ROW0 - (TOP - 60), LONG = ARC + ROW - BEND;
  const pieceLen = (t, r) => t.from[r] === t.to[r] ? ROW : LONG;
  const P = { x: 0, y: 0, a: 0, r: -1 };
  function place(t, s) {
    if (s < LEAD) { P.x = COLS[t.from[0]]; P.y = TOP - 60 + s; P.a = Math.PI / 2; P.r = -1; return P; } s -= LEAD;
    for (let r = 0; r < t.row; r++) { const l = pieceLen(t, r); if (s < l) { const x0 = COLS[t.from[r]], x1 = COLS[t.to[r]]; P.r = r; if (x0 === x1 || s >= ARC) { P.x = x1; P.y = ROW0 + r * ROW + (x0 === x1 ? s : BEND + s - ARC); P.a = Math.PI / 2; } else { const k = arcT(s); P.x = x0 + (x1 - x0) * ease(k); P.y = ROW0 + r * ROW + k * BEND; P.a = Math.atan2(BEND, (x1 - x0) * 6 * k * (1 - k)); } return P; } s -= l; }
    const c = t.row ? t.to[t.row - 1] : t.from[0]; P.r = t.row; P.x = COLS[c]; P.y = ROW0 + t.row * ROW + s; P.a = Math.PI / 2; return P;
  }
  const rowStart = t => { let s = LEAD; for (let r = 0; r < t.row; r++) s += pieceLen(t, r); return s; };
  const colOf = t => t.row ? t.to[t.row - 1] : t.from[0];
  function layCars(k) { const t = trains[k]; for (let i = 0; i < t.n; i++) { place(t, t.s - i * GAP); const o = (k * 8 + i) * 3; cars[o] = P.x; cars[o + 1] = P.y; cars[o + 2] = P.a; } }
  /** Bahnhofsspalte, in der der Zug bei jetziger Weichenlage landet. */
  function destination(t) { let c = colOf(t); for (let r = t.row; r < NR; r++) if (branch[r][c] >= 0 && turned[r][c]) c = branch[r][c]; return c; }

  // ---------- Züge ----------
  const speedNow = () => 128 + Math.min(1, time / SHIFT) * 60;
  function pickKind() {
    const v = rnd(); if (rush > 0) return v < 0.6 ? LOCAL : v < 0.8 ? HANDCAR : EXPRESS;
    if (land === NIGHT && time > 7 && v > 0.74) return GHOST; if (land === WEST && time > 9 && v > 0.8 && !trains.some(t => t.on && t.kind === BOMB)) return BOMB; if (land === MEADOW && time > 12 && v > 0.88) return PARTY;
    if (time > 8 && v < 0.17) return STEAM; if (time > 12 && v < 0.34) return EXPRESS; if (time > 4 && v < 0.46) return HANDCAR; if (time > 16 && v < 0.55) return GOLD; if (time > 24 && v < 0.6) return PARTY; return LOCAL;
  }
  const colFree = c => { for (const t of trains) if (t.on && t.from[0] === c && t.s - (t.n - 1) * GAP < LEAD + 60) return false; return true; };
  function spawn(kind, wantCol) {
    let col = -1; if (wantCol !== undefined) { if (!colFree(wantCol)) return false; col = wantCol; } else for (let k = 0; k < 8 && col < 0; k++) { const c = irnd(NC); if (c === lastCol && k < 5) continue; if (colFree(c)) col = c; }
    const t = trains.find(t => !t.on); if (col < 0 || !t) return false; lastCol = col; count++; const k = kind === undefined ? pickKind() : kind;
    t.on = true; t.kind = k; t.n = KIND[k].n; t.v = speedNow() * KIND[k].v; t.s = 0; t.row = 0; t.from[0] = col; t.hold = 0; t.wait = false; t.fade = 0; t.id = count; t.start = time; t.boost = 0; t.stopped = false; t.late = 0; t.near = 0;
    // Zu Beginn nahe Ziele, später beliebige
    let g; do g = irnd(NC); while (time < 12 && Math.abs(goalAt.indexOf(g) - col) > 1 + (time > 6 ? 1 : 0)); t.goal = g;
    const len = LEAD + NR * ROW + 60 + (STOP_Y - ROW0 - NR * ROW); t.due = len / t.v + (k === BOMB ? 1.2 : 5.5 - 2 * Math.min(1, time / SHIFT)); host.sfx(k === GHOST ? 15 : k === BOMB ? 13 : k === EXPRESS || k === ROYAL ? 6 : 0); return true;
  }

  // ---------- Punkte, Aufträge, Verspätung ----------
  function addDelay(min, x, y) { delay = Math.min(LIMIT, delay + min); shown = 1; host.popup(clamp(x, 110, 610), y, "+" + min + " min", RED); if (delay >= LIMIT && !over) { over = 0.001; host.sfx(9); host.shake(0.5); } }
  function nextTask() { let k = 0; if (!taught) { taught = true; } else { let g = 0; do k = irnd(TASK.length); while ((task.used >> k & 1) && ++g < 40); } if (task.used === 63) task.used = 0; task.used |= 1 << k; task.k = k; task.n = k === 4 ? Math.min(combo, 7) : 0; }
  function progress(k, abs) {
    if (task.k !== k || over) return; task.n = abs === undefined ? task.n + 1 : abs; if (task.n < TASK[k].n) return;
    task.k = -1; task.wait = 2.6; const p = 100 * mult(); host.addScore(p); delay = Math.max(0, delay - 8); call(L("AUFTRAG ERFÜLLT!", "TASK DONE!"), "+" + p + "  ·  −8 min", GREEN); host.sfx(8); host.burst(W / 2, 1560, YELLOW, 24);
  }
  function good(x, y, t) {
    const c = colOf(t), left = clamp(1 - (time - t.start) / t.due, 0, 1), onTime = left > 0; cheer[c] = 1.2; combo++; best = Math.max(best, combo);
    const pts = Math.round((20 + 24 * left + (t.stopped ? 0 : 10)) * KIND[t.kind].p * (1 + Math.min(10, combo) * 0.1) * mult()); host.addScore(pts); host.burst(x, 1380, GOAL[goalAt[c]].l, onTime ? 26 : 12); host.popup(clamp(x, 130, 590), 1290, "+" + pts, onTime ? YELLOW : WHITE);
    host.sfx(onTime ? 16 + Math.min(5, combo - 1) : 2); if (onTime && coal < COAL) { coal++; }
    if (t.kind === ROYAL) { call(L("GOLDEXPRESS!", "GOLD EXPRESS!"), "+" + pts); host.sfx(8); host.burst(x, 1380, YELLOW, 60); host.shake(0.3); }
    got[c]++; if (got[c] <= 9 && got[c] % 3 === 0) { const b = got[c] / 3 * 30; lift[c] = 1; host.addScore(b); host.popup(clamp(x, 150, 570), 1240, L("Ausbau +", "Upgrade +") + b, GREEN); host.sfx(7); }
    if (!t.stopped) progress(3); progress(4, combo); if (task.k === 5) progress(5, got[c] - task.base[c] > task.n ? got[c] - task.base[c] : task.n);
    if (fever <= 0 && ++heat >= FEVER_AT) { heat = 0; fever = 8; call(L("FAHRPLANFIEBER!", "TIMETABLE FEVER!"), L("alles zählt doppelt", "double points")); host.sfx(8); host.burst(W / 2, 700, YELLOW, 50); }
    if (!onTime) { const q = SAY.late[irnd(SAY.late.length)]; say(L("Verspätung: ", "Delay: ") + L(q[0], q[1]), "#ffb84d"); }
  }
  function arrive(t) {
    const c = colOf(t), x = COLS[c]; t.on = false; delivered++; if (t.kind === PARTY || goalAt[c] === t.goal) return good(x, STOP_Y, t);
    combo = 0; heat = 0; sad[c] = 1.4; host.sfx(4); host.shake(0.25); progress(4, 0); const q = SAY.wrong[irnd(2)]; say(L(q[0], q[1]), "#ff8a80"); addDelay(t.kind === GHOST ? 4 : 8, x, 1300);
  }
  function wreckTrain(t, x, y) {
    const o = trains.indexOf(t) * 24; for (let i = 0; i < t.n; i++) { const w = wreck[wreckI = (wreckI + 1) % wreck.length], X = cars[o + i * 3], Y = cars[o + i * 3 + 1]; if (Y < TOP - 30) continue; const a = Math.atan2(Y - y, X - x) + (rnd() - 0.5) * 1.6, f = 420 / (1 + i * 0.35); w.t = 1.3; w.x = X; w.y = Y; w.z = 0; w.vx = Math.cos(a) * f; w.vy = Math.sin(a) * f; w.vz = 620 - i * 70 + rnd() * 160; w.a = cars[o + i * 3 + 2]; w.va = (rnd() - 0.5) * 22; w.i = i; w.q.kind = t.kind; w.q.goal = t.goal; w.q.n = t.n; w.q.id = t.id; }
    t.on = false;
  }
  function boom(x, y, col) { combo = 0; heat = 0; fever = 0; progress(4, 0); slow = 0.5; host.sfx(3); host.shake(0.9); host.burst(x, y, ORANGE, 50); host.burst(x, y, col, 26); for (let k = 0; k < 14; k++) puff(x + (rnd() - 0.5) * 70, y + (rnd() - 0.5) * 70, 24 + rnd() * 26, k & 1 ? "#ffb35c" : "#f3f3f7"); const q = SAY.crash[irnd(3)]; say(L(q[0], q[1]), "#ff8a80"); }
  function crash(a, b, x, y) { wreckTrain(a, x, y); wreckTrain(b, x, y); boom(x, y, GOAL[a.goal].a); addDelay(15, x, y - 40); }
  /** Dynamit ist abgebrannt: der Zug und alles daneben fliegt in die Luft. */
  function dynamite(t) { const o = trains.indexOf(t) * 24, x = cars[o], y = Math.max(TOP + 30, cars[o + 1]); wreckTrain(t, x, y); for (let k = 0; k < trains.length; k++) { const u = trains[k]; if (!u.on || u.kind === GHOST) continue; for (let i = 0; i < u.n; i++) if (Math.hypot(cars[(k * 8 + i) * 3] - x, cars[(k * 8 + i) * 3 + 1] - y) < 120) { wreckTrain(u, x, y); break; } } boom(x, y, RED); addDelay(12, x, y - 40); }
  function puff(x, y, r, c) { const p = puffs[puffI = (puffI + 1) % puffs.length]; p.t = 1; p.x = x; p.y = y; p.r = r; p.c = c || "#f3f3f7"; }

  function reset() {
    host = game.host; lang = host.lang || "de"; time = 0; delay = 0; over = 0; overSent = false; combo = 0; best = 0; count = 0; lastCol = -1; delivered = 0; shown = 0; spawnCd = 0.3; eventCd = 13; warm = 0;
    do land = irnd(4); while (land === lastLand); lastLand = land; coal = COAL; coalT = 0; fever = 0; heat = 0; rush = 0; rushN = 0; rushLeft = 0; royal = false; slow = 0; iceCd = 8; coinCd = 4; nearDone.clear(); pend.clear();
    for (const t of trains) t.on = false; for (const p of puffs) p.t = 0; for (const w of wreck) w.t = 0; for (const c of coins) c.on = false; for (const w of alarm) { w.t = 0; w.a = w.b = -1; } for (const s of sheep) s.on = false; cross.on = false; cross.warn = 0; cross.cd = 33; cheer.fill(0); sad.fill(0); got.fill(0); lift.fill(0);
    for (let i = NC - 1; i > 0; i--) { const j = irnd(i + 1), q = goalAt[i]; goalAt[i] = goalAt[j]; goalAt[j] = q; }
    buildNet(); for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) { turned[r][c] = branch[r][c] >= 0 && rnd() < 0.35 ? 1 : 0; flip[r][c] = 0; ice[r][c] = 0; } ground = null; roofs = null;
    task.k = -1; task.wait = 3.2; task.n = 0; task.used = 0; task.base = [0, 0, 0, 0]; board.t = 0; shout.t = 0; for (let i = 0; i < 40; i++) { flakes[i * 3] = rnd() * W; flakes[i * 3 + 1] = 240 + rnd() * 1160; flakes[i * 3 + 2] = 0.5 + rnd(); }
    const Q = LAND[land]; call(L(Q.de, Q.en), "", WHITE); say(L(Q.tipDe, Q.tipEn), YELLOW, 3.4);
  }

  /** Abstand zum Vordermann auf demselben Weg; Züge halten ihn von selbst ein. Seitlich einfahrende Züge sieht der Lokführer nicht. */
  function room(k) {
    const t = trains[k], o = k * 24, hx = cars[o], hy = cars[o + 1]; let free = 1e9; const r0 = t.s < LEAD ? -1 : t.row - (t.s < rowStart(t) ? 1 : 0), here = r0 < 0 ? t.from[0] : r0 < t.row ? t.from[r0] : colOf(t), nextC = r0 < 0 ? t.from[0] : r0 < t.row ? t.to[r0] : colOf(t);
    for (let j = 0; j < trains.length; j++) {
      const u = trains[j]; if (j === k || !u.on || u.kind === GHOST) continue; place(u, u.s - (u.n - 1) * GAP); const r = P.r, y = P.y, x = P.x; if (y <= hy) continue; const uf = r < 0 ? u.from[0] : r < u.row ? u.from[r] : colOf(u);
      if (r === r0 && uf === here || r === r0 + 1 && uf === nextC) free = Math.min(free, Math.hypot(x - hx, y - hy) - GAP);
    }
    return free;
  }
  const pace = t => t.v * (t.boost > 0 ? 1.85 : 1);

  // Vorwarnung: Treffen sich zwei Züge in den nächsten 1,3 Sekunden, blinkt dort ein Warnzeichen
  const alarm = []; for (let i = 0; i < 4; i++) alarm.push({ t: 0, x: 0, y: 0, a: -1, b: -1 }); let alarmCd = 0;
  function foresee(dt) {
    for (const w of alarm) w.t = Math.max(0, w.t - dt); if ((alarmCd -= dt) > 0) return; alarmCd = 0.12;
    for (let a = 0; a < trains.length; a++) if (trains[a].on && trains[a].kind !== GHOST) for (let b = a + 1; b < trains.length; b++) if (trains[b].on && trains[b].kind !== GHOST) {
      const A = trains[a], B = trains[b]; if (Math.abs(cars[a * 24 + 1] - cars[b * 24 + 1]) > 520) continue; let hit = false;
      for (let f = 0.35; f < 1.4 && !hit; f += 0.35) for (let i = 0; i < A.n && !hit; i++) { place(A, A.s + pace(A) * A.fade * f - i * GAP); const x = P.x, y = P.y; if (y < TOP + 6 || y > STOP_Y) continue; for (let j = 0; j < B.n; j++) { place(B, B.s + pace(B) * B.fade * f - j * GAP); if (P.y < TOP + 6) continue; if ((P.x - x) ** 2 + (P.y - y) ** 2 < 1560) { const w = alarm.find(w => w.t > 0 && w.a === A.id && w.b === B.id) || alarm.find(w => w.t <= 0); if (w) { if (w.a !== A.id || w.b !== B.id) host.sfx(13); w.a = A.id; w.b = B.id; w.t = 0.3; w.x = (x + P.x) / 2; w.y = (y + P.y) / 2; w.ka = a; w.kb = b; } hit = true; break; } } }
    }
  }

  const clearOf = (x, y, m) => { for (let k = 0; k < trains.length; k++) if (trains[k].on) for (let i = 0; i < trains[k].n; i++) { const o = (k * 8 + i) * 3; if (Math.hypot(cars[o] - x, cars[o + 1] - y) < m) return false; } return true; };
  /** Stoßzeiten, Goldexpress, Schafe, Eis, Münzen, Querzug */
  function events(dt) {
    if (rush > 0) rush -= dt; if (fever > 0) fever -= dt; if (coal < COAL && (coalT += dt) > 8) { coalT = 0; coal++; } else if (coal >= COAL) coalT = 0;
    if (rushN < 2 && time > [23, 50][rushN]) { rushN++; rush = 11; rushLeft = 5 + rushN; spawnCd = 1; for (let i = 3; i > 0; i--) { const j = irnd(i + 1), q = order[i]; order[i] = order[j]; order[j] = q; } call(L("STOSSZEIT!", "RUSH HOUR!"), L("alles zählt doppelt", "double points"), ORANGE); host.sfx(10); }
    if (!royal && time > 64) { if (spawn(ROYAL)) { royal = true; spawnCd = 2.4; call(L("DER GOLDEXPRESS KOMMT", "HERE COMES THE GOLD EXPRESS"), L("fünffache Punkte", "five times the points")); } }
    else if ((spawnCd -= dt) <= 0) { if (rushLeft > 0) { if (spawn(undefined, order[rushLeft % 4])) { spawnCd = --rushLeft ? 0.9 : 3; } else spawnCd = 0.25; } else spawnCd = spawn() ? 3.1 - 1.3 * Math.min(1, time / (SHIFT - 12)) + rnd() * 0.5 : 0.4; }
    // Hindernis auf dem Gleis: Schafherde, Katze, Schneemann oder Kuh
    if (!sheep[0].on && !sheep[1].on && !sheep[2].on && (eventCd -= dt) <= 0) { eventCd = (land === MEADOW ? 6.5 : 12) + rnd() * 5; const c = irnd(NC), r = 1 + irnd(NR - 1), y = ROW0 + r * ROW - 20, n = land === MEADOW ? 1 + irnd(3) : 1; if (Math.abs(y - CROSS_Y) > 5 && clearOf(COLS[c], y - 45, 170)) { for (let i = 0; i < n; i++) { const s = sheep[i]; s.on = true; s.col = c; s.x = COLS[c] + (i & 1 ? 10 : -4) * (n > 1 ? 1 : 0); s.y = y - i * 46; s.go = 0; s.t = i * 0.4; } host.sfx(5); } else eventCd = 1; }
    for (const s of sheep) if (s.on) { s.t += dt; if (s.t > 9 && !s.go) s.go = 1; if (s.go) { s.x += s.go * 260 * dt; if (Math.abs(s.x - COLS[s.col]) > 85) s.on = false; } }
    if (land === WINTER && (iceCd -= dt) <= 0) { iceCd = 1; let n = 0; for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) if (ice[r][c]) n++; if (n < 3) for (let q = 0; q < 12; q++) { const r = irnd(NR), c = irnd(NC); if (branch[r][c] >= 0 && !ice[r][c]) { ice[r][c] = 3; flip[r][c] = 1; iceCd = 6 + rnd() * 3; host.sfx(14); break; } } }
    // Münzreihe auf einem Gleisstück, seltener eine Uhr
    if ((coinCd -= dt) <= 0) { coinCd = 1; const r = irnd(NR), c = irnd(NC), d = branch[r][c] >= 0 && rnd() < 0.6 ? branch[r][c] : c, y0 = ROW0 + r * ROW, clock = delay > 12 && rnd() < 0.3, n = clock ? 1 : 3; let idle = coins.filter(q => !q.on); if (idle.length >= n && clearOf((COLS[c] + COLS[d]) / 2, y0 + 90, 130) && !coins.some(q => q.on && Math.abs(q.y - y0 - 90) < 80 && Math.abs(q.x - (COLS[c] + COLS[d]) / 2) < 70)) { for (let i = 0; i < n; i++) { const k = n === 1 ? 0.5 : 0.32 + i * 0.2, q = idle[i]; q.on = true; q.clock = clock; q.fly = 0; q.t = 13; q.x = COLS[c] + (COLS[d] - COLS[c]) * ease(k); q.y = y0 + k * BEND; } coinCd = 3 + rnd() * 1.5; } }
    for (const q of coins) if (q.on) { if (q.fly) { if ((q.fly += dt * 2.6) >= 1) q.on = false; continue; } if ((q.t -= dt) <= 0) { q.on = false; continue; } for (let k = 0; k < trains.length; k++) if (trains[k].on && Math.hypot(cars[k * 24] - q.x, cars[k * 24 + 1] - q.y) < 34) { q.fly = 0.001; if (q.clock) { delay = Math.max(0, delay - 6); host.popup(q.x, q.y - 30, "−6 min", GREEN); host.sfx(7); } else { host.addScore(8 * mult()); host.sfx(22); progress(1); } host.burst(q.x, q.y, YELLOW, 8); break; } }
    // Querzug: erst Rotlicht, dann Durchfahrt, sobald die Kreuzung frei ist
    if (cross.on) { cross.x += cross.dir * 470 * dt; if (cross.x < -420 || cross.x > W + 420) { cross.on = false; cross.cd = 14 + rnd() * 5; } }
    else if (cross.warn > 0) { cross.warn += dt; if (cross.warn > 1.6) { let free = true; for (let k = 0; k < trains.length; k++) if (trains[k].on && trains[k].kind !== GHOST) for (let i = 0; i < trains[k].n; i++) if (Math.abs(cars[(k * 8 + i) * 3 + 1] - CROSS_Y) < 62) free = false; if (free) { cross.on = true; cross.warn = 0; cross.dir = rnd() < 0.5 ? 1 : -1; cross.x = cross.dir > 0 ? -60 : W + 60; host.sfx(6); } } }
    else if ((cross.cd -= dt) <= 0 && time < SHIFT - 6 && rush <= 0) { cross.warn = 0.01; host.sfx(10); }
    if (task.k < 0 && (task.wait -= dt) <= 0 && time < SHIFT - 10) { nextTask(); for (let c = 0; c < NC; c++) task.base[c] = got[c]; }
  }

  function update(dt) {
    if (slow > 0) { slow -= dt; dt *= 0.3; }
    time += dt; for (let i = 0; i < NC; i++) { cheer[i] = Math.max(0, cheer[i] - dt); sad[i] = Math.max(0, sad[i] - dt); lift[i] = Math.max(0, lift[i] - dt); } shown = Math.max(0, shown - dt * 1.5); board.t = Math.max(0, board.t - dt); shout.t = Math.max(0, shout.t - dt);
    for (const p of puffs) if (p.t > 0) { p.t -= dt * 0.9; p.y -= dt * 34; p.x += dt * 9; p.r += dt * 14; }
    for (const w of wreck) if (w.t > 0) { w.t -= dt; w.x += w.vx * dt; w.y += w.vy * dt; w.z += w.vz * dt; w.vz -= 1500 * dt; w.a += w.va * dt; if (w.z < 0) { w.z = 0; w.vz *= -0.45; w.vx *= 0.6; w.vy *= 0.6; w.va *= 0.5; } }
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) flip[r][c] = Math.max(0, flip[r][c] - dt * 5);
    if (land !== MEADOW) for (let i = 0; i < 40; i++) { const z = flakes[i * 3 + 2]; if (land === WINTER) { flakes[i * 3 + 1] += 90 * z * dt; flakes[i * 3] += Math.sin(time + i) * 24 * dt; } else if (land === WEST) flakes[i * 3] += 130 * z * dt; else { flakes[i * 3] += Math.sin(time * z + i * 2) * 26 * dt; flakes[i * 3 + 1] += Math.cos(time * z * 1.3 + i) * 22 * dt; } if (flakes[i * 3 + 1] > 1400) flakes[i * 3 + 1] = 240; if (flakes[i * 3] > W) flakes[i * 3] = 0; }
    if (over) { over += dt; if (over > 1.5 && !overSent) { overSent = true; host.gameOver(); } return; }
    if (time >= SHIFT) { over = 0.001; const b = (LIMIT - Math.round(delay)) * 5; host.addScore(b); call(L("FEIERABEND!", "SHIFT DONE!"), L("Pünktlichkeit +", "On time +") + b); shout.t = 3; host.sfx(8); return; }
    events(dt); if (over) return;
    const red = cross.on || cross.warn > 0;
    for (let k = 0; k < trains.length; k++) {
      const t = trains[k]; if (!t.on) continue; const gh = t.kind === GHOST; t.hold = Math.max(0, t.hold - dt); t.boost = Math.max(0, t.boost - dt); layCars(k); const o = k * 24, hx = cars[o], hy = cars[o + 1], v = pace(t); let want = t.hold > 0 ? 0 : 1; const free = gh ? 1e9 : room(k), brake = v * t.fade * 0.11; if (free < 14 + brake * 0.6) want = 0; else if (free < 60 + brake) want = Math.min(want, 0.55);
      if (!gh && red && hy > CROSS_Y - 150 && hy < CROSS_Y - 52) want = 0;
      if (!gh) for (const s of sheep) if (s.on && Math.abs(hx - s.x) < 44 && s.y > hy && s.y - hy < 78 + brake) want = 0;
      t.wait = want === 0; t.fade += (want - t.fade) * Math.min(1, dt * 9); t.s += v * t.fade * dt;
      while (t.row < NR && t.s >= rowStart(t)) { const c = colOf(t), r = t.row; t.from[r] = c; t.to[r] = branch[r][c] >= 0 && turned[r][c] ? branch[r][c] : c; t.row++; }
      layCars(k); if ((t.kind === STEAM || t.boost > 0) && (t.puff -= dt * (0.4 + t.fade) * (t.boost > 0 ? 3 : 1)) <= 0) { t.puff = 0.24; puff(cars[o], cars[o + 1] - 12, t.boost > 0 ? 12 : 9, t.boost > 0 ? (count + t.puff * 9 | 0) & 1 ? "#ffb35c" : "#e9e4ee" : ""); }
      if (t.near > 0 && (t.near -= dt) <= 0) { const p = 25 * mult(); host.addScore(p); host.popup(clamp(t.nx, 130, 590), t.ny - 30, L("KNAPP! +", "CLOSE! +") + p, "#7ff0ff"); host.sfx(23); progress(2); }
      if (t.kind !== BOMB && t.late < 8 && time - t.start - t.due > t.late * 1.3) { t.late++; addDelay(1, hx, Math.max(TOP + 60, hy - 60)); if (over) return; }
      if (t.kind === BOMB && time - t.start > t.due) { dynamite(t); if (over) return; continue; }
      if (cars[o + 1] >= STOP_Y) arrive(t); if (over) return;
    }
    foresee(dt);
    // Zusammenstöße: Wagen gegen Wagen; seitlich ganz knapp vorbei gibt Punkte
    for (let a = 0; a < trains.length; a++) if (trains[a].on && trains[a].kind !== GHOST) for (let b = a + 1; b < trains.length; b++) if (trains[b].on && trains[a].on && trains[b].kind !== GHOST) {
      const A = trains[a], B = trains[b]; for (let i = 0; i < A.n && A.on; i++) { const p = (a * 8 + i) * 3; if (cars[p + 1] < TOP + 6) continue; for (let j = 0; j < B.n; j++) { const q = (b * 8 + j) * 3; if (cars[q + 1] < TOP + 6) continue; const dx = cars[p] - cars[q], dy = cars[p + 1] - cars[q + 1], d2 = dx * dx + dy * dy; if (d2 < 1560) { crash(A, B, (cars[p] + cars[q]) / 2, (cars[p + 1] + cars[q + 1]) / 2); break; } if (d2 < 4900 && Math.abs(dx) > 14 && A.fade > 0.5 && B.fade > 0.5) { const key = A.id * 1000 + B.id; if (!nearDone.has(key)) { nearDone.add(key); A.near = 0.45; A.nx = cars[p] - dx / 2; A.ny = cars[p + 1] - dy / 2; } } } } if (over) return;
    }
  }

  // ---------- Eingabe: Weiche tippen, Zug tippen (halten) oder nach unten wischen (Volldampf), Hindernis antippen ----------
  const pend = new Map();
  function tapSwitch(r, c) { if (ice[r][c]) { flip[r][c] = 0.6; host.burst(COLS[c], ROW0 + r * ROW, "#d2f3ff", 10); if (--ice[r][c] === 0) { host.addScore(10); host.sfx(7); } else host.sfx(14); return; } turned[r][c] ^= 1; flip[r][c] = 1; warm = 1; host.sfx(11); }
  function holdTrain(t) { if (t.kind === GHOST) return; if (t.hold > 0) t.hold = 0; else { t.hold = HOLD; t.stopped = true; t.boost = 0; } host.sfx(12); }
  function steamUp(t, k) { if (t.boost > 0.3) return; if (coal <= 0) { host.popup(clamp(cars[k * 24], 130, 590), cars[k * 24 + 1] - 40, L("Keine Kohle!", "No coal!"), WHITE); host.sfx(12); return; } coal--; t.hold = 0; t.boost = 2.4; host.sfx(24); for (let i = 0; i < 4; i++) puff(cars[k * 24] + (i - 1.5) * 14, cars[k * 24 + 1] - 20, 14, i & 1 ? "#ffb35c" : ""); progress(0); }
  function touchDown(id, x, y) {
    if (over) return; for (const s of sheep) if (s.on && !s.go && Math.hypot(x - s.x, y - s.y) < 62) { let q = s; for (const u of sheep) if (u.on && !u.go && Math.hypot(x - u.x, y - u.y) < Math.hypot(x - q.x, y - q.y)) q = u; q.go = rnd() < 0.5 ? 1 : -1; const p = 10 * mult(); host.addScore(p); host.popup(q.x, q.y - 40, "+" + p, WHITE); host.sfx(5); return; }
    let sw = -1, ds = 88, tr = -1, dt = 78; for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) if (branch[r][c] >= 0) { const d = Math.hypot(x - COLS[c], y - (ROW0 + r * ROW)); if (d < ds) { ds = d; sw = r * NC + c; } }
    for (let k = 0; k < trains.length; k++) if (trains[k].on) for (let i = 0; i < trains[k].n; i++) { const o = (k * 8 + i) * 3, d = Math.hypot(x - cars[o], y - cars[o + 1]); if (cars[o + 1] > TOP - 20 && d < dt) { dt = d; tr = k; } }
    if (tr < 0) { if (sw >= 0) tapSwitch(sw / NC | 0, sw % NC); return; } pend.set(id, { x, y, sw: sw >= 0 && ds / 88 < dt / 60 ? sw : -1, tr, id: trains[tr].id, far: dt > 60 });
  }
  function touchMove(id, x, y) { const p = pend.get(id); if (!p || Math.abs(y - p.y) < 34) return; pend.delete(id); const t = trains[p.tr]; if (over || !t.on || t.id !== p.id) return; if (y > p.y) steamUp(t, p.tr); else holdTrain(t); }
  function touchUp(id) { const p = pend.get(id); if (!p) return; pend.delete(id); if (over) return; const t = trains[p.tr]; if (p.sw >= 0) tapSwitch(p.sw / NC | 0, p.sw % NC); else if (!p.far && t.on && t.id === p.id) holdTrain(t); }

  // ---------- Zeichnen ----------
  const HAS_OC = typeof OffscreenCanvas !== "undefined"; let ground = null, roofs = null;
  function rr(x, l, t, w, h, r) { x.beginPath(); x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r); x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath(); }
  function box(x, l, t, w, h, r, col) { rr(x, l, t, w, h, r); x.fillStyle = col; x.fill(); }
  function el(x, cx, cy, a, b, col) { x.beginPath(); x.ellipse(cx, cy, a, b, 0, 0, 6.2832); x.fillStyle = col; x.fill(); }
  function text(x, s, cx, y, size, col, edge, align) { x.font = font(size); x.textAlign = align || "center"; if (edge) { x.lineJoin = "round"; x.strokeStyle = edge; x.lineWidth = size * 0.2; x.strokeText(s, cx, y); } x.fillStyle = col; x.fillText(s, cx, y); }
  /** Zeichen des Ziels: Kreis, Quadrat, Dreieck, Stern */
  function sign(x, g, cx, cy, r, col) {
    x.fillStyle = col; x.beginPath(); if (g === 0) x.arc(cx, cy, r * 0.8, 0, 6.2832); else if (g === 1) x.rect(cx - r * 0.72, cy - r * 0.72, r * 1.44, r * 1.44); else if (g === 2) { x.moveTo(cx, cy - r * 0.95); x.lineTo(cx + r * 0.95, cy + r * 0.72); x.lineTo(cx - r * 0.95, cy + r * 0.72); x.closePath(); }
    else { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, q = k & 1 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * q, cy + Math.sin(a) * q); } x.closePath(); } x.fill();
  }
  function railPath(x) {
    x.beginPath(); for (let c = 0; c < NC; c++) { x.moveTo(COLS[c], TOP - 40); x.lineTo(COLS[c], END_Y); }
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) if (branch[r][c] >= 0) { const y = ROW0 + r * ROW, x0 = COLS[c], x1 = COLS[branch[r][c]]; x.moveTo(x0, y); for (let i = 1; i <= 24; i++) x.lineTo(x0 + (x1 - x0) * ease(i / 24), y + BEND * i / 24); }
    x.moveTo(-20, CROSS_Y); x.lineTo(W + 20, CROSS_Y);
  }
  function tree(x, X, Y, s, q) {
    const Z = LAND[land]; el(x, X + 9 * s, Y + 11 * s, 25 * s, 20 * s, Z.shade);
    if (land === WEST) { x.strokeStyle = q ? "#3f8f55" : "#4fa463"; x.lineCap = "round"; x.lineWidth = 13 * s; x.beginPath(); x.moveTo(X, Y + 18 * s); x.lineTo(X, Y - 24 * s); x.stroke(); x.lineWidth = 9 * s; x.beginPath(); x.moveTo(X, Y + 2 * s); x.lineTo(X + 16 * s, Y + 2 * s); x.lineTo(X + 16 * s, Y - 12 * s); x.moveTo(X, Y + 8 * s); x.lineTo(X - 15 * s, Y + 8 * s); x.lineTo(X - 15 * s, Y - 4 * s); x.stroke(); el(x, X, Y - 29 * s, 5 * s, 5 * s, "#ff7aa8"); return; }
    if (land === WINTER) { el(x, X, Y, 24 * s, 24 * s, q ? "#2f7a5a" : "#3a8a66"); el(x, X - 3 * s, Y - 5 * s, 18 * s, 18 * s, "#b9d9dc"); el(x, X - 5 * s, Y - 8 * s, 12 * s, 12 * s, WHITE); return; }
    const c = land === NIGHT ? (q ? ["#1f4a48", "#2a5f58", "#39776a"] : ["#234f42", "#2f6650", "#3f8062"]) : q ? ["#2f8f46", "#43ab5a", "#6ccc80"] : ["#3f9f3a", "#5abb4c", "#86d874"]; el(x, X, Y, 25 * s, 25 * s, c[0]); el(x, X - 5 * s, Y - 6 * s, 18 * s, 18 * s, c[1]); el(x, X - 9 * s, Y - 11 * s, 8 * s, 8 * s, c[2]);
  }
  function house(x, X, Y, col, dark) {
    if (land === NIGHT) { const g = x.createRadialGradient(X, Y, 10, X, Y, 78); g.addColorStop(0, "rgba(255,210,110,0.55)"); g.addColorStop(1, "rgba(255,210,110,0)"); x.fillStyle = g; x.fillRect(X - 80, Y - 80, 160, 160); }
    x.fillStyle = LAND[land].shade; x.fillRect(X - 26, Y - 18, 66, 56); x.fillStyle = col; x.fillRect(X - 32, Y - 26, 64, 26); x.fillStyle = dark; x.fillRect(X - 32, Y, 64, 26); x.fillStyle = "#6b4a36"; x.fillRect(X + 10, Y - 20, 12, 12); x.fillStyle = "rgba(255,255,255,0.35)"; x.fillRect(X - 32, Y - 2, 64, 4);
    if (land === WINTER) { x.fillStyle = WHITE; x.fillRect(X - 32, Y - 26, 40, 20); x.fillRect(X - 26, Y + 6, 30, 12); } if (land === NIGHT) { x.fillStyle = "#ffe28a"; x.fillRect(X - 24, Y + 8, 12, 10); x.fillRect(X + 10, Y + 8, 12, 10); }
  }
  function paintGround(x) {
    const Z = LAND[land]; x.fillStyle = Z.g[0]; x.fillRect(0, 0, W, 1600); x.fillStyle = Z.g[1]; for (let i = 0; i < 16; i++) x.fillRect(0, i * 100, W, 50);
    let s = 11 + goalAt[0] * 7 + goalAt[1] * 31 + branch[0][1] * 5; const q = () => (s = (s * 16807 + 7) % 2147483647) / 2147483647; q(); q();
    // Bach, Eis oder trockenes Flussbett
    x.lineCap = "round"; const by = 470 + q() * 60; for (const [w, col] of [[54, Z.edge], [44, Z.water[0]], [26, Z.water[1]]]) { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.moveTo(-30, by); x.bezierCurveTo(200, by - 70, 460, by + 90, 750, by - 10); x.stroke(); }
    // Bauwerke und Bäume zwischen den Gleisen, nie auf einem Bogen
    const free = (X, Y, m) => { for (let c = 0; c < NC; c++) if (Math.abs(X - COLS[c]) < m) return false; for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) if (branch[r][c] >= 0) for (let i = 0; i <= 8; i++) if (Math.hypot(X - (COLS[c] + (COLS[branch[r][c]] - COLS[c]) * ease(i / 8)), Y - (ROW0 + r * ROW + BEND * i / 8)) < m + 6) return false; return Math.abs(Y - CROSS_Y) > m && Math.abs(Y - by) > 66; };
    const hs = [], off = (X, Y) => { for (let i = 0; i < hs.length; i += 2) if (Math.abs(X - hs[i]) < 62 && Math.abs(Y - hs[i + 1]) < 56) return false; return true; };
    const roof = land === WEST ? ["#8a5a32", "#a06a3a", "#7a4a2a", "#94603a"] : ["#d9574a", "#4f86c9", "#c98a3f", "#8a62b8"], wall = land === WEST ? ["#6b4424", "#80522a", "#5c371d", "#74492a"] : ["#b03d33", "#3767a3", "#a06a29", "#6a4694"]; for (let i = 0, n = 0; i < 160 && n < 5; i++) { const X = 40 + q() * 640, Y = 320 + q() * 940; if (free(X, Y, 60) && off(X, Y)) { hs.push(X, Y); house(x, X, Y, roof[n % 4], wall[n % 4]); n++; } }
    for (let i = 0; i < (land === WEST ? 110 : 260); i++) { const X = q() * W, Y = 300 + q() * 1060, z = 0.55 + q() * 0.5; if (free(X, Y, 30 + 26 * z) && off(X, Y)) tree(x, X, Y, z, q() < 0.5); }
    const dots = [["#ffffff", "#ffe14a", "#ff8fb1"], ["#4f8a86", "#6fae9c", "#3f7672"], ["#ffffff", "#c3d6e6", "#ffffff"], ["#b9783f", "#f2cd97", "#9c6433"]][land]; for (let i = 0; i < 120; i++) { const X = q() * W, Y = 280 + q() * 1100; if (!free(X, Y, 34)) continue; x.fillStyle = dots[i % 3]; x.beginPath(); x.arc(X, Y, land === WEST ? 4 : 3, 0, 6.2832); x.fill(); }
    // Gleise: Schotter, Schwellen, Schienen
    const n = land === NIGHT, bed = n ? "#7f7a86" : land === WINTER ? "#c4ccd6" : "#c9b594", wood = n ? "#4a3a3a" : "#7a5230"; x.lineJoin = "round"; x.lineCap = "butt"; railPath(x); x.strokeStyle = n ? "#4a4a5c" : land === WINTER ? "#93a3b5" : "#8d7a62"; x.lineWidth = 54; x.stroke(); x.strokeStyle = bed; x.lineWidth = 46; x.stroke(); x.setLineDash([9, 13]); x.strokeStyle = wood; x.lineWidth = 40; x.stroke(); x.setLineDash([]);
    x.strokeStyle = n ? "#b9c4dc" : "#59606e"; x.lineWidth = 27; x.stroke(); x.strokeStyle = bed; x.lineWidth = 19; x.stroke(); x.setLineDash([9, 13]); x.strokeStyle = wood; x.lineWidth = 19; x.stroke(); x.setLineDash([]);
  }
  /** Alles, was über den Zügen liegt: Berg mit Tunneln, Bahnhofsdächer, Anzeigetafel */
  function paintRoofs(x) {
    const Z = LAND[land], g = x.createLinearGradient(0, 0, 0, TOP); g.addColorStop(0, Z.sky[0]); g.addColorStop(1, Z.sky[1]); x.fillStyle = g; x.fillRect(0, 0, W, TOP - 18);
    if (land === NIGHT) { x.fillStyle = "#dfe6ff"; for (let i = 0; i < 46; i++) x.fillRect(i * 97 % W, i * 53 % 150, 2 + i % 3, 2 + i % 3); el(x, 560, 52, 30, 30, "#f6efc4"); el(x, 547, 45, 27, 27, "#1a2045"); }
    for (const [col, a, h] of [[Z.hill[0], 0, 120], [Z.hill[1], 60, 74]]) { x.fillStyle = col; x.beginPath(); x.moveTo(0, TOP - 18); if (land === WEST) for (let i = 0; i <= 5; i++) { const X = i * 150 - a, H = TOP - 18 - h - (i % 2) * 26; x.lineTo(X, TOP - 50); x.lineTo(X + 14, H); x.lineTo(X + 88, H); x.lineTo(X + 104, TOP - 50); } else for (let i = 0; i <= 6; i++) { x.lineTo(i * 120 - a, TOP - 18 - h - (i % 2) * 40); x.lineTo(i * 120 + 60 - a, TOP - 18 - h * 0.35); } x.lineTo(W, TOP - 18); x.closePath(); x.fill(); }
    x.fillStyle = Z.sill; x.fillRect(0, TOP - 24, W, 14); for (let c = 0; c < NC; c++) { const X = COLS[c]; x.fillStyle = "#5a5466"; x.beginPath(); x.moveTo(X - 47, TOP + 2); x.lineTo(X - 47, TOP - 46); x.arc(X, TOP - 46, 47, Math.PI, 0); x.lineTo(X + 47, TOP + 2); x.closePath(); x.fill(); x.fillStyle = "#1c1826"; x.beginPath(); x.moveTo(X - 33, TOP + 2); x.lineTo(X - 33, TOP - 42); x.arc(X, TOP - 42, 33, Math.PI, 0); x.lineTo(X + 33, TOP + 2); x.closePath(); x.fill(); x.fillStyle = "#b9b2c6"; for (let k = 0; k < 5; k++) { const a = Math.PI + (k + 0.5) * Math.PI / 5; x.beginPath(); x.arc(X + Math.cos(a) * 40, TOP - 44 + Math.sin(a) * 40, 5, 0, 6.2832); x.fill(); } }
    // Bahnhöfe
    x.fillStyle = "#b8a78c"; x.fillRect(0, 1392, W, 208); x.fillStyle = "#cfc0a6"; x.fillRect(0, 1392, W, 8); for (let c = 0; c < NC; c++) { const X = COLS[c], G = GOAL[goalAt[c]]; x.fillStyle = "rgba(0,0,0,0.25)"; x.fillRect(X - 70, 1410, 152, 126); box(x, X - 76, 1398, 152, 130, 12, "#fff4e0"); box(x, X - 80, 1390, 160, 50, 12, G.a); x.fillStyle = G.d; x.fillRect(X - 80, 1428, 160, 12); for (let k = 0; k < 4; k++) { x.fillStyle = k & 1 ? G.l : WHITE; x.beginPath(); x.arc(X - 60 + k * 40, 1440, 20, 0, Math.PI); x.fill(); } el(x, X, 1493, 32, 32, G.a); sign(x, goalAt[c], X, 1493, 21, WHITE); }
    box(x, 8, 1540, W - 16, 56, 10, "#0d1430"); x.strokeStyle = "#5d6a9c"; x.lineWidth = 3; rr(x, 8, 1540, W - 16, 56, 10); x.stroke();
  }

  /** Wagen: Mitte (X, Y), Winkel a; i = 0 Lok */
  function drawCar(x, t, i, X, Y, a) {
    const G = t.kind === PARTY ? GOAL[(i + (time * 5 | 0)) % 4] : GOAL[t.goal], k = t.kind; x.save(); x.translate(X + 6, Y + 8); x.rotate(a); if (k !== GHOST) box(x, -27, -18, 54, 36, 9, "rgba(20,30,20,0.32)"); x.restore(); x.save(); x.translate(X, Y); x.rotate(a);
    if (i < t.n - 1) { x.fillStyle = INK; x.fillRect(-36, -4, 14, 8); }
    if (k === HANDCAR) {                             // Draisine
      box(x, -24, -18, 48, 36, 6, "#8a5a32"); box(x, -20, -14, 40, 28, 4, "#b57b46"); const h = Math.sin(time * 13) * 7; x.strokeStyle = INK; x.lineWidth = 5; x.beginPath(); x.moveTo(-14, h * 0.4); x.lineTo(14, -h * 0.4); x.stroke(); el(x, -15, h * 0.5, 9, 9, G.a); el(x, 15, -h * 0.5, 9, 9, G.a); el(x, -15, h * 0.5, 5.5, 5.5, "#ffd9b0"); el(x, 15, -h * 0.5, 5.5, 5.5, "#ffd9b0");
    } else if (k === STEAM) {
      if (i === 0) { box(x, -27, -18, 26, 36, 5, G.d); box(x, -24, -14, 18, 28, 4, G.a); box(x, -4, -13, 30, 26, 11, "#3a3a46"); box(x, -2, -9, 26, 10, 5, "#5a5a68"); el(x, 16, 0, 8, 8, "#1f1f28"); el(x, 16, 0, 4.5, 4.5, "#77778a"); x.fillStyle = YELLOW; x.fillRect(2, -13, 4, 26); x.fillStyle = RED; x.fillRect(26, -14, 5, 28); }
      else { box(x, -26, -17, 52, 34, 5, "#6b4a30"); box(x, -22, -13, 44, 26, 3, G.d); const q = (i + t.id) % 3; if (q === 0) for (let j = 0; j < 5; j++) el(x, -15 + j * 7.5, (j & 1 ? 5 : -5), 6.5, 6.5, "#2a2a33"); else if (q === 1) { x.fillStyle = "#c98a4b"; for (let j = 0; j < 3; j++) x.fillRect(-19, -10 + j * 7, 38, 5); } else { box(x, -18, -9, 15, 18, 3, "#ffb84d"); box(x, 2, -9, 15, 18, 3, "#8bd3ff"); } }
    } else if (k === EXPRESS) {
      x.beginPath(); if (i === 0) { x.moveTo(-28, -18); x.lineTo(6, -18); x.quadraticCurveTo(32, -14, 34, 0); x.quadraticCurveTo(32, 14, 6, 18); x.lineTo(-28, 18); } else { x.rect(-28, -18, 56, 36); } x.closePath(); x.fillStyle = "#f4f7fb"; x.fill(); x.fillStyle = G.a; x.fillRect(-28, -18, i === 0 ? 36 : 56, 7); x.fillRect(-28, 11, i === 0 ? 36 : 56, 7); if (i === 0) { x.fillStyle = "#27324a"; x.beginPath(); x.moveTo(8, -10); x.quadraticCurveTo(24, -7, 25, 0); x.quadraticCurveTo(24, 7, 8, 10); x.closePath(); x.fill(); }
    } else if (k === GOLD || k === ROYAL) {
      box(x, -27, -18, 54, 36, i === 0 ? 13 : 6, "#b9820a"); box(x, -23, -14, 46, 28, i === 0 ? 10 : 4, "#ffd23e"); x.fillStyle = "#fff3b8"; x.fillRect(-18, -10, 34, 5); if (i === 0) { x.fillStyle = G.a; x.fillRect(-23, -4, 46, 8); } else if (k === GOLD) el(x, 0, 0, 9, 9, "#fff3b8"); else { x.fillStyle = "#7a1f4a"; for (let j = 0; j < 3; j++) x.fillRect(-18 + j * 14, 2, 9, 9); }
      if (k === ROYAL && i === 0) { x.fillStyle = "#fff3b8"; x.strokeStyle = "#8a5a00"; x.lineWidth = 2; x.beginPath(); x.moveTo(-12, -11); x.lineTo(10, -13); x.lineTo(2, -5); x.lineTo(14, 0); x.lineTo(2, 5); x.lineTo(10, 13); x.lineTo(-12, 11); x.closePath(); x.fill(); x.stroke(); }
    } else if (k === GHOST) {
      x.globalAlpha = 0.72; x.fillStyle = "#dff7ff"; x.beginPath(); x.moveTo(28, 0); x.quadraticCurveTo(26, -20, 0, -19); for (let j = 0; j < 4; j++) x.lineTo(-10 - j * 7, -17 + (j & 1) * 6 + Math.sin(time * 9 + j + i) * 3); x.lineTo(-29, 0); for (let j = 3; j >= 0; j--) x.lineTo(-10 - j * 7, 17 - (j & 1) * 6 + Math.sin(time * 9 + j + i) * 3); x.lineTo(0, 19); x.quadraticCurveTo(26, 20, 28, 0); x.closePath(); x.fill(); x.fillStyle = G.a; x.globalAlpha = 0.8; x.fillRect(-20, -4, 26, 8); if (i === 0) { el(x, 13, -7, 4.5, 6, INK); el(x, 13, 7, 4.5, 6, INK); } x.globalAlpha = 1;
    } else if (k === BOMB && i > 0) {
      box(x, -27, -18, 54, 36, 5, "#5b3a22"); for (let j = 0; j < 3; j++) { box(x, -21, -13 + j * 9, 40, 8, 3, "#e23b32"); x.fillStyle = "#ffd9c2"; x.fillRect(-16, -13 + j * 9, 4, 8); x.fillRect(10, -13 + j * 9, 4, 8); } if ((time * 12 | 0) & 1) { el(x, -24, 0, 9, 9, "#ffb35c"); el(x, -24, 0, 4.5, 4.5, "#fff7c0"); }
    } else {
      box(x, -27, -18, 54, 36, i === 0 ? 11 : 6, G.d); box(x, -24, -15, 48, 30, i === 0 ? 9 : 4, G.a); x.fillStyle = G.l; x.fillRect(-20, -11, i === 0 ? 26 : 40, 6); if (i === 0) { box(x, 9, -11, 11, 22, 4, "#27324a"); el(x, 25, -10, 3.5, 3.5, "#fff7c0"); el(x, 25, 10, 3.5, 3.5, "#fff7c0"); } else { x.fillStyle = "#27324a"; for (let j = 0; j < 3; j++) x.fillRect(-18 + j * 14, 2, 9, 9); }
    }
    x.restore(); if (i === 0 && k !== HANDCAR || k === HANDCAR || i === t.n - 1 && t.n > 3) { }
    x.restore();
  }
  /** Zielschild über der Lok: Farbe, Zeichen, Uhrring für die Pünktlichkeit; Dynamit zeigt die Sekunden */
  function badge(x, t, X, Y) {
    const left = clamp(1 - (time - t.start) / t.due, 0, 1), late = left <= 0, G = GOAL[t.goal], hot = late || t.kind === BOMB && left < 0.4, b = hot ? 1 + 0.1 * Math.sin(time * 14) : 1, r = 25 * b; el(x, X, Y, r + 4, r + 4, INK); el(x, X, Y, r, r, WHITE); x.strokeStyle = hot ? RED : left < 0.25 ? ORANGE : GREEN; x.lineWidth = 6; x.beginPath(); x.arc(X, Y, r - 3, -Math.PI / 2, -Math.PI / 2 + (late ? 6.2832 : 6.2832 * left)); x.stroke();
    if (t.kind === PARTY) { for (let k = 0; k < 4; k++) { x.fillStyle = GOAL[k].a; x.beginPath(); x.moveTo(X, Y); x.arc(X, Y, r * 0.66, k * 1.5708 + time * 3, k * 1.5708 + 1.5708 + time * 3); x.closePath(); x.fill(); } } else sign(x, t.goal, X, Y, r * 0.62, G.a);
    if (t.kind === BOMB) { const s = Math.max(0, Math.ceil(t.due - time + t.start)), q = X > 560 ? -46 : 46; box(x, X + q - 20, Y - 18, 40, 36, 8, hot ? RED : INK); text(x, String(s), X + q, Y + 10, 28, WHITE); }
    if (t.hold > 0) { box(x, X + 20, Y - 36, 30, 30, 7, RED); x.fillStyle = WHITE; x.fillRect(X + 28, Y - 29, 5, 16); x.fillRect(X + 37, Y - 29, 5, 16); }
  }
  /** Gepunktete Vorschau: wohin der Zug bei jetziger Weichenlage fährt */
  function preview(x, t, k) {
    const d = destination(t), good = t.kind === PARTY || goalAt[d] === t.goal; x.fillStyle = GOAL[t.goal].a; x.strokeStyle = WHITE; x.lineWidth = 2; x.globalAlpha = good ? 0.95 : 0.5; x.beginPath(); let c = colOf(t), y = cars[k * 24 + 1]; const s0 = t.s < rowStart(t) ? rowStart(t) : t.s, off = (time * 60) % 34;
    for (let s = t.s + 52 - off % 34; s < s0; s += 34) { if (s < t.s + 30) continue; place(t, s); x.moveTo(P.x + 5, P.y); x.arc(P.x, P.y, 5, 0, 6.2832); }
    for (let r = t.row; r < NR; r++) { const n = branch[r][c] >= 0 && turned[r][c] ? branch[r][c] : c, y0 = ROW0 + r * ROW; for (let q = 17 - off % 34; q < ROW; q += 34) { if (q < 0) continue; const Y = y0 + q; if (Y < y + 34) continue; const X = n === c ? COLS[c] : COLS[c] + (COLS[n] - COLS[c]) * ease(Math.min(1, q / BEND)); x.moveTo(X + 5, Y); x.arc(X, Y, 5, 0, 6.2832); } c = n; }
    x.stroke(); x.fill(); const X = COLS[c], Y = 1345; if (cars[k * 24 + 1] < 1270) { x.globalAlpha = 1; } x.globalAlpha = 1;
  }
  function drawSwitch(x, r, c) {
    const d = branch[r][c], X = COLS[c], Y = ROW0 + r * ROW, on = turned[r][c], q = 1 + flip[r][c] * 0.25, dir = d > c ? 1 : -1;
    // gesperrten Schenkel absperren
    const bx = on ? X : X + dir * DX * ease(0.42), by = on ? Y + 92 : Y + BEND * 0.42; x.save(); x.translate(bx, by); if (!on) x.rotate(-dir * 0.75); box(x, -22, -6, 44, 12, 4, WHITE); x.fillStyle = RED; x.fillRect(-14, -6, 9, 12); x.fillRect(4, -6, 9, 12); x.restore();
    // Stellknopf mit Pfeil
    el(x, X + 3, Y + 5, 37 * q, 37 * q, "rgba(20,30,20,0.35)"); el(x, X, Y, 36 * q, 36 * q, WHITE); el(x, X, Y, 31 * q, 31 * q, on ? "#ff8a1e" : "#2f6df0"); x.save(); x.translate(X, Y); x.rotate((on ? -dir * 0.78 : 0) * (1 - flip[r][c])); x.fillStyle = WHITE; x.beginPath(); x.moveTo(0, 23); x.lineTo(17, 3); x.lineTo(7, 3); x.lineTo(7, -20); x.lineTo(-7, -20); x.lineTo(-7, 3); x.lineTo(-17, 3); x.closePath(); x.fill(); x.restore();
    if (ice[r][c]) { const n = ice[r][c]; el(x, X, Y, 43 * q, 43 * q, "rgba(150,220,255,0.55)"); x.strokeStyle = WHITE; x.lineWidth = 4; x.beginPath(); for (let k = 0; k < 6; k++) { const a = k * 1.0472; x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * 32, Y + Math.sin(a) * 32); } x.stroke(); if (n < 3) { x.strokeStyle = "#2b5f96"; x.lineWidth = 3; x.beginPath(); x.moveTo(X - 26, Y - 20); x.lineTo(X - 6, Y - 4); x.lineTo(X - 12, Y + 14); x.lineTo(X + 8, Y + 30); if (n < 2) { x.moveTo(X + 28, Y - 18); x.lineTo(X + 8, Y - 6); x.lineTo(X + 24, Y + 14); } x.stroke(); } return; }
  }
  /** Hindernis je Landschaft: Schaf, Katze, Schneemann, Kuh */
  function drawBlock(x, s) {
    const X = s.x, Y = s.y + Math.sin(s.t * (s.go ? 30 : 4)) * 3, h = s.go || 1; el(x, X + 5, Y + 14, 26, 12, "rgba(20,30,20,0.3)");
    if (land === WINTER) { el(x, X, Y + 6, 20, 17, WHITE); el(x, X, Y - 13, 13, 13, "#f3f8ff"); x.strokeStyle = RED; x.lineWidth = 6; x.beginPath(); x.moveTo(X - 11, Y - 4); x.lineTo(X + 11, Y - 4); x.stroke(); box(x, X - 11, Y - 40, 22, 17, 3, INK); x.fillStyle = INK; x.fillRect(X - 17, Y - 25, 34, 5); el(x, X - 5, Y - 15, 2.3, 2.3, INK); el(x, X + 5, Y - 15, 2.3, 2.3, INK); x.fillStyle = "#ff8a1e"; x.beginPath(); x.moveTo(X, Y - 12); x.lineTo(X + 13 * h, Y - 9); x.lineTo(X, Y - 8); x.closePath(); x.fill(); }
    else {
      const cow = land === WEST, cat = land === NIGHT; x.strokeStyle = cow ? "#5c371d" : INK; x.lineWidth = 6; x.beginPath(); for (const q of [-12, -4, 6, 13]) { x.moveTo(X + q, Y + 8); x.lineTo(X + q + (s.go ? Math.sin(s.t * 30 + q) * 5 : 0), Y + 22); } x.stroke();
      if (cat) { x.lineWidth = 6; x.beginPath(); x.moveTo(X - 20 * h, Y + 2); x.quadraticCurveTo(X - 36 * h, Y - 4, X - 30 * h, Y - 24); x.stroke(); el(x, X, Y, 22, 13, "#1b1626"); el(x, X + 21 * h, Y - 9, 13, 12, "#1b1626"); x.fillStyle = "#1b1626"; x.beginPath(); x.moveTo(X + 21 * h - 12, Y - 13); x.lineTo(X + 21 * h - 9, Y - 28); x.lineTo(X + 21 * h, Y - 17); x.lineTo(X + 21 * h + 9, Y - 28); x.lineTo(X + 21 * h + 12, Y - 13); x.fill(); el(x, X + 21 * h - 5, Y - 10, 3.6, 4.4, "#b8ff5a"); el(x, X + 21 * h + 5, Y - 10, 3.6, 4.4, "#b8ff5a"); }
      else if (cow) { box(x, X - 24, Y - 14, 46, 26, 10, "#a5673a"); el(x, X - 8, Y - 5, 8, 6, WHITE); el(x, X + 9, Y + 3, 6, 5, WHITE); box(x, X + 26 * h - 11, Y - 18, 22, 20, 7, "#8a5230"); x.strokeStyle = "#fff4e0"; x.lineWidth = 5; x.beginPath(); x.moveTo(X + 26 * h - 9, Y - 17); x.lineTo(X + 26 * h - 17, Y - 27); x.moveTo(X + 26 * h + 9, Y - 17); x.lineTo(X + 26 * h + 17, Y - 27); x.stroke(); el(x, X + 26 * h, Y - 2, 8, 5, "#f0b89a"); }
      else { for (const q of [[-15, 0], [-5, -9], [8, -9], [16, 0], [6, 7], [-7, 7], [0, 0]]) el(x, X + q[0], Y + q[1], 12, 11, WHITE); el(x, X + 22 * h, Y - 4, 9, 11, INK); el(x, X + 24 * h, Y - 7, 2.6, 2.6, WHITE); }
    }
    if (!s.go) { const k = 0.5 + 0.5 * Math.sin(time * 8); x.strokeStyle = YELLOW; x.lineWidth = 5; x.beginPath(); x.arc(X, Y - 4, 40 + k * 8, 0, 6.2832); x.stroke(); }
  }
  function drawCross(x) {
    const red = cross.on || cross.warn > 0; for (let c = 0; c < NC; c++) { const X = COLS[c] + 40, Y = CROSS_Y - 56, b = red && (time * 4) % 1 < 0.5; box(x, X - 9, Y - 16, 18, 34, 6, INK); el(x, X, Y - 7, 6, 6, red ? (b ? RED : "#7a2020") : "#4a2a2a"); el(x, X, Y + 8, 6, 6, red ? "#1f4a2a" : GREEN); if (red) { x.fillStyle = WHITE; x.fillRect(COLS[c] - 32, CROSS_Y - 37, 64, 8); x.fillStyle = RED; for (let k = 0; k < 4; k++) x.fillRect(COLS[c] - 32 + k * 16, CROSS_Y - 37, 8, 8); } }
    if (cross.on) for (let i = 0; i < 6; i++) { const X = cross.x - cross.dir * i * 60; if (X < -50 || X > W + 50) continue; x.fillStyle = "rgba(20,30,20,0.3)"; x.fillRect(X - 22, CROSS_Y - 10, 56, 36); box(x, X - 28, CROSS_Y - 19, 56, 38, i ? 6 : 14, "#51307d"); box(x, X - 24, CROSS_Y - 15, 48, 30, i ? 4 : 11, "#8a5bd0"); x.fillStyle = i ? "#ffe9a8" : "#27324a"; if (i) for (let j = 0; j < 3; j++) x.fillRect(X - 18 + j * 14, CROSS_Y - 5, 9, 10); else x.fillRect(X + cross.dir * 10 - 5, CROSS_Y - 11, 10, 22); }
  }
  function flame(x, X, Y, s, on) { x.fillStyle = on ? "#ff8a1e" : "rgba(255,255,255,0.22)"; x.beginPath(); x.moveTo(X, Y - 17 * s); x.quadraticCurveTo(X + 15 * s, Y - 2 * s, X + 9 * s, Y + 10 * s); x.quadraticCurveTo(X, Y + 17 * s, X - 9 * s, Y + 10 * s); x.quadraticCurveTo(X - 13 * s, Y - 1 * s, X, Y - 17 * s); x.fill(); if (on) el(x, X, Y + 6 * s, 5 * s, 6 * s, "#ffe28a"); }
  function head(x) {
    // Bahnhofsuhr: Restzeit der Schicht; Balken: Gesamtverspätung; Flammen: Vorrat für Volldampf
    const f = clamp(time / SHIFT, 0, 1), X = 62, Y = 66, w = 190, l = 116, d = delay / LIMIT; el(x, X, Y, 44, 44, INK); el(x, X, Y, 38, 38, WHITE); x.fillStyle = "rgba(47,109,240,0.28)"; x.beginPath(); x.moveTo(X, Y); x.arc(X, Y, 34, -Math.PI / 2 + f * 6.2832, Math.PI * 1.5); x.closePath(); x.fill(); x.strokeStyle = INK; x.lineWidth = 3; x.beginPath(); for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6; x.moveTo(X + Math.cos(a) * 30, Y + Math.sin(a) * 30); x.lineTo(X + Math.cos(a) * 35, Y + Math.sin(a) * 35); } x.stroke(); const a = -Math.PI / 2 + f * 6.2832; x.lineWidth = 5; x.lineCap = "round"; x.beginPath(); x.moveTo(X, Y); x.lineTo(X + Math.cos(a) * 28, Y + Math.sin(a) * 28); x.stroke(); el(x, X, Y, 5, 5, RED);
    const wob = shown > 0 ? Math.sin(time * 50) * 4 * shown : 0; text(x, L("VERSPÄTUNG", "DELAY"), l + 2 + wob, 104, 19, WHITE, INK, "left"); box(x, l - 4 + wob, 110, w + 8, 30, 15, INK); if (d > 0.01) box(x, l + wob, 114, Math.max(22, w * d), 22, 11, d > 0.66 ? RED : d > 0.33 ? ORANGE : YELLOW); text(x, Math.round(delay) + " / 60 min", l + w / 2 + wob, 133, 19, WHITE, INK);
    box(x, 326, 98, 118, 44, 20, "rgba(20,16,36,0.72)"); for (let k = 0; k < COAL; k++) flame(x, 350 + k * 35, 121, 1, k < coal);
    // Serie, darunter der Weg zum Fahrplanfieber
    if (combo > 1) text(x, combo + "×", 694, 112, 44, fever > 0 ? ORANGE : YELLOW, INK, "right"); for (let k = 0; k < FEVER_AT; k++) { const on = fever > 0 ? k < fever / 8 * FEVER_AT : k < heat; el(x, 690 - (FEVER_AT - 1 - k) * 20, 130, 7.5, 7.5, INK); el(x, 690 - (FEVER_AT - 1 - k) * 20, 130, 5, 5, on ? fever > 0 ? ORANGE : YELLOW : "rgba(255,255,255,0.3)"); }
    const m = mult(); if (m > 1) { const q = 1 + 0.08 * Math.sin(time * 12); box(x, 462, 98, 74, 44, 14, ORANGE); text(x, "×" + m, 499, 131, 32 * q | 0, WHITE, INK); }
    // Anzeigetafel: Meldung oder laufender Auftrag
    if (board.t > 0) text(x, board.s, W / 2, 1577, 27, board.c); else if (task.k >= 0) { const T = TASK[task.k]; text(x, L("AUFTRAG", "TASK"), 24, 1562, 15, "#8fa2e0", null, "left"); text(x, L(T.de, T.en), 24, 1585, 25, YELLOW, null, "left"); text(x, Math.min(task.n, T.n) + "/" + T.n, W - 26, 1579, 32, WHITE, null, "right"); }
  }
  function hints(x) {
    const k = 0.5 + 0.5 * Math.sin(time * 7); if (!warm && time < 14) { x.strokeStyle = YELLOW; x.lineWidth = 6; x.globalAlpha = 0.5 + 0.5 * k; for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) if (branch[r][c] >= 0) { x.beginPath(); x.arc(COLS[c], ROW0 + r * ROW, 44 + 9 * k, 0, 6.2832); x.stroke(); } x.globalAlpha = 1; }
    // Auftrag Volldampf: Wischpfeil neben einem fahrenden Zug
    if (task.k === 0 && task.n === 0) for (let q = 0; q < trains.length; q++) { const t = trains[q], Y = cars[q * 24 + 1]; if (!t.on || Y < 330 || Y > 1050) continue; const X = cars[q * 24] + (cars[q * 24] > 360 ? -62 : 62), z = (time * 1.4) % 1, y = Y - 40 + z * 110; x.globalAlpha = 1 - z * z; x.strokeStyle = INK; x.lineCap = "round"; x.lineJoin = "round"; for (const [w, c] of [[20, INK], [11, YELLOW]]) { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.moveTo(X, y - 46); x.lineTo(X, y); x.moveTo(X - 18, y - 18); x.lineTo(X, y); x.lineTo(X + 18, y - 18); x.stroke(); } x.globalAlpha = 1; break; }
  }
  function drawCoin(x, q, i) {
    let X = q.x, Y = q.y, k = 1; if (q.fly) { const f = q.fly * q.fly; X += (360 - X) * f; Y += (50 - Y) * f; } else if (q.t < 3) k = 0.6 + 0.4 * Math.sin(time * 14); x.globalAlpha = k;
    if (q.clock) { el(x, X, Y, 21, 21, INK); el(x, X, Y, 17, 17, "#b9ffd0"); x.strokeStyle = INK; x.lineWidth = 4; x.lineCap = "round"; x.beginPath(); x.moveTo(X, Y - 10); x.lineTo(X, Y); x.lineTo(X + 8, Y + 4); x.stroke(); }
    else { const w = Math.max(0.25, Math.abs(Math.cos(time * 3.4 + i * 0.5))); el(x, X, Y, 17 * w + 2, 19, "#8a5a00"); el(x, X, Y, 15 * w, 16, "#ffd23e"); el(x, X, Y, 8 * w, 9, "#fff0a8"); } x.globalAlpha = 1;
  }
  function weather(x) {
    if (host.quality === 0) return; if (land === WINTER) { x.fillStyle = WHITE; x.globalAlpha = 0.9; for (let i = 0; i < 40; i++) { const z = flakes[i * 3 + 2]; x.fillRect(flakes[i * 3], flakes[i * 3 + 1], 4 * z + 2, 4 * z + 2); } }
    else if (land === NIGHT) { x.fillStyle = "#e6ff8a"; for (let i = 0; i < 20; i++) { x.globalAlpha = 0.25 + 0.6 * Math.abs(Math.sin(time * 1.5 + i)); x.fillRect(flakes[i * 3] - 2, flakes[i * 3 + 1] - 2, 6, 6); } }
    else if (land === WEST) { x.fillStyle = "#fff0d0"; x.globalAlpha = 0.35; for (let i = 0; i < 24; i++) x.fillRect(flakes[i * 3], flakes[i * 3 + 1], 26 * flakes[i * 3 + 2], 3); } x.globalAlpha = 1;
  }

  function render(x) {
    if (HAS_OC) { if (!ground) { ground = new OffscreenCanvas(W, 1600); paintGround(ground.getContext("2d")); roofs = new OffscreenCanvas(W, 1600); paintRoofs(roofs.getContext("2d")); } x.drawImage(ground, 0, 0); } else paintGround(x);
    if (fever > 0 && host.quality !== 0) { x.globalAlpha = 0.3 + 0.15 * Math.sin(time * 9); x.strokeStyle = YELLOW; x.lineWidth = 13; x.lineCap = "butt"; railPath(x); x.stroke(); x.globalAlpha = 1; }
    if (land === NIGHT) { x.fillStyle = "rgba(255,240,170,0.2)"; for (let k = 0; k < trains.length; k++) if (trains[k].on && trains[k].kind !== GHOST) { const o = k * 24, X = cars[o], Y = cars[o + 1], a = cars[o + 2]; x.beginPath(); x.moveTo(X + Math.cos(a) * 22, Y + Math.sin(a) * 22); x.lineTo(X + Math.cos(a - 0.34) * 190, Y + Math.sin(a - 0.34) * 190); x.lineTo(X + Math.cos(a + 0.34) * 190, Y + Math.sin(a + 0.34) * 190); x.closePath(); x.fill(); } }
    for (let k = 0; k < trains.length; k++) if (trains[k].on) preview(x, trains[k], k);
    for (let i = 0; i < coins.length; i++) if (coins[i].on && !coins[i].fly) drawCoin(x, coins[i], i);
    for (let r = 0; r < NR; r++) for (let c = 0; c < NC; c++) if (branch[r][c] >= 0) drawSwitch(x, r, c);
    for (let k = 0; k < trains.length; k++) if (trains[k].on) { const t = trains[k], o = k * 24; if (t.boost > 0) { const e = o + (t.n - 1) * 3, a = cars[e + 2], z = 40 + Math.sin(time * 40) * 12; x.strokeStyle = ORANGE; x.lineWidth = 20; x.lineCap = "round"; x.beginPath(); x.moveTo(cars[e] - Math.cos(a) * 24, cars[e + 1] - Math.sin(a) * 24); x.lineTo(cars[e] - Math.cos(a) * z, cars[e + 1] - Math.sin(a) * z); x.stroke(); x.strokeStyle = "#fff0a8"; x.lineWidth = 9; x.stroke(); } for (let i = t.n - 1; i >= 0; i--) drawCar(x, t, i, cars[o + i * 3], cars[o + i * 3 + 1], cars[o + i * 3 + 2]); }
    drawCross(x); for (const s of sheep) if (s.on) drawBlock(x, s);
    weather(x);
    if (HAS_OC) x.drawImage(roofs, 0, 0); else paintRoofs(x);
    // Ausbau der Bahnhöfe: Fähnchen, Lichterkette, goldenes Dach
    for (let c = 0; c < NC; c++) { const X = COLS[c], n = Math.min(3, got[c] / 3 | 0), h = lift[c] * 18; if (n > 2) { box(x, X - 80, 1390 - h, 160, 40, 12, "#ffd23e"); x.fillStyle = "#fff3b8"; x.fillRect(X - 66, 1398 - h, 132, 6); } if (n > 0) for (const q of [-66, 66]) { x.fillStyle = INK; x.fillRect(X + q - 2, 1352 - h, 4, 42); x.fillStyle = GOAL[goalAt[c]].a; x.beginPath(); x.moveTo(X + q + 2, 1353 - h); x.lineTo(X + q + 24 + Math.sin(time * 6 + q) * 4, 1362 - h); x.lineTo(X + q + 2, 1372 - h); x.closePath(); x.fill(); } if (n > 1) for (let k = 0; k < 7; k++) el(x, X - 66 + k * 22, 1424 - h * 0.5, 5.5, 5.5, ((time * 4 | 0) + k) % 3 ? "#fff3b8" : ORANGE); for (let k = 0; k < 3; k++) sign(x, 3, X + 52, 1470 + k * 22, 9, k < n ? "#f7a400" : "rgba(0,0,0,0.15)"); }
    for (let c = 0; c < NC; c++) { const X = COLS[c]; if (cheer[c] > 0) { const h = Math.abs(Math.sin(cheer[c] * 12)) * 16; for (const q of [-46, 0, 46]) { el(x, X + q, 1384 - h, 8, 8, "#ffd9b0"); x.strokeStyle = GOAL[goalAt[c]].l; x.lineWidth = 6; x.beginPath(); x.moveTo(X + q - 12, 1372 - h); x.lineTo(X + q, 1396 - h); x.lineTo(X + q + 12, 1372 - h); x.stroke(); } } if (sad[c] > 0) { x.strokeStyle = RED; x.lineWidth = 14; x.lineCap = "round"; x.beginPath(); x.moveTo(X - 36, 1457); x.lineTo(X + 36, 1529); x.moveTo(X + 36, 1457); x.lineTo(X - 36, 1529); x.stroke(); } }
    for (let k = 0; k < trains.length; k++) if (trains[k].on) { const o = k * 24, y = cars[o + 1]; badge(x, trains[k], cars[o] + (cars[o] > 560 ? -38 : 38), Math.max(TOP + 4, y - 30)); }
    for (const p of puffs) if (p.t > 0) { x.globalAlpha = p.t * 0.6; el(x, p.x, p.y, p.r, p.r, p.c); } x.globalAlpha = 1;
    for (const w of wreck) if (w.t > 0) { const k = 1 + w.z / 260; el(x, w.x + 8, w.y + 10, 24, 15, "rgba(20,30,20,0.3)"); x.save(); x.translate(w.x, w.y - w.z * 0.5); x.scale(k, k); if (w.t < 0.3) x.globalAlpha = w.t / 0.3; drawCar(x, w.q, w.i, 0, 0, w.a); x.restore(); } x.globalAlpha = 1;
    for (const w of alarm) if (w.t > 0) { const k = 1 + 0.16 * Math.sin(time * 22), r = 34 * k; x.lineJoin = "round"; x.beginPath(); x.moveTo(w.x, w.y - r); x.lineTo(w.x + r, w.y + r * 0.8); x.lineTo(w.x - r, w.y + r * 0.8); x.closePath(); x.fillStyle = YELLOW; x.fill(); x.strokeStyle = RED; x.lineWidth = 8; x.stroke(); text(x, "!", w.x, w.y + r * 0.62, 44, INK); }
    for (let i = 0; i < coins.length; i++) if (coins[i].on && coins[i].fly) drawCoin(x, coins[i], i);
    if (rush > 0 || fever > 0) { x.strokeStyle = fever > 0 ? YELLOW : ORANGE; x.globalAlpha = 0.55 + 0.35 * Math.sin(time * 8); x.lineWidth = 12; x.strokeRect(6, 6, W - 12, 1588); x.globalAlpha = 1; }
    head(x); hints(x);
    if (shout.t > 0) { const a = Math.min(1, shout.t * 3), b = Math.max(0, shout.t - 1.15) * 5, z = Math.min(76, 860 / shout.s.length); x.globalAlpha = a; text(x, shout.s, W / 2, 640, z * (1 + b * 0.16) | 0, shout.c, INK); if (shout.sub) text(x, shout.sub, W / 2, 694, 36, WHITE, INK); x.globalAlpha = 1; }
  }
  const intensity = () => clamp(time / SHIFT * 0.7 + delay / LIMIT * 0.1 + (rush > 0 || fever > 0 ? 0.25 : 0), 0, 1);

  // Eigene Musik: Dampflok-Polka in G, 16 Takte; Becken und Bass schnaufen wie eine Lok
  const song = {
    bpm: 116, bpmMax: 164, root: 55, scale: Scales.MAJOR, progression: [0, 0, 3, 0, 4, 4, 0, 4, 0, 0, 3, 0, 3, 0, 4, 0],
    leadWave: Wave.PULSE25, bassWave: Wave.TRI, arpWave: Wave.PULSE12, drums: Drums.SHUFFLE, bassStyle: BassStyle.OOMPAH, swing: 0.1, density: 0.5, leadOctave: 1, echo: 0.12, vibrato: 0.25, seed: 23,
    tune: {
      lead: `
        d5 . g5 . b5 . g5 . d5 . g5 . b5 . . . |
        a5 . b5 . a5 . g5 . e5 . d5 . . . - . |
        e5 . g5 . c6 . g5 . e5 . g5 . c6 . . . |
        b5 . c6 . b5 . a5 . g5 . . . - . d5 . |
        f#5 . a5 . d6 . a5 . f#5 . a5 . d6 . . . |
        c6 . d6 . c6 . a5 . f#5 . d5 . . . - . |
        g5 . a5 . b5 . c6 . d6 . b5 . g5 . . . |
        a5 . a5 . b5 . a5 . d5 . - . d5 . d5 . |
        g5 . . . b5 . d6 . g6 . . . d6 . . . |
        e6 . d6 . b5 . g5 . d6 . . . - . b5 . |
        c6 . . . e6 . c6 . g5 . . . c6 . . . |
        b5 . a5 . g5 . b5 . d6 . . . - . . . |
        e6 . e6 . c6 . e6 . g6 . . . e6 . . . |
        d6 . d6 . b5 . d6 . g6 . . . d6 . . . |
        c6 . a5 . f#5 . a5 . d6 . c6 . a5 . f#5 . |
        g5 . b5 . d6 . b5 . g5 . . . g5 . - .`,
      harmony: `
        - . b4 . - . b4 . - . b4 . - . d5 . |
        - . b4 . - . b4 . - . g4 . - . b4 . |
        - . c5 . - . c5 . - . c5 . - . e5 . |
        - . d5 . - . d5 . - . b4 . - . b4 . |
        - . a4 . - . a4 . - . a4 . - . f#5 . |
        - . a4 . - . a4 . - . a4 . - . f#4 . |
        - . d5 . - . d5 . - . b4 . - . b4 . |
        - . f#4 . - . a4 . - . f#4 . - . a4 . |
        - . g4 . - . b4 . - . d5 . - . b4 . |
        - . g4 . - . b4 . - . d5 . - . d5 . |
        - . g4 . - . c5 . - . e5 . - . e5 . |
        - . d5 . - . d5 . - . b4 . - . b4 . |
        - . g4 . - . c5 . - . e5 . - . c5 . |
        - . g4 . - . b4 . - . d5 . - . b4 . |
        - . f#4 . - . a4 . - . c5 . - . a4 . |
        - . b4 . - . d5 . - . b4 . b4 . - .`,
      bassA: "x . . . 5 . . . x . . . 5 . . .", bassB: "x . . . 5 . . . x . x . 5 . X .",
      stabs: "....x.......x... | ....x.......x...",
      kick: "x.......x.......", snare: "..x...x...x...x.", hat: "x.xxx.xxx.xxx.xx",
      harmonyWave: Wave.PULSE12, bassOctave: 1, bassGain: 0.7, leadGain: 1.15, sparkle: true
    }
  };
  const sfx = [
    { wave: Wave.PULSE25, f0: 622, f1: 640, dur: 0.22, vol: 0.12, vibrato: 0.2 },                     // 0 Zug kommt (Pfiff)
    { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.3, vol: 0.22, arp: [0, 4, 7, 12] },                // 1 pünktlich
    { wave: Wave.TRI, f0: 523, f1: 523, dur: 0.2, vol: 0.2, arp: [0, 4] },                            // 2 angekommen, verspätet
    { wave: Wave.NOISE, f0: 3000, f1: 160, dur: 0.75, vol: 0.4, noise: 1, crush: 0.35 },              // 3 Zusammenstoß
    { wave: Wave.SAW, f0: 220, f1: 130, dur: 0.4, vol: 0.24, crush: 0.4, arp: [0, -5] },              // 4 falscher Bahnhof
    { wave: Wave.SAW, f0: 430, f1: 360, dur: 0.4, vol: 0.2, vibrato: 1 },                             // 5 Schaf
    { wave: Wave.PULSE50, f0: 370, f1: 370, dur: 0.45, vol: 0.18, arp: [0, 3, 6] },                   // 6 Signalhorn
    { wave: Wave.PULSE25, f0: 988, f1: 988, dur: 0.45, vol: 0.2, arp: [0, 4, 7, 12, 16] },            // 7 Serie
    { wave: Wave.PULSE12, f0: 587, f1: 587, dur: 0.9, vol: 0.26, arp: [0, 5, 9, 12, 9, 12, 17] },     // 8 Feierabend
    { wave: Wave.SAW, f0: 392, f1: 60, dur: 1.1, vol: 0.3, vibrato: 0.5, noise: 0.15 },               // 9 zu spät
    { wave: Wave.SINE, f0: 1180, f1: 1180, dur: 0.9, vol: 0.2, arp: [0, -4, 0, -4, 0, -4, 0, -4] },   // 10 Läutwerk
    { wave: Wave.NOISE, f0: 2400, f1: 900, dur: 0.06, vol: 0.26, noise: 0.8 },                        // 11 Weiche
    { wave: Wave.TRI, f0: 700, f1: 440, dur: 0.1, vol: 0.2, noise: 0.2 },                             // 12 Halt / Weiter
    { wave: Wave.PULSE50, f0: 880, f1: 880, dur: 0.16, vol: 0.16, arp: [0, 12] },                     // 13 Vorwarnung
    { wave: Wave.TRI, f0: 2100, f1: 1500, dur: 0.12, vol: 0.2, noise: 0.35 },                         // 14 Eis
    { wave: Wave.SINE, f0: 520, f1: 760, dur: 0.7, vol: 0.2, vibrato: 1 },                            // 15 Geisterzug
    { wave: Wave.PULSE25, f0: 784, f1: 784, dur: 0.3, vol: 0.2, arp: [0, 4, 7, 12] },                // 16 pünktlich, Serie 1
    { wave: Wave.PULSE25, f0: 880, f1: 880, dur: 0.3, vol: 0.2, arp: [0, 4, 7, 12] },                // 17 pünktlich, Serie 2
    { wave: Wave.PULSE25, f0: 988, f1: 988, dur: 0.3, vol: 0.2, arp: [0, 4, 7, 12] },                // 18 pünktlich, Serie 3
    { wave: Wave.PULSE25, f0: 1047, f1: 1047, dur: 0.3, vol: 0.2, arp: [0, 4, 7, 12] },                // 19 pünktlich, Serie 4
    { wave: Wave.PULSE25, f0: 1175, f1: 1175, dur: 0.3, vol: 0.2, arp: [0, 4, 7, 12] },                // 20 pünktlich, Serie 5
    { wave: Wave.PULSE25, f0: 1319, f1: 1319, dur: 0.3, vol: 0.2, arp: [0, 4, 7, 12] },                // 21 pünktlich, Serie 6
    { wave: Wave.PULSE25, f0: 1319, f1: 1319, dur: 0.12, vol: 0.13, arp: [0, 5] },                    // 22 Münze
    { wave: Wave.PULSE12, f0: 660, f1: 1320, dur: 0.22, vol: 0.2, arp: [0, 7] },                      // 23 Knapp
    { wave: Wave.NOISE, f0: 600, f1: 3400, dur: 0.5, vol: 0.26, noise: 0.9 }                          // 24 Volldampf
  ];
  const game = {
    info: { id: 23, key: "eisenbahn", title: "Die Eisenbahn kommt nie zu spät", inspiredBy: "",
      howToDe: "Weichen antippen, jeden Zug zum Bahnhof seiner Farbe leiten. Zug antippen: Halt. Nach unten wischen: Volldampf!",
      howToEn: "Tap switches, guide each train to the station of its color. Tap a train: stop. Swipe it down: full steam!" },
    theme: { bg: "#1f5a34", panel: "rgba(16,64,36,0.85)", text: "#ffffff", accent: "#ffd23e", accent2: "#ff7a5c", font: "bold sans-serif" },
    portrait: true, song: song, sfx: sfx, host: null,
    reset: reset, update: update, render: render, touchDown: touchDown, touchMove: touchMove, touchUp: touchUp, intensity: intensity,
    debug() { return { alarm, time, delay, trains, cars, branch, turned, ice, goalAt, COLS, ROW0, ROW, NR, NC, combo, best, delivered, count, sheep, cross, coins, task, land, coal, fever, rush, got, destination, colOf, rowStart, KIND, PARTY, GHOST, BOMB, ROYAL, setLand(n) { land = n; ground = roofs = null; const Q = LAND[n]; call(L(Q.de, Q.en), "", WHITE); say(L(Q.tipDe, Q.tipEn), YELLOW, 3.4); } }; }
  };
  Arcade.register(game);
})();
