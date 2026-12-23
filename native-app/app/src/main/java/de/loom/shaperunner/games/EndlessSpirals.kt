package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Endless Spirals – Op-Art-Überlebensspiel nach dem Prinzip von Super Hexagon (2012).
 * Ein kleines Dreieck kreist um ein pulsierendes Sechseck; Halten links/rechts dreht es.
 * Wandringe mit Lücken ziehen sich zur Mitte zusammen, das Feld rotiert und wechselt die Farben.
 */
class EndlessSpirals : MiniGame() {
    override val info = GameInfo(
        19, "endlessspirals", "Endless Spirals", "Super Hexagon (2012)",
        "Ziehe den Finger nach links oder rechts: Das Dreieck dreht sich wie an einem Drehknopf mit.",
        "Drag your finger left or right to turn the triangle like a dial."
    )
    override val theme = Theme(
        0xFF12001F.toInt(), 0xCC2A0045.toInt(), Color.WHITE, 0xFFFF2BD6.toInt(), 0xFF00F0FF.toInt(),
        Typeface.create("sans-serif-condensed", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 152f, bpmMax = 188f, root = 50, scale = Scales.HARM_MINOR,
        progression = intArrayOf(0, 5, 3, 4, 0, 5, 1, 4),
        leadWave = Wave.SAW, bassWave = Wave.PULSE25, arpWave = Wave.PULSE12,
        drums = Drums.BREAK, bassStyle = BassStyle.OCTAVE, swing = 0f, density = 0.72f,
        leadOctave = 1, echo = 0.28f, vibrato = 0.25f, seed = 1919
    )
    override val sfx = arrayOf(
        SfxDef(Wave.PULSE25, 440f, 880f, 0.35f, 0.28f, arp = intArrayOf(0, 3, 7, 12, 15, 19)), // 0 neue Stufe
        SfxDef(Wave.SAW, 600f, 60f, 0.7f, 0.35f, noise = 0.5f, crush = 0.6f),                    // 1 Tod
        SfxDef(Wave.SINE, 300f, 1200f, 0.22f, 0.18f, vibrato = 0.4f),                            // 2 Rotationswechsel
        SfxDef(Wave.PULSE12, 1600f, 1400f, 0.04f, 0.12f),                                         // 3 an Wand gestoßen
        SfxDef(Wave.TRI, 1200f, 300f, 0.45f, 0.25f, crush = 0.2f),                                // 4 Start-Whoosh
        SfxDef(Wave.PULSE50, 1320f, 1320f, 0.08f, 0.15f, arp = intArrayOf(0, 12))                 // 5 Sekunden-Tick (alle 5 s)
    )

    private companion object {
        const val SIDES = 6
        const val SECT = (2.0 * PI / SIDES).toFloat()
        const val TAU = (2.0 * PI).toFloat()
        const val COS30 = 0.8660254f
        const val MAXW = 128
        val STAGE_NAMES = arrayOf("SPIRAL", "VORTEX", "HYPNOSIS", "ILLUSION", "WHIRLPOOL", "TRANCE", "INFINITY", "BEYOND")
        val STAGE_TEXT = Array(40) { if (it < STAGE_NAMES.size) STAGE_NAMES[it] else "BEYOND " + (it - STAGE_NAMES.size + 2) }
    }

    // Paints & Pfade (vorab)
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeJoin = Paint.Join.ROUND; strokeCap = Paint.Cap.ROUND }
    private val vignette = Paint()
    private val slicePath = Path()
    private val spiralPath = Path()
    private val wallPath = Path()
    private val hexPath = Path()
    private val triPath = Path()
    private val hsv = FloatArray(3)
    private val sideCos = FloatArray(SIDES + 1)
    private val sideSin = FloatArray(SIDES + 1)

    // Wände
    private val wSide = IntArray(MAXW)
    private val wDist = FloatArray(MAXW)
    private val wThick = FloatArray(MAXW)
    private val wOn = BooleanArray(MAXW)

