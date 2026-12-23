"use strict";
// Sky Flip – Hauptfassung (Hochformat). Ursprünglich aus games/SkyFlip.kt übertragen, seither eigenständig weiterentwickelt.
// Farben sind intern ARGB-Zahlen wie im Original; die kleine Zeichenschicht [c] setzt sie in Canvas-Aufrufe um.
(function () {
    let host = null;
    const cos = Math.cos, sin = Math.sin, sqrt = Math.sqrt, abs = Math.abs, floor = Math.floor, ceil = Math.ceil, min = Math.min, max = Math.max;
    const PI = Math.PI;
    const idiv = (a, b) => Math.trunc(a / b), clamp = (v, a, b) => v < a ? a : v > b ? b : v;

    // ----- Zeichenschicht -----
    const cssCache = new Map();
    function css(col) { const k = col & 0xFFFFFF; let s = cssCache.get(k); if (s === undefined) { if (cssCache.size > 3000) cssCache.clear(); s = "#" + (k + 0x1000000).toString(16).slice(1); cssCache.set(k, s); } return s; }
    function rgba(col) { return "rgba(" + (col >> 16 & 255) + "," + (col >> 8 & 255) + "," + (col & 255) + "," + ((col >>> 24) / 255).toFixed(3) + ")"; }
    function al(col, a) { return (col & 0xFFFFFF) | (Math.trunc(clamp(a, 0, 1) * 255) << 24); }
    function mix(a, b, t) {
        const r = (a >> 16 & 255) + Math.trunc(((b >> 16 & 255) - (a >> 16 & 255)) * t), g = (a >> 8 & 255) + Math.trunc(((b >> 8 & 255) - (a >> 8 & 255)) * t), bl = (a & 255) + Math.trunc(((b & 255) - (a & 255)) * t);
        return (0xFF000000 | r << 16 | g << 8 | bl);
    }
    function radial(x, y, r, cols, stops) { return { x, y, r, cols, stops, g: null }; }      // Verlauf wird beim ersten Zeichnen angelegt
    const fill = { color: 0 }, line = { color: 0, strokeWidth: 1 }, glow = { color: -1, shader: null }, halo = { color: -1, alpha: 255, shader: null }, text = { color: 0, textSize: 10, textAlign: "center" };
    const halos = [null, null, null, null, null];
    const path = {   // Vieleck-Puffer: Typ 0 = moveTo, 1 = lineTo, 2 = close
        op: new Uint8Array(8192), p: new Float64Array(16384), n: 0,
        reset() { this.n = 0; }, rewind() { this.n = 0; },
        moveTo(x, y) { this.add(0, x, y); }, lineTo(x, y) { this.add(1, x, y); }, close() { this.add(2, 0, 0); },
        add(o, x, y) { const n = this.n; if (n >= 8192) return; this.op[n] = o; this.p[2 * n] = x; this.p[2 * n + 1] = y; this.n = n + 1; }
    };
    const c = {
        x: null,
        fillOf(p) {
            const x = this.x, s = p.shader;
            if (s) { if (!s.g) { s.g = x.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r); for (let i = 0; i < s.cols.length; i++) s.g.addColorStop(s.stops[i], rgba(s.cols[i])); } x.globalAlpha = p.alpha === undefined ? 1 : p.alpha / 255; x.fillStyle = s.g; }
            else { x.globalAlpha = (p.color >>> 24) / 255; x.fillStyle = css(p.color); }
        },
        strokeOf(p) { const x = this.x; x.globalAlpha = (p.color >>> 24) / 255; x.strokeStyle = css(p.color); x.lineWidth = p.strokeWidth; x.lineCap = "round"; x.lineJoin = "round"; },
        save() { this.x.save(); }, restore() { this.x.restore(); },
        rotate(deg, px0, py0) { const x = this.x; x.translate(px0, py0); x.rotate(deg * Math.PI / 180); x.translate(-px0, -py0); },
        drawColor(col) { const x = this.x; x.globalAlpha = (col >>> 24) / 255; x.fillStyle = css(col); x.fillRect(0, 0, host.w, host.h); },
        drawRect(a, b, d, e, p) { this.fillOf(p); this.x.fillRect(a, b, d - a, e - b); },
        drawCircle(a, b, r, p) { const x = this.x; x.beginPath(); x.arc(a, b, max(0, r), 0, 2 * Math.PI); if (p === line) { this.strokeOf(p); x.stroke(); } else { this.fillOf(p); x.fill(); } },
        drawPath(q, p) {
            const x = this.x; x.beginPath();
            for (let i = 0; i < q.n; i++) { const o = q.op[i]; if (o === 0) x.moveTo(q.p[2 * i], q.p[2 * i + 1]); else if (o === 1) x.lineTo(q.p[2 * i], q.p[2 * i + 1]); else x.closePath(); }
            if (p === line) { this.strokeOf(p); x.stroke(); } else { this.fillOf(p); x.fill(); }
        },
        fresh: false,        // true = derselbe Linienzug liegt schon im Canvas-Pfad (zweiter Strich für das Leuchten)
        drawLines(a, off, n, p) { const x = this.x; if (!this.fresh) { x.beginPath(); for (let i = off; i < off + n; i += 4) { x.moveTo(a[i], a[i + 1]); x.lineTo(a[i + 2], a[i + 3]); } this.fresh = true; } this.strokeOf(p); x.stroke(); },
        drawLine(a, b, d, e, p) { const x = this.x; x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); this.strokeOf(p); x.stroke(); },
        drawPoints(a, off, n, p) { const x = this.x, w = p.strokeWidth; x.globalAlpha = (p.color >>> 24) / 255; x.fillStyle = css(p.color); for (let i = off; i < off + n; i += 2) x.fillRect(a[i] - w / 2, a[i + 1] - w / 2, w, w); },
        drawText(t, a, b, p) { const x = this.x; x.font = "bold " + Math.round(p.textSize) + "px sans-serif"; x.textAlign = p.textAlign; x.textBaseline = "alphabetic"; x.globalAlpha = (p.color >>> 24) / 255; x.fillStyle = css(p.color); x.fillText(t, a, b); }
    };

    const STREAK_TXT = Array.from({ length: 41 }, (_, i) => "x" + i);
    const AXK = [-0.47, -0.47, -0.26, 0.26, 0.47, 0.47], AYK = [0, 0.55, 0.88, 0.88, 0.55, 0];
