package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Haunted Disco – Hochkant-Rhythmusspiel nach dem Prinzip von Piano Tiles (2014).
 * Gespenster fallen in 4 Bahnen exakt im Takt der Disco-Musik auf die Leuchtlinie.
 * Tippe die Bahn, wenn ein Gespenst die Linie erreicht. Verpasst oder ins Leere getippt = Leben weg.
 *
 * Zeitbasis ist ausschließlich host.beat (hörbare Taktposition): Jedes Gespenst hat einen Ziel-Schlag,
 * seine Höhe ergibt sich aus (Ziel-Schlag − host.beat), Treffer werden gegen host.beat bewertet.
 */
class HauntedDisco : MiniGame() {
    override val info = GameInfo(
        21, "haunteddisco", "Haunted Disco", "Piano Tiles (2014)",
        "Tippe die Bahn, wenn ein Gespenst die Leuchtlinie erreicht.",
        "Tap the lane when a ghost reaches the glowing line."
    )
    override val theme = Theme(
        0xFF1A0830.toInt(), 0xCC2E1050.toInt(), 0xFFFFF4FF.toInt(),
        0xFF3DFFA8.toInt(), 0xFFFF4FC8.toInt(),
        Typeface.create("sans-serif-black", Typeface.ITALIC)
    )
    override val portrait = true

    // C-Dur, I–V–vi–IV (C G Am F), Four-on-the-floor, Oktav-Bass
    override val song = Song(
        bpm = BPM0, bpmMax = BPM1, root = 60, scale = Scales.MAJOR,
        progression = intArrayOf(0, 4, 5, 3),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.DISCO, bassStyle = BassStyle.OCTAVE, swing = 0f, density = 0.6f,
        leadOctave = 1, echo = 0.22f, vibrato = 0.25f, seed = 12
    )
    override val sfx = arrayOf(
        // 0–3: Synth-Stabs passend zum gerade klingenden Akkord (C, G, Am, F)
        SfxDef(Wave.PULSE25, 523.25f, 523.25f, 0.09f, 0.20f, arp = intArrayOf(0, 4, 7, 12)),
        SfxDef(Wave.PULSE25, 392.00f, 392.00f, 0.09f, 0.20f, arp = intArrayOf(0, 4, 7, 12)),
        SfxDef(Wave.PULSE25, 440.00f, 440.00f, 0.09f, 0.20f, arp = intArrayOf(0, 3, 7, 12)),
        SfxDef(Wave.PULSE25, 349.23f, 349.23f, 0.09f, 0.20f, arp = intArrayOf(0, 4, 7, 12)),
        SfxDef(Wave.PULSE50, 392f, 196f, 0.28f, 0.22f, vibrato = 0.4f),                    // 4 verpasst (G→G, „wah“)
        SfxDef(Wave.NOISE, 900f, 300f, 0.08f, 0.22f, noise = 1f),                           // 5 ins Leere (Clap)
        SfxDef(Wave.PULSE12, 523.25f, 523.25f, 0.32f, 0.24f, arp = intArrayOf(0, 4, 7, 12, 16)), // 6 Combo / Extra-Leben
        SfxDef(Wave.TRI, 523.25f, 130.8f, 1.0f, 0.30f, arp = intArrayOf(7, 4, 0), vibrato = 0.6f) // 7 Spielende
    )

    private companion object {
        const val BPM0 = 116f
        const val BPM1 = 140f
        const val LANES = 4
        const val MAXT = 64
        const val FACETS = 64
        const val SPOTS = 22
        const val WINDOWS = 9
        const val NPAT = 8
        val LANE_COL = intArrayOf(0xFF3DFFA8.toInt(), 0xFFFF4FC8.toInt(), 0xFFFFD640.toInt(), 0xFF45D8FF.toInt())
        // Rhythmus-Vorlagen je Takt: 8 Achtel, 'x' = Gespenst. Offbeats erst ab Stufe 2.
        val TPL = arrayOf(
            arrayOf("x...x...", "x...x...", "x.x.x...", "x...x.x."),
            arrayOf("x.x.x.x.", "x.x.x...", "x...x.x.", "x.x.x.x."),
            arrayOf("x.x.x.xx", "x.xxx.x.", "x.x.xxx.", "x.x.x.x."),
            arrayOf("x.xxx.xx", "xxx.x.xx", "x.xxxxx.", "x.xxx.x."),
            // Stufe 4 (erst nach ~100 s): lange Achtelketten
            arrayOf("xxxxx.xx", "x.xxxxxx", "xxxxxxx.", "xxx.xxxx")
        )
        // Bahn-Motive (wie Melodiekonturen)
        val PAT = arrayOf(
            intArrayOf(0, 1, 2, 3), intArrayOf(3, 2, 1, 0), intArrayOf(0, 2, 1, 3), intArrayOf(1, 2, 1, 2),
            intArrayOf(0, 3, 1, 2), intArrayOf(0, 1, 2, 1), intArrayOf(3, 1, 2, 0), intArrayOf(2, 0, 3, 1)
        )
    }

