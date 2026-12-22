"use strict";
// Sky Flip – Übertragung von games/SkyFlip.kt (gleiche Regeln, Zahlen und Grafik).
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
        drawLines(a, off, n, p) { const x = this.x; x.beginPath(); for (let i = off; i < off + n; i += 4) { x.moveTo(a[i], a[i + 1]); x.lineTo(a[i + 2], a[i + 3]); } this.strokeOf(p); x.stroke(); },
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

    const NN = 512;
    const tile = [new Int8Array(NN * 5), new Int8Array(NN * 5)], obj = [new Int8Array(NN * 5), new Int8Array(NN * 5)], tun = [new Int8Array(NN * 5), new Int8Array(NN * 5)], hgt = [new Int8Array(NN * 5), new Int8Array(NN * 5)];
    const aut = new Int32Array(NN), sec = new Int32Array(NN);
    const pth = [new Int8Array(NN), new Int8Array(NN)], jmp = [new Int8Array(NN), new Int8Array(NN)], gate = [new Int32Array(NN), new Int32Array(NN)];
    const cr = new Int32Array(2), ln = new Int32Array(2);
    let gateSide = 0, rich = 1, nextShieldRow = 0;

        const N = 512; const MSK = N - 1; const LANES = 5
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
        const RH = 3.2            // Abstand Boden–Decke
        const BH = 0.42           // Blockhöhe
        const T_LANE = 0.11       // Dauer Spurwechsel
        const T_FLIP = 0.60       // Dauer Umkehr
        const T_UNDO = 0.24       // so lange nimmt ein Wisch/zweiter Finger den Spurwechsel des Aufsetzens zurück
        const T_GRACE = 0.18      // Schonfrist nach einem Tipp, bis Feuer in der neuen Spur zählt
        const T_BOOST = 0.75; const T_STICK = 0.55
        const AHEAD = 30           // sichtbare Reihen voraus
        const BEHIND = 3
        const DIST = 5            // Abstand Kamera–Schiff
        const NEAR = 1.7
        const BANDS = 6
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
        let end = e + Math.trunc(ceil(v * T_FLIP * 1.25)) + 1 + rr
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
        let end = e0 + (k - 1) * per + Math.trunc(ceil(v * 1.05)) + reactRows(s0)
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
    let flY0 = 0
    let fac = 1; let boostT = 0; let stickT = 0
    let coyote = 0; let fallT = 0; let burn = false
    let jumpBuf = 0; let flipBuf = 0; let slipDir = 0; let slipT = 0
    let ghost = 0
    let dieT = 0; let over = false; let exploded = false
    let starT = 0
    let warnGate = 0; let warnStep = 0
    let camX = 0; let camA = 0; let bank = 0; let squash = 0; let flash = 0
    // Eingabe je Finger: aufgesetzt, verbraucht, Startpunkt, letzter Punkt, Zeit, Spur davor
    let NP = 12
    let pOn = new Uint8Array(NP); let pUsed = new Uint8Array(NP); let pTap = new Uint8Array(NP)
    let pX = new Float64Array(NP); let pY = new Float64Array(NP); let pLX = new Float64Array(NP); let pLY = new Float64Array(NP); let pT = new Float64Array(NP)
    let pLane = new Int32Array(NP)
    let g1 = -1; let g2 = -1        // Finger der Zwei-Finger-Geste (g1 = beim Aufsetzen links)
    let laneT = -9; let laneSrc = 2

    function reset() {
        let u = host.u
        cx = host.w * 0.5; cy = host.h * 0.5; foc = u * 0.22 * DIST
        pos = 0; side = 0; state = GROUND; x = 2; y = 0; lane = 2; flipP = 0; flipDir = 1; shield = true; streak = 0; deathCause = 0
        clock = 0; lcFrom = 2; lcT = 1; curLane = 2; curRow = 0; fac = 1; boostT = 0; stickT = 0; coyote = 0; fallT = 0; burn = false
        jumpBuf = 0; flipBuf = 0; slipDir = 0; slipT = 0; ghost = 0; dieT = 0; over = false; exploded = false; starT = 0; warnGate = 0; warnStep = 0
        camX = 0; camA = 0; bank = 0; squash = 0; flash = 0
        pOn.fill(false); g1 = -1; g2 = -1; laneT = -9; laneSrc = 2
        gateSide = 0; rich = 1; his0 = 0; his1 = 0; his2 = 0; aut.fill(0); sec.fill(0); nextShieldRow = 380; palI = 0; palT = 1; secN = 0; camLift = 0
        intro(); generateTo(AHEAD + 60)
        for (let i = 0; i < NST; i += 1) {
            let a = host.rnd.nextFloat() * 2 * PIF; let d = sqrt(host.rnd.nextFloat()) * host.w * 0.60 + u * 0.02
            stX[i] = cos(a) * d; stY[i] = sin(a) * d
        }
        for (let i = 0; i < NSL; i += 1) {
            slX[i] = (((i & 1) === 0 ? -1 : 1)) * (3.4 + host.rnd.nextFloat() * 5)
            slY[i] = host.rnd.nextFloat() * RH; slZ[i] = host.rnd.nextFloat() * 34
        }
        glow.shader = radial(cx, cy, host.w * 0.60, [0x00090518, 0x55090518, (0xE6090518 | 0)], [0, 0.38, 1])
        for (let i = 0; i < NPAL; i += 1) halos[i] = radial(cx, cy, u * 0.72, [al(PAL[i][4], 0.62), al(PAL[i][4], 0.24), al(PAL[i][4], 0)], [0.15, 0.45, 1])
    }

    function intensity() { return clamp(progAt(pos), 0, 1); }

    // ----- Eingabe -----
    // Ein Tipp wechselt die Spur sofort beim Aufsetzen. Entpuppt er sich als Wisch oder setzt ein zweiter
    // Finger auf, gleitet das Schiff weich zurück; Feuer und Kanten zählen in dieser kurzen Zeit noch nicht.

    // Tippen nach links auf dem Bildschirm ist bei gedrehter Ansicht rechts in der Welt. 
    function screenDir(d) { return (cos(camA) >= 0 ? d : -d); }

    function setLane(l) { if (l !== lane || lcT < T_LANE) { lane = l; lcFrom = x; lcT = 0 } }

    function tapLaneChange(d) {
        if (state === DYING) return false
        if (state === GROUND && ghost <= 0 && y < 0.1 && tileAt(side, curRow, curLane) === SLIP) { slipDir = d; slipT = 0.3; return true }
        let t = lane + d
        if (t < 0 || t >= LANES) { bank += d * 0.3; return false }
        laneSrc = lane; laneT = clock
        setLane(t); host.sfx(0)
        return true
    }

    // Spurwechsel des Aufsetzens zurücknehmen, falls er noch frisch ist. 
    function undoTap(i) {
        if (pTap[i] && clock - pT[i] < T_UNDO && state !== DYING) { setLane(pLane[i]); burn = false; slipDir = 0; laneT = -9 }
        pTap[i] = false
    }

    function touchDown(id, x, y) {
        let i = clamp(id, 0, NP - 1)
        let o = -1
        for (let k = 0; k < NP; k += 1) if (k !== i && pOn[k]) o = k
        pOn[i] = true; pUsed[i] = false; pTap[i] = false; pX[i] = x; pY[i] = y; pLX[i] = x; pLY[i] = y; pT[i] = clock; pLane[i] = lane
        if (o >= 0) {
            // Zweiter Finger: ab jetzt Zwei-Finger-Geste, beide lösen weder Sprung noch Spurwechsel aus
            undoTap(o); pUsed[i] = true; pUsed[o] = true; jumpBuf = 0
            if (clock - pT[o] > 0.25) { pX[o] = pLX[o]; pY[o] = pLY[o] }
            if (pX[o] <= x) { g1 = o; g2 = i } else { g1 = i; g2 = o }
            return
        }
        pTap[i] = tapLaneChange(screenDir((x < host.w * 0.5 ? -1 : 1)))
    }

    function touchMove(id, x, y) {
        let i = clamp(id, 0, NP - 1)
        if (!pOn[i]) return
        pLX[i] = x; pLY[i] = y
        let u = host.u
        if (g1 >= 0) {
            let a = pLY[g1] - pY[g1]; let b = pLY[g2] - pY[g2]; let m = u * 0.05
            if ((a < -m && b > m || a > m && b < -m) && abs(a) > abs(pLX[g1] - pX[g1]) && abs(b) > abs(pLX[g2] - pX[g2])) {
                g1 = -1; g2 = -1                              // höchstens eine Umkehr je Geste
                requestFlip((a < 0 ? 1 : -1))          // linker Finger nach oben = im Uhrzeigersinn
            }
            return
        }
        if (pUsed[i]) return
        if (y > pY[i]) { pY[i] = y; pX[i] = x }
        let up = pY[i] - y
        if (up < u * 0.06 || up < abs(x - pX[i]) * 1.2) return
        pUsed[i] = true; undoTap(i)
        jumpBuf = 0.18; tryJump()
    }

    function touchUp(id, x, y) {
        let i = clamp(id, 0, NP - 1)
        if (pOn[i] && (i === g1 || i === g2)) { touchMove(id, x, y); g1 = -1; g2 = -1 }
        pOn[i] = false
    }

    function requestFlip(dir) {
        if (state === FLIPPING) { if (flipP > 0.7) { flipBuf = 0.2; bufDir = dir }; return }
        if (!startFlip(dir)) { host.sfx(10); flipBuf = 0.25; bufDir = dir }
    }
    let bufDir = 1

    function startAir(len, hgt, base) { jZ = pos; jL = len; jH = hgt; jB = base; state = AIR; coyote = 0; fallT = 0 }

    function tryJump() {
        if (jumpBuf <= 0) return
        let late = state === FALL && y > -0.3 && clock - laneT < T_UNDO + 0.05
        if (state !== GROUND && !late) return
        if (y < BH - 0.05 && tunAt(side, curRow, curLane)) { jumpBuf = 0; host.sfx(10); return }
        jumpBuf = 0; startAir(jumpLen(pos), 1.0, max(0, y)); host.sfx(1)
    }

    function startFlip(dir) {
        if (state === FLIPPING || state === DYING) return false
        if (state !== AIR && tunAt(side, curRow, curLane)) return false
        flY0 = y; flipP = 0; flipDir = dir; state = FLIPPING; coyote = 0; fallT = 0; jumpBuf = 0; flipBuf = 0; flash = 1; burn = false
        host.sfx(5)
        let g = gate[side][(curRow & MSK)]
        if (g > curRow) {
            if ((g - pos) / vAt(pos) < 0.35) { host.addScore(25); popup("CLOSE! +25", (0xFFFFF05A | 0)) } else host.addScore(10)
        }
        return true
    }

    // Höhenverlauf der Umkehr (0..1): zügig zur Mitte, dort langsamer, dann auf die andere Fahrbahn. 
    function flipCurve(p) {
        let pm = 0.44; let vm = 0.62; let ve = 1.5
        if (p < pm) { let t = p / pm; let t2 = t * t; let t3 = t2 * t; return (-2 * t3 + 3 * t2) * 0.5 + (t3 - t2) * vm * pm }
        let h = 1 - pm; let t = min(1, (p - pm) / h); let t2 = t * t; let t3 = t2 * t
        return (2 * t3 - 3 * t2 + 1) * 0.5 + (t3 - 2 * t2 + t) * vm * h + (-2 * t3 + 3 * t2) + (t3 - t2) * ve * h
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
        clock += dt; palT = min(1, palT + dt / 1.5)
        generateTo(Math.trunc(pos) + AHEAD + 40)
        flash = max(0, flash - dt * 1.6); squash = max(0, squash - dt * 5)
        if (boostT > 0) boostT -= dt
        if (stickT > 0) stickT -= dt
        if (starT > 0) { starT -= dt; if (starT <= 0) streak = 0 }
        if (jumpBuf > 0) jumpBuf -= dt
        if (state === DYING) { updateDying(dt); updateCamera(dt); return }
        if (flipBuf > 0) { flipBuf -= dt; if (state !== FLIPPING) startFlip(bufDir) }

        let want = (boostT > 0 ? 1.25 : (stickT > 0 ? 0.72 : 1))
        fac += (want - fac) * min(1, dt * 9)
        pos += vAt(pos) * fac * dt

        // Seitwärts
        if (slipT > 0) { slipT -= dt; if (slipT <= 0) slipDir = 0 }
        if (slipDir !== 0 && !(state === GROUND && tileAt(side, curRow, curLane) === SLIP)) { let d = slipDir; slipDir = 0; tapLaneChange(d) }
        let ox = x
        if (lcT < T_LANE) { lcT += dt; let t = min(1, lcT / T_LANE); x = lcFrom + (lane - lcFrom) * t * (2 - t) } else x = lane
        bank += ((x - ox) / max(dt, 0.001) * 0.085 - bank) * min(1, dt * 16)
        let nl = clamp(Math.round(x), 0, LANES - 1); let nr = Math.trunc(floor(pos))

        // Seitliches Anstoßen an Blöcken und Röhren: zurück in die alte Spur
        if (nl !== curLane && state !== FLIPPING && ghost <= 0) {
            if ((hgtAt(side, curRow, nl) > 0 && y < surf(side, curRow, nl) - 0.12) || (y < 0.6 && (tunAt(side, curRow, nl) || tunAt(side, curRow, curLane)))) {
                x = curLane + ((nl > curLane ? 0.45 : -0.45)); setLane(curLane); host.sfx(10)
            } else curLane = nl
        } else curLane = nl

        if (nr !== curRow) {
            curRow = nr
            host.addScore(1)
            if (autAt(nr) && state !== FLIPPING && state !== DYING) startFlip(((nr & 1) === 0 ? 1 : -1))
            let sc = sec[(nr & MSK)]
            if ((sc >> 4) === nr && nr > 0) { host.sfx(11); secN++; if (secN % 2 === 0) { palI++; palT = 0 } }
            // Frontalaufprall
            if (state !== FLIPPING && ghost <= 0 && hgtAt(side, nr, curLane) > 0 && y < surf(side, nr, curLane) - 0.16) {
                let src = laneSrc
                if (clock - laneT < T_UNDO && src !== curLane && abs(src - x) < 1.2 && y > surf(side, nr, src) - 0.16 && tileAt(side, nr, src) !== VOID) {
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
        flipP += dt / T_FLIP
        if (flipP >= 1) {
            side = 1 - side; flipP = 0; burn = false
            y = surf(side, curRow, curLane)
            if (supported()) land(y); else { state = FALL; fallT = 0; y = 0 }
            return
        }
        let top = RH - surf(1 - side, curRow, curLane)
        y = min(top, flY0 + (RH - flY0) * flipCurve(flipP))
    }

    function land(h) { y = h; state = GROUND; coyote = 0; squash = 1; host.sfx(2) }

    function onGround() {
        if (ghost > 0 || y > 0.1) { burn = false; return }
        let t = tileAt(side, curRow, curLane); let fr = pos - curRow
        if (t === FIRE) { if (fr > 0.12 && fr < 0.92) burn = true }
        else if (t === BOOST) { if (boostT < T_BOOST - 0.25) {
                boostT = T_BOOST; stickT = 0; host.sfx(4); host.addScore(10); popup("+10", TCOL[BOOST])
            } }
        else if (t === STICK) { if (stickT <= 0) host.sfx(10); stickT = T_STICK; boostT = 0 }
        else if (t === PAD) { startAir(jumpLen(pos) * PADF, 1.45, 0); burn = false; host.sfx(1); return }
        // Wer gerade erst auf die brennende Spur getippt hat, kann noch Wisch oder Zwei-Finger-Geste vollenden
        if (burn && clock - laneT >= T_GRACE) { burn = false; die(2) }
    }

    function pickups() {
        let s; let h
        if (state === FLIPPING && y > RH * 0.5) { s = 1 - side; h = RH - y } else { s = side; h = y - surf(side, curRow, curLane) }
        let i = ix(curRow, curLane)
        let o = Math.trunc(obj[s][i])
        // Sterne in der Mitte zwischen den Straßen: nur im Umkehr-Flug
        if (state === FLIPPING && y > 0.9 && y < RH - 0.9) {
            let m0 = ix(curRow, curLane); let ms = (Math.trunc(obj[side][m0]) === O_STARMID ? side : 1 - side)
            if (Math.trunc(obj[ms][m0]) === O_STARMID) { obj[ms][m0] = 0; host.addScore(15); streak++; starT = 3.2; host.sfx(3) }
            return
        }
        if (o === O_STARMID) o = O_NONE
        if (o === O_STAR && h < 0.8 || o === O_STARHI && h > 0.2 && h < 1.7) {
            obj[s][i] = 0
            streak++; starT = 3.2
            host.addScore(5 + min(idiv(streak, 5), 10)); host.sfx(3)
            if (streak % 10 === 0 && (streak <= 50 || streak % 50 === 0)) { host.addScore(50); popup(`STAR x${streak}  +50`, (0xFFFFE9A0 | 0)) }
        } else if (o === O_SHIELD && h < 1.2) {
            obj[s][i] = 0; shield = true; host.sfx(6); popup("SHIELD", (0xFF9FF6FF | 0))
        }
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
            host.sfx(6); popup("SAVED!", (0xFF9FF6FF | 0)); host.shake(0.25)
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
        camX += ((x - 2) * 0.42 - camX) * min(1, dt * 7)
        let lift = (state === FLIPPING ? 0 : surf(side, curRow, curLane) * ((side === 0 ? 0.6 : -0.6)))
        camLift += (lift - camLift) * min(1, dt * 6)
        let base = (side === 0 ? 0 : PIF)
        camA = base + (state === FLIPPING ? flipDir * PIF * smooth(0.42, 0.98, flipP) : 0)
    }

    // ------------------------------------------------------------------
    // Darstellung
    // ------------------------------------------------------------------
    let cx = 0; let cy = 0; let foc = 1; let camY = RH * 0.5
    let outX = 0; let outY = 0
    let NST = 96; let stX = new Float64Array(NST); let stY = new Float64Array(NST); let stBuf = new Float64Array(NST * 2)
    let NSL = 18; let slX = new Float64Array(NSL); let slY = new Float64Array(NSL); let slZ = new Float64Array(NSL)
    let dbX = new Float64Array(NEDGE); let dbY = new Float64Array(NEDGE); let dbR = new Float64Array(NEDGE)
    let lb = new Float64Array(16384); let lbN = 0
    let pal = new Int32Array(6)
    let vx = new Float64Array(NV); let vy = new Float64Array(NV)
    let pulse = 0
    let camLift = 0       // Kamera steigt auf Blöcken etwas mit
    let palI = 0; let palT = 1; let secN = 0
    let fillN = 0

        function px(xw, z) { return cx + (xw - camX) * foc / z; }
    function py(yw, z) { return cy - (yw - camY) * foc / z; }
    function wy(s, h) { return (s === 0 ? h : RH - h); }

    function addL(x1, y1, x2, y2) {
        if (lbN + 4 > lb.length) return
        lb[lbN] = x1; lb[lbN + 1] = y1; lb[lbN + 2] = x2; lb[lbN + 3] = y2; lbN += 4
    }
    // Leuchtlinien: breit und zart, darüber schmal und hell. 
    function flushLines(c, col, a, wd, glowA) {
        if (lbN === 0) return
        if (glowA > 0.01) { line.color = al(col, a * glowA); line.strokeWidth = wd * 3.6; c.drawLines(lb, 0, lbN, line) }
        line.color = al(col, a); line.strokeWidth = wd; c.drawLines(lb, 0, lbN, line)
        lbN = 0
    }
    function popup(t, col) { shipScreen(); host.popup(outX, outY - host.u * 0.14, t, css(col)) }
    // Schiffsposition auf dem Bildschirm inklusive Ansichtsdrehung nach outX/outY. 
    function shipScreen() {
        let sx = px(x - 2, DIST) - cx; let sy = py(wy(side, y + 0.12), DIST) - cy
        let c = cos(camA); let s = sin(camA)
        outX = cx + sx * c - sy * s; outY = cy + sx * s + sy * c
    }

    function render(ctx) {
        c.x = ctx
        let u = host.u; let w = host.w; let h = host.h
        let fb = host.beat; let bf = fb - floor(fb); pulse = (1 - bf) * (1 - bf)
        let pi = palI + NPAL - 1; let pt = min(1, palT)      // Farbwelt wechselt an Abschnittsgrenzen
        for (let i = 0; i <= 5; i += 1) pal[i] = mix(PAL[pi % NPAL][i], PAL[(pi + 1) % NPAL][i], pt)
        camY = RH * 0.5 + 0.12 * cos(camA) + camLift

        // Hintergrund (rotationssymmetrisch, dreht nicht mit): Farbton, Horizontglut, Abdunklung zum Rand
        c.drawColor(pal[5])
        halo.shader = halos[pi % NPAL]; halo.alpha = Math.trunc(((170 + 60 * pulse) * (1 - pt))); if (pt < 1) c.drawCircle(cx, cy, u * 0.72, halo)
        if (pt > 0) { halo.shader = halos[(pi + 1) % NPAL]; halo.alpha = Math.trunc(((170 + 60 * pulse) * pt)); c.drawCircle(cx, cy, u * 0.72, halo) }
        c.drawRect(0, 0, w, h, glow)

        c.save(); c.rotate(camA * 180 / PIF, cx, cy)
        drawSky(c, u)
        drawTiles(c, u)
        drawObjects(c, u)
        c.restore()

        if (flash > 0 && state === FLIPPING) c.drawColor(al(0xFFFFFF, 0.10 * flash))
        drawHud(c, u, w, h)
    }

    function drawSky(c, u) {
        // Sterne: drei Helligkeiten
        for (let k = 0; k <= 2; k += 1) {
            let n = 0
            for (let i = k; i < NST; i += 3) { stBuf[n] = cx + stX[i]; stBuf[n + 1] = cy + stY[i]; n += 2 }
            line.color = al(0xFFFFFF, 0.28 + 0.17 * k + 0.12 * sin(clock * (0.8 + k * 0.5) + k)); line.strokeWidth = u * (0.0028 + 0.0012 * k)
            c.drawPoints(stBuf, 0, n, line)
        }
        // Pastellsonne mit symmetrischen Streifen
        let r = u * (0.150 + 0.004 * pulse)
        fill.color = al(pal[4], 0.10); c.drawCircle(cx, cy, r * 1.35, fill)
        fill.color = al(pal[4], 0.62); c.drawCircle(cx, cy, r, fill)
        line.color = mix((0xFF090518 | 0), pal[5], 0.9)
        for (let k = 0; k <= 3; k += 1) {
            let dy = r * (0.16 + 0.23 * k); let hw = sqrt(max(0, r * r - dy * dy)) - u * 0.008
            line.strokeWidth = u * (0.016 - 0.0030 * k)
            c.drawLine(cx - hw, cy - dy, cx + hw, cy - dy, line); c.drawLine(cx - hw, cy + dy, cx + hw, cy + dy, line)
        }
        line.color = al(pal[4], 0.95); line.strokeWidth = u * 0.0035; c.drawCircle(cx, cy, r, line)
        // Geschwindigkeitslinien
        let q = progAt(pos); let len = 0.5 + 3.2 * q + ((boostT > 0 ? 2 : 0))
        for (let i = 0; i < NSL; i += 1) {
            let z = (slZ[i] - pos) % 34; if (z < 0) z += 34
            let z1 = z + 1.6; let z2 = z1 + len
            addL(px(slX[i], z1), py(slY[i], z1), px(slX[i], z2), py(slY[i], z2))
        }
        flushLines(c, 0xFFFFFF, 0.10 + 0.28 * q + ((boostT > 0 ? 0.15 : 0)), u * 0.0025, 0)
    }

    // ----- Kacheln -----
    let tS = 0; let tX = 0; let tZ = 0; let tY = 0
    function sl(u1, v1, u2, v2) {
        let z1 = max(NEAR, tZ + v1); let z2 = max(NEAR, tZ + v2)
        addL(px(tX + u1, z1), py(tY, z1), px(tX + u2, z2), py(tY, z2))
    }
    // Senkrechte Figur in Kachelmitte: Linie mit Höhe über der Fahrbahn. 
    function up(u1, h1, u2, h2) {
        let z = max(NEAR, tZ + 0.5)
        addL(px(tX + u1, z), py(wy(tS, h1), z), px(tX + u2, z), py(wy(tS, h2), z))
    }
    function quad(x1, y1, x2, y2, x3, y3, x4, y4) {
        path.moveTo(x1, y1); path.lineTo(x2, y2); path.lineTo(x3, y3); path.lineTo(x4, y4); path.close(); fillN++
    }

    function addTile(s, r, l, t, far) {
        tS = s; tX = l - 2.5; tZ = DIST + r - pos; tY = wy(s, 0)
        let g = 0.035; let z1 = max(NEAR, tZ + g); let z2 = max(NEAR, tZ + 1 - g); if (z2 <= z1) return
        let xa = tX + g; let xb = tX + 1 - g
        let ax = px(xa, z1); let bx = px(xb, z1); let ex = px(xb, z2); let dx = px(xa, z2); let y1 = py(tY, z1); let y2 = py(tY, z2)
        quad(ax, y1, bx, y1, ex, y2, dx, y2)
        // In der Ferne gemeinsame Kanten nur einmal zeichnen
        addL(ax, y1, bx, y1); addL(dx, y2, ax, y1)
        if (!far || tileAt(s, r, l + 1) === VOID) addL(bx, y1, ex, y2)
        if (!far || tileAt(s, r + 1, l) === VOID) addL(ex, y2, dx, y2)
        if (z1 > NEAR && tileAt(s, r - 1, l) === VOID) {       // sichtbare Stirnkante
            let yb = py(wy(s, -0.13), z1); quad(ax, y1, bx, y1, bx, yb, ax, yb); addL(ax, yb, bx, yb); addL(ax, y1, ax, yb); addL(bx, y1, bx, yb)
        }
        if (t === BOOST) { sl(0.25, 0.12, 0.5, 0.45); sl(0.5, 0.45, 0.75, 0.12); sl(0.25, 0.50, 0.5, 0.85); sl(0.5, 0.85, 0.75, 0.50) }
        else if (t === STICK) { sl(0.18, 0.3, 0.34, 0.7); sl(0.34, 0.7, 0.5, 0.3); sl(0.5, 0.3, 0.66, 0.7); sl(0.66, 0.7, 0.82, 0.3) }
        else if (t === SLIP) { sl(0.05, 0.4, 0.35, 0.95); sl(0.2, 0.05, 0.65, 0.95); sl(0.5, 0.05, 0.92, 0.9); sl(0.78, 0.05, 0.95, 0.4) }
        else if (t === FIRE) {
                let f = 0.30 + 0.10 * sin(clock * 17 + r * 1.9 + l * 2.7); let f2 = 0.30 + 0.10 * sin(clock * 21 + r + l * 1.3)
                up(0.14, 0, 0.28, f2 * 0.8); up(0.28, f2 * 0.8, 0.38, 0.08); up(0.38, 0.08, 0.52, f * 1.35)
                up(0.52, f * 1.35, 0.64, 0.08); up(0.64, 0.08, 0.75, f2); up(0.75, f2, 0.86, 0)
            }
        else if (t === PAD) {
                for (let k = 0; k <= 2; k += 1) { let hh = 0.07 + 0.12 * k; up(0.3, hh, 0.7, hh + 0.06); if (k < 2) up(0.7, hh + 0.06, 0.3, hh + 0.12) }
                up(0.5, 0.42, 0.5, 0.78); up(0.32, 0.6, 0.5, 0.78); up(0.68, 0.6, 0.5, 0.78)
            }
        else if (t === AUTO) { sl(0.3, 0.15, 0.3, 0.85); sl(0.15, 0.6, 0.3, 0.85); sl(0.45, 0.6, 0.3, 0.85); sl(0.7, 0.85, 0.7, 0.15); sl(0.55, 0.4, 0.7, 0.15); sl(0.85, 0.4, 0.7, 0.15) }
        else if (t === FLIP) {
                sl(0.5, 0.05, 0.85, 0.5); sl(0.85, 0.5, 0.5, 0.95); sl(0.5, 0.95, 0.15, 0.5); sl(0.15, 0.5, 0.5, 0.05)
                if (r % 4 === 0 && ((l & 1)) === 0) {   // aufrechter Pfeil zur anderen Seite, steigt im Lauflicht
                    let m = 0.12 * ((clock * 2.2 + r * 0.11) % 1)
                    up(0.5, 0.12 + m, 0.5, 0.72 + m); up(0.26, 0.46 + m, 0.5, 0.72 + m); up(0.74, 0.46 + m, 0.5, 0.72 + m)
                }
            }
    }

    function drawTiles(c, u) {
        let r0 = Math.trunc(floor(pos)) - BEHIND; let total = AHEAD + BEHIND; let step = idiv(total + BANDS - 1, BANDS)
        for (let b = BANDS - 1; b >= 0; b -= 1) {
            let ra = r0 + b * step; let rb = min(ra + step, r0 + total)
            let zm = max(3.2, DIST + (ra + rb) * 0.5 - pos)
            let near = 1 - b / BANDS; let fog = 0.16 + 0.84 * near
            let wd = u * min(0.0048, 0.026 / zm + 0.0006)
            for (let s = 0; s <= 1; s += 1) {
                let mine = (state === FLIPPING || s === side ? 1 : 0.74)
                for (let cat = 0; cat <= 8; cat += 1) {
                    // cat 0/1 = normale Kacheln in zwei Tönen, ab 2 Sonderkacheln
                    path.rewind(); fillN = 0
                    for (let r = max(0, ra); r < rb; r += 1) for (let l = 0; l < LANES; l += 1) {
                        let t = Math.trunc(tile[s][ix(r, l)])
                        if (t === VOID) continue
                        if (cat < 2) { if (t !== NORM || ((((r >> 2)) & 1)) !== cat) continue } else if (t !== cat) continue
                        addTile(s, r, l, t, b > 2)
                    }
                    if (fillN === 0) continue
                    let col = (cat < 2 ? pal[s * 2 + cat] : TCOL[cat])
                    let fa = cat < 2 ? 0.13 + 0.07 * pulse : cat === FIRE ? 0.34 + 0.16 * sin(clock * 9) : cat === STICK ? 0.55 : cat === FLIP ? 0.16 + 0.18 * pulse : cat === SLIP ? 0.24 : 0.40
                    fill.color = al(col, fa * fog * mine); c.drawPath(path, fill)
                    flushLines(c, (cat === STICK ? (0xFF9D8CFF | 0) : col), fog * mine * ((cat < 2 ? 0.85 : 1)), (cat < 2 ? wd : wd * 1.25), (b > 2 ? 0 : 0.20 + 0.16 * pulse))
                }
            }
        }
    }

    // ----- Objekte und Schiff -----
    function drawObjects(c, u) {
        let pr = Math.trunc(floor(pos))
        let mid = clamp(Math.round((camX + 2)), 0, 4)
        for (let r = pr + AHEAD - 1; r >= pr - BEHIND; r -= 1) {
            if (r === pr - 1) drawShip(c, u)
            if (r < 0) continue
            let z = DIST + r - pos
            let fog = 0.22 + 0.78 * clamp((1 - (r - pr) / AHEAD), 0, 1)
            if (z > NEAR) { if ((sec[(r & MSK)] >> 4) === r && r > 0) drawPortal(c, u, z, fog, (sec[(r & MSK)] & 15), false); if (autAt(r)) drawPortal(c, u, z, fog, S_AUTO, true) }
            for (let s = 0; s <= 1; s += 1) {
                // von außen zur Kameramitte, damit nahe Seitenflächen richtig verdecken
                for (let l = 0; l < mid; l += 1) drawCell(c, u, s, r, l, z, fog)
                for (let l = 4; l >= mid; l -= 1) drawCell(c, u, s, r, l, z, fog)
            }
        }
    }

    function drawCell(c, u, s, r, l, z, fog) {
        let i = ix(r, l); let o = Math.trunc(obj[s][i])
        let wd = u * min(0.0048, 0.026 / max(z, 3) + 0.0006)
        let a = fog * ((s === side || state === FLIPPING ? 1 : 0.8))
        if (hgt[s][i] > 0) drawBlock(c, s, r, l, z, a, wd)
        if (o !== O_NONE && z > NEAR + 0.6) {
            let zc = z + 0.5; let hi = (o === O_STARMID ? RH * 0.5 : surf(s, r, l) + ((o === O_STARHI ? 0.95 : 0.38)))
            let sx = px(l - 2, zc); let sy = py(wy(s, hi + 0.04 * sin(clock * 4 + r)), zc); let k = foc / zc
            path.rewind()
            if (o === O_SHIELD) {
                let rr = 0.27 * k
                for (let q = 0; q <= 5; q += 1) { let an = q * PIF / 3 + clock; let qx = sx + cos(an) * rr; let qy = sy + sin(an) * rr; if (q === 0) path.moveTo(qx, qy); else path.lineTo(qx, qy) }
                path.close(); fill.color = al((0xFF9FF6FF | 0), 0.35 * a); c.drawPath(path, fill)
                line.color = al((0xFF9FF6FF | 0), 0.3 * a); line.strokeWidth = wd * 4; c.drawPath(path, line)
                line.color = al((0xFFFFFFFF | 0), a); line.strokeWidth = wd * 1.4; c.drawPath(path, line)
                c.drawLine(sx - rr * 0.45, sy, sx + rr * 0.45, sy, line); c.drawLine(sx, sy - rr * 0.45, sx, sy + rr * 0.45, line)
            } else {
                let rr = 0.19 * k; let sq = 0.35 + 0.65 * abs(cos(clock * 3 + r * 0.4))
                for (let q = 0; q <= 7; q += 1) { let an = q * PIF / 4; let d = ((q & 1) === 0 ? rr : rr * 0.36); let qx = sx + cos(an) * d * sq; let qy = sy + sin(an) * d; if (q === 0) path.moveTo(qx, qy); else path.lineTo(qx, qy) }
                path.close(); fill.color = al((0xFFFFE27A | 0), 0.75 * a); c.drawPath(path, fill)
                if (z < 16) { line.color = al((0xFFFFF6D0 | 0), a); line.strokeWidth = wd; c.drawPath(path, line) }
            }
        }
        if (tun[s][i] > 0 && z > NEAR) drawTunnel(c, s, r, l, z, a, wd)
    }

    function drawBlock(c, s, r, l, z, a, wd) {
        let z1 = max(NEAR, z + 0.02); let z2 = max(NEAR, z + 0.98); if (z2 <= z1) return
        let hh = Math.trunc(hgt[s][ix(r, l)]); let bh = hh * BH
        let xa = l - 2.47; let xb = l - 1.53
        let y0 = py(wy(s, 0), z1); let yt1 = py(wy(s, bh), z1); let yt2 = py(wy(s, bh), z2); let yb2 = py(wy(s, 0), z2)
        let a1 = px(xa, z1); let b1 = px(xb, z1); let a2 = px(xa, z2); let b2 = px(xb, z2)
        let base = pal[s * 2 + 1]
        // Deckfläche
        path.rewind(); quad(a1, yt1, b1, yt1, b2, yt2, a2, yt2)
        fill.color = al(mix((0xFF1A1040 | 0), base, 0.55), 0.92 * a); c.drawPath(path, fill)
        addL(a1, yt1, b1, yt1); addL(b1, yt1, b2, yt2); addL(b2, yt2, a2, yt2); addL(a2, yt2, a1, yt1)
        // Seitenfläche zur Kamera
        let right = xa > camX; let left = xb < camX
        if ((right || left) && hgtAt(s, r, (right ? l - 1 : l + 1)) < hh) {
            path.rewind(); if (right) quad(a1, y0, a1, yt1, a2, yt2, a2, yb2); else quad(b1, y0, b1, yt1, b2, yt2, b2, yb2)
            fill.color = al(mix((0xFF120A30 | 0), base, 0.28), 0.92 * a); c.drawPath(path, fill)
            if (right) { addL(a1, y0, a2, yb2); addL(a2, yb2, a2, yt2) } else { addL(b1, y0, b2, yb2); addL(b2, yb2, b2, yt2) }
        }
        if (hgtAt(s, r - 1, l) < hh && z > NEAR) {
            path.rewind(); quad(a1, y0, b1, y0, b1, yt1, a1, yt1)
            fill.color = al(mix((0xFF150C38 | 0), base, 0.38), 0.94 * a); c.drawPath(path, fill)
            addL(a1, y0, b1, y0); addL(a1, y0, a1, yt1); addL(b1, y0, b1, yt1); addL(a1, y0, b1, yt1); addL(b1, y0, a1, yt1)
        }
        flushLines(c, (0xFFFFFFFF | 0), a, wd * 1.15, (z < 14 ? 0.22 : 0))
    }

    // Rahmen quer über beide Straßen: Auftakt eines Abschnitts (mit Symbol an beiden Pfosten) bzw. Schwerkraft-Tor. 
    function drawPortal(c, u, z, fog, t, auto) {
        let col = SCOL[t]; let wd = u * min(0.0075, 0.040 / z + 0.0006); let k = foc / z
        for (let q = 0; q <= ((auto ? 2 : 0)); q += 1) {
            let g = q * 0.16; let x1 = px(-2.75 + g, z); let x2 = px(2.75 - g, z); let y1 = py(g, z); let y2 = py(RH - g, z)
            addL(x1, y1, x2, y1); addL(x2, y1, x2, y2); addL(x2, y2, x1, y2); addL(x1, y2, x1, y1)
        }
        let sy = SYM[t]; let r = 0.42 * k * ((cos(camA) >= 0 ? 1 : -1))      // Symbole immer aufrecht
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
        flushLines(c, col, a * ((first ? 1 : 0.7)), wd * ((first ? 1.9 : 1)), (first ? 0.35 : 0.12))
    }

    function shipVerts(roll, pitch, sy) {
        let co = cos(roll); let si = sin(roll); let yc = wy(side, y + 0.14)
        for (let i = 0; i < NV; i += 1) {
            let lx = SV[i * 3]; let lz = SV[i * 3 + 2]; let ly = SV[i * 3 + 1] * sy + lz * pitch
            let z = DIST + lz
            vx[i] = px(x - 2 + lx * co - ly * si, z); vy[i] = py(yc + lx * si + ly * co, z)
        }
    }

    function drawShip(c, u) {
        let up = (side === 0 ? 1 : -1)
        // Rolle in Weltkoordinaten (gegen den Uhrzeiger positiv), daher Vorzeichen umgekehrt zu flipDir
        let roll = ((side === 0 ? 0 : PIF)) - ((state === FLIPPING ? flipDir * PIF * smooth(0.24, 0.70, flipP) : 0)) - bank * up
        let wd = u * 0.0042
        // Bodenlicht unter dem Schiff (auf beiden Fahrbahnen während der Umkehr)
        if (state !== DYING && state !== FALL) for (let s = 0; s <= 1; s += 1) {
            let hs = surf(s, curRow, curLane)
            let k = 1 - (((s === side ? y : RH - y)) - hs) / 2.2
            if (k <= 0 || tileAt(s, curRow, curLane) === VOID) continue
            let g = 0.30 + 0.24 * (1 - k); let yy = wy(s, hs + 0.01)
            path.rewind(); quad(px(x - 2 - g, DIST - 0.25), py(yy, DIST - 0.25), px(x - 2, DIST - 0.6), py(yy, DIST - 0.6), px(x - 2 + g, DIST - 0.25), py(yy, DIST - 0.25), px(x - 2, DIST + 0.6), py(yy, DIST + 0.6))
            fill.color = al(0xFFFFFF, 0.38 * k); c.drawPath(path, fill)
        }
        if (state === DYING && exploded) {
            if (deathCause !== 1) {
                shipVerts(roll, 0, 1); let t = dieT; let k = foc / DIST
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
        let slope = (state === AIR ? clamp((1 - 2 * (pos - jZ) / jL), -1, 1) * 0.32 : 0)
        shipVerts(roll, slope, 1 - 0.45 * squash)
        // Triebwerksschweif
        let len = (0.7 + 0.9 * progAt(pos) + ((boostT > 0 ? 0.9 : 0))) * (0.88 + 0.12 * sin(clock * 60))
        let zt = max(NEAR + 0.5, DIST - 0.5 - len); let hw = u * 0.017; let co = cos(roll); let si = sin(roll)
        for (let k = 3; k <= 4; k += 1) {
            let ex = vx[k]; let ey = vy[k]; let lx = (k - 3.5) * 0.34
            let tx = px(lx * co - 0.05 * si + x - 2 - bank * 0.35, zt); let ty = py(wy(side, y + 0.14) + lx * si + 0.05 * co, zt)
            path.rewind(); path.moveTo(ex - hw * co, ey + hw * si); path.lineTo(ex + hw * co, ey - hw * si); path.lineTo(tx, ty); path.close()
            fill.color = al((boostT > 0 ? TCOL[BOOST] : (0xFFFF8AD8 | 0)), 0.42); c.drawPath(path, fill)
            addL(ex, ey, ex + (tx - ex) * 0.6, ey + (ty - ey) * 0.6)
        }
        flushLines(c, (0xFFFFF0FA | 0), 0.9, wd * 1.3, 0.3)
        for (let f = 0; f < 7; f += 1) {
            path.rewind(); path.moveTo(vx[SF[f * 3]], vy[SF[f * 3]]); path.lineTo(vx[SF[f * 3 + 1]], vy[SF[f * 3 + 1]]); path.lineTo(vx[SF[f * 3 + 2]], vy[SF[f * 3 + 2]]); path.close()
            fill.color = SHC[f]; c.drawPath(path, fill)
        }
        for (let e = 0; e < NEDGE; e += 1) { let i = SE[e * 2]; let j = SE[e * 2 + 1]; addL(vx[i], vy[i], vx[j], vy[j]) }
        line.color = al((0xFFFF5FC8 | 0), 0.45); line.strokeWidth = wd * 4; c.drawLines(lb, 0, lbN, line)
        line.color = -1; line.strokeWidth = wd * 1.25; c.drawLines(lb, 0, lbN, line); lbN = 0
        if (shield || ghost > 0) {
            let rr = foc / DIST * 0.56; let sx = px(x - 2, DIST); let sy = py(wy(side, y + 0.2), DIST)
            let aa = (ghost > 0 ? 0.55 + 0.45 * sin(clock * 26) : 0.32)
            line.color = al((0xFF9FF6FF | 0), aa * 0.35); line.strokeWidth = wd * 4; c.drawCircle(sx, sy, rr, line)
            line.color = al((0xFFD8FBFF | 0), aa); line.strokeWidth = wd; c.drawCircle(sx, sy, rr, line)
        }
    }
    let SHC = [(0xF04A2A86 | 0), (0xF05A3498 | 0), (0xF0381E6C | 0), (0xF0442678 | 0), (0xF02A1458 | 0), (0xF0FF7ACB | 0), (0xF0FF7ACB | 0)]

    // ----- Anzeigen (drehen nicht mit) -----
    // Senkrechter Pfeil; negatives s zeigt nach unten. 
    function arrow(x, y, s) { addL(x, y + s, x, y - s); addL(x - s * 0.7, y - s * 0.3, x, y - s); addL(x + s * 0.7, y - s * 0.3, x, y - s) }

    function drawHud(c, u, w, h) {
        if (shield) {
            let sx = w * 0.045; let sy = h * 0.92; let r = u * 0.034; path.rewind()
            for (let q = 0; q <= 5; q += 1) { let an = q * PIF / 3; if (q === 0) path.moveTo(sx + r * cos(an), sy + r * sin(an)); else path.lineTo(sx + r * cos(an), sy + r * sin(an)) }
            path.close(); fill.color = al((0xFF9FF6FF | 0), 0.35); c.drawPath(path, fill)
            line.color = (0xFFD8FBFF | 0); line.strokeWidth = u * 0.005; c.drawPath(path, line)
        }
        if (streak >= 2) {
            let sx = w * 0.045; let sy = h * 0.82; let r = u * 0.030; path.rewind()
            for (let q = 0; q <= 7; q += 1) { let an = q * PIF / 4; let d = ((q & 1) === 0 ? r : r * 0.4); if (q === 0) path.moveTo(sx + d * cos(an), sy + d * sin(an)); else path.lineTo(sx + d * cos(an), sy + d * sin(an)) }
            path.close(); fill.color = (0xFFFFE27A | 0); c.drawPath(path, fill)
            text.textAlign = "left"; text.textSize = u * 0.052; text.color = al((0xFFFFF3C0 | 0), min(1, 0.35 + starT))
            c.drawText(STREAK_TXT[min(40, streak)], sx + u * 0.042, sy + u * 0.018, text)
        }
        if (state === DYING) return
        let g = gate[side][((curRow + Math.trunc((vAt(pos) * 0.1))) & MSK)]
        let pul = 0.5 + 0.5 * sin(clock * 14)
        if (state !== FLIPPING && g > curRow) {
            let ty = h * 0.265; text.textAlign = "center"; text.textSize = u * 0.085
            text.color = al((0xFFFFF05A | 0), 0.65 + 0.35 * pul); c.drawText("FLIP!", cx, ty, text)
            let ya = ty - u * 0.03 - u * 0.012 * pul
            arrow(cx - u * 0.17, ya, u * 0.034); arrow(cx + u * 0.17, ya, u * 0.034)
            flushLines(c, (0xFFFFF05A | 0), 0.65 + 0.35 * pul, u * 0.007, 0.25)
        }
        // Bedienhinweise in der Einführung (nur Symbole)
        if (pos < 70 && state !== FLIPPING && side === 0) {
            let a = 0.55 + 0.4 * pul; let hy = h * 0.56; let m = u * 0.05 * ((clock * 1.6) % 1)
            if ((pos >= 7 && pos <= 20.5) && lane > 1) {
                let hx = w * 0.14; let r = u * 0.05
                addL(hx + r * 1.1, hy, hx - r * 1.1, hy); addL(hx - r * 0.3, hy - r * 0.8, hx - r * 1.1, hy); addL(hx - r * 0.3, hy + r * 0.8, hx - r * 1.1, hy)
                flushLines(c, (0xFFFFFFFF | 0), a, u * 0.007, 0.25)
                line.color = al((0xFFFFFFFF | 0), a * 0.7); line.strokeWidth = u * 0.005; c.drawCircle(hx, hy, r * (1.8 + 0.25 * pul), line)
            } else if ((pos >= 25 && pos <= 34) && state === GROUND) {
                arrow(w * 0.86, hy - m, u * 0.075); flushLines(c, (0xFFFFFFFF | 0), a, u * 0.008, 0.25)
            } else if (g > curRow) {
                // zwei Finger gegenläufig
                arrow(w * 0.14, hy - m, u * 0.085); arrow(w * 0.86, hy + m, -u * 0.085)
                flushLines(c, (0xFFFFF05A | 0), a, u * 0.009, 0.25)
                line.color = al((0xFFFFF05A | 0), a * 0.8); line.strokeWidth = u * 0.005
                c.drawCircle(w * 0.14, hy + u * 0.12 - m, u * 0.03, line); c.drawCircle(w * 0.86, hy - u * 0.12 + m, u * 0.03, line)
            }
        }
    }


    const game = {
        info: { id: 27, key: "skyflip", title: "Sky Flip", inspiredBy: "SkyRoads (1993)",
            howToDe: "Links/rechts tippen wechselt die Spur, hoch wischen springt, zwei Finger gegenläufig wischen dreht die Schwerkraft.",
            howToEn: "Tap left/right to change lanes, swipe up to jump, swipe two fingers in opposite directions to flip gravity." },
        theme: { bg: "#120b33", panel: "rgba(42,28,102,0.8)", text: "#ffffff", accent: "#ffa3dc", accent2: "#7fe8ff", font: "bold sans-serif" },
        portrait: false,
        song: {
            bpm: 118, bpmMax: 160, root: 43, scale: Scales.MAJOR, progression: [0, 4, 5, 3, 0, 4, 3, 4, 5, 3, 1, 4, 0, 4, 3, 0],
            leadWave: Wave.PULSE25, bassWave: Wave.PULSE50, arpWave: Wave.PULSE12, drums: Drums.DISCO, bassStyle: BassStyle.OCTAVE,
            swing: 0, density: 0.55, leadOctave: 1, echo: 0.24, vibrato: 0.35, seed: 1,
            tune: {
                lead: `
                d5 . . g5 . . a5 . b5 . . . - . a5 . |
                a5 . . f#5 . . e5 . d5 . . . - . - . |
                e5 . . g5 . . a5 . b5 . . . - . d6 . |
                c6 . . b5 . . g5 . e5 . . . - . - . |
                d5 . . g5 . . a5 . b5 . . . - . a5 . |
                a5 . . f#5 . . a5 . d6 . . . - . - . |
                c6 . . b5 . . a5 . g5 . . . - . a5 . |
                f#5 . . g5 . . a5 . a5 . . . - . - . |
                b5 . . . . . g5 . . . e5 . . . - . |
                g5 . . . . . e5 . . . c5 . . . - . |
                c5 . . . e5 . . . a5 . . . . . g5 . |
                f#5 . . . . . d5 . a5 . . . - . . . |
                d5 . . g5 . . a5 . b5 . . . - . a5 . |
                a5 . . f#5 . . a5 . d6 . . . - . d6 . |
                e6 . . d6 . . c6 . g5 . . a5 . . f#5 . |
                g5 . . . - . d5 . g5 . . . - . - .
            `,
                harmony: `
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . f#4 . a4 . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . g4 . c5 . |
                b4 . . d5 . . f#5 . g5 . . . - . f#5 . |
                f#5 . . d5 . . f#5 . a5 . . . - . - . |
                e5 . . g5 . . f#5 . e5 . . . - . f#5 . |
                d5 . . e5 . . f#5 . f#5 . . . - . - . |
                e4 . . . . . . . b4 . . . . . - . |
                c5 . . . . . - . g4 . . . . . - . |
                a4 . . . . . . . c5 . . . . . - . |
                a4 . . . . . . . f#4 . . . - . . . |
                b4 . . d5 . . f#5 . g5 . . . - . f#5 . |
                f#5 . . d5 . . f#5 . a5 . . . - . a5 . |
                c6 . . b5 . . a5 . e5 . . f#5 . . d5 . |
                b4 . . . - . b4 . d5 . . . - . - .
            `,
                bassBars: "x . X . x . X . x . X . x . X . | x . X . x . X . x . X . x . X . | x . X . x . X . x . X . x . X . | x . X . x . X . x . X . 5 . X . | x . X . x . X . x . X . x . X . | x . X . x . X . x . X . x . X . | x . X . x . X . x . X . x . X . | x . X . x . X . x . 5 . X . 5 . | x . . . . . 5 . x . . . . . - . | x . . . . . 5 . x . . . . . - . | x . . . . . 5 . x . . . . . - . | x . . . 5 . . . x . x . 5 . X . | x . X . x . X . x . X . x . X . | x . X . x . X . x . X . x . X . | x . X . x . X . x . X . x . X . | x . X . 5 . X . x . . . - . 5 .",
                stabs: "................ | ................ | ................ | ................ | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ................ | ................ | ................ | ................ | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x.....",
                kickBars: "x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x...x.x. | x.........x..... | x.........x..... | x.........x..... | x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x...x... | x...x...x.......",
                snareBars: "................ | ................ | ....x.......x... | ....x.......x..x | ....x.......x... | ....x.......x... | ....x.......x... | ....x.......x.xx | ........x....... | ........x....... | ........x....... | ....x...x.x.xxxx | ....x.......x... | ....x.......x..x | ....x.......x... | ....x.......x...",
                hatBars: "..o...o...o...o. | ..o...o...o...o. | ..o...o...o...o. | ..o...o...o...o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x...x...x...x... | x...x...x...x... | x...x...x...x... | x.x.x.x.x.x.x.x. | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxo.....",
                barLeadWave: [1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 1, 1, 1, 1],
                harmonyWave: Wave.TRI, noArp: true, autoFill: false,
                bassOctave: 1, bassGain: 0.62, leadGain: 1.25, sparkle: true, drumGain: 1.1, kickHz: 80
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
      { wave: Wave.TRI, f0: 784, f1: 784, dur: 0.22, vol: 0.13, arp: [0, 7, 14] }
        ],
        get host() { return host; }, set host(h) { host = h; },
        reset, update, render, touchDown, touchMove, touchUp, intensity,
        debug() { return { pos, side, state, lane, camA, deathCause, flipDir, pth, jmp, gate, MSK, vAt, tileAt, objAt, tunAt, hgtAt, autAt, sec, jumpLen }; }
    };
    Arcade.register(game);
})();