const PAL = [   // Boden 1/2, Decke 1/2, Sonne, Hintergrund
            [(0xFF6FD3FF | 0), (0xFF8FF0E8 | 0), (0xFFC79BFF | 0), (0xFFFFA3DC | 0), (0xFFFFC2A0 | 0), (0xFF1B1150 | 0)],
            [(0xFF79F2D8 | 0), (0xFF8FD0FF | 0), (0xFFFFC49A | 0), (0xFFFFA0B8 | 0), (0xFFFF9FCB | 0), (0xFF101F55 | 0)],
            [(0xFFB7A1FF | 0), (0xFF8FB8FF | 0), (0xFF86F5DA | 0), (0xFFB8F0FF | 0), (0xFFFFE09A | 0), (0xFF2A1258 | 0)],
            [(0xFFFFA6D9 | 0), (0xFFD3A4FF | 0), (0xFF86CCFF | 0), (0xFF8CF2EA | 0), (0xFFA8C8FF | 0), (0xFF34104C | 0)],
            [(0xFFFFC8A0 | 0), (0xFFFFA9C4 | 0), (0xFFA3AEFF | 0), (0xFFD0A0FF | 0), (0xFF9FF0E0 | 0), (0xFF181A4C | 0)]
        ]

    const NN = 1024;
    const tile = [new Int8Array(NN * 5), new Int8Array(NN * 5)], obj = [new Int8Array(NN * 5), new Int8Array(NN * 5)], tun = [new Int8Array(NN * 5), new Int8Array(NN * 5)], hgt = [new Int8Array(NN * 5), new Int8Array(NN * 5)];
    const aut = new Int32Array(NN), sec = new Int32Array(NN);
    const pth = [new Int8Array(NN), new Int8Array(NN)], jmp = [new Int8Array(NN), new Int8Array(NN)], gate = [new Int32Array(NN), new Int32Array(NN)];
    const cr = new Int32Array(2), ln = new Int32Array(2);
    let gateSide = 0, rich = 1, nextShieldRow = 0;

        const N = 1024; const MSK = N - 1; const LANES = 5
        // Kacheln
        const VOID = 0; const NORM = 1; const BOOST = 2; const STICK = 3
        const FIRE = 4; const SLIP = 5; const PAD = 6; const FLIP = 7; const AUTO = 8
        // Objekte
        const O_NONE = 0; const O_STARMID = 1; const O_STAR = 2; const O_STARHI = 3; const O_SHIELD = 4
        // Abschnittsarten
        const S_SLALOM = 1; const S_ISLAND = 2; const S_ZEBRA = 3; const S_NARROW = 4; const S_BOOST = 5; const S_FIRE = 6
        const S_TUNNEL = 7; const S_STAIRS = 8; const S_SLIP = 9; const S_STARS = 10; const S_MIRROR = 11; const S_AUTO = 12; const NSEC = 12
        // Bewegungszustände
        const GROUND = 0; const AIR = 1; const FLIPPING = 2; const FALL = 3; const DYING = 4

        const V0 = 7; const V1 = 20; const RAMP = 80; const VMAX = 32; const ACC2 = 0.26
        const ROW1 = (V1 * V1 - V0 * V0) * RAMP / (2 * (V1 - V0))   // Reihe, an der V1 erreicht ist
        const RH = 7.2            // Abstand Boden–Decke (Hochformat: hoher Korridor)
        const BH = 0.42           // Blockhöhe
        const T_LANE = 0.10       // Dauer Spurwechsel
        const T_FLIP = 0.60       // Höchstdauer der Umkehr (aus dem Sprung kürzer)
        const T_BUMP = 0.24       // so lange nach einem Spurwechsel prallt das Schiff von einer Wand ab statt zu zerschellen
        const BAR_H = 0.13        // Höhe der Leiste (Konsole), Anteil der Bildschirmhöhe: Tipp = Umkehr
        const FLIP_TAP_T = 0.32   // zweites Links+Rechts-Paar innerhalb dieser Zeit = Umkehr
        const JUMP_PAIR_T = 0.09  // linker und rechter Tipp innerhalb dieser Zeit = Sprung
        const AIR_END_T = 0.15    // so kurz vor der Landung ist ein Paar der vorgemerkte nächste Sprung statt einer Umkehr
        const SWIPE_UP = 0.05     // Wischweg nach oben für den Sprung (Anteil von u)
        const SWIPE_T = 0.30      // so lange nach dem Aufsetzen zählt ein Wisch nach oben
        const V_LAND = 11.2       // Aufsetzgeschwindigkeit nach der Umkehr
        const VIEW_Y = 0.435      // Fluchtpunkt: Mitte des sichtbaren Bereichs über der Konsole
        const LANE_W = 0.178      // Spurbreite beim Schiff (Anteil von u)
        const Z5 = 0.625          // Entfernungsmaß der Strichstärken (früherer Kameraabstand 5 statt 8)
        const T_BOOST = 0.75; const T_STICK = 0.55
        const AHEAD = 120         // sichtbare Reihen voraus bei voller Qualität; ab 45 % davon blendet [fogAt] stufenlos auf 0 aus
        // Qualitätsstufen 0..2 (host.quality, nur Darstellung): Sichtweite, Einzelheiten, Leuchten; Wechsel gleitend
        const Q_VIEW = [80, 100, 120], Q_LOD = [0.55, 0.78, 1], Q_GLOW = [0, 0.55, 1]
        const BEHIND = 3
        const FAR = 100           // ab hier vereinfachte Fernstrecke
        const DIST = 8            // Abstand Kamera–Schiff
        const NEAR = 4.0
        const PIF = PI
        const NPAL = 5
        let TCOL = [0, 0, (0xFF8CFF5A | 0), (0xFF6A5AD0 | 0), (0xFFFF3B52 | 0), (0xFFB9C2D2 | 0), (0xFFFFA23A | 0), (0xFFFFF05A | 0), (0xFFFF6BE8 | 0)]
        // Ab welchem Fortschritt eine Abschnittsart vorkommt. 
        let SMIN = [9, 0, 0, 0.14, 0, 0, 0.08, 0, 0.05, 0.08, 0, 0.2, 0.12]
        let SCOL = [-1, (0xFFFFFFFF | 0), (0xFF7FE8FF | 0), (0xFFFFF05A | 0), (0xFFC79BFF | 0), (0xFF8CFF5A | 0), (0xFFFF3B52 | 0), (0xFFFFC2A0 | 0), (0xFFFFA3DC | 0), (0xFFB9C2D2 | 0), (0xFFFFE27A | 0), (0xFF8FF0E8 | 0), (0xFFFF6BE8 | 0)]
        // Symbole der Abschnitte als Linien (x1, y1, x2, y2 in -1..1, y nach oben; punktsymmetrisch lesbar). 
        let SYM = [
            [],
            [-0.9, -0.9, -0.1, -0.9, -0.1, -0.9, -0.1, -0.1, -0.1, -0.1, -0.9, -0.1, -0.9, -0.1, -0.9, -0.9, 0.1, 0.1, 0.9, 0.1, 0.9, 0.1, 0.9, 0.9, 0.9, 0.9, 0.1, 0.9, 0.1, 0.9, 0.1, 0.1],
            [-0.9, 0, -0.35, 0, 0.35, 0, 0.9, 0, -0.6, 0.2, -0.3, 0.75, -0.3, 0.75, 0.3, 0.75, 0.3, 0.75, 0.6, 0.2],
            [-0.9, 0.8, -0.1, 0.8, 0.1, 0.8, 0.9, -0.8, -0.1, 0.8, 0.1, 0.8, -0.9, -0.8, -0.1, -0.8, -0.9, 0.8, -0.9, -0.8, 0.9, 0.8, 0.9, -0.8, -0.45, -0.4, -0.45, 0.4, 0.45, -0.4, 0.45, 0.4],
            [-0.6, -0.9, -0.6, 0, -0.6, 0, 0.2, 0, 0.2, 0, 0.2, 0.9, -0.2, -0.9, -0.2, -0.35, -0.2, -0.35, 0.6, -0.35, 0.6, -0.35, 0.6, 0.9],
            [-0.8, -0.1, 0, 0.8, 0, 0.8, 0.8, -0.1, -0.8, -0.8, 0, 0.1, 0, 0.1, 0.8, -0.8],
            [-0.7, -0.8, -0.8, 0.1, -0.8, 0.1, -0.35, -0.2, -0.35, -0.2, 0, 0.9, 0, 0.9, 0.35, -0.2, 0.35, -0.2, 0.8, 0.1, 0.8, 0.1, 0.7, -0.8, 0.7, -0.8, -0.7, -0.8],
            [-0.8, -0.8, -0.8, 0.2, -0.8, 0.2, -0.4, 0.8, -0.4, 0.8, 0.4, 0.8, 0.4, 0.8, 0.8, 0.2, 0.8, 0.2, 0.8, -0.8, -0.4, -0.8, -0.4, 0, -0.4, 0, 0.4, 0, 0.4, 0, 0.4, -0.8],
            [-0.9, -0.8, -0.3, -0.8, -0.3, -0.8, -0.3, -0.1, -0.3, -0.1, 0.3, -0.1, 0.3, -0.1, 0.3, 0.6, 0.3, 0.6, 0.9, 0.6],
            [-0.9, -0.8, -0.1, 0.8, -0.4, -0.8, 0.4, 0.8, 0.1, -0.8, 0.9, 0.8],
            [0, 0.9, 0.25, 0.25, 0.25, 0.25, 0.9, 0, 0.9, 0, 0.25, -0.25, 0.25, -0.25, 0, -0.9, 0, -0.9, -0.25, -0.25, -0.25, -0.25, -0.9, 0, -0.9, 0, -0.25, 0.25, -0.25, 0.25, 0, 0.9],
            [-0.9, 0, 0.9, 0, -0.6, 0.25, 0, 0.85, 0, 0.85, 0.6, 0.25, -0.6, -0.25, 0, -0.85, 0, -0.85, 0.6, -0.25],
            [-0.45, -0.8, -0.45, 0.8, -0.8, 0.4, -0.45, 0.8, -0.1, 0.4, -0.45, 0.8, 0.45, 0.8, 0.45, -0.8, 0.1, -0.4, 0.45, -0.8, 0.8, -0.4, 0.45, -0.8]
        ]
        let TIERS = [10, 13, 16, 20, 24, 28]
        let PLUS_TXT = Array.from({ length: 16 }, (_, i) => "+" + i)
        // Schiff (Drahtgitter)
        let SV = [
            0, 0.03, 0.66,  -0.42, -0.02, -0.36,  0.42, -0.02, -0.36,  -0.17, 0.05, -0.50,  0.17, 0.05, -0.50,
            0, 0.25, -0.10,  -0.40, 0.30, -0.58,  0.40, 0.30, -0.58]
        let SE = [0, 1, 0, 2, 0, 5, 1, 5, 2, 5, 1, 3, 2, 4, 3, 5, 4, 5, 3, 4, 1, 6, 3, 6, 2, 7, 4, 7]
        let SF = [0, 1, 5, 0, 2, 5, 1, 3, 5, 2, 4, 5, 3, 4, 5, 1, 3, 6, 2, 4, 7]
        const NV = 8
        const NEDGE = 14

        // ----- Tempo und Zeiten, nur abhängig von der Reihe -----
        // 7 → 20 Kacheln/s in 80 s, danach weiter steigend (0,26 je s) bis 32. 
        function vAt(row) {
            let v = sqrt(V0 * V0 + 2 * ((V1 - V0) / RAMP) * max(0, row))
            return (v <= V1 ? v : min(VMAX, sqrt(V1 * V1 + 2 * ACC2 * (row - ROW1))))
        }
        function progAt(row) { return (vAt(row) - V0) / (V1 - V0); }
        // Sprungweite in Kacheln. 
        function jumpLen(row) { let v = vAt(row); return v * max(0.44, 0.63 - 0.17 * (v - V0) / (V1 - V0)) }
        const PADF = 1.7
        // Reaktionszeit, mit der der Generator plant (s). 
        function react(row) { return max(0.31, 0.60 - 0.29 * progAt(row)); }

    // ------------------------------------------------------------------
    // Strecke (Ringspeicher)
    // ------------------------------------------------------------------
    function ix(r, l) { return ((r & MSK)) * LANES + l; }
    function tileAt(s, r, l) { return (l < 0 || l >= LANES || r < 0 ? VOID : Math.trunc(tile[s][ix(r, l)])); }
    function objAt(s, r, l) { return (l < 0 || l >= LANES || r < 0 ? O_NONE : Math.trunc(obj[s][ix(r, l)])); }
    function hgtAt(s, r, l) { return (l < 0 || l >= LANES || r < 0 ? 0 : Math.trunc(hgt[s][ix(r, l)])); }
    function autAt(r) { return r > 0 && aut[(r & MSK)] === r; }
    function tunAt(s, r, l) { return (l >= 0 && l < LANES) && r >= 0 && tun[s][ix(r, l)] > 0; }

    function rf() { return host.rnd.nextFloat(); }
    function ri(a, b) { return (b <= a ? a : host.rnd.nextInt(a, b + 1)); }
    function vr(r) { return vAt(r); }
    function reactRows(r) { return Math.trunc(ceil(vr(r) * react(r))); }

    // Eine Reihe an der Schreibposition anlegen: Spuren lo..hi fest, Rest Lücke. 
    function row(s, lo, hi, path) {
        let r = cr[s]
        for (let l = 0; l < LANES; l += 1) {
            let i = ix(r, l)
            tile[s][i] = (((l >= lo && l <= hi) ? NORM : VOID)); obj[s][i] = 0; tun[s][i] = 0; hgt[s][i] = 0
        }
        pth[s][(r & MSK)] = path; jmp[s][(r & MSK)] = 0; gate[s][(r & MSK)] = 0
        cr[s] = r + 1
    }
    function rows(s, n, lo, hi, path) { for (let i = 0; i < n; i += 1) row(s, lo, hi, path) }
    function setT(s, r, l, t) { if ((l >= 0 && l < LANES)) tile[s][ix(r, l)] = t }
    function setO(s, r, l, o) { if ((l >= 0 && l < LANES)) obj[s][ix(r, l)] = o }
    function setH(s, r, l, h) { if ((l >= 0 && l < LANES)) hgt[s][ix(r, l)] = h }
    function step1(a) { return (a <= 0 ? 1 : (a >= LANES - 1 ? LANES - 2 : (host.rnd.nextBoolean() ? a + 1 : a - 1))); }
    // Die letzten n Reihen des Lösungswegs schon auf Spur b legen. 
    function rePath(s, n, b) { for (let q = 1; q <= n; q += 1) pth[s][((cr[s] - q) & MSK)] = b }
    // Absprungfenster vor einer Lücke/Wand ab Reihe e, Länge g markieren. 
    function markJump(s, e, g, wall) {
        let j = jumpLen(e)
        let from; let to
        if (wall) { from = Math.trunc(ceil(e + g + 0.2 - 0.80 * j)); to = Math.trunc(floor(e - 0.20 * j)) - 1 }
        else { from = Math.trunc(ceil(e + g - j + 0.4)); to = e - 1 }
        for (let r = max(0, from); r <= max(from, to); r += 1) jmp[s][(r & MSK)] = 1
    }

    // ----- Bausteine: bauen je eine Einheit, liefern false, wenn der Platz nicht reicht -----

    // Zeitfenster (s) für den Absprung vor Lücken; wird mit dem Fortschritt enger. 
    function gapMax(r) { let f = r; return max(1, Math.trunc(floor(jumpLen(f) - (0.31 - 0.11 * min(1.5, progAt(f))) * vAt(f) - 0.6))) }
    // Zuschlag in Reihen auf jedes Handlungsfenster; oberhalb von 19 Kacheln/s mehr, weil ein Spurwechsel dann mehr Reihen braucht. 
    function slack(r) { return (progAt(r) < 0.45 ? 2 : 1 + Math.trunc(ceil(max(0, vr(r) - 19) * 0.13))); }

    // Slalom: Blockwand mit einer Öffnung, später zwei Spuren Versatz oder direkt danach eine Sprungwand. 
    function patSlalom(s, lim) {
        let c = cr[s]; let rr = reactRows(c); let a = ln[s]; let q = progAt(c)
        let b = step1(a); let d = 1
        if (q > 0.2 && rf() < 0.35) { let b2 = b + (b - a); if ((b2 >= 0 && b2 < LANES)) { b = b2; d = 2 } }
        let pre = rr * d + Math.trunc(ceil(0.13 * vr(c))) + slack(c); let len = ri(1, 2)
        let j = jumpLen(c + rr * 2); let wall = q > 0.12 && rf() < 0.15 + 0.2 * q
        let post = (wall ? rr + Math.trunc(ceil(0.45 * j)) + 1 + Math.trunc(ceil(j)) + 1 : 0)
        if (c + pre + len + post + 1 > lim) return false
        rows(s, pre, 0, 4, a); rePath(s, idiv(pre, 2), b)
        let open2 = (rf() < 0.3 - 0.2 * q ? ri(0, 4) : -1)
        for (let z = 0; z < len; z += 1) { let r = cr[s]; row(s, 0, 4, b); for (let l = 0; l < LANES; l += 1) if (l !== b && l !== open2) setH(s, r, l, 1) }
        ln[s] = b
        if (wall) {
            rows(s, rr + Math.trunc(ceil(0.45 * j)), 0, 4, b)
            let e = cr[s]; row(s, 0, 4, b); for (let l = 0; l < LANES; l += 1) setH(s, e, l, 1)
            markJump(s, e, 1, true); rows(s, Math.trunc(ceil(j)) + 1, 0, 4, b)
        }
        return true
    }

    // Sprungserie: Insel mit seitlichem Versatz, dann Lücke. 
    function patIsland(s, lim) {
        let c = cr[s]; let rr = reactRows(c); let a = ln[s]; let q = progAt(c)
        let b = (q > 0.05 && rf() < 0.35 + 0.3 * q ? step1(a) : a)
        let shift = (b !== a ? rr + slack(c) : 0)
        let j = jumpLen(c + shift + rr); let gm = gapMax(c + rr); let g = (q < 0.07 ? 1 : ri(max(1, gm - ((q < 0.6 ? 2 : 1))), gm)); let land = Math.trunc(ceil(j)) + ((q > 0.9 ? 2 : 1)) - g
        if (c + shift + rr + slack(c) + g + land > lim) return false
        if (shift > 0) { rows(s, shift, min(a, b), max(a, b), a); rePath(s, idiv(shift, 2), b) }
        let w = (q < 0.3 ? 1 : ri(0, 1))
        rows(s, rr + slack(c), max(0, b - w), min(4, b + w), b)
        let e = cr[s]; rows(s, g, 5, 5, b); markJump(s, e, g, false)
        rows(s, land, max(0, b - 1), min(4, b + 1), b)
        ln[s] = b
        return true
    }

    // Schmalspur: ein Versatz auf ein- bis zweispuriger Straße. 
    function patNarrow(s, lim) {
        let c = cr[s]; let rr = reactRows(c); let single = max(2, idiv(rr, 2)); let a = ln[s]; let b = step1(a)
        if (c + rr + slack(c) + single > lim) return false
        rows(s, rr + slack(c), min(a, b), max(a, b), a); rePath(s, idiv(rr + 1, 2), b)
        rows(s, single, b, b, b); ln[s] = b
        return true
    }

    // Boost-Rausch: Schubfelder und Sterne, breite Straße, Blöcke nur abseits. 
    function patBoost(s, lim) {
        let c = cr[s]; let v = vr(c); let n = Math.trunc(ceil(1.15 * v)); if (c + n > lim) return false
        let a = ln[s]; let b = step1(a); let h = idiv(n, 2)
        for (let i = 0; i < n; i += 1) row(s, 0, 4, (i < h ? a : b))
        setT(s, c + 1, a, BOOST); setT(s, c + h + 1, b, BOOST)
        for (let i = 2; i < n; i += 1) if (i !== h + 1 && i % 2 === 0) setO(s, c + i, (i < h ? a : b), O_STAR)
        for (let k = 0; k <= 1; k += 1) { let l = ri(0, 4); if (l !== a && l !== b) setH(s, c + ri(idiv(n, 2), n - 1), l, 1) }
        ln[s] = b
        return true
    }

    // Feuerfeld: sicherer Zickzack, manchmal ein Feuerriegel zum Überspringen. 
    function patFire(s, lim) {
        let c = cr[s]; let rr = reactRows(c); let a = ln[s]; let pre = rr + slack(c)
        if (rf() < 0.28) {
            let j = jumpLen(c + rr * 2); let q = progAt(c); let g = (q > 0.9 ? max(2, gapMax(c + rr) - ri(0, 1)) : (q > 0.4 ? ri(1, 2) : 1))
            if (c + pre + Math.trunc(ceil(j)) + 1 > lim) return false
            rows(s, pre, 0, 4, a)
            let e = cr[s]; for (let z = 0; z < g; z += 1) { row(s, 0, 4, a); for (let l = 0; l < LANES; l += 1) setT(s, e + z, l, FIRE) }
            markJump(s, e, g, false)
            rows(s, Math.trunc(ceil(j)) + 1 - g, 0, 4, a)
            return true
        }
        let b = step1(a); let len = max(3, rr - 1)
        if (c + pre + len > lim) return false
        for (let z = 0; z < pre; z += 1) { let r = cr[s]; row(s, 0, 4, a); for (let l = 0; l < LANES; l += 1) if (l !== a && l !== b && z > 1) setT(s, r, l, FIRE) }
        rePath(s, idiv(pre, 2), b)
        for (let z = 0; z < len; z += 1) { let r = cr[s]; row(s, 0, 4, b); for (let l = 0; l < LANES; l += 1) if (l !== b) setT(s, r, l, FIRE) }
        ln[s] = b
        return true
    }

    // Drahtgitter-Röhre über der Spur, daneben eine zähe Ausweichspur. 
    function patTunnel(s, lim) {
        let c = cr[s]; let rr = reactRows(c); let n = 3 + Math.trunc((0.24 * vr(c))); let pre = rr + slack(c)
        if (c + pre + n + 1 > lim) return false
        let a = ln[s]; let b = step1(a)
        rows(s, pre, min(a, b), max(a, b), a); rePath(s, idiv(pre, 2), b)
        for (let z = 0; z < n; z += 1) {
            let r = cr[s]; row(s, min(a, b), max(a, b), b)
            tun[s][ix(r, b)] = 1
            if (z > 0) setT(s, r, a, (z === n - 1 ? VOID : STICK))
            if (z % 2 === 0) setO(s, r, b, O_STAR)
        }
        ln[s] = b
        row(s, max(0, b - 1), min(4, b + 1), b)
        return true
    }

    // Treppe: ein oder zwei Stufen aus Blöcken hinaufspringen, oben weiterfahren, hinuntergleiten. 
    function patStairs(s, lim) {
        let c = cr[s]; let rr = reactRows(c); let a = ln[s]; let j = jumpLen(c + rr * 2); let q = progAt(c)
        let steps = (q > 0.15 && rf() < 0.65 ? 2 : 1)
        let pre = rr + Math.trunc(ceil(0.25 * j)); let tread = Math.trunc(ceil(0.89 * j)) + rr + 1; let down = Math.trunc(ceil(0.75 * j))
        if (c + pre + tread * steps + down > lim) return false
        rows(s, pre, 0, 4, a)
        for (let k = 1; k <= steps; k += 1) {
            let e = cr[s]; markJump(s, e, 0, true)
            for (let z = 0; z < tread; z += 1) {
                let r = cr[s]; row(s, 0, 4, a); for (let l = 0; l < LANES; l += 1) setH(s, r, l, k)
                if (z > j * 0.65 && z % 2 === 0) setO(s, r, a, O_STAR)
            }
        }
        rows(s, down, 0, 4, a)
        return true
    }

    // Rutschbahn: vorher die richtige Spur wählen, die falsche endet an einer Lücke. 
    function patSlip(s, lim) {
        let c = cr[s]; let rr = reactRows(c); let n = max(4, Math.trunc((0.36 * vr(c)))); let pre = rr + slack(c)
        if (c + pre + n + 2 > lim) return false
        let a = ln[s]; let b = step1(a)
        rows(s, pre, min(a, b), max(a, b), a); rePath(s, idiv(pre, 2), b)
        for (let z = 0; z < n; z += 1) { let r = cr[s]; row(s, min(a, b), max(a, b), b); setT(s, r, a, SLIP); setT(s, r, b, SLIP) }
        rows(s, 2, b, b, b)
        ln[s] = b
        return true
    }

    // Sternenbogen: Sterne im Sprungbogen über einer Lücke und in der Mitte zwischen den Straßen (nur im Umkehr-Flug). 
    function patStars(s, lim) {
        let c = cr[s]; let rr = reactRows(c); let a = ln[s]; let pad = rf() < 0.3 && progAt(c) > 0.05
        let j = jumpLen(c + rr * 2) * ((pad ? PADF : 1)); let pre = rr + 2
        let g = (pad ? Math.trunc(floor(j * 0.62)) : max(1, gapMax(c + rr) - 1)); let land = Math.trunc(ceil(j)) + 2 - g
        if (c + pre + 1 + g + land > lim) return false
        for (let z = 0; z < pre; z += 1) { row(s, 0, 4, a); if ((z >= 1 && z <= 3)) setO(s, cr[s] - 1, a, O_STARMID) }
        if (pad) { row(s, 0, 4, a); for (let l = 0; l < LANES; l += 1) setT(s, cr[s] - 1, l, PAD) }
        let e = cr[s]; for (let z = 0; z < g; z += 1) { row(s, 5, 5, a); setO(s, e + z, a, O_STARHI) }
        if (!pad) { markJump(s, e, g, false); setO(s, e - 1, a, O_STARHI) }
        rows(s, land, 0, 4, a)
        return true
    }

    function sprinkle(s, c0, c1) {
        if (rf() > ((s === rich ? 0.7 : 0.3))) return
        for (let r = c0; r < c1; r += 1) {
            if ((r & 1) !== 0) continue
            let l = Math.trunc(pth[s][(r & MSK)]); if (l < 0) continue
            if (objAt(s, r, l) !== O_NONE) continue
            let t = tileAt(s, r, l)
            if (t === VOID) setO(s, r, l, O_STARHI); else if (t === NORM || t === SLIP) setO(s, r, l, O_STAR)
        }
    }

    // ----- Abschnitte -----

    function secPat(t, s, lim) {
        if (t === S_SLALOM) return patSlalom(s, lim)
        if (t === S_ISLAND) return patIsland(s, lim)
        if (t === S_NARROW) return patNarrow(s, lim)
        if (t === S_BOOST) return patBoost(s, lim)
        if (t === S_FIRE) return patFire(s, lim)
        if (t === S_TUNNEL) return patTunnel(s, lim)
        if (t === S_STAIRS) return patStairs(s, lim)
        if (t === S_SLIP) return patSlip(s, lim)
        if (t === S_STARS) return patStars(s, lim)
        // Spiegel und Schwerkraft-Tor: gemischt
        let m = ri(0, 4)
        return (m === 0 ? patSlalom(s, lim) : (m === 1 ? patIsland(s, lim) : (m === 2 ? patNarrow(s, lim) : (m === 3 ? patFire(s, lim) : patTunnel(s, lim)))))
    }

    // Seite mit Einheiten der Abschnittsart füllen; endet spätestens bei [until]. 
    function fillSec(s, t, until) {
        while (cr[s] < until) { let c0 = cr[s]; if (!secPat(t, s, until)) break; sprinkle(s, c0, cr[s]) }
    }
    function padTo(s, r) { while (cr[s] < r) row(s, 0, 4, ln[s]) }
    // Beide Seiten glatt bis zur selben Reihe und auf dieselbe Spur führen; liefert die Reihe. 
    function alignSides(lane) {
        let b = max(cr[0], cr[1]); let d = max((b - cr[0] < 4 ? abs(ln[0] - lane) : 0), (b - cr[1] < 4 ? abs(ln[1] - lane) : 0))
        let e = b + max(2, d * (reactRows(b) + 1))
        ln[0] = lane; ln[1] = lane; padTo(0, e); padTo(1, e)
        return e
    }

    function warnSec(r) { return max(1.3, 1.65 - 0.35 * progAt(r)); }

    // Umkehr-Tor: Seite [g] endet nach der Vorwarnstrecke, die andere Seite bietet eine sichere Landebahn. 
    function makeGate(g, ws, warnSec) {
        let t = 1 - g; let v = vr(ws); let e = ws + Math.trunc(ceil(v * warnSec)); let lane = ln[g]; let rr = reactRows(e)
        while (cr[g] < e) {
            let r = cr[g]; row(g, 0, 4, lane); gate[g][(r & MSK)] = e
            let d = e - r
            if (d < v * 0.45) { for (let l = 0; l < LANES; l += 1) setT(g, r, l, FLIP) }
            else if (d % 3 !== 0) for (let l = max(0, lane - 1); l <= min(4, lane + 1); l += 1) setT(g, r, l, FLIP)
        }
        // Ende der Straße: Abgrund oder Feuerteppich
        let k = Math.trunc(ceil(v * (0.9 + 0.6 * rf()))); let burning = rf() < 0.3
        for (let i = 0; i < k; i += 1) {
            let r = cr[g]; row(g, (burning ? 0 : 5), (burning ? 4 : 5), -1); gate[g][(r & MSK)] = e
            if (burning) for (let l = 0; l < LANES; l += 1) setT(g, r, l, FIRE)
        }
        rows(g, 2, 0, 4, lane)
        // Landebahn, später auch nur schmal
        let slim = progAt(ws) > 0.35 && rf() < 0.5
        let lo = min((slim ? lane : max(0, lane - 1)), ln[t]); let hi = max((slim ? lane : min(4, lane + 1)), ln[t])
        let end = e + Math.trunc(ceil(v * (T_FLIP * 1.25 + FLIP_TAP_T))) + 1 + rr
        let lft = lo; let rgt = hi
        while (cr[t] < end) {
            let r = cr[t]
            if (r % 5 === 0 && !slim) { lft = (rf() < 0.5 ? 0 : lo); rgt = (rf() < 0.5 ? 4 : hi)}
            row(t, lft, rgt, lane)
            if (r > e - 2 && (r & 1) === 0) setO(t, r, lane, O_STAR)
        }
        ln[t] = lane
        gateSide = t
    }

    // Zebra: Boden und Decke sind abwechselnd befahrbar, k Umkehrungen in festem Takt. 
    function makeZebra(k) {
        let lane = ri(1, 3); let s0 = alignSides(lane); let v = vr(s0) * 1.03; let g0 = gateSide
        let per = Math.trunc(ceil(v * 1.95)); let warn = Math.trunc(ceil(v * 1.3)); let e0 = s0 + warn + 1; let rest = Math.trunc(ceil(v * 0.85))
        let end = e0 + (k - 1) * per + Math.trunc(ceil(v * 1.10)) + reactRows(s0)
        for (let s = 0; s <= 1; s += 1) while (cr[s] < end) {
            let r = cr[s]; let open = true; let g = 0
            for (let i = 0; i < k; i += 1) if ((((g0 + i) & 1)) === s) {
                let e = e0 + i * per
                if (r >= e && r < ((i === k - 1 ? e + Math.trunc(ceil(v * 0.9)) : e + per - rest))) open = false
                if (r >= e - warn && r < e) g = e
            }
            row(s, (open ? max(0, lane - 1) : 5), (open ? min(4, lane + 1) : 5), (open ? lane : -1))
            if (g > 0) { gate[s][(r & MSK)] = g; if ((g - r) % 3 !== 0) for (let l = lane - 1; l <= lane + 1; l += 1) setT(s, r, l, FLIP) }
            else if (open && (r & 1) === 0) setO(s, r, lane, O_STAR)
        }
        gateSide = ((g0 + k) & 1)
    }

    // Schwerkraft-Tor: Wer hindurchfliegt, wird automatisch umgekehrt; beide Seiten sind dahinter sicher. 
    function makeAuto() {
        let lane = ri(1, 3); let s0 = alignSides(lane); let v = vr(s0) * 1.03; let p = s0 + Math.trunc(ceil(v * 1.4))
        let end = p + Math.trunc(ceil(v * T_FLIP * 1.25)) + 1 + reactRows(p)
        for (let s = 0; s <= 1; s += 1) while (cr[s] < end) {
            let r = cr[s]; row(s, 0, 4, lane)
            if (r < p && r > s0 && (p - r) % 3 !== 0) for (let l = 0; l < LANES; l += 1) setT(s, r, l, AUTO)
            if (r > p + 2 && (r & 1) === 0) setO(s, r, lane, O_STAR)
        }
        aut[(p & MSK)] = p
    }

    function pickSec(q) {
        let sum = 0
        for (let t = 1; t <= NSEC; t += 1) {
            wgt[t] = (q < SMIN[t] || t === his0 || t === his1 || t === his2 ? 0 : (t === S_MIRROR || t === S_AUTO ? 0.6 : (t === S_BOOST || t === S_STARS ? 0.8 : 1)))
            // spät: mehr Sprung- und Feuerabschnitte, weniger Erholung
            if (q > 0.95) wgt[t] = wgt[t] * ((t === S_ISLAND || t === S_FIRE || t === S_SLALOM ? 2.2 : (t === S_BOOST || t === S_AUTO || t === S_ZEBRA ? 0.35 : 1)))
            sum += wgt[t]
        }
        let w = rf() * sum; let p = 1
        while (p < NSEC && (w >= wgt[p] || wgt[p] === 0)) { w -= wgt[p]; p++ }
        if (wgt[p] === 0) p = (his0 === S_SLALOM ? S_ISLAND : S_SLALOM)
        his2 = his1; his1 = his0; his0 = p
        return p
    }

    function planSegment() {
        let base = max(cr[0], cr[1]) + 1; let v = vr(base); let q = progAt(base)
        padTo(0, base); padTo(1, base)
        let t = pickSec(q); sec[(base & MSK)] = base * 16 + t
        rich = (rf() < 0.5 ? 0 : 1)
        padTo(0, base + 2); padTo(1, base + 2)
        if (base > nextShieldRow) { setO(gateSide, base + 1, ln[gateSide], O_SHIELD); nextShieldRow = base + Math.trunc((v * (70 + 20 * rf()))) }
        let g = gateSide; let lim = base + Math.trunc(ceil(v * (5.4 + 1.8 * rf() + 1.6 * max(0, min(1, q * 2 - 1.6)))))
        if (t === S_ZEBRA) { makeZebra((q > 0.5 ? 4 : 3)); return }
        if (t === S_AUTO) { makeAuto(); fillSec(0, t, cr[0] + Math.trunc((2.6 * v))); fillSec(1, t, cr[0]); makeAuto(); return }
        if (t === S_MIRROR) {
            alignSides(ln[g]); let c0 = cr[g]; fillSec(g, t, lim); let c1 = cr[g]
            for (let r = c0; r < c1; r += 1) {
                for (let l = 0; l < LANES; l += 1) { let i = ix(r, l); tile[1 - g][i] = tile[g][i]; obj[1 - g][i] = obj[g][i]; tun[1 - g][i] = tun[g][i]; hgt[1 - g][i] = hgt[g][i] }
                pth[1 - g][(r & MSK)] = pth[g][(r & MSK)]; jmp[1 - g][(r & MSK)] = jmp[g][(r & MSK)]; gate[1 - g][(r & MSK)] = 0
            }
            cr[1 - g] = c1; ln[1 - g] = ln[g]
        } else fillSec(g, t, lim)
        let ws = cr[g]
        if (t !== S_MIRROR) { fillSec(1 - g, t, ws + Math.trunc((0.3 * v))); padTo(1 - g, ws) }
        makeGate(g, ws, warnSec(ws))
    }
    let wgt = new Float64Array(NSEC + 1)
    let his0 = 0; let his1 = 0; let his2 = 0

    function intro() {
        cr[0] = 0; cr[1] = 0; ln[0] = 2; ln[1] = 2
        // 1. Spurwechsel: Blockwand mit Öffnung links
        rows(0, 14, 0, 4, 2); rows(0, 7, 0, 4, 1)
        for (let r = 4; r <= 10; r += 2) setO(0, r, 2, O_STAR)
        for (let r = 14; r <= 20; r += 2) setO(0, r, 1, O_STAR)
        row(0, 0, 4, 1); for (let l = 2; l <= 4; l += 1) setH(0, 21, l, 1)
        rows(0, 12, 0, 4, 1); ln[0] = 1
        // 2. Sprung: eine Lücke
        let e = cr[0]; row(0, 5, 5, 1); markJump(0, e, 1, false); setO(0, e, 1, O_STARHI)
        rows(0, 11, 0, 4, 1)
        let ws = cr[0]
        // Decke: ruhig, wartet auf die erste Umkehr
        while (cr[1] < ws) { let r = cr[1]; row(1, (idiv(r, 6) % 3 === 1 ? 1 : 0), (idiv(r, 5) % 3 === 2 ? 3 : 4), 2) }
        // 3. erste Pflicht-Umkehr mit großer Vorwarnung
        makeGate(0, ws, 2.6)
    }

    // Strecke bis mindestens Reihe [row] erzeugen (auch für Tests). 
    function generateTo(row) { while (min(cr[0], cr[1]) < row) planSegment() }

    // ------------------------------------------------------------------
    // Spielzustand
    // ------------------------------------------------------------------
    let pos = 0
    let side = 0
    let state = GROUND
    let x = 2
    let y = 0
    let lane = 2                       // Zielspur
    let flipP = 0                     // Fortschritt der Umkehr 0..1
    let flipDir = 1                   // +1 = im Uhrzeigersinn, -1 = dagegen (auf dem Bildschirm)
    let shield = false
    let streak = 0
    let deathCause = 0                 // 1 Absturz, 2 Feuer, 3 Aufprall
    let clock = 0
    let lcFrom = 2; let lcT = 1
    let curLane = 2; let curRow = 0
    let jZ = 0; let jL = 1; let jH = 1; let jB = 0
    let flY0 = 0; let flV0 = 0; let flDur = 0.6; let flTd = 0; let flYd = 0; let flSl = 0; let flAir = 0
    let fac = 1; let boostT = 0; let stickT = 0
    let coyote = 0; let fallT = 0; let burn = false
    let jumpBuf = 0; let flipBuf = 0
    let ghost = 0
    let dieT = 0; let over = false; let exploded = false
    let starT = 0
    let warnGate = 0; let warnStep = 0
    let camX = 0; let camA = 0; let bank = 0; let squash = 0; let flash = 0
    // Eingabe je Finger: aufgesetzt, wartet auf Wisch in der Leiste, Bezugspunkt, letzter Punkt, letzte Bewegung
    let NP = 12
    let pOn = new Uint8Array(NP); let pArm = new Uint8Array(NP)      // pArm = Spurtipp, der noch zum Sprungwisch werden kann
    let pX = new Float64Array(NP); let pY = new Float64Array(NP); let pT = new Float64Array(NP); let pUp = new Float64Array(NP)
    // Zustand vor dem Spurtipp des Fingers (für die Rücknahme bei Wisch oder Paar)
    let pSide = new Int8Array(NP); let pFrom = new Int8Array(NP); let pTo = new Int8Array(NP); let pPend = new Int8Array(NP); let pRow = new Int32Array(NP); let pStick = new Float64Array(NP)
    let tpI = -1                                // letzter Spurtipp, möglicher Partner für ein Paar
    let pairT = -9; let pairAir = false         // letztes Links+Rechts-Paar; aktueller Flug ist ein Paar-Sprung
    let litT = 9; let litX = 0.5; let sideT = new Float64Array(2)      // Lichtband und Seitenstreben
    let pend = 0; let pendT = 0      // gesammelte Spurwechsel
    let lcD = 0.10
    let laneT = -9; let laneSrc = 2

    function reset() {
        let u = host.u
        cx = host.w * 0.5; cy = host.h * VIEW_Y; foc0 = u * LANE_W * DIST; foc = foc0; dist = DIST
        pos = 0; side = 0; state = GROUND; x = 2; y = 0; lane = 2; flipP = 0; flipDir = 1; shield = true; streak = 0; deathCause = 0
        clock = 0; lcFrom = 2; lcT = 1; curLane = 2; curRow = 0; fac = 1; boostT = 0; stickT = 0; coyote = 0; fallT = 0; burn = false
        jumpBuf = 0; flipBuf = 0; pend = 0; pendT = 0; ghost = 0; dieT = 0; over = false; exploded = false; starT = 0; warnGate = 0; warnStep = 0
        camX = 0; camA = 0; bank = 0; squash = 0; flash = 0
        pOn.fill(false); pArm.fill(0); pairT = -9; pairAir = false; tpI = -1; litT = 9; sideT.fill(0); lcD = T_LANE; laneT = -9; laneSrc = 2
        gateSide = 0; rich = 1; his0 = 0; his1 = 0; his2 = 0; aut.fill(0); sec.fill(0); nextShieldRow = 380; palI = 0; palT = 1; secN = 0; camLift = 0; resetFx()
        { let q = qLevel(); view = Q_VIEW[q]; lod = Q_LOD[q]; glowQ = Q_GLOW[q] }
        intro(); generateTo(AHEAD + 60)
        for (let i = 0; i < NST; i += 1) {
            let a = host.rnd.nextFloat() * 2 * PIF; stP[i] = host.rnd.nextFloat()
            stX[i] = cos(a); stY[i] = sin(a)
        }
        for (let i = 0; i < NSL; i += 1) {
            let a = (i < 18 ? host.rnd.nextFloat() : crnd()); let b = (i < 18 ? host.rnd.nextFloat() : crnd()); let d = (i < 18 ? host.rnd.nextFloat() : crnd())
            slX[i] = (((((i >> 1)) & 1) === 0 ? -1 : 1)) * (3.1 + a * 3.2); slY[i] = b * (RH + 2) - 1; slZ[i] = d * 56
        }
        for (let i = 0; i < NPAL; i += 1) halos[i] = radial(cx, cy, u * 0.38, [al(PAL[i][4], 0.42), al(PAL[i][4], 0.16), al(PAL[i][4], 0)], [0, 0.40, 1])
    }

    function intensity() { return clamp(progAt(pos), 0, 1); }

    // ----- Eingabe -----
    // Zonen in Bildschirmkoordinaten (drehen nicht mit): untere Leiste (Konsole) = Umkehr; darüber linke/rechte Hälfte = Spurwechsel.
    // Alles löst beim Aufsetzen aus, jeder Finger zählt für sich, ruhende Finger stören nicht. Wisch nach oben = Sprung.
    // Links+Rechts binnen JUMP_PAIR_T = Sprung, zweites Paar = Umkehr.

    // Links auf dem Bildschirm ist bei gedrehter Ansicht rechts in der Welt. 
    function screenDir(d) { return (cos(camA) >= 0 ? d : -d); }

    function setLane(l) { if (l !== lane || lcT < lcD) { lane = l; lcFrom = x; lcT = 0; lcD = T_LANE * (1 + 0.25 * max(0, abs(l - x) - 1)) } }

    // Auf Rutschkacheln und in Röhren geht es nicht zur Seite: Tipps werden gesammelt und beim Verlassen ausgeführt. 
    function laneLocked() { return state === GROUND && ghost <= 0 && (y < 0.1 && tileAt(side, curRow, curLane) === SLIP || y < 0.6 && tunAt(side, curRow, curLane)); }

    function laneStep(d) {
        if (state === DYING) return
        if (pend !== 0 || laneLocked()) { pend = clamp((pend + d), -4, 4); pendT = 0.6; return }
        let t = lane + d
        if (t < 0 || t >= LANES) { bank += d * 0.3; return }
        laneSrc = lane; laneT = clock
        setLane(t); host.sfx(0)
    }

    function touchDown(id, x, y) {
        let i = clamp(id, 0, NP - 1)
        pOn[i] = 1; pX[i] = x; pY[i] = y; pUp[i] = 0
        // erst nach dem Lesen des Partners überschreiben: der erste Finger kann dieselbe Kennung gehabt haben
        let right = x >= host.w * 0.5
        if (state === DYING) { pArm[i] = 0; return }
        if (y >= host.h * (1 - BAR_H)) { pArm[i] = 0; litT = 0; litX = x / host.w; jumpBuf = 0; requestFlip((right ? 1 : -1)); return }
        let sd = (right ? 1 : 0); sideT[sd] = 0.35
        if (tpI >= 0 && pSide[tpI] === 1 - sd && clock - pT[tpI] <= JUMP_PAIR_T) { let k = tpI; tpI = -1; pairTap(k); pArm[i] = 0; pArm[k] = 0; return }
        pArm[i] = 1; pT[i] = clock; pSide[i] = sd; pFrom[i] = lane; pPend[i] = pend; pRow[i] = curRow; pStick[i] = stickT; tpI = i
        laneStep(screenDir((right ? 1 : -1))); pTo[i] = lane
    }

    // Wirkung eines eben gesetzten Spurtipps aufheben: Schiff gleitet in die Ausgangsspur zurück, deren Sterne zählen.
    function undoTap(i) {
        pend = pPend[i]; stickT = min(stickT, pStick[i]); burn = false
        if (pTo[i] !== pFrom[i] && lane === pTo[i]) setLane(pFrom[i])
        if (state !== FLIPPING && y < 0.8) for (let r = pRow[i]; r <= curRow; r += 1) takeStar(side, r, pFrom[i], 0)
    }

    // Links und rechts zugleich: das erste Paar springt, das zweite dreht aus dem laufenden Sprung heraus.
    function pairTap(k) {
        // Richtung: Seite des zuerst aufgesetzten Fingers; im selben Bild aufgesetzt = Uhrzeigersinn
        let dir = (pSide[k] === 1 || clock === pT[k] ? 1 : -1); let dbl = pT[k] - pairT <= FLIP_TAP_T
        undoTap(k); litT = 0; litX = 0.5
        if (state === FLIPPING) {
            if (flipP < 0.25) return                                   // Nachtippen der eben ausgelösten Umkehr
            if (dbl) { jumpBuf = 0; pairT = -9; requestFlip(dir) } else { pairT = clock; jumpBuf = 0.30 }
            return
        }
        // Im Paar-Sprung zählt auch ein späteres zweites Paar; kurz vor der Landung ist es dagegen der vorgemerkte nächste Sprung
        let air = state === AIR && pairAir && (jZ + jL - pos) > AIR_END_T * vAt(pos) * fac
        if (dbl || air) { jumpBuf = 0; pairT = -9; requestFlip(dir); return }
        pairT = clock; jumpBuf = 0.22; tryJump(); if (state === AIR && jZ === pos) pairAir = true
    }

    function touchMove(id, x, y) {
        let i = clamp(id, 0, NP - 1)
        if (!pOn[i] || !pArm[i]) return
        let up = pY[i] - y; pUp[i] = up
        if (clock - pT[i] > SWIPE_T) { pArm[i] = 0; return }
        if (up < host.u * SWIPE_UP || up < 1.2 * abs(x - pX[i])) return
        pArm[i] = 0; if (tpI === i) tpI = -1                           // höchstens ein Sprung je Aufsetzen
        undoTap(i)
        jumpBuf = (state === FLIPPING ? 0.30 : 0.22); tryJump()
    }

    function touchUp(id, x, y) {
        let i = clamp(id, 0, NP - 1)
        touchMove(id, x, y)
        pOn[i] = 0; pArm[i] = 0
    }

    // Läuft gerade ein Wisch nach oben an? Dann zählt Feuer in der kurz angesteuerten Nachbarspur noch nicht.
    function swiping() {
        for (let i = 0; i < NP; i += 1) if (pArm[i] && pUp[i] >= host.u * 0.012 && clock - pT[i] < 0.18) return true
        return false
    }

    // Gesammelte Spurwechsel nachholen. 
    function updateInput(dt) {
        if (pend !== 0) {
            pendT -= dt
            if (pendT <= 0) pend = 0
            else if (!laneLocked()) { let p = pend; pend = 0; for (let k = 0; k < abs(p); k += 1) laneStep((p > 0 ? 1 : -1)) }
        }
    }

    function requestFlip(dir) {
        if (state === FLIPPING) { if (flipP > 0.6) { flipBuf = 0.35; bufDir = dir } } else startFlip(dir)
    }
    let bufDir = 1

    function startAir(len, hgt, base) { jZ = pos; jL = len; jH = hgt; jB = base; state = AIR; coyote = 0; fallT = 0; burn = false; pairAir = false }

    function tryJump() {
        if (jumpBuf <= 0) return
        let late = state === FALL && y > -0.3 && clock - laneT < T_BUMP + 0.05
        if (state !== GROUND && !late) return
        if (y < BH - 0.05 && tunAt(side, curRow, curLane)) { jumpBuf = 0; host.sfx(10); return }
        jumpBuf = 0; if (state === GROUND && dangerAhead(curLane, 0.09)) closeCall()
        startAir(jumpLen(pos), 1.0, max(0, y)); host.sfx(1)
    }

    function startFlip(dir) {
        if (state === FLIPPING || state === DYING) return false
        beginFlipCurve(); flAir = min(1, y); flipP = 0; flipDir = dir; state = FLIPPING; coyote = 0; fallT = 0; jumpBuf = 0; flipBuf = 0; flash = 1; burn = false
        host.sfx(5); host.shake(0.12); colorFlash(pal[(1 - side) * 2], 0.13)
        let g = gate[side][(curRow & MSK)]
        if (g > curRow) {
            if ((g - pos) / vAt(pos) < 0.35) { host.addScore(25); popup("CLOSE! +25", (0xFFFFF05A | 0)) } else host.addScore(10)
        }
        return true
    }

    //  Umkehr aus dem aktuellen Bewegungszustand: Höhe und Steiggeschwindigkeit laufen stetig weiter (kubische Hermite-Kurve bis zur  anderen Fahrbahn). Der Sprung ist damit die erste Phase der Umkehr; im Sinkflug zieht das Schiff in einem Bogen wieder hoch.      
    function beginFlipCurve() {
        let sp = vAt(pos) * fac
        flY0 = y; flTd = 0; flYd = y; flSl = 0; let low = surf(side, curRow, curLane) + 0.02
        flV0 = 0
        if (state === AIR) { let s = (pos - jZ) / jL; flV0 = 4 * jH * (1 - 2 * s) / jL * sp; flSl = clamp((1 - 2 * s), -1, 1) * 0.32 }
        else if (state === FALL) { flV0 = -(1.2 + 14 * fallT); low = -9 }
        flDur = clamp((0.36 + 0.24 * (RH - y) / RH - 0.008 * flV0), 0.40, T_FLIP)
        if (flV0 < 0) {
            let mn = y; for (let k = 1; k <= 12; k += 1) mn = min(mn, flipY(flDur * k / 24))
            if (mn < low) {      // knapp über der Fahrbahn: erst gleichmäßig abfangen, dann aufsteigen
                if (y - low < 0.01) flV0 = 0; else { flTd = min(0.12, 2 * (y - low) / -flV0); flYd = y + flV0 * flTd * 0.5 }
            }
        }
    }
    function flipY(t) {
        if (t < flTd) return flY0 + flV0 * t - flV0 * t * t / (2 * flTd)
        let d = flDur - flTd; let s = min(1, (t - flTd) / d); let s2 = s * s; let s3 = s2 * s
        let m0 = (flTd > 0 ? 0 : flV0 * d); let m1 = V_LAND * d
        return (2 * s3 - 3 * s2 + 1) * flYd + (s3 - 2 * s2 + s) * m0 + (3 * s2 - 2 * s3) * RH + (s3 - s2) * m1
    }
    function smooth(a, b, v) { let t = clamp(((v - a) / (b - a)), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10) }

    // ----- Logik -----

    function surf(s, r, l) { return hgtAt(s, r, l) * BH; }
    function supported() {
        if (ghost > 0) return true
        for (let a = 0; a <= 1; a += 1) for (let b = 0; b <= 1; b += 1) {
            let r = Math.trunc(floor(pos - 0.28 + 0.56 * a)); let l = Math.round((x - 0.3 + 0.6 * b))
            if (tileAt(side, r, l) !== VOID) return true
        }
        return false
    }

    function update(dt) {
        if (over) return
        clock += dt; updateFx(dt); palT = min(1, palT + dt / 1.5)
        generateTo(Math.trunc(pos) + AHEAD + 40)      // immer gleich weit, unabhängig von der Qualität
        { let q = qLevel(); let k = min(1, dt * 2.5); view += (Q_VIEW[q] - view) * k; lod += (Q_LOD[q] - lod) * k; glowQ += (Q_GLOW[q] - glowQ) * k }
        flash = max(0, flash - dt * 1.6); squash = max(0, squash - dt * 5)
        if (boostT > 0) boostT -= dt
        if (stickT > 0) stickT -= dt
        if (starT > 0) { starT -= dt; if (starT <= 0) streak = 0 }
        updateInput(dt); litT += dt; for (let k = 0; k <= 1; k += 1) sideT[k] = max(0, sideT[k] - dt)
        if (jumpBuf > 0 && state !== FLIPPING) jumpBuf -= dt
        if (state === DYING) { updateDying(dt); updateCamera(dt); return }
        if (flipBuf > 0) { flipBuf -= dt; if (state !== FLIPPING) startFlip(bufDir) }

        let want = (boostT > 0 ? 1.25 : (stickT > 0 ? 0.72 : 1))
        fac += (want - fac) * min(1, dt * 9)
        pos += vAt(pos) * fac * dt

        // Seitwärts
        let ox = x
        if (lcT < lcD) { lcT += dt; let t = min(1, lcT / lcD); x = lcFrom + (lane - lcFrom) * t * (2 - t) } else x = lane
        bank += ((x - ox) / max(dt, 0.001) * 0.115 - bank) * min(1, dt * 16); bank = clamp(bank, -0.7, 0.7)
        let nl = clamp(Math.round(x), 0, LANES - 1); let nr = Math.trunc(floor(pos))

        // Seitliches Anstoßen an Blöcken und Röhren: zurück in die alte Spur
        if (nl !== curLane && state !== FLIPPING && ghost <= 0) {
            if ((hgtAt(side, curRow, nl) > 0 && y < surf(side, curRow, nl) - 0.12) || (y < 0.6 && (tunAt(side, curRow, nl) || tunAt(side, curRow, curLane)))) {
                x = curLane + ((nl > curLane ? 0.45 : -0.45)); setLane(curLane); host.sfx(10)
            } else { if (dangerAhead(curLane, 0.13) && !dangerAhead(nl, 0.13) && clock - laneT < 0.2 && state === GROUND) closeCall(); curLane = nl }
        } else curLane = nl

        if (nr !== curRow) {
            if (state === GROUND) { flR[flI] = curRow; flL[flI] = curLane; flS[flI] = side; flT[flI] = (tileAt(side, curRow, curLane) === VOID || y > 0.1 ? -9 : clock); flI = (flI + 1) % NFL }
            curRow = nr
            host.addScore(1)
            if (autAt(nr) && state !== FLIPPING && state !== DYING) startFlip(((nr & 1) === 0 ? 1 : -1))
            let sc = sec[(nr & MSK)]
            if ((sc >> 4) === nr && nr > 0) { host.sfx(11); wave(SCOL[(sc & 15)]); secN++; if (secN % 2 === 0) { palI++; palT = 0 } }
            // Frontalaufprall
            if (state !== FLIPPING && ghost <= 0 && hgtAt(side, nr, curLane) > 0 && y < surf(side, nr, curLane) - 0.16) {
                let src = laneSrc
                if (clock - laneT < T_BUMP && src !== curLane && abs(src - x) < 1.2 && y > surf(side, nr, src) - 0.16 && tileAt(side, nr, src) !== VOID) {
                    // eben erst hineingetippt: abprallen statt zerschellen
                    x = src + ((curLane > src ? 0.45 : -0.45)); curLane = src; setLane(src); host.sfx(10); laneT = -9
                } else { die(3); if (state === DYING) return }
            }
        }

        // Senkrecht
        if (state === FLIPPING) updateFlip(dt)
            else if (state === AIR) {
                let s = (pos - jZ) / jL
                y = jB + 4 * jH * s * (1 - s)
                if (s <= 0.5) y = max(y, surf(side, curRow, curLane))
                if (tunAt(side, curRow, curLane) && y < 1.1) y = min(y, 0.12)
                if (s > 0.5) {
                    let h = surf(side, curRow, curLane)
                    if (y <= h) { if (supported()) land(h); else { state = FALL; fallT = 0; y = min(y, 0) } }
                }
            }
            else if (state === GROUND) {
                let h = surf(side, curRow, curLane)
                if (h < y - 0.1) { startAir(0.7 * jumpLen(pos) * sqrt((y - h) / BH), y - h, h); jZ = pos - 0.5 * jL }   // von der Blockkante gleiten
                else { y = h; if (supported()) coyote = 0; else { coyote += dt; if (coyote > 0.06) { state = FALL; fallT = 0; coyote = 0 } } }
            }
            else if (state === FALL) {
                fallT += dt; y -= dt * (1.2 + 14 * fallT)
                if (fallT > 0.20) die(1)
            }
        if (state === GROUND) onGround()
        if (state === DYING) return
        if (jumpBuf > 0) tryJump()
        pickups()
        updateGhost(dt)
        warnings()
        updateCamera(dt)
    }

    function updateFlip(dt) {
        flipP += dt / flDur
        if (flipP >= 1) {
            side = 1 - side; flipP = 0; burn = false
            y = surf(side, curRow, curLane)
            if (supported()) { land(y); ringT = 0; ringS = side; ringX = x; ringZ = pos; host.shake(0.10); sparks(0, 8, 4, 0.05) } else { state = FALL; fallT = 0; y = 0 }
            return
        }
        let top = RH - surf(1 - side, curRow, curLane)
        y = min(top, flipY(flipP * flDur))
    }

    function land(h) { y = h; state = GROUND; coyote = 0; squash = 1; host.sfx(2); sparks(0, 7, 2.6, 0.03) }

    function onGround() {
        if (ghost > 0 || y > 0.1) { burn = false; return }
        let t = tileAt(side, curRow, curLane); let fr = pos - curRow      // Feuer zählt nur in der Zielspur, nicht beim Durchqueren
        if (t === FIRE) { if (lane === curLane && fr > 0.12 && fr < 0.92) burn = true }
        else if (t === BOOST) { if (boostT < T_BOOST - 0.25) {
                boostT = T_BOOST; stickT = 0; host.sfx(4); host.addScore(10); popup("+10", TCOL[BOOST]); kick = 1; host.shake(0.10); colorFlash(TCOL[BOOST], 0.13)
            } }
        else if (t === STICK) { if (stickT <= 0) host.sfx(10); stickT = T_STICK; boostT = 0 }
        else if (t === PAD) { startAir(jumpLen(pos) * PADF, 1.45, 0); burn = false; host.sfx(1); return }
        // Feuer zählt, sobald das Schiff in der Zielspur angekommen ist (nach 0,09 der 0,10 s), nicht schon beim Hinübergleiten
        if (burn && (lcT < min(lcD, JUMP_PAIR_T) || swiping())) burn = false
        if (burn) { burn = false; die(2) }
    }

    function starSound() { host.sfx((streak < 3 ? 3 : (streak >= 25 ? 18 : min(17, 12 + idiv(streak - 3, 4))))) }
    function pickups() {
        let s; let h
        if (state === FLIPPING && y > RH * 0.5) { s = 1 - side; h = RH - y } else { s = side; h = y - surf(side, curRow, curLane) }
        let i = ix(curRow, curLane)
        let o = Math.trunc(obj[s][i])
        // Sterne in der Mitte zwischen den Straßen: nur im Umkehr-Flug
        if (state === FLIPPING && y > 0.9 && y < RH - 0.9) {
            let m0 = ix(curRow, curLane); let ms = (Math.trunc(obj[side][m0]) === O_STARMID ? side : 1 - side)
            if (Math.trunc(obj[ms][m0]) === O_STARMID) { obj[ms][m0] = 0; host.addScore(15); streak++; starT = 3.2; starSound(); sparks(1, 8, 3.2, 0.2) }
            return
        }
        if (o === O_STARMID) o = O_NONE
        if (takeStar(s, curRow, curLane, h)) return
        if (o === O_SHIELD && h < 1.2) {
            obj[s][i] = 0; shield = true; host.sfx(6); popup("SHIELD", (0xFF9FF6FF | 0))
        }
    }

    function takeStar(s, r, l, h) {
        let i = ix(r, l); let o = Math.trunc(obj[s][i])
        if (o === O_STAR && h < 0.8 || o === O_STARHI && h > 0.2 && h < 1.7) {
            obj[s][i] = 0
            streak++; starT = 3.2
            host.addScore(5 + min(idiv(streak, 5), 10)); starSound(); sparks(1, 6, 3, 0.25)
            if (streak % 10 === 0 && (streak <= 50 || streak % 50 === 0)) { host.addScore(50); popup(`STAR x${streak}  +50`, (0xFFFFE9A0 | 0)) }
            return true
        }
        return false
    }

    // Nach einer Rettung: in der Blase zur nächsten sicheren Kachel gleiten. 
    function updateGhost(dt) {
        if (ghost <= 0) return
        ghost -= dt
        if (state === FLIPPING) { ghost = max(ghost, 0.05); return }
        let la = curRow + Math.trunc((vAt(pos) * 0.35))
        let p = Math.trunc(pth[side][(la & MSK)])
        if (p >= 0 && clock - laneT > 0.4 && lane !== p) setLane(p)
        if (ghost <= 0.1) {
            if (pth[side][(la & MSK)] < 0 || pth[side][(curRow & MSK)] < 0) { ghost = 0.3; startFlip(1); return }
            let ok = true
            for (let r = curRow; r <= la; r += 1) { let t = tileAt(side, r, lane); if (t === VOID || t === FIRE || hgtAt(side, r, lane) > 0) ok = false }
            ghost = (ok ? 0 : 0.12)
        }
    }

    function warnings() {
        let v = vAt(pos)
        let g = gate[side][((curRow + Math.trunc((v * 0.1))) & MSK)]
        if (state !== FLIPPING && g > curRow) {
            if (g !== warnGate) { warnGate = g; warnStep = 0; host.sfx(7) }
            else if (warnStep === 0 && (g - pos) / v < 0.75) { warnStep = 1; host.sfx(7) }
        }
    }

    function die(cause) {
        if (shield && ghost <= 0) {
            shield = false; ghost = 1.1; y = 0; state = GROUND; burn = false; coyote = 0; laneT = -9
            host.sfx(6); popup("SAVED!", (0xFF9FF6FF | 0)); host.shake(0.25); colorFlash((0xFF9FF6FF | 0), 0.28); sparks(2, 14, 4.5, 0.2); wave((0xFF9FF6FF | 0))
            return
        }
        deathCause = cause; state = DYING; dieT = 0
        if (cause === 1) host.sfx(9); else explode()
    }

    function explode() {
        exploded = true
        shipScreen()
        host.sfx(8); host.shake(0.8)
        host.burst(outX, outY, css((0xFFFFA3DC | 0)), 30); host.burst(outX, outY, css((0xFF9FF6FF | 0)), 22)
        for (let i = 0; i < NEDGE; i += 1) { dbX[i] = (host.rnd.nextFloat() - 0.5) * 5; dbY[i] = host.rnd.nextFloat() * 3.4; dbR[i] = (host.rnd.nextFloat() - 0.5) * 14 }
    }

    function updateDying(dt) {
        dieT += dt
        if (deathCause === 1) {
            pos += vAt(pos) * 0.75 * dt; fallT += dt; y -= dt * (1.2 + 14 * fallT); x += (lane - x) * min(1, dt * 8)
            if (dieT > 0.42 && !exploded) {
                shipScreen(); exploded = true
                host.burst(outX, clamp(outY, 0, host.h), css((0xFF9FF6FF | 0)), 26); host.shake(0.5)
            }
        } else pos += vAt(pos) * 0.35 * max(0, 1 - dieT * 3) * dt * ((deathCause === 3 ? -0.4 : 1))
        if (dieT > 0.72) { over = true; host.gameOver() }
    }

    function updateCamera(dt) {
        camX += ((x - 2) * 0.15 - camX) * min(1, dt * 7)
        let lift = (state === FLIPPING ? 0 : surf(side, curRow, curLane) * ((side === 0 ? 0.6 : -0.6)))
        camLift += (lift - camLift) * min(1, dt * 6)
        let base = (side === 0 ? 0 : PIF)
        camA = base + (state === FLIPPING ? flipDir * PIF * smooth(0.42 - 0.06 * flAir, 0.98, flipP) : 0)
    }

    // ------------------------------------------------------------------
    // Effekte (rein optisch; eigener Zufall, damit die Strecke davon unberührt bleibt)
    // ------------------------------------------------------------------
    let fxSeed = 0.37
    function crnd() { fxSeed = (fxSeed * 97.31 + 0.1234) % 1; return fxSeed }
    let NSP = 48
    let spX = new Float64Array(NSP); let spY = new Float64Array(NSP); let spZ = new Float64Array(NSP)
    let spVX = new Float64Array(NSP); let spVY = new Float64Array(NSP); let spVZ = new Float64Array(NSP); let spL = new Float64Array(NSP); let spK = new Int32Array(NSP)
    let spI = 0
    let NTR = 26; let trX = new Float64Array(NTR); let trY = new Float64Array(NTR); let trI = 0; let trT = 0
    let NFL = 6; let flR = new Int32Array(NFL); let flL = new Int32Array(NFL); let flS = new Int32Array(NFL); let flT = new Float64Array(NFL); let flI = 0
    let ringT = 9; let ringS = 0; let ringX = 0; let ringZ = 0
    let waveZ = 99; let waveCol = -1
    let tier = 0; let tierT = 0; let fov = 0; let kick = 0; let dust = 0
    let tint = 0; let tintCol = -1; let closeT = 0

    function resetFx() {
        fxSeed = 0.37; spL.fill(0); spI = 0; trI = 0; trT = 0; flT.fill(-9); flI = 0; ringT = 9; waveZ = 99; tier = 0; tierT = 0; fov = 0; kick = 0; dust = 0; tint = 0; closeT = 0
        for (let i = 0; i < NTR; i += 1) { trX[i] = 2; trY[i] = 0.14 }
    }
    // n Funken an der Schiffsposition. 
    function sparks(k, n, spd, hgt0) {
        for (let i = 0; i < n; i += 1) {
            let j = spI; spI = (spI + 1) % NSP; let an = crnd() * 2 * PIF; let v = spd * (0.5 + 0.5 * crnd()); let upw = (side === 0 ? 1 : -1)
            spX[j] = x - 2; spY[j] = wy(side, y + hgt0); spZ[j] = 0; spK[j] = k
            spVX[j] = cos(an) * v; spVY[j] = (k === 0 ? abs(sin(an)) * v * 0.7 * upw : sin(an) * v); spVZ[j] = -1 - 2 * crnd(); spL[j] = 0.22 + 0.2 * crnd()
        }
    }
    function wave(col) { waveZ = 0; waveCol = col }
    function colorFlash(col, a) { tint = a; tintCol = col }

    // Haarscharf vorbei: kleiner Bonus, höchstens alle 0,8 s. 
    function closeCall() {
        if (closeT > 0 || state === DYING) return
        closeT = 0.8; host.addScore(15); popup("CLOSE! +15", (0xFFFFFFFF | 0)); host.sfx(19); sparks(2, 12, 4.5, 0.2)
    }
    // Gefahr (Lücke, Feuer, Blockwand) auf Spur l innerhalb von t Sekunden? 
    function dangerAhead(l, t) {
        let h = hgtAt(side, curRow, l)
        let r2 = Math.trunc(floor(pos + vAt(pos) * t))
        for (let r = curRow + 1; r <= r2; r += 1) {
            let k = tileAt(side, r, l)
            if (hgtAt(side, r, l) > h || h === 0 && (k === FIRE || k === VOID)) return true
        }
        return false
    }

    function updateFx(dt) {
        let q = progAt(pos)
        if (tierT > 0) tierT -= dt
        if (closeT > 0) closeT -= dt
        if (tint > 0) tint = max(0, tint - dt * 0.9)
        kick = max(0, kick - dt * 2.2)
        fov += (0.13 * min(1.2, q) + 0.05 * kick - fov) * min(1, dt * 8)
        foc = foc0 * (1 - fov); dist = DIST * (1 - fov)
        dust += dt * (0.02 + 0.16 * q + ((boostT > 0 || tierT > 0 ? 0.22 : 0)))
        ringT += dt; waveZ += dt * 48
        // Tempostufe: Lichtlauf kurz bevor sie erreicht ist
        if (tier < 6 && state !== DYING && vAt(pos + vAt(pos) * 0.6) >= TIERS[tier]) { tier++; tierT = 0.7; wave((0xFFFFF05A | 0)); host.sfx(20); kick = 0.6 }
        trT += dt
        while (trT >= 1 / 60) { trT -= 1 / 60; trX[trI] = x; trY[trI] = wy(side, y + 0.14); trI = (trI + 1) % NTR }
        for (let i = 0; i < NSP; i += 1) if (spL[i] > 0) { spL[i] -= dt; spX[i] += spVX[i] * dt; spY[i] += spVY[i] * dt; spZ[i] += spVZ[i] * dt }
    }

    // ------------------------------------------------------------------
    // Darstellung
    // ------------------------------------------------------------------
    let cx = 0; let cy = 0; let foc = 1; let foc0 = 1; let dist = DIST; let camY = RH * 0.5
    let outX = 0; let outY = 0
    let NST = 96; let stX = new Float64Array(NST); let stY = new Float64Array(NST); let stP = new Float64Array(NST)
    let NSL = 40; let slX = new Float64Array(NSL); let slY = new Float64Array(NSL); let slZ = new Float64Array(NSL)
    let dbX = new Float64Array(NEDGE); let dbY = new Float64Array(NEDGE); let dbR = new Float64Array(NEDGE)
    let lb = new Float64Array(16384); let lbN = 0
    // Zweit- und Drittpuffer für Einzelheiten, die mit der Entfernung ausgeblendet werden (siehe [use])
    let lbs = [lb, new Float64Array(4096), new Float64Array(4096)]; let lbNs = [0, 0, 0]; let lbI = 0
    let pal = new Int32Array(6)
    let vx = new Float64Array(NV); let vy = new Float64Array(NV)
    let pulse = 0
    let camLift = 0       // Kamera steigt auf Blöcken etwas mit
    let palI = 0; let palT = 1; let secN = 0

        function px(xw, z) { return cx + (xw - camX) * foc / z; }
    function py(yw, z) { return cy - (yw - camY) * foc / z; }
    function wy(s, h) { return (s === 0 ? h : RH - h); }

    function addL(x1, y1, x2, y2) {
        if (lbN + 4 > lb.length) return
        lb[lbN] = x1; lb[lbN + 1] = y1; lb[lbN + 2] = x2; lb[lbN + 3] = y2; lbN += 4
    }
    let view = AHEAD; let lod = 1; let glowQ = 1      // gleitende Werte zur Qualitätsstufe
    function use(i) { lbNs[lbI] = lbN; lbI = i; lb = lbs[i]; lbN = lbNs[i] }
    // Stufenlose Entfernungsblende: 1 bis Entfernung a, 0 ab b. Nichts erscheint oder wechselt mehr schlagartig. 
    function fade(d, a, b) { let t = clamp((b - d) / (b - a), 0, 1); return t * t * (3 - 2 * t) }
    // Einzelheiten: Entfernungen schrumpfen mit der Qualität
    function near(d, a, b) { return fade(d, a * lod, b * lod) }
    function fogAt(d) { return fade(d, view * 0.45, view - 4) }
    function qLevel() { let q = host.quality; return q === undefined ? 2 : Math.trunc(clamp(q, 0, 2)) }
    // Leuchtlinien: breit und zart, darüber schmal und hell. 
    function flushLines(c, col, a, wd, glowA) {
        if (lbN === 0) return
        glowA *= glowQ
        if (glowA > 0.02) { line.color = al(col, a * glowA); line.strokeWidth = wd * 3.6; c.drawLines(lb, 0, lbN, line) }
        line.color = al(col, a); line.strokeWidth = wd; c.drawLines(lb, 0, lbN, line)
        lbN = 0; c.fresh = false
    }
    function popup(t, col) { shipScreen(); host.popup(outX, outY - host.u * 0.14, t, css(col)) }
    // Schiffsposition auf dem Bildschirm inklusive Ansichtsdrehung nach outX/outY. 
    function shipScreen() {
        let sx = px(x - 2, dist) - cx; let sy = py(wy(side, y + 0.12), dist) - cy
        let c = cos(camA); let s = sin(camA)
        outX = cx + sx * c - sy * s; outY = cy + sx * s + sy * c
    }

    function render(ctx) {
        c.x = ctx
        let u = host.u; let w = host.w; let h = host.h
        let fb = host.beat; let bf = fb - floor(fb); pulse = (1 - bf) * (1 - bf)
        let pi = palI + NPAL - 1; let pt = min(1, palT)      // Farbwelt wechselt an Abschnittsgrenzen
        for (let i = 0; i <= 5; i += 1) pal[i] = mix(PAL[pi % NPAL][i], PAL[(pi + 1) % NPAL][i], pt)
        camY = RH * 0.5 + 0.30 * cos(camA) + camLift

        // Hintergrund (rotationssymmetrisch, dreht nicht mit): Farbton und dezente Horizontglut
        c.drawColor(mix((0xFF090518 | 0), pal[5], 0.62))
        let ha = (pt < 0.5 ? 1 - 2 * pt : 2 * pt - 1)
        halo.shader = halos[((pt < 0.5 ? pi : pi + 1)) % NPAL]; halo.alpha = Math.trunc(((170 + 85 * pulse) * ha)); if (ha > 0.02) c.drawCircle(cx, cy, u * 0.38, halo)

        c.save(); c.rotate(camA * 180 / PIF, cx, cy)
        drawSky(c, u)
        drawTiles(c, u)
        drawObjects(c, u)
        c.restore()

        if (flash > 0 && state === FLIPPING) c.drawColor(al(0xFFFFFF, 0.05 * flash))
        if (tint > 0) c.drawColor(al(tintCol, tint))
        drawHud(c, u, w, h)
    }

    function drawSky(c, u) {
        let q = min(1.4, progAt(pos)); let rush = (boostT > 0 || tierT > 0 ? 1 : 0)
        // Orientierungsobjekte in den Ecken: drehen bei der Umkehr mit
        let sx = cx + u * 0.365; let sy = cy - u * 0.185; let r = u * (0.100 + 0.004 * pulse)
        fill.color = al(pal[4], 0.13); c.drawCircle(sx, sy, r * 1.32, fill)
        fill.color = al(pal[4], 0.72); c.drawCircle(sx, sy, r, fill)
        for (let k = 0; k <= 3; k += 1) { let dy = r * (-0.10 + 0.27 * k); let hw = sqrt(max(0, r * r - dy * dy)) - u * 0.004; addL(sx - hw, sy + dy, sx + hw, sy + dy) }
        flushLines(c, mix((0xFF090518 | 0), pal[5], 0.9), 1, u * 0.0095, 0)
        // Ringplanet (unten links) und Nebelstreif (oben links)
        let gx = cx - u * 0.375; let gy = cy + u * 0.175; let gr = u * 0.046; let pc = pal[3]
        fill.color = al(mix((0xFF120A30 | 0), pc, 0.45), 1); c.drawCircle(gx, gy, gr, fill)
        for (let k = 0; k < 16; k += 1) {
            let a1 = k * PIF / 8; let a2 = a1 + PIF / 8; if ((k >= 9 && k <= 14)) continue      // hinterer Ringteil verdeckt
            let e1 = cos(a1) * gr * 1.95; let f1 = sin(a1) * gr * 0.42; let e2 = cos(a2) * gr * 1.95; let f2 = sin(a2) * gr * 0.42
            addL(gx + e1 + f1 * 0.4, gy + f1 - e1 * 0.3, gx + e2 + f2 * 0.4, gy + f2 - e2 * 0.3)
        }
        flushLines(c, pc, 0.75, u * 0.0032, 0)
        for (let k = 0; k <= 2; k += 1) for (let i = 0; i <= 6; i += 1) {
            let t1 = i / 7; let t2 = (i + 1) / 7; let o = k * 0.022
            addL(cx - u * (0.50 - 0.27 * t1), cy - u * (0.10 + o + 0.13 * t1 + 0.028 * sin(t1 * 6 + k)), cx - u * (0.50 - 0.27 * t2), cy - u * (0.10 + o + 0.13 * t2 + 0.028 * sin(t2 * 6 + k)))
        }
        flushLines(c, pal[2], 0.20, u * 0.006, 0)
        // Sternenstaub: strömt vom Fluchtpunkt nach außen, mit dem Tempo werden aus Punkten Striche
        let len = 0.004 + 0.050 * q * q + 0.07 * rush
        for (let k = 0; k <= 1; k += 1) {
            for (let i = k; i < NST; i += 2) {
                let p = stP[i] + dust * (0.7 + 0.3 * k); p -= floor(p)
                let d1 = 0.17 + 1.05 * p * p; let p2 = p + len * (0.4 + p) * min(1, p * 7); if (p < 0.01) continue; let d2 = 0.17 + 1.05 * p2 * p2
                addL(cx + stX[i] * d1 * u, cy + stY[i] * d1 * u, cx + stX[i] * d2 * u, cy + stY[i] * d2 * u)
            }
            flushLines(c, 0xFFFFFF, 0.34 + 0.22 * k + 0.12 * rush, u * (0.0026 + 0.0013 * k), 0)
        }
        // Warp-Streifen neben, über und unter der Strecke
        let ln0 = 0.6 + 4.5 * q + 4 * rush
        for (let k = 0; k <= 1; k += 1) {
            for (let i = k; i < NSL; i += 2) {
                let z = (slZ[i] - pos * 1.35) % 56; if (z < 0) z += 56
                let z1 = z + 3; let z2 = z1 + ln0 * clamp((54 - z) / 22, 0, 1); if (z >= 54) continue
                addL(px(slX[i], z1), py(slY[i], z1), px(slX[i], z2), py(slY[i], z2))
            }
            flushLines(c, (k === 0 ? 0xFFFFFF : pal[1]), min(0.75, 0.14 + 0.36 * q + 0.22 * rush), u * (0.0022 + 0.0022 * q), 0)
        }
        // Leitpfosten alle 8 Reihen, jeder vierte als Lichtbogen; das Licht läuft im Takt
        let r0 = Math.trunc(floor(pos)) - 2; let bt = Math.trunc(floor(host.beat))
        for (let lit = 0; lit <= 1; lit += 1) {
            let n = ((r0 >> 3)) + 1
            while (n * 8 < pos + view * 0.8) {
                let z = dist + n * 8 - pos
                if (z > NEAR && (((n + bt) & 1)) === lit) {
                    let yb = py(-0.1, z); let yt = py(RH + 0.1, z); let ym1 = py(0.55, z); let ym2 = py(RH - 0.55, z)
                    for (let e = 0; e <= 1; e += 1) {
                        let g = (e === 0 ? -1 : 1); let x1 = px(3.05 * g, z); let x2 = px(3.45 * g, z)
                        addL(x1, yb, x2, ym1); addL(x1, yt, x2, ym2); addL(x2, ym1, x2, ym2)
                    }
                    let fa = fade(n * 8 - pos, view * 0.23, view * 0.8)
                    if ((n & 3) === 0) { let xa = px(-3.05, z); let xb = px(3.05, z); let y1 = py(-0.42, z); let y2 = py(RH + 0.42, z); addL(xa, yb, xa, y1); addL(xa, y1, xb, y1); addL(xb, y1, xb, yb); addL(xa, yt, xa, y2); addL(xa, y2, xb, y2); addL(xb, y2, xb, yt) }
                    flushLines(c, (lit === 1 ? mix(pal[4], -1, 0.3 * pulse) : pal[2]), fa * (lit === 1 ? 0.45 + 0.55 * pulse : 0.30), u * min(0.0042, 0.10 / z), (lit === 1 && z < 60 ? 0.25 * pulse * fade(z, 30, 60) : 0))
                }
                n++
            }
        }
    }

    // ----- Kacheln: gleiche Reihen werden zu Flächen und durchgehenden Linien zusammengefasst -----
    let tS = 0; let tX = 0; let tZ = 0; let tY = 0
    function zr(r) { return max(NEAR, dist + r - pos); }
    function mask(s, r, cat) {
        if (r < 0) return 0
        let m = 0; let i = ((r & MSK)) * LANES; let t = tile[s]
        if (Math.trunc(t[i]) === cat) m += 1
        if (Math.trunc(t[i + 1]) === cat) m += 2
        if (Math.trunc(t[i + 2]) === cat) m += 4
        if (Math.trunc(t[i + 3]) === cat) m += 8
        if (Math.trunc(t[i + 4]) === cat) m += 16
        return m
    }
    function quad(x1, y1, x2, y2, x3, y3, x4, y4) {
        path.moveTo(x1, y1); path.lineTo(x2, y2); path.lineTo(x3, y3); path.lineTo(x4, y4); path.close()
    }
    // Alle Kacheln einer Art in den Reihen ra..rb: Flächen nach [path], Linien in den Puffer. 
    // w1 = Sichtbarkeit der ungeraden, w2 der übrigen Querlinien (Puffer 1 bzw. 2, solange sie überblenden), we = Höhe der Stirnkanten
    function addBlock(s, ra, rb, cat, w1, w2, we) {
        let yw = wy(s, 0); let a = ra
        while (a <= rb) {
            let m = mask(s, a, cat); let b = a
            while (b < rb && mask(s, b + 1, cat) === m) b++
            let z1 = zr(a); let z2 = zr(b + 1)
            if (m !== 0 && z2 > z1) {
                let y1 = py(yw, z1); let y2 = py(yw, z2); let l = 0
                while (l < LANES) {
                    if ((((m >> l)) & 1) === 0) { l++; continue }
                    let e = l; while (e < LANES && (((m >> e)) & 1) === 1) e++
                    quad(px(l - 2.5, z1), y1, px(e - 2.5, z1), y1, px(e - 2.5, z2), y2, px(l - 2.5, z2), y2)
                    for (let j = l; j <= e; j += 1) addL(px(j - 2.5, z1), y1, px(j - 2.5, z2), y2)
                    l = e
                }
            }
            a = b + 1
        }
        for (let r = ra; r <= rb + 1; r += 1) {
            let m0 = mask(s, r - 1, cat); let m1 = mask(s, r, cat); let mm = (r > rb ? ((m1 === 0 ? m0 : 0)) : ((m0 | m1)))
            let z = dist + r - pos; if (mm === 0 || z <= NEAR) continue
            let lw = (m0 !== m1 || (r & 3) === 0 ? 1 : (r & 1) === 1 ? w1 : w2); if (lw <= 0) continue
            let y1 = py(yw, z); let yb = py(wy(s, -0.14 * we), z); let l = 0
            if (lw < 1) use((r & 1) === 1 ? 1 : 2)
            while (l < LANES) {
                if ((((mm >> l)) & 1) === 0) { l++; continue }
                let e = l; while (e < LANES && (((mm >> e)) & 1) === 1) e++
                addL(px(l - 2.5, z), y1, px(e - 2.5, z), y1); l = e
            }
            if (lw < 1) use(0)
            if (we <= 0 || r > rb) continue
            l = 0       // sichtbare Stirnkanten
            while (l < LANES) {
                if ((((m1 >> l)) & 1) === 0 || tileAt(s, r - 1, l) !== VOID) { l++; continue }
                let e = l; while (e < LANES && (((m1 >> e)) & 1) === 1 && tileAt(s, r - 1, e) === VOID) e++
                let xa = px(l - 2.5, z); let xb = px(e - 2.5, z)
                quad(xa, y1, xb, y1, xb, yb, xa, yb); addL(xa, y1, xa, yb); addL(xa, yb, xb, yb); addL(xb, yb, xb, y1); l = e
            }
        }
    }

    function sl(u1, v1, u2, v2) {
        let z1 = max(NEAR, tZ + v1); let z2 = max(NEAR, tZ + v2)
        addL(px(tX + u1, z1), py(tY, z1), px(tX + u2, z2), py(tY, z2))
    }
    // Senkrechte Figur in Kachelmitte: Linie mit Höhe über der Fahrbahn. 
    function up(u1, h1, u2, h2) {
        let z = max(NEAR, tZ + 0.5)
        addL(px(tX + u1, z), py(wy(tS, h1), z), px(tX + u2, z), py(wy(tS, h2), z))
    }

    function addSymbol(s, r, l, t, part) {
        tS = s; tX = l - 2.5; tZ = dist + r - pos; tY = wy(s, 0); if (tZ + 0.5 <= NEAR) return
        if (part === 2 && t !== FIRE) return
        if (t === BOOST) {   // Lauflicht: Pfeile wandern in Fahrtrichtung
                if (part) return
                let v = (clock * 2.6) % 0.5
                for (let k = 0; k <= 1; k += 1) { sl(0.22, v, 0.5, v + 0.32); sl(0.5, v + 0.32, 0.78, v); v += 0.5 }
            }
        else if (t === STICK) { if (part)  { sl(0.18, 0.3, 0.34, 0.7); sl(0.34, 0.7, 0.5, 0.3); sl(0.5, 0.3, 0.66, 0.7); sl(0.66, 0.7, 0.82, 0.3) } }
        else if (t === SLIP) { if (!part) { sl(0.1, 0.05, 0.5, 0.95); sl(0.5, 0.05, 0.9, 0.95) } else { sl(0.05, 0.5, 0.25, 0.95); sl(0.75, 0.05, 0.95, 0.5) } }
        else if (t === FIRE) {
                if (part === 0) return
                let f = 0.32 + 0.13 * sin(clock * 17 + r * 1.9 + l * 2.7)
                if (part === 2) { if (((r + l) & 1) === 0) { up(0.2, 0, 0.5, f * 1.4); up(0.5, f * 1.4, 0.8, 0) } }
                else {
                    let f2 = 0.32 + 0.13 * sin(clock * 21 + r + l * 1.3)
                    up(0.14, 0, 0.28, f2 * 0.8); up(0.28, f2 * 0.8, 0.38, 0.08); up(0.38, 0.08, 0.52, f * 1.35)
                    up(0.52, f * 1.35, 0.64, 0.08); up(0.64, 0.08, 0.75, f2); up(0.75, f2, 0.86, 0)
                    let sp = (clock * 1.7 + r * 0.37 + l * 0.61) % 1; let uu = 0.25 + 0.5 * ((r * 0.31 + l * 0.77) % 1)
                    up(uu, 0.45 + sp * 0.45, uu + 0.04, 0.53 + sp * 0.45)      // aufsteigender Funke
                }
            }
        else if (t === PAD) {
                if (part) return
                for (let k = 0; k <= 2; k += 1) { let hh = 0.07 + 0.12 * k; up(0.3, hh, 0.7, hh + 0.06); if (k < 2) up(0.7, hh + 0.06, 0.3, hh + 0.12) }
                up(0.5, 0.42, 0.5, 0.78); up(0.32, 0.6, 0.5, 0.78); up(0.68, 0.6, 0.5, 0.78)
            }
        else if (t === AUTO) { if (!part) { sl(0.3, 0.15, 0.3, 0.85); sl(0.7, 0.85, 0.7, 0.15) } else { sl(0.15, 0.6, 0.3, 0.85); sl(0.45, 0.6, 0.3, 0.85); sl(0.55, 0.4, 0.7, 0.15); sl(0.85, 0.4, 0.7, 0.15) } }
        else if (t === FLIP) {
                if (part) { sl(0.5, 0.05, 0.85, 0.5); sl(0.85, 0.5, 0.5, 0.95); sl(0.5, 0.95, 0.15, 0.5); sl(0.15, 0.5, 0.5, 0.05) }
                if (!part && r % 4 === 0 && ((l & 1)) === 0) {   // aufrechter Pfeil zur anderen Seite, steigt im Lauflicht
                    let m = 0.12 * ((clock * 2.2 + r * 0.11) % 1)
                    up(0.5, 0.12 + m, 0.5, 0.72 + m); up(0.26, 0.46 + m, 0.5, 0.72 + m); up(0.74, 0.46 + m, 0.5, 0.72 + m)
                }
            }
    }

    function addSymbols(s, ra, rb, cat, part) {
        for (let r = ra; r <= rb; r += 1) { let m = mask(s, r, cat); if (m !== 0) for (let l = 0; l < LANES; l += 1) if ((((m >> l)) & 1) === 1) addSymbol(s, r, l, cat, part) }
    }

    function drawTiles(c, u) {
        let r0 = max(0, Math.trunc(floor(pos)) - BEHIND); let r1 = Math.trunc(floor(pos + view)) - 1
        // Ferne (ab FAR Reihen): 16 Reihen je Zug, nur Flächen, Längs- und Hauptlinien
        let k = (r1 >> 2); let gr = (r1 >> 4)
        while (gr >= 0 && gr * 16 - pos >= FAR) {
            let dz = gr * 16 + 6 - pos; let fog = fogAt(dz)
            if (fog >= 0.012) {
                let wd = u * (0.028 / (Z5 * (dist + dz + 2)) + 0.0004)
                for (let s = 0; s <= 1; s += 1) for (let cat = 1; cat <= 8; cat += 1) for (let o = 0; o <= (cat === NORM ? 1 : 0); o += 1) {
                    path.rewind(); let any = 0
                    for (let q = o; q < 4; q += (cat === NORM ? 2 : 1)) {
                        let ra = gr * 16 + q * 4; let rb = min(r1, ra + 3); let m = 0
                        for (let r = ra; r <= rb; r += 1) m = (m | mask(s, r, cat))
                        if (m !== 0) { any = 1; addBlock(s, ra, rb, cat, 0, 0, 0) }
                    }
                    if (!any) continue
                    let a = fog * (state === FLIPPING || s === side ? 1 : 0.74); let col = (cat === NORM ? pal[s * 2 + o] : TCOL[cat])
                    fill.color = al(col, a * (cat === NORM ? 0.12 + 0.12 * pulse : cat === FIRE ? 0.66 : cat === STICK ? 0.8 : cat === FLIP ? 0.46 + 0.18 * pulse : cat === SLIP ? 0.54 : 0.70)); c.drawPath(path, fill)
                    flushLines(c, (cat === STICK ? (0xFF9D8CFF | 0) : col), a * (cat === NORM ? 0.90 : 1), (cat === NORM || cat === FLIP ? wd : wd * 1.2), 0)
                }
            }
            gr--
        }
        k = min(k, gr * 4 + 3)
        while (k >= ((r0 >> 2))) {       // Pakete zu je vier Reihen, von fern nach nah
            let ra = max(r0, k * 4); let rb = min(r1, k * 4 + 3); let dz = max(0, ra - pos)
            let fog = fogAt(dz); if (fog < 0.012) { k--; continue }
            // Querlinien und Einzelheiten kommen mit der Annäherung stufenlos hinzu
            let w1 = near(dz, 12, 34); let w2 = near(dz, 28, 56); let we = near(dz, 10, 30)
            let ws = fade(dz, 22, 54); let wn = near(dz, 10, 26); let wf = (1 - wn) * fade(dz, 30, 56)
            let wd = u * min(0.0052, 0.028 / (Z5 * max(5, dist + (ra + rb) * 0.5 - pos)) + 0.0004)
            for (let s = 0; s <= 1; s += 1) {
                let mine = (state === FLIPPING || s === side ? 1 : 0.74)
                for (let cat = 1; cat <= 8; cat += 1) {
                    let any = 0; for (let r = ra; r <= rb; r += 1) any = (any | mask(s, r, cat))
                    if (any === 0) continue
                    path.rewind(); addBlock(s, ra, rb, cat, w1, w2, we)
                    let col = (cat === NORM ? pal[s * 2 + ((k & 1))] : TCOL[cat])
                    let fa = cat === NORM ? 0.12 + 0.12 * pulse : cat === FIRE ? 0.36 + 0.18 * sin(clock * 9 + k) : cat === STICK ? 0.55 : cat === FLIP ? 0.16 + 0.18 * pulse : cat === SLIP ? 0.24 : 0.40
                    fill.color = al(col, (cat !== NORM ? min(0.8, fa + 0.30 * (1 - fade(dz, 16, 46))) : fa) * fog * mine); c.drawPath(path, fill)
                    let lc = (cat === STICK ? (0xFF9D8CFF | 0) : col); let la = fog * mine * ((cat === NORM ? 0.90 : 1)); let lw = (cat === NORM || cat === FLIP ? wd : wd * 1.2)
                    let gl = (0.18 + 0.24 * pulse) * (cat === NORM ? fade(dz, 0, 5) : fade(dz, 3, 11)); if (gl < 0.03) gl = 0
                    if (cat > 1 && ws >= 1) addSymbols(s, ra, rb, cat, 0)
                    if (cat > 1 && wn >= 1) addSymbols(s, ra, rb, cat, 1)
                    flushLines(c, lc, la, lw, gl)
                    if (w1 > 0 && w1 < 1) { use(1); flushLines(c, lc, la * w1, lw, 0); use(0) }
                    if (w2 > 0 && w2 < 1) { use(2); flushLines(c, lc, la * w2, lw, 0); use(0) }
                    if (cat === 1) continue
                    if (ws > 0.02 && ws < 1) { addSymbols(s, ra, rb, cat, 0); flushLines(c, lc, la * ws, lw, 0) }
                    if (wn > 0.02 && wn < 1) { addSymbols(s, ra, rb, cat, 1); flushLines(c, lc, la * wn, lw, 0) }
                    if (cat === FIRE && wf > 0.02) { addSymbols(s, ra, rb, cat, 2); flushLines(c, lc, la * wf, lw, 0) }
                }
            }
            k--
        }
        // Überfahrene Kacheln blitzen kurz auf
        for (let i = 0; i < NFL; i += 1) {
            let a = 1 - (clock - flT[i]) / 0.17; if (a <= 0 || flT[i] < 0) continue
            let z1 = zr(flR[i]); let z2 = zr(flR[i] + 1); if (z2 <= z1) continue
            let yy = wy(flS[i], 0); let xa = flL[i] - 2.5
            path.rewind(); quad(px(xa, z1), py(yy, z1), px(xa + 1, z1), py(yy, z1), px(xa + 1, z2), py(yy, z2), px(xa, z2), py(yy, z2))
            fill.color = al(0xFFFFFF, 0.38 * a); c.drawPath(path, fill)
        }
        // Lichtwelle über die Strecke (Abschnittswechsel, Tempostufe)
        if (waveZ < view) {
            for (let q = 0; q <= 2; q += 1) { let r = Math.trunc(floor(pos + waveZ)) - q; let z = dist + r - pos; if (r < 0 || z <= NEAR) continue
                for (let s = 0; s <= 1; s += 1) for (let l = 0; l < LANES; l += 1) if (tileAt(s, r, l) !== VOID) addL(px(l - 2.5, z), py(wy(s, 0), z), px(l - 1.5, z), py(wy(s, 0), z)) }
            flushLines(c, waveCol, fogAt(waveZ) * (1 - 0.4 * waveZ / view), u * min(0.0065, 0.2 / (dist + waveZ)), 0.35)
        }
    }

    // ----- Objekte und Schiff -----
    function drawObjects(c, u) {
        let pr = Math.trunc(floor(pos))
        let pe = Math.trunc(floor(pos + view)) - 1; let sb = pe      // Sterne in Bändern zu 8 Reihen, fern nach nah: nahe Körper verdecken ferne Sterne
        for (let r = pe; r >= pr - BEHIND; r -= 1) {
            if (r === pr - 1) { drawStars(c, u, max(0, r), sb); drawShip(c, u) }
            else if (r >= pr && (r & 7) === 7) { drawStars(c, u, r + 1, sb); sb = r }
            if (r < 0) continue
            let z = dist + r - pos
            let fog = fogAt(max(0, r - pos)); if (fog < 0.012) continue
            if (z > NEAR) { if ((sec[(r & MSK)] >> 4) === r && r > 0) drawPortal(c, u, z, fog, (sec[(r & MSK)] & 15), false); if (autAt(r)) drawPortal(c, u, z, fog, S_AUTO, true) }
            let wd = u * min(0.0048, 0.026 / (Z5 * max(z, 4)) + 0.0004)
            for (let s = 0; s <= 1; s += 1) {
                let a = fog * ((s === side || state === FLIPPING ? 1 : 0.8)); let i = ((r & MSK)) * LANES; let hs = hgt[s]
                if (hs[i] + hs[i + 1] + hs[i + 2] + hs[i + 3] + hs[i + 4] > 0) drawBlocks(c, s, r, z, a, wd)
                if (z > NEAR) for (let l = 0; l < LANES; l += 1) if (tun[s][i + l] > 0) drawTunnel(c, s, r, l, z, a, wd)
            }
        }
    }

    // Sterne der Reihen ra..rb gesammelt in einem Zug, Schilde einzeln. 
    function drawStars(c, u, ra, rb) {
        let sd = max(0, (ra & ~7) - pos); let sa = fogAt(sd + 4) * (0.6 + 0.35 * fade(sd, 4, 26)); if (sa < 0.02 || rb < ra) return
        {
            path.rewind(); let n = 0
            for (let r = ra; r <= rb; r += 1) for (let s = 0; s <= 1; s += 1) for (let l = 0; l < LANES; l += 1) {
                let o = Math.trunc(obj[s][ix(r, l)]); if (o === O_NONE) continue
                let zc = dist + r - pos + 0.5; let kk = foc / zc
                let hi = (o === O_STARMID ? RH * 0.5 : surf(s, r, l) + ((o === O_STARHI ? 0.95 : 0.38)))
                let sx = px(l - 2, zc); let sy = py(wy(s, hi + 0.04 * sin(clock * 4 + r)), zc)
                if (o === O_SHIELD) {
                    let rr = 0.27 * kk
                    for (let q = 0; q <= 5; q += 1) { let a1 = q * PIF / 3 + clock; let a2 = a1 + PIF / 3; addL(sx + cos(a1) * rr, sy + sin(a1) * rr, sx + cos(a2) * rr, sy + sin(a2) * rr) }
                    addL(sx - rr * 0.45, sy, sx + rr * 0.45, sy); addL(sx, sy - rr * 0.45, sx, sy + rr * 0.45)
                    flushLines(c, (0xFFB8F8FF | 0), min(1, sa * 1.06), u * min(0.0045, 0.09 / zc), 0.4)
                    continue
                }
                let rr = 0.19 * kk; let sq = rr * (0.35 + 0.65 * abs(cos(clock * 3 + r * 0.4))); let ri = rr * 0.26; let qi = sq * 0.26; n++
                path.moveTo(sx + sq, sy); path.lineTo(sx + qi, sy + ri); path.lineTo(sx, sy + rr); path.lineTo(sx - qi, sy + ri)
                path.lineTo(sx - sq, sy); path.lineTo(sx - qi, sy - ri); path.lineTo(sx, sy - rr); path.lineTo(sx + qi, sy - ri); path.close()
            }
            if (n === 0) return
            fill.color = al((0xFFFFE27A | 0), sa); c.drawPath(path, fill)
        }
    }

    // Blöcke einer Reihe: benachbarte gleich hohe Blöcke als ein Körper mit Trennlinien. 
    function drawBlocks(c, s, r, z, a, wd) {
        let z1 = max(NEAR, z); let z2 = max(NEAR, z + 1); if (z2 <= z1) return
        let base = pal[s * 2 + 1]; let y0 = py(wy(s, 0), z1); let yb2 = py(wy(s, 0), z2); let l = 0; let wx = near(z, 14, 40)
        while (l < LANES) {
            let hh = hgtAt(s, r, l); if (hh === 0) { l++; continue }
            let e = l + 1; while (e < LANES && hgtAt(s, r, e) === hh) e++
            let bh = hh * BH; let xa = l - 2.5; let xb = e - 2.5
            let yt1 = py(wy(s, bh), z1); let yt2 = py(wy(s, bh), z2); let a1 = px(xa, z1); let b1 = px(xb, z1); let a2 = px(xa, z2); let b2 = px(xb, z2)
            path.rewind(); quad(a1, yt1, b1, yt1, b2, yt2, a2, yt2)
            fill.color = al(mix((0xFF1A1040 | 0), base, 0.55), 0.92 * a); c.drawPath(path, fill)
            for (let j = l; j <= e; j += 1) addL(px(j - 2.5, z1), yt1, px(j - 2.5, z2), yt2)
            addL(a1, yt1, b1, yt1); if (hgtAt(s, r + 1, l) !== hh) addL(a2, yt2, b2, yt2)
            if (xa > camX && hgtAt(s, r, l - 1) < hh) {
                path.rewind(); quad(a1, y0, a1, yt1, a2, yt2, a2, yb2); fill.color = al(mix((0xFF120A30 | 0), base, 0.28), 0.92 * a); c.drawPath(path, fill)
                addL(a1, y0, a2, yb2); addL(a2, yb2, a2, yt2)
            }
            if (xb < camX && hgtAt(s, r, e) < hh) {
                path.rewind(); quad(b1, y0, b1, yt1, b2, yt2, b2, yb2); fill.color = al(mix((0xFF120A30 | 0), base, 0.28), 0.92 * a); c.drawPath(path, fill)
                addL(b1, y0, b2, yb2); addL(b2, yb2, b2, yt2)
            }
            // Stirnseiten: von der Höhe der davorliegenden Reihe aufwärts
            let f = l
            while (f < e) {
                let hp = hgtAt(s, r - 1, f); if (hp >= hh || z <= NEAR) { f++; continue }
                let g = f + 1; while (g < e && hgtAt(s, r - 1, g) === hp) g++
                let yp = py(wy(s, hp * BH), z1); let xf = px(f - 2.5, z1); let xg = px(g - 2.5, z1)
                path.rewind(); quad(xf, yp, xg, yp, xg, yt1, xf, yt1); fill.color = al(mix((0xFF150C38 | 0), base, 0.38), 0.94 * a); c.drawPath(path, fill)
                addL(xf, yp, xg, yp)
                for (let j = f; j <= g; j += 1) { let xj = px(j - 2.5, z1); addL(xj, yp, xj, yt1); if (j < g && wx > 0.02) { let xk = px(j - 1.5, z1); use(1); addL(xj, yp, xk, yt1); addL(xk, yp, xj, yt1); use(0) } }
                f = g
            }
            l = e
        }
        flushLines(c, (0xFFFFFFFF | 0), a, wd * 1.15, (z < 12 ? 0.22 * fade(z, 7, 12) : 0))
        use(1); flushLines(c, (0xFFFFFFFF | 0), a * wx, wd * 1.15, 0); use(0)
    }

    // Rahmen quer über beide Straßen: Auftakt eines Abschnitts (mit Symbol an beiden Pfosten) bzw. Schwerkraft-Tor. 
    function drawPortal(c, u, z, fog, t, auto) {
        let col = SCOL[t]; let wd = u * min(0.0075, 0.040 / (Z5 * z) + 0.0006); let k = foc / z
        for (let q = 0; q <= ((auto ? 2 : 0)); q += 1) {
            let g = q * 0.16; let x1 = px(-2.75 + g, z); let x2 = px(2.75 - g, z); let y1 = py(g, z); let y2 = py(RH - g, z)
            addL(x1, y1, x2, y1); addL(x2, y1, x2, y2); addL(x2, y2, x1, y2); addL(x1, y2, x1, y1)
        }
        let sy = SYM[t]; let r = 0.50 * k * ((cos(camA) >= 0 ? 1 : -1))      // Symbole immer aufrecht
        let my = py(RH * 0.5, z)
        for (let e = 0; e <= 1; e += 1) {
            let mx = px((e === 0 ? -3.35 : 3.35), z); let i = 0
            while (i < sy.length) { addL(mx + sy[i] * r, my - sy[i + 1] * r, mx + sy[i + 2] * r, my - sy[i + 3] * r); i += 4 }
        }
        flushLines(c, col, fog, wd, 0.30)
    }

    // Eckpunkte des Röhrenprofils (halbes Achteck)
    function ax(l, z, k) { return px(l - 2 + AXK[k], z); }
    function ay(s, z, k) { return py(wy(s, AYK[k]), z); }

    function drawTunnel(c, s, r, l, z, a, wd) {
        let z2 = z + 1; let first = !tunAt(s, r - 1, l); let last = !tunAt(s, r + 1, l)
        path.rewind()
        for (let k = 0; k <= 4; k += 1) quad(ax(l, z, k), ay(s, z, k), ax(l, z, k + 1), ay(s, z, k + 1), ax(l, z2, k + 1), ay(s, z2, k + 1), ax(l, z2, k), ay(s, z2, k))
        let col = mix(pal[4], -1, 0.55)
        fill.color = al(col, 0.10 * a); c.drawPath(path, fill)
        for (let k = 0; k <= 4; k += 1) addL(ax(l, z, k), ay(s, z, k), ax(l, z, k + 1), ay(s, z, k + 1))
        if (last) for (let k = 0; k <= 4; k += 1) addL(ax(l, z2, k), ay(s, z2, k), ax(l, z2, k + 1), ay(s, z2, k + 1))
        for (let k = 1; k <= 4; k += 1) addL(ax(l, z, k), ay(s, z, k), ax(l, z2, k), ay(s, z2, k))
        flushLines(c, col, a * ((first ? 1 : 0.7)), wd * ((first ? 1.9 : 1)), (first && z < 34 ? 0.35 * fade(z, 16, 34) : 0))
    }

    function shipVerts(roll, pitch, sy, yy) {
        let co = cos(roll); let si = sin(roll); let yc = wy(side, yy + 0.14)
        for (let i = 0; i < NV; i += 1) {
            let lx = SV[i * 3]; let lz = SV[i * 3 + 2]; let ly = SV[i * 3 + 1] * sy + lz * pitch
            let z = dist + lz
            vx[i] = px(x - 2 + lx * co - ly * si, z); vy[i] = py(yc + lx * si + ly * co, z)
        }
    }
    function addShipLines() { for (let e = 0; e < NEDGE; e += 1) { let i = SE[e * 2]; let j = SE[e * 2 + 1]; addL(vx[i], vy[i], vx[j], vy[j]) } }
    function rollAt(p) { return ((side === 0 ? 0 : PIF)) - flipDir * PIF * smooth(0.24 - 0.14 * flAir, 0.70, p); }

    function drawShip(c, u) {
        let up = (side === 0 ? 1 : -1)
        // Rolle in Weltkoordinaten (gegen den Uhrzeiger positiv), daher Vorzeichen umgekehrt zu flipDir
        let roll = ((state === FLIPPING ? rollAt(flipP) : (side === 0 ? 0 : PIF))) - bank * up
        let wd = u * 0.0042
        // Bodenlicht unter dem Schiff (auf beiden Fahrbahnen während der Umkehr)
        if (state !== DYING && state !== FALL) for (let s = 0; s <= 1; s += 1) {
            let hs = surf(s, curRow, curLane)
            let k = 1 - (((s === side ? y : RH - y)) - hs) / 2.2
            if (k <= 0 || tileAt(s, curRow, curLane) === VOID) continue
            let g = 0.30 + 0.24 * (1 - k); let yy = wy(s, hs + 0.01)
            path.rewind(); quad(px(x - 2 - g, dist - 0.25), py(yy, dist - 0.25), px(x - 2, dist - 0.6), py(yy, dist - 0.6), px(x - 2 + g, dist - 0.25), py(yy, dist - 0.25), px(x - 2, dist + 0.6), py(yy, dist + 0.6))
            fill.color = al(0xFFFFFF, 0.38 * k); c.drawPath(path, fill)
        }
        // Stoßwelle nach dem Aufsetzen
        if (ringT < 0.38) {
            let t = ringT / 0.38; let rr = 0.35 + 2.3 * t * (2 - t); let yy = wy(ringS, 0.02); let rz = dist + ringZ - pos
            for (let k = 0; k < 18; k += 1) {
                let a1 = k * PIF / 9; let a2 = a1 + PIF / 9; let z1 = rz + sin(a1) * rr; let z2 = rz + sin(a2) * rr
                if (z1 > NEAR && z2 > NEAR) addL(px(ringX - 2 + cos(a1) * rr, z1), py(yy, z1), px(ringX - 2 + cos(a2) * rr, z2), py(yy, z2))
            }
            flushLines(c, (0xFFE8F8FF | 0), (1 - t) * 0.9, wd * 1.6, 0.3)
        }
        drawSparks(c, u)
        if (state === DYING && exploded) {
            if (deathCause !== 1) {
                shipVerts(roll, 0, 1, y); let t = dieT; let k = foc / dist
                for (let e = 0; e < NEDGE; e += 1) {
                    let i = SE[e * 2]; let j = SE[e * 2 + 1]
                    let mx = (vx[i] + vx[j]) * 0.5 + dbX[e] * t * k; let my = (vy[i] + vy[j]) * 0.5 - up * (dbY[e] * t - 3 * t * t) * k
                    let hx = (vx[j] - vx[i]) * 0.5; let hy = (vy[j] - vy[i]) * 0.5; let co = cos(dbR[e] * t); let si = sin(dbR[e] * t)
                    addL(mx - hx * co + hy * si, my - hx * si - hy * co, mx + hx * co - hy * si, my + hx * si + hy * co)
                }
                flushLines(c, (0xFFFFD0F0 | 0), max(0, 1 - t / 0.72), wd, 0.3)
            }
            return
        }
        // Nachbilder während der Umkehr
        if (state === FLIPPING) for (let k = 3; k >= 1; k -= 1) {
            let p = flipP - 0.075 * k; if (p <= 0) continue
            shipVerts(rollAt(p), 0, 1, flipY(p * flDur)); addShipLines()
            flushLines(c, (k === 2 ? (0xFF7FE8FF | 0) : (0xFFFF7ACB | 0)), 0.62 - 0.15 * k, wd, 0)
        }
        // Triebwerksschweif: Band entlang der letzten Schiffspositionen, bleibt bei Spurwechseln als Kurve stehen
        let q = min(1.3, progAt(pos)); let co = cos(roll); let si = sin(roll); let yc = wy(side, y + 0.14); let boost = boostT > 0
        let n = min(NTR - 1, 6 + Math.trunc((8 * q)) + ((boost ? 5 : 0))); let zs = min(0.30, (dist - 0.5 - NEAR - 0.15) / n)
        for (let part = 1; part >= 0; part -= 1) {
            for (let e = 0; e <= 1; e += 1) {
                let lx = (e === 0 ? -0.17 : 0.17); let ox = px(x - 2 + lx * co - 0.05 * si, dist - 0.5); let oy = py(yc + lx * si + 0.05 * co, dist - 0.5)
                for (let i = 1; i <= n; i += 1) {
                    let h = (trI - i + NTR) % NTR; let z = dist - 0.5 - i * zs; let nx = px(trX[h] - 2 + lx * co - 0.05 * si, z); let ny = py(trY[h] + lx * si + 0.05 * co, z)
                    if (((i * 2 > n ? 1 : 0)) === part) addL(ox, oy, nx, ny)
                    ox = nx; oy = ny
                }
            }
            let tc = (boost ? TCOL[BOOST] : (part === 1 ? pal[0] : (0xFFFF8AD8 | 0)))
            flushLines(c, tc, (part === 1 ? 0.38 : 0.85), wd * ((part === 1 ? 2.6 : 2.2)), (part === 0 ? 0.32 : 0))
        }
        let slope = (state === AIR ? clamp((1 - 2 * (pos - jZ) / jL), -1, 1) * 0.32 : (state === FLIPPING ? flSl * (1 - smooth(0, 0.45, flipP)) : 0))
        shipVerts(roll, slope, 1 - 0.45 * squash, y)
        for (let f = 0; f < 7; f += 1) {
            path.rewind(); path.moveTo(vx[SF[f * 3]], vy[SF[f * 3]]); path.lineTo(vx[SF[f * 3 + 1]], vy[SF[f * 3 + 1]]); path.lineTo(vx[SF[f * 3 + 2]], vy[SF[f * 3 + 2]]); path.close()
            fill.color = SHC[f]; c.drawPath(path, fill)
        }
        addShipLines()
        line.color = al((0xFFFF5FC8 | 0), 0.45); line.strokeWidth = wd * 4; c.drawLines(lb, 0, lbN, line)
        line.color = -1; line.strokeWidth = wd * 1.25; c.drawLines(lb, 0, lbN, line); lbN = 0; c.fresh = false
        if (shield || ghost > 0) {
            let rr = foc / dist * 0.56; let sx = px(x - 2, dist); let sy = py(wy(side, y + 0.2), dist)
            let aa = (ghost > 0 ? 0.55 + 0.45 * sin(clock * 26) : 0.32)
            line.color = al((0xFFD8FBFF | 0), aa); line.strokeWidth = wd * ((ghost > 0 ? 2 : 1)); c.drawCircle(sx, sy, rr, line)
        }
    }

    // Funken: 0 = Landung/Anstoßen, 1 = Stern, 2 = „Knapp!“/Schild. 
    function drawSparks(c, u) {
        for (let k = 0; k <= 2; k += 1) {
            for (let i = 0; i < NSP; i += 1) if (spL[i] > 0 && spK[i] === k) {
                let z = dist + spZ[i]; if (z <= NEAR) continue
                let z2 = max(NEAR, z - spVZ[i] * 0.045)
                addL(px(spX[i], z), py(spY[i], z), px(spX[i] - spVX[i] * 0.045, z2), py(spY[i] - spVY[i] * 0.045, z2))
            }
            flushLines(c, (k === 0 ? (0xFFFFC2A0 | 0) : (k === 1 ? (0xFFFFE98A | 0) : (0xFFFFFFFF | 0))), 0.95, u * 0.0042, 0)
        }
    }
    let SHC = [(0xF04A2A86 | 0), (0xF05A3498 | 0), (0xF0381E6C | 0), (0xF0442678 | 0), (0xF02A1458 | 0), (0xF0FF7ACB | 0), (0xF0FF7ACB | 0)]

    // ----- Anzeigen (drehen nicht mit) -----
    // Senkrechter Pfeil; negatives s zeigt nach unten. 
    function arrow(x, y, s) { addL(x, y + s, x, y - s); addL(x - s * 0.7, y - s * 0.3, x, y - s); addL(x + s * 0.7, y - s * 0.3, x, y - s) }

    function tapDot(c, u, x, y, a, pul) {
        fill.color = al((0xFFFFFFFF | 0), a * 0.8); c.drawCircle(x, y, u * 0.028, fill)
        line.color = al((0xFFFFFFFF | 0), a); line.strokeWidth = u * 0.006; c.drawCircle(x, y, u * (0.05 + 0.03 * pul), line)
    }

    // ----- Cockpit (steht fest, die Welt dreht dahinter) -----
    // Oberkante der Konsole an der Stelle t = 0..1 (leicht geschwungen). 
    function conY(t) { let e = 2 * t - 1; return host.h * (0.877 - 0.011 * e * e) }
    function conLine(off, t1, t2) {
        for (let k = 0; k < 24; k += 1) { let a = t1 + (t2 - t1) * k / 24; let b = t1 + (t2 - t1) * (k + 1) / 24; addL(a * host.w, conY(a) + off, b * host.w, conY(b) + off) }
    }
    const HOR_Y = 0.944, HOR_R = 0.076      // künstlicher Horizont: Mitte (Anteil h), Radius (Anteil u)

    // Unveränderliche Teile der Konsole; werden nur einmal gezeichnet. 
    function drawConsoleStatic(c) {
        let u = host.u; let w = host.w; let h = host.h
        path.rewind(); path.moveTo(0, h); for (let k = 0; k <= 24; k += 1) path.lineTo(w * k / 24, conY(k / 24)); path.lineTo(w, h); path.close()
        fill.color = (0xFF150D3A | 0); c.drawPath(path, fill)
        path.rewind(); path.moveTo(0, h); for (let k = 0; k <= 24; k += 1) path.lineTo(w * k / 24, conY(k / 24) + u * 0.046); path.lineTo(w, h); path.close()
        fill.color = (0xFF1F1450 | 0); c.drawPath(path, fill)
        // Trennstege laufen auf den Horizont zu
        for (let k = 0; k <= 1; k += 1) {
            let g = (k === 0 ? -1 : 1); let x1 = w * (0.5 + g * 0.150); let x2 = w * (0.5 + g * 0.190)
            addL(x1, conY(0.5 + g * 0.15) + u * 0.046, x2, h); addL(x1 + g * w * 0.014, conY(0.5 + g * 0.15) + u * 0.046, x2 + g * w * 0.014, h)
            addL(w * (0.5 + g * 0.485), h * 0.990, w * (0.5 + g * 0.225), h * 0.990)
        }
        conLine(u * 0.046, 0, 1)
        flushLines(c, (0xFF7C68C8 | 0), 0.75, u * 0.0032, 0.18)
        conLine(0, 0, 1); flushLines(c, (0xFFC9B4FF | 0), 0.95, u * 0.0052, 0.28)
        // Tempo-Band (dunkel), Schildfassung, Rahmen des Horizonts
        for (let k = 0; k < 12; k += 1) { let bx = w * (0.730 + 0.0205 * k); addL(bx, h * 0.975, bx, h * (0.965 - 0.0028 * k)) }
        flushLines(c, (0xFF5A4A9C | 0), 0.8, u * 0.0095, 0)
        addHex(w * 0.930, h * 0.911, u * 0.032); flushLines(c, (0xFF7C68C8 | 0), 0.8, u * 0.0035, 0)
        fill.color = (0xFF0C0726 | 0); c.drawCircle(cx, h * HOR_Y, u * (HOR_R + 0.005), fill)
        line.color = (0xFFC9B4FF | 0); line.strokeWidth = u * 0.0048; c.drawCircle(cx, h * HOR_Y, u * (HOR_R + 0.005), line)
    }
    function addHex(x, y, r) { for (let q = 0; q <= 5; q += 1) { let a = q * PIF / 3; let b = a + PIF / 3; addL(x + r * cos(a), y + r * sin(a), x + r * cos(b), y + r * sin(b)) } }

    let conCv = null, conW = 0;
    function blitConsole(c) {        // feste Teile einmal in ein Offscreen-Canvas, sonst direkt zeichnen
        if (typeof OffscreenCanvas === "undefined") { drawConsoleStatic(c); return; }
        const top = Math.floor(host.h * 0.86);
        if (!conCv || conW !== host.w) {
            conW = host.w; conCv = new OffscreenCanvas(ceil(host.w), ceil(host.h) - top);
            const main = c.x; c.x = conCv.getContext("2d"); c.x.translate(0, -top); drawConsoleStatic(c); c.x = main;
        }
        c.x.globalAlpha = 1; c.x.drawImage(conCv, 0, top);
    }

    // Helligkeit des Lichtbands an der Stelle t: Lauflicht vom Tipp aus (Sprung) bzw. in Drehrichtung (Umkehr). 
    function stripAt(t) {
        let b = 0
        if (litT < 0.55) { let d = abs(t - litX) - litT * 2.4; if (d < 0.03) b = max(0, 1 + d * 3.2) * (1 - litT / 0.55) + ((d > -0.05 ? 0.35 : 0)) }
        if (state === FLIPPING) { let f = ((flipDir > 0 ? t : 1 - t)) - flipP * 1.35; if (f < 0) b = max(b, 1 + f * 2.6) }
        return b
    }

    function drawCockpit(c, u, w, h) {
        // Schmale Seitenstreben mit Triebwerksanzeigen: glimmen beim Spurwechsel auf ihrer Seite auf
        for (let s = 0; s <= 1; s += 1) {
            let g = (s === 0 ? 1 : -1); let x0 = (s === 0 ? 0 : w); let lit = sideT[s] / 0.35
            path.rewind(); path.moveTo(x0, h * 0.52); path.lineTo(x0 + g * w * 0.014, h * 0.55); path.lineTo(x0 + g * w * 0.042, h * 0.87); path.lineTo(x0, h * 0.87); path.close()
            fill.color = mix((0xFF150D3A | 0), pal[4], 0.35 * lit); c.drawPath(path, fill)
            addL(x0, h * 0.52, x0 + g * w * 0.014, h * 0.55); addL(x0 + g * w * 0.014, h * 0.55, x0 + g * w * 0.042, h * 0.87)
            flushLines(c, mix((0xFFC9B4FF | 0), -1, lit), 0.75 + 0.25 * lit, u * 0.0044, 0.15 + 0.5 * lit)
            for (let k = 0; k <= 7; k += 1) { let yy = h * (0.850 - 0.036 * k); let bw = w * (0.027 - 0.0024 * k); addL(x0 + g * w * 0.004, yy, x0 + g * (w * 0.004 + bw), yy - h * 0.007) }
            flushLines(c, (lit > 0 ? mix(pal[1], -1, 0.5 * lit) : pal[1]), 0.28 + 0.72 * lit, u * 0.0075, 0.45 * lit)
        }
        blitConsole(c)
        // Durchgehendes Lichtband
        for (let q = 0; q <= 2; q += 1) {
            for (let k = 0; k < 32; k += 1) {
                let b = stripAt((k + 0.5) / 32); let lv = (b > 0.66 ? 2 : (b > 0.22 ? 1 : 0))
                if (lv === q) { let a = (k + 0.14) / 32; let e = (k + 0.86) / 32; addL(a * w, conY(a) + u * 0.023, e * w, conY(e) + u * 0.023) }
            }
            flushLines(c, (q === 2 ? mix(pal[4], -1, 0.6) : pal[(q === 1 ? 4 : 2)]), (q === 0 ? 0.30 + 0.25 * pulse : (q === 1 ? 0.75 : 1)), u * 0.0115, (q === 2 ? 0.45 : 0))
        }
        // Spuranzeige links unten
        for (let q = 0; q <= 1; q += 1) {
            for (let k = 0; k < LANES; k += 1) { let on = k === ((side === 0 ? lane : LANES - 1 - lane)); if (on === (q === 1)) { let bx = w * (0.050 + 0.050 * k); addL(bx, h * 0.975, bx, h * ((on ? 0.953 : 0.966))) } }
            flushLines(c, (q === 1 ? (0xFFFFFFFF | 0) : pal[side * 2]), (q === 1 ? 1 : 0.55), u * 0.013, (q === 1 ? 0.3 : 0))
        }
        // Künstlicher Horizont: rollt mit der Ansicht
        let hy = h * HOR_Y; let hr = u * HOR_R; let ro = camA + bank * ((side === 0 ? 0.5 : -0.5))
        for (let q = 0; q <= 1; q += 1) {
            path.rewind()
            for (let k = 0; k <= 12; k += 1) { let a = ro + q * PIF + k * PIF / 12; let ax0 = cx + hr * cos(a); let ay0 = hy + hr * sin(a); if (k === 0) path.moveTo(ax0, ay0); else path.lineTo(ax0, ay0) }
            path.close(); fill.color = al(pal[q * 2], 0.62); c.drawPath(path, fill)
        }
        addL(cx - hr * cos(ro), hy - hr * sin(ro), cx + hr * cos(ro), hy + hr * sin(ro)); flushLines(c, (0xFFFFFFFF | 0), 0.9, u * 0.0038, 0)
        addL(cx - u * 0.042, hy, cx - u * 0.014, hy); addL(cx + u * 0.014, hy, cx + u * 0.042, hy); addL(cx - u * 0.014, hy, cx, hy + u * 0.014); addL(cx, hy + u * 0.014, cx + u * 0.014, hy)
        flushLines(c, (0xFFFF5FC8 | 0), 1, u * 0.0065, 0)
        // Tempo-Band
        let nb = Math.trunc((12 * min(1, vAt(pos) * fac / VMAX) + 0.5))
        for (let k = 0; k < nb; k += 1) { let bx = w * (0.730 + 0.0205 * k); addL(bx, h * 0.975, bx, h * (0.965 - 0.0028 * k)) }
        flushLines(c, (boostT > 0 ? TCOL[BOOST] : (tierT > 0 ? (0xFFFFF05A | 0) : pal[1])), 0.95, u * 0.0095, 0)
        if (shield) {
            path.rewind(); for (let q = 0; q <= 5; q += 1) { let an = q * PIF / 3; let hx = w * 0.930 + u * 0.025 * cos(an); let hy0 = h * 0.911 + u * 0.025 * sin(an); if (q === 0) path.moveTo(hx, hy0); else path.lineTo(hx, hy0) }
            path.close(); fill.color = al((0xFF9FF6FF | 0), 0.75); c.drawPath(path, fill)
        }
        // Sternserie links oben auf der Konsole: Anzahl, Wert des nächsten Sterns, Restzeit
        let sx = w * 0.062; let sy = h * 0.925; let r = u * (0.030 + ((streak >= 2 ? 0.010 * max(0, starT - 2.9) * 3 : 0))); path.rewind()
        for (let q = 0; q <= 7; q += 1) { let an = q * PIF / 4; let d = ((q & 1) === 0 ? r : r * 0.4); if (q === 0) path.moveTo(sx + d * cos(an), sy + d * sin(an)); else path.lineTo(sx + d * cos(an), sy + d * sin(an)) }
        path.close(); fill.color = al((0xFFFFE27A | 0), (streak >= 2 ? 1 : 0.25)); c.drawPath(path, fill)
        if (streak >= 2) {
            text.textAlign = "left"; text.textSize = u * 0.052; text.color = al((0xFFFFF3C0 | 0), min(1, 0.35 + starT))
            c.drawText(STREAK_TXT[min(40, streak)], sx + u * 0.042, sy + u * 0.018, text)
            text.textSize = u * 0.034; text.color = (0xFFFFA3DC | 0); c.drawText(PLUS_TXT[5 + min(idiv(streak, 5), 10)], sx + u * ((streak > 9 ? 0.146 : 0.114)), sy + u * 0.014, text)
            addL(sx - u * 0.028, sy + u * 0.040, sx + u * (-0.028 + 0.23 * min(1, starT / 3.2)), sy + u * 0.040); flushLines(c, (0xFFFFE27A | 0), 0.8, u * 0.005, 0)
        }
    }

    function drawHud(c, u, w, h) {
        drawCockpit(c, u, w, h)
        if (state === DYING) return
        let g = gate[side][((curRow + Math.trunc((vAt(pos) * 0.1))) & MSK)]
        let pul = 0.5 + 0.5 * sin(clock * 14)
        if (state !== FLIPPING && g > curRow) {
            let ty = h * 0.172; text.textAlign = "center"; text.textSize = u * 0.105
            text.color = al((0xFFFFF05A | 0), 0.65 + 0.35 * pul); c.drawText("FLIP!", cx, ty, text)
            let ya = ty - u * 0.038 - u * 0.014 * pul
            arrow(cx - u * 0.22, ya, u * 0.042); arrow(cx + u * 0.22, ya, u * 0.042)
            flushLines(c, (0xFFFFF05A | 0), 0.65 + 0.35 * pul, u * 0.008, 0.25)
        }
        // Bedienhinweise in der Einführung: Fingerpunkte an der richtigen Stelle
        if (pos < 70 && state !== FLIPPING && side === 0) {
            let a = 0.55 + 0.4 * pul; let hy = h * 0.62; let by = h * 0.938
            if ((pos >= 7 && pos <= 20.5) && lane > 1) {
                tapDot(c, u, w * 0.17, hy, a, pul)
                let r = u * 0.035; let hx = w * 0.17 - u * 0.125
                addL(hx + r, hy - r, hx, hy); addL(hx, hy, hx + r, hy + r); flushLines(c, (0xFFFFFFFF | 0), a, u * 0.008, 0.25)
            } else if ((pos >= 22 && pos <= 34) && state === GROUND) {      // Wisch nach oben
                let ph = min(1, (clock * 1.5) % 1.25); let yy = hy + u * 0.06 - u * 0.20 * ph
                arrow(w * 0.83, hy - u * 0.10, u * 0.10); flushLines(c, (0xFFFFFFFF | 0), a, u * 0.008, 0.25)
                tapDot(c, u, w * 0.83, yy, a, 0)
            }
            else if (g > curRow) {      // Tipp auf die Leiste, abwechselnd Doppeltipp mit zwei Fingern (zweimal aufblinken)
                let cyc = clock % 2.2; let ph = cyc % 1.1
                if (cyc < 1.1) tapDot(c, u, w * 0.80, by, a, pul)
                else { let on = ph < 0.14 || ph >= 0.26 && ph < 0.40; let ba = (on ? 1 : 0.22); let bp = (on ? 1 : 0); tapDot(c, u, w * 0.17, hy, ba, bp); tapDot(c, u, w * 0.83, hy, ba, bp) }
            }
        }
    }

    const game = {
        info: { id: 27, key: "skyflip", title: "Sky Flip", inspiredBy: "SkyRoads (1993)",
            howToDe: "Links/rechts tippen: Spur. Hoch wischen: Sprung. Leiste unten oder Doppeltipp mit zwei Fingern: umdrehen.",
            howToEn: "Tap left/right: change lane. Swipe up: jump. Bar below or two-finger double tap: flip." },
        theme: { bg: "#120b33", panel: "rgba(42,28,102,0.8)", text: "#ffffff", accent: "#ffa3dc", accent2: "#7fe8ff", font: "bold sans-serif" },
        portrait: true,
        song: {
        bpm: 122, bpmMax: 164, root: 50, scale: Scales.MAJOR, progression: [0, 4, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 5, 0, 0, 0, 5, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0],
        leadWave: Wave.PULSE25, bassWave: Wave.PULSE50, arpWave: Wave.PULSE12, drums: Drums.ROCK, bassStyle: BassStyle.ROOT8,
        swing: 0, echo: 0.25, vibrato: 0.4,
        tune: {
            lead: `
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . e5 f#5 |
                d5 . . b5 . . a5 . . . . . . . e5 f#5 |
                g5 . . e6 . . d6 . . . . . . . b5 a5 |
                g5 . . e5 . . c6 . . . b5 . a5 . . . |
                f#5 . . e5 . . d5 . . . . . . . e5 f#5 |
                d5 . . b5 . . a5 . . . . . . . e5 f#5 |
                g5 . . e6 . . d6 . . . . . . . d6 e6 |
                f6 . . d6 . . bb5 . . . c6 . d6 . . . |
                e6 . . d6 . . c6 . . . . . . . e5 f#5 |
                d5 . . b5 . . a5 . . . . . . . e5 f#5 |
                g5 . . e6 . . d6 . . . . . . . b5 a5 |
                g5 . . e5 . . c6 . . . b5 . a5 . . . |
                f#5 . . e5 . . d5 . . . . . . . e5 f#5 |
                d5 . . b5 . . a5 . . . . . . . e5 f#5 |
                g5 . . e6 . . d6 . . . . . . . d6 e6 |
                f6 . . d6 . . bb5 . . . c6 . d6 . . . |
                e6 . . d6 . . c6 . . . . . . . e5 f#5 |
                d5 . . . . . . . b5 . . . . . . . |
                a5 . . . . . . . g#5 . . . . . . . |
                g5 . . . . . . . e6 . . . . . . . |
                d6 . . . . . . . . . . . a5 . - . |
                d5 . . . . . . . b5 . . . . . . . |
                e6 . . . . . . . c#6 . . . b5 . . . |
                d6 . . . . . . . b5 . . . g5 . b5 . |
                a#5 . . . . . c#6 . . . . . f#6 . . . |
                b4 . . g#5 . . f#5 . . . . . . . g#5 a#5 |
                b5 . . c#6 . . d#6 . . . . . - . f#5 g#5 |
                e5 . . c#6 . . b5 . . . . . . . f#5 g#5 |
                a5 . . f#6 . . e6 . . . . . . . c#6 b5 |
                a5 . . f#5 . . d6 . . . c#6 . b5 . . . |
                g#5 . . f#5 . . e5 . . . . . . . f#5 g#5 |
                e5 . . c#6 . . b5 . . . . . . . f#5 g#5 |
                a5 . . f#6 . . e6 . . . . . . . e6 f#6 |
                g6 . . e6 . . c6 . . . d6 . e6 . . . |
                f#6 . . e6 . . d6 . . . . . . . e5 f#5
            `,
            harmony: `
                - . . . . . . . . . . . . . . . |
                - . . . . . . . c#5 . . . a4 . - . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . g5 . . f#5 . . . . . . . - . |
                d5 . . c6 . . b5 . . . . . . . - . |
                bb4 . . d5 . . f5 . . . g5 . f5 . . . |
                g4 . . . . . e5 . . . . . . . - . |
                - . . g5 . . f#5 . . . . . . . - . |
                d5 . . c6 . . b5 . . . . . . . - . |
                e5 . . c5 . . e5 . . . g5 . e5 . . . |
                d5 . . a4 . . f#4 . . . . . . . - . |
                - . . g5 . . f#5 . . . . . . . - . |
                d5 . . c6 . . b5 . . . . . . . - . |
                bb4 . . d5 . . f5 . . . g5 . f5 . . . |
                g4 . . . . . e5 . . . . . . . - . |
                f#4 . . . . . . . d5 . . . b4 . . . |
                e5 . . . . . . . b4 . . . . . c#5 . |
                e5 . . . . . . . c5 . . . g4 . . . |
                f#4 . . . a4 . . . d5 . . . f#5 . - . |
                f#4 . . . . . . . d5 . . . b4 . . . |
                g#4 . . . b4 . . . e5 . . . g#5 . . . |
                b4 . . . . . . . g4 . . . b4 . d5 . |
                f#5 . . . . . e5 . . . . . c#5 . . . |
                - . . e5 . . d#5 . . . . . . . - . |
                d#5 . . e5 . . f#5 . . . . . - . . . |
                - . . a5 . . g#5 . . . . . . . - . |
                e5 . . d6 . . c#6 . . . . . . . - . |
                f#5 . . d5 . . f#5 . . . a5 . f#5 . . . |
                e5 . . b4 . . g#4 . . . . . . . - . |
                - . . a5 . . g#5 . . . . . . . - . |
                e5 . . d6 . . c#6 . . . . . . . - . |
                c5 . . e5 . . g5 . . . a5 . g5 . . . |
                a4 . . . . . f#5 . . . . . . . - .
            `,
            counter: `
                - . . . . . . . . . . . . . . . |
                e6 . . c#6 . . a5 . . . . . . . - . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . f#6 . d6 . - . |
                - . . . . . . . . . b5 . g5 . - . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . a5 . f#5 . - . |
                - . . . . . . . . . f#6 . d6 . - . |
                - . . . . . . . . . b5 . g5 . - . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . g5 . e5 . - . |
                - . . . f#6 . . . - . . . d6 . . . |
                - . . . e6 . . . - . . . b5 . . . |
                - . . . c6 . . . - . . . g5 . . . |
                - . . . f#6 . . . - . . . d6 . . . |
                - . . . f#6 . . . - . . . d6 . . . |
                - . . . b5 . . . - . . . e6 . . . |
                - . . . g6 . . . - . . . d6 . g6 . |
                c#6 . f#6 . c#6 . e6 . a#5 . e6 . c#6 . a#5 . |
                b5 . . . b5 . . . b5 . . . b5 . - . |
                - . . . . . . . f#6 . . . - . . . |
                - . . . . . b5 . e6 . b5 . g#5 . b5 . |
                - . . . . . c#6 . e6 . c#6 . a5 . c#6 . |
                d6 . a5 . f#5 . a5 . d6 . a5 . f#5 . a5 . |
                - . . . . . b5 . e6 . b5 . g#5 . b5 . |
                - . . . . . b5 . e6 . b5 . g#5 . b5 . |
                - . . . . . c#6 . e6 . c#6 . a5 . c#6 . |
                e6 . c6 . g5 . c6 . e6 . c6 . g5 . c6 . |
                - . . . . . a5 . d6 . a5 . f#5 . - .
            `,
            counterWave: Wave.PULSE12,
            counterGain: 0.8,
            counterEcho: 0.5,
            bassLine: `
                d3 . . d3 . . d3 . . . . . . . d3 d3 |
                a3 . . a3 . . a3 . . . a3 . a3 . a3 a3 |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                g3 . g3 g3 g3 . g3 g3 g3 . g3 g3 g3 . d4 . |
                c3 . c3 c3 c3 . c3 c3 c3 . c3 c3 c3 . c4 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . a3 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                g3 . g3 g3 g3 . g3 g3 g3 . g3 g3 g3 . d4 . |
                bb3 . bb3 bb3 bb3 . bb3 bb3 bb3 . bb3 bb3 bb3 . f3 . |
                c4 . c4 c4 c4 . c4 c4 c4 . c4 c4 c3 . c3 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                g3 . g3 g3 g3 . g3 g3 g3 . g3 g3 g3 . d4 . |
                c3 . c3 c3 c3 . c3 c3 c3 . c3 c3 c3 . c4 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . a3 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                g3 . g3 g3 g3 . g3 g3 g3 . g3 g3 g3 . d4 . |
                bb3 . bb3 bb3 bb3 . bb3 bb3 bb3 . bb3 bb3 bb3 . f3 . |
                c4 . c4 c4 c4 . c4 c4 c4 . c4 c4 c3 . c3 . |
                b3 . . . . . f#4 . b3 . . . . . - . |
                e3 . . . . . b3 . e3 . . . . . - . |
                c4 . . . . . g3 . c4 . . . . . - . |
                d3 . . . . . a3 . d3 . . . a3 . d3 . |
                b3 . . . . . f#4 . b3 . . . . . - . |
                e3 . . . . . b3 . e3 . . . . . - . |
                g3 . . . . . d4 . g3 . . . . . - . |
                f#3 . . . f#3 . . . f#3 . f#3 . f#3 . f#3 . |
                b3 . b3 . b3 . b3 . b3 . b3 . b3 . b3 . |
                b3 . b3 . b3 . b3 . b3 b3 b3 b3 - . . . |
                e3 . e3 e3 e3 . e3 e3 e3 . e3 e3 e3 . e4 . |
                a3 . a3 a3 a3 . a3 a3 a3 . a3 a3 a3 . e4 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                e3 . e3 e3 e3 . e3 e3 e3 . e3 e3 e3 . b3 . |
                e3 . e3 e3 e3 . e3 e3 e3 . e3 e3 e3 . e4 . |
                a3 . a3 a3 a3 . a3 a3 a3 . a3 a3 a3 . e4 . |
                c4 . c4 c4 c4 . c4 c4 c4 . c4 c4 c4 . g3 . |
                d4 . d4 d4 d4 . d4 d4 d4 . d4 d4 d3 . d3 .
            `,
            chordShift: [0, 0, 0, 0, -2, 0, 0, 0, -4, -2, 0, 0, -2, 0, 0, 0, -4, -2, 0, 2, -2, 0, 0, 2, 0, 4, -3, -3, 2, 0, 0, 2, 2, 0, -2, 0],
            barLeadWave: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
            stabs: "x..x..x......... | x..x..x......... | ..........x.x... | ..........x.x... | " +
                "................ | ..........x.x... | x.........x.x... | x.........x.x... | " +
                "x.....x......... | x.........x.x... | x..x..x......... | x..x..x......... | " +
                "......x...x..... | x..x..x......... | x..x..x......... | x..x..x......... | " +
                "x.....x...x..... | x..x..x......... | ................ | ................ | " +
                "................ | ................ | ................ | ................ | " +
                "................ | x............... | x..x..x......... | x..x..x......... | " +
                "x..x..x......... | x..x..x......... | x.....x...x..... | x..x..x......... | " +
                "x..x..x......... | x..x..x......... | x..x..x...x.x... | x..x..x.........",
            kickBars: "................ | ..........x..... | x...x...x...x... | x...x...x...x... | " +
                "x...x...x...x... | x...x...x...x.x. | x...x...x...x... | x...x...x...x... | " +
                "x...x...x...x... | x...x...x....... | x..x..x.x...x... | x..x..x.x...x... | " +
                "x...x...x...x... | x..x..x.x...x.x. | x..x..x.x...x... | x..x..x.x...x... | " +
                "x...x...x...x... | x..x..x......... | x.........x..... | x.........x..... | " +
                "x.........x..... | x.........x..... | x.....x...x..... | x.....x...x..... | " +
                "x.....x...x..... | x.......x....... | x...x...x...x... | x...x...x.x..... | " +
                "x..x..x.x...x... | x..x..x.x...x... | x...x...x...x... | x..x..x.x...x... | " +
                "x..x..x.x...x... | x..x..x.x...x... | x...x...x...x... | x..x..x.........",
            snareBars: "................ | ....x.......x.xx | ....x.......x... | ....x.......x... | " +
                "....x.......x... | ....x.......x..x | ....x.......x... | ....x.......x... | " +
                "....x.......x... | ....x.....x.x.xx | ....x.......x... | ....x..x....x... | " +
                "....x.......x... | ....x.......x.xx | ....x.......x... | ....x..x....x... | " +
                "....x.......x... | ....x.......x... | ........x....... | ........x....... | " +
                "........x....... | ........x.....x. | ........x....... | ........x....... | " +
                "........x....... | ........x...x.x. | ....x.......x... | ....x...x....... | " +
                "....x.......x... | ....x..x....x... | ....x.......x... | ....x.......x.xx | " +
                "....x.......x... | ....x..x....x... | ....x.......x... | ....x.......x...",
            hatBars: "................ | x...x...x...x... | x.xxx.xxx.xxx.xx | x.xxx.xxx.xxx.xx | " +
                "x.xxx.xxx.xxx.xx | x.xxx.xxx.xxx.o. | x.xxx.xxx.xxx.xx | x.xxx.xxx.xxx.xx | " +
                "x.xxx.xxx.xxx.xx | x.xxx.xxx....... | x.xxo.xxx.xxo.xx | x.xxo.xxx.xxo.xx | " +
                "x.xxo.xxx.xxo.xx | x.xxo.xxx.xxo... | x.xxo.xxx.xxo.xx | x.xxo.xxx.xxo.xx | " +
                "x.xxo.xxx.xxo.xx | x.xxo.xxx....... | ..x...x...x...o. | ..x...x...x...o. | " +
                "..x...x...x...o. | ..x...x...x..... | x.x.x.x.x.x.x.o. | x.x.x.x.x.x.x.o. | " +
                "x.x.x.x.x.x.x.o. | x.x.x.x.x.x.x.x. | x.x.x.x.x.x.x.x. | x.x.x.x.xxxx.... | " +
                "xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxx.. | " +
                "xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxox....",
            percBars: "3..3..3.....21.. | 3..3..3.....21.. | c............... | ................ | " +
                "................ | ................ | ................ | ................ | " +
                "c............... | ..........1.2... | c............... | ................ | " +
                "................ | ................ | ................ | ................ | " +
                "c............... | ........1.1.23.. | c............... | ................ | " +
                "................ | ............3... | ................ | ................ | " +
                "................ | ..........3.3... | ..3...3...3..... | ..........1223.. | " +
                "c............... | ................ | ................ | ................ | " +
                "c............... | ................ | c............... | ........2.2.3...",
            harmonyWave: Wave.TRI,
            harmonyAlways: true,
            noArp: false,
            autoFill: false,
            bassGain: 0.42,
            leadGain: 1.15,
            sparkle: true,
            drumGain: 0.85,
            kickHz: 115,
            loopStart: 10
        }
    },
        sfx: [
      { wave: Wave.TRI, f0: 520, f1: 760, dur: 0.05, vol: 0.10 },
      { wave: Wave.PULSE25, f0: 330, f1: 820, dur: 0.16, vol: 0.17 },
      { wave: Wave.TRI, f0: 240, f1: 110, dur: 0.08, vol: 0.20, noise: 0.15 },
      { wave: Wave.PULSE25, f0: 1175, f1: 1175, dur: 0.12, vol: 0.14, arp: [0, 7] },
      { wave: Wave.SAW, f0: 220, f1: 1100, dur: 0.34, vol: 0.18, noise: 0.2 },
      { wave: Wave.SINE, f0: 294, f1: 294, dur: 0.60, vol: 0.34, noise: 0.22, vibrato: 0.3, arp: [0, 3, 6, 9, 12, 15, 18, 21, 24, 22, 19, 16, 12, 9, 7] },
      { wave: Wave.TRI, f0: 587, f1: 587, dur: 0.40, vol: 0.26, arp: [0, 5, 9, 12, 17] },
      { wave: Wave.PULSE50, f0: 784, f1: 784, dur: 0.26, vol: 0.17, arp: [0, 12, 0, 12] },
      { wave: Wave.NOISE, f0: 5200, f1: 260, dur: 0.65, vol: 0.42, crush: 0.4 },
      { wave: Wave.TRI, f0: 900, f1: 90, dur: 0.62, vol: 0.28, vibrato: 0.5 },
      { wave: Wave.PULSE50, f0: 190, f1: 120, dur: 0.11, vol: 0.17, crush: 0.4 },
      { wave: Wave.TRI, f0: 784, f1: 784, dur: 0.22, vol: 0.13, arp: [0, 7, 14] },
      { wave: Wave.PULSE25, f0: 1319, f1: 1319, dur: 0.12, vol: 0.14, arp: [0, 7] },
      { wave: Wave.PULSE25, f0: 1480, f1: 1480, dur: 0.12, vol: 0.14, arp: [0, 7] },
      { wave: Wave.PULSE25, f0: 1760, f1: 1760, dur: 0.12, vol: 0.13, arp: [0, 7] },
      { wave: Wave.PULSE25, f0: 1976, f1: 1976, dur: 0.12, vol: 0.13, arp: [0, 7] },
      { wave: Wave.PULSE25, f0: 2349, f1: 2349, dur: 0.12, vol: 0.12, arp: [0, 7] },
      { wave: Wave.PULSE25, f0: 2637, f1: 2637, dur: 0.14, vol: 0.12, arp: [0, 7, 12] },
      { wave: Wave.PULSE25, f0: 2637, f1: 2637, dur: 0.16, vol: 0.12, arp: [0, 5, 12] },
      { wave: Wave.TRI, f0: 988, f1: 1976, dur: 0.14, vol: 0.24, noise: 0.12 },
      { wave: Wave.SAW, f0: 294, f1: 294, dur: 0.42, vol: 0.17, arp: [0, 7, 12, 16, 19, 24] }
        ],
        get host() { return host; }, set host(h) { host = h; },
        reset, update, render, touchDown, touchMove, touchUp, intensity,
        debug() { return { obj, streak, ahead: AHEAD, view, lod, glowQ, cr, generateTo, RH, PADF, tile, tun, hgt, shield, pos, x, y, flDur, flipP, side, state, lane, camA, deathCause, flipDir, pth, jmp, gate, MSK, vAt, tileAt, objAt, tunAt, hgtAt, autAt, sec, jumpLen }; }
    };
    Arcade.register(game);
})();
