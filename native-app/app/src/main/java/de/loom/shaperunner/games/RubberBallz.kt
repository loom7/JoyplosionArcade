package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Rubber Ballz – Breakout/Arkanoid im Spielzimmer.
 * Quietschende Gummibälle prallen (mit sichtbarem Stauchen) vom Gummischläger ab und zerplatzen
 * bunte Gummisteine. In Wellen rücken neue Reihen nach; erreichen sie die Warnlinie oder fällt der
 * letzte Ball herunter, ist die Runde vorbei.
 */
class RubberBallz : MiniGame() {

    override val info = GameInfo(
        16, "rubberballz", "Rubber Ballz", "Breakout (1976) / Arkanoid (1986)",
        "Ziehe den Gummischläger nach links und rechts und halte die Bälle im Spiel.",
        "Drag the rubber paddle left and right and keep the balls bouncing."
    )

    override val theme = Theme(
        0xFF241A4D.toInt(), 0xCC3B2A78.toInt(), Color.WHITE,
        0xFFFF3D8B.toInt(), 0xFFFFD93D.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )

    /** Handgeschriebenes Stück „Gummiball-Hüpfer“: federndes Oktav-Motiv (A) und gesanglicher Mittelteil (B), 16 Takte. */
    override val song = Song(
        bpm = 112f, bpmMax = 150f, root = 50, scale = Scales.MINOR,
        progression = intArrayOf(0, 0, 5, 6, 0, 0, 5, 6, 2, 6, 3, 0, 2, 6, 5, 6),
        leadWave = Wave.PULSE25, bassWave = Wave.PULSE50, arpWave = Wave.PULSE12,
        drums = Drums.BREAK, bassStyle = BassStyle.OCTAVE,
        swing = 0.10f, echo = 0.16f, vibrato = 0.3f,
        tune = Tune(
            lead = """
                d5 . d6 . a5 . f5 . d5 . f5 a5 . . c6 . |
                d6 . . a5 . . f5 . g5 . a5 . - . - . |
                bb4 . bb5 . f5 . d5 . bb4 . d5 f5 . . a5 . |
                g5 . . e5 . . c5 . e5 . g5 . c6 . - . |
                d5 . d6 . a5 . f5 . d5 . f5 a5 . . c6 . |
                d6 . . a5 . . f5 . g5 . a5 . - . - . |
                bb5 . . f5 . . d5 . f5 . bb5 . d6 . bb5 . |
                c6 . . g5 . . e5 . c5 . e5 . g5 . - . |
                f5 . g5 . a5 . . . c6 . . . a5 . g5 . |
                g5 . . . e5 . f5 . g5 . . . - . - . |
                bb5 . a5 . g5 . . . bb5 . c6 . d6 . . . |
                a5 . . . g5 . f5 . e5 . . . d5 . - . |
                f5 . f6 . c6 . a5 . f5 . a5 c6 . . e6 . |
                e6 . . c6 . . g5 . a5 . c6 . - . - . |
                bb4 . bb5 . f5 . d5 . bb4 . d5 f5 . . a5 . |
                e5 g5 c6 e6 c6 g5 e5 g5 c6 e6 g6 . - . - .
            """,
            harmony = """
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . e5 . . . g5 . - . |
                - . a4 . - . a4 . - . a4 . - . a4 . |
                - . a4 . - . a4 . - . a4 . - . f4 . |
                - . bb4 . - . bb4 . - . bb4 . - . bb4 . |
                - . g4 . - . g4 . - . g4 . - . e4 . |
                a4 . . . . . . . c5 . . . . . . . |
                c5 . . . . . . . e5 . . . - . . . |
                g4 . . . . . . . bb4 . . . . . . . |
                f4 . . . . . . . a4 . . . . . - . |
                - . a4 . - . a4 . - . c5 . - . c5 . |
                - . g4 . - . g4 . - . c5 . - . e4 . |
                - . bb4 . - . bb4 . - . bb4 . - . f4 . |
                - . . . . . . . . . . . . . . .
            """,
            bassA = "x . X . - x . X . x X . x . X .",
            bassB = "x . . x . . X . x . . x . X 5 .",
            kick = "x.....x.x..x....", snare = "....x.......x..x", hat = "x.o.x.o.x.o.x.o.",
            scoop = 0.35f, harmonyWave = Wave.TRI,
            bassOctave = 1, bassGain = 0.72f, leadGain = 1.25f, sparkle = true
        )
    )

    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 210f, 560f, 0.13f, 0.32f, vibrato = 0.35f),                  // 0 Schläger-Boing
        SfxDef(Wave.PULSE25, 900f, 1700f, 0.08f, 0.2f, arp = intArrayOf(0, 7)),         // 1 Stein zerplatzt (Quietschen)
        SfxDef(Wave.TRI, 620f, 940f, 0.06f, 0.22f),                                     // 2 Stein getroffen
        SfxDef(Wave.SINE, 340f, 250f, 0.05f, 0.15f),                                    // 3 Wand
        SfxDef(Wave.PULSE50, 523f, 523f, 0.36f, 0.24f, arp = intArrayOf(0, 4, 7, 12, 16)), // 4 Breiter Schläger
        SfxDef(Wave.SINE, 620f, 80f, 0.65f, 0.32f, vibrato = 0.6f),                     // 5 Ball verloren / Ende
        SfxDef(Wave.TRI, 170f, 110f, 0.18f, 0.22f, noise = 0.2f),                       // 6 Reihe rückt nach
        SfxDef(Wave.PULSE25, 660f, 660f, 0.3f, 0.24f, arp = intArrayOf(0, 7, 12, 19, 24)), // 7 Multiball
        SfxDef(Wave.SINE, 1200f, 1800f, 0.1f, 0.18f, arp = intArrayOf(0, 12)),           // 8 Power-up erscheint
        SfxDef(Wave.SAW, 300f, 900f, 0.4f, 0.22f, noise = 0.25f, arp = intArrayOf(0, 5, 9)), // 9 Feuerball
        SfxDef(Wave.TRI, 700f, 180f, 0.5f, 0.24f, vibrato = 0.4f),                      // 10 Zeitlupe
        SfxDef(Wave.PULSE50, 392f, 784f, 0.3f, 0.22f, arp = intArrayOf(0, 7, 12)),       // 11 Schutzboden
        SfxDef(Wave.SAW, 200f, 40f, 0.5f, 0.3f, noise = 0.7f),                           // 12 Bombe
        SfxDef(Wave.SINE, 300f, 1000f, 0.2f, 0.3f, arp = intArrayOf(0, 12, 7))           // 13 Boden fängt Ball
    )

    // ---------------- Konstanten ----------------
    private val ROWS = 12
    private val COLS = 14
    private val MAXB = 8
    private val MAXP = 6

    private val palette = intArrayOf(
        0xFFFF3D6E.toInt(), 0xFFFF8A2B.toInt(), 0xFFFFD23F.toInt(), 0xFF4BE37A.toInt(),
        0xFF2EC4FF.toInt(), 0xFF8C5BFF.toInt(), 0xFFFF5BD8.toInt()
    )
    private val palLight = IntArray(palette.size)
    private val palDark = IntArray(palette.size)
    private val PTS = Array(12) { "+$it" }

    // ---------------- Grafik-Objekte ----------------
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val pDash = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val pBg = Paint()
    private val pText = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER; typeface = Typeface.create("casual", Typeface.BOLD) }
    private val r = RectF()
    private var bgShader: LinearGradient? = null
    private var shaderH = -1f

    // ---------------- Spielfeld ----------------
    private var playL = 0f; private var playR = 0f; private var playT = 0f
    private var cellW = 0f; private var cellH = 0f; private var gridTop = 0f
    private var paddleY = 0f; private var dangerY = 0f; private var ballR = 0f

    // ---------------- Steine ----------------
    private val hp = IntArray(ROWS * COLS)
    private val maxHp = IntArray(ROWS * COLS)
    private val bcol = IntArray(ROWS * COLS)
    private val kind = IntArray(ROWS * COLS)   // 0 normal, 1 Multiball, 2 breit, 3 Feuerball, 4 Zeitlupe, 5 Schutzboden, 6 Bombe
    private val wob = FloatArray(ROWS * COLS)
    /** Verzögerung bis zum Erscheinen eines neuen Steins (> 0 = noch nicht da). */
    private val born = FloatArray(ROWS * COLS)
    /** Stein ist erschienen, während ein Ball in ihm steckte: wird ignoriert, bis kein Ball ihn mehr berührt. */
    private val ghost = BooleanArray(ROWS * COLS)
    private var slide = 0f
    private var rowColor = 0
    private var descendTimer = 0f
    private var descendInterval = 10f
    private var dangerFlash = 0f

    // ---------------- Bälle ----------------
    private val bx = FloatArray(MAXB); private val by = FloatArray(MAXB)
    private val bvx = FloatArray(MAXB); private val bvy = FloatArray(MAXB)
    private val bOn = BooleanArray(MAXB)
    private val bSq = FloatArray(MAXB)          // Stauch-Timer 1..0
    private val bSqX = BooleanArray(MAXB)       // true = Aufprall-Normale horizontal
    private val bCol = IntArray(MAXB)
    private var stuck = false
    private var speed = 0f

    // ---------------- Power-ups ----------------
    private val px = FloatArray(MAXP); private val py = FloatArray(MAXP)
    private val pKind = IntArray(MAXP); private val pOn = BooleanArray(MAXP)
    private val powCol = intArrayOf(0, 0xFFFF3D8B.toInt(), 0xFF2EC4FF.toInt(), 0xFFFF8A1F.toInt(),
        0xFF4BE37A.toInt(), 0xFFFFE14A.toInt(), 0xFFF2F2F2.toInt())
    private val powName = arrayOf("", "MULTIBALL!", "BREIT!", "FEUERBALL!", "ZEITLUPE!", "SCHUTZBODEN!", "BOMBE!")
    private val powDur = floatArrayOf(0f, 0f, 10f, 5f, 6f, 18f, 0f)
    /** Einheits-Eckpunkte der Power-up-Formen (Kind 3..6; 1 = Kreis, 2 = Pille). */
    private val shapePts = arrayOf(
        floatArrayOf(), floatArrayOf(), floatArrayOf(),
        floatArrayOf(0f, -1.15f, 1.1f, 0.8f, -1.1f, 0.8f),
        floatArrayOf(-0.55f, -1f, 0.55f, -1f, 1.1f, 0f, 0.55f, 1f, -0.55f, 1f, -1.1f, 0f),
        floatArrayOf(-1f, -0.9f, 1f, -0.9f, 1f, 0.1f, 0f, 1.1f, -1f, 0.1f),
        floatArrayOf(0f, -1.2f, 1.2f, 0f, 0f, 1.2f, -1.2f, 0f)
    )
    private val pth = Path()
    private val MAXFX = 8
    private val fxX = FloatArray(MAXFX); private val fxY = FloatArray(MAXFX)
    private val fxT = FloatArray(MAXFX); private val fxC = IntArray(MAXFX); private val fxR = FloatArray(MAXFX)
    private val TR = 7
    private val trX = FloatArray(MAXB * TR); private val trY = FloatArray(MAXB * TR)
    private val trN = IntArray(MAXB)

    // ---------------- Schläger ----------------
    private var padX = 0f
    private var padW = 0f
    private var padWTarget = 0f
    private var wideTimer = 0f
    private var fireTimer = 0f
    private var slowTimer = 0f
    private var slowMul = 1f
    private var shieldTimer = 0f
    private var padSq = 0f
    private var activeId = -1
    private var lastTouchX = 0f

    private var elapsed = 0f
    private var combo = 0
    private var dead = false
    private var wallSfxCd = 0f

    init {
        for (i in palette.indices) {
            palLight[i] = mix(palette[i], Color.WHITE, 0.55f)
            palDark[i] = mix(palette[i], Color.BLACK, 0.35f)
        }
    }

    private fun mix(a: Int, b: Int, t: Float): Int {
        val ar = Color.red(a); val ag = Color.green(a); val ab = Color.blue(a)
        return Color.rgb(
            (ar + (Color.red(b) - ar) * t).toInt(),
            (ag + (Color.green(b) - ag) * t).toInt(),
            (ab + (Color.blue(b) - ab) * t).toInt()
        )
    }

    // =====================================================================
    override fun reset() {
        val u = host.u; val w = host.w; val h = host.h
        val fieldW = w * 0.905f - u * 0.10f
        playL = (w - fieldW) / 2f
        playR = w - playL
        playT = h * 0.135f
        cellW = (playR - playL) / COLS
        cellH = u * 0.046f
        // Freier Raum über den Steinen: Der Ball kann hinter die Reihen gelangen und dort von oben abräumen
        gridTop = playT + u * 0.11f
        paddleY = h * 0.9f
        dangerY = h * 0.77f
        ballR = u * 0.022f

        if (shaderH != h) {
            shaderH = h
            bgShader = LinearGradient(0f, 0f, 0f, h, 0xFF2D1F5E.toInt(), 0xFF5A2A6E.toInt(), Shader.TileMode.CLAMP)
        }
        pDash.pathEffect = DashPathEffect(floatArrayOf(u * 0.03f, u * 0.02f), 0f)

        hp.fill(0); kind.fill(0); wob.fill(0f); maxHp.fill(0)
        bOn.fill(false); pOn.fill(false); bSq.fill(0f)
        slide = 0f; rowColor = 0
        elapsed = 0f; combo = 0; dead = false
        descendInterval = 10f; descendTimer = descendInterval
        dangerFlash = 0f
        for (i in 0 until 4) { shiftDown(); slide = 0f }
        born.fill(0f); ghost.fill(false)

        padW = u * 0.3f; padWTarget = padW; wideTimer = 0f; padSq = 0f
        fireTimer = 0f; slowTimer = 0f; slowMul = 1f; shieldTimer = 0f
        fxT.fill(0f); trN.fill(0)
        padX = (playL + playR) * 0.5f
        activeId = -1
        speed = u * 0.88f
        stuck = true
        bOn[0] = true; bCol[0] = palette[0]
        bx[0] = padX; by[0] = paddleY - ballR - u * 0.018f; bvx[0] = 0f; bvy[0] = 0f
    }

    /** Alle Reihen eine Zeile nach unten, oben neue Reihe einfügen. */
    private fun shiftDown() {
        for (row in ROWS - 1 downTo 1) {
            val d = row * COLS; val s = (row - 1) * COLS
            for (c in 0 until COLS) {
                hp[d + c] = hp[s + c]; maxHp[d + c] = maxHp[s + c]; bcol[d + c] = bcol[s + c]
                kind[d + c] = kind[s + c]; wob[d + c] = wob[s + c]
                born[d + c] = born[s + c]; ghost[d + c] = ghost[s + c]
            }
        }
        val rnd = host.rnd
        val p2 = min(0.45f, elapsed / 130f)
        val p3 = max(0f, min(0.25f, (elapsed - 35f) / 220f))
        val color = rowColor % palette.size
        rowColor++
        val gapPattern = rnd.nextInt(4)
        val edgeGap = if (rnd.nextBoolean()) 0 else COLS - 1
        for (c in 0 until COLS) {
            var on = true
            when (gapPattern) {
                1 -> if (rnd.nextFloat() < 0.12f) on = false
                2 -> if (elapsed > 20f && (c == COLS / 2 || c == COLS / 2 - 1)) on = false
                3 -> if (c == edgeGap) on = false          // Gasse am Rand: Weg nach oben über die Steine
                else -> {}
            }
            if (!on) { hp[c] = 0; maxHp[c] = 0; kind[c] = 0; wob[c] = 0f; born[c] = 0f; ghost[c] = false; continue }
            val f = rnd.nextFloat()
            val v = if (f < p3) 3 else if (f < p3 + p2) 2 else 1
            hp[c] = v; maxHp[c] = v; bcol[c] = color; wob[c] = 0f
            // Die neue Reihe erscheint an ihrem Platz, sobald die alten Reihen nachgerückt sind:
            // als kleine Welle von der Mitte zu den Rändern.
            born[c] = 0.22f + abs(c - (COLS - 1) * 0.5f) * 0.05f
            ghost[c] = true
            val k = rnd.nextFloat()
            kind[c] = when {
                k < 0.025f -> 1      // Multiball
                k < 0.043f -> 2      // breit
                k < 0.053f -> 3      // Feuerball
                k < 0.063f -> 4      // Zeitlupe
                k < 0.073f -> 5      // Schutzboden
                k < 0.085f -> 6      // Bombe
                else -> 0
            }
        }
        slide = -cellH
    }

    private fun lowestBottom(): Float {
        for (row in ROWS - 1 downTo 0) {
            val o = row * COLS
            for (c in 0 until COLS) if (hp[o + c] > 0) return gridTop + slide + (row + 1) * cellH
        }
        return -1f
    }

    private fun anyBricks(): Boolean {
        for (i in hp.indices) if (hp[i] > 0) return true
        return false
    }

    // =====================================================================
    override fun update(dt: Float) {
        if (dead) return
        val u = host.u
        elapsed += dt
        wallSfxCd -= dt

        slowTimer = max(0f, slowTimer - dt); fireTimer = max(0f, fireTimer - dt); shieldTimer = max(0f, shieldTimer - dt)
        slowMul += ((if (slowTimer > 0f) 0.62f else 1f) - slowMul) * min(1f, dt * 6f)
        speed = u * (0.88f + min(0.7f, elapsed * 0.0075f)) * slowMul
        for (q in 0 until MAXFX) if (fxT[q] > 0f) fxT[q] = max(0f, fxT[q] - dt * 1.8f)
        descendInterval = max(3.6f, 10f - elapsed * 0.065f)

        // Schläger
        if (wideTimer > 0f) { wideTimer -= dt; if (wideTimer <= 0f) padWTarget = u * 0.3f }
        padW += (padWTarget - padW) * min(1f, dt * 8f)
        padX = padX.coerceIn(playL + padW * 0.5f, playR - padW * 0.5f)
        padSq = max(0f, padSq - dt * 5f)

        // Steine: Wackeln + Rutschen
        for (i in wob.indices) if (wob[i] > 0f) wob[i] = max(0f, wob[i] - dt * 3.5f)
        if (slide < 0f) slide = min(0f, slide + cellH * dt * 5f)
        updateAppearing(dt)
        dangerFlash += dt

        descendTimer -= dt
        if (descendTimer <= 0f) {
            descendTimer = descendInterval
            shiftDown()
            host.sfx(6); host.shake(0.12f)
        }
        val lb = lowestBottom()
        if (lb > dangerY && slide >= -0.001f) {
            endGame(); return
        }

        // Ball auf dem Schläger
        if (stuck) {
            bx[0] = padX; by[0] = paddleY - ballR - u * 0.018f
            if (elapsed > 1.6f) launch()
        }

        // Bälle
        var alive = 0
        for (i in 0 until MAXB) {
            if (!bOn[i]) { trN[i] = 0; continue }
            val tb = i * TR
            if (trN[i] == 0) { for (q in 0 until TR) { trX[tb + q] = bx[i]; trY[tb + q] = by[i] }; trN[i] = 1 }
            else { for (q in TR - 1 downTo 1) { trX[tb + q] = trX[tb + q - 1]; trY[tb + q] = trY[tb + q - 1] }; trX[tb] = bx[i]; trY[tb] = by[i] }
            if (bSq[i] > 0f) bSq[i] = max(0f, bSq[i] - dt * 7f)
            if (stuck && i == 0) { alive++; continue }
            // Tempo sanft an Zielgeschwindigkeit anpassen
            val v = sqrt(bvx[i] * bvx[i] + bvy[i] * bvy[i])
            if (v > 0.0001f) {
                val nv = v + (speed - v) * min(1f, dt * (if (abs(slowMul - 1f) > 0.01f) 4f else 1.5f))
                bvx[i] *= nv / v; bvy[i] *= nv / v
            }
            val dist = nv(i) * dt
            val steps = max(1, (dist / (ballR * 0.5f)).toInt() + 1)
            val sdt = dt / steps
            for (s in 0 until steps) {
                if (!stepBall(i, sdt)) break
            }
            if (bOn[i]) {
                if (by[i] - ballR > host.h) {
                    bOn[i] = false
                    host.burst(bx[i], host.h - u * 0.02f, bCol[i], 14)
                } else alive++
            }
        }
        if (alive == 0) { endGame(); return }

        // Power-ups
        val fall = u * 0.36f
        for (k in 0 until MAXP) {
            if (!pOn[k]) continue
            py[k] += fall * dt
            if (py[k] > paddleY - u * 0.03f && py[k] < paddleY + u * 0.04f && abs(px[k] - padX) < padW * 0.5f + u * 0.025f) {
                pOn[k] = false
                collect(pKind[k])
                host.addScore(5)
                host.burst(px[k], py[k], powCol[pKind[k]], 24)
            } else if (py[k] > host.h + u * 0.05f) pOn[k] = false
        }

        if (!anyBricks()) {
            host.addScore(25)
            host.popup((playL + playR) * 0.5f, host.h * 0.45f, "CLEAR! +25", theme.accent2)
            host.sfx(4)
            for (q in 0 until 3) shiftDown()
            descendTimer = descendInterval
        }
    }

    private fun nv(i: Int) = sqrt(bvx[i] * bvx[i] + bvy[i] * bvy[i])

    private fun launch() {
        stuck = false
        val a = (if (host.rnd.nextBoolean()) 1f else -1f) * (0.35f + host.rnd.nextFloat() * 0.25f)
        bvx[0] = sin(a) * speed; bvy[0] = -cos(a) * speed
        bSq[0] = 1f; bSqX[0] = false
        host.sfx(0)
    }

    private fun endGame() {
        if (dead) return
        dead = true
        host.sfx(5)
        host.shake(0.7f)
        host.burst(padX, paddleY, theme.accent, 36)
        host.gameOver()
    }

    /** Ein Teilschritt; false, wenn Ball entfernt wurde. */
    private fun stepBall(i: Int, sdt: Float): Boolean {
        val u = host.u
        // --- X-Achse ---
        val ox = bx[i]
        bx[i] += bvx[i] * sdt
        if (bx[i] - ballR < playL) { bx[i] = playL + ballR; bvx[i] = abs(bvx[i]); squash(i, true); wallHit() }
        else if (bx[i] + ballR > playR) { bx[i] = playR - ballR; bvx[i] = -abs(bvx[i]); squash(i, true); wallHit() }
        else {
            val hit = brickAt(bx[i], by[i])
            if (hit >= 0) {
                if (fireTimer > 0f) {
                    damage(hit, true)   // Feuerball: durchschlägt
                } else if (brickAt(ox, by[i]) == hit) {
                    // Stein ist auf den Ball gerutscht – einfach zerplatzen
                    damage(hit, true)
                } else {
                    bx[i] = ox; bvx[i] = -bvx[i]; squash(i, true); damage(hit, false)
                }
            }
        }
        // --- Y-Achse ---
        val oy = by[i]
        by[i] += bvy[i] * sdt
        if (by[i] - ballR < playT) { by[i] = playT + ballR; bvy[i] = abs(bvy[i]); squash(i, false); wallHit() }
        else {
            val hit = brickAt(bx[i], by[i])
            if (hit >= 0) {
                if (fireTimer > 0f || brickAt(bx[i], oy) == hit) damage(hit, true)
                else { by[i] = oy; bvy[i] = -bvy[i]; squash(i, false); damage(hit, false) }
            }
        }
        // --- Schläger ---
        val top = paddleY - u * 0.018f
        if (bvy[i] > 0f && by[i] + ballR >= top && oy + ballR <= top + u * 0.02f &&
            abs(bx[i] - padX) <= padW * 0.5f + ballR * 0.8f) {
            val off = ((bx[i] - padX) / (padW * 0.5f)).coerceIn(-1f, 1f)
            val a = off * 1.08f
            val sp = max(speed, nv(i))
            bvx[i] = sin(a) * sp; bvy[i] = -cos(a) * sp
            by[i] = top - ballR
            squash(i, false)
            padSq = 1f
            combo = 0
            host.sfx(0)
        }
        // Schutzboden: fängt einmal einen verlorenen Ball
        val floorY = paddleY + u * 0.05f
        if (shieldTimer > 0f && bvy[i] > 0f && by[i] + ballR >= floorY) {
            by[i] = floorY - ballR; bvy[i] = -abs(bvy[i]); squash(i, false)
            shieldTimer = 0f
            host.sfx(13)
            addRing(bx[i], floorY, powCol[5], u * 0.25f)
            host.burst(bx[i], floorY, powCol[5], 22)
            host.popup(bx[i], floorY - u * 0.1f, "GERETTET!", powCol[5])
        }
        // Flache Winkel vermeiden
        val sp = nv(i)
        if (abs(bvy[i]) < sp * 0.28f) {
            val sgn = if (bvy[i] < 0f) -1f else 1f
            bvy[i] = sgn * sp * 0.28f
            val sx = if (bvx[i] < 0f) -1f else 1f
            bvx[i] = sx * sqrt(max(0f, sp * sp - bvy[i] * bvy[i]))
        }
        return true
    }

    private fun wallHit() {
        if (wallSfxCd <= 0f) { host.sfx(3); wallSfxCd = 0.06f }
    }

    private fun squash(i: Int, horiz: Boolean) { bSq[i] = 1f; bSqX[i] = horiz }

    /** Neue Steine erscheinen lassen; Steine mit einem Ball im Inneren bleiben durchlässig, bis er draußen ist. */
    private fun updateAppearing(dt: Float) {
        val gy = gridTop + slide
        for (idx in hp.indices) {
            if (hp[idx] <= 0) continue
            if (born[idx] > 0f) {
                born[idx] -= dt
                if (born[idx] <= 0f) { born[idx] = 0f; wob[idx] = 0.6f }
                continue
            }
            if (!ghost[idx]) continue
            val row = idx / COLS; val c = idx % COLS
            val l = playL + c * cellW; val rr = l + cellW
            val t = gy + row * cellH; val b = t + cellH
            var inside = false
            for (i in 0 until MAXB) {
                if (!bOn[i]) continue
                val nx = bx[i].coerceIn(l, rr); val ny = by[i].coerceIn(t, b)
                val dx = bx[i] - nx; val dy = by[i] - ny
                if (dx * dx + dy * dy < ballR * ballR * 1.2f) { inside = true; break }
            }
            if (!inside) ghost[idx] = false
        }
    }

    /** Index des Steins, den der Ball (Kreis) berührt, sonst -1. */
    private fun brickAt(x: Float, y: Float): Int {
        val gy = gridTop + slide
        val c0 = ((x - ballR - playL) / cellW).toInt()
        val c1 = ((x + ballR - playL) / cellW).toInt()
        val r0 = ((y - ballR - gy) / cellH).toInt()
        val r1 = ((y + ballR - gy) / cellH).toInt()
        if (y + ballR < gy) return -1
        val padX2 = cellW * 0.04f; val padY2 = cellH * 0.06f
        var best = -1; var bestD = Float.MAX_VALUE
        for (row in max(0, r0)..min(ROWS - 1, r1)) for (c in max(0, c0)..min(COLS - 1, c1)) {
            val idx = row * COLS + c
            if (hp[idx] <= 0 || born[idx] > 0f || ghost[idx]) continue
            val l = playL + c * cellW + padX2; val rr = l + cellW - 2 * padX2
            val t = gy + row * cellH + padY2; val b = t + cellH - 2 * padY2
            val nx = x.coerceIn(l, rr); val ny = y.coerceIn(t, b)
            val dx = x - nx; val dy = y - ny
            val d = dx * dx + dy * dy
            if (d < ballR * ballR && d < bestD) { bestD = d; best = idx }
        }
        return best
    }

    private fun damage(idx: Int, kill: Boolean) {
        if (kill) hp[idx] = 1
        hp[idx]--
        wob[idx] = 1f
        val row = idx / COLS; val c = idx % COLS
        val cx = playL + (c + 0.5f) * cellW
        val cy = gridTop + slide + (row + 0.5f) * cellH
        if (hp[idx] <= 0) {
            hp[idx] = 0
            combo++
            val pts = min(10, combo) + (maxHp[idx] - 1)
            host.addScore(pts)
            host.sfx(1)
            host.burst(cx, cy, palette[bcol[idx]], 14)
            host.popup(cx, cy, PTS[min(11, pts)], palLight[bcol[idx]])
            if (combo > 0 && combo % 8 == 0) host.shake(0.15f)
            if (kind[idx] != 0) spawnPower(cx, cy, kind[idx])
            kind[idx] = 0
            // Nachbarn wackeln
            if (c > 0) wob[idx - 1] = max(wob[idx - 1], 0.5f)
            if (c < COLS - 1) wob[idx + 1] = max(wob[idx + 1], 0.5f)
        } else {
            host.sfx(2)
        }
    }

    private fun spawnPower(x: Float, y: Float, k: Int) {
        if (k == 6) { explode(x, y); return }
        for (j in 0 until MAXP) if (!pOn[j]) {
            pOn[j] = true; px[j] = x; py[j] = y; pKind[j] = k
            addRing(x, y, powCol[k], host.u * 0.12f)
            host.burst(x, y, powCol[k], 14)
            host.sfx(8)
            return
        }
    }

    /** Bombe: sprengt die Nachbarsteine (3x3) um die Stelle (x, y). */
    private fun explode(x: Float, y: Float) {
        val u = host.u
        host.sfx(12); host.shake(0.35f)
        addRing(x, y, Color.WHITE, u * 0.2f)
        addRing(x, y, powCol[3], u * 0.13f)
        host.burst(x, y, powCol[3], 26)
        host.popup(x, y - u * 0.05f, "BOOM!", Color.WHITE)
        val gy = gridTop + slide
        val c0 = ((x - playL) / cellW).toInt(); val r0 = ((y - gy) / cellH).toInt()
        for (rr in r0 - 1..r0 + 1) for (cc in c0 - 1..c0 + 1) {
            if (rr < 0 || rr >= ROWS || cc < 0 || cc >= COLS) continue
            val idx = rr * COLS + cc
            if (hp[idx] > 0 && born[idx] <= 0f) damage(idx, false)
        }
    }

    private fun addRing(x: Float, y: Float, col: Int, maxR: Float) {
        var best = 0
        for (q in 0 until MAXFX) { if (fxT[q] <= 0f) { best = q; break }; if (fxT[q] < fxT[best]) best = q }
        fxX[best] = x; fxY[best] = y; fxT[best] = 1f; fxC[best] = col; fxR[best] = maxR
    }

    private fun collect(k: Int) {
        val u = host.u
        host.popup(padX, paddleY - u * 0.13f, powName[k], powCol[k])
        addRing(px0(), paddleY, powCol[k], u * 0.3f)
        addRing(px0(), paddleY, Color.WHITE, u * 0.18f)
        when (k) {
            1 -> multiball()
            2 -> widen()
            3 -> { host.sfx(9); fireTimer = powDur[3] }
            4 -> { host.sfx(10); slowTimer = powDur[4] }
            5 -> { host.sfx(11); shieldTimer = powDur[5] }
        }
    }

    private fun px0() = padX

    private fun multiball() {
        host.sfx(7)
        var n = 0
        for (i in 0 until MAXB) if (bOn[i]) n++
        // Für jeden vorhandenen Ball zwei Kopien (max. MAXB)
        for (i in 0 until MAXB) {
            if (!bOn[i] || (stuck && i == 0)) continue
            var made = 0
            for (j in 0 until MAXB) {
                if (made >= 2 || n >= MAXB) break
                if (bOn[j]) continue
                val ang = atan2(bvx[i], -bvy[i]) + if (made == 0) 0.45f else -0.45f
                val sp = max(speed, nv(i))
                bOn[j] = true; bx[j] = bx[i]; by[j] = by[i]
                bvx[j] = sin(ang) * sp; bvy[j] = -cos(ang) * sp
                if (bvy[j] > -sp * 0.3f) bvy[j] = -sp * 0.5f
                bCol[j] = palette[host.rnd.nextInt(palette.size)]
                bSq[j] = 1f; bSqX[j] = false
                made++; n++
            }
        }
    }

    private fun widen() {
        host.sfx(4)
        padWTarget = host.u * 0.48f
        wideTimer = powDur[2]
    }

    // =====================================================================
    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h

        // Hintergrund: Spielzimmer-Tapete
        pBg.shader = bgShader
        c.drawRect(0f, 0f, w, h, pBg)
        p.color = 0x14FFFFFF
        val sw = u * 0.12f
        var sx = 0f
        var k = 0
        while (sx < w) {
            if (k % 2 == 0) c.drawRect(sx, 0f, sx + sw, h, p)
            sx += sw; k++
        }
        // Tupfen
        p.color = 0x1FFFD93D
        var row = 0
        var yy = u * 0.06f
        while (yy < h * 0.85f) {
            var xx = if (row % 2 == 0) u * 0.06f else u * 0.12f
            while (xx < w) { c.drawCircle(xx, yy, u * 0.012f, p); xx += u * 0.12f }
            yy += u * 0.1f; row++
        }
        // Teppich unten
        p.color = 0xFF3A1E52.toInt()
        c.drawRect(0f, h * 0.935f, w, h, p)
        p.color = 0x22FF3D8B
        var tx = 0f
        while (tx < w) { c.drawRect(tx, h * 0.935f, tx + u * 0.05f, h, p); tx += u * 0.1f }

        // Dunkles Spielfeld: starker Kontrast für Steine und Bälle
        p.color = 0xE0120A2A.toInt()
        r.set(playL, playT, playR, h * 0.97f); c.drawRect(r, p)
        if (slowTimer > 0f) { p.color = 0x244BE37A; c.drawRect(r, p) }

        // Rahmen (Gummiwände)
        val wt = u * 0.03f
        p.color = 0xFFFF3D8B.toInt()
        r.set(playL - wt, playT - wt, playL, h * 0.97f); c.drawRoundRect(r, wt * 0.5f, wt * 0.5f, p)
        p.color = 0xFF2EC4FF.toInt()
        r.set(playR, playT - wt, playR + wt, h * 0.97f); c.drawRoundRect(r, wt * 0.5f, wt * 0.5f, p)
        p.color = 0xFFFFD23F.toInt()
        r.set(playL - wt, playT - wt, playR + wt, playT); c.drawRoundRect(r, wt * 0.5f, wt * 0.5f, p)
        // Glanzkanten
        p.color = 0x55FFFFFF
        c.drawRect(playL - wt * 0.8f, playT, playL - wt * 0.55f, h * 0.95f, p)
        c.drawRect(playR + wt * 0.2f, playT, playR + wt * 0.45f, h * 0.95f, p)
        // Nächste-Reihe-Anzeige im oberen Rahmen
        val prog = 1f - (descendTimer / descendInterval).coerceIn(0f, 1f)
        p.color = 0xAAFF3D6E.toInt()
        c.drawRect(playL, playT - wt * 0.7f, playL + (playR - playL) * prog, playT - wt * 0.3f, p)
        // Nieten
        p.color = 0x66FFFFFF
        var nx = playL + u * 0.1f
        while (nx < playR) { c.drawCircle(nx, playT - wt * 0.5f, wt * 0.12f, p); nx += u * 0.25f }

        // Seitenleisten (symmetrisch)
        p.color = 0x33000000
        c.drawRect(0f, 0f, playL - wt, h, p)
        c.drawRect(playR + wt, 0f, w, h, p)

        // Warnlinie
        val lb = lowestBottom()
        val near = lb > dangerY - cellH * 2.5f
        val blink = near && ((dangerFlash * 6f).toInt() % 2 == 0)
        p.color = if (blink) 0x33FF3030 else 0x14FF3030
        c.drawRect(playL, dangerY, playR, dangerY + u * 0.012f, p)
        pDash.strokeWidth = u * 0.009f
        pDash.color = if (blink) 0xFFFF3030.toInt() else 0xCCFF6B6B.toInt()
        c.drawLine(playL, dangerY, playR, dangerY, pDash)

        // Steine
        val gy = gridTop + slide
        val padX2 = cellW * 0.05f; val padY2 = cellH * 0.08f
        val rad = cellH * 0.3f
        val ol = u * 0.004f
        for (rr in 0 until ROWS) for (cc in 0 until COLS) {
            val idx = rr * COLS + cc
            val v = hp[idx]
            if (v <= 0) continue
            val wb = wob[idx]
            val ws = sin(wb * 14f) * wb
            val cxx = playL + (cc + 0.5f) * cellW
            val cyy = gy + (rr + 0.5f) * cellH
            val hw = (cellW * 0.5f - padX2) * (1f + 0.12f * ws)
            val hh = (cellH * 0.5f - padY2) * (1f - 0.18f * ws)
            val ci = bcol[idx]
            if (born[idx] > 0f) continue
            if (ghost[idx]) {
                // noch durchlässig (Ball steckt darin): nur als Umriss zeichnen
                pStroke.strokeWidth = u * 0.005f; pStroke.color = palette[ci]
                r.set(cxx - hw, cyy - hh, cxx + hw, cyy + hh)
                c.drawRoundRect(r, rad, rad, pStroke)
                continue
            }
            val kd = kind[idx]
            val mh = maxHp[idx]
            // Dunkle Kontur
            p.color = 0xFF0C0618.toInt()
            r.set(cxx - hw - ol, cyy - hh - ol, cxx + hw + ol, cyy + hh + ol + u * 0.004f)
            c.drawRoundRect(r, rad + ol, rad + ol, p)
            // Körper
            p.color = palette[ci]
            r.set(cxx - hw, cyy - hh, cxx + hw, cyy + hh)
            c.drawRoundRect(r, rad, rad, p)
            p.color = palDark[ci]
            r.set(cxx - hw, cyy + hh * 0.35f, cxx + hw, cyy + hh)
            c.drawRoundRect(r, rad, rad, p)
            p.color = palLight[ci]
            r.set(cxx - hw * 0.86f, cyy - hh * 0.82f, cxx + hw * 0.86f, cyy - hh * 0.5f)
            c.drawRoundRect(r, rad * 0.4f, rad * 0.4f, p)
            // Härte: Rand (2 Treffer = Silber, 3 Treffer = Gold) + Treffer-Punkte + Risse
            if (mh >= 2) {
                pStroke.color = if (mh >= 3) 0xFFFFE066.toInt() else 0xFFE8EEF8.toInt()
                pStroke.strokeWidth = u * (if (mh >= 3) 0.0075f else 0.0055f)
                r.set(cxx - hw + u * 0.003f, cyy - hh + u * 0.003f, cxx + hw - u * 0.003f, cyy + hh - u * 0.003f)
                c.drawRoundRect(r, rad, rad, pStroke)
                val pr = cellH * 0.12f
                val sp = cellH * 0.33f
                for (q in 0 until v) {
                    val qx = if (kd != 0) cxx - hw + cellH * 0.24f + q * cellH * 0.27f else cxx + (q - (v - 1) * 0.5f) * sp
                    p.color = 0xFF0C0618.toInt(); c.drawCircle(qx, cyy, pr * 1.35f, p)
                    p.color = Color.WHITE; c.drawCircle(qx, cyy, pr, p)
                }
                if (v < mh) {
                    pStroke.color = 0xFF0C0618.toInt(); pStroke.strokeWidth = u * 0.004f
                    val ax = cxx + hw * 0.45f
                    c.drawLine(ax, cyy - hh, ax - hw * 0.12f, cyy - hh * 0.1f, pStroke)
                    c.drawLine(ax - hw * 0.12f, cyy - hh * 0.1f, ax + hw * 0.08f, cyy + hh * 0.3f, pStroke)
                    c.drawLine(ax + hw * 0.08f, cyy + hh * 0.3f, ax - hw * 0.1f, cyy + hh, pStroke)
                    if (v < mh - 1) {
                        val bxx = cxx + hw * 0.7f
                        c.drawLine(bxx, cyy - hh, bxx - hw * 0.1f, cyy, pStroke)
                        c.drawLine(bxx - hw * 0.1f, cyy, bxx + hw * 0.06f, cyy + hh, pStroke)
                    }
                }
            }
        }

        // Power-up-Plaketten (zweiter Durchgang, damit sie über den Nachbarsteinen liegen)
        for (idx in hp.indices) {
            val kd = kind[idx]
            if (kd == 0 || hp[idx] <= 0 || born[idx] > 0f || ghost[idx]) continue
            val cxx = playL + (idx % COLS + 0.5f) * cellW
            val cyy = gy + (idx / COLS + 0.5f) * cellH
            val pulse = 1f + 0.08f * sin(host.time * 8f + idx)
            val br = cellH * 0.62f * pulse
            p.color = (powCol[kd] and 0xFFFFFF) or 0x66000000
            c.drawCircle(cxx, cyy, br * (1.25f + 0.2f * sin(host.time * 6f + idx)), p)
            p.color = 0xFF0C0618.toInt()
            c.drawCircle(cxx, cyy, br * 1.0f, p)
            drawPowerShape(c, kd, cxx, cyy, br * 0.78f, true)
        }

        // Ringe (Power-up-Effekte)
        for (q in 0 until MAXFX) {
            if (fxT[q] <= 0f) continue
            val t = fxT[q]
            pStroke.color = (fxC[q] and 0xFFFFFF) or ((200 * t).toInt() shl 24)
            pStroke.strokeWidth = u * (0.004f + 0.012f * t)
            c.drawCircle(fxX[q], fxY[q], fxR[q] * (1f - t * t) + u * 0.01f, pStroke)
        }

        // Power-up-Kapseln (fallend): große Form + Symbol, deutlich vom Hintergrund abgesetzt
        for (j in 0 until MAXP) {
            if (!pOn[j]) continue
            val kd = pKind[j]
            val bob = 1f + 0.08f * sin(host.time * 10f + j)
            val rr0 = u * 0.036f * bob
            p.color = (powCol[kd] and 0xFFFFFF) or 0x55000000
            c.drawCircle(px[j], py[j], rr0 * 1.7f, p)
            p.color = 0xFF0C0618.toInt()
            c.drawCircle(px[j], py[j], rr0 * 1.25f, p)
            drawPowerShape(c, kd, px[j], py[j], rr0, true)
        }

        // Schläger
        val sq = sin(padSq * 9f) * padSq
        val pw = padW * (1f + 0.08f * sq)
        val ph = u * 0.036f * (1f - 0.35f * sq)
        val top = paddleY - u * 0.018f + u * 0.036f * 0.35f * sq
        p.color = 0x66000000
        r.set(padX - pw * 0.5f, top + u * 0.01f, padX + pw * 0.5f, top + ph + u * 0.012f)
        c.drawRoundRect(r, ph * 0.5f, ph * 0.5f, p)
        p.color = 0xFFB8174F.toInt()
        r.set(padX - pw * 0.5f, top, padX + pw * 0.5f, top + ph)
        c.drawRoundRect(r, ph * 0.5f, ph * 0.5f, p)
        p.color = theme.accent
        r.set(padX - pw * 0.5f, top, padX + pw * 0.5f, top + ph * 0.62f)
        c.drawRoundRect(r, ph * 0.4f, ph * 0.4f, p)
        p.color = 0xFFFFD23F.toInt()
        r.set(padX - pw * 0.5f, top, padX - pw * 0.5f + ph * 1.1f, top + ph)
        c.drawRoundRect(r, ph * 0.5f, ph * 0.5f, p)
        r.set(padX + pw * 0.5f - ph * 1.1f, top, padX + pw * 0.5f, top + ph)
        c.drawRoundRect(r, ph * 0.5f, ph * 0.5f, p)
        p.color = 0x99FFFFFF.toInt()
        r.set(padX - pw * 0.36f, top + ph * 0.14f, padX + pw * 0.2f, top + ph * 0.32f)
        c.drawRoundRect(r, ph * 0.1f, ph * 0.1f, p)

        // Schutzboden
        if (shieldTimer > 0f) {
            val sy = paddleY + u * 0.05f
            val on = shieldTimer > 3f || ((host.time * 8f).toInt() % 2 == 0)
            if (on) {
                p.color = 0x44FFE14A
                c.drawRect(playL, sy - u * 0.012f, playR, sy + u * 0.012f, p)
                p.color = powCol[5]
                c.drawRect(playL, sy - u * 0.004f, playR, sy + u * 0.004f, p)
            }
        }

        // Bälle
        for (i in 0 until MAXB) {
            if (!bOn[i]) continue
            val x = bx[i]; val y = by[i]
            val fire = fireTimer > 0f
            // Spur
            val tb = i * TR
            if (!(stuck && i == 0)) for (q in TR - 1 downTo 1) {
                val f = 1f - q.toFloat() / TR
                p.color = ((if (fire) 0xFF8A1F else (bCol[i] and 0xFFFFFF)) or ((120 * f).toInt() shl 24))
                c.drawCircle(trX[tb + q], trY[tb + q], ballR * (0.35f + 0.65f * f), p)
            }
            if (fire) {
                p.color = 0x55FF8A1F
                c.drawCircle(x, y, ballR * (1.9f + 0.2f * sin(host.time * 20f)), p)
            }
            // Schatten
            p.color = 0x44000000
            r.set(x - ballR * 0.9f + u * 0.008f, y + ballR * 0.5f, x + ballR * 0.9f + u * 0.008f, y + ballR * 1.2f)
            c.drawOval(r, p)
            c.save()
            c.translate(x, y)
            val s = bSq[i]
            if (s > 0.01f) {
                val kk = sin(s * 3.14159f) * 0.9f + s * 0.2f
                if (bSqX[i]) c.scale(1f - 0.38f * kk, 1f + 0.3f * kk) else c.scale(1f + 0.3f * kk, 1f - 0.38f * kk)
            } else if (!(stuck && i == 0)) {
                val ang = atan2(bvy[i], bvx[i]) * 57.29578f
                c.rotate(ang)
                c.scale(1.13f, 0.9f)
            }
            p.color = Color.WHITE
            c.drawCircle(0f, 0f, ballR * 1.18f, p)
            p.color = 0xFF0C0618.toInt()
            c.drawCircle(0f, 0f, ballR * 1.04f, p)
            p.color = if (fire) 0xFFFF8A1F.toInt() else bCol[i]
            c.drawCircle(-ballR * 0.05f, -ballR * 0.05f, ballR * 0.92f, p)
            c.restore()
            // Glanzpunkt (immer oben links)
            p.color = 0xEEFFFFFF.toInt()
            c.drawCircle(x - ballR * 0.35f, y - ballR * 0.38f, ballR * 0.26f, p)
        }

        // Anzeige laufender Effekte (Restzeit) unter dem Schläger
        var n = 0
        for (k in 2..5) if (timerOf(k) > 0f) n++
        if (n > 0) {
            val cw = u * 0.2f
            var x0 = (playL + playR) * 0.5f - n * cw * 0.5f
            val cy = h * 0.962f
            for (k in 2..5) {
                val tm = timerOf(k)
                if (tm <= 0f) continue
                val fr = (tm / powDur[k]).coerceIn(0f, 1f)
                val rb = u * 0.022f
                drawPowerShape(c, k, x0 + rb * 1.3f, cy, rb, false)
                val bl = x0 + rb * 2.9f; val br2 = x0 + cw - u * 0.015f
                p.color = 0xFF0C0618.toInt()
                r.set(bl - u * 0.004f, cy - u * 0.011f, br2 + u * 0.004f, cy + u * 0.011f)
                c.drawRoundRect(r, u * 0.01f, u * 0.01f, p)
                val low = fr < 0.25f && ((host.time * 8f).toInt() % 2 == 0)
                p.color = if (low) Color.WHITE else powCol[k]
                r.set(bl, cy - u * 0.007f, bl + (br2 - bl) * fr, cy + u * 0.007f)
                c.drawRoundRect(r, u * 0.007f, u * 0.007f, p)
                x0 += cw
            }
        }

        // Startgnade-Hinweis
        if (stuck) {
            pText.textSize = u * 0.04f
            pText.color = theme.accent2
            val a = 0.6f + 0.4f * sin(host.time * 9f)
            pText.alpha = (255 * a).toInt()
            c.drawText("READY?", (playL + playR) * 0.5f, h * 0.68f, pText)
            pText.alpha = 255
        }
    }

    private fun timerOf(k: Int): Float = when (k) { 2 -> wideTimer; 3 -> fireTimer; 4 -> slowTimer; 5 -> shieldTimer; else -> 0f }

    private fun polyPath(k: Int, x: Float, y: Float, rd: Float) {
        val pts = shapePts[k]
        pth.rewind()
        var q = 0
        while (q < pts.size) {
            val ax = x + pts[q] * rd; val ay = y + pts[q + 1] * rd
            if (q == 0) pth.moveTo(ax, ay) else pth.lineTo(ax, ay)
            q += 2
        }
        pth.close()
    }

    private fun drawBody(c: Canvas, k: Int, x: Float, y: Float, rd: Float) {
        when (k) {
            1 -> c.drawCircle(x, y, rd, p)
            2 -> { r.set(x - rd * 1.3f, y - rd * 0.7f, x + rd * 1.3f, y + rd * 0.7f); c.drawRoundRect(r, rd * 0.7f, rd * 0.7f, p) }
            else -> { polyPath(k, x, y, rd); c.drawPath(pth, p) }
        }
    }

    /** Power-up-Form (je Typ eigene Silhouette) mit Symbol in Dunkel. */
    private fun drawPowerShape(c: Canvas, k: Int, x: Float, y: Float, rd: Float, outline: Boolean) {
        val dark = 0xFF0C0618.toInt()
        if (outline) { p.color = Color.WHITE; drawBody(c, k, x, y, rd * 1.16f) }
        p.color = powCol[k]
        drawBody(c, k, x, y, rd)
        pStroke.color = dark; pStroke.strokeWidth = rd * 0.2f
        p.color = dark
        when (k) {
            1 -> { c.drawCircle(x, y - rd * 0.38f, rd * 0.22f, p); c.drawCircle(x - rd * 0.42f, y + rd * 0.3f, rd * 0.22f, p); c.drawCircle(x + rd * 0.42f, y + rd * 0.3f, rd * 0.22f, p) }
            2 -> {
                c.drawLine(x - rd * 0.85f, y, x + rd * 0.85f, y, pStroke)
                c.drawLine(x - rd * 0.85f, y, x - rd * 0.5f, y - rd * 0.33f, pStroke); c.drawLine(x - rd * 0.85f, y, x - rd * 0.5f, y + rd * 0.33f, pStroke)
                c.drawLine(x + rd * 0.85f, y, x + rd * 0.5f, y - rd * 0.33f, pStroke); c.drawLine(x + rd * 0.85f, y, x + rd * 0.5f, y + rd * 0.33f, pStroke)
            }
            3 -> {
                c.drawCircle(x, y + rd * 0.22f, rd * 0.42f, p)
                pth.rewind(); pth.moveTo(x - rd * 0.38f, y + rd * 0.15f); pth.lineTo(x, y - rd * 0.78f); pth.lineTo(x + rd * 0.38f, y + rd * 0.15f); pth.close()
                c.drawPath(pth, p)
            }
            4 -> {
                c.drawCircle(x, y, rd * 0.55f, pStroke)
                c.drawLine(x, y, x, y - rd * 0.38f, pStroke); c.drawLine(x, y, x + rd * 0.28f, y + rd * 0.12f, pStroke)
            }
            5 -> {
                c.drawLine(x - rd * 0.6f, y + rd * 0.5f, x + rd * 0.6f, y + rd * 0.5f, pStroke)
                c.drawLine(x, y + rd * 0.2f, x, y - rd * 0.5f, pStroke)
                c.drawLine(x, y - rd * 0.5f, x - rd * 0.3f, y - rd * 0.15f, pStroke); c.drawLine(x, y - rd * 0.5f, x + rd * 0.3f, y - rd * 0.15f, pStroke)
            }
            6 -> {
                c.drawCircle(x - rd * 0.08f, y + rd * 0.22f, rd * 0.5f, p)
                pStroke.strokeWidth = rd * 0.14f
                c.drawLine(x + rd * 0.2f, y - rd * 0.2f, x + rd * 0.5f, y - rd * 0.6f, pStroke)
                p.color = 0xFFFF3D6E.toInt(); c.drawCircle(x + rd * 0.52f, y - rd * 0.62f, rd * 0.16f, p)
            }
        }
    }

    private fun mixDark(i: Int): Int {
        val col = bCol[i]
        for (q in palette.indices) if (palette[q] == col) return palDark[q]
        return col
    }

    // =====================================================================
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (activeId < 0) { activeId = id; lastTouchX = x }
        if (stuck && !dead && host.time > 0.25f) launch()
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != activeId) return
        padX += (x - lastTouchX) * 1.15f
        lastTouchX = x
        padX = padX.coerceIn(playL + padW * 0.5f, playR - padW * 0.5f)
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id == activeId) activeId = -1
    }

    override fun intensity(): Float = (elapsed / 110f).coerceIn(0f, 1f)
}