    // ---- Zeichenwerkzeuge ----
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val bgPaint = Paint()
    private val text = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ghostPath = Path()
    private val castlePath = Path()
    private val rayPath = Path()
    private val tmpRect = RectF()
    private val numBuf = CharArray(10)
    private val numTmp = CharArray(10)
    private val comboLabel = "COMBO".toCharArray()
    private val multLabel = "x".toCharArray()

    // ---- Gespenster ----
    private val tBeat = FloatArray(MAXT)    // Ziel-Schlag
    private val tLane = IntArray(MAXT)
    private val tState = IntArray(MAXT)     // 0 aus, 1 aktiv, 2 getroffen, 3 verpasst
    private val tTimer = FloatArray(MAXT)
    private val tPhase = FloatArray(MAXT)
    private val tPair = IntArray(MAXT)      // Partner bei Doppel-Gespenst, sonst -1
    private val tPerfect = BooleanArray(MAXT)

    // ---- Deko ----
    private val facetX = FloatArray(FACETS)
    private val facetY = FloatArray(FACETS)
    private var facetN = 0
    private val spotX = FloatArray(SPOTS)
    private val spotY = FloatArray(SPOTS)
    private val spotV = FloatArray(SPOTS)
    private val winX = FloatArray(WINDOWS)
    private val winY = FloatArray(WINDOWS)
    private val winPh = FloatArray(WINDOWS)
    private val padFlash = FloatArray(LANES)
    private val padErr = FloatArray(LANES)
    private val padPerfect = BooleanArray(LANES)

    // ---- Zustand ----
    private var elapsed = 0f
    private var nextMeasure = 1
    private var patA = 0; private var patB = 1; private var mirA = false
    private var prevLane = -1
    private var prevBeat = -10f
    private var lives = 3
    private var combo = 0
    private var bestCombo = 0
    private var invul = 0f
    private var redFlash = 0f
    private var ballFlash = 0f
    private var dead = false
    private var bgShader: Shader? = null
    private var shaderH = -1f

    // ---- Geometrie (Hochkant 9:20) ----
    private val fieldL get() = host.w * 0.05f
    private val laneW get() = host.w * 0.9f / LANES
    private val laneTop get() = host.h * 0.145f
    private val laneBot get() = host.h * 0.965f
    private val hitY get() = host.h * 0.745f
    private val ghostR get() = laneW * 0.33f
    private fun laneX(l: Int) = fieldL + laneW * (l + 0.5f)

    // ---- Takt / Tempo ----
    private fun intensityRaw() = ((elapsed - 2f) / 100f).coerceIn(0f, 1f)
    override fun intensity() = intensityRaw()
    private fun bpm() = song.bpm + (song.bpmMax - song.bpm) * intensityRaw()
    /**
     * Zweite, tempounabhängige Steigerung ab ~100 s (Musiktempo bleibt dann konstant):
     * 0 bei 100 s, 1 bei 250 s, max 1.3 (~295 s). Verkürzt Fallzeit, verdichtet Muster, verengt Toleranz.
     */
    private fun over() = ((elapsed - 100f) / 150f).coerceIn(0f, 1.3f)
    private fun travelBeats() = 3.2f - 0.7f * intensityRaw() - 0.69f * over()
    private fun pxPerBeat() = (hitY - laneTop) / travelBeats()
    private fun goodSec() = 0.150f - 0.030f * intensityRaw() - 0.06f * over()
    private fun perfectSec() = max(0.025f, 0.060f - 0.015f * intensityRaw() - 0.015f * over())

