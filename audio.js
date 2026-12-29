"use strict";
// Joyplosion Arcade – Musik- und Effekt-Engine (WebAudio), übertragen aus arcade/Audio.kt und arcade/ChipMusic.kt.
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;

  const Wave = root.Wave = { PULSE12: 0, PULSE25: 1, PULSE50: 2, TRI: 3, SAW: 4, SINE: 5, NOISE: 6 };
  const Drums = root.Drums = { NONE: 0, ROCK: 1, DISCO: 2, MARCH: 3, SHUFFLE: 4, BREAK: 5, HALF: 6, WALTZ: 7 };
  const BassStyle = root.BassStyle = { ROOT8: 0, WALK: 1, OOMPAH: 2, OCTAVE: 3, ARP: 4, PEDAL: 5 };
  root.Scales = {
    MAJOR: [0, 2, 4, 5, 7, 9, 11], MINOR: [0, 2, 3, 5, 7, 8, 10], HARM_MINOR: [0, 2, 3, 5, 7, 8, 11], DORIAN: [0, 2, 3, 5, 7, 9, 10],
    MIXOLYDIAN: [0, 2, 4, 5, 7, 9, 10], LYDIAN: [0, 2, 4, 6, 7, 9, 11], PHRYGIAN: [0, 1, 3, 5, 7, 8, 10],
    PENTA_MAJOR: [0, 2, 4, 7, 9, 12, 14], PENTA_MINOR: [0, 3, 5, 7, 10, 12, 15], WHOLE_TONE: [0, 2, 4, 6, 8, 10, 12]
  };

  // ======================================================================
  // Komposition (rein, ohne WebAudio)
  // ======================================================================

  // kotlin.random.Random(seed) = XorWowRandom(seed, seed shr 31)
  function KRandom(seed) {
    let x = seed | 0, y = x >> 31, z = 0, w = 0, v = ~x, addend = ((x << 10) ^ (y >>> 4)) | 0;
    function nextInt32() {
      let t = x; t ^= t >>> 2;
      x = y; y = z; z = w;
      const v0 = v; w = v0;
      t = t ^ (t << 1) ^ v0 ^ (v0 << 4);
      v = t;
      addend = (addend + 362437) | 0;
      return (t + addend) | 0;
    }
    for (let i = 0; i < 64; i++) nextInt32();
    const nextBits = n => n === 0 ? 0 : nextInt32() >>> (32 - n);
    return {
      nextInt32,
      nextFloat: () => nextBits(24) / 16777216,
      // nextInt(bis) bzw. nextInt(von, bis), „bis“ exklusiv
      nextInt(from, until) {
        if (until === undefined) { until = from; from = 0; }
        const n = until - from;
        if ((n & -n) === n) return from + nextBits(31 - Math.clz32(n));
        let r, bits;
        do { bits = nextInt32() >>> 1; r = bits % n; } while (((bits - r + (n - 1)) | 0) < 0);
        return from + r;
      }
    };
  }

  const BAR = 16, BARS = 8, REST = -10000, HOLD = -9999;
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const def = (v, d) => (v === undefined || v === null) ? d : v;

  function noteOf(tok) {
    if (tok === '.') return HOLD;
    if (tok === '-') return REST;
    const base = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }[tok[0].toLowerCase()] || 0;
    let i = 1, acc = 0;
    while (i < tok.length && (tok[i] === '#' || tok[i] === 'b')) { acc += tok[i] === '#' ? 1 : -1; i++; }
    const rest = tok.substring(i), oct = /^[+-]?\d+$/.test(rest) ? parseInt(rest, 10) : 4;
    return 12 * (oct + 1) + base + acc;
  }
  const barList = src => src == null ? null : src.split('|').map(s => s.trim()).filter(s => s.length);
  const words = s => s.trim().split(/\s+/);
  function parseVoice(src) {
    const bars = barList(src), out = new Array(bars.length * BAR).fill(HOLD);
    bars.forEach((bar, b) => { const t = words(bar); for (let i = 0; i < Math.min(BAR, t.length); i++) out[b * BAR + i] = noteOf(t[i]); });
    return out;
  }
  const pat = s => Array.from({ length: 16 }, (_, i) => s[i] === 'x' || s[i] === 'o');

  const DRUM_PATTERNS = [];
  DRUM_PATTERNS[Drums.ROCK] = ["x.......x.x.....", "....x.......x...", "x.x.x.x.x.x.x.x."];
  DRUM_PATTERNS[Drums.DISCO] = ["x...x...x...x...", "....x.......x...", "x.o.x.o.x.o.x.o."];
  DRUM_PATTERNS[Drums.MARCH] = ["x...x...x...x...", "....x.x.....x.xx", "x...x...x...x..."];
  DRUM_PATTERNS[Drums.SHUFFLE] = ["x.....x.x.......", "....x.......x...", "x.xx.xx.x.xx.xx."];
  DRUM_PATTERNS[Drums.BREAK] = ["x.....x...x.....", "....x..x.x..x..x", "x.x.x.x.x.x.x.x."];
  DRUM_PATTERNS[Drums.HALF] = ["x.........x.....", "........x.......", "x...x...x...x..."];
  DRUM_PATTERNS[Drums.WALTZ] = ["x.......x.......", "....x.x.....x.x.", "x.x.x.x.x.x.x.x."];

  /** Sequenzer: step(intensität) liefert die Ereignisse des nächsten Sechzehntels (entspricht onTick + Tempo). */
  function createSequencer(src) {
    const song = {
      bpm: src.bpm, bpmMax: src.bpmMax, root: src.root, scale: src.scale, prog: src.progression,
      leadWave: src.leadWave, drums: src.drums, bassStyle: src.bassStyle,
      swing: def(src.swing, 0), density: def(src.density, 0.55), leadOctave: def(src.leadOctave, 1), seed: def(src.seed, 1)
    };
    const rnd = KRandom(song.seed), tune = src.tune || null;
    const tuneLead = tune ? parseVoice(tune.lead) : null;
    const tuneHarm = tune && tune.harmony != null ? parseVoice(tune.harmony) : null;
    const bars = tuneLead ? Math.floor(tuneLead.length / BAR) : BARS;
    const bassPatA = tune && tune.bassA != null ? words(tune.bassA) : null;
    const bassPatB = tune && tune.bassB != null ? words(tune.bassB) : null;
    const bassBars = tune && tune.bassBars != null ? barList(tune.bassBars).map(words) : null;
    const stabBars = tune ? barList(tune.stabs) : null, kickBars = tune ? barList(tune.kickBars) : null;
    const snareBars = tune ? barList(tune.snareBars) : null, hatBars = tune ? barList(tune.hatBars) : null;
    const percBars = tune ? barList(tune.percBars) : null;
    const tuneBass = tune && tune.bassLine != null ? parseVoice(tune.bassLine) : null;
    const tuneCnt = tune && tune.counter != null ? parseVoice(tune.counter) : null;
    const hit = (l, bar, bt, ch) => { if (!l) return false; const p = l[bar % l.length]; return bt < p.length && p[bt] === (ch || 'x'); };

    const dp = DRUM_PATTERNS[song.drums] || ["................", "................", "................"];
    const hh = def(tune && tune.hat, dp[2]);
    const kickP = pat(def(tune && tune.kick, dp[0])), snareP = pat(def(tune && tune.snare, dp[1])), hatP = pat(hh);
    const openP = Array.from({ length: 16 }, (_, i) => hh[i] === 'o');

    const melody = new Array(BARS * BAR).fill(0);
    let phrase = 0, tick = 0;
    const loopFrom = clamp(tune && tune.loopStart ? Math.floor(tune.loopStart) : 0, 0, bars - 1);
    const barOf = t => { const b = Math.floor(t / BAR); return b < bars || loopFrom === 0 ? b % bars : loopFrom + (b - bars) % (bars - loopFrom); };

    const semi = deg => { const o = Math.floor(deg / 7), i = deg - o * 7; return song.scale[i] + 12 * o; };
    const chordDeg = bar => { const n = song.prog.length; return song.prog[((bar % n) + n) % n]; };
    function nearestChordTone(bar, around) {
      const c = chordDeg(bar); let best = c, bestD = 999;
      for (let o = -2; o <= 3; o++) for (let k = 0; k <= 4; k += 2) {
        const d = c + k + 7 * o;
        if (Math.abs(d - around) < bestD) { bestD = Math.abs(d - around); best = d; }
      }
      return best;
    }
    function rhythm() {
      const r = [], dens = clamp(song.density, 0.15, 0.95), f = Math.fround;
      for (let s = 0; s < 32; s++) {
        const p = s % 8 === 0 ? 1 : s % 4 === 0 ? f(f(dens) * 1.25) : s % 2 === 0 ? f(f(dens) * f(0.85)) : f(f(dens) * f(0.35));
        r[s] = rnd.nextFloat() < p;
      }
      r[0] = true;
      return r;
    }
    const STEPS = [-2, -1, -1, 1, 1, 2, 0];
    function fill(first, rh, startDeg, lift) {
      let prev = startDeg;
      for (let s = 0; s < 32; s++) {
        const idx = first * BAR + s, bar = first + Math.floor(s / BAR);
        if (rh[s]) {
          prev = s % 4 === 0 ? nearestChordTone(bar, prev + lift + rnd.nextInt(-2, 3)) : prev + STEPS[rnd.nextInt(7)];
          prev = clamp(prev, -3, 11);
          melody[idx] = prev;
        } else melody[idx] = rnd.nextFloat() < Math.fround(0.22) ? REST : HOLD;
      }
      return prev;
    }
    function generate() {
      const rA = rhythm(), rB = rhythm();
      const last = fill(0, rA, 4, 0);
      const shift = chordDeg(2) - chordDeg(0);
      for (let s = 0; s < 32; s++) {
        const v = melody[s];
        melody[32 + s] = v > REST + 1000 ? (s % 4 === 0 ? nearestChordTone(2 + Math.floor(s / BAR), v + shift) : clamp(v + shift, -3, 11)) : v;
      }
      fill(4, rB, melody[63] > REST + 1000 ? melody[63] : last, 2);
      for (let s = 0; s < 32; s++) melody[96 + s] = melody[s];
      for (let s = 120; s < 128; s++) melody[s] = HOLD;
      melody[120] = chordDeg(7) === 0 ? 7 : nearestChordTone(7, 7);
      if (phrase % 2 === 1) for (let s = 96; s < 112; s++) if (melody[s] > REST + 1000 && rnd.nextFloat() < Math.fround(0.3)) melody[s] += 1;
    }
    if (!tune) generate();

    function step(intensity) {
      let it = +intensity; if (!(it >= 0)) it = 0; if (it > 1) it = 1;
      const bt = tick % BAR, bar = barOf(tick);
      const tempoF = tune && tune.barTempo ? tune.barTempo[bar % tune.barTempo.length] : 1;
      const bpm = (song.bpm + (song.bpmMax - song.bpm) * it) * tempoF, beat = 60 / bpm;
      const sw = clamp(song.swing, 0, 0.33) * 0.5;
      const ev = {
        tick, bar, bt, bpm, intensity: it, dur: beat * (tick % 4 < 2 ? 0.5 + sw : 0.5 - sw) / 2,
        chord: null, leadWave: null, stab: false, kick: false, snare: false, hat: 0,
        bass: null, bassLen: 0, lead: null, harm: null, counter: null, perc: null
      };
      if (!tune && bt === 0 && bar === 0 && tick > 0) { phrase++; generate(); }

      const c = chordDeg(bar);
      const sh = tune && tune.chordShift ? tune.chordShift[bar % tune.chordShift.length] : 0;
      ev.chord = [semi(c) + sh, semi(c + 2) + sh, semi(c + 4) + sh];
      if (bt === 0 && tune && tune.barLeadWave) ev.leadWave = tune.barLeadWave[bar % tune.barLeadWave.length];
      if (hit(stabBars, bar, bt)) ev.stab = true;
      if (percBars) { const p = percBars[bar % percBars.length], ch = bt < p.length ? p[bt] : '.'; if (ch === '1' || ch === '2' || ch === '3' || ch === 'c') ev.perc = ch; }

      if (song.drums !== Drums.NONE) {
        const isFill = !!tune && tune.autoFill !== false && bar % 8 === 7 && bt >= 12;
        const k = kickBars ? hit(kickBars, bar, bt) : kickP[bt];
        const sn = snareBars ? hit(snareBars, bar, bt) : snareP[bt];
        const open = hatBars ? hit(hatBars, bar, bt, 'o') : openP[bt];
        const h = hatBars ? (hit(hatBars, bar, bt) || open) : hatP[bt];
        if (k || (it > 0.7 && bt === 14)) ev.kick = true;
        if (sn || isFill || (it > 0.85 && bt === 15)) ev.snare = true;
        const hatsOn = !!hatBars || it > 0.12 || song.drums === Drums.DISCO;
        if (hatsOn && (h || (it > 0.55 && bt % 2 === 1))) ev.hat = open ? 0.09 : 0.025;
      }

      const bassRoot = song.root - 12 + ev.chord[0] + 12 * def(tune && tune.bassOctave, 0);
      const bass = (m, len) => { ev.bass = m; ev.bassLen = len; };
      const bp = bassBars ? bassBars[bar % bassBars.length] : (bar >= Math.floor(bars / 2) ? (bassPatB || bassPatA) : bassPatA);
      if (tuneBass) {
        const at0 = (bar * BAR + bt) % tuneBass.length, n = tuneBass[at0];
        if (n !== HOLD && n !== REST) {
          let hold = 1;
          while (bt + hold < BAR && tuneBass[at0 + hold] === HOLD) hold++;
          bass(n, hold * (15 / bpm) * 0.78);
        }
      } else if (bp) {
        const tok = bp[bt % bp.length];
        if (tok !== '.' && tok !== '-') {
          let hold = 1;
          while (bt + hold < BAR && bp[(bt + hold) % bp.length] === '.') hold++;
          bass(tok === 'X' ? bassRoot + 12 : tok === '5' ? bassRoot + 7 : bassRoot, hold * (15 / bpm) * 0.78);
        }
      } else switch (song.bassStyle) {
        case BassStyle.ROOT8: if (bt % 2 === 0) bass(bassRoot, 0.16); break;
        case BassStyle.WALK: if (bt % 4 === 0) {
          const q = bt / 4;
          bass(q === 0 ? bassRoot : q === 1 ? song.root - 12 + ev.chord[1] : q === 2 ? song.root - 12 + ev.chord[2] : song.root - 12 + semi(chordDeg(bar + 1)) - 1, 0.3);
        } break;
        case BassStyle.OOMPAH: if (bt % 4 === 0) bass((bt / 4) % 2 === 0 ? bassRoot : bassRoot + 7, 0.18); break;
        case BassStyle.OCTAVE: if (bt % 2 === 0) bass((bt / 2) % 2 === 0 ? bassRoot : bassRoot + 12, 0.12); break;
        case BassStyle.ARP: bass(song.root - 12 + ev.chord[bt % 3] + (bt % 6 >= 3 ? 12 : 0), 0.1); break;
        case BassStyle.PEDAL: if (bt === 0) bass(bassRoot, 1.6); break;
      }

      // Melodie: MIDI-Nummer, REST oder null (= aushalten)
      const at = bar * BAR + bt;
      if (tuneLead) {
        const n = tuneLead[at]; if (n !== HOLD) ev.lead = n;
        if (tuneHarm) { const m = tuneHarm[at]; if (m !== undefined && m !== HOLD) ev.harm = m; }
        if (tuneCnt) { const m = tuneCnt[at % tuneCnt.length]; if (m !== HOLD) ev.counter = m; }
      } else {
        const n = melody[at];
        if (n === REST) ev.lead = REST; else if (n !== HOLD) ev.lead = song.root + 12 * song.leadOctave + semi(n);
      }
      tick++;
      return ev;
    }
    return { step, melody, bars, REST, HOLD };
  }

  // ======================================================================
  // Soundeffekte: exakter Nachbau von SfxSynth, je Definition einmal berechnet
  // ======================================================================
  const SR = 44100;
  const waveGain = w => w === 0 ? 0.75 : w === 1 ? 0.7 : w === 2 ? 0.6 : w === 4 ? 0.65 : (w === 3 || w === 5) ? 1 : 0.5;
  function osc(w, ph) {
    switch (w) {
      case 0: return ph < 0.125 ? 1 : -1;
      case 1: return ph < 0.25 ? 1 : -1;
      case 2: return ph < 0.5 ? 1 : -1;
      case 3: return 4 * Math.abs(ph - 0.5) - 1;
      case 4: return 2 * ph - 1;
      case 5: return Math.sin(ph * 2 * Math.PI);
      default: return 0;
    }
  }
  function renderSfx(d) {
    const len = Math.max(1, Math.ceil(d.dur * SR)), out = new Float32Array(len);
    let seed = 0x1F2E3D4C, ph = 0, lp = 0, hold = 0, cnt = 0;
    const noise = () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed & 0xFFFF) / 32768 - 1; };
    const nz = d.noise || 0, crush = d.crush || 0, vib = d.vibrato || 0, vol = def(d.vol, 0.3), a = d.arp;
    const fr = Math.fround, step = fr(1 / SR), dur = fr(d.dur);
    // t und Phase wie im Original in Float-Genauigkeit aufsummieren
    for (let i = 0, t = 0; i < len && t < dur; i++, t = fr(t + step)) {
      const x = fr(t / dur);
      let f = d.f0 * Math.pow(d.f1 / d.f0, x);
      if (a && a.length) f = d.f0 * Math.pow(2, a[Math.min(a.length - 1, Math.floor(x * a.length))] / 12);
      if (vib > 0) f *= 1 + Math.sin(t * 38) * 0.03 * vib;
      ph = fr(ph + fr(fr(f) * step)); if (ph > 1) ph = fr(ph - 1);
      let s;
      if (d.wave === Wave.NOISE) { const n = noise(); lp += (n - lp) * clamp(f / 8000, 0.02, 1); s = lp; }
      else s = osc(d.wave, ph) * waveGain(d.wave);
      if (nz > 0) s = s * (1 - nz) + noise() * nz;
      s *= Math.min(1, t * 300) * (1 - x) * (1 - x * 0.3) * vol;
      if (crush > 0) {
        if (cnt-- <= 0) { cnt = Math.trunc(1 + crush * 6); const q = 16 - crush * 12; hold = Math.trunc(s * q) / q; }
        s = hold;
      }
      out[i] = Number.isFinite(s) ? s : 0;
    }
    return out;
  }

  // ======================================================================
  // Wiedergabe
  // ======================================================================
  const LOOKAHEAD = 0.2, INTERVAL = 25;
  let ac = null, master = null, musicVol = null, sfxVol = null, noiseBuf = null, waveCache = {};
  let volMusic = 1, volSfx = 1, paused = false, pauseAt = 0;
  let session = null, timer = null;
  const sfxCache = new WeakMap(), sfxData = new WeakMap(), sfxLive = [];

  const clock = () => (root.performance && root.performance.now ? root.performance.now() : Date.now()) / 1000;
  const now = () => ac ? ac.currentTime : (paused ? pauseAt : clock());

  function ensureContext() {
    if (ac) return true;
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return false;
    try {
      ac = new AC({ latencyHint: 'interactive' });
      // Summe wie im Original: tanh(0,8·x)
      const pre = ac.createGain(), shaper = ac.createWaveShaper(), curve = new Float32Array(2049);
      pre.gain.value = 0.25;
      for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh((i / 1024 - 1) * 4 * 0.8) * 0.916;
      shaper.curve = curve; pre.connect(shaper); shaper.connect(ac.destination);
      master = pre;
      musicVol = ac.createGain(); musicVol.gain.value = volMusic; musicVol.connect(master);
      sfxVol = ac.createGain(); sfxVol.gain.value = volSfx; sfxVol.connect(master);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ac = null; }
    return !!ac;
  }

  function periodic(wave) {
    let w = waveCache[wave];
    if (!w) {
      const d = wave === Wave.PULSE12 ? 0.125 : wave === Wave.PULSE25 ? 0.25 : 0.5, N = 256, re = new Float32Array(N), im = new Float32Array(N);
      for (let n = 1; n < N; n++) { re[n] = 2 * Math.sin(2 * Math.PI * n * d) / (Math.PI * n); im[n] = 4 * Math.pow(Math.sin(Math.PI * n * d), 2) / (Math.PI * n); }
      w = waveCache[wave] = ac.createPeriodicWave(re, im, { disableNormalization: true });
    }
    return w;
  }

  /** Dauerhafte Stimmen je Lied: pro Note werden nur Parameter automatisiert, keine Knoten erzeugt. */
  function buildGraph(song) {
    const nodes = [], sources = [];
    const track = n => (nodes.push(n), n);
    const gain = (v, ...to) => { const g = track(ac.createGain()); g.gain.value = v; to.forEach(t => g.connect(t)); return g; };
    const out = gain(1, musicVol), merger = track(ac.createChannelMerger(2));
    merger.connect(out);
    const L = gain(1), R = gain(1);
    L.connect(merger, 0, 0); R.connect(merger, 0, 1);
    const center = gain(1, L, R);
    const pan = (l, r) => gain(1, gain(l, L), gain(r, R));
    const tone = (wave, to) => {
      if (wave === Wave.NOISE) return null;
      const o = track(ac.createOscillator());
      if (wave === Wave.TRI) o.type = 'triangle'; else if (wave === Wave.SAW) o.type = 'sawtooth'; else if (wave === Wave.SINE) o.type = 'sine';
      else o.setPeriodicWave(periodic(wave));
      if (to) o.connect(to);
      sources.push(o); o.start();
      return o;
    };
    const noise = to => { const s = track(ac.createBufferSource()); s.buffer = noiseBuf; s.loop = true; s.connect(to); sources.push(s); s.start(); return s; };
    const filter = (b, a, to) => { const f = track(ac.createIIRFilter(b, a)); f.connect(to); return f; };
    const g = { out, sources, nodes };
    const tune = song.tune || {};

    if (song.ambient) {
      const f = mtof(song.root - 24), swell = gain(0.75, center);
      [[f, 0.05], [f * 1.5, 0.022], [f * 2.003, 0.018]].forEach(([fr, v]) => { tone(Wave.SINE, gain(v, swell)).frequency.value = fr; });
      const lfo = tone(Wave.SINE, null); lfo.frequency.value = 0.07; const depth = gain(0.25, swell.gain); lfo.connect(depth);
      const lp = filter([0.012], [1, -(1 - 0.012)], pan(0.10, 0.08));
      noise(lp);
      return g;
    }

    // Melodie (lead) samt Akkordtupfern → Mitte (0,9) und Ping-Pong-Echo
    const leadBus = gain(1, gain(0.9, center));
    const fb = clamp(def(song.echo, 0.2), 0, 0.5);
    g.dl = track(ac.createDelay(1)); g.dr = track(ac.createDelay(1));
    g.dl.delayTime.value = g.dr.delayTime.value = g.delayTarget = 0.3;
    leadBus.connect(g.dl);
    g.dl.connect(gain(fb, g.dr)); g.dr.connect(gain(fb, g.dl));
    g.dl.connect(gain(fb * 1.2, L)); g.dr.connect(gain(fb * 1.2, R));

    g.leadEnv = gain(0, leadBus);
    g.sparkEnv = null;
    const vibLfo = tone(Wave.SINE, null); vibLfo.frequency.value = 5.8;
    g.vibDepth = gain(0); vibLfo.connect(g.vibDepth);
    g.vibCents = 1200 * Math.log2(1 + 0.012 * def(song.vibrato, 0.3));
    g.leads = {};
    [song.leadWave].concat(tune.barLeadWave || []).forEach(w => {
      if (g.leads[w]) return;
      const lvl = gain(0, g.leadEnv), o = tone(w, lvl);
      if (o) { g.vibDepth.connect(o.detune); g.leads[w] = { o, lvl, level: 0.17 * waveGain(w) * def(tune.leadGain, 1) }; }
    });
    g.leadWave = song.leadWave;
    if (g.leads[g.leadWave]) g.leads[g.leadWave].lvl.gain.value = g.leads[g.leadWave].level;

    if (tune.sparkle) {
      g.sparkOn = gain(0, pan(0.7, 1.3));
      g.sparkEnv = gain(0, g.sparkOn);
      g.spark = tone(Wave.PULSE12, gain(0.055, g.sparkEnv));
      g.vibDepth.connect(g.spark.detune);
    }
    if (tune.stabs != null) {
      g.stabEnv = gain(0, leadBus);
      g.stabs = [0, 1, 2].map(() => tone(Wave.PULSE12, gain(0.03, g.stabEnv)));
    }
    if (tune.harmony != null) {
      const w = def(tune.harmonyWave, Wave.TRI);
      g.harmOn = gain(0, pan(1.3, 0.7));
      g.harmEnv = gain(0, g.harmOn);
      g.harm = tone(w, gain(0.105 * waveGain(w), g.harmEnv));
    }
    if (tune.counter != null) {
      const w = def(tune.counterWave, Wave.PULSE12);
      g.cntEnv = gain(0, pan(0.75, 1.25));
      g.cnt = tone(w, gain(0.09 * waveGain(w) * def(tune.counterGain, 1), g.cntEnv));
      const send = def(tune.counterEcho, 0);
      if (send > 0) g.cntEnv.connect(gain(send, g.dl));
    }
    g.bassEnv = gain(0, center);
    g.bass = tone(song.bassWave, gain(0.26 * waveGain(song.bassWave) * def(tune.bassGain, 1), g.bassEnv));
    g.arpOn = gain(0, pan(1.2, 0.8));
    g.arp = tone(song.arpWave, gain(0.05 * waveGain(song.arpWave), g.arpOn));

    if (song.drums !== Drums.NONE) {
      const dg = def(tune.drumGain, 1);
      g.kickHz = def(tune.kickHz, 45);
      g.kickEnv = gain(0, center);
      g.kick = tone(Wave.SINE, g.kickEnv);
      g.snareEnv = gain(0, gain(0.22 * dg, center));
      noise(filter([1 - 0.6 * 0.4, -0.6], [1, -0.6], g.snareEnv));
      g.snareTone = gain(0, gain(0.22 * dg, center));
      tone(Wave.SINE, g.snareTone).frequency.value = 190;
      g.hatEnv = gain(0, gain(0.07 * dg, pan(0.8, 1.2)));
      noise(filter([0.4, -0.4], [1, -0.4], g.hatEnv));
    }
    if (tune.percBars != null) {
      g.tomEnv = gain(0, center);
      g.tom = tone(Wave.SINE, g.tomEnv);
      g.crashEnv = gain(0, gain(0.085 * def(tune.drumGain, 1), L, R));
      noise(filter([0.5, -0.5], [1, -0.5], g.crashEnv));
    }
    return g;
  }

  function destroyGraph(g, fade) {
    if (!g) return;
    const t = ac.currentTime;
    g.out.gain.setValueAtTime(g.out.gain.value, t);
    g.out.gain.linearRampToValueAtTime(0, t + fade);
    let left = g.sources.length;
    const clean = () => { if (--left <= 0) g.nodes.forEach(n => n.disconnect()); };
    g.sources.forEach(s => { s.onended = clean; s.stop(t + fade + 0.02); });
  }

  /** Perkussiver Einsatz: Sprung auf peak, dann exponentiell mit Zeitkonstante tau ausklingen. */
  function strike(p, t, peak, tau) { p.cancelScheduledValues(t); p.setValueAtTime(peak, t); p.setTargetAtTime(0, t, tau); }
  /** Gehaltener Ton: anschwellen auf 1, nach „after“ Sekunden auf sustain zurück. */
  function noteOn(p, t, tauUp, after, sustain) { p.cancelScheduledValues(t); p.setTargetAtTime(1, t, tauUp); p.setTargetAtTime(sustain, t + after, tauUp); }
  function noteOff(p, t, tau) { p.cancelScheduledValues(t); p.setTargetAtTime(0, t, tau); }

  function scheduleEvent(s, ev, t) {
    const g = s.graph, song = s.song, tune = song.tune || {}, it = ev.intensity, beat = 60 / ev.bpm;

    if (ev.leadWave !== null && ev.leadWave !== g.leadWave) {
      if (g.leads[g.leadWave]) g.leads[g.leadWave].lvl.gain.setValueAtTime(0, t);
      g.leadWave = ev.leadWave;
      if (g.leads[g.leadWave]) g.leads[g.leadWave].lvl.gain.setValueAtTime(g.leads[g.leadWave].level, t);
    }

    const d = Math.min(0.6, beat * 0.75);
    if (Math.abs(d - g.delayTarget) > 0.001) { g.delayTarget = d; g.dl.delayTime.setTargetAtTime(d, t, 1.13); g.dr.delayTime.setTargetAtTime(d, t, 1.13); }

    if (ev.lead !== null) {
      if (ev.lead === REST) {
        noteOff(g.leadEnv.gain, t, 0.009);
        if (g.sparkEnv) noteOff(g.sparkEnv.gain, t, 0.009);
      } else {
        const f = mtof(ev.lead), scoop = def(tune.scoop, 0);
        const set = (p, fr) => {
          p.cancelScheduledValues(t);
          if (scoop > 0) { p.setValueAtTime(fr * (1 - 0.09 * scoop), t); p.setTargetAtTime(fr, t, 0.0142); } else p.setValueAtTime(fr, t);
        };
        for (const k in g.leads) set(g.leads[k].o.frequency, f);
        noteOn(g.leadEnv.gain, t, 0.0023, 0.06, 0.75);
        if (g.spark) { set(g.spark.frequency, f * 2); noteOn(g.sparkEnv.gain, t, 0.0023, 0.06, 0.75); }
        const v = g.vibDepth.gain;
        v.cancelScheduledValues(t); v.setValueAtTime(0, t); v.setTargetAtTime(g.vibCents, t + 0.2, 0.09);
      }
    }
    if (g.sparkOn) {
      const on = it > 0.6 ? 1 : 0;
      if (on !== s.sparkState) { s.sparkState = on; g.sparkOn.gain.setTargetAtTime(on, t, 0.113); }
    }
    if (g.harm) {
      const on = tune.harmonyAlways || it > 0.22 ? 1 : 0;
      if (on !== s.harmState) { s.harmState = on; g.harmOn.gain.setTargetAtTime(on, t, tune.harmonyAlways ? 0.0023 : 0.113); }
      if (ev.harm !== null) {
        if (ev.harm === REST) noteOff(g.harmEnv.gain, t, 0.0113);
        else { g.harm.frequency.setValueAtTime(mtof(ev.harm), t); noteOn(g.harmEnv.gain, t, 0.0028, 0.05, 0.7); }
      }
    }
    if (ev.counter !== null && g.cnt) {
      if (ev.counter === REST) noteOff(g.cntEnv.gain, t, 0.0076);
      else { g.cnt.frequency.setValueAtTime(mtof(ev.counter), t); noteOn(g.cntEnv.gain, t, 0.0023, 0.04, 0.6); }
    }
    if (ev.perc !== null && g.tom) {
      if (ev.perc === 'c') strike(g.crashEnv.gain, t, 1, 1 / 4.5);
      else {
        const hz = ev.perc === '1' ? 196 : ev.perc === '2' ? 147 : 98, f = g.tom.frequency;
        f.cancelScheduledValues(t); f.setValueAtTime(hz * 1.6, t); f.setTargetAtTime(hz, t, 1 / 30);
        strike(g.tomEnv.gain, t, 0.34, 1 / 9);
      }
    }
    if (ev.stab && g.stabs) {
      for (let i = 0; i < 3; i++) g.stabs[i].frequency.setValueAtTime(mtof(song.root + 12 + ev.chord[i]), t);
      const p = g.stabEnv.gain;
      p.cancelScheduledValues(t); p.setTargetAtTime(1, t, 0.0006); p.setTargetAtTime(0, t + 0.002, 1 / 26);
    }
    if (ev.bass !== null && g.bass) {
      g.bass.frequency.setValueAtTime(mtof(ev.bass), t);
      const p = g.bassEnv.gain;
      p.cancelScheduledValues(t); p.setTargetAtTime(1, t, 0.001); p.setTargetAtTime(0, t + ev.bassLen, 0.016);
    }

    // Chip-Arpeggio: Notenwechsel alle 22 ms
    if (g.arp) {
      const on = it > 0.3 && !tune.noArp ? 1 : 0;
      if (on !== s.arpState) { s.arpState = on; s.arpOffAt = on ? Infinity : t + 0.35; g.arpOn.gain.setTargetAtTime(on, t, 0.075); if (on && s.arpT < t) s.arpT = t; }
      const end = Math.min(t + ev.dur, s.arpOffAt);
      for (let a = s.arpT; a < end; a = s.arpT) {
        g.arp.frequency.setValueAtTime(mtof(song.root + 12 + ev.chord[s.arpStep++ % 3]), Math.max(a, t));
        s.arpT = a + 0.022;
      }
    }

    if (ev.kick && g.kick) {
      const f = g.kick.frequency;
      f.cancelScheduledValues(t); f.setValueAtTime(g.kickHz + 120, t); f.setTargetAtTime(g.kickHz, t, 1 / 40);
      strike(g.kickEnv.gain, t, 0.55, 1 / 14);
    }
    if (ev.snare && g.snareEnv) { strike(g.snareEnv.gain, t, 1, 1 / 18); strike(g.snareTone.gain, t, 0.5, 1 / 35); }
    if (ev.hat > 0 && g.hatEnv) strike(g.hatEnv.gain, t, 1, ev.hat);
  }

  function intensityOf(s) {
    let v = 0;
    try { v = s.intensityFn ? +s.intensityFn() : 0; } catch (e) { v = 0; }
    return v >= 0 ? Math.min(1, v) : 0;
  }

  /** Vorausschauend planen; führt nebenbei die Taktuhr (s.marks) mit. */
  function pump() {
    const s = session; if (!s || paused) return;
    const t = now();
    // nach gedrosseltem Timer (Tab im Hintergrund) nichts nachholen
    if (s.nextT < t - 0.05) {
      s.nextT = t + 0.02;
      if (s.arpT < s.nextT) s.arpT = s.nextT;
    }
    while (s.nextT < t + LOOKAHEAD) {
      let dur, bpm;
      if (s.song.ambient) {
        bpm = s.song.bpm + (s.song.bpmMax - s.song.bpm) * intensityOf(s);
        dur = 0.05;
      } else {
        const ev = s.seq.step(intensityOf(s));
        dur = ev.dur; bpm = ev.bpm;
        if (s.graph) scheduleEvent(s, ev, s.nextT);
      }
      s.marks.push({ t: s.nextT, beat: s.nextBeat, bpm });
      s.nextBeat += dur * bpm / 60;
      s.nextT += dur;
    }
    while (s.marks.length > 2 && s.marks[1].t < t - 1) s.marks.shift();
  }

  function startSession(song, intensityFn) {
    const s = session = {
      song, intensityFn, graph: null, seq: null, marks: [], nextBeat: 0, nextT: 0, start: now(),
      sparkState: 0, harmState: 0, arpState: 0, arpStep: 0, arpT: 0, arpOffAt: 0
    };
    if (!song) return;
    try {
      s.seq = createSequencer(song);
      if (ac) s.graph = buildGraph(song);
    } catch (e) {
      if (root.console) root.console.warn('GameAudio: Lied nicht abspielbar', e);
      if (!s.seq) { s.song = null; return; }
      s.graph = null;
    }
    s.nextT = now() + 0.06;
    timer = setInterval(pump, INTERVAL);
    pump();
  }

  function endSession(fade) {
    if (timer !== null) clearInterval(timer);
    timer = null;
    if (session && session.graph) destroyGraph(session.graph, fade);
    session = null;
  }

  function stopSfx() {
    sfxLive.splice(0).forEach(src => { try { src.stop(); } catch (e) { /* schon beendet */ } });
  }

  function unpause() {
    if (!paused) return;
    paused = false;
    if (ac) ac.resume();
    else if (session) {
      const d = clock() - pauseAt;
      session.start += d; session.nextT += d; session.marks.forEach(m => m.t += d);
    }
  }

  const GameAudio = {
    unlock() {
      const had = !!ac;
      if (!ensureContext()) return;
      if (!paused && ac.state !== 'running') { const p = ac.resume(); if (p && p.catch) p.catch(() => {}); }
      // Lief das Lied schon ohne Kontext (nur Uhr), jetzt mit Ton neu beginnen
      if (!had && session && session.song) { const { song, intensityFn } = session; endSession(0); startSession(song, intensityFn); }
    },
    play(song, intensityFn) {
      endSession(0.15);
      if (paused) { stopSfx(); unpause(); }
      startSession(song || null, intensityFn);
    },
    stop() {
      if (paused) { stopSfx(); unpause(); }
      endSession(0.25);
    },
    pause() {
      if (paused) return;
      pauseAt = clock(); paused = true;
      if (ac) ac.suspend();
    },
    resume() {
      unpause();
      pump();
    },
    beat() {
      const s = session; if (!s) return 0;
      // ohne Lied wie GameHost: 2 Schläge je Sekunde
      if (!s.song) return (now() - s.start) * 2;
      const t = now() - (ac ? (ac.outputLatency || 0) + (ac.baseLatency || 0) : 0);
      let m = s.marks[0]; if (!m) return 0;
      for (let i = s.marks.length - 1; i >= 0; i--) if (s.marks[i].t <= t) { m = s.marks[i]; break; }
      return m.beat + (t - m.t) * m.bpm / 60;
    },
    sfx(d) {
      if (!ac || !d || paused || !(d.dur > 0)) return;
      let buf = sfxCache.get(d);
      if (!buf) {
        const data = sfxData.get(d) || renderSfx(d); sfxData.delete(d);
        buf = ac.createBuffer(1, data.length, SR);
        buf.getChannelData(0).set(data);
        sfxCache.set(d, buf);
      }
      if (sfxLive.length >= 12) { try { sfxLive.shift().stop(); } catch (e) { /* schon beendet */ } }
      const src = ac.createBufferSource();
      src.buffer = buf; src.connect(sfxVol);
      src.onended = () => { src.disconnect(); const i = sfxLive.indexOf(src); if (i >= 0) sfxLive.splice(i, 1); };
      sfxLive.push(src); src.start();
    },
    /** Klänge vorab berechnen, damit der erste Einsatz im Spiel nicht ruckelt; einer je Zeitscheibe */
    prepare(list) {
      const todo = (list || []).filter(d => d && d.dur > 0 && !sfxCache.has(d) && !sfxData.has(d));
      const step = () => { const d = todo.shift(); if (!d) return; if (!sfxData.has(d) && !sfxCache.has(d)) sfxData.set(d, renderSfx(d)); setTimeout(step, 20); };
      if (todo.length) setTimeout(step, 0);
    },
    setVolume(music, sfx) {
      if (music >= 0) { volMusic = +music; if (musicVol) musicVol.gain.value = volMusic; }
      if (sfx >= 0) { volSfx = +sfx; if (sfxVol) sfxVol.gain.value = volSfx; }
    },
    // nur für Tests
    _createSequencer: createSequencer, _random: KRandom, _renderSfx: renderSfx
  };
  root.GameAudio = GameAudio;
})();
