package de.loom.shaperunner

import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import java.util.concurrent.ConcurrentLinkedQueue
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.tanh
import kotlin.random.Random

/**
 * Echtzeit-Synthesizer im Stil von Synth-Metal / Chiptune
 * (angelehnt an den VirtuaVerse-Soundtrack von Master Boot Record – eigene Komposition, keine Samples):
 * - neoklassische Harmonik in e-harmonisch-Moll (inkl. phrygischer/neapolitanischer Wendungen)
 * - verzerrte Power-Chord-„Gitarre“ mit Galopp-Rhythmus und Palm-Mute-Filter
 * - Chiptune-Pulse-Lead mit Arpeggio-Läufen, C64-artiges Akkord-Arpeggio
 * - Metal-Drums mit Double-Bass ab höherem Punktestand, Synth-Pad als „Chor“
 * Das Tempo steigt linear mit der Spielgeschwindigkeit (132 → 180 BPM).
 */
class SoundEngine : Runnable {

    companion object {
        const val SR = 44100
        const val SFX_JUMP = 1
        const val SFX_DOUBLE = 2
        const val SFX_EXPLODE = 3
        const val SFX_DEATH = 4
        const val SFX_RECORD_LOCAL = 5      // "Wohoooo!"
        const val SFX_RECORD_GLOBAL = 6     // "Woohoo-hoo-hooo – yeaaah!"

        const val MODE_MENU = 0
        const val MODE_PLAY = 1
        const val MODE_OVER = 2
        const val MODE_PAUSE = 3
        const val MODE_TEST = 4      // Vorlesetest: Musik wie Tonband anhalten

        private const val TPB = 4                // Sechzehntel pro Schlag
        private const val TPBAR = TPB * 4
        private const val BARS = 8
        private const val TWO_PI = (2.0 * PI).toFloat()
        private const val INV_SR = 1f / SR
        const val BPM_MIN = 132f
        const val BPM_MAX = 180f
    }

    // ---------- Steuerung aus dem Spiel ----------
    @Volatile var mode = MODE_MENU
    @Volatile var speedFactor = 1f
    @Volatile var score = 0
    /** 0..1 aus dem Minispiel (Tempo/Schichten der Chip-Musik). */
    @Volatile var intensity = 0f
    @Volatile private var chipMusic: de.loom.shaperunner.arcade.ChipMusic? = null
    private val synth = de.loom.shaperunner.arcade.SfxSynth()
    private val defQueue = ConcurrentLinkedQueue<de.loom.shaperunner.arcade.SfxDef>()

    /** Soundtrack wechseln: null = Synth-Metal (Shape Runner), sonst Chip-Musik aus dem Song. */
    fun setSong(song: de.loom.shaperunner.arcade.Song?) {
        chipMusic = song?.let { de.loom.shaperunner.arcade.ChipMusic(it) }
    }

    /** Hörbare Taktposition (Schläge seit Songstart), um ca. 0,12 s Ausgabelatenz korrigiert; -1 ohne Chip-Musik. */
    fun audibleBeat(): Float {
        val c = chipMusic ?: return -1f
        return (c.beatPos - 0.12 * c.curBpm / 60.0).toFloat()
    }

    /** Aktuelles Tempo der Chip-Musik in Schlägen pro Minute. */
    fun chipBpm(): Float = chipMusic?.curBpm ?: 120f

    /** Soundeffekt eines Minispiels abspielen. */
    fun play(def: de.loom.shaperunner.arcade.SfxDef) {
        if (running && defQueue.size < 24) defQueue.add(def)
    }
    private val sfxQueue = ConcurrentLinkedQueue<Int>()

    @Volatile private var running = false
    @Volatile private var thread: Thread? = null
    private val rnd = Random(System.nanoTime())

    fun trigger(id: Int) {
        if (running && sfxQueue.size < 16) sfxQueue.add(id)
    }

    fun start() {
        if (running) return
        running = true
        val t = Thread(this, "Synth"); t.priority = Thread.MAX_PRIORITY; thread = t; t.start()
    }

    fun stop() {
        running = false
        val t = thread ?: return
        thread = null
        // Nicht auf das Ende warten: der Ton-Thread beendet sich nach dem laufenden Block selbst
        try { t.join(40) } catch (_: InterruptedException) { }
        sfxQueue.clear()
    }

    // =====================================================================
    // Harmonik & Komposition
    // =====================================================================

    private class Chord(val root: Int, val ints: IntArray)     // root = Halbtöne über E
    private val MIN = intArrayOf(0, 3, 7)
    private val MAJ = intArrayOf(0, 4, 7)
    private val DOM7 = intArrayOf(0, 4, 7, 10)

