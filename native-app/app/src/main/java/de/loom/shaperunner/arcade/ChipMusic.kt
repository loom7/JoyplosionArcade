package de.loom.shaperunner.arcade

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.random.Random

/**
 * Parametrische 8-Bit-Musik-Engine (reines Kotlin, ohne Android-Abhängigkeit).
 * Erzeugt aus einem [Song] eine eingängige Melodie nach dem Muster A A' B A'' (8 Takte),
 * mit Bass, Chip-Arpeggio und Schlagzeug. Tempo und Schichten folgen der Spielintensität.
 */
class ChipMusic(private val song: Song) {

    companion object {
        const val SR = 44100
        private const val INV_SR = 1f / SR
        private const val TWO_PI = (2.0 * PI).toFloat()
        private const val TPB = 4
        private const val BAR = 16
        private const val BARS = 8
        private const val REST = -10000
        private const val HOLD = -9999

        fun osc(wave: Int, ph: Float): Float = when (wave) {
            Wave.PULSE12 -> if (ph < 0.125f) 1f else -1f
            Wave.PULSE25 -> if (ph < 0.25f) 1f else -1f
            Wave.PULSE50 -> if (ph < 0.5f) 1f else -1f
            Wave.TRI -> 4f * abs(ph - 0.5f) - 1f
            Wave.SAW -> 2f * ph - 1f
            Wave.SINE -> sin(ph * TWO_PI)
            else -> 0f
        }

        fun mtof(m: Float) = 440f * 2f.pow((m - 69f) / 12f)

        /** Lautstärkeausgleich je Wellenform (Rechteck/Säge sind lauter als Sinus/Dreieck). */
        fun waveGain(wave: Int) = when (wave) {
            Wave.PULSE12 -> 0.75f; Wave.PULSE25 -> 0.7f; Wave.PULSE50 -> 0.6f
            Wave.SAW -> 0.65f; Wave.TRI -> 1f; Wave.SINE -> 1f; else -> 0.5f
        }

        private fun pat(s: String) = BooleanArray(16) { s[it] == 'x' || s[it] == 'o' }

        /** Notenname → MIDI-Nummer (c4 = 60), „.“ = HOLD, „-“ = REST. */
        private fun noteOf(tok: String): Int {
            if (tok == ".") return HOLD
            if (tok == "-") return REST
            val base = when (tok[0].lowercaseChar()) { 'c' -> 0; 'd' -> 2; 'e' -> 4; 'f' -> 5; 'g' -> 7; 'a' -> 9; 'b' -> 11; else -> 0 }
            var i = 1; var acc = 0
            while (i < tok.length && (tok[i] == '#' || tok[i] == 'b')) { acc += if (tok[i] == '#') 1 else -1; i++ }
            val oct = tok.substring(i).toIntOrNull() ?: 4
            return 12 * (oct + 1) + base + acc
        }

        /** Notenschrift einer Stimme in Sechzehntel zerlegen (fehlende Schritte werden ausgehalten). */
        fun parseVoice(src: String): IntArray {
            val bars = src.split('|').map { it.trim() }.filter { it.isNotEmpty() }
            val out = IntArray(bars.size * BAR) { HOLD }
            for ((b, bar) in bars.withIndex()) {
                val toks = bar.split(Regex("\\s+")).filter { it.isNotEmpty() }
                for (i in 0 until min(BAR, toks.size)) out[b * BAR + i] = noteOf(toks[i])
            }
            return out
        }
    }

