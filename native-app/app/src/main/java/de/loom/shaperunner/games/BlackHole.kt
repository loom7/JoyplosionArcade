package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Black Hole – inspiriert von Hole.io (2018) / Agar.io (2015).
 * Ziehe ein kleines Schwarzes Loch durchs All, verschlucke Kleineres (wachsen, Punkte, Zeit),
 * meide Größeres (stößt ab, kostet Zeit). Zeit abgelaufen = Ende.
 */
class BlackHole : MiniGame() {
    override val info = GameInfo(
        10, "blackhole", "Black Hole", "Hole.io (2018) / Agar.io (2015)",
        "Ziehe das Schwarze Loch, verschlucke Kleineres und weiche Größerem aus.",
        "Drag the black hole, swallow smaller things and avoid bigger ones."
    )
    override val theme = Theme(
        0xFF06030E.toInt(), 0xCC160B2A.toInt(), 0xFFF3E9FF.toInt(), 0xFFFF9A2E.toInt(), 0xFF8A6CFF.toInt(),
        Typeface.create("sans-serif-condensed", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 84f, bpmMax = 122f, root = 52, scale = Scales.PHRYGIAN,
        progression = intArrayOf(0, 1, 0, 6, 0, 1, 5, 6),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.SINE,
        drums = Drums.HALF, bassStyle = BassStyle.ROOT8, swing = 0f, density = 0.45f,
        leadOctave = 1, echo = 0.45f, vibrato = 0.4f, seed = 23
    )
    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 700f, 140f, 0.16f, 0.22f),                                        // 0 kleines Schlucken
        SfxDef(Wave.TRI, 320f, 55f, 0.38f, 0.32f, vibrato = 0.5f),                          // 1 großes Schlucken
        SfxDef(Wave.NOISE, 500f, 70f, 0.32f, 0.33f, noise = 0.8f, crush = 0.5f),            // 2 Abprall / Treffer
        SfxDef(Wave.PULSE25, 330f, 330f, 0.55f, 0.25f, arp = intArrayOf(0, 1, 5, 7, 12, 13)), // 3 neue Stufe
        SfxDef(Wave.PULSE12, 880f, 880f, 0.14f, 0.18f, arp = intArrayOf(0, 7, 12)),         // 4 Combo
        SfxDef(Wave.PULSE50, 1250f, 1250f, 0.05f, 0.15f),                                   // 5 Zeit knapp
        SfxDef(Wave.SAW, 420f, 28f, 1.2f, 0.34f, noise = 0.2f, vibrato = 0.6f)              // 6 Kollaps
    )

    companion object {
        private const val N = 56
        private const val STARS = 150
        private const val DP = 48
        private const val GRACE = 1.6f
        private const val MAXT = 12f
        private val TIER_LIM = floatArrayOf(0.03f, 0.07f, 0.15f, 0.35f, 0.8f, 2.0f)
        private val TIER_UP = arrayOf("", "SATELLITES!", "ASTEROIDS!", "COMETS!", "MOONS!", "PLANETS!", "STARS!")
        private val FOOD = arrayOf("FOOD: DEBRIS", "FOOD: SATELLITES", "FOOD: ASTEROIDS", "FOOD: COMETS",
            "FOOD: MOONS", "FOOD: PLANETS", "FOOD: STARS")
        private val TIER_POINTS = intArrayOf(1, 2, 3, 5, 8, 12, 20)
        private val DEBRIS_COL = intArrayOf(0xFF8A8F9E.toInt(), 0xFF6F7585.toInt(), 0xFFA59A8C.toInt(), 0xFF7E8C99.toInt())
        private val ROCK_COL = intArrayOf(0xFF8B6A52.toInt(), 0xFF7A5C49.toInt(), 0xFF9C7B5E.toInt(), 0xFF6B5A50.toInt())
        private val MOON_COL = intArrayOf(0xFFC9C6D6.toInt(), 0xFFB8B0A0.toInt(), 0xFFD8D2E8.toInt(), 0xFFA8B4C0.toInt())
        private val PLANET_COL = intArrayOf(0xFF3FA7FF.toInt(), 0xFFE07A3F.toInt(), 0xFF5FD38F.toInt(), 0xFFD85FD0.toInt())
        private val STAR_COL = intArrayOf(0xFFFFF2B0.toInt(), 0xFFFFC870.toInt(), 0xFFB8D8FF.toInt(), 0xFFFF8F6A.toInt())
        private const val RAD2DEG = (180.0 / PI).toFloat()
    }

    // ---------- Objekte ----------
    private val ox = FloatArray(N); private val oy = FloatArray(N)
    private val ovx = FloatArray(N); private val ovy = FloatArray(N)
    private val orr = FloatArray(N); private val orot = FloatArray(N); private val orv = FloatArray(N)
    private val otype = IntArray(N); private val ovar = IntArray(N)
    private val oalive = BooleanArray(N)
    private val oeat = FloatArray(N); private val oang = FloatArray(N); private val odist = FloatArray(N)

    // ---------- Sterne / Scheibe ----------
    private val sx = FloatArray(STARS); private val sy = FloatArray(STARS)
    private val ss = FloatArray(STARS); private val sp = FloatArray(STARS); private val sl = FloatArray(STARS)
    private val dpa = FloatArray(DP); private val dpr = FloatArray(DP); private val dps = FloatArray(DP)
    private val dpc = IntArray(DP)
    private val nebX = FloatArray(3); private val nebY = FloatArray(3); private val nebR = FloatArray(3)

    // ---------- Zustand ----------
    private var hx = 0f; private var hy = 0f; private var pr = 0f
    private var tx = 0f; private var ty = 0f; private var offX = 0f; private var offY = 0f
    private var activeId = -1
    private var kvx = 0f; private var kvy = 0f
    private var zoomAcc = 1f
    private var timeLeft = 0f
    private var invuln = 0f; private var hitFlash = 0f; private var eatPulse = 0f
    private var dying = false; private var dieT = 0f; private var over = false
    private var combo = 0; private var comboT = 0f
    private var holeTier = 0; private var diff = 0f
    private var tickT = 0f; private var spawnT = 0f

    // ---------- Zeichenwerkzeuge ----------
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val bgPaint = Paint()
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { typeface = theme.font }
    private val blackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK }
    private val photonPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0xFFFFF4DC.toInt() }
    private val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val diskPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val dangerPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; color = 0xFFFF3B4A.toInt() }
    private val glowWarm = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(0f, 0f, 1f, intArrayOf(0xCCFFE6A0.toInt(), 0x55FF9A2E, 0x00FF6A00), floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
    }
    private val glowCyan = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(0f, 0f, 1f, intArrayOf(0xAAD8FBFF.toInt(), 0x4463D6FF, 0x0063D6FF), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
    }
    private val lensGlow = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(0f, 0f, 1f, intArrayOf(0x00000000, 0x558A6CFF, 0x22FF7A1F, 0x00000000),
            floatArrayOf(0.12f, 0.3f, 0.55f, 1f), Shader.TileMode.CLAMP)
    }
    private val shadePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        shader = RadialGradient(-0.4f, -0.4f, 1.7f, intArrayOf(0x22FFFFFF, 0x00000000, 0xAA000010.toInt()),
            floatArrayOf(0f, 0.4f, 1f), Shader.TileMode.CLAMP)
    }
    private val nebPaint = arrayOf(
        Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = RadialGradient(0f, 0f, 1f, 0x335A2A9E, 0x005A2A9E, Shader.TileMode.CLAMP) },
        Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = RadialGradient(0f, 0f, 1f, 0x2A1E5AA8, 0x001E5AA8, Shader.TileMode.CLAMP) },
        Paint(Paint.ANTI_ALIAS_FLAG).apply { shader = RadialGradient(0f, 0f, 1f, 0x26A8236E, 0x00A8236E, Shader.TileMode.CLAMP) }
    )
    private val rockPath = arrayOf(Path(), Path(), Path())
    private val plateRect = RectF()
    private val tailPath = Path()
    private val unitCircle = Path().apply { addCircle(0f, 0f, 1f, Path.Direction.CW) }
    private val oval = RectF()
    private val ringOval = RectF(-1.8f, -0.42f, 1.8f, 0.42f)

    init {
        val r = kotlin.random.Random(7)
        val pts = intArrayOf(7, 9, 12)
        for (k in 0 until 3) {
            val n = pts[k]; val p = rockPath[k]
            for (j in 0 until n) {
                val a = (j.toFloat() / n) * 2f * PI.toFloat()
                val rad = 0.72f + r.nextFloat() * 0.28f
                val x = cos(a) * rad; val y = sin(a) * rad
                if (j == 0) p.moveTo(x, y) else p.lineTo(x, y)
            }
            p.close()
        }
        tailPath.moveTo(0f, -0.8f); tailPath.lineTo(-4.8f, 0f); tailPath.lineTo(0f, 0.8f); tailPath.close()
    }

    private fun tierOf(trueR: Float): Int {
        var t = 0
        while (t < TIER_LIM.size && trueR >= TIER_LIM[t]) t++
        return t
    }

    private fun fieldW() = host.w

    // =====================================================================
    override fun reset() {
        val u = host.u; val w = host.w; val h = host.h; val rnd = host.rnd
        hx = w * 0.5f; hy = h * 0.58f; tx = hx; ty = hy; offX = 0f; offY = 0f; activeId = -1
        pr = 0.035f * u; zoomAcc = 1f
        kvx = 0f; kvy = 0f
        timeLeft = 10f; invuln = 0f; hitFlash = 0f; eatPulse = 0f
        dying = false; dieT = 0f; over = false
        combo = 0; comboT = 0f; holeTier = 0; diff = 0f; tickT = 0f; spawnT = 0.5f
        oalive.fill(false)

        bgPaint.shader = LinearGradient(0f, 0f, 0f, h, intArrayOf(0xFF0A0520.toInt(), 0xFF05030C.toInt(), 0xFF0B0418.toInt()),
            floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        val dash = u * 0.02f
        ringPaint.pathEffect = DashPathEffect(floatArrayOf(dash, dash * 0.8f), 0f)
        dangerPaint.pathEffect = DashPathEffect(floatArrayOf(dash * 0.7f, dash * 0.45f), 0f)
        dangerPaint.strokeWidth = u * 0.007f
        ringPaint.strokeWidth = u * 0.004f
        textPaint.textSize = u * 0.034f

        for (i in 0 until STARS) {
            sx[i] = rnd.nextFloat() * w; sy[i] = rnd.nextFloat() * h
            sl[i] = 0.2f + rnd.nextFloat() * 0.8f
            ss[i] = u * (0.0018f + sl[i] * 0.0035f)
            sp[i] = rnd.nextFloat() * 6.28f
        }
        for (k in 0 until DP) {
            dpa[k] = rnd.nextFloat() * 6.28f
            dpr[k] = 1.3f + rnd.nextFloat() * 1.15f
            dps[k] = 3.2f / dpr[k]
            dpc[k] = if (rnd.nextFloat() < 0.5f) 0xFFFFE2A0.toInt() else if (rnd.nextFloat() < 0.5f) 0xFFFF8A3A.toInt() else 0xFFFFFFFF.toInt()
        }
        for (k in 0 until 3) {
            nebX[k] = w * (0.15f + 0.35f * k) + rnd.nextFloat() * w * 0.1f
            nebY[k] = h * (0.3f + rnd.nextFloat() * 0.5f)
            nebR[k] = u * (0.5f + rnd.nextFloat() * 0.35f)
        }
        for (k in 0 until 12) spawnObj(true)
    }

    private fun spawnObj(initial: Boolean) {
        var idx = -1
        for (i in 0 until N) if (!oalive[i]) { idx = i; break }
        if (idx < 0) return
        val u = host.u; val w = host.w; val h = host.h; val rnd = host.rnd
        val fw = fieldW()
        val danger = !initial && host.time > GRACE + 1f && rnd.nextFloat() < 0.16f + 0.24f * diff
        val ratio = if (danger) 1.12f + rnd.nextFloat() * 1.5f else 0.2f + rnd.nextFloat() * 0.64f
        val r = max(u * 0.008f, pr * ratio)
        var x: Float; var y: Float; var vx: Float; var vy: Float
        if (initial) {
            var tries = 0
            do {
                x = u * 0.08f + rnd.nextFloat() * (fw - u * 0.16f)
                y = h * 0.16f + rnd.nextFloat() * (h * 0.8f)
                tries++
            } while (tries < 10 && (x - hx) * (x - hx) + (y - hy) * (y - hy) < (u * 0.25f) * (u * 0.25f))
            val a = rnd.nextFloat() * 6.28f
            val sp = u * (0.015f + rnd.nextFloat() * 0.03f)
            vx = cos(a) * sp; vy = sin(a) * sp
        } else {
            when (rnd.nextInt(4)) {
                0 -> { x = -r; y = h * 0.14f + rnd.nextFloat() * h * 0.84f }
                1 -> { x = w + r; y = h * 0.14f + rnd.nextFloat() * h * 0.84f }
                2 -> { x = rnd.nextFloat() * fw; y = -r }
                else -> { x = rnd.nextFloat() * fw; y = h + r }
            }
            val ax = fw * (0.15f + 0.7f * rnd.nextFloat())
            val ay = h * (0.25f + 0.65f * rnd.nextFloat())
            var dx = ax - x; var dy = ay - y
            val d = sqrt(dx * dx + dy * dy).coerceAtLeast(1f)
            dx /= d; dy /= d
            val sp = u * (0.06f + rnd.nextFloat() * 0.1f) * (1f + 0.7f * diff) * (if (danger) 0.7f else 1f)
            vx = dx * sp; vy = dy * sp
        }
        ox[idx] = x; oy[idx] = y; ovx[idx] = vx; ovy[idx] = vy; orr[idx] = r
        val type = tierOf(r / zoomAcc / u)
        otype[idx] = type
        ovar[idx] = rnd.nextInt(4)
        if (type == 3) { orot[idx] = atan2(vy, vx); orv[idx] = 0f }
        else { orot[idx] = rnd.nextFloat() * 6.28f; orv[idx] = (rnd.nextFloat() - 0.5f) * 2.4f / (1f + ratio) }
        oeat[idx] = -1f
        oalive[idx] = true
    }

    private fun applyZoom(f: Float) {
        pr *= f; zoomAcc *= f
        for (i in 0 until N) if (oalive[i]) {
            ox[i] = hx + (ox[i] - hx) * f; oy[i] = hy + (oy[i] - hy) * f
            orr[i] *= f; ovx[i] *= f; ovy[i] *= f; odist[i] *= f
        }
    }

    // =====================================================================
    override fun update(dt: Float) {
        if (over) return
        val u = host.u; val w = host.w; val h = host.h; val t = host.time
        diff = (t / 100f).coerceIn(0f, 1f)
        for (k in 0 until DP) dpa[k] += dt * dps[k] * (if (dying) 3f else 1f)
        for (i in 0 until STARS) {
            sx[i] -= u * 0.012f * sl[i] * dt
            if (sx[i] < 0f) sx[i] += w
        }

        if (dying) {
            dieT += dt
            pr *= max(0f, 1f - 1.6f * dt)
            moveObjects(dt, false)
            if (dieT >= 1.1f) { over = true; host.gameOver() }
            return
        }

        // Zeit
        if (t > GRACE) timeLeft -= dt * (1f + 0.9f * diff)
        comboT -= dt; if (comboT <= 0f) combo = 0
        invuln -= dt
        hitFlash = max(0f, hitFlash - dt * 2.5f)
        eatPulse = max(0f, eatPulse - dt * 3f)
        if (timeLeft < 3f && timeLeft > 0f) {
            tickT -= dt
            if (tickT <= 0f) { tickT = if (timeLeft < 1.5f) 0.25f else 0.5f; host.sfx(5) }
        }
        if (timeLeft <= 0f) {
            timeLeft = 0f; dying = true; dieT = 0f
            host.sfx(6); host.shake(0.7f); host.burst(hx, hy, theme.accent2, 40); host.burst(hx, hy, theme.accent, 24)
            return
        }

        // Loch bewegen (folgt dem Finger relativ)
        val k = min(1f, 14f * dt)
        hx += (tx - hx) * k + kvx * dt
        hy += (ty - hy) * k + kvy * dt
        val damp = max(0f, 1f - 4f * dt)
        kvx *= damp; kvy *= damp
        clampHole()

        // Zoom heraus, sobald das Loch zu groß wird
        val target = 0.07f * u
        if (pr > target) applyZoom(1f - (1f - target / pr) * min(1f, 1.8f * dt))

        moveObjects(dt, true)

        // Nachschub
        spawnT -= dt
        var cnt = 0
        for (i in 0 until N) if (oalive[i] && oeat[i] < 0f) cnt++
        if (spawnT <= 0f && cnt < 14 + (10 * diff).toInt()) { spawnT = 0.22f; spawnObj(false) }
    }

    private fun clampHole() {
        val h = host.h
        val minX = pr; val maxX = fieldW() - pr
        val minY = h * 0.13f + pr; val maxY = h - pr
        if (hx < minX) { hx = minX; kvx = max(kvx, 0f) }
        if (hx > maxX) { hx = maxX; kvx = min(kvx, 0f) }
        if (hy < minY) { hy = minY; kvy = max(kvy, 0f) }
        if (hy > maxY) { hy = maxY; kvy = min(kvy, 0f) }
        tx = tx.coerceIn(minX, maxX); ty = ty.coerceIn(minY, maxY)
    }

    private fun moveObjects(dt: Float, interact: Boolean) {
        val u = host.u; val w = host.w; val h = host.h
        for (i in 0 until N) {
            if (!oalive[i]) continue
            if (oeat[i] >= 0f) {
                val e = min(1f, oeat[i] + dt / 0.4f)
                oeat[i] = e
                oang[i] += dt * (6f + 14f * e)
                val cd = odist[i] * (1f - e).pow(1.4f)
                ox[i] = hx + cos(oang[i]) * cd; oy[i] = hy + sin(oang[i]) * cd
                if (e >= 1f) oalive[i] = false
                continue
            }
            ox[i] += ovx[i] * dt; oy[i] += ovy[i] * dt; orot[i] += orv[i] * dt
            val r = orr[i]
            val m = r + u * 0.4f
            if (ox[i] < -m || ox[i] > w + m || oy[i] < -m || oy[i] > h + m) { oalive[i] = false; continue }
            if (!interact) continue
            val dx = hx - ox[i]; val dy = hy - oy[i]
            val d = sqrt(dx * dx + dy * dy).coerceAtLeast(0.001f)
            if (r < pr * 0.9f) {
                val range = pr * 3.4f + r
                if (d < range) {
                    val pull = pr * 7f * (1f - d / range)
                    ovx[i] += (dx / d * pull - dy / d * pull * 0.35f) * dt
                    ovy[i] += (dy / d * pull + dx / d * pull * 0.35f) * dt
                }
                if (d < pr + r * 0.15f) startEat(i, d)
            } else {
                val minD = pr + r * 0.82f
                if (d < minD) {
                    val nx = dx / d; val ny = dy / d
                    val nhx = ox[i] + nx * minD; val nhy = oy[i] + ny * minD
                    val ddx = nhx - hx; val ddy = nhy - hy
                    hx = nhx; hy = nhy; tx += ddx; ty += ddy; offX += ddx; offY += ddy
                    clampHole()
                    if (invuln <= 0f) {
                        invuln = 0.9f; hitFlash = 1f
                        timeLeft -= 2f; combo = 0
                        kvx = nx * u * 1.4f; kvy = ny * u * 1.4f
                        ovx[i] -= nx * u * 0.08f; ovy[i] -= ny * u * 0.08f
                        host.shake(0.45f); host.sfx(2)
                        host.burst(ox[i] + nx * r, oy[i] + ny * r, 0xFFFF5A3C.toInt(), 14)
                        host.popup(hx, hy - pr * 1.8f, "-2s", 0xFFFF4A5A.toInt())
                    }
                }
            }
        }
    }

    private fun startEat(i: Int, d: Float) {
        val u = host.u
        val r = orr[i]
        val ratio = r / pr
        oeat[i] = 0f
        oang[i] = atan2(oy[i] - hy, ox[i] - hx)
        odist[i] = d
        pr = sqrt(pr * pr + 0.28f * r * r)
        timeLeft = min(MAXT, timeLeft + 0.3f + 0.75f * ratio)
        combo++; comboT = 1.2f
        val mult = min(4, 1 + combo / 4)
        val pts = max(1, (TIER_POINTS[otype[i]] * (0.5f + ratio) + 0.5f).toInt()) * mult
        host.addScore(pts)
        val col = objColor(i)
        host.popup(ox[i], oy[i] - r, "+$pts", col)
        host.sfx(if (ratio > 0.6f) 1 else 0)
        host.burst(ox[i], oy[i], col, 8)
        eatPulse = 1f
        if (combo >= 5 && combo % 5 == 0) {
            host.sfx(4)
            host.popup(hx, hy - pr * 2.2f, "COMBO x$mult", theme.accent2)
        }
        val nt = tierOf(pr / zoomAcc / u * 0.55f)
        if (nt > holeTier) {
            holeTier = nt
            host.sfx(3); host.shake(0.2f)
            host.popup(hx, hy - pr * 2.8f, TIER_UP[nt], theme.accent)
            host.burst(hx, hy, theme.accent, 30)
        }
    }

    private fun objColor(i: Int): Int = when (otype[i]) {
        0 -> DEBRIS_COL[ovar[i]]
        1 -> 0xFFE0B040.toInt()
        2 -> ROCK_COL[ovar[i]]
        3 -> 0xFF9CEBFF.toInt()
        4 -> MOON_COL[ovar[i]]
        5 -> PLANET_COL[ovar[i]]
        else -> STAR_COL[ovar[i]]
    }

    // =====================================================================
    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h; val t = host.time
        c.drawRect(0f, 0f, w, h, bgPaint)
        for (k in 0 until 3) {
            c.save(); c.translate(nebX[k] + sin(t * 0.05f + k) * u * 0.05f, nebY[k]); c.scale(nebR[k] * 1.6f, nebR[k])
            c.drawCircle(0f, 0f, 1f, nebPaint[k]); c.restore()
        }
        // Sterne mit Gravitationslinsen-Verschiebung
        val lensR = pr * 5f
        fill.style = Paint.Style.FILL
        for (i in 0 until STARS) {
            var x = sx[i]; var y = sy[i]
            val dx = x - hx; val dy = y - hy
            val d2 = dx * dx + dy * dy
            if (d2 < lensR * lensR) {
                val d = sqrt(d2).coerceAtLeast(1f)
                val push = min(pr * pr * 1.6f / d, pr * 1.4f)
                x += dx / d * push; y += dy / d * push
            }
            val tw = 0.55f + 0.45f * sin(t * (1.5f + sl[i] * 2f) + sp[i])
            fill.color = Color.argb((90 + 160 * tw * sl[i]).toInt().coerceIn(0, 255), 235, 225, 255)
            c.drawCircle(x, y, ss[i], fill)
        }

        // Objekte (nicht im Verschlucken)
        for (i in 0 until N) if (oalive[i] && oeat[i] < 0f) {
            drawObj(c, i)
            if (orr[i] >= pr * 0.9f && !dying) {
                val pulse = 0.5f + 0.5f * sin(t * 7f + i)
                dangerPaint.alpha = (120 + 110 * pulse).toInt()
                c.save(); c.translate(ox[i], oy[i]); c.rotate(t * 40f)
                c.drawCircle(0f, 0f, orr[i] * 1.18f + u * 0.006f * pulse, dangerPaint)
                c.restore()
            }
        }

        drawHoleBack(c, t)
        for (i in 0 until N) if (oalive[i] && oeat[i] >= 0f) drawObj(c, i)
        drawHoleFront(c, t)
        drawUi(c, t)
    }

    private fun drawObj(c: Canvas, i: Int) {
        val r = orr[i]; val x = ox[i]; val y = oy[i]
        c.save()
        c.translate(x, y)
        val e = oeat[i]
        if (e >= 0f) {
            val ang = atan2(hy - y, hx - x) * RAD2DEG
            c.rotate(ang)
            val s = 1f - 0.75f * e
            c.scale(s * (1f + 2.2f * e), s / (1f + 1.2f * e))
            c.rotate(-ang)
        }
        c.rotate(orot[i] * RAD2DEG)
        c.scale(r, r)
        val v = ovar[i]
        fill.style = Paint.Style.FILL
        when (otype[i]) {
            0 -> { // Weltraumschrott
                if (v < 2) {
                    fill.color = DEBRIS_COL[v]; c.drawPath(rockPath[v], fill)
                    fill.color = 0x44FFFFFF; c.save(); c.translate(-0.2f, -0.2f); c.scale(0.45f, 0.45f); c.drawPath(rockPath[v], fill); c.restore()
                } else {
                    fill.color = DEBRIS_COL[v]
                    c.drawRect(-0.9f, -0.45f, 0.9f, 0.45f, fill)
                    stroke.color = 0xFF3C4250.toInt(); stroke.strokeWidth = 0.1f
                    c.drawLine(-0.6f, -0.45f, -0.6f, 0.45f, stroke); c.drawLine(0.2f, -0.45f, 0.2f, 0.45f, stroke)
                    fill.color = 0xFFFF6A3C.toInt(); c.drawCircle(0.6f, 0f, 0.14f, fill)
                }
            }
            1 -> { // Satellit
                fill.color = 0xFF2D5BD8.toInt()
                c.drawRect(-1f, -0.3f, -0.42f, 0.3f, fill); c.drawRect(0.42f, -0.3f, 1f, 0.3f, fill)
                stroke.color = 0xFF8FB4FF.toInt(); stroke.strokeWidth = 0.05f
                c.drawLine(-0.71f, -0.3f, -0.71f, 0.3f, stroke); c.drawLine(0.71f, -0.3f, 0.71f, 0.3f, stroke)
                c.drawLine(-1f, 0f, -0.42f, 0f, stroke); c.drawLine(0.42f, 0f, 1f, 0f, stroke)
                stroke.color = 0xFFB0B4C0.toInt(); stroke.strokeWidth = 0.08f
                c.drawLine(-0.42f, 0f, 0.42f, 0f, stroke)
                c.drawLine(0f, -0.34f, 0f, -0.72f, stroke)
                fill.color = 0xFFE0B040.toInt(); c.drawRoundRect(-0.34f, -0.34f, 0.34f, 0.34f, 0.1f, 0.1f, fill)
                fill.color = 0xFFFFE08A.toInt(); c.drawRect(-0.34f, -0.34f, 0.34f, -0.18f, fill)
                fill.color = if (((host.time * 3f).toInt() + i) % 2 == 0) 0xFFFF3B4A.toInt() else 0xFF5A1018.toInt()
                c.drawCircle(0f, -0.75f, 0.1f, fill)
            }
            2 -> { // Asteroid
                fill.color = ROCK_COL[v]; c.drawPath(rockPath[2], fill)
                fill.color = 0x55200E04
                c.drawCircle(0.3f, -0.2f, 0.22f, fill); c.drawCircle(-0.35f, 0.25f, 0.16f, fill); c.drawCircle(0.1f, 0.45f, 0.12f, fill)
                c.drawPath(rockPath[2], shadePaint)
            }
            3 -> { // Komet (Kopf in Flugrichtung)
                fill.color = 0x3363D6FF; c.drawPath(tailPath, fill)
                c.save(); c.scale(0.7f, 0.55f); fill.color = 0x5590E6FF; c.drawPath(tailPath, fill); c.restore()
                c.save(); c.scale(1.9f, 1.9f); c.drawCircle(0f, 0f, 1f, glowCyan); c.restore()
                fill.color = 0xFFCFF6FF.toInt(); c.drawCircle(0f, 0f, 0.75f, fill)
                fill.color = 0xFF7FA8C0.toInt(); c.save(); c.scale(0.45f, 0.45f); c.drawPath(rockPath[1], fill); c.restore()
            }
            4 -> { // Mond
                fill.color = MOON_COL[v]; c.drawCircle(0f, 0f, 1f, fill)
                fill.color = 0x33000000
                c.drawCircle(-0.35f, -0.3f, 0.24f, fill); c.drawCircle(0.4f, 0.1f, 0.18f, fill)
                c.drawCircle(-0.05f, 0.5f, 0.14f, fill); c.drawCircle(0.25f, -0.55f, 0.1f, fill)
                c.drawCircle(0f, 0f, 1f, shadePaint)
            }
            5 -> { // Planet
                val ringed = v % 2 == 1
                if (ringed) {
                    stroke.color = 0x99E8D8B0.toInt(); stroke.strokeWidth = 0.14f
                    c.drawArc(ringOval, 180f, 180f, false, stroke)
                }
                c.save(); c.clipPath(unitCircle)
                fill.color = PLANET_COL[v]; c.drawCircle(0f, 0f, 1f, fill)
                fill.color = 0x33FFFFFF; c.drawRect(-1f, -0.55f, 1f, -0.35f, fill); c.drawRect(-1f, 0.3f, 1f, 0.42f, fill)
                fill.color = 0x2A000000; c.drawRect(-1f, -0.1f, 1f, 0.12f, fill); c.drawRect(-1f, 0.6f, 1f, 0.75f, fill)
                c.restore()
                c.drawCircle(0f, 0f, 1f, shadePaint)
                if (ringed) {
                    stroke.color = 0xCCF2E4C0.toInt(); stroke.strokeWidth = 0.14f
                    c.drawArc(ringOval, 0f, 180f, false, stroke)
                }
            }
            else -> { // Stern
                c.save(); c.scale(2.6f, 2.6f); c.drawCircle(0f, 0f, 1f, glowWarm); c.restore()
                stroke.color = STAR_COL[v]; stroke.alpha = 150; stroke.strokeWidth = 0.1f
                c.drawLine(-2.3f, 0f, 2.3f, 0f, stroke); c.drawLine(0f, -2.3f, 0f, 2.3f, stroke)
                fill.color = STAR_COL[v]; c.drawCircle(0f, 0f, 1f, fill)
                fill.color = 0xDDFFFFFF.toInt(); c.drawCircle(0f, 0f, 0.6f, fill)
            }
        }
        c.restore()
    }

    private fun diskArcs(c: Canvas, R: Float, start: Float, a: Float) {
        val boost = 1f + 0.6f * eatPulse
        for (j in 0 until 4) {
            val rr: Float; val sw: Float; val col: Int; val al: Float
            when (j) {
                0 -> { rr = 2.35f; sw = 0.5f; col = 0xFF3D2E; al = 0.33f }
                1 -> { rr = 1.95f; sw = 0.42f; col = 0xFF7A1F; al = 0.6f }
                2 -> { rr = 1.6f; sw = 0.3f; col = 0xFFB347; al = 0.8f }
                else -> { rr = 1.3f; sw = 0.2f; col = 0xFFF1C4; al = 1f }
            }
            diskPaint.color = (min(255, (255 * al * boost * a).toInt()) shl 24) or col
            diskPaint.strokeWidth = sw * R
            oval.set(-R * rr, -R * rr, R * rr, R * rr)
            c.drawArc(oval, start, 180f, false, diskPaint)
        }
    }

    private fun diskParticles(c: Canvas, R: Float, front: Boolean, a: Float) {
        for (k in 0 until DP) {
            val s = sin(dpa[k])
            if ((s > 0f) != front) continue
            fill.color = dpc[k]; fill.alpha = (220 * a).toInt()
            c.drawCircle(cos(dpa[k]) * dpr[k] * R, s * dpr[k] * R, R * 0.06f, fill)
        }
    }

    private fun holeAlpha(): Float = if (dying) max(0f, 1f - dieT / 1.1f) else 1f

    private fun drawHoleBack(c: Canvas, t: Float) {
        val R = pr; val a = holeAlpha()
        c.save(); c.translate(hx, hy)
        c.save(); c.scale(R * 5.5f, R * 5.5f); c.drawCircle(0f, 0f, 1f, lensGlow); c.restore()
        // Gravitationslinsen-Ringe
        c.save(); c.rotate(t * 25f)
        ringPaint.color = 0x667FE8FF; ringPaint.alpha = (110 * a).toInt(); c.drawCircle(0f, 0f, R * 1.9f, ringPaint)
        c.rotate(-t * 55f)
        ringPaint.color = 0x558A6CFF; ringPaint.alpha = (85 * a).toInt(); c.drawCircle(0f, 0f, R * 2.7f, ringPaint)
        c.rotate(t * 18f)
        ringPaint.color = 0x33FF9A2E; ringPaint.alpha = (55 * a).toInt(); c.drawCircle(0f, 0f, R * 3.6f, ringPaint)
        c.restore()
        // hintere Scheibe
        fill.style = Paint.Style.FILL
        c.save(); c.rotate(-14f); c.scale(1f, 0.3f)
        diskArcs(c, R, 180f, a)
        diskParticles(c, R, false, a)
        c.restore()
        c.restore()
    }

    private fun drawHoleFront(c: Canvas, t: Float) {
        val R = pr; val a = holeAlpha()
        c.save(); c.translate(hx, hy)
        // gelinstes Licht der Scheibe rund um den Horizont
        haloPaint.strokeWidth = R * 0.22f
        haloPaint.color = 0xFFFF9A2E.toInt(); haloPaint.alpha = (150 * a * (0.8f + 0.2f * sin(t * 3f))).toInt()
        c.drawCircle(0f, 0f, R * 1.2f, haloPaint)
        c.drawCircle(0f, 0f, R, blackPaint)
        photonPaint.strokeWidth = R * 0.07f; photonPaint.alpha = (255 * a).toInt()
        c.drawCircle(0f, 0f, R * 1.03f, photonPaint)
        fill.style = Paint.Style.FILL
        c.save(); c.rotate(-14f); c.scale(1f, 0.3f)
        diskArcs(c, R, 0f, a)
        diskParticles(c, R, true, a)
        c.restore()
        if (hitFlash > 0f) {
            haloPaint.color = 0xFFFF3B4A.toInt(); haloPaint.alpha = (220 * hitFlash).toInt()
            haloPaint.strokeWidth = R * 0.15f
            c.drawCircle(0f, 0f, R * (1.4f + (1f - hitFlash) * 1.2f), haloPaint)
        }
        c.restore()
    }

    private fun drawUi(c: Canvas, t: Float) {
        val u = host.u; val h = host.h; val w = host.w
        val x0 = u * 0.05f; val bw = w * 0.32f; val bh = u * 0.022f
        val y0 = h - u * 0.05f
        fill.style = Paint.Style.FILL
        fill.color = 0x99160B2A.toInt()
        c.drawRoundRect(x0 - u * 0.006f, y0 - u * 0.006f, x0 + bw + u * 0.006f, y0 + bh + u * 0.006f, u * 0.014f, u * 0.014f, fill)
        val frac = (timeLeft / MAXT).coerceIn(0f, 1f)
        var col = if (frac > 0.5f) 0xFF4FE3FF.toInt() else if (frac > 0.25f) 0xFFFF9A2E.toInt() else 0xFFFF3B4A.toInt()
        if (frac <= 0.25f && sin(t * 18f) > 0f) col = 0xFFFFE0E0.toInt()
        fill.color = col
        c.drawRoundRect(x0, y0, x0 + bw * frac, y0 + bh, u * 0.01f, u * 0.01f, fill)
        textPaint.color = 0xCCF3E9FF.toInt()
        textPaint.textAlign = Paint.Align.LEFT
        c.drawText("TIME", x0, y0 - u * 0.016f, textPaint)
        textPaint.color = theme.accent
        c.drawText(FOOD[holeTier], x0 + bw + u * 0.04f, y0 + bh, textPaint)
    }

    // =====================================================================
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (activeId != -1) return
        activeId = id
        offX = hx - x; offY = hy - y
        tx = hx; ty = hy
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != activeId) return
        tx = x + offX; ty = y + offY
        if (pr > 0f) clampTarget()
    }

    private fun clampTarget() {
        val h = host.h
        tx = tx.coerceIn(pr, fieldW() - pr); ty = ty.coerceIn(h * 0.13f + pr, h - pr)
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id == activeId) activeId = -1
    }

    override fun intensity(): Float = (0.55f * diff + 0.45f * holeTier / 6f).coerceIn(0f, 1f)
}