    override fun reset() {
        val w = host.w; val h = host.h; val u = host.u
        tState.fill(0); tPair.fill(-1)
        padFlash.fill(0f); padErr.fill(0f)
        elapsed = 0f; nextMeasure = 1; prevLane = -1; prevBeat = -10f
        lives = 3; combo = 0; bestCombo = 0; invul = 0f; redFlash = 0f; ballFlash = 0f; dead = false
        patA = host.rnd.nextInt(NPAT); patB = (patA + 1 + host.rnd.nextInt(NPAT - 1)) % NPAT; mirA = false

        if (shaderH != h) {
            shaderH = h
            bgShader = LinearGradient(0f, 0f, 0f, h,
                intArrayOf(0xFF3A1268.toInt(), 0xFF22094A.toInt(), 0xFF12052A.toInt(), 0xFF0A0318.toInt()),
                floatArrayOf(0f, 0.35f, 0.7f, 1f), Shader.TileMode.CLAMP)
        }
        bgPaint.shader = bgShader

        // Gespenst in Einheitsgröße (Kopf-Radius 0.8)
        ghostPath.reset()
        ghostPath.moveTo(-0.8f, 0f)
        tmpRect.set(-0.8f, -0.8f, 0.8f, 0.8f)
        ghostPath.arcTo(tmpRect, 180f, 180f, false)
        ghostPath.lineTo(0.8f, 0.72f)
        val seg = 1.6f / 3f
        var x0 = 0.8f
        for (k in 0 until 3) {
            val x1 = x0 - seg
            ghostPath.quadTo((x0 + x1) * 0.5f, 1.08f, x1, 0.72f)
            x0 = x1
        }
        ghostPath.close()

        // Schloss-Silhouette (symmetrisch, hinter den Bahnen)
        castlePath.reset()
        val base = h * 0.74f
        val cx = w * 0.5f
        castlePath.moveTo(0f, base)
        castlePath.lineTo(0f, h * 0.50f)
        castlePath.lineTo(w * 0.06f, h * 0.47f)
        castlePath.lineTo(w * 0.12f, h * 0.50f)
        castlePath.lineTo(w * 0.12f, h * 0.56f)
        // Zinnen links
        var mx = w * 0.12f; var up = true
        val mer = u * 0.035f
        while (mx < w * 0.32f) { castlePath.lineTo(mx, if (up) h * 0.555f else h * 0.565f); mx += mer; castlePath.lineTo(mx, if (up) h * 0.555f else h * 0.565f); up = !up }
        castlePath.lineTo(w * 0.32f, h * 0.43f)
        castlePath.lineTo(w * 0.30f, h * 0.43f)
        castlePath.lineTo(cx, h * 0.33f)
        castlePath.lineTo(w * 0.70f, h * 0.43f)
        castlePath.lineTo(w * 0.68f, h * 0.43f)
        castlePath.lineTo(w * 0.68f, h * 0.555f)
        mx = w * 0.68f; up = true
        while (mx < w * 0.88f) { castlePath.lineTo(mx, if (up) h * 0.555f else h * 0.565f); mx += mer; castlePath.lineTo(mx, if (up) h * 0.555f else h * 0.565f); up = !up }
        castlePath.lineTo(w * 0.88f, h * 0.50f)
        castlePath.lineTo(w * 0.94f, h * 0.47f)
        castlePath.lineTo(w, h * 0.50f)
        castlePath.lineTo(w, base)
        castlePath.close()
        val wx = floatArrayOf(0.06f, 0.5f, 0.5f, 0.94f, 0.42f, 0.58f, 0.2f, 0.8f, 0.5f)
        val wy = floatArrayOf(0.52f, 0.40f, 0.47f, 0.52f, 0.50f, 0.50f, 0.62f, 0.62f, 0.66f)
        val rr = kotlin.random.Random(2121)
        for (i in 0 until WINDOWS) { winX[i] = w * wx[i]; winY[i] = h * wy[i]; winPh[i] = rr.nextFloat() * 6f }

        // Facetten der Diskokugel
        val br = u * 0.075f
        val fs = br * 0.34f
        facetN = 0
        var fy = -br
        while (fy < br && facetN < FACETS) {
            var fx = -br
            while (fx < br && facetN < FACETS) {
                val px = fx + fs * 0.5f; val py = fy + fs * 0.5f
                if (px * px + py * py < br * br * 0.85f) { facetX[facetN] = px; facetY[facetN] = py; facetN++ }
                fx += fs
            }
            fy += fs
        }
        for (i in 0 until SPOTS) {
            spotX[i] = rr.nextFloat() * w
            spotY[i] = h * (0.15f + rr.nextFloat() * 0.6f)
            spotV[i] = u * (0.04f + rr.nextFloat() * 0.1f) * (if (rr.nextBoolean()) 1f else -1f)
        }
    }

    // ======================= Logik =======================

    override fun update(dt: Float) {
        if (dead) return
        elapsed += dt
        val beat = host.beat
        val inten = intensityRaw()
        invul = max(0f, invul - dt)
        redFlash = max(0f, redFlash - dt * 2.5f)
        ballFlash = max(0f, ballFlash - dt * 2f)
        for (l in 0 until LANES) { padFlash[l] = max(0f, padFlash[l] - dt * 4f); padErr[l] = max(0f, padErr[l] - dt * 3f) }
        for (i in 0 until SPOTS) {
            spotX[i] += spotV[i] * dt * (1f + inten)
            if (spotX[i] < 0f) spotX[i] += host.w else if (spotX[i] > host.w) spotX[i] -= host.w
        }

        // Noten takteweise vorausplanen (nur über host.beat)
        while (nextMeasure * 4f < beat + travelBeats() + 2f) {
            genMeasure(nextMeasure, beat)
            nextMeasure++
        }

        val goodBeats = goodSec() * bpm() / 60f
        for (i in 0 until MAXT) {
            when (tState[i]) {
                1 -> if (beat - tBeat[i] > goodBeats) {
                    tState[i] = 3; tTimer[i] = 0f
                    padErr[tLane[i]] = 1f
                    host.popup(laneX(tLane[i]), hitY - ghostR * 1.6f, "MISS", 0xFFFF6080.toInt())
                    loseLife(4)
                    if (dead) return
                }
                2 -> { tTimer[i] += dt; if (tTimer[i] > 0.35f) tState[i] = 0 }
                3 -> { tTimer[i] += dt; if (tTimer[i] > 0.7f) tState[i] = 0 }
            }
        }
    }

