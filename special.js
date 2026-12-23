"use strict";
// Joyplosion Arcade – Spezialmusik „Shape Runner“ (Synth-Metal), übertragen aus SoundEngine.kt (MODE_PLAY).
(function () {
  const root = typeof window !== 'undefined' ? window : globalThis;

  // ======================================================================
  // Komposition (rein, ohne WebAudio)
  // ======================================================================
  const BAR = 16, BARS = 8, REST = -1, HOLD = -2;
  const BPM_MIN = 132, BPM_MAX = 180;
  const MIN = [0, 3, 7], MAJ = [0, 4, 7], DOM7 = [0, 4, 7, 10];
  const ch = (r, ints) => ({ root: r, ints });              // root = Halbtöne über E
  const PROGRESSIONS = [
    [ch(0, MIN), ch(8, MAJ), ch(5, MIN), ch(7, DOM7)],      // Em C  Am B7
    [ch(0, MIN), ch(10, MAJ), ch(8, MAJ), ch(7, DOM7)],     // Em D  C  B7
    [ch(0, MIN), ch(1, MAJ), ch(7, DOM7), ch(0, MIN)],      // Em F  B7 Em
    [ch(0, MIN), ch(5, MIN), ch(7, DOM7), ch(0, MIN)],      // Em Am B7 Em
    [ch(0, MIN), ch(3, MAJ), ch(10, MAJ), ch(7, DOM7)]      // Em G  D  B7
  ];
  const SCALE_PCS = [0, 2, 3, 5, 7, 8, 11];                 // e-harmonisch-Moll
  const SCALE = [];
  for (let m = 64; m <= 91; m++) if (SCALE_PCS.includes((m - 64) % 12)) SCALE.push(m);
  const PATTERNS = [
    'x.xxx.xxx.xxx.xx',   // Galopp
    'x.x.x.x.x.x.x.x.',   // Achtel
    'x..x..x.x..x..xx'    // synkopiert
  ].map(s => Array.from(s, c => c === 'x'));

  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  /** step(intensität, punkte) liefert die Ereignisse des nächsten Sechzehntels (entspricht onTick + Tempo). */
  function createSequencer(random) {
    const rand = random || Math.random;
    const nextInt = (from, until) => until === undefined ? Math.floor(rand() * from) : from + Math.floor(rand() * (until - from));
    const melody = new Array(BARS * BAR).fill(0);
    let prog = PROGRESSIONS[0], pattern = 0, tick = 0;

    const pcsOf = c => c.ints.map(i => (c.root + i) % 12);
    const isTone = (pcs, m) => pcs.includes((m - 64 + 120) % 12);
    function nearestChordTone(pcs, around) {
      let best = 76, bestD = 999;
      for (let m = 64; m <= 88; m++) if (isTone(pcs, m) && Math.abs(m - around) < bestD) { bestD = Math.abs(m - around); best = m; }
      return best;
    }
    function scaleIndex(note) {
      let i = 0, bestD = 999;
      SCALE.forEach((n, k) => { const d = Math.abs(n - note); if (d < bestD) { bestD = d; i = k; } });
      return i;
    }
    const STEPS = [-2, -1, -1, 1, 1, 2];
    const stepScale = prev => SCALE[clamp(scaleIndex(prev) + STEPS[nextInt(6)], 0, SCALE.length - 1)];

    function genBar(bar, prev) {
      const pcs = pcsOf(prog[bar % 4]), base = bar * BAR, kind = nextInt(10);
      if (kind <= 2) {                      // Arpeggio-Sweep in Sechzehnteln, auf und ab
        const tones = [];
        for (let m = 64; m <= 91; m++) if (isTone(pcs, m)) tones.push(m);
        let i = 0;
        tones.forEach((n, k) => { if (Math.abs(n - prev) < Math.abs(tones[i] - prev)) i = k; });
        i = clamp(i, 0, Math.max(0, tones.length - 8));
        for (let s = 0; s < 16; s++) melody[base + s] = tones[clamp(s < 8 ? i + s : i + 15 - s, 0, tones.length - 1)];
        return melody[base + 15];
      }
      if (kind <= 7) {                      // Achtel-Melodie
        for (let s = 0; s < 16; s++) {
          if (s % 2 === 1) {
            if (rand() < 0.22) { prev = stepScale(prev); melody[base + s] = prev; } else melody[base + s] = HOLD;
            continue;
          }
          const r = rand();
          if (s % 4 === 0 && r < 0.9) { prev = nearestChordTone(pcs, prev + nextInt(-4, 5)); melody[base + s] = prev; }
          else if (r < 0.6) { prev = stepScale(prev); melody[base + s] = prev; }
          else melody[base + s] = r < 0.88 ? HOLD : REST;
        }
        return prev;
      }
      // Lang gehaltener Ton, dann Skalenlauf abwärts
      melody[base] = nearestChordTone(pcs, prev + 5);
      for (let s = 1; s < 12; s++) melody[base + s] = HOLD;
      let idx = scaleIndex(melody[base]);
      for (let s = 12; s < 16; s++) { idx = Math.max(0, idx - 1); melody[base + s] = SCALE[idx]; }
      return melody[base + 15];
    }
    function genCadence(bar) {
      const base = bar * BAR, pcs = pcsOf(prog[3]);
      for (let s = 0; s < 8; s++) melody[base + s] = s % 2 === 0 ? nearestChordTone(pcs, 79 - s) : HOLD;
      [71, 72, 75, 76, 76].forEach((n, i) => { melody[base + 8 + i] = n; });   // Leitton dis → e
      for (let s = 13; s < 16; s++) melody[base + s] = HOLD;
    }
    function newPhrase() {
      prog = PROGRESSIONS[nextInt(PROGRESSIONS.length)];
      pattern = nextInt(PATTERNS.length);
      let prev = 76;
      for (let bar = 0; bar < 4; bar++) prev = genBar(bar, prev);
      for (let i = 0; i < 4 * BAR; i++) melody[4 * BAR + i] = melody[i];
      genBar(6, prev);
      genCadence(7);
    }
    newPhrase();

    function step(intensity, score) {
      let it = +intensity; if (!(it >= 0)) it = 0; if (it > 1) it = 1;
      const sc = score > 0 ? +score : 0;
      const bt = tick % BAR, bar = Math.floor(tick / BAR) % BARS;
      if (bt === 0 && bar === 0 && tick > 0) newPhrase();
      const c = prog[bar % 4], bpm = BPM_MIN + it * (BPM_MAX - BPM_MIN);
      const ev = {
        tick, bar, bt, bpm, dur: 15 / bpm, chord: c, pad: null, crash: bt === 0 && bar === 0,
        kick: 0, snare: bt === 4 || bt === 12, hat: 0, gtr: null, bass: null, lead: null, arp: sc >= 6
      };
      if (bt === 0) ev.pad = [0, 1, 2].map(k => 52 + c.root + c.ints[k] - (c.root > 6 ? 12 : 0));
      if (sc >= 12) ev.kick = bt % 4 === 0 ? 1 : 0.6;     // Double-Bass in Sechzehnteln
      else if (bt === 0 || bt === 8 || (bt === 10 && bar % 2 === 1) || (sc >= 4 && bt === 6)) ev.kick = 1;
      if (bt % 2 === 0 || sc >= 20) ev.hat = bt % 4 === 2 ? 0.05 : 0.025;
      if (PATTERNS[pattern][bt]) {
        let r = 40 + c.root; if (r > 47) r -= 12;
        ev.gtr = { notes: [r, r + 7, r + 12], open: bt === 0 && bar % 4 === 0 };
        ev.bass = r - 12;
      }
      const n = melody[bar * BAR + bt];
      if (n !== HOLD) ev.lead = n;                       // MIDI-Nummer, REST (-1) oder null = aushalten
      tick++;
      return ev;
    }
    return { step, melody };
  }

  // ======================================================================
  // Klangerzeugung: dauerhafte Stimmen je Lauf, pro Note nur Automation
  // ======================================================================
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
  const VIB_CENTS = 1200 * Math.log2(1.012);

  function buildGraph(ac) {
    const nodes = [], sources = [];
    const keep = n => (nodes.push(n), n);
    const gain = (v, ...to) => { const g = keep(ac.createGain()); g.gain.value = v; to.forEach(t => g.connect(t)); return g; };
    const source = s => { sources.push(s); s.start(); return s; };
    const osc = (type, hz, to) => {
      const o = keep(ac.createOscillator());
      if (typeof type === 'string') o.type = type; else o.setPeriodicWave(type);
      o.frequency.value = hz; if (to) o.connect(to);
      return source(o);
    };
    // Ein-Pol-Koeffizient des Originals (44,1 kHz) auf die Rate des Kontexts umrechnen
    const coef = c => 1 - Math.pow(1 - c, 44100 / ac.sampleRate);
    const iir = (b, a, to) => { const f = keep(ac.createIIRFilter(b, a)); f.connect(to); return f; };
    const lowpass1 = (c, to) => { const k = coef(c); return iir([k, 0], [1, k - 1], to); };
    const shaper = (fn, to) => {
      const s = keep(ac.createWaveShaper()), curve = new Float32Array(4097);
      for (let i = 0; i < curve.length; i++) curve[i] = fn(i / 2048 - 1);
      s.curve = curve; s.connect(to); return s;
    };
    const biquad = (hz, to) => {                          // wie zwei Ein-Pol-Tiefpässe (Q = 0,5)
      const f = keep(ac.createBiquadFilter()); f.type = 'lowpass'; f.Q.value = -6.02; f.frequency.value = hz; f.connect(to); return f;
    };

    // Summe wie im Original: tanh(0,8·x)
    const out = gain(1, ac.destination), sat = shaper(x => Math.tanh(x * 4 * 0.8) * 0.916, out);
    const sum = gain(0.25, sat), merger = keep(ac.createChannelMerger(2));
    merger.connect(sum);
    const L = gain(1), R = gain(1);
    L.connect(merger, 0, 0); R.connect(merger, 0, 1);
    const center = gain(1, L, R);
    const pan = (l, r) => gain(1, gain(l, L), gain(r, R));
    const g = { out, sources, nodes };

    const nb = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const noise = keep(ac.createBufferSource()); noise.buffer = nb; noise.loop = true; source(noise);

    // Kick mit Anschlagklick
    g.kickEnv = gain(0, gain(0.95, center));
    g.kick = osc('sine', 48, g.kickEnv);
    g.clickEnv = gain(0, gain(0.38, center));
    noise.connect(g.clickEnv);

    // Snare: Rauschen (n − 0,5·Tiefpass) + 200-Hz-Körper
    const snareOut = gain(0.32, center), a = coef(0.35);
    g.snareEnv = gain(0, snareOut);
    noise.connect(iir([1 - 0.5 * a, a - 1], [1, a - 1], g.snareEnv));
    g.snareTone = gain(0, snareOut);
    osc('sine', 200, g.snareTone);

    // Hi-Hat und Crash: Rauschen minus Tiefpass
    const highpass = (c, to) => { const k = coef(c); return iir([1 - k, k - 1], [1, k - 1], to); };
    g.hatEnv = gain(0, pan(0.07, 0.11));
    noise.connect(highpass(0.6, g.hatEnv));
    g.crashEnv = gain(0, gain(0.09, center));
    noise.connect(highpass(0.4, g.crashEnv));

    // Pumpen: die Kick drückt Gitarre, Bass, Pad und Arpeggio weg
    g.duck = [gain(1, center), gain(1, pan(1.2, 0.8)), gain(1, pan(0.7, 1.3))];
    const [duckC, duckPad, duckArp] = g.duck;

    // Gitarre: 6 verstimmte Sägezähne → Palm-Mute-Filter → Verzerrung → Hüllkurve
    g.gtrEnv = gain(0, gain(0.24, duckC));
    g.gtrFilter = biquad(300, gain(1 / 6, shaper(x => Math.tanh(x * 6 * 3.5), g.gtrEnv)));
    g.gtr = [];
    for (let k = 0; k < 6; k++) g.gtr.push(osc('sawtooth', 82.4 * (k < 3 ? 1.004 : 0.996), g.gtrFilter));

    // Bass: Sinus + halber Sägezahn → Tiefpass → Sättigung
    const re = new Float32Array(64), im = new Float32Array(64);
    for (let n = 1; n < 64; n++) im[n] = -1 / (Math.PI * n);
    im[1] += 1;
    g.bassEnv = gain(0, gain(0.45, duckC));
    const bassPre = gain(0.5, shaper(x => Math.tanh(x * 2 * 1.8), g.bassEnv));
    g.bass = osc(ac.createPeriodicWave(re, im, { disableNormalization: true }), 41.2, lowpass1(0.06, bassPre));

    // Pad („Chor“): 9 verstimmte Sägezähne, Filter atmet mit 0,2 Hz
    const padFilter = biquad(280, gain(0.55 * 0.035, duckPad));
    osc('sine', 0.2, gain(110, padFilter.frequency));
    g.pad = [];
    for (let k = 0; k < 9; k++) g.pad.push(osc('sawtooth', 165 * (1 + (k % 3 - 1) * 0.006), padFilter));

    // C64-Arpeggio (ab 6 Punkten)
    g.arpOn = gain(0, gain(0.035, duckArp));
    g.arp = osc('square', 659.3, g.arpOn);

    // Lead: Pulswelle mit wandernder Breite (Sägezahn + Versatz → Schwelle)
    g.leadEnv = gain(0, gain(0.16, center));
    const pulse = shaper(x => x < 0 ? 1 : -1, lowpass1(0.35, g.leadEnv));
    g.lead = osc('sawtooth', 659.3, pulse);
    const offset = keep(ac.createConstantSource()); offset.offset.value = 0.5; offset.connect(pulse); source(offset);
    osc('sine', 0.7, gain(-0.2, pulse));
    g.vibDepth = gain(0, g.lead.detune);
    osc('sine', 6.2, g.vibDepth);

    // Ping-Pong-Echo (punktierte Achtel) nur für die Melodie
    g.dl = keep(ac.createDelay(1)); g.dr = keep(ac.createDelay(1));
    g.delayTarget = g.dl.delayTime.value = g.dr.delayTime.value = 0.3;
    g.leadEnv.connect(gain(0.16, g.dl));
    g.dl.connect(gain(0.38, g.dr)); g.dr.connect(gain(0.38, g.dl));
    g.dl.connect(gain(0.4, L)); g.dr.connect(gain(0.4, R));
    return g;
  }

  /** Sprung auf peak (mit kurzem Anstieg), dann exponentiell mit Zeitkonstante tau ausklingen. */
  function strike(p, t, peak, tau, attack) {
    p.cancelScheduledValues(t);
    if (attack) { p.setTargetAtTime(peak, t, attack / 3); p.setTargetAtTime(0, t + attack, tau); }
    else { p.setValueAtTime(peak, t); p.setTargetAtTime(0, t, tau); }
  }
  function glide(p, t, from, to, tau) { p.cancelScheduledValues(t); p.setValueAtTime(from, t); p.setTargetAtTime(to, t, tau); }

  function scheduleEvent(s, ev, t) {
    const g = s.graph;
    const delay = Math.min(0.42, 0.75 * 60 / ev.bpm);
    if (Math.abs(delay - g.delayTarget) > 0.001) {
      g.delayTarget = delay;
      g.dl.delayTime.setTargetAtTime(delay, t, 1.13); g.dr.delayTime.setTargetAtTime(delay, t, 1.13);
    }
    if (ev.kick) {
      glide(g.kick.frequency, t, 188, 48, 1 / 45);
      strike(g.kickEnv.gain, t, ev.kick, 1 / 14);
      strike(g.clickEnv.gain, t, ev.kick, 1 / 300);
      g.duck.forEach(d => glide(d.gain, t, 1 - 0.35 * ev.kick, 1, 1 / 12));
    }
    if (ev.snare) { strike(g.snareEnv.gain, t, 1, 1 / 15); strike(g.snareTone.gain, t, 0.6, 1 / 30); }
    if (ev.hat) strike(g.hatEnv.gain, t, 1, ev.hat);
    if (ev.crash) strike(g.crashEnv.gain, t, 1, 1 / 2.6);
    if (ev.gtr) {
      for (let k = 0; k < 6; k++) g.gtr[k].frequency.setValueAtTime(mtof(ev.gtr.notes[k % 3]) * (k < 3 ? 1.004 : 0.996), t);
      // Ein-Pol-Koeffizienten des Originals als Grenzfrequenz: offen 3000→740 Hz, gedämpft 1750→290 Hz
      if (ev.gtr.open) glide(g.gtrFilter.frequency, t, 3000, 740, 1 / 6);
      else glide(g.gtrFilter.frequency, t, 1750, 290, 1 / 30);
      strike(g.gtrEnv.gain, t, 1, ev.gtr.open ? 1 / 3 : 1 / 16, 0.002);
    }
    if (ev.bass !== null) {
      g.bass.frequency.setValueAtTime(mtof(ev.bass), t);
      strike(g.bassEnv.gain, t, 1, 1 / 7, 0.0025);
    }
    if (ev.pad) for (let k = 0; k < 9; k++) g.pad[k].frequency.setValueAtTime(mtof(ev.pad[Math.floor(k / 3)]) * (1 + (k % 3 - 1) * 0.006), t);

    if (ev.lead !== null) {
      const p = g.leadEnv.gain;
      p.cancelScheduledValues(t);
      if (ev.lead === REST) p.setTargetAtTime(0, t, 0.023);
      else {
        const f = g.lead.frequency, v = g.vibDepth.gain;
        f.cancelScheduledValues(t);
        if (s.leadStarted) f.setTargetAtTime(mtof(ev.lead), t, 0.0057);   // Portamento
        else { f.setValueAtTime(mtof(ev.lead), t); s.leadStarted = true; }
        p.setTargetAtTime(1, t, 0.0023);
        v.cancelScheduledValues(t); v.setValueAtTime(0, t); v.setValueAtTime(0, t + 0.18); v.linearRampToValueAtTime(VIB_CENTS, t + 0.513);
      }
    }

    // Arpeggio: Notenwechsel alle 20 ms
    if (ev.arp !== s.arpState) { s.arpState = ev.arp; g.arpOn.gain.setTargetAtTime(ev.arp ? 1 : 0, t, 0.227); }
    if (s.arpT < t) s.arpT = t;
    if (ev.arp) {
      const c = ev.chord;
      for (; s.arpT < t + ev.dur; s.arpT += 0.02) g.arp.frequency.setValueAtTime(mtof(76 + c.root + c.ints[s.arpStep++ % c.ints.length]), s.arpT);
    }
  }

  // ======================================================================
  // Wiedergabe
  // ======================================================================
  const LOOKAHEAD = 0.2, INTERVAL = 25;
  let own = null, session = null, timer = null, paused = false, pauseAt = 0, volume = 1, listening = false;

  const clock = () => (root.performance && root.performance.now ? root.performance.now() : Date.now()) / 1000;
  const quiet = p => { if (p && p.catch) p.catch(() => {}); };

  /** AudioContext von audio.js, falls er zugänglich ist, sonst ein eigener; null = stumm. */
  function context() {
    const ga = root.GameAudio, shared = ga && (ga.context || ga.ctx);
    if (shared && shared.createGain) return shared;
    if (!own) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      try { own = new AC({ latencyHint: 'interactive' }); } catch (e) { own = null; }
    }
    return own;
  }
  const wake = () => {
    const s = session;
    if (s && s.ac && !paused && s.ac.state !== 'running') quiet(s.ac.resume());
  };
  /** Browser erlauben Ton erst nach einer Berührung. */
  function listen() {
    if (listening || !root.addEventListener) return;
    listening = true;
    ['pointerdown', 'touchend', 'keydown'].forEach(n => root.addEventListener(n, wake, true));
  }

  const now = s => s.ac ? s.ac.currentTime : (paused ? pauseAt : clock());
  function read(fn) {
    let v = 0;
    try { v = fn ? +fn() : 0; } catch (e) { v = 0; }
    return v >= 0 ? v : 0;
  }

  function pump() {
    const s = session; if (!s || paused) return;
    const t = now(s);
    if (s.nextT < t - 0.05) s.nextT = t + 0.02;          // nach gedrosseltem Timer nichts nachholen
    while (s.nextT < t + LOOKAHEAD) {
      const ev = s.seq.step(read(s.intensityFn), read(s.scoreFn));
      if (s.graph) scheduleEvent(s, ev, s.nextT);
      s.marks.push({ t: s.nextT, beat: s.nextBeat, bpm: ev.bpm });
      s.nextBeat += 0.25;
      s.nextT += ev.dur;
    }
    while (s.marks.length > 2 && s.marks[1].t < t - 1) s.marks.shift();
  }

  const newState = graph => ({ graph, leadStarted: false, arpState: false, arpStep: 0, arpT: 0 });

  const SpecialMusic = {
    start(key, intensityFn, scoreFn) {
      if (key !== 'shaperunner') return;
      this.stop();
      const ac = context();
      let graph = null;
      if (ac) {
        try { graph = buildGraph(ac); graph.out.gain.value = volume; }
        catch (e) { graph = null; if (root.console) root.console.warn('SpecialMusic: kein Ton', e); }
      }
      session = Object.assign(newState(graph), {
        ac: graph ? ac : null, seq: createSequencer(), intensityFn, scoreFn, marks: [], nextBeat: 0, nextT: 0
      });
      if (graph) { listen(); wake(); }
      session.nextT = now(session) + 0.06;
      timer = setInterval(pump, INTERVAL);
      pump();
    },
    stop() {
      const s = session, wasPaused = paused;
      if (timer !== null) clearInterval(timer);
      timer = null; session = null; paused = false;
      if (!s || !s.graph) return;
      const g = s.graph, t = s.ac.currentTime, fade = wasPaused ? 0 : 0.25;
      g.out.gain.cancelScheduledValues(t);
      g.out.gain.setValueAtTime(wasPaused ? 0 : volume, t);
      if (fade) g.out.gain.linearRampToValueAtTime(0, t + fade);
      let left = g.sources.length;
      const clean = () => { if (--left <= 0) g.nodes.forEach(n => n.disconnect()); };
      g.sources.forEach(o => { o.onended = clean; o.stop(t + fade + 0.02); });
      if (wasPaused && s.ac === own) quiet(own.resume());   // sonst enden die Quellen nie
    },
    pause() {
      const s = session; if (!s || paused) return;
      pauseAt = clock(); paused = true;
      if (!s.ac) return;
      if (s.ac === own) quiet(own.suspend());
      else s.graph.out.gain.setValueAtTime(0, s.ac.currentTime);
    },
    resume() {
      const s = session; if (!s || !paused) return;
      paused = false;
      if (!s.ac) {
        const d = clock() - pauseAt;
        s.nextT += d; s.marks.forEach(m => { m.t += d; });
      } else if (s.ac === own) quiet(own.resume());
      else s.graph.out.gain.setValueAtTime(volume, s.ac.currentTime);
      pump();
    },
    beat() {
      const s = session; if (!s) return -1;
      const t = now(s) - (s.ac ? (s.ac.outputLatency || 0) + (s.ac.baseLatency || 0) : 0);
      let m = s.marks[0]; if (!m) return 0;
      for (let i = s.marks.length - 1; i >= 0; i--) if (s.marks[i].t <= t) { m = s.marks[i]; break; }
      return m.beat + (t - m.t) * m.bpm / 60;
    },
    setVolume(v) {
      if (!(v >= 0)) return;
      volume = +v;
      if (session && session.graph) session.graph.out.gain.setValueAtTime(volume, session.ac.currentTime);
    },
    // nur für Tests
    _createSequencer: createSequencer,
    _render(ac, seconds, intensity, score, random) {
      const s = newState(buildGraph(ac)), seq = createSequencer(random);
      for (let t = 0.02; t < seconds;) { const ev = seq.step(intensity, score); scheduleEvent(s, ev, t); t += ev.dur; }
    }
  };
  root.SpecialMusic = SpecialMusic;
  if (typeof module !== 'undefined' && module.exports) module.exports = SpecialMusic;
})();