    private val rnd = Random(song.seed)
    private val scale = song.scale
    private val prog = song.progression
    private val tune = song.tune
    private val tuneLead: IntArray? = tune?.let { parseVoice(it.lead) }
    private val tuneHarm: IntArray? = tune?.harmony?.let { parseVoice(it) }
    /** Länge des Stücks in Takten (erzeugte Lieder: 8). */
    private val bars = tuneLead?.let { it.size / BAR } ?: BARS
    /** Takt, ab dem nach dem ersten Durchlauf wiederholt wird (0 = ganzes Stück). */
    private val loopFrom = (tune?.loopStart ?: 0).coerceIn(0, bars - 1)
    private fun barOf(t: Int): Int {
        val b = t / BAR
        return if (b < bars || loopFrom == 0) b % bars else loopFrom + (b - bars) % (bars - loopFrom)
    }
    private val bassPatA: List<String>? = tune?.bassA?.trim()?.split(Regex("\\s+"))
    private val bassPatB: List<String>? = tune?.bassB?.trim()?.split(Regex("\\s+"))
    private fun barList(src: String?): List<String>? = src?.split('|')?.map { it.trim() }?.filter { it.isNotEmpty() }
    private val bassBars: List<List<String>>? = barList(tune?.bassBars)?.map { it.split(Regex("\\s+")) }
    private val stabBars: List<String>? = barList(tune?.stabs)
    private val kickBars: List<String>? = barList(tune?.kickBars)
    private val snareBars: List<String>? = barList(tune?.snareBars)
    private val hatBars: List<String>? = barList(tune?.hatBars)
    private val percBars: List<String>? = barList(tune?.percBars)
    private val tuneBass: IntArray? = tune?.bassLine?.let { parseVoice(it) }
    private val tuneCnt: IntArray? = tune?.counter?.let { parseVoice(it) }
    private fun hit(l: List<String>?, bar: Int, bt: Int, ch: Char = 'x'): Boolean {
        if (l == null) return false
        val p = l[bar % l.size]; return bt < p.length && p[bt] == ch
    }
    private var leadWaveNow = song.leadWave
    private val stabPh = FloatArray(3); private var stabT = 9f
    private val melody = IntArray(BARS * BAR)
    private var phrase = 0

    // Schlagzeugmuster (Kick, Snare, Hat, offene Hat)
    private val kickP: BooleanArray
    private val snareP: BooleanArray
    private val hatP: BooleanArray
    private val openP: BooleanArray

    init {
        val (k, s, hh) = when (song.drums) {
            Drums.ROCK -> Triple("x.......x.x.....", "....x.......x...", "x.x.x.x.x.x.x.x.")
            Drums.DISCO -> Triple("x...x...x...x...", "....x.......x...", "x.o.x.o.x.o.x.o.")
            Drums.MARCH -> Triple("x...x...x...x...", "....x.x.....x.xx", "x...x...x...x...")
            Drums.SHUFFLE -> Triple("x.....x.x.......", "....x.......x...", "x.xx.xx.x.xx.xx.")
            Drums.BREAK -> Triple("x.....x...x.....", "....x..x.x..x..x", "x.x.x.x.x.x.x.x.")
            Drums.HALF -> Triple("x.........x.....", "........x.......", "x...x...x...x...")
            Drums.WALTZ -> Triple("x.......x.......", "....x.x.....x.x.", "x.x.x.x.x.x.x.x.")
            else -> Triple("................", "................", "................")
        }
        val hh2 = tune?.hat ?: hh
        kickP = pat(tune?.kick ?: k); snareP = pat(tune?.snare ?: s); hatP = pat(hh2)
        openP = BooleanArray(16) { hh2[it] == 'o' }
        if (tune == null) generate()
    }

    // ------------------------------------------------------------------
    // Komposition
    // ------------------------------------------------------------------

    private fun semi(deg: Int): Int {
        val o = Math.floorDiv(deg, 7); val i = Math.floorMod(deg, 7)
        return scale[i] + 12 * o
    }

    private fun chordDeg(bar: Int) = prog[Math.floorMod(bar, prog.size)]

    private fun nearestChordTone(bar: Int, around: Int): Int {
        val c = chordDeg(bar)
        var best = c; var bestD = 999
        for (o in -2..3) for (t in intArrayOf(0, 2, 4)) {
            val d = c + t + 7 * o
            if (abs(d - around) < bestD) { bestD = abs(d - around); best = d }
        }
        return best
    }