    /** Erzeugt einen Takt (4 Schläge ab Schlag m*4) aus Rhythmus-Vorlage und Bahn-Motiv. */
    private fun genMeasure(m: Int, beatNow: Float) {
        val rnd = host.rnd
        val inten = intensityRaw()
        val pos = m % 4                         // Position in der 4-Takt-Phrase
        if (pos == 0) {
            patA = rnd.nextInt(NPAT)
            patB = (patA + 1 + rnd.nextInt(NPAT - 1)) % NPAT
            mirA = rnd.nextBoolean()
        }
        val ov = over()
        var lvl = (inten * 4f + rnd.nextFloat() * 0.6f - 0.3f).toInt().coerceIn(0, 3)
        if (lvl == 3 && rnd.nextFloat() < ov) lvl = 4
        if (m <= 2) lvl = 0
        if (pos == 3 && lvl < 3 && ov < 0.3f) lvl = max(0, lvl - 1)  // Atempause am Phrasenende
        val tpl = TPL[lvl][if (pos == 3) 0 else rnd.nextInt(4)]
        val pat = PAT[if (pos == 2) patB else patA]
        val mirror = (pos == 1) != mirA
        val shift = if (pos == 3) 1 else 0
        val pDouble = max(0f, inten - 0.25f) * 0.7f + ov * 0.45f
        var idx = 0
        for (s in 0 until 8) {
            if (tpl[s] != 'x') continue
            val b = m * 4f + s * 0.5f
            if (b < beatNow + 1.2f) { idx++; continue }
            var lane = pat[(idx + shift) % 4]
            if (mirror) lane = 3 - lane
            if (lane == prevLane && b - prevBeat < 0.75f) lane = (lane + 1) % LANES
            val a = spawn(lane, b)
            // Doppel-Gespenst nur auf Zählzeiten 1 und 3, wenn die Nachbar-Achtel frei sind
            // später (ov > 0.4) auch auf 2 und 4; ab ov > 0.5 selten Dreifach-Kombinationen
            val strong = s == 0 || s == 4 || (ov > 0.4f && (s == 2 || s == 6))
            val freeAround = (s == 0 || tpl[s - 1] != 'x') && (s == 7 || tpl[s + 1] != 'x')
            if (a >= 0 && strong && (freeAround || inten > 0.75f) && rnd.nextFloat() < pDouble * (if (s == 0) 1.3f else 0.8f)) {
                val triple = ov > 0.5f && s == 0 && freeAround && rnd.nextFloat() < 0.35f * ov
                if (triple) {
                    val c = spawn((lane + 1) % LANES, b)
                    val d = spawn((lane + 2) % LANES, b)
                    if (c >= 0 && d >= 0) { tPair[a] = c; tPair[c] = d; tPair[d] = a }
                    else if (c >= 0) { tPair[a] = c; tPair[c] = a }
                } else {
                    val l2 = if (ov > 0.2f && rnd.nextFloat() < 0.4f) (lane + 1) % LANES else (lane + 2) % LANES
                    val c = spawn(l2, b)
                    if (c >= 0) { tPair[a] = c; tPair[c] = a }
                }
            }
            prevLane = lane; prevBeat = b
            idx++
        }
    }

    private fun spawn(lane: Int, b: Float): Int {
        for (i in 0 until MAXT) if (tState[i] == 0) {
            tState[i] = 1; tBeat[i] = b; tLane[i] = lane; tTimer[i] = 0f; tPair[i] = -1
            tPhase[i] = host.rnd.nextFloat() * 6.28f
            return i
        }
        return -1
    }

