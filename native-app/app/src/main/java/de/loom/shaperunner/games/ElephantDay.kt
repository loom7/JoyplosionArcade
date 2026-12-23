package de.loom.shaperunner.games

import android.graphics.Canvas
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
import kotlin.math.pow
import kotlin.math.sin

/**
 * Elephant Day – inspiriert von Kaboom! (1981).
 * Ein frecher Affe auf dem Akazienast wirft Erdnüsse in Wellen, immer schneller.
 * Der Zirkus-Elefant fängt sie mit dem Becher an der Rüsselspitze. Drei verpasste Nüsse = Ende.
 * Goldene Nüsse geben Bonus und kosten kein Leben, wenn man sie verpasst.
 */
class ElephantDay : MiniGame() {
    override val info = GameInfo(
        6, "elephantday", "Elephant Day", "Kaboom! (1981)",
        "Ziehe nach links und rechts und fange die Erdnüsse mit dem Rüssel.",
        "Drag left and right to catch the peanuts with the trunk."
    )
    override val theme = Theme(
        0xFF6B2D17.toInt(), 0xCCA0361F.toInt(), 0xFFFFF3D6.toInt(),
        0xFFFFC93C.toInt(), 0xFF3FC1C9.toInt(),
        Typeface.create("serif", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 118f, bpmMax = 160f, root = 55, scale = Scales.MAJOR,
        progression = intArrayOf(0, 3, 4, 0, 0, 3, 4, 0),
        leadWave = Wave.PULSE25, bassWave = Wave.PULSE50, arpWave = Wave.PULSE12,
        drums = Drums.MARCH, bassStyle = BassStyle.OOMPAH,
        swing = 0.1f, density = 0.6f, leadOctave = 1, echo = 0.1f, vibrato = 0.35f, seed = 23
    )
    override val sfx = arrayOf(
        SfxDef(Wave.PULSE25, 660f, 990f, 0.09f, 0.22f, arp = intArrayOf(0, 7)),                 // 0 fangen
        SfxDef(Wave.PULSE50, 880f, 880f, 0.4f, 0.25f, arp = intArrayOf(0, 4, 7, 12, 16, 19)),    // 1 goldene Nuss
        SfxDef(Wave.SAW, 420f, 170f, 0.55f, 0.28f, noise = 0.15f, vibrato = 0.7f),             // 2 verpasst (trauriges Tröten)
        SfxDef(Wave.TRI, 500f, 950f, 0.05f, 0.1f),                                              // 3 Wurf
        SfxDef(Wave.PULSE25, 523f, 523f, 0.5f, 0.25f, arp = intArrayOf(0, 4, 7, 12, 7, 12)),    // 4 Welle geschafft
        SfxDef(Wave.SAW, 320f, 70f, 1.1f, 0.3f, noise = 0.1f, vibrato = 0.9f, crush = 0.3f),   // 5 Spielende
        SfxDef(Wave.SAW, 300f, 720f, 0.3f, 0.2f, vibrato = 0.5f),                               // 6 fröhliches Tröten
        SfxDef(Wave.NOISE, 900f, 150f, 0.18f, 0.2f)                                             // 7 Nuss platzt
    )

    // ---------------------------------------------------------------- Zeichnen
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
    }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.LEFT; typeface = Typeface.create("serif", Typeface.BOLD)
    }
    private val oval = RectF()
    private val path = Path()
    private val hillPath = Path()
    private val hillPath2 = Path()
    private val tentPath = Path()
    private val heartPath = Path()
    private val flagPath = Path()
    private var skyShader: Shader? = null
    private var groundShader: Shader? = null
    private var sunShader: Shader? = null

    // ---------------------------------------------------------------- Zustand
    private val MAXN = 32
    private val nx = FloatArray(MAXN)
    private val ny = FloatArray(MAXN)
    private val nrot = FloatArray(MAXN)
    private val nspin = FloatArray(MAXN)
    private val ngold = BooleanArray(MAXN)
    private val non = BooleanArray(MAXN)

    private var ex = 0f; private var exTarget = 0f; private var exVel = 0f
    private var dragId = -1; private var dragStartX = 0f; private var eleStartX = 0f
    private var walkPh = 0f; private var catchAnim = 0f; private var sadAnim = 0f; private var dustT = 0f

    private var mx = 0f; private var mTarget = 0f; private var mDir = 1f; private var throwAnim = 0f; private var laughAnim = 0f

    private var lives = 3
    private var level = 1
    private var toThrow = 0
    private var throwT = 0f
    private var state = 0           // 0 werfen, 1 warten bis leer, 2 Pause
    private var pauseT = 0f
    private var dead = false
    private var t = 0f
    private var waveLabel = "WAVE 1"
    private var caughtInWave = 0

    private val groundY get() = host.h * 0.92f
    private val branchY get() = host.h * 0.25f
    private val cupY get() = groundY - host.u * 0.37f

    override fun reset() {
        val w = host.w; val h = host.h; val u = host.u
        non.fill(false)
        ex = w * 0.5f; exTarget = ex; exVel = 0f; dragId = -1
        walkPh = 0f; catchAnim = 0f; sadAnim = 0f; dustT = 0f
        mx = w * 0.5f; mTarget = mx; throwAnim = 0f; laughAnim = 0f
        lives = 3; level = 1; dead = false; t = 0f
        state = 2; pauseT = 1.6f            // Schonfrist
        prepareWave()
        waveLabel = "WAVE 1"

        skyShader = LinearGradient(0f, 0f, 0f, h * 0.8f,
            intArrayOf(0xFF4FB6E8.toInt(), 0xFF9FDCF0.toInt(), 0xFFFFE3A3.toInt()),
            floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        groundShader = LinearGradient(0f, h * 0.72f, 0f, h,
            intArrayOf(0xFFE8B95A.toInt(), 0xFFC98A3A.toInt()), null, Shader.TileMode.CLAMP)
        sunShader = RadialGradient(w * 0.16f, h * 0.36f, u * 0.2f,
            intArrayOf(0xFFFFF6B0.toInt(), 0xFFFFC93C.toInt(), 0x00FFC93C), floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)

        // ferne Hügel
        hillPath.reset(); hillPath.moveTo(0f, h * 0.78f)
        var x = 0f
        while (x <= w + u * 0.1f) { hillPath.lineTo(x, h * 0.7f + sin(x / u * 3.1f) * u * 0.03f + sin(x / u * 7.3f) * u * 0.012f); x += u * 0.05f }
        hillPath.lineTo(w, h); hillPath.lineTo(0f, h); hillPath.close()
        hillPath2.reset(); hillPath2.moveTo(0f, h * 0.8f); x = 0f
        while (x <= w + u * 0.1f) { hillPath2.lineTo(x, h * 0.76f + sin(x / u * 2.2f + 1.3f) * u * 0.025f); x += u * 0.05f }
        hillPath2.lineTo(w, h); hillPath2.lineTo(0f, h); hillPath2.close()

        // Zirkuszelt in der Ferne
        val tx = w * 0.62f; val ty = h * 0.74f; val tw = u * 0.16f
        tentPath.reset()
        tentPath.moveTo(tx - tw, ty); tentPath.lineTo(tx - tw * 0.8f, ty - u * 0.1f)
        tentPath.lineTo(tx, ty - u * 0.19f); tentPath.lineTo(tx + tw * 0.8f, ty - u * 0.1f)
        tentPath.lineTo(tx + tw, ty); tentPath.close()

        // Herz für Leben (Ursprung in der Mitte)
        val s = u * 0.032f
        heartPath.reset()
        heartPath.moveTo(0f, s * 0.9f)
        heartPath.cubicTo(-s * 1.4f, -s * 0.1f, -s * 0.9f, -s * 1.2f, 0f, -s * 0.45f)
        heartPath.cubicTo(s * 0.9f, -s * 1.2f, s * 1.4f, -s * 0.1f, 0f, s * 0.9f)
        heartPath.close()

        // Wimpel (Dreieck, Ursprung oben links)
        flagPath.reset(); flagPath.moveTo(0f, 0f); flagPath.lineTo(u * 0.05f, 0f); flagPath.lineTo(u * 0.025f, u * 0.055f); flagPath.close()
    }

    // ---------------------------------------------------------------- Schwierigkeit
    private fun nutsInWave() = 6 + level * 3
    private fun throwInterval() = max(0.15f, 0.78f * 0.88f.pow(level - 1))
    private fun fallSpeed() = host.u * min(1.4f, 0.32f + 0.085f * (level - 1))
    private fun monkeySpeed() = host.u * min(2.6f, 0.6f + 0.17f * (level - 1))

    private fun prepareWave() {
        toThrow = nutsInWave(); throwT = 0.3f; caughtInWave = 0
    }

    override fun intensity() = ((level - 1) / 10f).coerceIn(0f, 1f)

    // ---------------------------------------------------------------- Logik
    override fun update(dt: Float) {
        if (dead) return
        val w = host.w; val u = host.u
        t += dt

        // Elefant folgt dem Ziel zügig
        val old = ex
        ex += (exTarget - ex) * min(1f, dt * 22f)
        exVel = if (dt > 0f) (ex - old) / dt else 0f
        walkPh += abs(exVel) / u * dt * 9f
        catchAnim = max(0f, catchAnim - dt * 4f)
        sadAnim = max(0f, sadAnim - dt * 1.2f)
        throwAnim = max(0f, throwAnim - dt * 6f)
        laughAnim = max(0f, laughAnim - dt * 0.8f)
        dustT -= dt
        if (abs(exVel) > u * 1.2f && dustT <= 0f) {
            dustT = 0.12f
            host.burst(ex - u * 0.14f - (if (exVel > 0) u * 0.1f else -u * 0.1f), groundY - u * 0.01f, 0xFFD9A55B.toInt(), 4)
        }

        // Affe bewegt sich
        val ms = monkeySpeed()
        if (state != 2 || laughAnim <= 0f) {
            val d = mTarget - mx
            if (abs(d) < u * 0.02f) pickMonkeyTarget()
            else { mDir = if (d > 0) 1f else -1f; mx += mDir * min(abs(d), ms * dt) }
        }

        when (state) {
            0 -> {
                throwT -= dt
                if (throwT <= 0f && toThrow > 0) {
                    throwNut(); toThrow--; throwT = throwInterval()
                    if (host.rnd.nextFloat() < 0.35f) pickMonkeyTarget()
                    if (toThrow == 0) state = 1
                }
            }
            1 -> if (!anyNut()) {
                val bonus = 10 * level
                host.addScore(bonus)
                host.popup(w * 0.5f, host.h * 0.42f, "WAVE CLEAR +$bonus", theme.accent)
                host.sfx(4)
                level++; waveLabel = "WAVE $level"
                prepareWave(); state = 2; pauseT = 1.3f
            }
            2 -> {
                pauseT -= dt
                if (pauseT <= 0f) {
                    state = 0
                    host.popup(w * 0.5f, host.h * 0.36f, waveLabel, theme.accent2)
                }
            }
        }

        // Nüsse
        val vy = fallSpeed()
        val cy = cupY
        val catchR = u * 0.07f
        for (i in 0 until MAXN) if (non[i]) {
            val py = ny[i]
            ny[i] += vy * dt
            nrot[i] += nspin[i] * dt
            if (py < cy + u * 0.03f && ny[i] >= cy - u * 0.015f && abs(nx[i] - ex) < catchR) {
                non[i] = false
                catchAnim = 1f; caughtInWave++
                if (ngold[i]) {
                    val p = 5 * level
                    host.addScore(p); host.sfx(1); host.sfx(6)
                    host.burst(nx[i], cy, theme.accent, 36)
                    host.popup(nx[i], cy - u * 0.06f, "GOLD +$p", theme.accent)
                    host.shake(0.15f)
                } else {
                    host.addScore(level); host.sfx(0)
                    host.burst(nx[i], cy, 0xFFE6C08A.toInt(), 10)
                    host.popup(nx[i], cy - u * 0.05f, "+$level", 0xFFFFFFFF.toInt())
                }
            } else if (ny[i] > groundY - u * 0.015f) {
                non[i] = false
                if (ngold[i]) {
                    host.burst(nx[i], groundY, theme.accent, 12); host.sfx(7)
                } else {
                    missed(i)
                    if (dead) return
                    break
                }
            }
        }
    }

    private fun missed(i: Int) {
        val u = host.u
        lives--
        host.burst(nx[i], groundY, 0xFFB5742E.toInt(), 28)
        host.shake(0.55f); host.sfx(2)
        sadAnim = 1f; laughAnim = 1f
        // alle übrigen Nüsse platzen (wie beim Vorbild)
        for (k in 0 until MAXN) if (non[k]) { non[k] = false; host.burst(nx[k], ny[k], 0xFFE6C08A.toInt(), 6) }
        if (lives <= 0) {
            dead = true
            host.sfx(5); host.shake(1f)
            host.gameOver()
            return
        }
        host.popup(mx, branchY + u * 0.06f, "HA HA!", 0xFFFF5A3C.toInt())
        level = max(1, level - 1); waveLabel = "WAVE $level"
        prepareWave(); state = 2; pauseT = 1.6f
    }

    private fun anyNut(): Boolean { for (i in 0 until MAXN) if (non[i]) return true; return false }

    private fun pickMonkeyTarget() {
        val w = host.w
        val lo = w * 0.1f; val hi = w * 0.9f
        var tg = lo + host.rnd.nextFloat() * (hi - lo)
        // gelegentlich kurze, fiese Richtungswechsel
        if (host.rnd.nextFloat() < 0.4f) tg = (mx + (host.rnd.nextFloat() - 0.5f) * host.u * 0.8f).coerceIn(lo, hi)
        mTarget = tg
    }

    private fun throwNut() {
        for (i in 0 until MAXN) if (!non[i]) {
            non[i] = true
            nx[i] = mx + mDir * host.u * 0.02f
            ny[i] = branchY + host.u * 0.03f
            nrot[i] = host.rnd.nextFloat() * 360f
            nspin[i] = (host.rnd.nextFloat() - 0.5f) * 600f
            ngold[i] = level >= 2 && host.rnd.nextFloat() < 0.06f
            throwAnim = 1f
            host.sfx(3)
            return
        }
    }

    // ---------------------------------------------------------------- Steuerung
    private fun clampEle(x: Float) = x.coerceIn(host.u * 0.28f, host.w - host.u * 0.28f)

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (dragId == -1) { dragId = id; dragStartX = x; eleStartX = exTarget }
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != dragId) return
        exTarget = clampEle(eleStartX + (x - dragStartX) * 1.35f)
        // Anker nachziehen, wenn am Rand geklemmt – so reagiert die Gegenrichtung sofort
        val raw = eleStartX + (x - dragStartX) * 1.35f
        if (raw != exTarget) { eleStartX = exTarget; dragStartX = x }
    }

    override fun touchUp(id: Int, x: Float, y: Float) { if (id == dragId) dragId = -1 }

    // ---------------------------------------------------------------- Rendern
    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val u = host.u
        val time = t

        // Himmel
        fill.shader = skyShader; c.drawRect(0f, 0f, w, h, fill); fill.shader = null

        // Sonne mit drehenden Strahlen
        val sx = w * 0.16f; val sy = h * 0.36f
        fill.shader = sunShader; c.drawCircle(sx, sy, u * 0.2f, fill); fill.shader = null
        stroke.color = 0x66FFE27A; stroke.strokeWidth = u * 0.018f
        c.save(); c.translate(sx, sy); c.rotate(time * 12f)
        for (k in 0 until 12) { c.drawLine(0f, u * 0.11f, 0f, u * 0.17f, stroke); c.rotate(30f) }
        c.restore()
        fill.color = 0xFFFFE066.toInt(); c.drawCircle(sx, sy, u * 0.085f, fill)

        // Wolken
        for (k in 0 until 3) {
            val cx = ((k * 0.37f + time * (0.012f + k * 0.004f)) % 1.2f - 0.1f) * w
            val cy = h * (0.3f + k * 0.07f)
            fill.color = 0xD0FFFFFF.toInt()
            c.drawCircle(cx, cy, u * 0.035f, fill)
            c.drawCircle(cx + u * 0.04f, cy - u * 0.015f, u * 0.045f, fill)
            c.drawCircle(cx + u * 0.085f, cy, u * 0.032f, fill)
            oval.set(cx - u * 0.03f, cy - u * 0.005f, cx + u * 0.11f, cy + u * 0.03f); c.drawOval(oval, fill)
        }

        // Hügel
        fill.color = 0xFFD9B27A.toInt(); c.drawPath(hillPath, fill)

        // Zirkuszelt (gestreift)
        drawTent(c)

        fill.color = 0xFFCFA25E.toInt(); c.drawPath(hillPath2, fill)

        // Akazien im Hintergrund
        drawAcacia(c, w * 0.36f, h * 0.8f, 0.75f)
        drawAcacia(c, w * 0.82f, h * 0.79f, 0.6f)
        drawAcacia(c, w * 0.05f, h * 0.81f, 0.55f)

        // Boden
        fill.shader = groundShader; c.drawRect(0f, h * 0.8f, w, h, fill); fill.shader = null
        stroke.color = 0x55A86A2A; stroke.strokeWidth = u * 0.006f
        var gx = u * 0.03f
        var gi = 0
        while (gx < w) {
            val gy = h * (0.84f + ((gi * 37) % 13) / 130f)
            val sway = sin(time * 2f + gi) * u * 0.006f
            c.drawLine(gx, gy, gx - u * 0.01f + sway, gy - u * 0.03f, stroke)
            c.drawLine(gx, gy, gx + u * 0.012f + sway, gy - u * 0.025f, stroke)
            gx += u * 0.13f; gi++
        }

        // Wimpelkette (Zirkus) oben – nur Deko
        drawBunting(c)

        // Ast mit Blättern
        drawBranch(c)

        // Affe
        drawMonkey(c)

        // Schatten des Elefanten
        fill.color = 0x40703E10
        oval.set(ex - u * 0.3f, groundY - u * 0.02f, ex + u * 0.03f, groundY + u * 0.025f); c.drawOval(oval, fill)

        // Nüsse
        for (i in 0 until MAXN) if (non[i]) drawNut(c, nx[i], ny[i], nrot[i], ngold[i])

        // Fallhilfe: zarter Schatten der nächsten Nuss am Boden
        // (nicht nötig – Spiel bleibt klar lesbar)

        drawElephant(c)

        // Leben + Welle
        for (k in 0 until 3) {
            c.save(); c.translate(w * 0.03f + k * u * 0.085f, h * 0.17f)
            val beat = if (k < lives) 1f + sin(time * 6f + k) * 0.06f else 1f
            c.scale(beat, beat)
            fill.color = if (k < lives) 0xFFE8344E.toInt() else 0x55FFFFFF
            c.drawPath(heartPath, fill)
            stroke.color = 0xFF7A1424.toInt(); stroke.strokeWidth = u * 0.006f
            c.drawPath(heartPath, stroke)
            c.restore()
        }
        text.textSize = u * 0.045f
        text.color = 0xFF6B2D17.toInt()
        c.drawText(waveLabel, w * 0.03f - u * 0.03f + u * 0.003f, h * 0.25f + u * 0.003f, text)
        text.color = 0xFFFFF3D6.toInt()
        c.drawText(waveLabel, w * 0.03f - u * 0.03f, h * 0.25f, text)
    }

    private fun drawTent(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h
        val tx = w * 0.62f; val ty = h * 0.74f; val tw = u * 0.16f
        fill.color = 0xFFF5ECD7.toInt(); c.drawPath(tentPath, fill)
        c.save(); c.clipPath(tentPath)
        fill.color = 0xFFD8382C.toInt()
        var k = -4
        while (k <= 4) {
            path.reset()
            path.moveTo(tx, ty - u * 0.19f)
            path.lineTo(tx + k * tw * 0.25f - tw * 0.06f, ty + u * 0.01f)
            path.lineTo(tx + k * tw * 0.25f + tw * 0.06f, ty + u * 0.01f)
            path.close(); c.drawPath(path, fill)
            k += 2
        }
        c.restore()
        stroke.color = 0xFF8E2A1C.toInt(); stroke.strokeWidth = u * 0.004f
        c.drawLine(tx, ty - u * 0.19f, tx, ty - u * 0.24f, stroke)
        fill.color = 0xFFFFC93C.toInt()
        path.reset(); path.moveTo(tx, ty - u * 0.24f); path.lineTo(tx + u * 0.035f + sin(t * 5f) * u * 0.005f, ty - u * 0.225f); path.lineTo(tx, ty - u * 0.21f); path.close()
        c.drawPath(path, fill)
        fill.color = 0xFF5A2312.toInt()
        oval.set(tx - u * 0.025f, ty - u * 0.05f, tx + u * 0.025f, ty + u * 0.01f); c.drawOval(oval, fill)
    }

    private fun drawAcacia(c: Canvas, x: Float, y: Float, s: Float) {
        val u = host.u * s
        stroke.color = 0xFF6E4A2A.toInt(); stroke.strokeWidth = u * 0.025f
        c.drawLine(x, y, x, y - u * 0.2f, stroke)
        stroke.strokeWidth = u * 0.016f
        c.drawLine(x, y - u * 0.15f, x - u * 0.1f, y - u * 0.27f, stroke)
        c.drawLine(x, y - u * 0.17f, x + u * 0.11f, y - u * 0.28f, stroke)
        c.drawLine(x, y - u * 0.2f, x + u * 0.01f, y - u * 0.29f, stroke)
        fill.color = 0xFF5E8C3A.toInt()
        oval.set(x - u * 0.24f, y - u * 0.33f, x + u * 0.26f, y - u * 0.25f); c.drawOval(oval, fill)
        fill.color = 0xFF79A84A.toInt()
        oval.set(x - u * 0.18f, y - u * 0.355f, x + u * 0.18f, y - u * 0.29f); c.drawOval(oval, fill)
    }

    private fun drawBunting(c: Canvas) {
        val u = host.u; val w = host.w
        val y0 = host.h * 0.035f
        stroke.color = 0xAA6B2D17.toInt(); stroke.strokeWidth = u * 0.004f
        val colors = intArrayColors
        var x = 0f; var k = 0
        val step = u * 0.075f
        while (x < w) {
            val sag = sin((x / w) * 3.14159f * 4f).let { it * it } * u * 0.025f
            val sagN = sin(((x + step) / w) * 3.14159f * 4f).let { it * it } * u * 0.025f
            c.drawLine(x, y0 + sag, x + step, y0 + sagN, stroke)
            c.save(); c.translate(x + step * 0.17f, y0 + sag + u * 0.003f)
            c.rotate(sin(t * 3f + k * 0.7f) * 6f)
            fill.color = colors[k % colors.size]; c.drawPath(flagPath, fill)
            c.restore()
            x += step; k++
        }
    }

    private val intArrayColors = intArrayOf(
        0xFFE8344E.toInt(), 0xFFFFC93C.toInt(), 0xFF3FC1C9.toInt(), 0xFF7C4DFF.toInt(), 0xFF5BBF4A.toInt()
    )

    private fun drawBranch(c: Canvas) {
        val u = host.u; val w = host.w
        val by = branchY
        // Ast
        stroke.color = 0xFF5C3A1E.toInt(); stroke.strokeWidth = u * 0.03f
        path.reset(); path.moveTo(-u * 0.05f, by + u * 0.01f)
        path.cubicTo(w * 0.3f, by - u * 0.012f, w * 0.6f, by + u * 0.015f, w + u * 0.05f, by - u * 0.005f)
        c.drawPath(path, stroke)
        stroke.color = 0xFF7A5230.toInt(); stroke.strokeWidth = u * 0.008f
        c.drawPath(path, stroke)
        // Blätterbüschel
        var x = u * 0.05f; var k = 0
        while (x < w) {
            val yy = by - u * 0.035f + ((k * 29) % 7) * u * 0.003f
            fill.color = if (k % 2 == 0) 0xFF5E8C3A.toInt() else 0xFF79A84A.toInt()
            oval.set(x - u * 0.09f, yy - u * 0.03f, x + u * 0.09f, yy + u * 0.015f); c.drawOval(oval, fill)
            x += u * 0.16f; k++
        }
    }

    private fun drawMonkey(c: Canvas) {
        val u = host.u
        val by = branchY
        val bounce = if (laughAnim > 0f) abs(sin(laughAnim * 30f)) * u * 0.02f else abs(sin(t * 8f)) * u * 0.004f
        val x = mx; val y = by - bounce
        // Schwanz
        stroke.color = 0xFF7A4A22.toInt(); stroke.strokeWidth = u * 0.009f
        path.reset(); path.moveTo(x - mDir * u * 0.02f, y - u * 0.02f)
        val sw = sin(t * 3f) * u * 0.02f
        path.cubicTo(x - mDir * u * 0.06f, y + u * 0.02f, x - mDir * u * 0.02f + sw, y + u * 0.08f, x - mDir * u * 0.06f + sw, y + u * 0.09f)
        c.drawPath(path, stroke)
        // Körper
        fill.color = 0xFF8B5A2B.toInt()
        oval.set(x - u * 0.032f, y - u * 0.075f, x + u * 0.032f, y + u * 0.005f); c.drawOval(oval, fill)
        fill.color = 0xFFE3B98A.toInt()
        oval.set(x - u * 0.018f, y - u * 0.06f, x + u * 0.018f, y - u * 0.005f); c.drawOval(oval, fill)
        // Beine baumeln
        stroke.color = 0xFF8B5A2B.toInt(); stroke.strokeWidth = u * 0.011f
        val leg = sin(t * 6f) * u * 0.008f
        c.drawLine(x - u * 0.015f, y, x - u * 0.02f + leg, y + u * 0.035f, stroke)
        c.drawLine(x + u * 0.015f, y, x + u * 0.02f - leg, y + u * 0.035f, stroke)
        // Arme: einer am Ast, einer wirft
        c.drawLine(x - mDir * u * 0.025f, y - u * 0.055f, x - mDir * u * 0.045f, y - u * 0.0f, stroke)
        val ax = x + mDir * u * (0.03f + 0.015f * throwAnim)
        val ay = y - u * 0.055f + throwAnim * u * 0.06f - (1f - throwAnim) * u * 0.02f
        c.drawLine(x + mDir * u * 0.025f, y - u * 0.055f, ax, ay, stroke)
        if (state == 0 && throwT < 0.25f && toThrow > 0) drawNut(c, ax, ay, 0f, false, 0.7f)
        // Kopf
        val hx = x; val hy = y - u * 0.1f
        fill.color = 0xFF8B5A2B.toInt()
        c.drawCircle(hx - u * 0.035f, hy, u * 0.015f, fill)
        c.drawCircle(hx + u * 0.035f, hy, u * 0.015f, fill)
        c.drawCircle(hx, hy, u * 0.034f, fill)
        fill.color = 0xFFE3B98A.toInt()
        c.drawCircle(hx - u * 0.035f, hy, u * 0.008f, fill)
        c.drawCircle(hx + u * 0.035f, hy, u * 0.008f, fill)
        oval.set(hx - u * 0.025f, hy - u * 0.018f, hx + u * 0.025f, hy + u * 0.03f); c.drawOval(oval, fill)
        // Augen
        fill.color = 0xFF2A1408.toInt()
        val look = mDir * u * 0.003f
        c.drawCircle(hx - u * 0.011f + look, hy - u * 0.004f, u * 0.0055f, fill)
        c.drawCircle(hx + u * 0.011f + look, hy - u * 0.004f, u * 0.0055f, fill)
        // Grinsen
        stroke.color = 0xFF2A1408.toInt(); stroke.strokeWidth = u * 0.004f
        oval.set(hx - u * 0.014f, hy + u * 0.0f, hx + u * 0.014f, hy + u * (0.02f + laughAnim * 0.01f))
        stroke.style = Paint.Style.STROKE
        c.drawArc(oval, 10f, 160f, false, stroke)
        // kleiner Zirkushut
        fill.color = 0xFF3FC1C9.toInt()
        path.reset(); path.moveTo(hx - u * 0.015f, hy - u * 0.028f); path.lineTo(hx + u * 0.004f, hy - u * 0.068f); path.lineTo(hx + u * 0.02f, hy - u * 0.024f); path.close()
        c.drawPath(path, fill)
        fill.color = 0xFFFFC93C.toInt(); c.drawCircle(hx + u * 0.004f, hy - u * 0.068f, u * 0.007f, fill)
    }

    private fun drawNut(c: Canvas, x: Float, y: Float, rot: Float, gold: Boolean, scale: Float = 1f) {
        val u = host.u * scale
        c.save(); c.translate(x, y); c.rotate(rot)
        val base = if (gold) 0xFFFFC93C.toInt() else 0xFFD9A86A.toInt()
        val dark = if (gold) 0xFFC98A00.toInt() else 0xFF9C6B34.toInt()
        fill.color = base
        oval.set(-u * 0.028f, -u * 0.018f, u * 0.002f, u * 0.018f); c.drawOval(oval, fill)
        oval.set(-u * 0.004f, -u * 0.016f, u * 0.028f, u * 0.016f); c.drawOval(oval, fill)
        stroke.color = dark; stroke.strokeWidth = u * 0.004f
        oval.set(-u * 0.028f, -u * 0.018f, u * 0.002f, u * 0.018f); c.drawOval(oval, stroke)
        oval.set(-u * 0.004f, -u * 0.016f, u * 0.028f, u * 0.016f); c.drawOval(oval, stroke)
        fill.color = base
        oval.set(-u * 0.012f, -u * 0.012f, u * 0.012f, u * 0.012f); c.drawOval(oval, fill)
        fill.color = dark
        c.drawCircle(-u * 0.016f, -u * 0.005f, u * 0.0025f, fill)
        c.drawCircle(-u * 0.012f, u * 0.007f, u * 0.0025f, fill)
        c.drawCircle(u * 0.014f, -u * 0.004f, u * 0.0025f, fill)
        c.drawCircle(u * 0.017f, u * 0.006f, u * 0.0025f, fill)
        c.restore()
        if (gold) {
            val g = 0.6f + 0.4f * sin(t * 14f)
            stroke.color = 0xFFFFFFFF.toInt(); stroke.strokeWidth = u * 0.004f
            val r = u * 0.04f * g
            c.drawLine(x + u * 0.02f - r, y - u * 0.02f, x + u * 0.02f + r, y - u * 0.02f, stroke)
            c.drawLine(x + u * 0.02f, y - u * 0.02f - r, x + u * 0.02f, y - u * 0.02f + r, stroke)
        }
    }

    private fun drawElephant(c: Canvas) {
        val u = host.u
        val gy = groundY
        val x = ex
        val tilt = (exVel / u * 1.2f).coerceIn(-6f, 6f)
        val squash = catchAnim * 0.06f
        c.save()
        c.rotate(tilt, x - u * 0.14f, gy)
        c.scale(1f + squash, 1f - squash, x - u * 0.14f, gy)

        val grey = 0xFF8FA3B8.toInt(); val greyD = 0xFF6C7F94.toInt()
        // Beine (hinten dunkler)
        val lift = u * 0.012f
        val p1 = sin(walkPh).coerceAtLeast(0f) * lift
        val p2 = sin(walkPh + 3.14159f).coerceAtLeast(0f) * lift
        fill.color = greyD
        rr(c, x - u * 0.235f, gy - u * 0.11f - p2, x - u * 0.195f, gy - p2)
        rr(c, x - u * 0.105f, gy - u * 0.11f - p1, x - u * 0.065f, gy - p1)
        fill.color = grey
        rr(c, x - u * 0.205f, gy - u * 0.11f - p1, x - u * 0.165f, gy - p1)
        rr(c, x - u * 0.075f, gy - u * 0.11f - p2, x - u * 0.035f, gy - p2)
        fill.color = 0xFFDDE5EE.toInt()
        for (k in 0 until 2) {
            val lx = if (k == 0) x - u * 0.205f else x - u * 0.075f
            val pp = if (k == 0) p1 else p2
            oval.set(lx + u * 0.004f, gy - u * 0.012f - pp, lx + u * 0.036f, gy - u * 0.002f - pp); c.drawOval(oval, fill)
        }
        // Schwanz
        stroke.color = greyD; stroke.strokeWidth = u * 0.008f
        val tw = sin(t * 7f) * u * 0.01f
        c.drawLine(x - u * 0.265f, gy - u * 0.15f, x - u * 0.29f + tw, gy - u * 0.09f, stroke)
        fill.color = 0xFF4E5C6C.toInt(); c.drawCircle(x - u * 0.29f + tw, gy - u * 0.088f, u * 0.009f, fill)
        // Körper
        fill.color = grey
        oval.set(x - u * 0.275f, gy - u * 0.24f, x - u * 0.02f, gy - u * 0.07f); c.drawOval(oval, fill)
        // Zirkusdecke
        fill.color = 0xFFD8382C.toInt()
        path.reset()
        path.moveTo(x - u * 0.22f, gy - u * 0.225f)
        path.lineTo(x - u * 0.09f, gy - u * 0.225f)
        path.lineTo(x - u * 0.08f, gy - u * 0.12f)
        path.lineTo(x - u * 0.155f, gy - u * 0.1f)
        path.lineTo(x - u * 0.23f, gy - u * 0.12f)
        path.close(); c.drawPath(path, fill)
        stroke.color = 0xFFFFC93C.toInt(); stroke.strokeWidth = u * 0.007f
        c.drawLine(x - u * 0.23f, gy - u * 0.12f, x - u * 0.155f, gy - u * 0.1f, stroke)
        c.drawLine(x - u * 0.155f, gy - u * 0.1f, x - u * 0.08f, gy - u * 0.12f, stroke)
        drawStar(c, x - u * 0.155f, gy - u * 0.165f, u * 0.028f)
        // Kopf
        val hx = x - u * 0.035f; val hy = gy - u * 0.215f
        fill.color = grey; c.drawCircle(hx, hy, u * 0.072f, fill)
        // Rüssel (hochgebogen zum Becher)
        val cy = cupY
        stroke.color = grey; stroke.strokeWidth = u * 0.04f
        val wig = sin(t * 4f) * u * 0.006f
        path.reset()
        path.moveTo(hx + u * 0.04f, hy + u * 0.02f)
        path.cubicTo(x + u * 0.09f, hy + u * 0.0f, x + u * 0.08f + wig, cy + u * 0.09f, x, cy + u * 0.035f)
        c.drawPath(path, stroke)
        stroke.color = greyD; stroke.strokeWidth = u * 0.004f
        for (k in 0 until 3) {
            val yy = hy - u * (0.03f + k * 0.035f)
            c.drawLine(x + u * 0.035f + wig * 0.5f, yy, x + u * 0.07f + wig * 0.5f, yy + u * 0.006f, stroke)
        }
        // Stoßzahn
        stroke.color = 0xFFFFF8E8.toInt(); stroke.strokeWidth = u * 0.012f
        c.drawLine(hx + u * 0.035f, hy + u * 0.04f, hx + u * 0.065f, hy + u * 0.035f, stroke)
        // Ohr (flattert)
        val flap = sin(t * 5f) * u * 0.006f + catchAnim * u * 0.012f
        fill.color = greyD
        oval.set(hx - u * 0.1f - flap, hy - u * 0.06f, hx - u * 0.005f, hy + u * 0.07f); c.drawOval(oval, fill)
        fill.color = 0xFFF2A7B8.toInt()
        oval.set(hx - u * 0.085f - flap, hy - u * 0.04f, hx - u * 0.02f, hy + u * 0.05f); c.drawOval(oval, fill)
        // Auge
        val ey = hy - u * 0.02f; val exx = hx + u * 0.028f
        if (sadAnim > 0.5f) {
            stroke.color = 0xFF1E2630.toInt(); stroke.strokeWidth = u * 0.006f
            c.drawLine(exx - u * 0.012f, ey - u * 0.004f, exx + u * 0.01f, ey + u * 0.004f, stroke)
            fill.color = 0xFF6EC6FF.toInt(); c.drawCircle(exx + u * 0.004f, ey + u * 0.02f + (1f - sadAnim) * u * 0.06f, u * 0.006f, fill)
        } else {
            fill.color = 0xFF1E2630.toInt(); c.drawCircle(exx, ey, u * 0.011f, fill)
            fill.color = 0xFFFFFFFF.toInt(); c.drawCircle(exx + u * 0.004f, ey - u * 0.004f, u * 0.004f, fill)
            fill.color = 0x66F28AA0; c.drawCircle(exx + u * 0.0f, ey + u * 0.03f, u * 0.012f, fill)
        }
        // Fes-Hütchen
        fill.color = 0xFFD8382C.toInt()
        path.reset()
        path.moveTo(hx - u * 0.03f, hy - u * 0.06f)
        path.lineTo(hx - u * 0.022f, hy - u * 0.11f)
        path.lineTo(hx + u * 0.018f, hy - u * 0.11f)
        path.lineTo(hx + u * 0.026f, hy - u * 0.06f)
        path.close(); c.drawPath(path, fill)
        stroke.color = 0xFFFFC93C.toInt(); stroke.strokeWidth = u * 0.004f
        c.drawLine(hx - u * 0.002f, hy - u * 0.11f, hx + u * 0.03f + sin(t * 6f) * u * 0.008f, hy - u * 0.08f, stroke)
        fill.color = 0xFFFFC93C.toInt(); c.drawCircle(hx + u * 0.03f + sin(t * 6f) * u * 0.008f, hy - u * 0.078f, u * 0.007f, fill)

        // Becher an der Rüsselspitze (rot-weiß gestreift)
        val cupTop = cy - u * 0.015f
        val cw = u * 0.045f * (1f + catchAnim * 0.15f)
        path.reset()
        path.moveTo(x - cw, cupTop); path.lineTo(x + cw, cupTop)
        path.lineTo(x + cw * 0.6f, cy + u * 0.04f); path.lineTo(x - cw * 0.6f, cy + u * 0.04f); path.close()
        fill.color = 0xFFFFF8E8.toInt(); c.drawPath(path, fill)
        c.save(); c.clipPath(path)
        fill.color = 0xFFD8382C.toInt()
        var sx = x - cw
        while (sx < x + cw) { c.drawRect(sx, cupTop, sx + cw * 0.25f, cy + u * 0.05f, fill); sx += cw * 0.5f }
        c.restore()
        fill.color = 0xFFFFC93C.toInt()
        oval.set(x - cw * 1.05f, cupTop - u * 0.008f, x + cw * 1.05f, cupTop + u * 0.008f); c.drawOval(oval, fill)
        fill.color = grey; c.drawCircle(x, cy + u * 0.04f, u * 0.02f, fill)
        c.restore()
    }

    private fun drawStar(c: Canvas, x: Float, y: Float, r: Float) {
        path.reset()
        for (k in 0 until 10) {
            val a = -1.5708f + k * 0.62832f
            val rr = if (k % 2 == 0) r else r * 0.45f
            val px = x + kotlin.math.cos(a) * rr; val py = y + sin(a) * rr
            if (k == 0) path.moveTo(px, py) else path.lineTo(px, py)
        }
        path.close()
        fill.color = 0xFFFFC93C.toInt(); c.drawPath(path, fill)
    }

    private fun rr(c: Canvas, l: Float, tp: Float, r: Float, b: Float) {
        oval.set(l, tp, r, b); c.drawRoundRect(oval, host.u * 0.015f, host.u * 0.015f, fill)
    }
}