    private fun rhythm(): BooleanArray {
        val r = BooleanArray(32)
        val dens = song.density.coerceIn(0.15f, 0.95f)
        for (s in 0 until 32) {
            val p = when {
                s % 8 == 0 -> 1f
                s % 4 == 0 -> dens * 1.25f
                s % 2 == 0 -> dens * 0.85f
                else -> dens * 0.35f
            }
            r[s] = rnd.nextFloat() < p
        }
        r[0] = true
        return r
    }

    private fun fill(bars: Int, rhythm: BooleanArray, startDeg: Int, lift: Int): Int {
        var prev = startDeg
        for (s in 0 until 32) {
            val idx = bars * BAR + s
            val bar = bars + s / BAR
            if (rhythm[s]) {
                prev = if (s % 4 == 0) nearestChordTone(bar, prev + lift + rnd.nextInt(-2, 3))
                else prev + intArrayOf(-2, -1, -1, 1, 1, 2, 0)[rnd.nextInt(7)]
                prev = prev.coerceIn(-3, 11)
                melody[idx] = prev
            } else {
                melody[idx] = if (rnd.nextFloat() < 0.22f) REST else HOLD
            }
        }
        return prev
    }

    private fun generate() {
        val rA = rhythm()
        val rB = rhythm()
        // A
        var last = fill(0, rA, 4, 0)
        // A' – gleicher Rhythmus, gleiche Kontur, an Akkorde der Takte 3–4 angepasst
        val shift = chordDeg(2) - chordDeg(0)
        for (s in 0 until 32) {
            val v = melody[s]
            melody[32 + s] = if (v > REST + 1000) {
                if (s % 4 == 0) nearestChordTone(2 + s / BAR, v + shift) else (v + shift).coerceIn(-3, 11)
            } else v
        }
        // B – neuer Rhythmus, etwas höher
        last = fill(4, rB, melody[63].let { if (it > REST + 1000) it else last } , 2)
        // A'' – Wiederholung von A mit Schluss auf dem Grundton
        for (s in 0 until 32) melody[96 + s] = melody[s]
        for (s in 120 until 128) melody[s] = HOLD
        melody[120] = if (chordDeg(7) == 0) 7 else nearestChordTone(7, 7)
        if (phrase % 2 == 1) {
            // jede zweite Phrase: kleine Variation in Takt 7
            for (s in 96 until 112) if (melody[s] > REST + 1000 && rnd.nextFloat() < 0.3f) melody[s] = melody[s] + 1
        }
        @Suppress("UNUSED_VALUE")
        last = 0
    }

    // ------------------------------------------------------------------
    // Klangerzeugung
    // ------------------------------------------------------------------

    private var tick = 0
    private var tickLeft = 0f
    private var noiseSeed = 0x2545F491

    private var leadPh = 0f; private var leadF = 0f; private var leadTarget = 0f
    private var leadGate = 0f; private var leadAmp = 0f; private var leadAge = 0f; private var vibPh = 0f

    private var harmPh = 0f; private var harmF = 0f; private var harmGate = 0f; private var harmAmp = 0f
    private var harmAge = 0f; private var harmOn = 0f
    private var sparkPh = 0f; private var sparkOn = 0f
    private var cntPh = 0f; private var cntF = 0f; private var cntGate = 0f; private var cntAmp = 0f; private var cntAge = 0f
    private var tomT = 9f; private var tomPh = 0f; private var tomHz = 98f
    private var crashT = 9f; private var crashLp = 0f
    private var dcInL = 0f; private var dcInR = 0f; private var dcOutL = 0f; private var dcOutR = 0f

    private var bassPh = 0f; private var bassF = 0f; private var bassT = 9f; private var bassLen = 0.2f

    private var arpPh = 0f; private var arpTimer = 0f; private var arpStep = 0
    private var arpOn = 0f

    private var kickT = 9f; private var kickPh = 0f
    private var snareT = 9f; private var snareLp = 0f
    private var hatT = 9f; private var hatLp = 0f; private var hatDec = 0.03f

    private val dlyLen = (SR * 0.6f).toInt()
    private val dlyL = FloatArray(dlyLen); private val dlyR = FloatArray(dlyLen); private var dlyPos = 0
    private var dlyTime = SR * 0.3f

