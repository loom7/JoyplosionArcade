package de.loom.shaperunner.games

import android.graphics.Canvas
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
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/**
 * Planets – One-Tap-Orbit-Hüpfen. Der Astronaut kreist um einen Planeten, ein Tipp schleudert ihn
 * tangential ab; erreicht er das Schwerefeld des nächsten Planeten, schwenkt er dort ein.
 * Verweilt er zu lange, zerfällt der Orbit und er stürzt ab. Verfehlt er alles, treibt er ins All.
 */
class PlanetHop : MiniGame() {

    override val info = GameInfo(
        9, "planets", "Planets", "Lunar Lander (1979) / One-Tap Orbit Hoppers (2015)",
        "Tippe, um dich abzustoßen, und fliege in den Orbit des nächsten Planeten.",
        "Tap to launch and fly into the orbit of the next planet."
    )
    override val theme = Theme(
        0xFF0B0B2A.toInt(), 0xCC1C1A4A.toInt(), 0xFFF3F0FF.toInt(),
        0xFFFFC857.toInt(), 0xFF7DF9FF.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 100f, bpmMax = 138f, root = 62, scale = Scales.LYDIAN,
        progression = intArrayOf(0, 1, 0, 1, 5, 1, 4, 4),
        leadWave = Wave.TRI, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.HALF, bassStyle = BassStyle.ARP, swing = 0f, density = 0.45f,
        leadOctave = 1, echo = 0.42f, vibrato = 0.5f, seed = 23
    )
    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 300f, 900f, 0.18f, 0.25f),                                         // 0 Absprung
        SfxDef(Wave.PULSE25, 660f, 660f, 0.22f, 0.22f, arp = intArrayOf(0, 4, 7, 11)),       // 1 Orbit erreicht
        SfxDef(Wave.SINE, 880f, 880f, 0.32f, 0.28f, arp = intArrayOf(0, 4, 7, 12, 18)),      // 2 Perfekt
        SfxDef(Wave.PULSE12, 1320f, 1320f, 0.13f, 0.2f, arp = intArrayOf(0, 7, 12)),         // 3 Stern
        SfxDef(Wave.TRI, 440f, 330f, 0.28f, 0.22f, vibrato = 0.6f),                          // 4 Orbit-Warnung
        SfxDef(Wave.NOISE, 1200f, 80f, 0.5f, 0.35f, noise = 1f, crush = 0.4f),               // 5 Absturz
        SfxDef(Wave.SINE, 600f, 90f, 1.0f, 0.28f, vibrato = 0.5f)                            // 6 ins All getrieben
    )

    // ---------------------------------------------------------------- Zustände
    private companion object {
        const val ORBIT = 0; const val FLY = 1; const val DEAD = 2
        const val MAXP = 10; const val MAXS = 8; const val NSTARS = 150; const val TRAIL = 18
        const val TAU = (2.0 * PI).toFloat()
        const val RAD2DEG = (180.0 / PI).toFloat()
        val PAL_LIGHT = intArrayOf(0xFFFFB199.toInt(), 0xFF9FF3E0.toInt(), 0xFFD9C2FF.toInt(), 0xFFFFE7A0.toInt(),
            0xFFCCFFB8.toInt(), 0xFFFFC2E2.toInt(), 0xFFB8E4FF.toInt(), 0xFFFFD3A0.toInt())
        val PAL_BASE = intArrayOf(0xFFFF6F61.toInt(), 0xFF2EC4B6.toInt(), 0xFF9B72F2.toInt(), 0xFFFFC145.toInt(),
            0xFF6BD66B.toInt(), 0xFFFF6FB5.toInt(), 0xFF4FA8FF.toInt(), 0xFFFF9636.toInt())
        val PAL_DARK = intArrayOf(0xFF8E2A3A.toInt(), 0xFF0E5E66.toInt(), 0xFF432A86.toInt(), 0xFF9A5A12.toInt(),
            0xFF1F6B3A.toInt(), 0xFF8A1F5C.toInt(), 0xFF1B3F8F.toInt(), 0xFF8F3A0E.toInt())
    }

    // ---------------------------------------------------------------- Zeichenwerkzeuge (vorab)
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val dash = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val shaded = Paint(Paint.ANTI_ALIAS_FLAG)
    private val bgPaint = Paint()
    private val rect = RectF()
    private val ringOval = RectF(-1.95f, -0.42f, 1.95f, 0.42f)
    private val unitCircle = Path().apply { addCircle(0f, 0f, 1f, Path.Direction.CW) }
    private val starPath = Path()
    private val flamePath = Path().apply { moveTo(-0.32f, 0f); lineTo(0.32f, 0f); lineTo(0f, 1f); close() }
    private val flagPath = Path().apply { moveTo(0f, -1.5f); lineTo(0.42f, -1.39f); lineTo(0f, -1.28f); close() }
    private val bodyShaders = Array(8) {
        RadialGradient(-0.35f, -0.4f, 1.55f, intArrayOf(PAL_LIGHT[it], PAL_BASE[it], PAL_DARK[it]),
            floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
    }
    private val haloShaders = Array(8) {
        RadialGradient(0f, 0f, 1f, intArrayOf((PAL_BASE[it] and 0x00FFFFFF) or 0x55000000, PAL_BASE[it] and 0x00FFFFFF),
            floatArrayOf(0.55f, 1f), Shader.TileMode.CLAMP)
    }
    private val nebulaShaders = arrayOf(
        RadialGradient(0f, 0f, 1f, intArrayOf(0x553A1C71, 0x003A1C71), null, Shader.TileMode.CLAMP),
        RadialGradient(0f, 0f, 1f, intArrayOf(0x40117E87, 0x00117E87), null, Shader.TileMode.CLAMP),
        RadialGradient(0f, 0f, 1f, intArrayOf(0x40D7263D, 0x00D7263D), null, Shader.TileMode.CLAMP)
    )
    private var bgShader: LinearGradient? = null
    private var bgH = -1f
    private var dashU = -1f

    // Hintergrundsterne (normiert)
    private val stX = FloatArray(NSTARS); private val stY = FloatArray(NSTARS)
    private val stDepth = FloatArray(NSTARS); private val stSize = FloatArray(NSTARS); private val stPh = FloatArray(NSTARS)
    private val nebX = floatArrayOf(0.2f, 0.75f, 1.3f); private val nebY = floatArrayOf(0.35f, 0.7f, 0.25f)
    private val nebR = floatArrayOf(0.6f, 0.5f, 0.45f)

    init {
        val r = Random(9)
        for (i in 0 until NSTARS) {
            stX[i] = r.nextFloat(); stY[i] = r.nextFloat(); stDepth[i] = 0.05f + r.nextFloat() * 0.3f
            stSize[i] = if (r.nextFloat() < 0.08f) 2.2f else 0.6f + r.nextFloat() * 0.9f; stPh[i] = r.nextFloat() * TAU
        }
        for (k in 0 until 10) {
            val a = -PI.toFloat() / 2f + k * PI.toFloat() / 5f
            val rr = if (k % 2 == 0) 1f else 0.45f
            if (k == 0) starPath.moveTo(cos(a) * rr, sin(a) * rr) else starPath.lineTo(cos(a) * rr, sin(a) * rr)
        }
        starPath.close()
    }

    // ---------------------------------------------------------------- Planeten
    private val pOn = BooleanArray(MAXP)
    private val px = FloatArray(MAXP); private val py = FloatArray(MAXP); private val pBaseY = FloatArray(MAXP)
    private val pr = FloatArray(MAXP); private val pOrb = FloatArray(MAXP); private val pCap = FloatArray(MAXP)
    private val pPal = IntArray(MAXP); private val pType = IntArray(MAXP); private val pRing = BooleanArray(MAXP)
    private val pTilt = FloatArray(MAXP); private val pMoons = IntArray(MAXP); private val pMoonPh = FloatArray(MAXP)
    private val pMoonW = FloatArray(MAXP); private val pBobA = FloatArray(MAXP); private val pBobW = FloatArray(MAXP)
    private val pBobPh = FloatArray(MAXP); private val pSeq = IntArray(MAXP)
    private val pFlag = BooleanArray(MAXP); private val pFlagA = FloatArray(MAXP)
    private val pC1x = FloatArray(MAXP); private val pC1y = FloatArray(MAXP); private val pC2x = FloatArray(MAXP); private val pC2y = FloatArray(MAXP)
    private val pPulse = FloatArray(MAXP)

    // Bonussterne
    private val sOn = BooleanArray(MAXS); private val sx = FloatArray(MAXS); private val sy = FloatArray(MAXS)

    // Spur
    private val trX = FloatArray(TRAIL); private val trY = FloatArray(TRAIL); private var trHead = 0; private var trCount = 0

    // ---------------------------------------------------------------- Spielzustand
    private var state = ORBIT
    private var over = false
    private var t = 0f
    private var camX = 0f
    private var cur = 0; private var from = -1
    private var ang = 0f; private var omega = 0f; private var orbR = 0f; private var orbTarget = 0f
    private var orbitT = 0f; private var decayAt = 0f; private var warned = false
    private var ax = 0f; private var ay = 0f; private var vx = 0f; private var vy = 0f
    private var flyT = 0f; private var deadT = 0f; private var crashed = false
    private var rot = 0f; private var spin = 0f
    private var bestSeq = 0; private var nextSeq = 0
    private var lastX = 0f; private var lastY = 0f; private var lastCap = 0f
    private var hinted = false
    private var stars = 0

    private fun lvl() = bestSeq.toFloat()
    private fun omegaFor() = (1.9f + 0.055f * lvl()).coerceAtMost(3.8f)
    private fun flySpeed() = host.u * (1.15f + 0.015f * lvl()).coerceAtMost(1.75f)

    override fun reset() {
        val u = host.u
        if (bgH != host.h) {
            bgH = host.h
            bgShader = LinearGradient(0f, 0f, 0f, host.h, 0xFF060619.toInt(), 0xFF1C1040.toInt(), Shader.TileMode.CLAMP)
        }
        if (dashU != u) { dashU = u; dash.pathEffect = DashPathEffect(floatArrayOf(u * 0.018f, u * 0.014f), 0f) }
        pOn.fill(false); sOn.fill(false); pFlag.fill(false)
        state = ORBIT; over = false; t = 0f; trCount = 0; trHead = 0
        bestSeq = 0; nextSeq = 0; stars = 0; hinted = false
        // Startplanet
        lastX = 0f; lastY = host.h * 0.56f; lastCap = 0f
        cur = spawnPlanet(host.w * 0.3f, host.h * 0.56f, true)
        camX = 0f; from = -1
        ang = -PI.toFloat() / 2f; omega = omegaFor(); orbR = pOrb[cur]; orbTarget = orbR
        orbitT = 0f; decayAt = 6.5f; warned = false
        ax = px[cur] + cos(ang) * orbR; ay = py[cur] + sin(ang) * orbR
        rot = ang * RAD2DEG + 90f
        pFlag[cur] = true; pFlagA[cur] = PI.toFloat() * 0.85f
        ensureAhead()
    }

    /** Legt einen Planeten an (Position x/y nur für den Startplaneten genutzt). */
    private fun spawnPlanet(x0: Float, y0: Float, first: Boolean): Int {
        var j = -1
        for (i in 0 until MAXP) if (!pOn[i]) { j = i; break }
        if (j < 0) return -1
        val u = host.u; val rnd = host.rnd; val n = nextSeq.toFloat()
        val r = if (first) u * 0.11f else u * (0.105f - 0.0019f * n).coerceAtLeast(0.045f) * (0.9f + rnd.nextFloat() * 0.2f)
        pr[j] = r
        pOrb[j] = r + u * 0.06f
        pCap[j] = pOrb[j] + u * (0.062f - 0.001f * n).coerceAtLeast(0.035f)
        pBobA[j] = if (n > 12f) u * min(0.09f, (n - 12f) * 0.006f) else 0f
        pBobW[j] = 0.6f + rnd.nextFloat() * 0.7f; pBobPh[j] = rnd.nextFloat() * TAU
        if (first) { px[j] = x0; pBaseY[j] = y0 } else {
            val base = u * (0.5f + 0.012f * n).coerceAtMost(0.9f) * (0.92f + rnd.nextFloat() * 0.2f)
            val gap = maxOf(base, lastCap + pCap[j] + u * 0.1f)
            val lo = host.h * 0.13f + pCap[j] + pBobA[j]
            val hi = host.h * 0.98f - pCap[j] - pBobA[j]
            var y = host.h * (0.22f + rnd.nextFloat() * 0.62f)
            y = y.coerceIn(lo, hi)
            val dy = y - lastY
            val dx = sqrt((gap * gap - dy * dy).coerceAtLeast(gap * gap * 0.35f))
            px[j] = lastX + dx; pBaseY[j] = y
        }
        py[j] = pBaseY[j] + pBobA[j] * sin(pBobPh[j])
        pPal[j] = if (first) 1 else (nextSeq * 3 + rnd.nextInt(3)) % 8
        pType[j] = rnd.nextInt(3)
        pRing[j] = !first && rnd.nextFloat() < 0.42f
        pTilt[j] = -25f + rnd.nextFloat() * 50f
        pMoons[j] = if (first) 1 else rnd.nextInt(3)
        pMoonPh[j] = rnd.nextFloat() * TAU; pMoonW[j] = (0.5f + rnd.nextFloat() * 0.8f) * (if (rnd.nextBoolean()) 1f else -1f)
        pC1x[j] = -0.4f + rnd.nextFloat() * 0.3f; pC1y[j] = -0.2f + rnd.nextFloat() * 0.5f
        pC2x[j] = 0.2f + rnd.nextFloat() * 0.3f; pC2y[j] = -0.5f + rnd.nextFloat() * 0.4f
        pSeq[j] = nextSeq; pFlag[j] = false; pPulse[j] = 0f
        pOn[j] = true
        // Bonusstern in der Lücke zum Vorgänger
        if (!first && nextSeq > 1 && rnd.nextFloat() < 0.55f) {
            for (k in 0 until MAXS) if (!sOn[k]) {
                sOn[k] = true
                sx[k] = (lastX + px[j]) * 0.5f
                sy[k] = ((lastY + pBaseY[j]) * 0.5f + (rnd.nextFloat() - 0.5f) * u * 0.22f).coerceIn(host.h * 0.16f, host.h * 0.94f)
                break
            }
        }
        lastX = px[j]; lastY = pBaseY[j]; lastCap = pCap[j]
        nextSeq++
        return j
    }

    private fun ensureAhead() {
        var guard = 0
        while (lastX < camX + host.w * 1.25f && guard < MAXP) {
            if (spawnPlanet(0f, 0f, false) < 0) break
            guard++
        }
    }

    // ---------------------------------------------------------------- Eingabe
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (over || state != ORBIT || t < 0.3f) return
        val sgn = if (omega >= 0f) 1f else -1f
        val spd = flySpeed()
        vx = -sin(ang) * sgn * spd; vy = cos(ang) * sgn * spd
        from = cur; state = FLY; flyT = 0f
        host.sfx(0)
        host.burst(ax - camX - vx * 0.03f, ay - vy * 0.03f, 0xFFFFB347.toInt(), 10)
    }

    // ---------------------------------------------------------------- Logik
    override fun update(dt: Float) {
        if (over) return
        t += dt
        val u = host.u
        if (!hinted && t > 0.4f) {
            hinted = true
            host.popup(ax - camX, ay - u * 0.12f, "TAP!", theme.accent2)
        }
        for (i in 0 until MAXP) if (pOn[i]) {
            py[i] = pBaseY[i] + pBobA[i] * sin(t * pBobW[i] + pBobPh[i])
            if (pPulse[i] > 0f) pPulse[i] = (pPulse[i] - dt * 2f).coerceAtLeast(0f)
        }

        when (state) {
            ORBIT -> {
                ang += omega * dt
                if (ang > TAU) ang -= TAU else if (ang < -TAU) ang += TAU
                orbitT += dt
                if (orbitT > decayAt) {
                    if (!warned) { warned = true; host.sfx(4); host.shake(0.15f) }
                    orbTarget -= u * 0.045f * dt
                }
                orbR += (orbTarget - orbR) * min(1f, dt * 6f)
                ax = px[cur] + cos(ang) * orbR; ay = py[cur] + sin(ang) * orbR
                rot = lerpAngle(rot, ang * RAD2DEG + 90f, dt * 12f)
                if (orbR < pr[cur] + u * 0.02f) { crash(); }
            }
            FLY -> {
                flyT += dt
                // leichte Anziehung durch nahe Planeten
                for (j in 0 until MAXP) if (pOn[j] && j != from) {
                    val dx = px[j] - ax; val dy = py[j] - ay
                    val d2 = dx * dx + dy * dy
                    val lim = pCap[j] * 2.2f
                    if (d2 < lim * lim && d2 > 1f) {
                        val d = sqrt(d2)
                        val a = u * u * u * 0.02f / d2
                        vx += dx / d * a * dt; vy += dy / d * a * dt
                    }
                }
                ax += vx * dt; ay += vy * dt
                rot = lerpAngle(rot, atan2(vy, vx) * RAD2DEG + 90f, dt * 10f)
                collectStars()
                if (state == FLY) tryCapture()
                if (state == FLY) {
                    val scrX = ax - camX
                    if (scrX < -u * 0.1f || scrX > host.w * 0.94f || ay < host.h * 0.03f || ay > host.h * 1.02f || flyT > 2.4f) lose()
                }
            }
            DEAD -> {
                deadT += dt
                if (!crashed) { ax += vx * dt; ay += vy * dt; vx *= 0.995f; vy *= 0.995f; rot += spin * dt }
                if (deadT > 1.1f) { over = true; host.gameOver(); return }
            }
        }
        if (state == ORBIT) collectStars()

        // Kamera folgt dem aktuellen Planeten
        if (state == ORBIT) {
            val target = px[cur] - host.w * 0.3f
            camX += (target - camX) * min(1f, dt * 2.6f)
        }
        // Aufräumen + Nachschub
        for (j in 0 until MAXP) if (pOn[j] && j != cur && j != from && px[j] + pCap[j] < camX - u * 0.3f) pOn[j] = false
        for (k in 0 until MAXS) if (sOn[k] && sx[k] < camX - u * 0.3f) sOn[k] = false
        ensureAhead()

        // Spur
        if (state != DEAD || !crashed) {
            trX[trHead] = ax; trY[trHead] = ay
            trHead = (trHead + 1) % TRAIL; if (trCount < TRAIL) trCount++
        }
    }

    private fun collectStars() {
        val rr = host.u * 0.065f
        for (k in 0 until MAXS) if (sOn[k]) {
            val dx = sx[k] - ax; val dy = sy[k] - ay
            if (dx * dx + dy * dy < rr * rr) {
                sOn[k] = false; stars++
                host.addScore(1); host.sfx(3)
                host.burst(sx[k] - camX, sy[k], theme.accent, 14)
                host.popup(sx[k] - camX, sy[k] - host.u * 0.05f, "+1", theme.accent)
            }
        }
    }

    private fun tryCapture() {
        val u = host.u
        for (j in 0 until MAXP) if (pOn[j] && j != from) {
            val rx = ax - px[j]; val ry = ay - py[j]
            val d2 = rx * rx + ry * ry
            if (d2 < pCap[j] * pCap[j]) {
                val d = sqrt(d2)
                val cross = rx * vy - ry * vx
                val sgn = if (cross >= 0f) 1f else -1f
                cur = j; state = ORBIT; from = -1
                ang = atan2(ry, rx); orbR = d; orbTarget = pOrb[j]
                omega = sgn * omegaFor()
                orbitT = 0f; warned = false
                decayAt = (4.0f - 0.07f * lvl()).coerceAtLeast(2.0f)
                pPulse[j] = 1f
                if (pSeq[j] > bestSeq) {
                    bestSeq = pSeq[j]
                    val perfect = kotlin.math.abs(d - pOrb[j]) < u * 0.022f
                    pFlag[j] = true; pFlagA[j] = ang
                    if (perfect) {
                        host.addScore(2); host.sfx(2); host.shake(0.25f)
                        host.burst(ax - camX, ay, theme.accent, 26)
                        host.popup(px[j] - camX, py[j] - pCap[j] - u * 0.02f, "PERFECT +2", theme.accent)
                    } else {
                        host.addScore(1); host.sfx(1); host.shake(0.12f)
                        host.burst(ax - camX, ay, PAL_LIGHT[pPal[j]], 16)
                        host.popup(px[j] - camX, py[j] - pCap[j] - u * 0.02f, "+1", PAL_LIGHT[pPal[j]])
                    }
                } else host.sfx(1)
                return
            }
        }
    }

    private fun crash() {
        state = DEAD; crashed = true; deadT = 0f
        host.sfx(5); host.shake(0.6f)
        host.burst(ax - camX, ay, 0xFFFFFFFF.toInt(), 30)
        host.burst(ax - camX, ay, PAL_BASE[pPal[cur]], 20)
    }

    private fun lose() {
        state = DEAD; crashed = false; deadT = 0f
        spin = if (vx >= 0f) 420f else -420f
        host.sfx(6); host.shake(0.3f)
        host.popup((ax - camX).coerceIn(host.u * 0.2f, host.w * 0.85f), ay.coerceIn(host.h * 0.2f, host.h * 0.9f), "LOST IN SPACE", theme.accent2)
    }

    private fun lerpAngle(a: Float, b: Float, k: Float): Float {
        var d = (b - a) % 360f
        if (d > 180f) d -= 360f else if (d < -180f) d += 360f
        return a + d * min(1f, k)
    }

    override fun intensity() = (bestSeq / 32f).coerceIn(0f, 1f)

    // ---------------------------------------------------------------- Zeichnen
    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val u = host.u
        c.drawColor(theme.bg)
        bgPaint.shader = bgShader
        c.drawRect(0f, 0f, w, h, bgPaint)

        // Nebel (Parallaxe)
        val span = w * 1.6f
        for (i in 0 until 3) {
            var nx = (nebX[i] * w - camX * 0.08f) % span
            if (nx < -w * 0.3f) nx += span
            shaded.shader = nebulaShaders[i]
            c.save(); c.translate(nx, nebY[i] * h); c.scale(nebR[i] * u * 1.4f, nebR[i] * u)
            c.drawCircle(0f, 0f, 1f, shaded); c.restore()
        }
        shaded.shader = null

        // Sterne
        fill.style = Paint.Style.FILL
        for (i in 0 until NSTARS) {
            var x = (stX[i] * w - camX * stDepth[i]) % w
            if (x < 0f) x += w
            val y = stY[i] * h
            val tw = 0.55f + 0.45f * sin(t * (1.2f + stDepth[i] * 6f) + stPh[i])
            val s = stSize[i] * u * 0.0022f
            fill.color = 0xFFFFFFFF.toInt(); fill.alpha = (tw * 230).toInt()
            c.drawCircle(x, y, s, fill)
            if (stSize[i] > 2f) {
                stroke.color = 0xFFCFE8FF.toInt(); stroke.alpha = (tw * 160).toInt(); stroke.strokeWidth = u * 0.002f
                val l = s * 3.2f * tw
                c.drawLine(x - l, y, x + l, y, stroke); c.drawLine(x, y - l, x, y + l, stroke)
            }
        }
        fill.alpha = 255; stroke.alpha = 255

        c.save()
        c.translate(-camX, 0f)

        // Fangbereiche + Orbitbahn
        for (j in 0 until MAXP) if (pOn[j]) {
            val sxp = px[j] - camX
            if (sxp < -u * 0.6f || sxp > w + u * 0.6f) continue
            if (j == cur && state == ORBIT) {
                val danger = orbitT > decayAt
                dash.strokeWidth = u * 0.006f
                dash.color = if (danger) 0xFFFF4D6D.toInt() else theme.accent2
                dash.alpha = if (danger) (if (((t * 8f).toInt() and 1) == 0) 255 else 90) else 150
                c.drawCircle(px[j], py[j], orbTarget, dash)
                // Restzeit bis zum Orbitzerfall
                if (!danger) {
                    val frac = 1f - orbitT / decayAt
                    stroke.color = theme.accent; stroke.alpha = 200; stroke.strokeWidth = u * 0.008f
                    val rr = pCap[j] + u * 0.012f
                    rect.set(px[j] - rr, py[j] - rr, px[j] + rr, py[j] + rr)
                    c.drawArc(rect, -90f, 360f * frac, false, stroke)
                    stroke.alpha = 255
                }
            } else if (pSeq[j] > bestSeq) {
                val pulse = 0.5f + 0.5f * sin(t * 3f + pSeq[j])
                dash.strokeWidth = u * 0.004f
                dash.color = PAL_LIGHT[pPal[j]]; dash.alpha = (60 + 70 * pulse).toInt()
                c.drawCircle(px[j], py[j], pCap[j], dash)
            }
        }
        dash.alpha = 255

        // Planeten
        for (j in 0 until MAXP) if (pOn[j]) {
            val sxp = px[j] - camX
            if (sxp < -u * 0.6f || sxp > w + u * 0.6f) continue
            drawPlanet(c, j)
        }

        // Bonussterne
        for (k in 0 until MAXS) if (sOn[k]) {
            val s = u * (0.032f + 0.005f * sin(t * 5f + k))
            fill.color = theme.accent; fill.alpha = 60
            c.drawCircle(sx[k], sy[k], s * 1.7f, fill)
            fill.alpha = 255
            c.save(); c.translate(sx[k], sy[k]); c.rotate(t * 60f + k * 40f); c.scale(s, s)
            c.drawPath(starPath, fill)
            c.restore()
        }

        // Spur
        if (!(state == DEAD && crashed)) {
            for (i in 0 until trCount) {
                val idx = (trHead - 1 - i + TRAIL * 2) % TRAIL
                val k = 1f - i / TRAIL.toFloat()
                fill.color = if (state == FLY) 0xFFFFD27F.toInt() else theme.accent2
                fill.alpha = (k * (if (state == FLY) 170 else 70)).toInt()
                c.drawCircle(trX[idx], trY[idx], u * 0.009f * k, fill)
            }
            fill.alpha = 255
            drawAstronaut(c)
        }

        // Zielpfeil im Orbit
        if (state == ORBIT) {
            val sgn = if (omega >= 0f) 1f else -1f
            val dx = -sin(ang) * sgn; val dy = cos(ang) * sgn
            val pa = 0.5f + 0.5f * sin(t * 7f)
            stroke.color = theme.accent2; stroke.alpha = (110 + 120 * pa).toInt(); stroke.strokeWidth = u * 0.006f
            val bx = ax + dx * u * 0.07f; val by = ay + dy * u * 0.07f
            val tx = bx + dx * u * 0.04f; val ty = by + dy * u * 0.04f
            val nx = -dy * u * 0.018f; val ny = dx * u * 0.018f
            c.drawLine(bx - dx * u * 0.0f + nx, by + ny, tx, ty, stroke)
            c.drawLine(bx - nx, by - ny, tx, ty, stroke)
            stroke.alpha = 255
        }
        c.restore()
    }

    private fun drawPlanet(c: Canvas, j: Int) {
        val u = host.u
        val r = pr[j]
        val pal = pPal[j]
        val pulse = pPulse[j]
        c.save()
        c.translate(px[j], py[j])
        c.scale(r, r)
        // Halo
        shaded.shader = haloShaders[pal]
        c.drawCircle(0f, 0f, 1.6f + pulse * 0.5f, shaded)
        shaded.shader = null
        // Ring + Monde hinten
        c.save(); c.rotate(pTilt[j])
        if (pRing[j]) {
            stroke.color = PAL_LIGHT[(pal + 3) % 8]; stroke.alpha = 170; stroke.strokeWidth = 0.22f
            c.drawArc(ringOval, 180f, 180f, false, stroke)
            stroke.color = 0xFFFFFFFF.toInt(); stroke.alpha = 90; stroke.strokeWidth = 0.04f
            c.drawArc(ringOval, 180f, 180f, false, stroke)
        }
        drawMoons(c, j, false)
        c.restore()
        // Körper
        shaded.shader = bodyShaders[pal]
        c.drawCircle(0f, 0f, 1f, shaded)
        shaded.shader = null
        // Oberfläche
        c.save(); c.clipPath(unitCircle)
        fill.color = PAL_DARK[pal]
        when (pType[j]) {
            0 -> { // Gasbänder
                fill.alpha = 70
                c.drawRect(-1f, -0.45f, 1f, -0.3f, fill)
                c.drawRect(-1f, 0.05f, 1f, 0.25f, fill)
                fill.color = PAL_LIGHT[pal]; fill.alpha = 60
                c.drawRect(-1f, 0.45f, 1f, 0.55f, fill)
                rect.set(0.15f, 0.1f, 0.55f, 0.24f)
                fill.color = PAL_DARK[pal]; fill.alpha = 120
                c.drawOval(rect, fill)
            }
            1 -> { // Krater
                fill.alpha = 90
                c.drawCircle(pC1x[j], pC1y[j], 0.2f, fill)
                c.drawCircle(pC2x[j], pC2y[j], 0.13f, fill)
                c.drawCircle(pC1x[j] + 0.45f, pC1y[j] + 0.4f, 0.09f, fill)
                fill.color = PAL_LIGHT[pal]; fill.alpha = 70
                c.drawCircle(pC1x[j] - 0.04f, pC1y[j] - 0.04f, 0.13f, fill)
            }
            else -> { // Eiskappe
                fill.color = 0xFFFFFFFF.toInt(); fill.alpha = 150
                c.drawCircle(0f, -1.05f, 0.42f, fill)
                fill.alpha = 70
                c.drawCircle(0f, 1.1f, 0.35f, fill)
            }
        }
        // Schattenseite
        fill.color = 0xFF000018.toInt(); fill.alpha = 70
        c.drawCircle(0.35f, 0.4f, 1f, fill)
        c.restore()
        fill.alpha = 255
        // Flagge
        if (pFlag[j]) {
            c.save(); c.rotate(pFlagA[j] * RAD2DEG + 90f)
            stroke.color = 0xFFEDEDED.toInt(); stroke.alpha = 255; stroke.strokeWidth = 0.05f * (0.11f / (r / u)).coerceIn(1f, 2.2f)
            c.drawLine(0f, -0.98f, 0f, -1.5f, stroke)
            fill.color = theme.accent
            c.drawPath(flagPath, fill)
            c.restore()
        }
        // Ring + Monde vorne
        c.save(); c.rotate(pTilt[j])
        if (pRing[j]) {
            stroke.color = PAL_LIGHT[(pal + 3) % 8]; stroke.alpha = 220; stroke.strokeWidth = 0.22f
            c.drawArc(ringOval, 0f, 180f, false, stroke)
            stroke.color = 0xFFFFFFFF.toInt(); stroke.alpha = 120; stroke.strokeWidth = 0.04f
            c.drawArc(ringOval, 0f, 180f, false, stroke)
        }
        drawMoons(c, j, true)
        c.restore()
        stroke.alpha = 255
        // Einschlag-Puls
        if (pulse > 0f) {
            stroke.color = PAL_LIGHT[pal]; stroke.alpha = (pulse * 200).toInt(); stroke.strokeWidth = 0.06f
            c.drawCircle(0f, 0f, 1f + (1f - pulse) * 1.2f, stroke)
            stroke.alpha = 255
        }
        c.restore()
    }

    private fun drawMoons(c: Canvas, j: Int, front: Boolean) {
        for (m in 0 until pMoons[j]) {
            val a = pMoonPh[j] + t * pMoonW[j] * (1f + m * 0.4f) + m * 2.4f
            val sn = sin(a)
            if ((sn >= 0f) != front) continue
            val rad = 2.25f + m * 0.45f
            val mx = cos(a) * rad; val my = sn * rad * 0.28f
            fill.color = if (m == 0) 0xFFD8D4E8.toInt() else 0xFFB8C8D8.toInt()
            fill.alpha = if (front) 255 else 200
            c.drawCircle(mx, my, 0.17f - m * 0.03f, fill)
            fill.color = 0xFF000018.toInt(); fill.alpha = 70
            c.drawCircle(mx + 0.05f, my + 0.05f, 0.13f - m * 0.03f, fill)
        }
        fill.alpha = 255
    }

    private fun drawAstronaut(c: Canvas) {
        val s = host.u * 0.021f
        c.save()
        c.translate(ax, ay)
        c.rotate(rot)
        c.scale(s, s)
        c.translate(0f, -0.4f)
        // Düsenflamme
        if (state == FLY && flyT < 0.35f) {
            val len = (1.6f + 0.6f * sin(t * 60f)) * (1f - flyT / 0.35f)
            c.save(); c.translate(0f, 1.25f); c.scale(1f, len)
            fill.color = 0xFFFFB347.toInt(); c.drawPath(flamePath, fill)
            c.scale(0.55f, 0.6f); fill.color = 0xFFFFF3B0.toInt(); c.drawPath(flamePath, fill)
            c.restore()
        }
        // Rucksack
        fill.color = 0xFF9AA3C7.toInt()
        rect.set(-0.85f, -0.15f, 0.85f, 0.75f); c.drawRoundRect(rect, 0.2f, 0.2f, fill)
        // Beine
        fill.color = 0xFFE4E7F5.toInt()
        rect.set(-0.5f, 0.55f, -0.1f, 1.3f); c.drawRoundRect(rect, 0.18f, 0.18f, fill)
        rect.set(0.1f, 0.55f, 0.5f, 1.3f); c.drawRoundRect(rect, 0.18f, 0.18f, fill)
        // Körper
        fill.color = 0xFFFFFFFF.toInt()
        rect.set(-0.62f, -0.25f, 0.62f, 0.85f); c.drawRoundRect(rect, 0.35f, 0.35f, fill)
        // Arme
        fill.color = 0xFFE4E7F5.toInt()
        c.drawCircle(-0.78f, 0.3f, 0.24f, fill); c.drawCircle(0.78f, 0.3f, 0.24f, fill)
        // Brustlicht
        fill.color = if (((t * 3f).toInt() and 1) == 0) theme.accent else 0xFFFF6F61.toInt()
        rect.set(-0.22f, 0.12f, 0.22f, 0.36f); c.drawRect(rect, fill)
        // Helm
        fill.color = 0xFFFFFFFF.toInt()
        c.drawCircle(0f, -0.62f, 0.64f, fill)
        fill.color = 0xFF1B2450.toInt()
        rect.set(-0.44f, -0.92f, 0.44f, -0.36f); c.drawOval(rect, fill)
        fill.color = theme.accent2; fill.alpha = 140
        rect.set(-0.3f, -0.85f, -0.02f, -0.68f); c.drawOval(rect, fill)
        fill.alpha = 255
        // Antenne
        stroke.color = 0xFFCDD3EA.toInt(); stroke.strokeWidth = 0.09f
        c.drawLine(0.35f, -1.15f, 0.48f, -1.5f, stroke)
        fill.color = if (((t * 2f).toInt() and 1) == 0) 0xFFFF4D6D.toInt() else 0xFF7A2033.toInt()
        c.drawCircle(0.48f, -1.55f, 0.12f, fill)
        c.restore()
    }
}
