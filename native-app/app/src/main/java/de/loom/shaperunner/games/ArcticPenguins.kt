package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Arctic Penguins – inspiriert von Tiny Wings (2011).
 * Halten = schwer (rutscht schneller bergab, klebt am Hang), Loslassen = leicht (hebt an Kuppen ab).
 * Saubere Landungen auf Abwärtshängen geben Schwung, die Nacht von links darf ihn nicht einholen.
 */
class ArcticPenguins : MiniGame() {
    override val info = GameInfo(
        28, "arcticpenguins", "Arctic Penguins", "Tiny Wings (2011)",
        "Halten zum Rutschen, loslassen zum Fliegen – lande sanft auf Abhängen.",
        "Hold to dive and slide, release to fly – land smoothly on downhill slopes."
    )
    override val theme = Theme(
        0xFF1B1640.toInt(), 0xCC2A2358.toInt(), 0xFFF4F8FF.toInt(),
        0xFF7CF5C4.toInt(), 0xFFFF9E7A.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 112f, bpmMax = 150f, root = 62, scale = Scales.PENTA_MAJOR,
        progression = intArrayOf(0, 3, 5, 4, 0, 3, 1, 4),
        leadWave = Wave.SINE, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.SHUFFLE, bassStyle = BassStyle.OOMPAH,
        swing = 0.25f, density = 0.6f, leadOctave = 1, echo = 0.3f, vibrato = 0.25f, seed = 1107
    )
    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 1046f, 1046f, 0.28f, 0.28f, arp = intArrayOf(0, 4, 7, 12)),      // 0 perfekte Landung
        SfxDef(Wave.NOISE, 420f, 90f, 0.22f, 0.32f, noise = 0.8f, crush = 0.3f),          // 1 harte Landung
        SfxDef(Wave.NOISE, 500f, 2200f, 0.18f, 0.12f, noise = 0.6f),                      // 2 Abheben (Wusch)
        SfxDef(Wave.PULSE25, 784f, 784f, 0.45f, 0.24f, arp = intArrayOf(0, 4, 7, 12, 16, 19)), // 3 Fieber
        SfxDef(Wave.TRI, 240f, 170f, 0.16f, 0.26f),                                       // 4 Nacht naht (Herzschlag)
        SfxDef(Wave.TRI, 660f, 110f, 0.9f, 0.32f, vibrato = 0.4f),                        // 5 Spielende
        SfxDef(Wave.SINE, 1318f, 1318f, 0.3f, 0.22f, arp = intArrayOf(0, 7, 12))          // 6 Meilenstein
    )

    // ---------- Paints / Shapes ----------
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val skyPaint = Paint()
    private val seaPaint = Paint()
    private val groundPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sunPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val nightEdgePaint = Paint()
    private val leftGlowPaint = Paint()
    private val nightMatrix = Matrix()
    private val path = Path()
    private val path2 = Path()
    private val rect = RectF()

    // ---------- Terrain (Kuppen/Täler, Kosinus-Interpolation) ----------
    private val KN = 64
    private val kx = FloatArray(KN)
    private val ky = FloatArray(KN)
    private var kn = 0
    private var hint = 0
    private var crestNext = true
    private var hillCount = 0
    private var gY = 0f
    private var gS = 0f

    // ---------- Pinguin ----------
    private var px = 0f; private var py = 0f
    private var vx = 0f; private var vy = 0f; private var vt = 0f
    private var onGround = true
    private var airTime = 0f
    private var touches = 0
    private var streak = 0
    private var fever = 0f
    private var squash = 0f
    private var angle = 0f
    private var landFx = 0f

    // ---------- Welt ----------
    private var t = 0f
    private var dead = false
    private var nightX = 0f
    private var nightV = 0f
    private var gap = 0f
    private var warnT = 0f
    private var camX = 0f
    private var zoom = 1f
    private var distAcc = 0f
    private var meters = 0
    private var nextMilestone = 250
    private var g = 0f

    // Hintergrund-Deko
    private val STARS = 70
    private val starX = FloatArray(STARS); private val starY = FloatArray(STARS); private val starP = FloatArray(STARS)
    private val PEAKS = 10
    private val peakX = FloatArray(PEAKS); private val peakH = FloatArray(PEAKS)
    private val FLOES = 7
    private val floeX = FloatArray(FLOES); private val floeY = FloatArray(FLOES); private val floeW = FloatArray(FLOES)
    private val FLAKES = 45
    private val flakeX = FloatArray(FLAKES); private val flakeY = FloatArray(FLAKES); private val flakeS = FloatArray(FLAKES)
    // Schneespritzer
    private val SP = 48
    private val spX = FloatArray(SP); private val spY = FloatArray(SP); private val spVX = FloatArray(SP); private val spVY = FloatArray(SP); private val spL = FloatArray(SP)
    private var spTimer = 0f
    // Fieber-Spur
    private val TR = 22
    private val trX = FloatArray(TR); private val trY = FloatArray(TR)
    private var trHead = 0

    private val colBody = 0xFF1C2333.toInt()
    private val colBelly = 0xFFF8FBFF.toInt()
    private val colBeak = 0xFFFFA33A.toInt()
    private val colScarf = 0xFFFF5D73.toInt()
    private val colNight = 0xFF070818.toInt()

    // =====================================================================
    override fun reset() {
        val u = host.u; val h = host.h; val w = host.w
        g = u * 2.4f
        t = 0f; dead = false
        touches = 0; streak = 0; fever = 0f; squash = 0f; landFx = 0f
        distAcc = 0f; meters = 0; nextMilestone = 250
        zoom = 1f

        // Shader (Allokation nur hier)
        skyPaint.shader = LinearGradient(0f, 0f, 0f, h * 0.72f,
            intArrayOf(0xFF120E33.toInt(), 0xFF2E2061.toInt(), 0xFF6B3F86.toInt(), 0xFFE07D8C.toInt(), 0xFFFFB98A.toInt()),
            floatArrayOf(0f, 0.35f, 0.62f, 0.85f, 1f), Shader.TileMode.CLAMP)
        seaPaint.shader = LinearGradient(0f, h * 0.6f, 0f, h,
            0xFF3C3E78.toInt(), 0xFF0F1838.toInt(), Shader.TileMode.CLAMP)
        groundPaint.shader = LinearGradient(0f, h * 0.42f, 0f, h * 1.05f,
            intArrayOf(0xFFFFFFFF.toInt(), 0xFFE4EEFF.toInt(), 0xFFB5C6EE.toInt(), 0xFF8C9CD6.toInt()),
            floatArrayOf(0f, 0.35f, 0.75f, 1f), Shader.TileMode.CLAMP)
        sunPaint.shader = RadialGradient(0f, 0f, u * 0.32f,
            intArrayOf(0xFFFFE2A8.toInt(), 0xCCFFA070.toInt(), 0x33FF7A80, 0x00FF7A80),
            floatArrayOf(0f, 0.3f, 0.6f, 1f), Shader.TileMode.CLAMP)
        nightEdgePaint.shader = LinearGradient(0f, 0f, u * 0.5f, 0f,
            0xF0070818.toInt(), 0x00070818, Shader.TileMode.CLAMP)
        leftGlowPaint.shader = LinearGradient(0f, 0f, u * 0.35f, 0f,
            0xFF0A0B22.toInt(), 0x000A0B22, Shader.TileMode.CLAMP)

        val r = host.rnd
        for (i in 0 until STARS) { starX[i] = r.nextFloat() * w; starY[i] = r.nextFloat() * h * 0.5f; starP[i] = r.nextFloat() * 6.28f }
        for (i in 0 until PEAKS) { peakX[i] = (i + r.nextFloat() * 0.6f) * (u * 0.42f); peakH[i] = u * (0.08f + r.nextFloat() * 0.14f) }
        for (i in 0 until FLOES) { floeX[i] = r.nextFloat() * u * 5f; floeY[i] = h * (0.63f + r.nextFloat() * 0.1f); floeW[i] = u * (0.06f + r.nextFloat() * 0.1f) }
        for (i in 0 until FLAKES) { flakeX[i] = r.nextFloat() * w; flakeY[i] = r.nextFloat() * h; flakeS[i] = 0.4f + r.nextFloat() }
        spL.fill(0f); spTimer = 0f

        // Terrain: Start auf einer Kuppe, dann bergab
        kn = 0; hint = 0; hillCount = 0
        kx[0] = -u * 3f; ky[0] = h * 0.62f
        kx[1] = -u * 1.2f; ky[1] = h * 0.6f
        kx[2] = u * 0.0f; ky[2] = h * 0.56f
        kn = 3; crestNext = false
        px = u * 0.05f
        ground(px)
        py = gY
        vt = u * 0.9f; vx = vt; vy = 0f; onGround = true; airTime = 0f; angle = 0f
        camX = px - 0.28f * w
        ensureTerrain()

        nightX = px - u * 1.6f
        nightV = 0f; gap = px - nightX; warnT = 0f
        for (i in 0 until TR) { trX[i] = px; trY[i] = py }
        trHead = 0
    }

    private fun genHill() {
        val u = host.u; val h = host.h; val r = host.rnd
        if (kn >= KN) shiftTerrain()
        val d = min(1f, hillCount / 70f)
        val halfW = u * (0.55f + r.nextFloat() * 0.45f) * (1f + 0.55f * d)
        var amp = u * (0.07f + r.nextFloat() * 0.06f + 0.11f * d)
        if (hillCount % 9 == 8) amp *= 1.45f
        val base = h * 0.72f
        val y = if (crestNext) base - amp else base + amp
        kx[kn] = kx[kn - 1] + halfW
        ky[kn] = y.coerceIn(h * 0.42f, h * 0.97f)
        kn++
        crestNext = !crestNext
        if (crestNext) hillCount++
    }

    private fun shiftTerrain() {
        System.arraycopy(kx, 1, kx, 0, kn - 1)
        System.arraycopy(ky, 1, ky, 0, kn - 1)
        kn--
        if (hint > 0) hint--
    }

    private fun ensureTerrain() {
        val u = host.u
        while (kn > 3 && kx[1] < camX - u * 1.5f) shiftTerrain()
        val right = camX + host.w / 0.5f + u
        while (kx[kn - 1] < right) genHill()
    }

    /** Setzt gY (Bodenhöhe) und gS (Steigung dy/dx, positiv = bergab nach rechts). */
    private fun ground(x: Float) {
        var i = hint.coerceIn(0, kn - 2)
        while (i > 0 && x < kx[i]) i--
        while (i < kn - 2 && x > kx[i + 1]) i++
        hint = i
        val x0 = kx[i]; val x1 = kx[i + 1]
        val tt = ((x - x0) / (x1 - x0)).coerceIn(0f, 1f)
        val dy = ky[i + 1] - ky[i]
        val p = PI.toFloat()
        gY = ky[i] + dy * (1f - cos(p * tt)) * 0.5f
        gS = dy * p * 0.5f * sin(p * tt) / (x1 - x0)
    }

    // =====================================================================
    override fun update(dt: Float) {
        if (dead) return
        val u = host.u; val h = host.h; val w = host.w
        t += dt
        val hold = touches > 0
        val G = g * (if (hold) 2.7f else 1f)
        val vMin = u * 0.32f
        val vMax = u * (if (fever > 0f) 5.2f else 4.4f)

        squash += ((if (hold) 1f else 0f) - squash) * min(1f, dt * 12f)
        if (fever > 0f) fever -= dt
        if (landFx > 0f) landFx -= dt

        if (onGround) {
            ground(px)
            val s = gS
            val inv = 1f / sqrt(1f + s * s)
            vt += G * s * inv * dt
            if (fever > 0f) vt += u * 0.25f * dt
            vt -= vt * 0.035f * dt
            vt = vt.coerceIn(vMin, vMax)
            vx = vt * inv; vy = vt * s * inv
            val nx = px + vx * dt
            ground(nx)
            val ballY = py + vy * dt + 0.5f * G * dt * dt
            if (!hold && ballY < gY - u * 0.0025f && vt > u * 0.7f) {
                onGround = false
                px = nx; py = ballY; vy += G * dt
                airTime = 0f
                if (vy < -u * 0.6f) host.sfx(2)
            } else {
                px = nx; py = gY
            }
            angle += (atan2(vy, vx) - angle) * min(1f, dt * 18f)
            // Schneespritzer beim schnellen Rutschen
            spTimer -= dt
            if (vt > u * 1.1f && spTimer <= 0f) { spTimer = if (hold) 0.025f else 0.06f; spawnSpray(px, py, vt) }
        } else {
            vy += G * dt
            if (vy < -u * 3.2f) vy = -u * 3.2f
            px += vx * dt; py += vy * dt
            airTime += dt
            val target = if (hold) atan2(vy, vx) else atan2(vy, vx) * 0.6f
            angle += (target - angle) * min(1f, dt * 6f)
            ground(px)
            if (py >= gY) land(u)
        }

        // Punkte für Strecke (1 Punkt je 0,1 u ≈ „Meter“)
        distAcc += max(0f, vx) * dt
        val step = u * 0.1f
        if (distAcc >= step) {
            val n = (distAcc / step).toInt()
            distAcc -= n * step
            meters += n
            host.addScore(if (fever > 0f) n * 2 else n)
            if (meters >= nextMilestone) {
                host.sfx(6)
                host.popup(px - camX, h * 0.3f, "$nextMilestone m", theme.accent)
                nextMilestone += 250
            }
        }

        // Kamera / Zoom: hohe Flüge zoomen heraus, Pinguin bleibt bei 28 % der Breite
        val zt = min(1f, (h * 0.76f) / max(h * 0.05f, h - py)).coerceAtLeast(0.5f)
        zoom += (zt - zoom) * min(1f, dt * 4f)
        camX = px - 0.28f * w / zoom
        ensureTerrain()

        // Die Nacht holt auf
        if (t > 1.8f) {
            nightV = u * min(2.1f, 0.45f + 0.0105f * (t - 1.8f))
            nightX += nightV * dt
        }
        gap = px - nightX
        if (gap > u * 3.2f) { nightX = px - u * 3.2f; gap = u * 3.2f }
        if (gap < u * 1.0f) {
            warnT -= dt
            if (warnT <= 0f) { host.sfx(4); warnT = 0.3f + 0.6f * (gap / u) }
        }
        if (gap <= 0f) {
            dead = true
            host.sfx(5)
            host.shake(0.7f)
            host.burst(0.28f * w, h + (py - h) * zoom, theme.accent, 40)
            host.gameOver()
            return
        }

        // Spur
        trHead = (trHead + 1) % TR
        trX[trHead] = px; trY[trHead] = py - u * 0.04f

        // Partikel
        for (i in 0 until SP) if (spL[i] > 0f) {
            spL[i] -= dt
            spVY[i] += g * 0.8f * dt
            spX[i] += spVX[i] * dt; spY[i] += spVY[i] * dt
        }
        for (i in 0 until FLAKES) {
            flakeY[i] += u * 0.06f * flakeS[i] * dt
            flakeX[i] -= (u * 0.05f + vx * 0.08f) * flakeS[i] * dt
            if (flakeY[i] > h) flakeY[i] -= h
            if (flakeX[i] < 0f) flakeX[i] += w
        }
    }

    private fun land(u: Float) {
        val s = gS
        val inv = 1f / sqrt(1f + s * s)
        val speed = sqrt(vx * vx + vy * vy).coerceAtLeast(1e-3f)
        val cosA = ((vx + vy * s) * inv / speed).coerceIn(-1f, 1f)
        py = gY
        onGround = true
        val sx = (px - camX) * zoom
        val sy = host.h + (py - host.h) * zoom
        if (airTime < 0.25f) {
            vt = speed * max(0.5f, cosA)
        } else {
            val airBonus = if (airTime > 0.6f) (airTime * 12f).toInt() else 0
            if (s > 0.1f && cosA > 0.95f) {
                streak++
                vt = speed + u * (0.16f + 0.04f * min(streak, 5))
                val bonus = 10 * min(streak, 8) + airBonus
                host.addScore(bonus)
                host.sfx(0)
                host.burst(sx, sy, theme.accent, 18)
                host.popup(sx, sy - u * 0.12f, if (streak > 1) "PERFECT x$streak +$bonus" else "PERFECT +$bonus", theme.accent)
                landFx = 0.35f
                if (streak >= 3 && streak % 3 == 0) {
                    fever = 5f
                    host.sfx(3)
                    host.popup(sx, sy - u * 0.24f, "FEVER!", theme.accent2)
                    host.burst(sx, sy, theme.accent2, 30)
                    nightX -= u * 0.4f
                }
            } else if (cosA > 0.78f) {
                vt = speed * cosA
                streak = 0
                if (airBonus > 0) { host.addScore(airBonus); host.popup(sx, sy - u * 0.12f, "+$airBonus", Color.WHITE) }
            } else {
                vt = speed * max(0f, cosA) * 0.55f
                streak = 0; fever = 0f
                host.sfx(1)
                host.shake(0.35f)
                host.burst(sx, sy, Color.WHITE, 22)
            }
        }
        vt = vt.coerceAtLeast(u * 0.32f)
    }

    private fun spawnSpray(x: Float, y: Float, v: Float) {
        val u = host.u
        for (k in 0 until 2) {
            var idx = -1
            for (i in 0 until SP) if (spL[i] <= 0f) { idx = i; break }
            if (idx < 0) return
            spX[idx] = x - u * 0.03f; spY[idx] = y - u * 0.005f
            spVX[idx] = -v * (0.1f + host.rnd.nextFloat() * 0.25f)
            spVY[idx] = -u * (0.25f + host.rnd.nextFloat() * 0.5f)
            spL[idx] = 0.35f + host.rnd.nextFloat() * 0.25f
        }
    }

    // =====================================================================
    override fun render(c: Canvas) {
        val u = host.u; val h = host.h; val w = host.w
        val time = t

        // Himmel
        c.drawRect(0f, 0f, w, h, skyPaint)
        // Sterne (oben, dezent)
        paint.style = Paint.Style.FILL
        for (i in 0 until STARS) {
            val a = (0.35f + 0.35f * sin(time * 2.2f + starP[i])) * (1f - starY[i] / (h * 0.55f))
            if (a <= 0.02f) continue
            paint.color = Color.argb((a * 255).toInt().coerceIn(0, 255), 255, 255, 255)
            c.drawCircle(starX[i], starY[i], u * 0.0035f, paint)
        }
        // Polarlichter
        drawAurora(c, u, w, h, time)

        // Tief stehende Sonne
        val sunX = w * 0.74f; val sunY = h * 0.6f
        c.save(); c.translate(sunX, sunY)
        c.drawCircle(0f, 0f, u * 0.32f, sunPaint)
        c.restore()
        paint.color = 0xFFFFD59A.toInt()
        c.drawCircle(sunX, sunY, u * 0.085f, paint)

        // Ferne Eisberge (Parallaxe)
        val period = PEAKS * u * 0.42f
        val off = ((camX * 0.1f) % period + period) % period
        path.reset(); path.moveTo(0f, h * 0.62f)
        var rep = -1
        while (rep < 3) {
            val bx = rep * period - off
            for (i in 0 until PEAKS) {
                val x = bx + peakX[i]
                if (x < -u * 0.6f || x > w + u * 0.6f) continue
                path.lineTo(x - u * 0.14f, h * 0.62f)
                path.lineTo(x, h * 0.62f - peakH[i])
                path.lineTo(x + u * 0.16f, h * 0.62f)
            }
            rep++
        }
        path.lineTo(w, h * 0.62f); path.lineTo(w, h); path.lineTo(0f, h); path.close()
        paint.color = 0xFF8A86C0.toInt()
        c.drawPath(path, paint)
        // Meer
        c.drawRect(0f, h * 0.62f, w, h, seaPaint)
        // Sonnenspiegelung
        paint.color = 0x55FFC08A
        for (k in 0 until 5) {
            val yy = h * (0.645f + k * 0.03f)
            val ww = u * (0.16f - k * 0.02f) * (1f + 0.15f * sin(time * 3f + k))
            c.drawRect(sunX - ww, yy, sunX + ww, yy + u * 0.006f, paint)
        }
        // Eisschollen
        val fper = u * 5f
        val foff = ((camX * 0.3f) % fper + fper) % fper
        for (i in 0 until FLOES) {
            var x = floeX[i] - foff
            if (x < -u * 0.3f) x += fper
            if (x > w + u * 0.3f) continue
            val y = floeY[i] + sin(time * 1.3f + i) * u * 0.004f
            val fw = floeW[i]
            paint.color = 0xFF2B3466.toInt()
            rect.set(x - fw, y - u * 0.002f, x + fw, y + u * 0.018f); c.drawOval(rect, paint)
            paint.color = 0xFFE8F0FF.toInt()
            path2.reset()
            path2.moveTo(x - fw, y); path2.lineTo(x - fw * 0.7f, y - u * 0.016f)
            path2.lineTo(x + fw * 0.8f, y - u * 0.014f); path2.lineTo(x + fw, y); path2.close()
            c.drawPath(path2, paint)
        }

        // ---------- Welt (mit Zoom) ----------
        c.save()
        c.translate(0f, h); c.scale(zoom, zoom); c.translate(-camX, -h)

        val left = camX - u * 0.1f
        val right = camX + w / zoom + u * 0.1f
        val stepW = u * 0.02f / zoom
        path.reset()
        var x = left
        ground(x)
        path.moveTo(x, h + u)
        path.lineTo(x, gY)
        while (x < right) {
            x += stepW
            ground(x)
            path.lineTo(x, gY)
        }
        path.lineTo(x, h + u); path.close()
        c.drawPath(path, groundPaint)
        // Schneekante
        path2.reset()
        x = left; ground(x); path2.moveTo(x, gY)
        while (x < right) { x += stepW; ground(x); path2.lineTo(x, gY) }
        stroke.color = 0xFF9FB4F0.toInt(); stroke.strokeWidth = u * 0.018f
        c.save(); c.translate(0f, u * 0.012f); c.drawPath(path2, stroke); c.restore()
        stroke.color = Color.WHITE; stroke.strokeWidth = u * 0.01f
        c.drawPath(path2, stroke)
        // Glitzer im Schnee
        paint.color = 0xCCFFFFFF.toInt()
        val sp = u * 0.37f
        var gx = (kotlin.math.floor(left / sp) + 1f) * sp
        while (gx < right) {
            ground(gx)
            val tw = sin(time * 4f + gx * 13f / u)
            if (tw > 0.6f) c.drawCircle(gx, gY + u * (0.04f + 0.03f * sin(gx * 7f / u)), u * 0.004f * tw, paint)
            gx += sp
        }

        // Fieber-Spur
        if (fever > 0f) {
            val fa = min(1f, fever)
            for (k in 1 until TR) {
                val i = (trHead - k + TR) % TR
                val a = (1f - k / TR.toFloat()) * 0.55f * fa
                paint.color = Color.argb((a * 255).toInt(), 124, 245, 196)
                c.drawCircle(trX[i], trY[i], u * 0.03f * (1f - k / (TR * 1.3f)), paint)
            }
        }
        // Schneespritzer
        paint.color = Color.WHITE
        for (i in 0 until SP) if (spL[i] > 0f) c.drawCircle(spX[i], spY[i], u * 0.008f * min(1f, spL[i] * 3f), paint)

        drawPenguin(c, u)
        c.restore()

        // ---------- Schneeflocken (Bildschirm) ----------
        paint.color = 0xAAFFFFFF.toInt()
        for (i in 0 until FLAKES) c.drawCircle(flakeX[i], flakeY[i], u * 0.004f * flakeS[i], paint)

        // ---------- Die Nacht ----------
        val nx = (nightX - camX) * zoom
        if (nx > -u * 0.5f) {
            if (nx > 0f) {
                paint.color = colNight
                c.drawRect(0f, 0f, nx, h, paint)
                c.save(); c.clipRect(0f, 0f, nx, h)
                for (i in 0 until STARS) {
                    val a = 0.5f + 0.5f * sin(time * 3f + starP[i])
                    paint.color = Color.argb((a * 200).toInt(), 200, 220, 255)
                    c.drawCircle(starX[i], (starY[i] * 1.9f) % h, u * 0.004f, paint)
                }
                c.restore()
            }
            nightMatrix.setTranslate(nx, 0f)
            nightEdgePaint.shader.setLocalMatrix(nightMatrix)
            c.drawRect(max(0f, nx), 0f, nx + u * 0.5f, h, nightEdgePaint)
        } else {
            // Nacht außerhalb: Glühen am linken Rand je nach Abstand
            val a = (1f + nx / (u * 1.6f)).coerceIn(0.15f, 1f)
            leftGlowPaint.alpha = (a * 255).toInt()
            c.drawRect(0f, 0f, u * 0.35f, h, leftGlowPaint)
            // kleiner Mond als Verfolger
            val my = h * 0.5f
            paint.color = Color.argb((a * 255).toInt(), 230, 235, 255)
            c.drawCircle(u * 0.06f, my, u * 0.028f, paint)
            paint.color = colNight
            c.drawCircle(u * 0.072f, my - u * 0.008f, u * 0.024f, paint)
        }
        // Warn-Vignette, wenn die Nacht nah ist
        if (gap < u * 1.0f && !dead) {
            val pulse = 0.5f + 0.5f * sin(time * (8f + 10f * (1f - gap / u)))
            val a = ((1f - gap / u) * 0.35f * pulse).coerceIn(0f, 0.4f)
            stroke.color = Color.argb((a * 255).toInt(), 120, 60, 200)
            stroke.strokeWidth = u * 0.06f
            c.drawRect(0f, 0f, w, h, stroke)
        }

        // Halte-Hinweis in den ersten Sekunden
        if (time < 3.5f) {
            val a = ((3.5f - time) / 1f).coerceIn(0f, 1f)
            val hx = w * 0.5f; val hy = h * 0.82f
            val pr = u * (0.035f + 0.01f * sin(time * 6f))
            paint.color = Color.argb((a * 120).toInt(), 255, 255, 255)
            c.drawCircle(hx, hy, pr * 1.8f, paint)
            paint.color = Color.argb((a * 230).toInt(), 124, 245, 196)
            c.drawCircle(hx, hy, pr, paint)
        }
    }

    private fun drawAurora(c: Canvas, u: Float, w: Float, h: Float, time: Float) {
        val n = 26
        for (b in 0 until 3) {
            path.reset()
            val baseY = h * (0.2f + b * 0.07f)
            val par = camX * (0.02f + b * 0.01f)
            for (i in 0..n) {
                val x = w * i / n
                val y = baseY + sin(i * 0.45f + time * (0.5f + b * 0.17f) + b * 1.7f - par / u) * u * 0.05f +
                        sin(i * 0.17f - time * 0.3f + b) * u * 0.03f
                if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
            }
            val col = when (b) { 0 -> 0x7CF5C4; 1 -> 0x5FD8FF; else -> 0xC88CFF }
            val pulse = 0.75f + 0.25f * sin(time * 0.9f + b * 2f)
            stroke.strokeWidth = u * 0.09f
            stroke.color = (((22 * pulse).toInt()) shl 24) or col
            c.drawPath(path, stroke)
            stroke.strokeWidth = u * 0.045f
            stroke.color = (((40 * pulse).toInt()) shl 24) or col
            c.drawPath(path, stroke)
            stroke.strokeWidth = u * 0.012f
            stroke.color = (((80 * pulse).toInt()) shl 24) or col
            c.drawPath(path, stroke)
        }
    }

    private fun drawPenguin(c: Canvas, u: Float) {
        val r = u * 0.042f
        val sq = squash
        val bw = r * (0.78f + 0.3f * sq)       // halbe Breite
        val bh = r * (2.0f - 0.45f * sq)       // Höhe
        c.save()
        c.translate(px, py)
        c.rotate(angle * 57.29578f)

        // Fieber-Glühen
        if (fever > 0f || landFx > 0f) {
            val a = if (fever > 0f) 0.35f + 0.15f * sin(t * 12f) else landFx * 1.5f
            paint.color = Color.argb((a.coerceIn(0f, 0.6f) * 255).toInt(), 124, 245, 196)
            c.drawCircle(0f, -bh * 0.5f, r * 1.8f, paint)
        }

        // Schal (flatternd, hinten)
        val wave = sin(t * 18f) * r * 0.25f
        path2.reset()
        path2.moveTo(-bw * 0.3f, -bh * 0.66f)
        path2.lineTo(-bw - r * 0.9f, -bh * 0.66f + wave)
        path2.lineTo(-bw - r * 1.1f, -bh * 0.5f + wave * 1.4f)
        path2.lineTo(-bw * 0.4f, -bh * 0.55f)
        path2.close()
        paint.color = colScarf
        c.drawPath(path2, paint)

        // Füße
        paint.color = colBeak
        rect.set(-r * 0.35f, -r * 0.12f, r * 0.25f, r * 0.1f); c.drawOval(rect, paint)
        rect.set(r * 0.05f, -r * 0.12f, r * 0.6f, r * 0.1f); c.drawOval(rect, paint)

        // Körper
        paint.color = colBody
        rect.set(-bw, -bh, bw, 0f); c.drawOval(rect, paint)
        // Bauch
        paint.color = colBelly
        rect.set(-bw * 0.2f, -bh * 0.78f, bw * 0.92f, -bh * 0.04f); c.drawOval(rect, paint)
        // Schal-Band
        paint.color = colScarf
        rect.set(-bw * 0.95f, -bh * 0.7f, bw * 0.95f, -bh * 0.58f); c.drawRoundRect(rect, r * 0.08f, r * 0.08f, paint)

        // Flügel
        val flying = !onGround && touches == 0
        val wingAng = when {
            flying -> -50f + 25f * sin(t * 22f)
            squash > 0.5f -> 8f
            else -> 18f
        }
        c.save()
        c.translate(-bw * 0.1f, -bh * 0.55f)
        c.rotate(wingAng)
        paint.color = 0xFF2A3350.toInt()
        rect.set(-r * 0.22f, 0f, r * 0.22f, r * (if (flying) 1.1f else 0.85f)); c.drawOval(rect, paint)
        c.restore()

        // Auge
        val eyeX = bw * 0.38f; val eyeY = -bh * 0.82f
        paint.color = Color.WHITE
        c.drawCircle(eyeX, eyeY, r * 0.2f, paint)
        paint.color = 0xFF0A0A14.toInt()
        c.drawCircle(eyeX + r * 0.06f, eyeY, if (squash > 0.5f) r * 0.06f else r * 0.1f, paint)
        // Wangen
        paint.color = 0x66FF8FA3
        c.drawCircle(bw * 0.5f, -bh * 0.7f, r * 0.12f, paint)
        // Schnabel
        path2.reset()
        path2.moveTo(bw * 0.78f, -bh * 0.8f)
        path2.lineTo(bw + r * 0.42f, -bh * 0.74f)
        path2.lineTo(bw * 0.78f, -bh * 0.68f)
        path2.close()
        paint.color = colBeak
        c.drawPath(path2, paint)
        c.restore()
    }

    // =====================================================================
    override fun touchDown(id: Int, x: Float, y: Float) { touches++ }
    override fun touchUp(id: Int, x: Float, y: Float) { touches = max(0, touches - 1) }

    override fun intensity(): Float {
        val base = ((nightV / host.u - 0.45f) / 1.4f).coerceIn(0f, 1f)
        return min(1f, base + if (fever > 0f) 0.15f else 0f)
    }
}