    private fun loseLife(sound: Int) {
        combo = 0
        if (invul > 0f) return
        lives--
        invul = 0.5f
        redFlash = 1f
        host.shake(0.45f)
        if (lives <= 0) {
            dead = true
            host.sfx(7)
            for (l in 0 until LANES) host.burst(laneX(l), hitY, LANE_COL[l], 22)
            host.shake(1f)
            host.gameOver()
        } else host.sfx(sound)
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (dead || y < host.h * 0.1f) return
        val lane = ((x - fieldL) / laneW).toInt().coerceIn(0, LANES - 1)
        val beat = host.beat
        val secPerBeat = 60f / bpm()
        var best = -1
        var bestD = 99f
        for (i in 0 until MAXT) if (tState[i] == 1 && tLane[i] == lane) {
            val d = (beat - tBeat[i]) * secPerBeat
            if (abs(d) < abs(bestD)) { bestD = d; best = i }
        }
        val lx = laneX(lane)
        if (best >= 0 && abs(bestD) <= goodSec()) {
            val perfect = abs(bestD) <= perfectSec()
            tState[best] = 2; tTimer[best] = 0f; tPerfect[best] = perfect
            combo++
            if (combo > bestCombo) bestCombo = combo
            val mult = min(5, 1 + combo / 20)
            host.addScore((if (perfect) 3 else 1) * mult)
            padFlash[lane] = 1f; padPerfect[lane] = perfect
            // Synth-Stab im Akkord des Taktes, in dem das Gespenst liegt
            host.sfx(Math.floorMod(floor(tBeat[best] / 4f).toInt(), 4))
            if (perfect) {
                host.burst(lx, hitY, LANE_COL[lane], 16)
                host.popup(lx, hitY - ghostR * 1.7f, "PERFECT", LANE_COL[lane])
            } else {
                host.burst(lx, hitY, 0xFFFFFFFF.toInt(), 7)
                host.popup(lx, hitY - ghostR * 1.7f, if (bestD < 0f) "EARLY" else "LATE", 0xFFFFF4FF.toInt())
            }
            if (combo % 25 == 0) {
                host.sfx(6)
                ballFlash = 1f
                host.shake(0.15f)
                if (combo % (if (over() > 0f) 100 else 50) == 0 && lives < 3) {
                    lives++
                    host.popup(host.w * 0.5f, host.h * 0.3f, "+1 LIFE", theme.accent)
                } else host.popup(host.w * 0.5f, host.h * 0.3f, "DISCO FEVER!", theme.accent2)
            }
        } else if (best >= 0 && bestD < 0f && bestD > -0.32f) {
            // zu früh: nur Combo weg, Gespenst bleibt
            combo = 0
            padErr[lane] = 0.6f
            host.popup(lx, hitY - ghostR * 1.7f, "TOO EARLY", 0xFFFFA0C0.toInt())
            host.sfx(5)
        } else if (best >= 0 && bestD > 0f && bestD < goodSec() + 0.1f) {
            // knapp zu spät: dieses Gespenst gilt als verpasst
            tState[best] = 3; tTimer[best] = 0f
            padErr[lane] = 1f
            host.popup(lx, hitY - ghostR * 1.7f, "MISS", 0xFFFF6080.toInt())
            loseLife(4)
        } else if (beat < 3.5f) {
            padErr[lane] = 0.5f            // Schonfrist vor dem ersten Gespenst
        } else {
            padErr[lane] = 1f
            host.popup(lx, hitY - ghostR * 1.7f, "OOPS", 0xFFFF6080.toInt())
            loseLife(5)
        }
    }

    // ======================= Zeichnen =======================

    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val u = host.u
        val beat = host.beat
        val t = elapsed
        val beatPhase = beat - floor(beat)
        val pulse = (1f - beatPhase) * (1f - beatPhase)
        val beatIdx = floor(beat).toInt()
        val top = laneTop; val bot = laneBot; val hy = hitY
        val lw = laneW; val fl = fieldL
        val gr = ghostR
        val ppb = pxPerBeat()

        // Hintergrund
        c.drawRect(0f, 0f, w, h, bgPaint)
        // Mond
        val mxp = w * 0.22f; val myp = h * 0.24f
        fill.color = 0x30F6E8FF; c.drawCircle(mxp, myp, u * 0.15f, fill)
        fill.color = 0xFFF4E9FF.toInt(); c.drawCircle(mxp, myp, u * 0.095f, fill)
        fill.color = 0xFFDCCBEE.toInt()
        c.drawCircle(mxp - u * 0.03f, myp - u * 0.02f, u * 0.02f, fill)
        c.drawCircle(mxp + u * 0.03f, myp + u * 0.03f, u * 0.014f, fill)

        // Lichtstrahlen der Diskokugel
        val bx = w * 0.5f; val by = h * 0.108f; val br = u * 0.075f
        for (k in 0 until 8) {
            val a = 1.5708f + sin(t * 0.7f + k * 0.8f) * 1.2f
            val spread = 0.045f
            val len = h * 0.9f
            rayPath.reset()
            rayPath.moveTo(bx, by)
            rayPath.lineTo(bx + cos(a - spread) * len, by + sin(a - spread) * len)
            rayPath.lineTo(bx + cos(a + spread) * len, by + sin(a + spread) * len)
            rayPath.close()
            fill.color = (LANE_COL[k % LANES] and 0x00FFFFFF) or ((16 + (16 * pulse).toInt() + (30 * ballFlash).toInt()) shl 24)
            c.drawPath(rayPath, fill)
        }

        // Schloss
        fill.color = 0xFF1E0B36.toInt()
        c.drawPath(castlePath, fill)
        for (i in 0 until WINDOWS) {
            val g = 0.55f + 0.45f * sin(t * 2.3f + winPh[i])
            fill.color = (0xFFD640 or ((40 + (60 * g).toInt()) shl 24))
            tmpRect.set(winX[i] - u * 0.016f, winY[i] - u * 0.026f, winX[i] + u * 0.016f, winY[i] + u * 0.03f)
            c.drawRoundRect(tmpRect, u * 0.016f, u * 0.016f, fill)
        }