    private var curChordRoot = 0
    private val curChordSemis = IntArray(3)

    private fun noise(): Float {
        var x = noiseSeed
        x = x xor (x shl 13); x = x xor (x ushr 17); x = x xor (x shl 5)
        noiseSeed = x
        return (x and 0xFFFF) / 32768f - 1f
    }

    private fun onTick(intensity: Float) {
        val bt = tick % BAR
        val bar = barOf(tick)
        if (tune == null && bt == 0 && bar == 0 && tick > 0) { phrase++; generate() }

        if (bt == 0) {
            val c = chordDeg(bar)
            val sh = tune?.chordShift?.let { it[bar % it.size] } ?: 0
            curChordRoot = semi(c) + sh
            curChordSemis[0] = semi(c) + sh; curChordSemis[1] = semi(c + 2) + sh; curChordSemis[2] = semi(c + 4) + sh
            tune?.barLeadWave?.let { leadWaveNow = it[bar % it.size] }
        }
        if (hit(stabBars, bar, bt)) stabT = 0f
        if (percBars != null) {
            val p = percBars[bar % percBars.size]
            when (if (bt < p.length) p[bt] else '.') {
                '1' -> { tomHz = 196f; tomT = 0f }
                '2' -> { tomHz = 147f; tomT = 0f }
                '3' -> { tomHz = 98f; tomT = 0f }
                'c' -> crashT = 0f
            }
        }

        // Schlagzeug
        if (song.drums != Drums.NONE) {
            // handgeschriebene Stücke: Wirbel am Ende jedes achten Takts
            val fill = tune != null && tune.autoFill && bar % 8 == 7 && bt >= 12
            val k = if (kickBars != null) hit(kickBars, bar, bt) else kickP[bt]
            val sn = if (snareBars != null) hit(snareBars, bar, bt) else snareP[bt]
            val hOpen = if (hatBars != null) hit(hatBars, bar, bt, 'o') else openP[bt]
            val h = if (hatBars != null) (hit(hatBars, bar, bt) || hOpen) else hatP[bt]
            if (k || (intensity > 0.7f && bt == 14)) kickT = 0f
            if (sn || fill || (intensity > 0.85f && bt == 15)) snareT = 0f
            val hatsOn = hatBars != null || intensity > 0.12f || song.drums == Drums.DISCO
            if (hatsOn && (h || (intensity > 0.55f && bt % 2 == 1))) {
                hatT = 0f; hatDec = if (hOpen) 0.09f else 0.025f
            }
        }

        // Bass
        val bassRoot = song.root - 12 + curChordRoot + 12 * (tune?.bassOctave ?: 0)
        fun bassNote(m: Int, len: Float) { bassF = ChipMusic.mtof(m.toFloat()); bassT = 0f; bassLen = len }
        val bp = bassBars?.let { it[bar % it.size] } ?: if (bar >= bars / 2) (bassPatB ?: bassPatA) else bassPatA
        if (tuneBass != null) {
            val at = (bar * BAR + bt) % tuneBass.size
            val n = tuneBass[at]
            if (n != HOLD && n != REST) {
                var hold = 1
                while (bt + hold < BAR && tuneBass[at + hold] == HOLD) hold++
                bassNote(n, hold * (15f / curBpm) * 0.78f)
            }
        } else if (bp != null) {
            val tok = bp[bt % bp.size]
            if (tok != "." && tok != "-") {
                var hold = 1
                while (bt + hold < BAR && bp[(bt + hold) % bp.size] == ".") hold++
                val m = when (tok) { "X" -> bassRoot + 12; "5" -> bassRoot + 7; else -> bassRoot }
                bassNote(m, hold * (15f / curBpm) * 0.78f)
            }
        } else when (song.bassStyle) {
            BassStyle.ROOT8 -> if (bt % 2 == 0) bassNote(bassRoot, 0.16f)
            BassStyle.WALK -> if (bt % 4 == 0) {
                val beat = bt / 4
                val m = when (beat) { 0 -> bassRoot; 1 -> song.root - 12 + curChordSemis[1]; 2 -> song.root - 12 + curChordSemis[2]
                    else -> song.root - 12 + semi(chordDeg(bar + 1)) - 1 }
                bassNote(m, 0.3f)
            }
            BassStyle.OOMPAH -> if (bt % 4 == 0) bassNote(if ((bt / 4) % 2 == 0) bassRoot else bassRoot + 7, 0.18f)
            BassStyle.OCTAVE -> if (bt % 2 == 0) bassNote(if ((bt / 2) % 2 == 0) bassRoot else bassRoot + 12, 0.12f)
            BassStyle.ARP -> bassNote(song.root - 12 + curChordSemis[bt % 3] + (if (bt % 6 >= 3) 12 else 0), 0.1f)
            BassStyle.PEDAL -> if (bt == 0) bassNote(bassRoot, 1.6f)
        }

        // Melodie
        if (tuneLead != null) {
            when (val n = tuneLead[bar * BAR + bt]) {
                REST -> leadGate = 0f
                HOLD -> { }
                else -> {
                    leadTarget = ChipMusic.mtof(n.toFloat())
                    // federnder Ansatz: Ton von unten anschleifen
                    leadF = if (tune!!.scoop > 0f) leadTarget * (1f - 0.09f * tune.scoop) else leadTarget
                    leadGate = 1f; leadAge = 0f
                }
            }
            if (tuneHarm != null) when (val n = tuneHarm[bar * BAR + bt]) {
                REST -> harmGate = 0f
                HOLD -> { }
                else -> { harmF = ChipMusic.mtof(n.toFloat()); harmGate = 1f; harmAge = 0f }
            }
            if (tuneCnt != null) when (val n = tuneCnt[(bar * BAR + bt) % tuneCnt.size]) {
                REST -> cntGate = 0f
                HOLD -> { }
                else -> { cntF = ChipMusic.mtof(n.toFloat()); cntGate = 1f; cntAge = 0f }
            }
        } else when (val n = melody[bar * BAR + bt]) {
            REST -> leadGate = 0f
            HOLD -> { }
            else -> {
                leadTarget = ChipMusic.mtof((song.root + 12 * song.leadOctave + semi(n)).toFloat())
                if (leadF < 1f) leadF = leadTarget
                leadGate = 1f; leadAge = 0f
            }
        }
        tick++
    }