    private val progressions = arrayOf(
        arrayOf(Chord(0, MIN), Chord(8, MAJ), Chord(5, MIN), Chord(7, DOM7)),   // Em  C   Am  B7
        arrayOf(Chord(0, MIN), Chord(10, MAJ), Chord(8, MAJ), Chord(7, DOM7)),  // Em  D   C   B7  (andalusisch)
        arrayOf(Chord(0, MIN), Chord(1, MAJ), Chord(7, DOM7), Chord(0, MIN)),   // Em  F   B7  Em  (phrygisch/neapolitanisch)
        arrayOf(Chord(0, MIN), Chord(5, MIN), Chord(7, DOM7), Chord(0, MIN)),   // Em  Am  B7  Em
        arrayOf(Chord(0, MIN), Chord(3, MAJ), Chord(10, MAJ), Chord(7, DOM7))   // Em  G   D   B7
    )
    private var prog = progressions[0]
    private val scalePcs = intArrayOf(0, 2, 3, 5, 7, 8, 11)          // e-harmonisch-Moll
    private val scaleNotes: IntArray = (64..91).filter { scalePcs.contains((it - 64) % 12) }.toIntArray()
    private val melody = IntArray(BARS * TPBAR)                       // -1 Pause, -2 halten
    private var guitarPattern = 0

    private val gallop = booleanArrayOf(true, false, true, true, true, false, true, true, true, false, true, true, true, false, true, true)
    private val chug8 = BooleanArray(16) { it % 2 == 0 }
    private val syncop = booleanArrayOf(true, false, false, true, false, false, true, false, true, false, false, true, false, false, true, true)
    private val patterns = arrayOf(gallop, chug8, syncop)

    private fun mtof(m: Float) = 440f * 2f.pow((m - 69f) / 12f)
    private fun chordPcs(c: Chord) = IntArray(c.ints.size) { (c.root + c.ints[it]) % 12 }

    private fun newPhrase() {
        prog = progressions[rnd.nextInt(progressions.size)]
        guitarPattern = rnd.nextInt(patterns.size)
        var prev = 76
        for (bar in 0 until 4) prev = genBar(bar, prev)
        for (i in 0 until 4 * TPBAR) melody[4 * TPBAR + i] = melody[i]   // Wiederholung …
        genBar(6, prev)                                                // … mit Variation
        genCadence(7)
    }

    private fun chordTones(pcs: IntArray): IntArray =
        (64..91).filter { pcs.contains((it - 64 + 120) % 12) }.toIntArray()

    private fun genBar(bar: Int, startPrev: Int): Int {
        val pcs = chordPcs(prog[bar % 4])
        val base = bar * TPBAR
        var prev = startPrev
        when (rnd.nextInt(10)) {
            in 0..2 -> {
                // Neoklassischer Arpeggio-Sweep in Sechzehnteln (auf und ab)
                val tones = chordTones(pcs)
                var i = tones.indices.minByOrNull { abs(tones[it] - prev) } ?: 0
                i = i.coerceIn(0, max(0, tones.size - 8))
                for (s in 0 until 16) {
                    val k = if (s < 8) i + s else i + 15 - s
                    melody[base + s] = tones[k.coerceIn(0, tones.size - 1)]
                }
                prev = melody[base + 15]
            }
            in 3..7 -> {
                // Melodie in Achteln, Akkordtöne auf Schwerpunkten, dazwischen Skalenschritte
                for (s in 0 until 16) {
                    if (s % 2 == 1) {
                        melody[base + s] = if (rnd.nextFloat() < 0.22f) stepScale(prev).also { prev = it } else -2
                        continue
                    }
                    val r = rnd.nextFloat()
                    when {
                        s % 4 == 0 && r < 0.9f -> { prev = nearestChordTone(pcs, prev + rnd.nextInt(-4, 5)); melody[base + s] = prev }
                        r < 0.6f -> { prev = stepScale(prev); melody[base + s] = prev }
                        r < 0.88f -> melody[base + s] = -2
                        else -> melody[base + s] = -1
                    }
                }
            }
            else -> {
                // Lang gehaltener Ton, dann Skalenlauf abwärts
                prev = nearestChordTone(pcs, prev + 5)
                melody[base] = prev
                for (s in 1 until 12) melody[base + s] = -2
                var idx = scaleIndex(prev)
                for (s in 12 until 16) { idx = (idx - 1).coerceAtLeast(0); melody[base + s] = scaleNotes[idx] }
                prev = melody[base + 15]
            }
        }
        return prev
    }

    private fun genCadence(bar: Int) {
        val base = bar * TPBAR
        // Schluss über die Dominante, Leitton dis → e
        val run = intArrayOf(71, 72, 75, 76)
        val pcs = chordPcs(prog[3])
        for (s in 0 until 8) melody[base + s] = if (s % 2 == 0) nearestChordTone(pcs, 79 - s) else -2
        for (s in 8 until 12) melody[base + s] = run[s - 8]
        melody[base + 12] = 76
        for (s in 13 until 16) melody[base + s] = -2
    }