        // Reflexpunkte
        for (i in 0 until SPOTS) {
            fill.color = (LANE_COL[i % LANES] and 0x00FFFFFF) or ((50 + (70 * pulse).toInt()) shl 24)
            c.drawCircle(spotX[i], spotY[i], u * (0.007f + 0.005f * (i % 3)), fill)
        }

        // Bahnen: halbtransparenter Leuchtboden, Kacheln laufen im Takt nach unten
        val tileH = ppb
        var off = (beat * ppb) % tileH
        if (off < 0f) off += tileH
        for (l in 0 until LANES) {
            val x0 = fl + l * lw
            val col = LANE_COL[l] and 0x00FFFFFF
            fill.color = 0x55100322
            c.drawRect(x0, top, x0 + lw, bot, fill)
            var k = -1
            while (true) {
                val yb = hy - k * tileH + off      // Unterkante dieser Kachel
                val yt = yb - tileH
                if (yb < top) break
                if (yt < hy) {
                    val worldRow = beatIdx + k  // zählt im Takt mit
                    val lit = Math.floorMod(worldRow + l, 4) == 0 || Math.floorMod(worldRow - l, 4) == 0
                    val a = if (lit) (18 + 34 * pulse).toInt() else 10
                    fill.color = col or (a shl 24)
                    tmpRect.set(x0 + u * 0.008f, max(top, yt) + u * 0.006f, x0 + lw - u * 0.008f, min(hy, yb) - u * 0.006f)
                    if (tmpRect.bottom > tmpRect.top) c.drawRoundRect(tmpRect, u * 0.014f, u * 0.014f, fill)
                }
                k++
                if (k > 40) break
            }
            stroke.strokeWidth = u * 0.004f
            stroke.color = col or ((0x50 + (0x40 * pulse).toInt()) shl 24)
            c.drawLine(x0, top, x0, bot, stroke)
        }
        stroke.color = 0x70FFFFFF
        c.drawLine(fl + LANES * lw, top, fl + LANES * lw, bot, stroke)
        // Ausblendkante oben
        fill.color = 0xFF2A0D55.toInt()
        tmpRect.set(fl - u * 0.01f, top - u * 0.02f, fl + LANES * lw + u * 0.01f, top + u * 0.006f)
        c.drawRoundRect(tmpRect, u * 0.01f, u * 0.01f, fill)

        // Tanzfläche unter der Trefferlinie (Tipp-Felder) mit tanzenden Gespenstern
        val padTop = hy + gr * 1.25f
        val bounce = abs(sin(beat * 3.14159f))
        for (l in 0 until LANES) {
            val x0 = fl + l * lw
            val col = LANE_COL[l] and 0x00FFFFFF
            val a = (40 + 40 * pulse + 150 * padFlash[l]).toInt().coerceAtMost(255)
            fill.color = if (padErr[l] > 0f) (0xFF3050 or ((60 + 120 * padErr[l]).toInt() shl 24)) else (col or (a shl 24))
            tmpRect.set(x0 + u * 0.012f, padTop, x0 + lw - u * 0.012f, bot - u * 0.01f)
            c.drawRoundRect(tmpRect, u * 0.03f, u * 0.03f, fill)
            stroke.strokeWidth = u * 0.006f
            stroke.color = col or (0xC0 shl 24)
            c.drawRoundRect(tmpRect, u * 0.03f, u * 0.03f, stroke)
            // kleiner Tänzer
            val dx = laneX(l)
            val dy = bot - u * 0.12f - bounce * u * 0.03f - padFlash[l] * u * 0.03f
            val side = if ((beatIdx + l) % 2 == 0) 1f else -1f
            drawGhost(c, dx, dy, u * 0.055f, LANE_COL[l], 255, side * 10f * bounce, 0, pulse, side * bounce)
        }

        // Trefferlinie
        val lineA = (90 + (120 * pulse).toInt()).coerceAtMost(255)
        fill.color = 0x3DFFA8 or ((30 + (40 * pulse).toInt()) shl 24)
        c.drawRect(fl, hy - u * (0.03f + 0.012f * pulse), fl + LANES * lw, hy + u * (0.03f + 0.012f * pulse), fill)
        fill.color = 0xFFFFFF or (lineA shl 24)
        c.drawRect(fl, hy - u * 0.005f, fl + LANES * lw, hy + u * 0.005f, fill)

        // Empfänger (Umrisse)
        for (l in 0 until LANES) {
            val lx = laneX(l)
            val sc = gr * (1.04f + 0.08f * pulse + 0.15f * padFlash[l])
            c.save()
            c.translate(lx, hy)
            c.scale(sc, sc)
            if (padFlash[l] > 0f) {
                fill.color = (if (padPerfect[l]) LANE_COL[l] else 0xFFFFFFFF.toInt()) and 0x00FFFFFF or ((padFlash[l] * 170).toInt() shl 24)
                c.drawPath(ghostPath, fill)
            }
            stroke.strokeWidth = 0.09f
            stroke.color = if (padErr[l] > 0f) 0xFFFF4060.toInt() else (LANE_COL[l] and 0x00FFFFFF) or (0xB8 shl 24)
            c.drawPath(ghostPath, stroke)
            c.restore()
        }