    /**
     * Ein Stereo-Sample erzeugen.
     * @param rate Bandgeschwindigkeit (1 = normal, <1 = Tape-Stop, 0 = Stillstand)
     * @param intensity 0..1 aus dem Spiel
     */
    /** Taktposition in Schlägen seit Start (läuft mit der Bandgeschwindigkeit). */
    @Volatile var beatPos = 0.0
        private set
    @Volatile var curBpm = song.bpm
        private set
    private var ambPh1 = 0f; private var ambPh2 = 0f; private var ambPh3 = 0f; private var ambLp = 0f; private var ambLfo = 0f

    private val loop: LoopStore.Loop? = song.loop?.let { LoopStore.get(it) }
    private var loopPos = 0.0

    fun sample(rate: Float, intensity: Float, out: FloatArray) {
        val lp = loop
        if (lp != null) {
            // Fertige Musikschleife abspielen (linear interpoliert), bei hoher Intensität etwas schneller
            val speed = rate * (1f + 0.10f * intensity.coerceIn(0f, 1f))
            val n = lp.data.size
            val i = loopPos.toInt(); val fr = (loopPos - i).toFloat()
            val a = lp.data[i % n]; val b = lp.data[(i + 1) % n]
            val v = (a + (b - a) * fr) * 0.68f
            out[0] = v; out[1] = v
            loopPos += speed * lp.rate / SR.toDouble()
            if (loopPos >= n) loopPos -= n
            curBpm = song.loopBpm * (1f + 0.10f * intensity.coerceIn(0f, 1f))
            beatPos += rate * curBpm / 60.0 / SR
            return
        }
        val tempoF = tune?.barTempo?.let { it[barOf(tick) % it.size] } ?: 1f
        val bpm = (song.bpm + (song.bpmMax - song.bpm) * intensity.coerceIn(0f, 1f)) * tempoF
        val beat = SR * 60f / bpm
        curBpm = bpm
        beatPos += (rate / beat).toDouble()
        if (song.ambient) {
            // Gleichbleibender, leiser Klangteppich: Grundton + Quinte + Oktave, dazu sanfter Wind
            val f = mtof((song.root - 24).toFloat())
            ambPh1 += f * INV_SR * rate; if (ambPh1 > 1f) ambPh1 -= 1f
            ambPh2 += f * 1.5f * INV_SR * rate; if (ambPh2 > 1f) ambPh2 -= 1f
            ambPh3 += f * 2.003f * INV_SR * rate; if (ambPh3 > 1f) ambPh3 -= 1f
            ambLfo += 0.07f * INV_SR; if (ambLfo > 1f) ambLfo -= 1f
            val sw2 = 0.75f + 0.25f * sin(ambLfo * TWO_PI)
            ambLp += (noise() - ambLp) * 0.012f
            val d = (sin(ambPh1 * TWO_PI) * 0.05f + sin(ambPh2 * TWO_PI) * 0.022f + sin(ambPh3 * TWO_PI) * 0.018f) * sw2
            out[0] = d + ambLp * 0.10f
            out[1] = d + ambLp * 0.08f
            return
        }
        val sw = song.swing.coerceIn(0f, 0.33f) * 0.5f
        val bt = tick % 4
        val tickLen = if (bt < 2) beat * (0.5f + sw) / 2f else beat * (0.5f - sw) / 2f

        tickLeft -= rate
        if (tickLeft <= 0f) { tickLeft += tickLen; onTick(intensity) }
        val dt = INV_SR * rate

        // Lead
        leadF += (leadTarget - leadF) * (if (tune != null && tune.scoop > 0f) 0.0016f else 0.02f)
        leadAge += dt
        leadAmp += (leadGate * (if (leadAge < 0.06f) 1f else 0.75f) - leadAmp) * (if (leadGate > 0f) 0.01f else 0.0025f)
        vibPh += 5.8f * INV_SR; if (vibPh > 1f) vibPh -= 1f
        val vib = 1f + sin(vibPh * TWO_PI) * 0.012f * song.vibrato * ((leadAge - 0.2f) * 4f).coerceIn(0f, 1f)
        leadPh += leadF * vib * dt; if (leadPh > 1f) leadPh -= 1f
        var lead = osc(leadWaveNow, leadPh) * leadAmp * 0.17f * waveGain(leadWaveNow) * (tune?.leadGain ?: 1f)
        // Akkordtupfer (drei schmale Pulswellen auf Grundton, Terz und Quinte des Taktakkords)
        if (stabT < 0.25f) {
            val e = exp(-stabT * 26f) * min(1f, stabT * 600f)
            var a = 0f
            for (i in 0..2) {
                stabPh[i] += mtof((song.root + 12 + curChordSemis[i]).toFloat()) * dt; if (stabPh[i] > 1f) stabPh[i] -= 1f
                a += osc(Wave.PULSE12, stabPh[i])
            }
            lead += a * e * 0.03f
            stabT += dt
        }
        // Dritte Stimme bei hoher Intensität: Melodie eine Oktave höher, leise
        var spark = 0f
        if (tune != null && tune.sparkle) {
            sparkOn += ((if (intensity > 0.6f) 1f else 0f) - sparkOn) * 0.0002f
            if (sparkOn > 0.01f) {
                sparkPh += leadF * 2f * vib * dt; if (sparkPh > 1f) sparkPh -= 1f
                spark = osc(Wave.PULSE12, sparkPh) * leadAmp * sparkOn * 0.055f
            }
        }

        // Zweite Stimme (nur handgeschriebene Stücke, ab mittlerer Intensität)
        var harm = 0f
        if (tuneHarm != null) {
            harmOn += ((if (tune!!.harmonyAlways || intensity > 0.22f) 1f else 0f) - harmOn) * (if (tune.harmonyAlways) 0.01f else 0.0002f)
            harmAge += dt
            harmAmp += (harmGate * (if (harmAge < 0.05f) 1f else 0.7f) - harmAmp) * (if (harmGate > 0f) 0.008f else 0.002f)
            harmPh += harmF * dt; if (harmPh > 1f) harmPh -= 1f
            harm = osc(tune!!.harmonyWave, harmPh) * harmAmp * harmOn * 0.105f * waveGain(tune.harmonyWave)
        }

        // Bass
        var bass = 0f
        if (bassT < bassLen + 0.05f) {
            bassPh += bassF * dt; if (bassPh > 1f) bassPh -= 1f
            val env = if (bassT < bassLen) 1f else 1f - (bassT - bassLen) / 0.05f
            bass = osc(song.bassWave, bassPh) * env * min(1f, bassT * 400f) * 0.26f * waveGain(song.bassWave) * (tune?.bassGain ?: 1f)
            bassT += dt
        }

        // Chip-Arpeggio (ab mittlerer Intensität)
        arpOn += ((if (intensity > 0.3f && tune?.noArp != true) 1f else 0f) - arpOn) * 0.0003f
        var arp = 0f
        if (arpOn > 0.01f) {
            arpTimer += INV_SR
            if (arpTimer > 0.022f) { arpTimer = 0f; arpStep++ }
            val f = ChipMusic.mtof((song.root + 12 + curChordSemis[arpStep % 3]).toFloat())
            arpPh += f * dt; if (arpPh > 1f) arpPh -= 1f
            arp = osc(song.arpWave, arpPh) * 0.05f * arpOn * waveGain(song.arpWave)
        }

        // Schlagzeug
        var drums = 0f
        if (kickT < 0.3f) {
            val f = (tune?.kickHz ?: 45f) + 120f * exp(-kickT * 40f)
            kickPh += f * dt; if (kickPh > 1f) kickPh -= 1f
            drums += sin(kickPh * TWO_PI) * exp(-kickT * 14f) * 0.55f
            kickT += dt
        }
        if (snareT < 0.3f) {
            val n = noise(); snareLp += (n - snareLp) * 0.4f
            drums += ((n - snareLp * 0.6f) * exp(-snareT * 18f) + sin(snareT * 190f * TWO_PI) * exp(-snareT * 35f) * 0.5f) * 0.22f * (tune?.drumGain ?: 1f)
            snareT += dt
        }
        var hat = 0f
        if (hatT < 0.2f) {
            val n = noise(); hatLp += (n - hatLp) * 0.6f
            hat = (n - hatLp) * exp(-hatT / hatDec) * 0.07f * (tune?.drumGain ?: 1f)
            hatT += dt
        }

        // Dritte Stimme (Gegenmelodie/Arpeggien), Toms und Becken – nur wenn das Stück sie angibt
        var cnt = 0f
        if (tuneCnt != null) {
            val w = tune!!.counterWave
            cntAge += dt
            cntAmp += (cntGate * (if (cntAge < 0.04f) 1f else 0.6f) - cntAmp) * (if (cntGate > 0f) 0.01f else 0.003f)
            cntPh += cntF * dt; if (cntPh > 1f) cntPh -= 1f
            cnt = osc(w, cntPh) * cntAmp * 0.09f * waveGain(w) * tune.counterGain
        }
        var crash = 0f
        if (percBars != null) {
            if (tomT < 0.5f) {
                tomPh += tomHz * (1f + 0.6f * exp(-tomT * 30f)) * dt; if (tomPh > 1f) tomPh -= 1f
                drums += sin(tomPh * TWO_PI) * exp(-tomT * 9f) * min(1f, tomT * 800f) * 0.34f
                tomT += dt
            }
            if (crashT < 1.5f) {
                val n = noise(); crashLp += (n - crashLp) * 0.5f
                crash = (n - crashLp) * exp(-crashT * 4.5f) * 0.085f * tune!!.drumGain
                crashT += dt
            }
        }

        // Echo auf der Melodie (punktierte Achtel, Ping-Pong)
        val dTarget = min(dlyLen - 2f, beat * 0.75f)
        dlyTime += (dTarget - dlyTime) * 0.00002f
        var rd = dlyPos - dlyTime.toInt(); if (rd < 0) rd += dlyLen
        val dl = dlyL[rd]; val dr = dlyR[rd]
        val fb = song.echo.coerceIn(0f, 0.5f)
        dlyL[dlyPos] = if (tuneCnt != null) lead + cnt * tune!!.counterEcho + dr * fb else lead + dr * fb
        dlyR[dlyPos] = dl * fb
        dlyPos = (dlyPos + 1) % dlyLen

        val c = bass + drums + lead * 0.9f
        var l = c + hat * 0.8f + arp * 1.2f + dl * fb * 1.2f + harm * 1.3f + spark * 0.7f
        var r = c + hat * 1.2f + arp * 0.8f + dr * fb * 1.2f + harm * 0.7f + spark * 1.3f
        if (tuneCnt != null || percBars != null) { l += cnt * 0.75f + crash; r += cnt * 1.25f + crash }
        // Gleichanteil entfernen (schmale Pulswellen sind nicht symmetrisch)
        dcOutL = l - dcInL + 0.9985f * dcOutL; dcInL = l
        dcOutR = r - dcInR + 0.9985f * dcOutR; dcInR = r
        out[0] = dcOutL
        out[1] = dcOutR
    }
}