    private fun nearestChordTone(pcs: IntArray, around: Int): Int {
        var best = 76; var bestD = 999
        for (m in 64..88) {
            if (!pcs.contains((m - 64 + 120) % 12)) continue
            val d = abs(m - around)
            if (d < bestD) { bestD = d; best = m }
        }
        return best
    }

    private fun scaleIndex(note: Int): Int {
        var i = 0; var bestD = 999
        for (k in scaleNotes.indices) { val d = abs(scaleNotes[k] - note); if (d < bestD) { bestD = d; i = k } }
        return i
    }

    private fun stepScale(prev: Int): Int {
        val i = scaleIndex(prev)
        val step = when (rnd.nextInt(6)) { 0 -> -2; 1, 2 -> -1; 3, 4 -> 1; else -> 2 }
        return scaleNotes[(i + step).coerceIn(0, scaleNotes.size - 1)]
    }

    // =====================================================================
    // Klangerzeuger-Zustand
    // =====================================================================

    private var tick = 0
    private var tickLeft = 0f
    private var rate = 1f
    private var time = 0f
    private var curChord: Chord = progressions[0][0]

    // Drums
    private var kickT = 9f; private var kickPh = 0f; private var kickVol = 1f
    private var snareT = 9f; private var snareLp = 0f
    private var hatT = 9f; private var hatLp = 0f; private var hatDecay = 0.03f
    private var crashT = 9f; private var crashLp = 0f

    // Gitarre (Power Chord, verzerrt)
    private val gtF = FloatArray(3); private val gtPh = FloatArray(6)
    private var gtT = 9f; private var gtLp1 = 0f; private var gtLp2 = 0f; private var gtOpen = false

    // Bass
    private var bassF = 0f; private var bassT = 9f; private var bassPh = 0f; private var bassLp = 0f

    // Lead (Pulse)
    private var leadTarget = 0f; private var leadF = 0f; private var leadPh = 0f
    private var leadGate = 0f; private var leadAmp = 0f; private var leadAge = 0f; private var vibPh = 0f; private var leadLp = 0f

    // C64-Akkord-Arpeggio
    private var chipPh = 0f; private var chipStep = 0; private var chipTimer = 0f; private var chipAmp = 0f

    // Pad („Chor“)
    private val padF = FloatArray(3) { 165f }; private val padPh = FloatArray(9); private var padAmp = 0f; private var padLp = 0f

    // Effekte
    private val dlyLen = (SR * 0.42f).toInt()
    private val dlyL = FloatArray(dlyLen); private val dlyR = FloatArray(dlyLen); private var dlyPos = 0
    private var dlyTime = SR * 0.3f
    private var mLpL1 = 0f; private var mLpL2 = 0f; private var mLpR1 = 0f; private var mLpR2 = 0f
    private var masterCut = 3000f
    private var musicGain = 0f
    private var noiseSeed = 0x1234567

    // SFX
    private class Sfx { var type = 0; var t = 0f; var ph = 0f; var f0 = 0f; var lp = 0f; var hold = 0f; var cnt = 0; var active = false }
    private val sfx = Array(10) { Sfx() }

    private fun noise(): Float {
        var x = noiseSeed
        x = x xor (x shl 13); x = x xor (x ushr 17); x = x xor (x shl 5)
        noiseSeed = x
        return (x and 0xFFFF) / 32768f - 1f
    }

    // =====================================================================
    // Audio-Thread
    // =====================================================================

    override fun run() {
        val minBuf = AudioTrack.getMinBufferSize(SR, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_16BIT)
        val track = try {
            AudioTrack.Builder()
                .setAudioAttributes(
                    AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                        .build()
                )
                .setAudioFormat(
                    AudioFormat.Builder()
                        .setSampleRate(SR)
                        .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO)
                        .build()
                )
                .setBufferSizeInBytes(max(minBuf, 4096 * 4))
                .setTransferMode(AudioTrack.MODE_STREAM)
                .build()
        } catch (e: Exception) {
            running = false
            return
        }