        // Verbindungslinien der Doppel-Gespenster
        for (i in 0 until MAXT) {
            val j = tPair[i]
            if (j < 0 || j == i || tState[i] != 1 || tState[j] != 1 || (tPair[j] == i && j < i)) continue
            val y = hy - (tBeat[i] - beat) * ppb
            if (y < top) continue
            stroke.strokeWidth = u * 0.012f
            stroke.color = 0x90FFFFFF.toInt()
            c.drawLine(laneX(tLane[i]), y, laneX(tLane[j]), y, stroke)
        }

        // Gespenster
        val wob = sin(beat * 3.14159f) * 8f
        for (i in 0 until MAXT) {
            val st = tState[i]
            if (st == 0) continue
            val l = tLane[i]
            val lx = laneX(l)
            var y = hy - (tBeat[i] - beat) * ppb
            var scale = gr
            var alpha = 255
            var mood = 0
            var col = LANE_COL[l]
            when (st) {
                1 -> {
                    if (y < top - gr) continue
                    alpha = (255f * ((y - (top - gr)) / (gr * 2.2f)).coerceIn(0f, 1f)).toInt()
                    // Leuchtspur nach oben
                    fill.color = (col and 0x00FFFFFF) or ((alpha * 40 / 255) shl 24)
                    tmpRect.set(lx - gr * 0.6f, max(top, y - gr * 3.2f), lx + gr * 0.6f, y)
                    if (tmpRect.bottom > tmpRect.top) c.drawRoundRect(tmpRect, gr * 0.6f, gr * 0.6f, fill)
                }
                2 -> { val k = tTimer[i] / 0.35f; scale = gr * (1f + 0.7f * k); alpha = (255 * (1f - k)).toInt(); y = hy - gr * 1.5f * k; mood = 1 }
                3 -> { val k = tTimer[i] / 0.7f; alpha = (210 * (1f - k)).toInt(); y = max(y, hy) + gr * 0.4f * k; mood = 2; col = 0xFF8A7A9A.toInt() }
            }
            if (alpha <= 0) continue
            drawGhost(c, lx, y + sin(t * 6f + tPhase[i]) * gr * 0.05f, scale, col, alpha, if (st == 1) wob else 0f, mood, pulse, sin(beat * 3.14159f + tPhase[i]))
        }

        // Diskokugel (über allem, hängt unter der Punkteanzeige)
        stroke.strokeWidth = u * 0.006f; stroke.color = 0xFFA898C0.toInt()
        c.drawLine(bx, h * 0.07f, bx, by - br, stroke)
        fill.color = (0xFFFFFF) or ((30 + (60 * pulse).toInt() + (120 * ballFlash).toInt()).coerceAtMost(255) shl 24)
        c.drawCircle(bx, by, br * (1.2f + 0.12f * pulse), fill)
        fill.color = 0xFF3A3150.toInt(); c.drawCircle(bx, by, br, fill)
        val fs = br * 0.34f
        val rot = t * 3f
        for (i in 0 until facetN) {
            val v = 0.5f + 0.5f * sin(rot + facetX[i] / fs * 1.3f + facetY[i] / fs * 0.4f)
            val gray = (100 + 155 * v).toInt().coerceAtMost(255)
            fill.color = when (i % 5) {
                0 -> (0xFF000000.toInt() or (gray shl 16) or ((gray / 2) shl 8) or gray)
                1 -> (0xFF000000.toInt() or ((gray / 2) shl 16) or (gray shl 8) or (gray * 3 / 4))
                2 -> (0xFF000000.toInt() or (gray shl 16) or ((gray * 5 / 6) shl 8) or (gray / 3))
                else -> (0xFF000000.toInt() or (gray shl 16) or (gray shl 8) or gray)
            }
            c.drawRect(bx + facetX[i] - fs * 0.42f, by + facetY[i] - fs * 0.42f, bx + facetX[i] + fs * 0.42f, by + facetY[i] + fs * 0.42f, fill)
        }
        fill.color = 0x90FFFFFF.toInt(); c.drawCircle(bx - br * 0.35f, by - br * 0.35f, br * 0.18f, fill)

