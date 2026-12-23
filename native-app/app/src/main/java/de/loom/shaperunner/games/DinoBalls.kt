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
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Dinos Love Balls – man schaut aus einem offenen Fenster. Draußen spazieren kleine Dinos vorbei und
 * strecken ihre viel zu kurzen Ärmchen nach Bällen aus. Auf der Fensterbank hängen drei Netze mit Bällen
 * (Orange+Stern, Blau+Punkte, Pink+Streifen – farbenblind-tauglich). Netz antippen (oder vom Netz ziehen)
 * und den Dino antippen (bzw. dort loslassen): Der Ball fliegt im Bogen hin. Richtige Farbe = Freude & Punkte,
 * Dino geht ohne Ball aus dem Bild = ein Herz weniger.
 */
class DinoBalls : MiniGame() {
    override val info = GameInfo(17, "dinoballs", "Dinos Love Balls", "Tapper (1983) / Carnival (1980)",
        "Tippe ein Netz an und dann den Dino, der diese Ballfarbe möchte.",
        "Tap a net, then tap the dino that wants that ball colour.")
    override val theme = Theme(0xFF2F5D50.toInt(), 0xCC1F3D35.toInt(), 0xFFFFF6E0.toInt(), 0xFFFFB347.toInt(),
        0xFFFF8FB1.toInt(), Typeface.create("casual", Typeface.BOLD))
    /**
     * Soundtrack nach einer vom Auftraggeber gesummten Melodie (F-Dur, Quartsprung F–B–F als Thema),
     * als Noten für die Musik-Engine: Thema – langsamer Mittelteil mit Klangwechsel – Thema zweistimmig.
     */
    override val song = Song(
        bpm = 150f, bpmMax = 165f, root = 53, scale = Scales.MAJOR,
        progression = intArrayOf(3, 0, 3, 3, 3, 0, 3, 4, 5, 0, 3, 0, 3, 3, 3, 0),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.ROCK, bassStyle = BassStyle.OOMPAH,
        swing = 0f, echo = 0.15f, vibrato = 0.4f,
        tune = Tune(
            // Takt 1–6: Thema · Takt 7–10: langsamer Mittelteil (anderer Klang) · Takt 11–16: Thema zweistimmig
            lead = """
                f5 . . . . . bb5 . - . f5 . - . g5 . |
                . . f5 . . . - . e5 . - . f5 . . . |
                bb5 . . . - . f5 . - . g5 . - . . . |
                e5 . - . f5 . . . bb5 . . . f5 . - . |
                g5 . . . f5 . . . c6 . - . d6 . . . |
                c6 . . . - . . . c6 . . . bb3 . . - |
                f4 . . - eb4 d4 . - . . . . . bb3 . - |
                f4 e4 . . c4 . - . g3 . . - . bb3 . - |
                f4 . . - eb4 . . - . . a3 . - d4 . . |
                - c4 . . a3 . . . . - . . . . . . |
                f5 . . . . . bb5 . - . f5 . - . g5 . |
                . . f5 . . . - . e5 . - . f5 . . . |
                bb5 . . . - . f5 . - . g5 . - . . . |
                e5 . - . f5 . . . bb5 . . . f5 . - . |
                g5 . . . f5 . . . c6 . - . d6 . . . |
                c6 . . . - . . . c6 . . . - . . .
            """,
            harmony = """
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                a5 . . - . . . . . . . . . . . . |
                - g5 . . - . . . bb4 . . - . . . . |
                a5 . . - f#5 . . - . . . . . f5 . . |
                - eb5 . . c5 . . . . - . . . . . . |
                d5 . . . . . g5 . - . d5 . - . e5 . |
                . . d5 . . . - . c5 . - . d5 . . . |
                g5 . . . - . d5 . - . e5 . - . . . |
                c5 . - . d5 . . . g5 . . . d5 . - . |
                e5 . . . d5 . . . a5 . - . bb5 . . . |
                a5 . . . - . . . a5 . . . - . . .
            """,
            bassBars = "x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . - 5 . . - x . . - 5 . . - | x . . . . . . . . - 5 . . . - . | x . . . . . . . . - 5 . . . - . | x . . . . . . . . - 5 . . . - . | x . . . . . . . . - 5 . . . - . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X . | x . - . 5 . X . x . - . 5 . X .",
            stabs = "................ | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x. | ..x...x...x...x.",
            kickBars = "x.......x....... | x.......x....... | x.......x....... | x.....x.x....... | x.....x.x....... | x.....x.x....... | x.....x....x.... | x.....x....x.... | x.....x....x.... | x.....x....x.... | x.....x...x..... | x.....x...x..... | x.....x...x..... | x.....x...x..... | x.....x...x..... | x.....x...x.....",
            snareBars = "................ | ................ | ....x.......x... | ....x.......x... | ....x.......x... | ....x.......xxxx | ........x....... | ........x....... | ........x....... | ........x...xxxx | ....x.......x... | ....x.......x.x. | ....x.......x... | ....x.......x.x. | ....x.......x... | ....x.......xxxx",
            hatBars = "..o...o...o...o. | ..o...o...o...o. | ..o...o...o...o. | ..o...o...o...o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | x.o.x.o.x.o.x.o. | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox",
            barTempo = floatArrayOf(1f, 1f, 1f, 1f, 1f, 1f, 0.867f, 0.867f, 0.867f, 0.867f, 1f, 1f, 1f, 1f, 1f, 1f),
            barLeadWave = intArrayOf(Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE50, Wave.PULSE50, Wave.PULSE50, Wave.PULSE50, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25, Wave.PULSE25),
            harmonyWave = Wave.PULSE50, harmonyAlways = true, noArp = true, autoFill = false,
            bassOctave = 1, bassGain = 0.85f, leadGain = 1.3f, drumGain = 1.3f, kickHz = 85f
        )
    )
    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 320f, 760f, 0.13f, 0.18f, noise = 0.35f),                         // 0 Wurf
        SfxDef(Wave.SINE, 1150f, 1900f, 0.12f, 0.22f, vibrato = 0.5f),                      // 1 Fang-Quietschen
        SfxDef(Wave.PULSE50, 660f, 660f, 0.32f, 0.2f, arp = intArrayOf(0, 4, 7, 12, 16)),   // 2 Jubel
        SfxDef(Wave.TRI, 260f, 120f, 0.08f, 0.25f),                                         // 3 Plopp
        SfxDef(Wave.PULSE25, 520f, 300f, 0.28f, 0.17f, vibrato = 0.7f),                     // 4 verdutzt
        SfxDef(Wave.TRI, 520f, 230f, 0.55f, 0.28f, vibrato = 0.45f),                        // 5 traurig
        SfxDef(Wave.SINE, 600f, 950f, 0.06f, 0.16f),                                        // 6 Netz greifen
        SfxDef(Wave.TRI, 523f, 523f, 0.9f, 0.3f, arp = intArrayOf(12, 7, 4, 0))            // 7 Ende
    )

    // ---------- Farben ----------
    // Ballfarben bewusst kräftig; Dino-Körperfarben meiden Orange/Blau/Pink, damit nichts verwechselt wird
    private val BALL = intArrayOf(0xFFFF9A1F.toInt(), 0xFF2F80E8.toInt(), 0xFFFF4F9B.toInt())
    private val DINO = intArrayOf(0xFF86D654.toInt(), 0xFFF4D24E.toInt(), 0xFF4FD6B8.toInt(), 0xFFB7A0F5.toInt(), 0xFFE8C99A.toInt())
    private val DINO_DARK = intArrayOf(0xFF4E9E2E.toInt(), 0xFFC9A22A.toInt(), 0xFF2A9C84.toInt(), 0xFF7F66D0.toInt(), 0xFFB98F5C.toInt())
    private val BELLY = 0xFFFFF6DC.toInt()
    private val INK = 0xFF2A2433.toInt()
    private val WHITE = 0xFFFFFFFF.toInt()
    private val WOOD = 0xFFC98B55.toInt()
    private val WOOD_D = 0xFF8A5532.toInt()
    private val WOOD_L = 0xFFE2B27C.toInt()
    private val PATH_C = 0xFFF3E4BC.toInt()
    private val OL = 0.055f   // Konturbreite in lokalen Dino-Einheiten

    // ---------- Zeichenwerkzeuge (vorab) ----------
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val st = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val txt = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER; typeface = Typeface.create("casual", Typeface.BOLD) }
    private val sky = Paint()
    private val rf = RectF()
    private val starPath = Path()
    private val heartPath = Path()
    private val bagPath = Path()
    private val tailPath = Path()
    private val raptorTail = Path()
    private val bandanaPath = Path()
    private val shellPath = Path()
    private val neckPath = Path()
    private val lnTail = Path()
    private val hillFar = Path()
    private val hillMid = Path()
    private val volcano = Path()
    private val bubbleTail = Path()
    private val leafPath = Path()
    private val tipPath = Path()
    private val crownPath = Path()

    // ---------- Geometrie ----------
    private var w = 0f; private var h = 0f; private var u = 0f
    private var fw = 0f; private var topB = 0f; private var sillTop = 0f
    private var glassL = 0f; private var glassR = 0f
    private var nearG = 0f; private var farG = 0f
    private val netX = FloatArray(3); private var netY = 0f; private var netS = 0f

    // ---------- Zustand ----------
    private var over = false
    private var t = 0f
    private var lives = 3
    private var streak = 0
    private var lastStreakShown = -1
    private var streakStr = ""
    private var sel = -1
    private var everThrown = false
    private val netCnt = IntArray(3)
    private val netRefill = FloatArray(3)
    private val netWig = FloatArray(3)
    private val netPop = FloatArray(3)
    private var spawnT = 0f
    private var heartFlash = 0f
    private var plopCd = 0f

    // Ziehen
    private var dragId = -1
    private var dragging = false
    private var dragX = 0f; private var dragY = 0f

    // Dinos
    private val MAXD = 14
    private val dOn = BooleanArray(MAXD)
    private val dType = IntArray(MAXD)      // 0 normal, 1 Baby, 2 Raptor, 3 Langhals, 4 Doppelwunsch
    private val dLane = IntArray(MAXD)      // 0 nah, 1 fern
    private val dX = FloatArray(MAXD)
    private val dDir = FloatArray(MAXD)
    private val dSpd = FloatArray(MAXD)
    private val dS = FloatArray(MAXD)
    private val dW1 = IntArray(MAXD)
    private val dW2 = IntArray(MAXD)
    private val dState = IntArray(MAXD)     // 0 laufen, 1 glücklich, 2 verdutzt
    private val dT = FloatArray(MAXD)
    private val dPh = FloatArray(MAXD)
    private val dCol = IntArray(MAXD)
    private val dHold = IntArray(MAXD)
    private val dHopT = FloatArray(MAXD)
    private val dStartX = FloatArray(MAXD)
    private val dEndX = FloatArray(MAXD)
    private val dCX = FloatArray(MAXD)      // Fangpunkt (für Treffer und Bot)
    private val dCY = FloatArray(MAXD)
    private val dCR = FloatArray(MAXD)
    private val dAge = FloatArray(MAXD)

    // fliegende Bälle
    private val MAXF = 10
    private val fOn = BooleanArray(MAXF)
    private val fSX = FloatArray(MAXF); private val fSY = FloatArray(MAXF)
    private val fTX = FloatArray(MAXF); private val fTY = FloatArray(MAXF)
    private val fT = FloatArray(MAXF); private val fDur = FloatArray(MAXF); private val fArc = FloatArray(MAXF)
    private val fC = IntArray(MAXF)
    private val fX = FloatArray(MAXF); private val fY = FloatArray(MAXF); private val fR = FloatArray(MAXF)

    // kullernde Bälle
    private val MAXL = 18
    private val lOn = BooleanArray(MAXL)
    private val lX = FloatArray(MAXL); private val lY = FloatArray(MAXL)
    private val lVX = FloatArray(MAXL); private val lVY = FloatArray(MAXL)
    private val lG = FloatArray(MAXL); private val lLife = FloatArray(MAXL)
    private val lC = IntArray(MAXL); private val lR = FloatArray(MAXL); private val lRot = FloatArray(MAXL)

    // Wolken
    private val cloudX = FloatArray(4); private val cloudY = FloatArray(4); private val cloudS = FloatArray(4)

    init {
        // Stern (Radius 1)
        for (k in 0 until 10) {
            val a = -Math.PI / 2 + k * Math.PI / 5
            val r = if (k % 2 == 0) 1f else 0.45f
            val x = (cos(a) * r).toFloat(); val y = (sin(a) * r).toFloat()
            if (k == 0) starPath.moveTo(x, y) else starPath.lineTo(x, y)
        }
        starPath.close()
        // Herz (ca. -1..1)
        heartPath.moveTo(0f, 0.95f)
        heartPath.cubicTo(-1.25f, 0.05f, -0.95f, -1.05f, 0f, -0.45f)
        heartPath.cubicTo(0.95f, -1.05f, 1.25f, 0.05f, 0f, 0.95f)
        heartPath.close()
        // Netzbeutel (Einheit: x -1..1)
        bagPath.moveTo(-0.95f, -0.55f)
        bagPath.cubicTo(-1.15f, 0.4f, -0.55f, 0.95f, 0f, 0.95f)
        bagPath.cubicTo(0.55f, 0.95f, 1.15f, 0.4f, 0.95f, -0.55f)
        bagPath.close()
        // Dino-Teile (lokal: Füße bei y=0, Blick nach +x)
        tailPath.moveTo(-0.3f, -0.62f)
        tailPath.quadTo(-0.75f, -0.55f, -0.98f, -0.22f)
        tailPath.quadTo(-0.6f, -0.26f, -0.3f, -0.28f)
        tailPath.close()
        raptorTail.moveTo(-0.3f, -0.6f)
        raptorTail.quadTo(-0.85f, -0.62f, -1.2f, -0.5f)
        raptorTail.quadTo(-0.8f, -0.38f, -0.3f, -0.34f)
        raptorTail.close()
        bandanaPath.moveTo(0.12f, -0.72f)
        bandanaPath.lineTo(0.42f, -0.62f)
        bandanaPath.lineTo(0.2f, -0.44f)
        bandanaPath.close()
        shellPath.moveTo(0.1f, -1.12f)
        shellPath.quadTo(0.12f, -1.42f, 0.38f, -1.42f)
        shellPath.quadTo(0.64f, -1.42f, 0.64f, -1.12f)
        shellPath.lineTo(0.56f, -1.2f); shellPath.lineTo(0.5f, -1.1f); shellPath.lineTo(0.42f, -1.2f)
        shellPath.lineTo(0.34f, -1.1f); shellPath.lineTo(0.26f, -1.2f); shellPath.lineTo(0.18f, -1.1f)
        shellPath.close()
        neckPath.moveTo(0.3f, -0.95f)
        neckPath.cubicTo(0.55f, -1.4f, 0.75f, -1.9f, 0.98f, -2.15f)
        neckPath.lineTo(1.22f, -2.05f)
        neckPath.cubicTo(1.0f, -1.7f, 0.85f, -1.1f, 0.72f, -0.55f)
        neckPath.close()
        lnTail.moveTo(-0.55f, -0.85f)
        lnTail.quadTo(-1.3f, -0.75f, -1.75f, -0.2f)
        lnTail.quadTo(-1.15f, -0.4f, -0.55f, -0.45f)
        lnTail.close()
        bubbleTail.moveTo(-0.25f, 0.8f); bubbleTail.lineTo(0f, 1.35f); bubbleTail.lineTo(0.25f, 0.8f); bubbleTail.close()
        leafPath.moveTo(0f, 0f)
        leafPath.quadTo(0.5f, -0.35f, 1f, 0.15f)
        leafPath.quadTo(0.5f, -0.05f, 0f, 0f)
        leafPath.close()
    }

    init {
        tipPath.moveTo(-0.45f, 1.0f); tipPath.lineTo(0f, 2.1f); tipPath.lineTo(0.45f, 1.0f); tipPath.close()
        crownPath.moveTo(0.2f, -1.14f); crownPath.lineTo(0.2f, -1.36f); crownPath.lineTo(0.29f, -1.25f); crownPath.lineTo(0.36f, -1.4f)
        crownPath.lineTo(0.43f, -1.25f); crownPath.lineTo(0.52f, -1.36f); crownPath.lineTo(0.52f, -1.14f); crownPath.close()
    }

    override fun reset() {
        w = host.w; h = host.h; u = host.u
        fw = w * 0.08f; topB = h * 0.125f; sillTop = h * 0.765f
        glassL = fw; glassR = w - fw
        nearG = h * 0.73f; farG = h * 0.505f
        netY = h * 0.87f; netS = u * 0.1f
        netX[0] = w * 0.5f - w * 0.22f; netX[1] = w * 0.5f; netX[2] = w * 0.5f + w * 0.22f
        sky.shader = LinearGradient(0f, topB, 0f, sillTop, intArrayOf(0xFF8FD3F4.toInt(), 0xFFCFF0F7.toInt(), 0xFFFFF1C9.toInt()),
            floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        // Landschaft (ruhig, flach, wenig Kontrast – die Figuren sollen herausstechen)
        hillFar.rewind(); hillFar.moveTo(glassL - 10f, h * 0.45f)
        var x = glassL - 10f; var k = 0
        while (x < glassR + 10f) { val nx = x + u * 0.8f; hillFar.quadTo(x + u * 0.4f, h * (if (k % 2 == 0) 0.33f else 0.37f), nx, h * 0.42f); x = nx; k++ }
        hillFar.lineTo(glassR + 10f, sillTop); hillFar.lineTo(glassL - 10f, sillTop); hillFar.close()
        hillMid.rewind(); hillMid.moveTo(glassL - 10f, h * 0.5f)
        x = glassL - 10f; k = 0
        while (x < glassR + 10f) { val nx = x + u * 1.1f; hillMid.quadTo(x + u * 0.55f, h * (if (k % 2 == 0) 0.4f else 0.43f), nx, h * 0.49f); x = nx; k++ }
        hillMid.lineTo(glassR + 10f, sillTop); hillMid.lineTo(glassL - 10f, sillTop); hillMid.close()
        val vx = w * 0.66f
        volcano.rewind(); volcano.moveTo(vx - u * 0.42f, h * 0.44f); volcano.lineTo(vx - u * 0.08f, h * 0.25f)
        volcano.quadTo(vx, h * 0.235f, vx + u * 0.08f, h * 0.25f); volcano.lineTo(vx + u * 0.42f, h * 0.44f); volcano.close()
        for (i in 0 until 3) { cloudX[i] = glassL + (glassR - glassL) * (i * 0.36f + 0.1f); cloudY[i] = h * (0.2f + (i % 2) * 0.06f); cloudS[i] = u * (0.05f + (i % 3) * 0.012f) }

        over = false; t = 0f; lives = 3; streak = 0; lastStreakShown = -1; sel = -1; everThrown = false
        for (n in 0 until 3) { netCnt[n] = 5; netRefill[n] = 0f; netWig[n] = 0f; netPop[n] = 0f }
        spawnT = 0.8f; heartFlash = 0f; plopCd = 0f
        dragId = -1; dragging = false
        dOn.fill(false); fOn.fill(false); lOn.fill(false)
    }

    // ================= Logik =================
    private fun diff() = (t / 100f).coerceIn(0f, 1f)

    override fun intensity() = diff()

    private fun groundOf(i: Int) = if (dLane[i] == 0) nearG else farG

    private fun spawnDino(): Boolean {
        var slot = -1; var active = 0
        for (i in 0 until MAXD) { if (!dOn[i]) { if (slot < 0) slot = i } else if (dW1[i] >= 0) active++ }
        val d = diff()
        val maxActive = (3f + d * 6f + ((t - 100f) / 30f).coerceIn(0f, 3f)).toInt()
        if (slot < 0 || active >= maxActive) return false
        val r = host.rnd
        var type = 0
        val q = r.nextFloat()
        // Abwechslung kommt früh: Babys ab 8 s, große Langhälse ab 16 s, Doppelwünsche ab 24 s, flinke Raptoren ab 36 s
        if (t > 16f && q < 0.14f) type = 3
        else if (t > 36f && q < 0.29f) type = 2
        else if (t > 24f && q < 0.45f) type = 4
        else if (t > 8f && q < 0.58f) type = 1
        var lane = if (t > 7f && r.nextFloat() < 0.45f) 1 else 0
        if (type == 3) lane = 0
        val dir = if (t < 10f || r.nextFloat() < 0.5f) 1f else -1f
        val sizeMul = when (type) { 1 -> 0.62f; 2 -> 0.95f; else -> 1f }
        val s = (if (lane == 0) u * 0.205f else u * 0.135f) * sizeMul
        val margin = if (type == 3) s * 1.9f else s * 1.3f
        val sx = if (dir > 0) glassL - margin else glassR + margin
        // Abstand zu Dinos derselben Spur und Richtung
        for (j in 0 until MAXD) if (dOn[j] && dLane[j] == lane && dDir[j] == dir) {
            if (abs(dX[j] - sx) < s * 1.6f + dS[j] * 0.9f) return false
        }
        val base = u * (0.225f + 0.255f * d + 0.2f * ((t - 100f) / 60f).coerceIn(0f, 1.5f))
        val spMul = when (type) { 1 -> 1.15f; 2 -> 1.75f; 3 -> 0.62f; 4 -> 0.9f; else -> 1f }
        val laneMul = if (lane == 1) 0.82f else 1f
        dOn[slot] = true; dType[slot] = type; dLane[slot] = lane; dX[slot] = sx; dDir[slot] = dir
        dSpd[slot] = base * spMul * laneMul * (0.9f + 0.2f * r.nextFloat())
        dS[slot] = s; dW1[slot] = r.nextInt(3); dW2[slot] = if (type == 4) r.nextInt(3) else -1
        dState[slot] = 0; dT[slot] = 0f; dPh[slot] = r.nextFloat() * 6f; dCol[slot] = r.nextInt(DINO.size)
        dHold[slot] = -1; dHopT[slot] = 0f; dStartX[slot] = sx
        dEndX[slot] = if (dir > 0) glassR + margin else glassL - margin
        dAge[slot] = 0f
        updateCatch(slot)
        return true
    }

    private fun hopOf(i: Int): Float {
        if (dHopT[i] > 0f) return abs(sin(dHopT[i] * 11f)) * dS[i] * 0.28f
        // Trippeln: Dino mit Ball hüpft beim Weglaufen leicht im Schritttakt
        if (dW1[i] < 0) return abs(sin(dPh[i])) * dS[i] * 0.06f
        return 0f
    }

    private fun updateCatch(i: Int) {
        val s = dS[i]; val g = groundOf(i) - hopOf(i)
        if (dType[i] == 3) {
            dCX[i] = dX[i] + dDir[i] * 1.18f * s; dCY[i] = g - 2.2f * s; dCR[i] = s * 0.42f + u * 0.025f
        } else {
            dCX[i] = dX[i] + dDir[i] * 0.4f * s; dCY[i] = g - 0.68f * s; dCR[i] = s * 0.46f + u * 0.025f
        }
    }

    private fun progress(i: Int) = ((dX[i] - dStartX[i]) / (dEndX[i] - dStartX[i])).coerceIn(0f, 1f)

    override fun update(dt: Float) {
        if (over) return
        t = host.time
        val d = diff()
        if (heartFlash > 0f) heartFlash -= dt
        if (plopCd > 0f) plopCd -= dt
        // Netze nachfüllen
        for (n in 0 until 3) {
            if (netWig[n] > 0f) netWig[n] -= dt
            if (netPop[n] > 0f) netPop[n] -= dt
            if (netCnt[n] < 5) {
                netRefill[n] += dt
                if (netRefill[n] >= 1.25f) { netRefill[n] = 0f; netCnt[n]++; netPop[n] = 0.25f }
            } else netRefill[n] = 0f
        }
        // Wolken
        for (i in 0 until 4) {
            cloudX[i] += u * 0.012f * dt * (1f + i * 0.3f)
            if (cloudX[i] > glassR + u * 0.2f) cloudX[i] = glassL - u * 0.2f
        }
        // neue Dinos
        spawnT -= dt
        if (spawnT <= 0f) {
            spawnT = if (spawnDino()) {
                val base = 1.9f - 1.35f * d - 0.25f * ((t - 100f) / 50f).coerceIn(0f, 1f)
                base * (0.8f + 0.4f * host.rnd.nextFloat())
            } else 0.3f
        }
        // Dinos bewegen
        for (i in 0 until MAXD) {
            if (!dOn[i]) continue
            dAge[i] += dt
            var sp = dSpd[i]
            when (dState[i]) {
                1 -> { dT[i] += dt; sp *= 1f + 0.8f * min(1f, dT[i] / 0.3f) }   // glücklich mit Ball: bis 1,8-fach, Trippelschritte
                2 -> { dT[i] -= dt; sp *= 0.25f; if (dT[i] <= 0f) dState[i] = 0 }
            }
            if (dHopT[i] > 0f) dHopT[i] -= dt
            dX[i] += dDir[i] * sp * dt
            dPh[i] += dt * (if (dState[i] == 1) (if (dType[i] == 3) 15f else 28f) else if (dType[i] == 2) 13f else if (dType[i] == 3) 5f else 9f)
            updateCatch(i)
            val out = if (dDir[i] > 0) dX[i] > dEndX[i] else dX[i] < dEndX[i]
            if (out) {
                dOn[i] = false
                if (dW1[i] >= 0) {
                    loseLife(i)
                    if (over) return
                }
            }
        }
        // fliegende Bälle
        for (k in 0 until MAXF) {
            if (!fOn[k]) continue
            fT[k] += dt
            val s = (fT[k] / fDur[k]).coerceAtMost(1f)
            fX[k] = fSX[k] + (fTX[k] - fSX[k]) * s
            fY[k] = fSY[k] + (fTY[k] - fSY[k]) * s - fArc[k] * 4f * s * (1f - s)
            val depthK = depthScale(fTY[k])
            fR[k] = u * (0.042f + (0.032f * depthK - 0.042f) * s)
            if (s >= 0.72f) {
                var best = -1; var bd = 1e9f
                for (i in 0 until MAXD) {
                    if (!dOn[i]) continue
                    val dd = hypot(fX[k] - dCX[i], fY[k] - dCY[i])
                    if (dd < dCR[i] + fR[k] * 0.5f && dd < bd) { bd = dd; best = i }
                }
                if (best >= 0) { hitDino(best, k); continue }
            }
            if (s >= 1f) {
                fOn[k] = false
                addLoose(fX[k], fY[k], (fTX[k] - fSX[k]) / fDur[k] * 0.35f, -u * 0.55f, groundForY(fY[k]), fC[k], fR[k])
                if (plopCd <= 0f) { host.sfx(3); plopCd = 0.12f }
            }
        }
        // kullernde Bälle
        for (k in 0 until MAXL) {
            if (!lOn[k]) continue
            lLife[k] -= dt
            if (lLife[k] <= 0f) { lOn[k] = false; continue }
            lVY[k] += u * 3.2f * dt
            lX[k] += lVX[k] * dt; lY[k] += lVY[k] * dt
            lRot[k] += lVX[k] / max(1f, lR[k]) * dt * 57f
            if (lY[k] > lG[k]) {
                lY[k] = lG[k]
                if (lVY[k] > u * 0.35f && plopCd <= 0f) { host.sfx(3); plopCd = 0.15f }
                lVY[k] = -lVY[k] * 0.45f
                lVX[k] *= 0.8f
            }
        }
    }

    private fun depthScale(y: Float): Float {
        val k = ((y - farG) / (nearG - farG)).coerceIn(0f, 1f)
        return 0.68f + 0.32f * k
    }

    private fun groundForY(y: Float): Float = if (y < (farG + nearG) * 0.5f - u * 0.05f) farG - u * 0.01f else nearG - u * 0.02f

    private fun addLoose(x: Float, y: Float, vx: Float, vy: Float, g: Float, c: Int, r: Float) {
        var k = -1
        for (j in 0 until MAXL) if (!lOn[j]) { k = j; break }
        if (k < 0) { var minL = 1e9f; for (j in 0 until MAXL) if (lLife[j] < minL) { minL = lLife[j]; k = j } }
        lOn[k] = true; lX[k] = x; lY[k] = min(y, g); lVX[k] = vx; lVY[k] = vy; lG[k] = max(g, y); lC[k] = c; lR[k] = r
        lLife[k] = 1.6f; lRot[k] = 0f
    }

    private fun mult() = 1 + min(streak, 20) / 5

    private fun hitDino(i: Int, k: Int) {
        fOn[k] = false
        val c = fC[k]
        if (dW1[i] < 0) {
            // schon glücklich: Ball prallt freundlich ab
            addLoose(fX[k], fY[k], -dDir[i] * u * 0.3f, -u * 0.6f, groundOf(i), c, fR[k])
            return
        }
        if (c == dW1[i]) {
            streak++
            val m = mult()
            var pts = when (dType[i]) { 1 -> 15; 2 -> 20; 3 -> 15; else -> 10 } * m
            dHold[i] = c
            host.sfx(1)
            if (dW2[i] >= 0) {
                dW1[i] = dW2[i]; dW2[i] = -1; dHopT[i] = 0.3f
                host.burst(dCX[i], dCY[i], BALL[c], 10)
            } else {
                if (dType[i] == 4) pts += 20 * m
                dW1[i] = -1; dState[i] = 1; dT[i] = 0f; dHopT[i] = 0.57f
                host.sfx(2)
                host.burst(dCX[i], dCY[i] - dS[i] * 0.3f, 0xFFFF7FB0.toInt(), 22)
                host.burst(dCX[i], dCY[i] - dS[i] * 0.3f, BALL[c], 12)
            }
            host.addScore(pts)
            host.popup(dCX[i], dCY[i] - dS[i] * 0.9f, "+$pts", 0xFFFFFFFF.toInt())
            if (streak % 5 == 0 && streak <= 20) host.popup(w * 0.5f, h * 0.24f, "x${mult()}!", theme.accent2)
        } else {
            streak = 0
            dState[i] = 2; dT[i] = 0.55f
            host.sfx(4)
            addLoose(fX[k], fY[k], -dDir[i] * u * 0.45f + (host.rnd.nextFloat() - 0.5f) * u * 0.3f, -u * 0.9f, groundOf(i) - u * 0.005f, c, fR[k])
            host.popup(dCX[i], dCY[i] - dS[i] * 0.9f, "?", 0xFFFFF2A8.toInt())
        }
    }

    private fun loseLife(i: Int) {
        lives--
        streak = 0
        heartFlash = 0.6f
        host.sfx(5)
        host.shake(0.25f)
        val ex = if (dDir[i] > 0) glassR - u * 0.06f else glassL + u * 0.06f
        host.burst(ex, groundOf(i) - dS[i] * 0.8f, 0xFF9FD8FF.toInt(), 14)
        host.popup(ex - dDir[i] * u * 0.08f, groundOf(i) - dS[i] * 1.2f, "aww", 0xFFBFE6FF.toInt())
        if (lives <= 0) {
            over = true
            host.sfx(7)
            host.gameOver()
        }
    }

    private fun throwBall(n: Int, tx: Float, ty: Float) {
        if (over) return
        if (ty > sillTop - h * 0.01f || ty < topB) return
        if (netCnt[n] <= 0) { netWig[n] = 0.35f; host.sfx(3); return }
        var k = -1
        for (j in 0 until MAXF) if (!fOn[j]) { k = j; break }
        if (k < 0) return
        netCnt[n]--
        everThrown = true
        val sx = netX[n]; val sy = netY - u * 0.07f
        val dist = hypot(tx - sx, ty - sy)
        fOn[k] = true; fSX[k] = sx; fSY[k] = sy; fTX[k] = tx; fTY[k] = ty; fT[k] = 0f
        fDur[k] = 0.32f + 0.12f * dist / u
        fArc[k] = u * 0.1f + dist * 0.15f
        fC[k] = n; fX[k] = sx; fY[k] = sy; fR[k] = u * 0.042f
        host.sfx(0)
    }

    private fun netAt(x: Float, y: Float): Int {
        if (y < sillTop - u * 0.05f) return -1
        var best = -1; var bd = u * 0.2f
        for (n in 0 until 3) { val d = abs(x - netX[n]); if (d < bd) { bd = d; best = n } }
        return best
    }

    // ================= Eingabe =================
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (over) return
        val n = netAt(x, y)
        if (n >= 0) {
            sel = n; host.sfx(6)
            dragId = id; dragging = true; dragX = x; dragY = y
            return
        }
        if (sel >= 0 && !dragging) throwBall(sel, x, y)
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (dragging && id == dragId) { dragX = x; dragY = y }
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (dragging && id == dragId) {
            dragging = false; dragId = -1
            if (sel >= 0 && y < sillTop - u * 0.03f) throwBall(sel, x, y)
        }
    }

    // ================= Zeichnen =================
    // --- Kontur-Helfer (alle ohne Allokation) ---
    private fun ovalO(c: Canvas, l: Float, t: Float, r: Float, b: Float, col: Int) {
        rf.set(l, t, r, b); p.color = col; c.drawOval(rf, p)
        st.color = INK; st.strokeWidth = OL; c.drawOval(rf, st)
    }

    private fun rrO(c: Canvas, l: Float, t: Float, r: Float, b: Float, rad: Float, col: Int) {
        rf.set(l, t, r, b); p.color = col; c.drawRoundRect(rf, rad, rad, p)
        st.color = INK; st.strokeWidth = OL; c.drawRoundRect(rf, rad, rad, st)
    }

    private fun circO(c: Canvas, x: Float, y: Float, r: Float, col: Int) {
        p.color = col; c.drawCircle(x, y, r, p)
        st.color = INK; st.strokeWidth = OL; c.drawCircle(x, y, r, st)
    }

    private fun pathO(c: Canvas, path: Path, col: Int) {
        p.color = col; c.drawPath(path, p)
        st.color = INK; st.strokeWidth = OL; c.drawPath(path, st)
    }

    override fun render(c: Canvas) {
        val tt = host.time
        c.save()
        c.clipRect(glassL, topB, glassR, sillTop)
        drawOutside(c, tt)
        // ferne Spur
        for (i in 0 until MAXD) if (dOn[i] && dLane[i] == 1) drawDino(c, i, tt)
        for (k in 0 until MAXL) if (lOn[k] && lG[k] < (farG + nearG) * 0.5f) drawLoose(c, k)
        // nahe Spur
        for (k in 0 until MAXL) if (lOn[k] && lG[k] >= (farG + nearG) * 0.5f) drawLoose(c, k)
        for (i in 0 until MAXD) if (dOn[i] && dLane[i] == 0) drawDino(c, i, tt)
        // Wunschblasen immer ganz oben
        for (i in 0 until MAXD) if (dOn[i] && dLane[i] == 1) drawBubble(c, i, tt)
        for (i in 0 until MAXD) if (dOn[i] && dLane[i] == 0) drawBubble(c, i, tt)
        c.restore()
        drawFrame(c, tt)
        drawNets(c, tt)
        drawAim(c)
        for (k in 0 until MAXF) if (fOn[k]) {
            // Schatten
            p.color = 0x33000000; c.drawCircle(fX[k], fSY[k] + (fTY[k] - fSY[k]) * (fT[k] / fDur[k]).coerceAtMost(1f) + fR[k] * 0.6f, fR[k] * 0.7f, p)
            drawBall(c, fX[k], fY[k], fR[k], fC[k], fT[k] * 720f)
        }
        drawHud(c, tt)
    }

    private fun drawOutside(c: Canvas, tt: Float) {
        c.drawRect(glassL, topB, glassR, sillTop, sky)
        // Sonne (schlicht)
        val sx = glassL + (glassR - glassL) * 0.16f
        p.color = 0x55FFF3A0; c.drawCircle(sx, h * 0.25f, u * 0.1f + sin(tt * 1.3f) * u * 0.005f, p)
        p.color = 0xFFFFE27A.toInt(); c.drawCircle(sx, h * 0.25f, u * 0.068f, p)
        // Wolken
        p.color = 0xF2FFFFFF.toInt()
        for (i in 0 until 3) {
            val x = cloudX[i]; val y = cloudY[i]; val s = cloudS[i]
            c.drawCircle(x, y, s, p); c.drawCircle(x + s * 1.1f, y + s * 0.2f, s * 0.8f, p); c.drawCircle(x - s * 1.05f, y + s * 0.25f, s * 0.7f, p)
            rf.set(x - s * 1.7f, y, x + s * 1.8f, y + s * 0.9f); c.drawRoundRect(rf, s * 0.45f, s * 0.45f, p)
        }
        // Vulkan + Hügel: ruhige Pastellflächen
        p.color = 0xFFC3B6DC.toInt(); c.drawPath(volcano, p)
        val vx = w * 0.66f
        p.color = 0xFFE9B9CE.toInt(); rf.set(vx - u * 0.08f, h * 0.232f, vx + u * 0.08f, h * 0.262f); c.drawOval(rf, p)
        p.color = 0xFFB4E3C6.toInt(); c.drawPath(hillFar, p)
        p.color = 0xFF9ED8B2.toInt(); c.drawPath(hillMid, p)
        // Wiese + zwei Wege (hell, damit die Dinos davor stehen)
        p.color = 0xFF74C493.toInt(); c.drawRect(glassL, farG - u * 0.035f, glassR, sillTop, p)
        p.color = PATH_C; c.drawRect(glassL, farG - u * 0.03f, glassR, farG + u * 0.035f, p)
        c.drawRect(glassL, nearG - u * 0.035f, glassR, sillTop, p)
        p.color = 0xFFD9C48E.toInt()
        c.drawRect(glassL, farG - u * 0.03f, glassR, farG - u * 0.026f, p)
        c.drawRect(glassL, nearG - u * 0.035f, glassR, nearG - u * 0.03f, p)
    }

    private fun drawBall(c: Canvas, x: Float, y: Float, r: Float, col: Int, rot: Float) {
        p.color = INK; c.drawCircle(x, y, r, p)
        val ri = r * 0.84f
        p.color = BALL[col]; c.drawCircle(x, y, ri, p)
        p.color = WHITE
        when (col) {
            0 -> { c.save(); c.translate(x, y); c.rotate(rot * 0.3f); c.scale(ri * 0.74f, ri * 0.74f); c.drawPath(starPath, p); c.restore() }
            1 -> {
                c.save(); c.translate(x, y); c.rotate(rot * 0.3f)
                c.drawCircle(0f, -ri * 0.46f, ri * 0.23f, p); c.drawCircle(-ri * 0.44f, ri * 0.28f, ri * 0.23f, p); c.drawCircle(ri * 0.44f, ri * 0.28f, ri * 0.23f, p)
                c.restore()
            }
            else -> {
                st.color = WHITE; st.strokeWidth = ri * 0.28f
                c.save(); c.translate(x, y); c.rotate(-20f + rot * 0.05f)
                val hl = ri * 0.66f
                c.drawLine(-hl, -ri * 0.36f, hl, -ri * 0.36f, st); c.drawLine(-hl, ri * 0.36f, hl, ri * 0.36f, st)
                c.restore()
            }
        }
        p.color = 0x99FFFFFF.toInt(); c.drawCircle(x - r * 0.45f, y - r * 0.47f, r * 0.13f, p)
    }

    private fun drawLoose(c: Canvas, k: Int) {
        val a = (lLife[k] / 0.4f).coerceIn(0f, 1f)
        if (a < 1f) { c.saveLayerAlpha(lX[k] - lR[k] * 1.5f, lY[k] - lR[k] * 1.5f, lX[k] + lR[k] * 1.5f, lY[k] + lR[k] * 1.5f, (a * 255).toInt()) }
        p.color = 0x33000000; rf.set(lX[k] - lR[k], lG[k] + lR[k] * 0.7f, lX[k] + lR[k], lG[k] + lR[k] * 1.1f); c.drawOval(rf, p)
        drawBall(c, lX[k], lY[k], lR[k], lC[k], lRot[k])
        if (a < 1f) c.restore()
    }

    private fun drawDino(c: Canvas, i: Int, tt: Float) {
        val s = dS[i]; val dir = dDir[i]; val ty = dType[i]
        val g = groundOf(i) - hopOf(i)
        val flee = dW1[i] < 0
        val happy = dState[i] == 1 || dHopT[i] > 0f
        val confused = dState[i] == 2
        val sad = !happy && dW1[i] >= 0 && progress(i) > 0.72f
        // Schatten (schrumpft beim Hüpfen)
        val lift = (groundOf(i) - g) / s
        p.color = 0x38000000
        val shw = (if (ty == 3) 1.0f else 0.55f) * (1f - lift * 0.8f)
        rf.set(dX[i] - s * shw, groundOf(i) - s * 0.05f, dX[i] + s * shw, groundOf(i) + s * 0.07f); c.drawOval(rf, p)
        c.save()
        c.translate(dX[i], g)
        c.scale(dir * s, s)
        if (confused) c.rotate(sin(tt * 14f) * 4f)
        if (flee) c.rotate(if (ty == 3) 3f else 6f)   // Vorlage beim Rennen
        if (ty == 3) drawLongneck(c, i, tt, happy, sad, confused) else drawSmallDino(c, i, tt, happy, sad, confused)
        c.restore()
        if (confused) {
            txt.textSize = s * 0.5f
            val qx = dX[i] + dir * s * 0.3f; val qy = g - (if (ty == 3) 2.6f else 1.4f) * s
            txt.color = INK; c.drawText("?", qx + s * 0.03f, qy + s * 0.03f, txt)
            txt.color = WHITE; c.drawText("?", qx, qy, txt)
        }
    }

    private fun drawDust(c: Canvas, ph: Float) {
        for (k in 0 until 3) {
            val f = (ph * 0.16f + k / 3f) % 1f
            p.color = (((1f - f) * 170f).toInt() shl 24) or 0xFFFFFF
            c.drawCircle(-0.5f - f * 0.6f, -0.07f - f * 0.16f, 0.05f + f * 0.09f, p)
        }
    }

    private fun drawSmallDino(c: Canvas, i: Int, tt: Float, happy: Boolean, sad: Boolean, confused: Boolean) {
        val ph = dPh[i]; val ty = dType[i]
        val body = DINO[dCol[i]]; val dark = DINO_DARK[dCol[i]]
        val flee = dW1[i] < 0
        val bob = if (flee) 0.01f else abs(sin(ph)) * 0.04f
        c.translate(0f, -bob)
        if (flee) drawDust(c, ph)
        // Schwanz (wedelt)
        c.save(); c.rotate(sin(tt * (if (happy) 18f else 7f) + ph) * (if (happy) 14f else 7f), -0.3f, -0.45f)
        pathO(c, if (ty == 2) raptorTail else tailPath, body)
        c.restore()
        // Beine (beim Weglaufen: kurze, schnelle, hohe Trippelschritte)
        val amp = if (flee) 0.16f else 0.09f
        val l1 = max(0f, sin(ph)) * amp; val l2 = max(0f, -sin(ph)) * amp
        val sw = if (flee) 0.07f else 0.02f
        val o1 = sin(ph) * sw; val o2 = -sin(ph) * sw
        rrO(c, -0.3f + o2, -0.32f - l2, -0.06f + o2, bob - l2, 0.09f, dark)
        // Rückenplatten (hinter dem Körper)
        if (ty == 2) {
            st.color = INK; st.strokeWidth = OL * 2.2f
            c.drawLine(-0.2f, -0.7f, -0.14f, -0.54f, st); c.drawLine(0.0f, -0.72f, 0.05f, -0.55f, st)
            st.color = dark; st.strokeWidth = OL
            c.drawLine(-0.2f, -0.7f, -0.14f, -0.54f, st); c.drawLine(0.0f, -0.72f, 0.05f, -0.55f, st)
        } else {
            circO(c, -0.3f, -0.74f, 0.085f, dark); circO(c, -0.1f, -0.84f, 0.1f, dark); circO(c, 0.1f, -0.84f, 0.09f, dark)
        }
        // Körper
        if (ty == 2) ovalO(c, -0.42f, -0.74f, 0.4f, -0.2f, body) else ovalO(c, -0.44f, -0.8f, 0.42f, -0.12f, body)
        p.color = BELLY; rf.set(-0.1f, -0.58f, 0.34f, -0.18f); c.drawOval(rf, p)
        // vorderes Bein
        rrO(c, 0.04f + o1, -0.32f - l1, 0.26f + o1, bob - l1, 0.09f, body)
        // Halstuch in Wunschfarbe
        val wish = dW1[i]
        if (wish >= 0) pathO(c, bandanaPath, BALL[wish])
        // Kopf + Schnauze als eine Silhouette
        val sn = if (ty == 2) 0.84f else 0.78f
        p.color = INK
        c.drawCircle(0.36f, -0.88f, 0.28f + OL * 0.5f, p)
        rf.set(0.4f - OL * 0.5f, -0.97f - OL * 0.5f, sn + OL * 0.5f, -0.7f + OL * 0.5f); c.drawOval(rf, p)
        p.color = body
        c.drawCircle(0.36f, -0.88f, 0.28f - OL * 0.5f, p)
        rf.set(0.4f, -0.97f + OL * 0.5f, sn - OL * 0.5f, -0.7f - OL * 0.5f); c.drawOval(rf, p)
        // Nasenloch, Bäckchen
        p.color = dark; c.drawCircle(sn - 0.09f, -0.89f, 0.022f, p)
        p.color = 0x80FF5F8A.toInt(); c.drawCircle(0.5f, -0.76f, 0.065f, p)
        // Kopfschmuck je Typ
        if (ty == 2) {
            rf.set(0.06f, -1.26f, 0.2f, -1.02f); ovalO(c, rf.left, rf.top, rf.right, rf.bottom, dark)
            ovalO(c, 0.18f, -1.32f, 0.32f, -1.08f, dark)
        }
        if (ty == 1) pathO(c, shellPath, 0xFFFFFDF2.toInt())
        if (ty == 4) pathO(c, crownPath, 0xFFFFD34D.toInt())
        // Auge
        drawEye(c, 0.46f, -0.95f, 0.1f, happy, sad, tt)
        // Mund
        st.color = INK; st.strokeWidth = 0.04f
        if (sad) { rf.set(0.55f, -0.77f, 0.7f, -0.68f); c.drawArc(rf, 200f, 140f, false, st) }
        else if (confused) c.drawLine(0.56f, -0.76f, 0.68f, -0.74f, st)
        else if (happy) {
            p.color = 0xFF8E2A45.toInt(); rf.set(0.52f, -0.86f, 0.72f, -0.7f); c.drawArc(rf, 0f, 180f, true, p)
            c.drawArc(rf, 0f, 180f, true, st)
        } else { rf.set(0.52f, -0.86f, 0.72f, -0.72f); c.drawArc(rf, 20f, 130f, false, st) }
        // Ärmchen
        val holding = dHold[i] >= 0 && (happy || flee)
        if (holding) {
            // Ball fest im Arm
            drawArm(c, 0.28f, -0.56f, 36f, dark)
            drawBall(c, 0.5f, -0.45f, 0.155f, dHold[i], 0f)
            drawArm(c, 0.3f, -0.54f, 24f, body)
        } else {
            val begging = dW1[i] >= 0 && !confused
            val armA = if (begging) -55f + sin(tt * 11f + ph) * 22f else 15f
            drawArm(c, 0.28f, -0.56f, armA - 12f, dark)
            drawArm(c, 0.33f, -0.54f, armA, body)
        }
    }

    private fun drawArm(c: Canvas, x: Float, y: Float, ang: Float, col: Int) {
        c.save(); c.translate(x, y); c.rotate(ang)
        st.color = INK; st.strokeWidth = 0.13f
        c.drawLine(0f, 0f, 0.15f, 0f, st)
        p.color = INK; c.drawCircle(0.16f, 0f, 0.075f, p)
        st.color = col; st.strokeWidth = 0.072f
        c.drawLine(0f, 0f, 0.15f, 0f, st)
        p.color = col; c.drawCircle(0.16f, 0f, 0.05f, p)
        c.restore()
    }

    private fun drawEye(c: Canvas, x: Float, y: Float, r: Float, happy: Boolean, sad: Boolean, tt: Float) {
        if (happy) {
            st.color = INK; st.strokeWidth = r * 0.5f
            rf.set(x - r, y - r * 0.5f, x + r, y + r * 1.3f); c.drawArc(rf, 200f, 140f, false, st)
            return
        }
        val blink = ((tt * 0.7f + x * 3f) % 4f) < 0.12f
        if (blink) { st.color = INK; st.strokeWidth = r * 0.45f; c.drawLine(x - r, y, x + r, y, st); return }
        p.color = INK; c.drawCircle(x, y, r + r * 0.28f, p)
        p.color = WHITE; c.drawCircle(x, y, r, p)
        p.color = INK
        val py = if (sad) y + r * 0.3f else y - r * 0.05f
        c.drawCircle(x + r * 0.22f, py, r * 0.64f, p)
        p.color = WHITE; c.drawCircle(x + r * 0.4f, py - r * 0.28f, r * 0.24f, p)
        if (sad) {
            st.color = INK; st.strokeWidth = r * 0.36f
            c.drawLine(x - r * 0.7f, y - r * 1.55f, x + r * 1.0f, y - r * 1.25f, st)
            p.color = 0xDD8FD0FF.toInt(); c.drawCircle(x + r * 0.2f, y + r * 1.7f + ((tt * 1.5f) % 1f) * r * 0.8f, r * 0.32f, p)
        }
    }

    private fun drawLongneck(c: Canvas, i: Int, tt: Float, happy: Boolean, sad: Boolean, confused: Boolean) {
        val ph = dPh[i]
        val body = DINO[dCol[i]]; val dark = DINO_DARK[dCol[i]]
        val flee = dW1[i] < 0
        if (flee) drawDust(c, ph)
        c.save(); c.rotate(sin(tt * 3f + ph) * 5f, -0.55f, -0.6f)
        pathO(c, lnTail, body); c.restore()
        // Beine
        val amp = if (flee) 0.15f else 0.08f
        val l1 = max(0f, sin(ph)) * amp; val l2 = max(0f, -sin(ph)) * amp
        rrO(c, -0.5f, -0.52f - l1, -0.26f, -l1, 0.09f, dark)
        rrO(c, 0.3f, -0.52f - l2, 0.54f, -l2, 0.09f, dark)
        // Hals (hinter dem Körper)
        c.save(); c.rotate(sin(tt * 1.6f + ph * 0.3f) * 3f, 0.5f, -0.8f)
        pathO(c, neckPath, body)
        c.restore()
        // Körper
        ovalO(c, -0.7f, -1.2f, 0.75f, -0.35f, body)
        p.color = BELLY; rf.set(-0.45f, -0.75f, 0.55f, -0.4f); c.drawOval(rf, p)
        p.color = dark
        c.drawCircle(-0.3f, -0.98f, 0.09f, p); c.drawCircle(0.0f, -1.06f, 0.11f, p); c.drawCircle(0.3f, -0.98f, 0.08f, p)
        rrO(c, -0.38f, -0.52f - l2, -0.14f, -l2, 0.09f, body)
        rrO(c, 0.42f, -0.52f - l1, 0.66f, -l1, 0.09f, body)
        // Kopf mit Hals-Wiegen
        c.save(); c.rotate(sin(tt * 1.6f + ph * 0.3f) * 3f, 0.5f, -0.8f)
        val wish = dW1[i]
        if (wish >= 0) { // Halstuch
            rrO(c, 0.52f, -1.3f, 0.98f, -1.08f, 0.1f, BALL[wish])
        }
        ovalO(c, 0.9f, -2.46f, 1.48f, -2.04f, body)
        p.color = 0x80FF5F8A.toInt(); c.drawCircle(1.3f, -2.15f, 0.06f, p)
        drawEye(c, 1.12f, -2.31f, 0.09f, happy, sad, tt)
        p.color = dark; c.drawCircle(1.42f, -2.27f, 0.02f, p)
        st.color = INK; st.strokeWidth = 0.04f
        if (sad) { rf.set(1.22f, -2.17f, 1.38f, -2.08f); c.drawArc(rf, 200f, 140f, false, st) }
        else if (happy) { p.color = 0xFF8E2A45.toInt(); rf.set(1.2f, -2.26f, 1.4f, -2.08f); c.drawArc(rf, 0f, 180f, true, p); c.drawArc(rf, 0f, 180f, true, st) }
        else if (!confused) { rf.set(1.2f, -2.24f, 1.4f, -2.1f); c.drawArc(rf, 20f, 130f, false, st) }
        if (dHold[i] >= 0 && (happy || dW1[i] < 0)) drawBall(c, 1.52f, -2.0f, 0.17f, dHold[i], 0f)
        c.restore()
    }

    private fun bubblePass(c: Canvas, bx: Float, by: Float, hw: Float, hh: Float, br: Float, dir: Float, t3: Boolean, grow: Float, col: Int) {
        p.color = col
        rf.set(bx - hw - grow, by - hh - grow, bx + hw + grow, by + hh + grow); c.drawRoundRect(rf, hh + grow, hh + grow, p)
        c.save()
        if (t3) { c.translate(bx - dir * hw * 0.9f, by + hh * 0.2f); c.rotate(dir * 70f); c.scale(br, br); c.translate(0f, -0.8f) }
        else { c.translate(bx, by); c.scale(br, br) }
        c.drawPath(tipPath, p)
        if (grow > 0f) { st.color = col; st.strokeWidth = 2f * grow / br; c.drawPath(tipPath, st) }
        c.restore()
    }

    private fun drawBubble(c: Canvas, i: Int, tt: Float) {
        if (dW1[i] < 0 || dState[i] == 2) return
        val s = dS[i]; val g = groundOf(i) - hopOf(i)
        val two = dW2[i] >= 0
        val br = u * (if (dLane[i] == 0) 0.052f else 0.042f)
        val urgent = progress(i) > 0.72f
        val wob = if (urgent) sin(tt * 20f) * u * 0.004f else sin(tt * 3f + dPh[i]) * u * 0.003f
        val bx: Float; val by: Float
        val t3 = dType[i] == 3
        if (t3) {
            bx = dX[i] + dDir[i] * (1.3f * s + br * 2.6f); by = g - 2.3f * s + wob
        } else {
            bx = dX[i] + dDir[i] * 0.3f * s; by = g - 1.12f * s - br * 2.0f + wob
        }
        val hw = if (two) br * 2.3f else br * 1.3f
        val hh = br * 1.3f
        bubblePass(c, bx, by, hw, hh, br, dDir[i], t3, u * 0.0075f, if (urgent) 0xFFE0304F.toInt() else INK)
        bubblePass(c, bx, by, hw, hh, br, dDir[i], t3, 0f, if (urgent) 0xFFFFE6EC.toInt() else WHITE)
        if (two) {
            drawBall(c, bx - br * 1.05f, by, br, dW1[i], 0f)
            drawBall(c, bx + br * 1.05f, by, br * 0.82f, dW2[i], 0f)
        } else drawBall(c, bx, by, br, dW1[i], 0f)
    }

    private fun drawFrame(c: Canvas, tt: Float) {
        val ow = u * 0.014f
        // Rahmen
        p.color = WOOD
        c.drawRect(0f, 0f, w, topB, p)
        c.drawRect(0f, 0f, fw, h, p)
        c.drawRect(w - fw, 0f, w, h, p)
        // Holzmaserung / Leisten (ruhig)
        p.color = WOOD_L
        c.drawRect(fw * 0.12f, 0f, fw * 0.24f, h, p)
        c.drawRect(w - fw * 0.24f, 0f, w - fw * 0.12f, h, p)
        c.drawRect(0f, topB * 0.14f, w, topB * 0.26f, p)
        p.color = WOOD_D
        c.drawRect(fw * 0.8f, topB, fw, sillTop, p)
        c.drawRect(w - fw, topB, w - fw * 0.8f, sillTop, p)
        c.drawRect(fw, topB * 0.8f, w - fw, topB, p)
        // dunkle Kontur um die Glasöffnung
        st.color = INK; st.strokeWidth = ow
        rf.set(fw, topB, w - fw, sillTop); c.drawRect(rf, st)
        // Fensterbank
        p.color = WOOD_L; c.drawRect(0f, sillTop, w, sillTop + h * 0.04f, p)
        p.color = 0xFFF7E8CE.toInt(); c.drawRect(0f, sillTop + h * 0.04f, w, h, p)
        p.color = 0x22000000; c.drawRect(0f, sillTop + h * 0.04f, w, sillTop + h * 0.055f, p)
        st.color = INK; st.strokeWidth = ow
        c.drawLine(0f, sillTop, w, sillTop, st)
        c.drawLine(0f, sillTop + h * 0.04f, w, sillTop + h * 0.04f, st)
        // Topfpflänzchen
        drawPot(c, fw * 0.5f, tt)
        drawPot(c, w - fw * 0.5f, tt + 1f)
    }

    private fun drawPot(c: Canvas, x: Float, tt: Float) {
        val y = sillTop + h * 0.025f
        for (k in 0 until 3) {
            c.save(); c.translate(x, y - u * 0.03f); c.rotate(-130f + k * 40f + sin(tt + k) * 3f); c.scale(u * 0.07f, u * 0.07f)
            p.color = 0xFF4FB05A.toInt(); c.drawPath(leafPath, p)
            st.color = INK; st.strokeWidth = 0.07f; c.drawPath(leafPath, st)
            c.restore()
        }
        st.color = INK; st.strokeWidth = u * 0.007f
        p.color = 0xFFE0805A.toInt()
        rf.set(x - u * 0.04f, y - u * 0.035f, x + u * 0.04f, y + u * 0.04f); c.drawRoundRect(rf, u * 0.012f, u * 0.012f, p); c.drawRoundRect(rf, u * 0.012f, u * 0.012f, st)
        p.color = 0xFFC9694A.toInt(); rf.set(x - u * 0.047f, y - u * 0.042f, x + u * 0.047f, y - u * 0.02f); c.drawRoundRect(rf, u * 0.008f, u * 0.008f, p); c.drawRoundRect(rf, u * 0.008f, u * 0.008f, st)
    }

    private fun drawNets(c: Canvas, tt: Float) {
        for (n in 0 until 3) {
            val selected = n == sel
            val wig = if (netWig[n] > 0f) sin(netWig[n] * 50f) * 6f else 0f
            val bounce = if (selected) sin(tt * 6f) * u * 0.004f - u * 0.008f else 0f
            // Haken/Schlaufen
            st.color = INK; st.strokeWidth = u * 0.014f
            c.drawLine(netX[n] - netS * 0.8f, netY - netS * 0.55f + bounce, netX[n] - netS * 0.62f, sillTop + h * 0.04f, st)
            c.drawLine(netX[n] + netS * 0.8f, netY - netS * 0.55f + bounce, netX[n] + netS * 0.62f, sillTop + h * 0.04f, st)
            st.color = WOOD_D; st.strokeWidth = u * 0.007f
            c.drawLine(netX[n] - netS * 0.8f, netY - netS * 0.55f + bounce, netX[n] - netS * 0.62f, sillTop + h * 0.04f, st)
            c.drawLine(netX[n] + netS * 0.8f, netY - netS * 0.55f + bounce, netX[n] + netS * 0.62f, sillTop + h * 0.04f, st)
            c.save()
            c.translate(netX[n], netY + bounce); c.rotate(wig); c.scale(netS, netS)
            if (selected) {
                st.color = 0xFFFFD83A.toInt(); st.strokeWidth = 0.34f; c.drawPath(bagPath, st)
            }
            p.color = 0xFFFFF3D6.toInt(); c.drawPath(bagPath, p)
            val cnt = netCnt[n]
            val pop = if (netPop[n] > 0f) 1f + netPop[n] * 1.2f else 1f
            for (b in 0 until cnt) {
                val bx = when (b) { 0 -> -0.42f; 1 -> 0.0f; 2 -> 0.42f; 3 -> -0.22f; else -> 0.22f }
                val by = when (b) { 0 -> 0.42f; 1 -> 0.5f; 2 -> 0.42f; 3 -> 0.02f; else -> 0.02f }
                val r = if (b == cnt - 1) 0.3f * pop else 0.3f
                drawBall(c, bx, by, r, n, 0f)
            }
            // Maschen (zart, über den Bällen)
            c.save(); c.clipPath(bagPath)
            st.color = 0x99FFFFFF.toInt(); st.strokeWidth = 0.03f
            var k = -1.6f
            while (k < 1.6f) { c.drawLine(k - 1f, -0.6f, k + 1f, 1.1f, st); c.drawLine(k + 1f, -0.6f, k - 1f, 1.1f, st); k += 0.34f }
            c.restore()
            st.color = INK; st.strokeWidth = 0.075f; c.drawPath(bagPath, st)
            // Rand
            st.color = INK; st.strokeWidth = 0.22f
            c.drawLine(-0.95f, -0.55f, 0.95f, -0.55f, st)
            st.color = if (selected) 0xFFFFD83A.toInt() else WOOD_L; st.strokeWidth = 0.1f
            c.drawLine(-0.95f, -0.55f, 0.95f, -0.55f, st)
            c.restore()
            // Kennzeichen-Ball am Netz (auch bei leerem Netz sichtbar)
            drawBall(c, netX[n] + netS * 1.22f, netY - netS * 0.15f + bounce, netS * 0.26f, n, 0f)
        }
        // Hinweis-Pfeil bis zum ersten Wurf
        if (!everThrown && sel < 0) {
            val ay = sillTop - u * 0.07f + sin(host.time * 6f) * u * 0.015f
            for (m in 0 until 3) {
                for (pass in 0 until 2) {
                    val sc = u * (if (pass == 0) 0.05f else 0.04f)
                    p.color = if (pass == 0) INK else WHITE
                    c.save(); c.translate(netX[m], ay); c.scale(sc, sc)
                    rf.set(-0.35f, -1.4f, 0.35f, 0f); c.drawRect(rf, p)
                    c.translate(0f, -0.3f); c.drawPath(bubbleTail, p)
                    c.restore()
                }
            }
        }
    }

    private fun drawAim(c: Canvas) {
        if (!dragging || sel < 0 || dragY >= sillTop - u * 0.03f) return
        val sx = netX[sel]; val sy = netY - u * 0.07f
        val dist = hypot(dragX - sx, dragY - sy)
        val arc = u * 0.1f + dist * 0.15f
        for (k in 1..9) {
            val s = k / 10f
            p.color = INK; c.drawCircle(sx + (dragX - sx) * s, sy + (dragY - sy) * s - arc * 4f * s * (1f - s), u * 0.0105f, p)
            p.color = WHITE; c.drawCircle(sx + (dragX - sx) * s, sy + (dragY - sy) * s - arc * 4f * s * (1f - s), u * 0.0075f, p)
        }
        st.color = INK; st.strokeWidth = u * 0.012f; c.drawCircle(dragX, dragY, u * 0.045f, st)
        st.color = BALL[sel]; st.strokeWidth = u * 0.006f; c.drawCircle(dragX, dragY, u * 0.045f, st)
        drawBall(c, dragX, dragY, u * 0.032f, sel, 0f)
    }

    private fun drawHud(c: Canvas, tt: Float) {
        // Herzen unten links auf der Fensterbank-Front (oberste 12 % bleiben der Hauptanzeige vorbehalten)
        for (k in 0 until 3) {
            val x = w * 0.06f + k * u * 0.085f; val y = h * 0.93f
            val alive = k < lives
            val pulse = if (alive && k == lives - 1 && lives == 1) 1f + sin(tt * 8f) * 0.08f else 1f
            val flash = if (!alive && k == lives && heartFlash > 0f) 1.3f else 1f
            c.save(); c.translate(x, y); c.scale(u * 0.03f * pulse * flash, u * 0.03f * pulse * flash)
            p.color = if (alive) 0xFFFF4F73.toInt() else 0xFFE4D6BC.toInt()
            c.drawPath(heartPath, p)
            st.color = INK; st.strokeWidth = 0.2f; c.drawPath(heartPath, st)
            if (alive) { p.color = 0xAAFFFFFF.toInt(); c.drawCircle(-0.4f, -0.3f, 0.17f, p) }
            c.restore()
        }
        // Serie unten rechts
        if (streak >= 2) {
            if (streak != lastStreakShown) { lastStreakShown = streak; streakStr = "x${mult()}  ($streak)" }
            txt.textSize = u * 0.05f; txt.textAlign = Paint.Align.RIGHT
            val tx = w * 0.93f; val ty = h * 0.945f
            txt.color = INK; c.drawText(streakStr, tx + u * 0.004f, ty + u * 0.005f, txt)
            txt.color = 0xFFE8731A.toInt(); c.drawText(streakStr, tx, ty, txt)
            txt.textAlign = Paint.Align.CENTER
        }
    }
}