        if (tick == 0) newPhrase()
        val frames = 512
        val buf = ShortArray(frames * 2)
        try {
            track.play()
            val me = Thread.currentThread()
            while (running && thread === me) {
                render(buf, frames)
                track.write(buf, 0, buf.size)
            }
        } catch (_: Exception) {
        } finally {
            try { track.pause(); track.flush(); track.release() } catch (_: Exception) { }
        }
    }

    private fun render(out: ShortArray, frames: Int) {
        while (true) {
            val id = sfxQueue.poll() ?: break
            startSfx(id)
        }
        while (true) {
            val d = defQueue.poll() ?: break
            synth.play(d)
        }
        val m = mode
        val sc = score
        // Tempo linear zur Spielgeschwindigkeit: ×1,0 → 132 BPM, ×2,8 → 180 BPM
        val sf = speedFactor.coerceIn(1f, 2.8f)
        val bpm = BPM_MIN + (sf - 1f) / 1.8f * (BPM_MAX - BPM_MIN)
        val beatSamples = SR * 60f / bpm
        val tickSamples = beatSamples / TPB
        val dlyTarget = min(dlyLen - 2f, beatSamples * 0.75f)      // punktierte Achtel
        val rateTarget = if (m == MODE_OVER) 0.3f else 1f
        val cutTarget = when (m) { MODE_PLAY -> 16000f; MODE_MENU -> 3200f; MODE_PAUSE -> 800f; else -> 1100f }
        val gainTarget = when (m) { MODE_PAUSE -> 0.45f; MODE_OVER -> 0.7f; else -> 1f }
        val padTarget = if (m == MODE_PLAY) 0.55f else 1f
        val chipTarget = if (m == MODE_MENU || (m == MODE_PLAY && sc >= 6)) 1f else 0f

        val tapeTest = m == MODE_TEST
        val chip = chipMusic
        val inten = intensity
        for (i in 0 until frames) {
            // Tonband: im Vorlesetest linear bis zum Stillstand herunterdrehen, danach linear wieder hochfahren
            if (tapeTest) {
                rate = max(0f, rate - 1f / (1.3f * SR))
            } else if (rate < rateTarget) {
                rate = min(rateTarget, rate + 1f / (0.9f * SR))
            } else {
                rate += (rateTarget - rate) * 0.00004f
            }
            masterCut += (cutTarget - masterCut) * 0.00008f
            val gT = if (tapeTest) (if (rate < 0.03f) 0f else 1f) else gainTarget
            musicGain += (gT - musicGain) * 0.0004f
            padAmp += (padTarget - padAmp) * 0.00005f
            chipAmp += (chipTarget - chipAmp) * 0.0001f
            time += INV_SR

            var l: Float; var r: Float
            if (chip != null) {
                chip.sample(rate, inten, chipOut)
                l = chipOut[0]; r = chipOut[1]
            } else {
                metalFrame(m, sc, tickSamples, dlyTarget)
                l = mixL; r = mixR
            }

            val c = 1f - exp(-TWO_PI * masterCut * INV_SR)
            mLpL1 += (l - mLpL1) * c; mLpL2 += (mLpL1 - mLpL2) * c
            mLpR1 += (r - mLpR1) * c; mLpR2 += (mLpR1 - mLpR2) * c
            l = mLpL2 * musicGain; r = mLpR2 * musicGain

            val fx = renderSfx() + synth.sample()
            l += fx; r += fx

            out[i * 2] = (tanh(l * 0.8f) * 30000f).toInt().toShort()
            out[i * 2 + 1] = (tanh(r * 0.8f) * 30000f).toInt().toShort()
        }
    }

    private var mixL = 0f
    private var mixR = 0f
    private val chipOut = FloatArray(2)

    /** Ein Sample der Synth-Metal-Musik (Shape Runner). */
    private fun metalFrame(m: Int, sc: Int, tickSamples: Float, dlyTarget: Float) {
            tickLeft -= rate
            if (tickLeft <= 0f) {
                tickLeft += tickSamples
                onTick(m, sc)
            }
            val dtR = INV_SR * rate

            // ----- Kick -----
            var kick = 0f; var duck = 1f
            if (kickT < 0.3f) {
                val f = 48f + 140f * exp(-kickT * 45f)
                kickPh += f * INV_SR * rate; if (kickPh > 1f) kickPh -= 1f
                kick = (sin(kickPh * TWO_PI) + 0.4f * noise() * exp(-kickT * 300f)) * exp(-kickT * 14f) * kickVol
                duck = 1f - 0.35f * exp(-kickT * 12f) * kickVol
                kickT += dtR
            }

            // ----- Snare -----
            var snare = 0f
            if (snareT < 0.35f) {
                val n = noise()
                snareLp += (n - snareLp) * 0.35f
                snare = (n - snareLp * 0.5f) * exp(-snareT * 15f) + sin(snareT * 200f * TWO_PI) * exp(-snareT * 30f) * 0.6f
                snareT += dtR
            }

            // ----- Hi-Hat -----
            var hat = 0f
            if (hatT < 0.2f) {
                val n = noise()
                hatLp += (n - hatLp) * 0.6f
                hat = (n - hatLp) * exp(-hatT / hatDecay)
                hatT += dtR
            }

            // ----- Crash -----
            var crash = 0f
            if (crashT < 1.6f) {
                val n = noise()
                crashLp += (n - crashLp) * 0.4f
                crash = (n - crashLp) * exp(-crashT * 2.6f)
                crashT += dtR
            }

            // ----- Verzerrte Power-Chord-Gitarre mit Palm-Mute-Filter -----
            var guitar = 0f
            if (gtT < 0.6f) {
                var sum = 0f
                for (k in 0 until 6) {
                    val f = gtF[k % 3] * (if (k < 3) 1.004f else 0.996f)
                    gtPh[k] += f * INV_SR * rate; if (gtPh[k] > 1f) gtPh[k] -= 1f
                    sum += 2f * gtPh[k] - 1f
                }
                val cut = if (gtOpen) 0.10f + 0.25f * exp(-gtT * 6f) else 0.04f + 0.18f * exp(-gtT * 30f)
                gtLp1 += (sum - gtLp1) * cut
                gtLp2 += (gtLp1 - gtLp2) * cut
                val env = if (gtOpen) exp(-gtT * 3f) else exp(-gtT * 16f)
                guitar = tanh(gtLp2 * 3.5f) * env * min(1f, gtT * 500f)
                gtT += dtR
            }

            // ----- Bass -----
            var bass = 0f
            if (bassT < 0.5f) {
                bassPh += bassF * INV_SR * rate; if (bassPh > 1f) bassPh -= 1f
                val raw = sin(bassPh * TWO_PI) + 0.5f * (2f * bassPh - 1f)
                bassLp += (raw - bassLp) * 0.06f
                bass = tanh(bassLp * 1.8f) * exp(-bassT * 7f) * min(1f, bassT * 400f)
                bassT += dtR
            }

            // ----- Pad („Chor“, verstimmte Sägezähne) -----
            var padSum = 0f
            for (k in 0 until 9) {
                val f = padF[k / 3] * (1f + (k % 3 - 1) * 0.006f)
                padPh[k] += f * INV_SR * rate; if (padPh[k] > 1f) padPh[k] -= 1f
                padSum += 2f * padPh[k] - 1f
            }
            padLp += (padSum - padLp) * (0.03f + 0.015f * sin(time * 0.2f * TWO_PI))
            val pad = padLp * padAmp

            // ----- C64-Akkord-Arpeggio (50 Hz Notenwechsel) -----
            chipTimer += INV_SR
            if (chipTimer > 0.02f) { chipTimer = 0f; chipStep++ }
            val ct = curChord.ints
            val chipF = mtof((76 + curChord.root + ct[chipStep % ct.size]).toFloat())
            chipPh += chipF * INV_SR * rate; if (chipPh > 1f) chipPh -= 1f
            val chip = (if (chipPh < 0.5f) 1f else -1f) * chipAmp

            // ----- Lead (Pulse, Portamento, verzögertes Vibrato) -----
            leadF += (leadTarget - leadF) * 0.004f
            leadAge += INV_SR
            leadAmp += (leadGate - leadAmp) * (if (leadGate > leadAmp) 0.01f else 0.001f)
            vibPh += 6.2f * INV_SR; if (vibPh > 1f) vibPh -= 1f
            val vib = 1f + sin(vibPh * TWO_PI) * 0.012f * ((leadAge - 0.18f) * 3f).coerceIn(0f, 1f)
            leadPh += leadF * vib * rate * INV_SR; if (leadPh > 1f) leadPh -= 1f
            val pw = 0.25f + 0.1f * sin(time * 0.7f * TWO_PI)
            val pulse = if (leadPh < pw) 1f else -1f
            leadLp += (pulse - leadLp) * 0.35f
            val lead = leadLp * leadAmp

            // ----- Mix -----
            val leadDry = lead * 0.16f
            dlyTime += (dlyTarget - dlyTime) * 0.00002f
            var rd = dlyPos - dlyTime.toInt(); if (rd < 0) rd += dlyLen
            val dl = dlyL[rd]; val dr = dlyR[rd]
            dlyL[dlyPos] = leadDry + dr * 0.38f
            dlyR[dlyPos] = dl * 0.38f
            dlyPos = (dlyPos + 1) % dlyLen

            val center = kick * 0.95f + snare * 0.32f + bass * 0.45f * duck + crash * 0.09f + guitar * 0.24f * duck
            val padS = pad * 0.035f * duck
            val chipS = chip * 0.035f * duck
            mixL = center + hat * 0.07f + padS * 1.2f + chipS * 0.7f + leadDry + dl * 0.4f
            mixR = center + hat * 0.11f + padS * 0.8f + chipS * 1.3f + leadDry + dr * 0.4f
    }

    private fun onTick(m: Int, sc: Int) {
        val bt = tick % TPBAR
        val bar = (tick / TPBAR) % BARS
        if (bt == 0 && bar == 0 && tick > 0) newPhrase()
        val chord = prog[bar % 4]
        if (bt == 0) {
            curChord = chord
            for (k in 0 until 3) padF[k] = mtof((52 + chord.root + chord.ints[k] - (if (chord.root > 6) 12 else 0)).toFloat())
        }
        val play = m == MODE_PLAY || m == MODE_OVER

        if (play) {
            // Schlagzeug
            if (bt == 0 && bar == 0) crashT = 0f
            if (sc >= 12) {
                kickT = 0f; kickVol = if (bt % 4 == 0) 1f else 0.6f          // Double-Bass in Sechzehnteln
            } else if (bt == 0 || bt == 8 || (bt == 10 && bar % 2 == 1) || (sc >= 4 && bt == 6)) {
                kickT = 0f; kickVol = 1f
            }
            if (bt == 4 || bt == 12) snareT = 0f
            if (bt % 2 == 0 || sc >= 20) { hatT = 0f; hatDecay = if (bt % 4 == 2) 0.05f else 0.025f }

            // Gitarre + Bass im gewählten Rhythmus
            if (patterns[guitarPattern][bt]) {
                var root = 40 + chord.root
                if (root > 47) root -= 12
                gtF[0] = mtof(root.toFloat()); gtF[1] = mtof((root + 7).toFloat()); gtF[2] = mtof((root + 12).toFloat())
                gtOpen = bt == 0 && bar % 4 == 0
                gtT = 0f
                bassF = mtof((root - 12).toFloat()); bassT = 0f
            }
        } else if (m == MODE_MENU && bt % 4 == 0) {
            hatT = 0f; hatDecay = 0.02f
        }

        // Lead-Melodie
        if (m != MODE_PAUSE) {
            when (val n = melody[bar * TPBAR + bt]) {
                -1 -> leadGate = 0f
                -2 -> { }
                else -> {
                    leadTarget = mtof(n.toFloat())
                    if (leadF < 1f) leadF = leadTarget
                    leadGate = if (m == MODE_MENU) 0.6f else 1f
                    leadAge = 0f
                }
            }
        } else leadGate = 0f
        tick++
    }

    // =====================================================================
    // Soundeffekte (digital, leicht bitreduziert)
    // =====================================================================

    // =====================================================================
    // Jubelruf per Formant-Synthese (Robo-Stimme)
    // =====================================================================

    /** Segment: Dauer, Tonhöhe von→bis, Vokal von→bis, Stimmanteil, Hauchanteil, Vibrato. */
    private class Seg(val dur: Float, val f0a: Float, val f0b: Float, val va: Int, val vb: Int,
                      val voice: Float, val noise: Float, val vib: Float,
                      val fs: Float = 1f,        // Formant-Skalierung (<1 = tiefere, größere Stimme)
                      val deep: Float = 0f)      // Anteil Sub-Oktave + Sättigung für die Bass-Stimme

    private val vowels = arrayOf(
        floatArrayOf(300f, 870f, 2240f),    // U
        floatArrayOf(500f, 840f, 2410f),    // O
        floatArrayOf(270f, 2290f, 3010f),   // I
        floatArrayOf(530f, 1840f, 2480f),   // E
        floatArrayOf(750f, 1150f, 2450f)    // A
    )
    private val fBw = floatArrayOf(90f, 110f, 160f)
    private val fGain = floatArrayOf(1f, 0.55f, 0.25f)
    private val U = 0; private val O = 1; private val I = 2; private val E = 3; private val A = 4

    private val whoopLocal = arrayOf(
        Seg(0.07f, 190f, 220f, U, U, 0.6f, 0f, 0f),
        Seg(0.15f, 220f, 280f, U, O, 1f, 0f, 0f),
        Seg(0.06f, 280f, 300f, O, O, 0.1f, 0.6f, 0f),
        Seg(0.80f, 300f, 480f, O, U, 1f, 0.02f, 1f)
    )
    private val whoopGlobal = arrayOf(
        // „Woohoo-hoo-hooo“ – hoch
        Seg(0.06f, 300f, 340f, U, U, 0.6f, 0f, 0f, 1.12f),
        Seg(0.20f, 340f, 520f, U, O, 1f, 0f, 0f, 1.12f),
        Seg(0.05f, 520f, 520f, O, O, 0.1f, 0.6f, 0f, 1.12f),
        Seg(0.22f, 520f, 660f, O, U, 1f, 0f, 0f, 1.12f),
        Seg(0.05f, 660f, 660f, U, U, 0.1f, 0.6f, 0f, 1.12f),
        Seg(0.22f, 660f, 780f, U, O, 1f, 0f, 0f, 1.12f),
        Seg(0.05f, 780f, 780f, O, O, 0.1f, 0.6f, 0f, 1.12f),
        Seg(0.65f, 780f, 1050f, O, U, 1f, 0.02f, 1f, 1.12f),
        Seg(0.18f, 1050f, 95f, U, U, 0f, 0f, 0f),
        // „Yeaaah“ – tiefer, cooler Bass
        Seg(0.10f, 92f, 100f, I, I, 0.8f, 0f, 0f, 0.78f, 1f),
        Seg(0.22f, 100f, 104f, I, E, 1f, 0.02f, 0f, 0.78f, 1f),
        Seg(1.20f, 104f, 68f, E, A, 1f, 0.04f, 0.6f, 0.78f, 1f)
    )

    private var vocSegs: Array<Seg>? = null
    private var vocT = 0f; private var vocDelay = 0f; private var vocTotal = 0f
    private var vocPh = 0f; private var vocSubPh = 0f; private var vocLevel = 0f; private var vocNoise = 0f; private var vocVib = 0f
    private val fy1 = FloatArray(3); private val fy2 = FloatArray(3)
    private var fanT = 9f; private var fanPh = 0f; private var fanBig = false

    // Aufgenommener Weltrekord-Jubel (8 kHz, 16 Bit, mono) – wird beim Start geladen
    @Volatile private var cheerPcm: FloatArray? = null
    private var cheerRate = 8000f
    private var cheerPos = -1f
    private var cheerDelay = 0f

    /** Lädt eine WAV-Datei (PCM 16 Bit, mono) als Weltrekord-Jubel. */
    fun loadCheer(input: java.io.InputStream) {
        try {
            val bytes = input.use { it.readBytes() }
            val bb = java.nio.ByteBuffer.wrap(bytes).order(java.nio.ByteOrder.LITTLE_ENDIAN)
            var pos = 12
            var rateRead = 8000
            while (pos + 8 <= bytes.size) {
                val id = String(bytes, pos, 4, Charsets.US_ASCII)
                val len = bb.getInt(pos + 4)
                if (id == "fmt ") rateRead = bb.getInt(pos + 12)
                if (id == "data") {
                    val n = min(len, bytes.size - pos - 8) / 2
                    cheerPcm = FloatArray(n) { bb.getShort(pos + 8 + it * 2) / 32768f }
                    cheerRate = rateRead.toFloat()
                    return
                }
                pos += 8 + len + (len and 1)
            }
        } catch (_: Exception) { }
    }

    private fun renderCheer(): Float {
        val pcm = cheerPcm ?: return 0f
        if (cheerPos < 0f) return 0f
        if (cheerDelay > 0f) { cheerDelay -= INV_SR; return 0f }
        val i = cheerPos.toInt()
        if (i >= pcm.size - 1) { cheerPos = -1f; return 0f }
        val fr = cheerPos - i
        cheerPos += cheerRate * INV_SR
        return (pcm[i] + (pcm[i + 1] - pcm[i]) * fr) * 0.85f   // lineare Interpolation 8 kHz → 44,1 kHz
    }

    private fun startVocal(global: Boolean) {
        if (global && cheerPcm != null) {
            // Aufnahme statt Synth-Stimme, Fanfare darunter
            cheerPos = 0f; cheerDelay = 0.35f
            fanT = 0f; fanBig = true
            return
        }
        val segs = if (global) whoopGlobal else whoopLocal
        vocSegs = segs; vocT = 0f; vocDelay = 0.35f; vocTotal = segs.sumOf { it.dur.toDouble() }.toFloat()
        vocLevel = 0f; vocNoise = 0f
        for (k in 0 until 3) { fy1[k] = 0f; fy2[k] = 0f }
        fanT = 0f; fanBig = global
    }

    private fun renderVocal(): Float {
        var out = renderCheer()
        // Chiptune-Fanfare (Arpeggio in E-Dur/Moll)
        if (fanT < (if (fanBig) 1.6f else 0.6f)) {
            val notes = if (fanBig) intArrayOf(76, 79, 83, 88, 91, 95, 100, 95, 91, 88, 91, 95, 100) else intArrayOf(76, 79, 83, 88, 91)
            val idx = min(notes.size - 1, (fanT / 0.07f).toInt())
            fanPh += mtof(notes[idx].toFloat()) * INV_SR; if (fanPh > 1f) fanPh -= 1f
            out += (if (fanPh < 0.5f) 1f else -1f) * 0.06f * (1f - fanT / (if (fanBig) 1.6f else 0.6f))
            fanT += INV_SR
        }
        val segs = vocSegs ?: return out
        if (vocDelay > 0f) { vocDelay -= INV_SR; return out }
        // aktuelles Segment bestimmen
        var t = vocT; var seg = segs[0]; var k = 0
        while (k < segs.size && t > segs[k].dur) { t -= segs[k].dur; k++ }
        if (k >= segs.size) { vocSegs = null; return out }
        seg = segs[k]
        val x = (t / seg.dur).coerceIn(0f, 1f)
        val s = x * x * (3f - 2f * x)
        vocVib += 5.5f * INV_SR; if (vocVib > 1f) vocVib -= 1f
        val f0 = (seg.f0a + (seg.f0b - seg.f0a) * s) * (1f + seg.vib * 0.035f * sin(vocVib * TWO_PI) * x)
        vocLevel += (seg.voice - vocLevel) * 0.003f
        vocNoise += (seg.noise - vocNoise) * 0.003f
        vocPh += f0 * INV_SR; if (vocPh > 1f) vocPh -= 1f
        vocSubPh += f0 * 0.5f * INV_SR; if (vocSubPh > 1f) vocSubPh -= 1f
        val src = (2f * vocPh - 1f) * vocLevel + noise() * vocNoise
        var sum = 0f
        val va = vowels[seg.va]; val vb = vowels[seg.vb]
        for (f in 0 until 3) {
            val fr = (va[f] + (vb[f] - va[f]) * s) * seg.fs
            val r = exp(-PI.toFloat() * fBw[f] * INV_SR)
            val a1 = 2f * r * kotlin.math.cos(TWO_PI * fr * INV_SR)
            val a2 = -r * r
            val y = (1f - r) * src + a1 * fy1[f] + a2 * fy2[f]
            fy2[f] = fy1[f]; fy1[f] = y
            sum += y * fGain[f]
        }
        if (seg.deep > 0f) {
            // Bass-Stimme: Sub-Oktave darunter, leicht gesättigt – klingt größer und „cooler“
            val sub = sin(vocSubPh * TWO_PI) * vocLevel
            sum = tanh((sum * 1.6f + sub * 0.35f) * (1f + seg.deep)) * 1.05f
        }
        val env = min(1f, vocT * 40f) * min(1f, (vocTotal - vocT) * 5f)
        vocT += INV_SR
        return out + sum * env * 0.3f
    }

    private fun startSfx(id: Int) {
        if (id == SFX_RECORD_LOCAL || id == SFX_RECORD_GLOBAL) { startVocal(id == SFX_RECORD_GLOBAL); return }
        val v = sfx.firstOrNull { !it.active } ?: sfx.maxByOrNull { it.t } ?: return
        v.type = id; v.t = 0f; v.ph = 0f; v.lp = 0f; v.hold = 0f; v.cnt = 0; v.active = true
        if (id == SFX_EXPLODE) {
            val c = curChord
            v.f0 = mtof((76 + c.root + c.ints[rnd.nextInt(c.ints.size)]).toFloat())
        }
    }

    private fun renderSfx(): Float {
        var sum = renderVocal()
        for (v in sfx) {
            if (!v.active) continue
            val t = v.t
            var s = 0f
            when (v.type) {
                SFX_JUMP, SFX_DOUBLE -> {
                    val dur = if (v.type == SFX_JUMP) 0.13f else 0.16f
                    if (t > dur) { v.active = false; continue }
                    val f0 = if (v.type == SFX_JUMP) 300f else 500f
                    val f = f0 * 3.2f.pow(t / dur)
                    v.ph += f * INV_SR; if (v.ph > 1f) v.ph -= 1f
                    val e = 1f - t / dur
                    s = (if (v.ph < 0.5f) 1f else -1f) * e * e * 0.16f
                }
                SFX_EXPLODE -> {
                    if (t > 0.5f) { v.active = false; continue }
                    val n = noise()
                    v.lp += (n - v.lp) * (0.05f + 0.5f * exp(-t * 14f))
                    val f = v.f0 * exp(-t * 7f)
                    v.ph += f * INV_SR; if (v.ph > 1f) v.ph -= 1f
                    val zap = (if (v.ph < 0.5f) 1f else -1f) * exp(-t * 11f)
                    val raw = v.lp * exp(-t * 8f) * 0.55f + zap * 0.12f
                    if (v.cnt-- <= 0) { v.cnt = 4; v.hold = (raw * 10f).toInt() / 10f }   // Bitcrush
                    s = v.hold
                }
                SFX_DEATH -> {
                    if (t > 1.0f) { v.active = false; continue }
                    val f = 420f * exp(-t * 2.9f)
                    v.ph += f * INV_SR; if (v.ph > 1f) v.ph -= 1f
                    val n = noise()
                    v.lp += (n - v.lp) * 0.08f
                    s = ((2f * v.ph - 1f) * 0.4f + v.lp * 0.6f) * (1f - t)
                }
            }
            v.t += INV_SR
            sum += s
        }
        return sum
    }
}