    // Geometrie
    private var cx = 0f; private var cy = 0f
    private var hexR = 0f; private var rP = 0f; private var spawnR = 0f

    // Zustand
    private var ang = 0f
    private var rot = 0f; private var rotSpeed = 0f; private var rotDir = 1f
    private var spiralRot = 0f
    private var flipTimer = 0f
    private var tail = 0f
    private var elapsed = 0f
    private var scoreAcc = 0f
    private var stage = 0
    private var beat = 0f
    private var flash = 0f
    private var bumpCool = 0f
    private var ringPhase = 0f
    private var lastPattern = -1
    private var dead = false
    private var hue = 0f
    // Drehknopf-Steuerung: Fingerweg → Drehwinkel (Positions- statt Geschwindigkeitssteuerung)
    private var dragId = -1
    private var lastX = 0f
    private var pending = 0f      // noch auszuführende Drehung (rad)

    init {
        for (i in 0..SIDES) { sideCos[i] = cos(i * SECT); sideSin[i] = sin(i * SECT) }
    }

    override fun reset() {
        val u = host.u
        cx = host.w * 0.5f; cy = host.h * 0.5f
        hexR = u * 0.075f; rP = u * 0.135f
        spawnR = u * 1.32f
        ang = SECT * 4.5f // unten mittig
        rot = 0f; rotDir = if (host.rnd.nextBoolean()) 1f else -1f; rotSpeed = 0.55f
        spiralRot = 0f; flipTimer = 4f + host.rnd.nextFloat() * 2f
        wOn.fill(false)
        tail = spawnR + u * 0.35f
        elapsed = 0f; scoreAcc = 0f; stage = 0; beat = 0f; flash = 0.6f; bumpCool = 0f
        ringPhase = 0f; lastPattern = -1; dead = false; hue = host.rnd.nextFloat() * 360f
        dragId = -1; pending = 0f

        // Hintergrund-Sektor (Dreieck bis weit außerhalb)
        val far = host.w * 1.2f
        slicePath.reset(); slicePath.moveTo(0f, 0f)
        slicePath.lineTo(far * sideCos[0], far * sideSin[0]); slicePath.lineTo(far * sideCos[1], far * sideSin[1]); slicePath.close()

        // Archimedische Doppelspirale
        spiralPath.reset()
        val k = u * 0.032f
        for (arm in 0..1) {
            val off = arm * PI.toFloat()
            var th = 0.3f
            spiralPath.moveTo(k * th * cos(th + off), k * th * sin(th + off))
            while (k * th < far) {
                th += 0.09f
                val r = k * th
                spiralPath.lineTo(r * cos(th + off), r * sin(th + off))
            }
        }

        vignette.shader = RadialGradient(cx, cy, host.w * 0.62f,
            intArrayOf(0x00000000, 0x22000000, 0xC0000000.toInt()), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        host.sfx(4)
    }

    private fun intens() = min(1f, elapsed / 85f)
    override fun intensity() = intens()

    private fun speed(): Float {
        val i = intens()
        return host.u * (0.50f + 0.72f * i + 0.004f * (elapsed - 85f).coerceAtLeast(0f))
    }
    private fun rowTime() = 0.62f - 0.24f * intens()

    private fun norm(a: Float): Float { var x = a % TAU; if (x < 0f) x += TAU; return x }
    private fun sideOf(a: Float): Int = (norm(a) / SECT).toInt().coerceIn(0, SIDES - 1)
    /** Umrechnung Kreisbahn → Sechseck-Metrik (Wände sind gerade Sechseckseiten). */
    private fun hexFactor(a: Float): Float {
        val phi = (norm(a) % SECT) - SECT * 0.5f
        return cos(phi) / COS30
    }

    private fun occupied(side: Int, lo: Float, hi: Float): Boolean {
        for (i in 0 until MAXW) if (wOn[i] && wSide[i] == side && wDist[i] < hi && wDist[i] + wThick[i] > lo) return true
        return false
    }

    private fun addWall(side: Int, d: Float, t: Float) {
        for (i in 0 until MAXW) if (!wOn[i]) {
            wOn[i] = true; wSide[i] = ((side % SIDES) + SIDES) % SIDES; wDist[i] = d; wThick[i] = t; return
        }
    }

    /** Ring aus Maske (Bit s = Seite s gefüllt), um o gedreht. */
    private fun addRow(mask: Int, o: Int, d: Float, t: Float) {
        for (s in 0 until SIDES) if ((mask shr s) and 1 == 1) addWall(s + o, d, t)
        if (d + t > tail) tail = d + t
    }

    private fun spawnPattern() {
        val r = host.rnd
        val v = speed()
        val row = v * rowTime()
        val t = host.u * 0.042f
        val o = r.nextInt(SIDES)
        val m = if (r.nextBoolean()) 1 else -1
        var d = spawnR
        val maxP = when { stage == 0 -> 2; stage == 1 -> 4; else -> 5 }
        var p = r.nextInt(maxP + 1)
        if (p == lastPattern && stage > 0) p = (p + 1) % (maxP + 1)
        lastPattern = p
        tail = 0f
        when (p) {
            0 -> addRow(0b111110, o, d, t) // eine Lücke
            1 -> { // Dreizack: drei Wände, drei Lücken
                addRow(0b010101, o, d, t)
                if (stage >= 2) addRow(0b101010, o, d + row * 1.1f, t)
            }
            2 -> { // zwei gegenüberliegende Lücken, dann eine
                addRow(0b110110, o, d, t)
                addRow(0b111110, o + 1 + r.nextInt(2) * 3, d + row * 1.3f, t)
            }
            3 -> { // Zickzack
                val n = 3 + min(4, stage)
                for (k in 0 until n) addRow(if (k % 2 == 0) 0b010101 else 0b101010, o, d + row * k, t)
            }
            4 -> { // Spirale: Lücke wandert um eine Seite pro Reihe
                val n = 6 + min(5, stage)
                for (k in 0 until n) addRow(0b001111, o + k * m, d + row * 0.72f * k, t * 1.25f)
            }
            else -> { // Regen: Einzellücken, die springen
                val n = 3 + min(3, stage / 2)
                var g = o
                for (k in 0 until n) {
                    addRow(0b111110, g, d, t)
                    g += if (r.nextBoolean()) 1 else -1
                    if (stage >= 4 && r.nextInt(3) == 0) g += m
                    d += row * 1.25f
                }
            }
        }
        // Abstand bis zum nächsten Muster
        tail += maxOf(row * 0.55f, v * (0.85f - 0.35f * intens()))
    }

    override fun update(dt: Float) {
        if (dead) return
        val u = host.u
        elapsed += dt
        val v = speed()
        val i = intens()

        // Takt / Puls
        val bpm = 152f + 36f * i
        beat += dt * bpm / 60f
        flash = (flash - dt * 1.6f).coerceAtLeast(0f)
        bumpCool -= dt
        hue = (hue + dt * (10f + 25f * i)) % 360f

        // Punkte: 1 pro 0,1 s
        scoreAcc += dt
        while (scoreAcc >= 0.1f) {
            scoreAcc -= 0.1f; host.addScore(1)
            if (host.score % 50 == 0) host.sfx(5)
        }

        // Stufen alle 10 s
        val st = (elapsed / 10f).toInt()
        if (st > stage) {
            stage = st
            rotDir = -rotDir
            flash = 1f
            host.sfx(0); host.shake(0.25f)
            host.popup(cx, cy - u * 0.24f, STAGE_TEXT[min(stage, STAGE_TEXT.size - 1)], theme.accent2)
            host.burst(cx, cy, theme.accent, 30)
        }

        // Feldrotation mit plötzlichen Richtungswechseln
        rotSpeed = 0.55f + 1.9f * i
        flipTimer -= dt
        if (flipTimer <= 0f) {
            flipTimer = 2.5f + host.rnd.nextFloat() * (4.5f - 2f * i)
            if (elapsed > 4f) { rotDir = -rotDir; host.sfx(2); flash = maxOf(flash, 0.25f) }
        }
        val wobble = 1f + 0.35f * sin(elapsed * 1.7f)
        rot += rotDir * rotSpeed * wobble * dt
        spiralRot -= rotDir * (1.2f + 2.5f * i) * dt
        ringPhase += v * dt * 0.6f

        // Wände bewegen
        tail -= v * dt
        for (k in 0 until MAXW) if (wOn[k]) {
            wDist[k] -= v * dt
            if (wDist[k] + wThick[k] < hexR * 0.9f) wOn[k] = false
        }
        if (tail < spawnR) spawnPattern()

        // Spieler
        val lo = rP - u * 0.004f
        val hi = rP + u * 0.032f
        if (pending != 0f) {
            // Dem Finger direkt folgen, aber höchstens 18 rad/s (damit keine Wand übersprungen wird)
            val maxStep = 18f * dt
            val step = pending.coerceIn(-maxStep, maxStep)
            val cur = sideOf(ang)
            val na = ang + step
            val ns = sideOf(na)
            val f = hexFactor(na)
            if (ns != cur && occupied(ns, lo * f, hi * f)) {
                ang = if (step > 0) (cur + 1) * SECT - 0.002f else cur * SECT + 0.002f
                pending = 0f   // an der Wand anliegen, nichts „aufstauen“
                if (bumpCool <= 0f) { host.sfx(3); bumpCool = 0.18f }
            } else { ang = norm(na); pending -= step }
        }
        val f = hexFactor(ang)
        if (occupied(sideOf(ang), lo * f, hi * f)) die()
    }

    private fun die() {
        dead = true
        val a = ang + rot
        val px = cx + cos(a) * rP; val py = cy + sin(a) * rP
        host.sfx(1); host.shake(1f)
        host.burst(px, py, theme.accent2, 48)
        host.burst(px, py, theme.accent, 32)
        host.gameOver()
    }

    private fun hsvColor(h: Float, s: Float, v: Float, alpha: Int = 255): Int {
        hsv[0] = ((h % 360f) + 360f) % 360f; hsv[1] = s; hsv[2] = v
        return Color.HSVToColor(alpha, hsv)
    }

    private fun hexOutline(path: Path, r: Float) {
        path.moveTo(r * sideCos[0], r * sideSin[0])
        for (s in 1 until SIDES) path.lineTo(r * sideCos[s], r * sideSin[s])
        path.close()
    }

    override fun render(c: Canvas) {
        val u = host.u
        val frac = beat - beat.toInt()
        val p = (1f - frac).let { it * it * it }
        val scale = 1f + 0.04f * p * (0.4f + intens())
        val h = hue

        val dark = hsvColor(h, 0.9f, 0.16f)
        val mid = hsvColor(h + 18f, 0.85f, 0.30f)
        val wall = hsvColor(h + 160f, 0.45f, 1f)
        val glow = hsvColor(h + 160f, 0.8f, 1f, 90)

        c.drawColor(dark)
        c.save()
        c.translate(cx, cy)
        c.scale(scale, scale)
        c.rotate(Math.toDegrees(rot.toDouble()).toFloat())

        // Op-Art-Sektoren
        fill.style = Paint.Style.FILL
        fill.color = mid
        for (s in 0 until SIDES step 2) {
            c.save(); c.rotate(s * 60f); c.drawPath(slicePath, fill); c.restore()
        }

        // Hypnotische Gegenspirale
        c.save()
        c.rotate(Math.toDegrees((spiralRot - rot).toDouble()).toFloat())
        stroke.strokeWidth = u * 0.022f
        stroke.color = hsvColor(h + 200f, 0.9f, 1f, 34)
        c.drawPath(spiralPath, stroke)
        c.restore()

        // Nach innen laufende Sechseck-Ringe (Tunnel)
        hexPath.reset()
        val span = spawnR
        val gap = u * 0.16f
        var k = 0
        while (k < 9) {
            var r = (k * gap - ringPhase) % span
            if (r < 0f) r += span
            r += hexR
            hexOutline(hexPath, r)
            k++
        }
        stroke.strokeWidth = u * 0.006f
        stroke.color = hsvColor(h + 40f, 0.6f, 1f, 40)
        c.drawPath(hexPath, stroke)

        // Wände
        wallPath.reset()
        for (i in 0 until MAXW) if (wOn[i]) {
            val s = wSide[i]
            val r0 = maxOf(wDist[i], hexR * 0.95f)
            val r1 = wDist[i] + wThick[i]
            if (r1 <= r0) continue
            wallPath.moveTo(r0 * sideCos[s], r0 * sideSin[s])
            wallPath.lineTo(r1 * sideCos[s], r1 * sideSin[s])
            wallPath.lineTo(r1 * sideCos[s + 1], r1 * sideSin[s + 1])
            wallPath.lineTo(r0 * sideCos[s + 1], r0 * sideSin[s + 1])
            wallPath.close()
        }
        stroke.strokeWidth = u * (0.014f + 0.012f * p)
        stroke.color = glow
        c.drawPath(wallPath, stroke)
        fill.color = wall
        c.drawPath(wallPath, fill)

        // Zentrum
        hexPath.reset()
        val hr = hexR * (1f + 0.18f * p)
        hexOutline(hexPath, hr)
        fill.color = dark
        c.drawPath(hexPath, fill)
        stroke.strokeWidth = u * 0.009f
        stroke.color = wall
        c.drawPath(hexPath, stroke)
        hexPath.reset()
        hexOutline(hexPath, hr * 0.45f * (1f + 0.3f * sin(elapsed * 6f)))
        fill.color = hsvColor(h + 300f, 0.7f, 1f, 160)
        c.drawPath(hexPath, fill)

        // Spieler-Dreieck
        val ca = cos(ang); val sa = sin(ang)
        val tip = rP + u * 0.034f
        val base = rP - u * 0.002f
        val hw = u * 0.021f
        triPath.reset()
        triPath.moveTo(ca * tip, sa * tip)
        triPath.lineTo(ca * base - sa * hw, sa * base + ca * hw)
        triPath.lineTo(ca * base + sa * hw, sa * base - ca * hw)
        triPath.close()
        stroke.strokeWidth = u * 0.012f
        stroke.color = hsvColor(h + 330f, 0.9f, 1f, 120)
        c.drawPath(triPath, stroke)
        fill.color = if (dead) theme.accent else Color.WHITE
        c.drawPath(triPath, fill)

        c.restore()

        // Vignette, Blitz, Todes-Tönung
        c.drawRect(0f, 0f, host.w, host.h, vignette)
        if (flash > 0f) {
            fill.color = Color.WHITE; fill.alpha = (flash * 90f).toInt().coerceIn(0, 255)
            c.drawRect(0f, 0f, host.w, host.h, fill)
            fill.alpha = 255
        }
        if (dead) {
            fill.color = 0x66FF0040
            c.drawRect(0f, 0f, host.w, host.h, fill)
        }
    }

    /** Eine halbe Umdrehung pro 0,22 Bildschirmbreiten Fingerweg; rechts ziehen = im Uhrzeigersinn. */
    private fun radPerPx() = PI.toFloat() / (host.w * 0.22f)

    override fun touchDown(id: Int, x: Float, y: Float) { if (dragId < 0) { dragId = id; lastX = x } }
    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != dragId) return
        pending = (pending + (x - lastX) * radPerPx()).coerceIn(-PI.toFloat(), PI.toFloat())
        lastX = x
    }
    override fun touchUp(id: Int, x: Float, y: Float) { if (id == dragId) { dragId = -1; pending = 0f } }
}