/** Mehrstimmiger SFX-Synthesizer für [SfxDef] (reines Kotlin). */
class SfxSynth {
    private class Voice { var def: SfxDef? = null; var t = 0f; var ph = 0f; var hold = 0f; var cnt = 0; var lp = 0f }
    private val voices = Array(12) { Voice() }
    private var noiseSeed = 0x1F2E3D4C
    private val INV_SR = 1f / ChipMusic.SR

    private fun noise(): Float {
        var x = noiseSeed
        x = x xor (x shl 13); x = x xor (x ushr 17); x = x xor (x shl 5)
        noiseSeed = x
        return (x and 0xFFFF) / 32768f - 1f
    }

    fun play(def: SfxDef) {
        val v = voices.firstOrNull { it.def == null } ?: voices.maxByOrNull { it.t } ?: return
        v.def = def; v.t = 0f; v.ph = 0f; v.hold = 0f; v.cnt = 0; v.lp = 0f
    }

    fun sample(): Float {
        var sum = 0f
        for (v in voices) {
            val d = v.def ?: continue
            if (v.t >= d.dur) { v.def = null; continue }
            val x = v.t / d.dur
            var f = d.f0 * (d.f1 / d.f0).pow(x)
            val a = d.arp
            if (a != null && a.isNotEmpty()) {
                val step = min(a.size - 1, (x * a.size).toInt())
                f = d.f0 * 2f.pow(a[step] / 12f)
            }
            if (d.vibrato > 0f) f *= 1f + sin(v.t * 38f) * 0.03f * d.vibrato
            v.ph += f * INV_SR; if (v.ph > 1f) v.ph -= 1f
            var s = if (d.wave == Wave.NOISE) {
                val n = noise(); v.lp += (n - v.lp) * (f / 8000f).coerceIn(0.02f, 1f); v.lp
            } else ChipMusic.osc(d.wave, v.ph) * ChipMusic.waveGain(d.wave)
            if (d.noise > 0f) s = s * (1f - d.noise) + noise() * d.noise
            val env = min(1f, v.t * 300f) * (1f - x) * (1f - x * 0.3f)
            s *= env * d.vol
            if (d.crush > 0f) {
                if (v.cnt-- <= 0) { v.cnt = (1 + d.crush * 6).toInt(); val q = 16f - d.crush * 12f; v.hold = (s * q).toInt() / q }
                s = v.hold
            }
            sum += s
            v.t += INV_SR
        }
        return sum
    }
}