        // HUD links: Leben (kleine Gespenster)
        val iconR = u * 0.034f
        val hudY = h * 0.045f
        for (k in 0 until 3) {
            val ix = u * 0.08f + k * u * 0.095f
            if (k < lives) {
                val blink = invul > 0f && ((invul * 12f).toInt() % 2 == 0)
                drawGhost(c, ix, hudY, iconR, if (blink) 0xFFFFFFFF.toInt() else theme.accent, 255, 0f, 0, pulse, 0f)
            } else {
                c.save(); c.translate(ix, hudY); c.scale(iconR, iconR)
                stroke.strokeWidth = 0.12f; stroke.color = 0x66FFFFFF
                c.drawPath(ghostPath, stroke)
                c.restore()
            }
        }
        // HUD rechts: Combo + Multiplikator
        if (combo >= 2) {
            text.typeface = theme.font
            text.textAlign = Paint.Align.RIGHT
            val rx = w * 0.95f
            text.textSize = u * 0.04f
            text.color = theme.accent2
            c.drawText(comboLabel, 0, comboLabel.size, rx, h * 0.03f, text)
            val n = fmt(combo)
            text.textSize = u * (0.07f + 0.012f * pulse)
            text.color = 0xFFFFFFFF.toInt()
            c.drawText(numBuf, 0, n, rx, h * 0.066f, text)
            val mult = min(5, 1 + combo / 20)
            if (mult > 1) {
                val m = fmt(mult)
                text.textSize = u * 0.045f
                text.color = theme.accent
                val tw = text.measureText(numBuf, 0, m)
                c.drawText(numBuf, 0, m, rx - u * 0.17f, h * 0.066f, text)
                c.drawText(multLabel, 0, 1, rx - u * 0.17f - tw, h * 0.066f, text)
            }
        }

        if (redFlash > 0f) {
            fill.color = 0xFF2040 or ((redFlash * 80).toInt() shl 24)
            c.drawRect(0f, 0f, w, h, fill)
        }
    }

    /** Fröhliches Gespenst mit Ärmchen. mood: 0 froh, 1 jubelnd, 2 traurig. */
    private fun drawGhost(c: Canvas, x: Float, y: Float, r: Float, col: Int, alpha: Int, rot: Float, mood: Int, pulse: Float, arm: Float) {
        c.save()
        c.translate(x, y)
        c.rotate(rot)
        c.scale(r, r)
        val rgb = col and 0x00FFFFFF
        fill.color = rgb or ((alpha * 50 / 255) shl 24)
        c.drawCircle(0f, 0.1f, 1.3f, fill)
        // Ärmchen
        stroke.strokeWidth = 0.28f
        stroke.color = rgb or (alpha shl 24)
        val la = if (mood == 1) -0.9f else -0.2f - 0.5f * arm
        val ra = if (mood == 1) -0.9f else -0.2f + 0.5f * arm
        if (mood != 2) {
            c.drawLine(-0.7f, 0.2f, -1.15f, 0.2f + la, stroke)
            c.drawLine(0.7f, 0.2f, 1.15f, 0.2f + ra, stroke)
        }
        fill.color = rgb or (alpha shl 24)
        c.drawPath(ghostPath, fill)
        fill.color = 0xFFFFFF or ((alpha * 100 / 255) shl 24)
        c.drawCircle(-0.38f, -0.48f, 0.17f, fill)
        val dark = 0x1A0628 or (alpha shl 24)
        when (mood) {
            1 -> {
                stroke.strokeWidth = 0.12f; stroke.color = dark
                c.drawLine(-0.48f, -0.1f, -0.3f, -0.25f, stroke); c.drawLine(-0.3f, -0.25f, -0.12f, -0.1f, stroke)
                c.drawLine(0.12f, -0.1f, 0.3f, -0.25f, stroke); c.drawLine(0.3f, -0.25f, 0.48f, -0.1f, stroke)
                fill.color = dark; c.drawCircle(0f, 0.28f, 0.17f, fill)
            }
            2 -> {
                stroke.strokeWidth = 0.1f; stroke.color = dark
                c.drawLine(-0.45f, -0.25f, -0.15f, -0.02f, stroke); c.drawLine(-0.45f, -0.02f, -0.15f, -0.25f, stroke)
                c.drawLine(0.15f, -0.25f, 0.45f, -0.02f, stroke); c.drawLine(0.15f, -0.02f, 0.45f, -0.25f, stroke)
            }
            else -> {
                fill.color = 0xFFFFFF or (alpha shl 24)
                c.drawCircle(-0.3f, -0.15f, 0.21f, fill); c.drawCircle(0.3f, -0.15f, 0.21f, fill)
                fill.color = dark
                c.drawCircle(-0.27f, -0.12f, 0.11f, fill); c.drawCircle(0.33f, -0.12f, 0.11f, fill)
                // Lächeln
                stroke.strokeWidth = 0.1f; stroke.color = dark
                tmpRect.set(-0.22f, 0.02f, 0.22f, 0.32f + 0.06f * pulse)
                c.drawArc(tmpRect, 20f, 140f, false, stroke)
                // Bäckchen
                fill.color = 0xFF7AB0 or ((alpha * 120 / 255) shl 24)
                c.drawCircle(-0.5f, 0.12f, 0.1f, fill); c.drawCircle(0.5f, 0.12f, 0.1f, fill)
            }
        }
        c.restore()
    }

    private fun fmt(v0: Int): Int {
        var v = v0; var n = 0
        do { numTmp[n++] = ('0' + v % 10); v /= 10 } while (v > 0 && n < 10)
        for (i in 0 until n) numBuf[i] = numTmp[n - 1 - i]
        return n
    }
}
