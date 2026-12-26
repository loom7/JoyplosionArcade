package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Volcano Jump – inspiriert von Doodle Jump (2009) / Icy Tower (2001).
 * Ein kleiner Obsidian-Kletterer springt automatisch von Basaltplattform zu Basaltplattform
 * einen Vulkanschlot hinauf, während die Lava stetig nachsteigt. Punkte = erreichte Höhe.
 */
class VolcanoJump : MiniGame() {
    override val info = GameInfo(
        25, "volcanojump", "Volcano Jump", "Doodle Jump (2009)",
        "Halte links oder rechts, um zu lenken – spring immer höher, die Lava steigt!",
        "Hold left or right to steer – jump ever higher, the lava is rising!"
    )
    override val theme = Theme(
        0xFF1A0A06.toInt(), 0xCC2A120A.toInt(), 0xFFFFE6CC.toInt(),
        0xFFFF7A1A.toInt(), 0xFFFFD23F.toInt(),
        Typeface.create("sans-serif-black", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 132f, bpmMax = 178f, root = 52, scale = Scales.HARM_MINOR,
        progression = intArrayOf(0, 5, 3, 4, 0, 5, 1, 4),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.SAW,
        drums = Drums.ROCK, bassStyle = BassStyle.ROOT8, swing = 0f, density = 0.62f,
        leadOctave = 1, echo = 0.18f, vibrato = 0.35f, seed = 25
    )
    override val sfx = arrayOf(
        SfxDef(Wave.PULSE25, 330f, 660f, 0.10f, 0.18f),                                     // 0 Sprung
        SfxDef(Wave.NOISE, 900f, 120f, 0.30f, 0.26f, noise = 1f, crush = 0.4f),             // 1 Plattform bröckelt
        SfxDef(Wave.PULSE50, 440f, 1320f, 0.35f, 0.26f, arp = intArrayOf(0, 4, 7, 12, 16)), // 2 Sprungpilz
        SfxDef(Wave.PULSE25, 660f, 660f, 0.22f, 0.22f, arp = intArrayOf(0, 7, 12)),         // 3 Höhenmarke
        SfxDef(Wave.NOISE, 1600f, 60f, 0.9f, 0.38f, noise = 0.85f, crush = 0.5f),           // 4 in Lava gefallen
        SfxDef(Wave.PULSE12, 880f, 620f, 0.12f, 0.14f),                                      // 5 Warnung Lava nah
        SfxDef(Wave.TRI, 220f, 520f, 0.12f, 0.20f, vibrato = 0.3f)                           // 6 Landung bewegliche Plattform
    )

    // ---------- Farben ----------
    private val cBasalt = 0xFF3A302E.toInt()
    private val cBasaltTop = 0xFF6A5A55.toInt()
    private val cBasaltDark = 0xFF1E1716.toInt()
    private val cMove = 0xFF4B3F5C.toInt()
    private val cMoveTop = 0xFF8070A0.toInt()
    private val cHot = 0xFFFF5A1A.toInt()
    private val cYellow = 0xFFFFD23F.toInt()
    private val cLava = 0xFFFF4A10.toInt()

    // ---------- Paints/Paths (vorab) ----------
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val pText = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val pBg = Paint()
    private val pShaft = Paint()
    private val pLava = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pGlow = Paint()
    private val pVignette = Paint()
    private val pPlayerGlow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val path2 = Path()
    private val rect = RectF()
    private var shadersFor = -1f
    private val de = java.util.Locale.getDefault().language == "de"

    // ---------- Schacht ----------
    private var sx0 = 0f; private var sx1 = 0f; private var sw = 0f

    // ---------- Spieler (Weltkoordinaten: wy nach oben) ----------
    private var px = 0f; private var py = 0f; private var vx = 0f; private var vy = 0f
    private var squash = 0f; private var face = 1f; private var blink = 0f
    private var g = 0f; private var jumpV = 0f; private var boostV = 0f
    private var pw = 0f; private var ph = 0f

    // ---------- Eingabe ----------
    private val touchSide = IntArray(12)   // -1 links, +1 rechts, 0 frei
    private var lastSide = 0

    // ---------- Kamera / Lava ----------
    private var camY = 0f
    private var lavaY = 0f
    private var maxH = 0f
    private var nextMark = 0
    private var warnT = 0f
    private var dead = false
    private var diff = 0f

    // ---------- Plattformen ----------
    private val N = 28
    private val plX = FloatArray(N); private val plY = FloatArray(N); private val plW = FloatArray(N)
    private val plType = IntArray(N)            // 0 normal, 1 bröckelnd, 2 beweglich, 3 Sprungpilz, 4 Startboden
    private val plOn = BooleanArray(N)
    private val plVx = FloatArray(N)
    private val plState = FloatArray(N)          // >0: bröckelt / fällt
    private val plFallV = FloatArray(N)
    private val plSeed = IntArray(N)
    private val plBob = FloatArray(N)
    private var topGenY = 0f
    private var lastType = 0

    // ---------- Partikel: Funken, Rauch, Blasen ----------
    private val SN = 70
    private val spX = FloatArray(SN); private val spY = FloatArray(SN); private val spVx = FloatArray(SN); private val spVy = FloatArray(SN)
    private val spLife = FloatArray(SN); private val spMax = FloatArray(SN)
    private val MN = 12
    private val smX = FloatArray(MN); private val smY = FloatArray(MN); private val smR = FloatArray(MN); private val smA = FloatArray(MN); private val smV = FloatArray(MN)
    private val BN = 10
    private val bbX = FloatArray(BN); private val bbT = FloatArray(BN); private val bbR = FloatArray(BN)
    private var sparkT = 0f

    // ---------- Seitenwände: Magmaadern ----------
    private val VN = 14
    private val vnX = FloatArray(VN * 5); private val vnY = FloatArray(VN * 5)

    private fun sy(wy: Float) = host.h - (wy - camY)

    override fun reset() {
        val u = host.u
        sw = u * 1.15f
        sx0 = host.w * 0.5f - sw * 0.5f
        sx1 = sx0 + sw
        pw = u * 0.055f; ph = u * 0.075f
        g = u * 3.3f
        jumpV = sqrt(2f * g * u * 0.34f)
        boostV = sqrt(2f * g * u * 0.95f)
        px = sx0 + sw * 0.5f; py = u * 0.1f + 0.001f; vx = 0f; vy = jumpV
        squash = 0f; face = 1f; blink = 2f
        touchSide.fill(0); lastSide = 0
        camY = 0f; lavaY = -u * 0.35f; maxH = 0f; nextMark = 100
        warnT = 0f; dead = false; diff = 0f
        plOn.fill(false); spLife.fill(0f)
        plOn[0] = true; plType[0] = 4; plX[0] = sx0 + sw * 0.5f; plY[0] = u * 0.1f; plW[0] = sw * 0.92f
        plVx[0] = 0f; plState[0] = 0f; plSeed[0] = 1; plBob[0] = 0f
        topGenY = u * 0.1f; lastType = 0
        generate()
        for (i in 0 until MN) {
            smX[i] = host.rnd.nextFloat() * host.w; smY[i] = host.h * (0.1f + host.rnd.nextFloat() * 0.5f)
            smR[i] = u * (0.12f + host.rnd.nextFloat() * 0.18f); smA[i] = 0.05f + host.rnd.nextFloat() * 0.08f
            smV[i] = u * (0.02f + host.rnd.nextFloat() * 0.04f)
        }
        for (i in 0 until BN) { bbX[i] = host.rnd.nextFloat(); bbT[i] = host.rnd.nextFloat(); bbR[i] = 0.4f + host.rnd.nextFloat() }
        val r = kotlin.random.Random(25)
        for (v in 0 until VN) {
            var x = r.nextFloat(); var y = r.nextFloat()
            for (k in 0 until 5) { vnX[v * 5 + k] = x; vnY[v * 5 + k] = y; x += (r.nextFloat() - 0.5f) * 0.18f; y += 0.04f + r.nextFloat() * 0.08f }
        }
        if (shadersFor != host.h) buildShaders()
    }

    private fun buildShaders() {
        shadersFor = host.h
        val h = host.h; val u = host.u
        pBg.shader = LinearGradient(0f, 0f, 0f, h, intArrayOf(0xFF140806.toInt(), 0xFF2A0F08.toInt(), 0xFF5A1A08.toInt()), floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
        pShaft.shader = LinearGradient(0f, 0f, 0f, h, intArrayOf(0xFF1C1210.toInt(), 0xFF2B1712.toInt(), 0xFF4A1C0E.toInt()), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        pLava.shader = LinearGradient(0f, 0f, 0f, u * 0.5f, intArrayOf(0xFFFFE070.toInt(), 0xFFFF7A1A.toInt(), 0xFFC02008.toInt(), 0xFF6A0E04.toInt()), floatArrayOf(0f, 0.12f, 0.45f, 1f), Shader.TileMode.CLAMP)
        pGlow.shader = LinearGradient(0f, -u * 0.45f, 0f, 0f, intArrayOf(0x00FF5010, 0x66FF5010), null, Shader.TileMode.CLAMP)
        pVignette.shader = LinearGradient(0f, h * 0.45f, 0f, h, intArrayOf(0x00FF2000, 0xAAFF2000.toInt()), null, Shader.TileMode.CLAMP)
        pPlayerGlow.shader = RadialGradient(0f, 0f, u * 0.09f, intArrayOf(0x88FF9030.toInt(), 0x00FF9030), null, Shader.TileMode.CLAMP)
    }

    // ---------- Plattform-Erzeugung ----------
    private fun freeSlot(): Int { for (i in 0 until N) if (!plOn[i]) return i; return -1 }

    private fun generate() {
        val u = host.u
        while (topGenY < camY + host.h + u * 0.3f) {
            val i = freeSlot(); if (i < 0) return
            val gap = u * (0.14f + 0.13f * diff + host.rnd.nextFloat() * 0.05f)
            topGenY += min(gap, u * 0.29f)
            val wdt = u * (0.24f - 0.09f * diff) * (0.85f + host.rnd.nextFloat() * 0.3f)
            val r = host.rnd.nextFloat()
            var t = 0
            val pCrumble = 0.06f + 0.24f * diff
            val pMove = 0.06f + 0.28f * diff
            if (r < 0.07f) t = 3
            else if (r < 0.07f + pMove) t = 2
            else if (r < 0.07f + pMove + pCrumble && lastType != 1) t = 1
            if (topGenY < u * 1.2f && t == 1) t = 0
            lastType = t
            plOn[i] = true; plType[i] = t; plY[i] = topGenY; plW[i] = wdt
            plX[i] = sx0 + wdt * 0.5f + host.rnd.nextFloat() * (sw - wdt)
            plVx[i] = if (t == 2) u * (0.18f + 0.35f * diff) * (if (host.rnd.nextBoolean()) 1f else -1f) else 0f
            plState[i] = 0f; plFallV[i] = 0f; plSeed[i] = host.rnd.nextInt(1000); plBob[i] = 0f
        }
    }

    private fun spark(x: Float, y: Float, vxx: Float, vyy: Float, life: Float) {
        for (i in 0 until SN) if (spLife[i] <= 0f) {
            spX[i] = x; spY[i] = y; spVx[i] = vxx; spVy[i] = vyy; spLife[i] = life; spMax[i] = life; return
        }
    }

    // ---------- Update ----------
    override fun update(dt: Float) {
        val u = host.u
        val t = host.time
        updateAmbient(dt)
        if (dead) return

        diff = (min(1f, t / 100f) * 0.55f + min(1f, maxH / (u * 45f)) * 0.45f).coerceIn(0f, 1f)

        // Steuerung
        var dir = 0
        var l = false; var r = false
        for (s in touchSide) { if (s < 0) l = true; if (s > 0) r = true }
        if (l && r) dir = lastSide else if (l) dir = -1 else if (r) dir = 1
        val maxV = u * 1.25f
        val acc = if (dir != 0) 9f else 6f
        vx += (dir * maxV - vx) * min(1f, acc * dt)
        if (dir != 0) face = dir.toFloat()
        px += vx * dt
        if (px < sx0) px += sw
        if (px >= sx1) px -= sw

        // Vertikal
        val oldPy = py
        vy -= g * dt
        py += vy * dt
        squash *= (1f - min(1f, 10f * dt))
        blink -= dt; if (blink < -0.12f) blink = 1.5f + host.rnd.nextFloat() * 3f

        // Plattformen
        for (i in 0 until N) if (plOn[i]) {
            plBob[i] *= (1f - min(1f, 8f * dt))
            if (plType[i] == 2 && plState[i] <= 0f) {
                plX[i] += plVx[i] * dt
                val hw = plW[i] * 0.5f
                if (plX[i] - hw < sx0) { plX[i] = sx0 + hw; plVx[i] = abs(plVx[i]) }
                if (plX[i] + hw > sx1) { plX[i] = sx1 - hw; plVx[i] = -abs(plVx[i]) }
            }
            if (plState[i] > 0f) {
                plState[i] += dt
                if (plState[i] > 0.25f) { plFallV[i] += g * 0.8f * dt; plY[i] -= plFallV[i] * dt }
                if (plState[i] > 1.2f) plOn[i] = false
            }
            if (plY[i] < lavaY - u * 0.2f) plOn[i] = false
        }

        // Landung (nur beim Fallen)
        if (vy < 0f) {
            for (i in 0 until N) if (plOn[i] && plState[i] <= 0f) {
                val top = plY[i]
                if (oldPy >= top - 0.0001f && py <= top &&
                    abs(wrapDx(px - plX[i])) <= plW[i] * 0.5f + pw * 0.45f) { land(i); break }
            }
        }

        // Kamera
        val want = py - host.h * 0.42f
        if (want > camY) camY += (want - camY) * min(1f, 6f * dt)

        // Höhe / Punkte
        if (py > maxH) {
            maxH = py
            val sc = (maxH / u * 10f).toInt()
            if (sc > host.score) host.score = sc
            if (host.score >= nextMark) {
                host.popup(px, sy(py) - u * 0.1f, "$nextMark", cYellow)
                host.burst(px, sy(py), cYellow, 12)
                host.sfx(3)
                nextMark += 100
            }
        }

        // Lava (Schonfrist 1,8 s)
        if (t > 1.8f) {
            var sp = u * (0.07f + 0.30f * diff)
            val gapToCam = camY - lavaY
            if (gapToCam > u * 0.25f) sp += (gapToCam - u * 0.25f) * 0.9f
            lavaY += sp * dt
        }

        val dist = py - lavaY
        warnT -= dt
        if (dist < u * 0.22f && warnT <= 0f) { host.sfx(5); warnT = 0.6f }

        generate()

        // Tod
        if (py - ph * 0.2f < lavaY) {
            dead = true
            val sx = px; val syy = sy(lavaY)
            host.burst(sx, syy, cLava, 40)
            host.burst(sx, syy, cYellow, 20)
            host.shake(0.9f)
            host.sfx(4)
            for (k in 0 until 16) spark(sx, lavaY, (host.rnd.nextFloat() - 0.5f) * u * 1.4f, u * (0.6f + host.rnd.nextFloat() * 1.2f), 0.8f + host.rnd.nextFloat() * 0.6f)
            host.gameOver()
        }
    }

    private fun wrapDx(d: Float): Float {
        var x = d
        if (x > sw * 0.5f) x -= sw
        if (x < -sw * 0.5f) x += sw
        return x
    }

    private fun land(i: Int) {
        val u = host.u
        py = plY[i]
        plBob[i] = 1f
        squash = 1f
        val syy = sy(py)
        when (plType[i]) {
            3 -> {
                vy = boostV
                host.sfx(2); host.burst(plX[i], syy - u * 0.04f, cYellow, 22); host.shake(0.25f)
                host.popup(plX[i], syy - u * 0.12f, "BOOST!", cYellow)
                for (k in 0 until 8) spark(plX[i], py + u * 0.03f, (host.rnd.nextFloat() - 0.5f) * u * 0.8f, u * (0.4f + host.rnd.nextFloat() * 0.6f), 0.6f)
            }
            1 -> {
                vy = jumpV
                plState[i] = 0.001f
                host.sfx(1); host.burst(plX[i], syy + u * 0.02f, cBasaltTop, 14); host.shake(0.15f)
            }
            2 -> { vy = jumpV; host.sfx(6) }
            else -> { vy = jumpV; host.sfx(0) }
        }
        spark(px - pw * 0.4f, py, -u * 0.25f, u * 0.15f, 0.35f)
        spark(px + pw * 0.4f, py, u * 0.25f, u * 0.15f, 0.35f)
    }

    private fun updateAmbient(dt: Float) {
        val u = host.u
        sparkT -= dt
        if (sparkT <= 0f) {
            sparkT = 0.05f
            spark(sx0 + host.rnd.nextFloat() * sw, lavaY, (host.rnd.nextFloat() - 0.5f) * u * 0.2f, u * (0.3f + host.rnd.nextFloat() * 0.7f), 0.7f + host.rnd.nextFloat() * 0.9f)
        }
        for (i in 0 until SN) if (spLife[i] > 0f) {
            spLife[i] -= dt
            spVy[i] -= u * 0.5f * dt
            spVx[i] += sin(host.time * 3f + i) * u * 0.3f * dt
            spX[i] += spVx[i] * dt; spY[i] += spVy[i] * dt
        }
        for (i in 0 until MN) {
            smY[i] -= smV[i] * dt
            smX[i] += sin(host.time * 0.3f + i) * u * 0.02f * dt
            if (smY[i] < -smR[i]) { smY[i] = host.h * 0.7f; smX[i] = host.rnd.nextFloat() * host.w }
        }
        for (i in 0 until BN) {
            bbT[i] += dt * 0.9f * bbR[i]
            if (bbT[i] > 1f) { bbT[i] = 0f; bbX[i] = host.rnd.nextFloat(); bbR[i] = 0.4f + host.rnd.nextFloat() }
        }
    }

    // ---------- Render ----------
    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h; val t = host.time
        if (shadersFor != h) buildShaders()

        c.drawRect(0f, 0f, w, h, pBg)
        drawSideWalls(c, 0f, sx0 - u * 0.03f)
        drawSideWalls(c, sx1 + u * 0.03f, w)

        // Rauchschwaden
        for (i in 0 until MN) {
            p.color = Color.argb((smA[i] * 255).toInt(), 90, 80, 78)
            c.drawCircle(smX[i], smY[i], smR[i], p)
        }

        // Schacht
        c.save()
        c.clipRect(sx0, 0f, sx1, h)
        c.drawRect(sx0, 0f, sx1, h, pShaft)
        drawShaftBackWall(c)
        for (i in 0 until N) if (plOn[i]) drawPlatform(c, i)
        if (!dead) {
            drawPlayer(c, px)
            if (px - sx0 < pw) drawPlayer(c, px + sw)
            if (sx1 - px < pw) drawPlayer(c, px - sw)
        }
        for (i in 0 until SN) if (spLife[i] > 0f) {
            val k = spLife[i] / spMax[i]
            p.color = if (k > 0.5f) cYellow else cHot
            p.alpha = (255 * min(1f, k * 1.5f)).toInt()
            c.drawCircle(spX[i], sy(spY[i]), u * (0.004f + 0.007f * k), p)
        }
        p.alpha = 255
        drawLava(c)
        c.restore()

        // Schachtkanten
        p.color = cBasaltDark
        c.drawRect(sx0 - u * 0.03f, 0f, sx0, h, p)
        c.drawRect(sx1, 0f, sx1 + u * 0.03f, h, p)
        p.color = 0x55FF6020
        c.drawRect(sx0 - u * 0.004f, 0f, sx0, h, p)
        c.drawRect(sx1, 0f, sx1 + u * 0.004f, h, p)

        // Steuerhinweis in den ersten Sekunden
        if (t < 4f) {
            val a = ((1f - t / 4f) * 220).toInt().coerceIn(0, 255)
            pText.color = theme.accent2; pText.alpha = a; pText.typeface = theme.font; pText.textSize = u * 0.07f
            c.drawText("◀", sx0 - u * 0.25f, h * 0.55f, pText)
            c.drawText("▶", sx1 + u * 0.25f, h * 0.55f, pText)
            pText.textSize = u * 0.035f
            val s = if (de) "HALTEN" else "HOLD"
            c.drawText(s, sx0 - u * 0.25f, h * 0.62f, pText)
            c.drawText(s, sx1 + u * 0.25f, h * 0.62f, pText)
            pText.alpha = 255
        }

        drawGauge(c)

        // Gefahr-Vignette
        val dist = (py - lavaY) / u
        if (dist < 0.35f && !dead) {
            val a = ((0.35f - dist) / 0.35f * (0.6f + 0.4f * sin(t * 14f))).coerceIn(0f, 1f)
            pVignette.alpha = (a * 255).toInt()
            c.drawRect(0f, h * 0.45f, w, h, pVignette)
            pVignette.alpha = 255
        }
    }

    private fun drawSideWalls(c: Canvas, x0: Float, x1: Float) {
        if (x1 <= x0) return
        val u = host.u; val h = host.h
        p.color = 0xFF221310.toInt()
        c.drawRect(x0, 0f, x1, h, p)
        val tile = h * 1.2f
        val off = (camY * 0.6f) % tile
        c.save(); c.clipRect(x0, 0f, x1, h)
        // Basaltsäulen mit Querfugen
        val colW = u * 0.16f
        var x = x0
        var k = 0
        val jointStep = u * 0.3f
        while (x < x1) {
            p.color = if (k % 2 == 0) 0xFF2C1A16.toInt() else 0xFF26150F.toInt()
            c.drawRect(x, 0f, x + colW - u * 0.006f, h, p)
            p.color = 0xFF180C09.toInt()
            val jo = ((k * 37) % 10) / 10f * jointStep
            var yy = (off + jo) % jointStep - jointStep
            while (yy < h) { c.drawRect(x, yy, x + colW, yy + u * 0.008f, p); yy += jointStep }
            x += colW; k++
        }
        // Glühende Magmaadern
        val pulse = 0.6f + 0.4f * sin(host.time * 2.2f)
        for (rep in -1..1) {
            val base = off + rep * tile
            for (v in 0 until VN) {
                path.reset()
                for (kk in 0 until 5) {
                    val vxp = x0 + vnX[v * 5 + kk] * (x1 - x0)
                    val vyp = base + vnY[v * 5 + kk] * tile
                    if (kk == 0) path.moveTo(vxp, vyp) else path.lineTo(vxp, vyp)
                }
                pStroke.color = 0xFFFF5A10.toInt(); pStroke.alpha = (80 * pulse).toInt()
                pStroke.strokeWidth = u * 0.03f
                c.drawPath(path, pStroke)
                pStroke.color = 0xFFFFB040.toInt(); pStroke.alpha = (200 * pulse).toInt()
                pStroke.strokeWidth = u * 0.008f
                c.drawPath(path, pStroke)
            }
        }
        pStroke.alpha = 255
        c.restore()
    }

    private fun drawShaftBackWall(c: Canvas) {
        val u = host.u; val h = host.h
        val cell = u * 0.14f
        val rowH = cell * 0.866f
        val off = (camY * 0.4f) % (rowH * 2f)
        pStroke.strokeWidth = u * 0.004f
        pStroke.color = 0x33000000
        var row = 0
        var y = h + off + rowH
        val r = cell * 0.5f
        while (y > -rowH) {
            val shift = if (row and 1 == 0) 0f else cell * 0.75f
            var x = sx0 - cell + shift
            while (x < sx1 + cell) {
                path.reset()
                path.moveTo(x - r, y); path.lineTo(x - r * 0.5f, y - rowH * 0.5f); path.lineTo(x + r * 0.5f, y - rowH * 0.5f)
                path.lineTo(x + r, y); path.lineTo(x + r * 0.5f, y + rowH * 0.5f); path.lineTo(x - r * 0.5f, y + rowH * 0.5f); path.close()
                c.drawPath(path, pStroke)
                x += cell * 1.5f
            }
            y -= rowH * 0.5f; row++
        }
        // Wärmeschein über der Lava
        c.save(); c.translate(0f, sy(lavaY))
        c.drawRect(sx0, -u * 0.45f, sx1, 0f, pGlow)
        c.restore()
    }

    private fun drawPlatform(c: Canvas, i: Int) {
        val u = host.u
        val y = sy(plY[i]) + plBob[i] * u * 0.012f
        if (y < -u * 0.1f || y > host.h + u * 0.1f) return
        val hw = plW[i] * 0.5f
        val th = u * 0.038f
        val type = plType[i]
        var shakeX = 0f
        var alpha = 255
        if (plState[i] > 0f) {
            shakeX = if (plState[i] < 0.25f) sin(plState[i] * 90f) * u * 0.006f else 0f
            alpha = (255 * (1f - (plState[i] - 0.25f).coerceAtLeast(0f) * 1.4f)).toInt().coerceIn(0, 255)
            if (alpha == 0) return
        }
        val cx = plX[i] + shakeX
        val body = if (type == 2) cMove else if (type == 4) 0xFF2E2422.toInt() else cBasalt
        val top = if (type == 2) cMoveTop else cBasaltTop
        // Glut unter der Platte
        p.color = 0xFFFF5010.toInt(); p.alpha = alpha / 4
        rect.set(cx - hw * 0.9f, y + th * 0.6f, cx + hw * 0.9f, y + th * 1.6f)
        c.drawOval(rect, p)
        if (plState[i] > 0.25f) {
            // zerbrochene Hälften kippen weg
            val sp = (plState[i] - 0.25f) * u * 0.15f
            p.color = body; p.alpha = alpha
            c.save(); c.rotate(-sp / u * 120f, cx - hw * 0.5f, y)
            rect.set(cx - hw - sp, y, cx - sp * 0.3f, y + th); c.drawRect(rect, p)
            c.restore()
            c.save(); c.rotate(sp / u * 120f, cx + hw * 0.5f, y)
            rect.set(cx + sp * 0.3f, y, cx + hw + sp, y + th); c.drawRect(rect, p)
            c.restore()
            p.alpha = 255
            return
        }
        path.reset()
        path.moveTo(cx - hw, y + th * 0.25f)
        path.lineTo(cx - hw + th * 0.4f, y)
        path.lineTo(cx + hw - th * 0.4f, y)
        path.lineTo(cx + hw, y + th * 0.25f)
        path.lineTo(cx + hw - th * 0.5f, y + th)
        path.lineTo(cx - hw + th * 0.5f, y + th)
        path.close()
        p.color = body; p.alpha = alpha
        c.drawPath(path, p)
        p.color = top; p.alpha = alpha
        rect.set(cx - hw + th * 0.4f, y, cx + hw - th * 0.4f, y + th * 0.22f)
        c.drawRect(rect, p)
        // Säulenfugen
        pStroke.color = cBasaltDark; pStroke.alpha = alpha; pStroke.strokeWidth = u * 0.003f
        val seg = max(2, (plW[i] / (u * 0.06f)).toInt())
        for (k in 1 until seg) {
            val fx = cx - hw + plW[i] * k / seg
            c.drawLine(fx, y + th * 0.25f, fx, y + th * 0.95f, pStroke)
        }
        when (type) {
            1 -> {
                val gl = 0.6f + 0.4f * sin(host.time * 6f + plSeed[i])
                pStroke.color = cHot; pStroke.alpha = (alpha * gl).toInt(); pStroke.strokeWidth = u * 0.005f
                path2.reset()
                path2.moveTo(cx - hw * 0.6f, y + th * 0.2f); path2.lineTo(cx - hw * 0.3f, y + th * 0.6f); path2.lineTo(cx - hw * 0.05f, y + th * 0.3f)
                path2.lineTo(cx + hw * 0.25f, y + th * 0.8f); path2.lineTo(cx + hw * 0.55f, y + th * 0.35f)
                c.drawPath(path2, pStroke)
            }
            2 -> {
                pStroke.color = 0xFFC0B0FF.toInt(); pStroke.alpha = alpha; pStroke.strokeWidth = u * 0.004f
                val ay = y + th * 0.6f; val a = th * 0.3f
                val lx = cx - hw + th * 0.9f; val rx = cx + hw - th * 0.9f
                c.drawLine(lx, ay, lx + a, ay - a, pStroke); c.drawLine(lx, ay, lx + a, ay + a, pStroke)
                c.drawLine(rx, ay, rx - a, ay - a, pStroke); c.drawLine(rx, ay, rx - a, ay + a, pStroke)
            }
            3 -> drawMushroom(c, cx, y, plBob[i])
        }
        pStroke.alpha = 255; p.alpha = 255
    }

    private fun drawMushroom(c: Canvas, x: Float, y: Float, bob: Float) {
        val u = host.u
        val pulse = 0.5f + 0.5f * sin(host.time * 5f)
        val sq = 1f - bob * 0.4f
        p.color = 0xFFFFB030.toInt(); p.alpha = (50 + 50 * pulse).toInt()
        c.drawCircle(x, y - u * 0.03f, u * 0.055f, p)
        p.alpha = 255
        p.color = 0xFFF0D8B0.toInt()
        rect.set(x - u * 0.01f, y - u * 0.03f * sq, x + u * 0.01f, y)
        c.drawRect(rect, p)
        p.color = 0xFFE0301A.toInt()
        rect.set(x - u * 0.035f, y - u * 0.06f * sq, x + u * 0.035f, y - u * 0.0f * sq - u * 0.015f * sq)
        c.drawArc(rect, 180f, 180f, true, p)
        p.color = cYellow
        c.drawCircle(x - u * 0.016f, y - u * 0.034f * sq, u * 0.006f, p)
        c.drawCircle(x + u * 0.013f, y - u * 0.038f * sq, u * 0.005f, p)
        c.drawCircle(x + u * 0.001f, y - u * 0.050f * sq, u * 0.004f, p)
    }

    private fun drawPlayer(c: Canvas, x: Float) {
        val u = host.u
        val y = sy(py)
        val stretch = (vy / jumpV).coerceIn(-1f, 1.6f)
        val sxs = 1f + squash * 0.35f - max(0f, stretch) * 0.08f
        val sys = 1f - squash * 0.3f + max(0f, stretch) * 0.12f
        val bw = pw * sxs; val bh = ph * sys
        // Glut-Aura
        c.save(); c.translate(x, y - bh * 0.5f); c.drawCircle(0f, 0f, u * 0.09f, pPlayerGlow); c.restore()
        // Füße
        p.color = 0xFF1A1414.toInt()
        val fo = if (abs(vx) > u * 0.2f) sin(host.time * 18f) * u * 0.006f else 0f
        c.drawCircle(x - bw * 0.25f + fo, y - u * 0.006f, u * 0.011f, p)
        c.drawCircle(x + bw * 0.25f - fo, y - u * 0.006f, u * 0.011f, p)
        // Obsidian-Körper
        rect.set(x - bw * 0.5f, y - bh, x + bw * 0.5f, y - u * 0.008f)
        p.color = 0xFF2A2230.toInt()
        c.drawRoundRect(rect, bw * 0.45f, bw * 0.45f, p)
        p.color = 0xFF5A4A6A.toInt()
        rect.set(x - bw * 0.38f, y - bh * 0.95f, x - bw * 0.15f, y - bh * 0.55f)
        c.drawRoundRect(rect, bw * 0.1f, bw * 0.1f, p)
        // Glutrisse
        pStroke.color = cHot; pStroke.strokeWidth = u * 0.0035f
        pStroke.alpha = (180 + 75 * sin(host.time * 7f)).toInt().coerceIn(0, 255)
        c.drawLine(x - bw * 0.2f, y - bh * 0.25f, x, y - bh * 0.38f, pStroke)
        c.drawLine(x, y - bh * 0.38f, x + bw * 0.25f, y - bh * 0.2f, pStroke)
        pStroke.alpha = 255
        // Visier
        val vxo = face * bw * 0.08f
        rect.set(x - bw * 0.36f + vxo, y - bh * 0.78f, x + bw * 0.36f + vxo, y - bh * 0.52f)
        p.color = 0xFFFF9A2A.toInt()
        c.drawRoundRect(rect, bh * 0.1f, bh * 0.1f, p)
        // Augen
        p.color = 0xFF2A0E00.toInt()
        val eh = if (blink < 0f) u * 0.002f else u * 0.007f
        val ey = y - bh * 0.65f
        val e1 = x - bw * 0.18f + vxo * 1.5f; val e2 = x + bw * 0.14f + vxo * 1.5f
        rect.set(e1 - u * 0.004f, ey - eh, e1 + u * 0.004f, ey + eh); c.drawOval(rect, p)
        rect.set(e2 - u * 0.004f, ey - eh, e2 + u * 0.004f, ey + eh); c.drawOval(rect, p)
        // Antenne mit Glutfunke
        pStroke.color = 0xFF2A2230.toInt(); pStroke.strokeWidth = u * 0.004f
        c.drawLine(x, y - bh, x - face * u * 0.01f, y - bh - u * 0.022f, pStroke)
        p.color = cYellow
        c.drawCircle(x - face * u * 0.01f, y - bh - u * 0.024f, u * 0.006f, p)
    }

    private fun drawLava(c: Canvas) {
        val u = host.u; val h = host.h; val t = host.time
        val ly = sy(lavaY)
        if (ly > h + u * 0.05f) return
        // Oberfläche in lokalen Koordinaten (y = 0 an der Lavaoberfläche)
        path.reset()
        path.moveTo(sx0, h - ly)
        val steps = 24
        for (k in 0..steps) {
            val x = sx0 + sw * k / steps
            val wv = sin(x / u * 9f + t * 3f) * u * 0.008f + sin(x / u * 23f - t * 5f) * u * 0.004f
            path.lineTo(x, wv)
        }
        path.lineTo(sx1, h - ly); path.close()
        c.save(); c.translate(0f, ly)
        c.drawPath(path, pLava)
        c.restore()
        // Kruste
        p.color = 0x993A0A04.toInt()
        for (k in 0 until 6) {
            val dir = if (k % 2 == 0) 1f else -1f
            val fx = sx0 + (((k * 0.19f + t * 0.03f * dir) % 1f) + 1f) % 1f * sw
            val fy = ly + u * 0.03f + (k % 3) * u * 0.03f
            rect.set(fx - u * 0.04f, fy, fx + u * 0.04f, fy + u * 0.015f)
            c.drawOval(rect, p)
        }
        // Blasen
        for (i in 0 until BN) {
            val bx = sx0 + bbX[i] * sw
            val r = u * 0.012f * bbR[i] * (0.3f + bbT[i])
            if (bbT[i] < 0.85f) {
                p.color = 0xFFFFC040.toInt(); c.drawCircle(bx, ly + u * 0.006f, r, p)
                p.color = 0xFFFF7020.toInt(); c.drawCircle(bx, ly + u * 0.006f, r * 0.6f, p)
            } else {
                pStroke.color = cYellow; pStroke.strokeWidth = u * 0.003f
                pStroke.alpha = ((1f - bbT[i]) / 0.15f * 255).toInt().coerceIn(0, 255)
                c.drawCircle(bx, ly, r * 1.6f, pStroke)
                pStroke.alpha = 255
            }
        }
    }

    /** Linke Anzeige: wie nah die Lava ist (voll = Gefahr). */
    private fun drawGauge(c: Canvas) {
        val u = host.u; val h = host.h
        val gx = sx0 - u * 0.55f
        if (gx < u * 0.05f) return
        val top = h * 0.2f; val bot = h * 0.82f
        rect.set(gx - u * 0.025f, top, gx + u * 0.025f, bot)
        p.color = 0xCC140806.toInt()
        c.drawRoundRect(rect, u * 0.025f, u * 0.025f, p)
        pStroke.color = cBasaltTop; pStroke.strokeWidth = u * 0.004f
        c.drawRoundRect(rect, u * 0.025f, u * 0.025f, pStroke)
        val dist = if (dead) 0f else ((py - lavaY) / u).coerceIn(0f, 1.2f)
        val fill = 1f - dist / 1.2f
        val fy = bot - (bot - top) * fill
        p.color = if (fill > 0.75f) 0xFFFF3010.toInt() else if (fill > 0.45f) 0xFFFF8A20.toInt() else 0xFFFFC040.toInt()
        rect.set(gx - u * 0.017f, max(fy, top + u * 0.008f), gx + u * 0.017f, bot - u * 0.008f)
        if (rect.bottom - rect.top > u * 0.01f) c.drawRoundRect(rect, u * 0.017f, u * 0.017f, p)
        // Flammensymbol
        p.color = cHot
        path.reset()
        path.moveTo(gx, bot + u * 0.02f)
        path.quadTo(gx + u * 0.035f, bot + u * 0.055f, gx, bot + u * 0.085f)
        path.quadTo(gx - u * 0.035f, bot + u * 0.055f, gx, bot + u * 0.02f)
        c.drawPath(path, p)
        pText.color = theme.text; pText.typeface = theme.font; pText.textSize = u * 0.032f
        c.drawText("LAVA", gx, top - u * 0.02f, pText)
    }

    // ---------- Touch ----------
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (id < 0 || id >= touchSide.size) return
        val s = if (x < host.w * 0.5f) -1 else 1
        touchSide[id] = s; lastSide = s
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id < 0 || id >= touchSide.size) return
        val s = if (x < host.w * 0.5f) -1 else 1
        if (touchSide[id] != s) { touchSide[id] = s; lastSide = s }
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id < 0 || id >= touchSide.size) return
        touchSide[id] = 0
    }

    override fun intensity(): Float = diff
}
