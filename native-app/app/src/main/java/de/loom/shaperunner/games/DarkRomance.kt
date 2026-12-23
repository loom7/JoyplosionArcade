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
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Dark Romance – Gedächtnisspiel nach dem Prinzip von Simon (1978).
 * Vier Rosen in gotischen Kirchenfenstern spielen eine wachsende Licht- und Tonfolge vor,
 * der Spieler tippt sie nach. Jede Runde wird die Folge länger und das Vorspielen schneller.
 */
class DarkRomance : MiniGame() {

    override val info = GameInfo(
        4, "darkromance", "Dark Romance", "Simon (1978)",
        "Merke dir die Folge der leuchtenden Rosen und tippe sie nach.",
        "Remember the order of the glowing roses and tap them back."
    )

    override val theme = Theme(
        0xFF12060A.toInt(), 0xCC2A0A14.toInt(), 0xFFF3E6D0.toInt(),
        0xFFD4AF37.toInt(), 0xFFC0142F.toInt(),
        Typeface.create("serif", Typeface.BOLD_ITALIC)
    )

    override val song = Song(
        bpm = 84f, bpmMax = 120f, root = 57, scale = Scales.HARM_MINOR,
        progression = intArrayOf(0, 3, 4, 0, 5, 3, 4, 0),
        leadWave = Wave.TRI, bassWave = Wave.SINE, arpWave = Wave.SINE,
        drums = Drums.WALTZ, bassStyle = BassStyle.OOMPAH,
        swing = 0f, density = 0.4f, leadOctave = 1, echo = 0.35f, vibrato = 0.8f, seed = SONG_SEED,
        ambient = true   // keine Musik: nur leiser Klangteppich, damit man die Tonfolge der Rosen hört
    )

    override val sfx = arrayOf(
        SfxDef(Wave.TRI, 220.00f, 220.00f, 0.42f, 0.34f, vibrato = 0.35f),   // 0 rote Rose (A3)
        SfxDef(Wave.TRI, 261.63f, 261.63f, 0.42f, 0.33f, vibrato = 0.35f),   // 1 violette Rose (C4)
        SfxDef(Wave.TRI, 329.63f, 329.63f, 0.42f, 0.32f, vibrato = 0.35f),   // 2 goldene Rose (E4)
        SfxDef(Wave.TRI, 440.00f, 440.00f, 0.42f, 0.30f, vibrato = 0.35f),   // 3 weiße Rose (A4)
        SfxDef(Wave.SINE, 440f, 440f, 0.45f, 0.24f, arp = intArrayOf(0, 3, 7, 12, 15)),      // 4 Runde geschafft
        SfxDef(Wave.SAW, 130f, 62f, 0.7f, 0.30f, noise = 0.15f, crush = 0.35f),             // 5 Fehler
        SfxDef(Wave.SINE, 880f, 880f, 0.9f, 0.22f, arp = intArrayOf(0, 7, 12, 19, 24), vibrato = 0.4f), // 6 Meilenstein-Glocke
        SfxDef(Wave.TRI, 330f, 110f, 1.1f, 0.26f, arp = intArrayOf(12, 8, 5, 3, 0, -1), vibrato = 0.5f) // 7 Zeit abgelaufen / verwelkt
    )

    companion object {
        private const val SONG_SEED = 13
        private const val N = 4
        private const val MAX_SEQ = 256
        private const val GRACE = 0
        private const val SHOW = 1
        private const val INPUT = 2
        private const val WIN = 3
        private const val FAIL = 4
        private const val PETALS = 18
        private const val BATS = 3
        private val ROSE = intArrayOf(0xFFD0102E.toInt(), 0xFF9B4DCA.toInt(), 0xFFE8B730.toInt(), 0xFFEDE6F7.toInt())
        private const val GOLD = 0xFFD4AF37.toInt()
        private const val GOLD_DARK = 0xFF8C6A2A.toInt()
        private const val STONE = 0xFF241419.toInt()
        private const val WAX = 0xFFE8DCC4.toInt()
        private const val LEAF = 0xFF1F3B22.toInt()
        private const val BORDEAUX = 0xFF2B0711.toInt()
    }

    // --- Zustand ---------------------------------------------------------
    private val seq = IntArray(MAX_SEQ)
    private var len = 0
    private var round = 1
    private var state = GRACE
    private var timer = 0f
    private var showIdx = 0
    private var showOn = false
    private var inputIdx = 0
    private var idle = 0f
    private var idleLimit = 4f
    private var failCol = -1
    private var correctCol = -1
    private var done = false
    private var intens = 0f
    private var winT = 0f
    private var failFlash = 0f
    private var turnCue = 0f

    private val lit = FloatArray(N)
    private val flash = FloatArray(N)
    private var showLit = -1

    // --- Geometrie --------------------------------------------------------
    private var playW = 0f
    private var colW = 0f
    private val cx = FloatArray(N)
    private var hw = 0f
    private var roseY = 0f
    private var roseR = 0f
    private var archBottom = 0f
    private var candleTop = 0f
    private var sizeW = -1f
    private var sizeH = -1f

    private val archPath = Array(N) { Path() }
    private val innerPath = Array(N) { Path() }
    private val flamePath = Path()
    private val lacePath = Path()
    private val batPath = Path()
    private var laceR = 0f
    private var laceCount = 0

    private val petX = FloatArray(PETALS); private val petY = FloatArray(PETALS)
    private val petVy = FloatArray(PETALS); private val petRot = FloatArray(PETALS)
    private val petSpin = FloatArray(PETALS); private val petPh = FloatArray(PETALS)
    private val batX = FloatArray(BATS); private val batY = FloatArray(BATS); private val batV = FloatArray(BATS)

    // --- Zeichenwerkzeuge --------------------------------------------------
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val bgPaint = Paint()
    private val moonGlow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glow = Array(N) { Paint(Paint.ANTI_ALIAS_FLAG) }
    private val vignette = Paint()
    private val rf = RectF()

    // ----------------------------------------------------------------------

    override fun reset() {
        if (host.w != sizeW || host.h != sizeH) buildGeometry()
        len = 0; round = 1
        seq[len++] = host.rnd.nextInt(N)
        state = GRACE; timer = 1.4f
        showIdx = 0; showOn = false; inputIdx = 0
        failCol = -1; correctCol = -1; done = false
        intens = 0f; winT = 0f; failFlash = 0f; turnCue = 0f; showLit = -1
        lit.fill(0f); flash.fill(0f)
        val u = host.u
        for (i in 0 until PETALS) {
            petX[i] = host.rnd.nextFloat() * playW
            petY[i] = host.rnd.nextFloat() * host.h
            petVy[i] = u * (0.035f + host.rnd.nextFloat() * 0.04f)
            petRot[i] = host.rnd.nextFloat() * 360f
            petSpin[i] = (host.rnd.nextFloat() - 0.5f) * 120f
            petPh[i] = host.rnd.nextFloat() * 6.28f
        }
        for (i in 0 until BATS) {
            batX[i] = host.rnd.nextFloat() * host.w
            batY[i] = u * (0.05f + 0.06f * host.rnd.nextFloat())
            batV[i] = u * (0.05f + 0.05f * host.rnd.nextFloat())
        }
    }

    private fun buildGeometry() {
        sizeW = host.w; sizeH = host.h
        val u = host.u
        playW = host.w
        colW = playW / N
        hw = min(colW * 0.42f, u * 0.21f)
        roseY = u * 0.465f
        roseR = min(u * 0.135f, hw * 0.68f)
        archBottom = u * 0.875f
        candleTop = u * 0.715f
        val spring = u * 0.37f
        val apex = u * 0.16f
        for (i in 0 until N) {
            val x = colW * (i + 0.5f)
            cx[i] = x
            buildArch(archPath[i], x, hw, spring, apex, archBottom)
            buildArch(innerPath[i], x, hw - u * 0.024f, spring + u * 0.01f, apex + u * 0.035f, archBottom - u * 0.012f)
            glow[i].shader = RadialGradient(x, roseY, u * 0.42f,
                intArrayOf(withAlpha(ROSE[i], 200), withAlpha(ROSE[i], 70), withAlpha(ROSE[i], 0)),
                floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
        }
        bgPaint.shader = LinearGradient(0f, 0f, 0f, host.h,
            intArrayOf(0xFF1C0712.toInt(), 0xFF12050C.toInt(), 0xFF070205.toInt()), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        moonGlow.shader = RadialGradient(u * 0.1f, u * 0.085f, u * 0.3f,
            intArrayOf(0x55B8B4D8, 0x18B8B4D8, 0x00B8B4D8), floatArrayOf(0f, 0.35f, 1f), Shader.TileMode.CLAMP)
        vignette.shader = RadialGradient(host.w * 0.5f, host.h * 0.5f, host.w * 0.62f,
            intArrayOf(0x00000000, 0x00000000, 0xC0000000.toInt()), floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
        // Flamme (Einheitsgröße, Spitze bei y = -1)
        flamePath.rewind()
        flamePath.moveTo(0f, -1f)
        flamePath.cubicTo(0.35f, -0.55f, 0.6f, -0.1f, 0f, 0.08f)
        flamePath.cubicTo(-0.6f, -0.1f, -0.35f, -0.55f, 0f, -1f)
        flamePath.close()
        // Spitzenbordüre (Bögen nach unten, Oberkante bei y = 0)
        laceR = u * 0.026f
        laceCount = (host.w / (laceR * 2f)).toInt() + 2
        lacePath.rewind()
        lacePath.moveTo(0f, 0f)
        for (k in 0 until laceCount) {
            val x = k * laceR * 2f
            rf.set(x, -laceR, x + laceR * 2f, laceR)
            lacePath.arcTo(rf, 180f, -180f, false)
        }
        lacePath.lineTo(laceCount * laceR * 2f, -u * 0.01f)
        lacePath.lineTo(0f, -u * 0.01f)
        lacePath.close()
    }

    private fun buildArch(path: Path, x: Float, half: Float, spring: Float, apex: Float, bottom: Float) {
        path.rewind()
        path.moveTo(x - half, bottom)
        path.lineTo(x - half, spring)
        path.cubicTo(x - half, spring - (spring - apex) * 0.6f, x - half * 0.35f, apex + (spring - apex) * 0.12f, x, apex)
        path.cubicTo(x + half * 0.35f, apex + (spring - apex) * 0.12f, x + half, spring - (spring - apex) * 0.6f, x + half, spring)
        path.lineTo(x + half, bottom)
        path.close()
    }

    // --- Logik -------------------------------------------------------------

    private fun stepPeriod() = max(0.22f, 0.62f * Math.pow(0.935, (round - 1).toDouble()).toFloat())

    override fun update(dt: Float) {
        if (done) return
        val u = host.u
        val t = host.time

        // Deko: Blütenblätter und Fledermäuse
        for (i in 0 until PETALS) {
            petY[i] += petVy[i] * dt * (1f + winT * 2f)
            petX[i] += sin(t * 1.3f + petPh[i]) * u * 0.03f * dt
            petRot[i] += petSpin[i] * dt
            if (petY[i] > host.h + u * 0.03f) {
                petY[i] = -u * 0.03f; petX[i] = host.rnd.nextFloat() * playW
            }
        }
        for (i in 0 until BATS) {
            batX[i] += batV[i] * dt
            if (batX[i] > host.w + u * 0.1f) { batX[i] = -u * 0.1f; batY[i] = u * (0.04f + 0.07f * host.rnd.nextFloat()) }
        }

        for (i in 0 until N) if (flash[i] > 0f) flash[i] -= dt
        winT = max(0f, winT - dt * 1.4f)
        failFlash = max(0f, failFlash - dt * 1.5f)
        turnCue = max(0f, turnCue - dt * 1.6f)

        when (state) {
            GRACE -> {
                timer -= dt
                if (timer <= 0f) startShow()
            }
            SHOW -> {
                timer -= dt
                if (timer <= 0f) {
                    val period = stepPeriod()
                    if (!showOn) {
                        if (showIdx >= len) {
                            state = INPUT; inputIdx = 0
                            idleLimit = max(2.3f, 4.6f - round * 0.1f); idle = idleLimit
                            turnCue = 1f; showLit = -1
                        } else {
                            showLit = seq[showIdx]; host.sfx(showLit)
                            showOn = true; timer = period * 0.66f
                        }
                    } else {
                        showOn = false; showLit = -1; showIdx++
                        timer = period * 0.34f
                    }
                }
            }
            INPUT -> {
                idle -= dt
                if (idle <= 0f) fail(-1)
            }
            WIN -> {
                timer -= dt
                if (timer <= 0f) startShow()
            }
            FAIL -> {
                timer -= dt
                if (timer <= 0f) { done = true; host.gameOver(); return }
            }
        }

        // Leuchtstärken glätten
        for (i in 0 until N) {
            var target = if (i == showLit || flash[i] > 0f) 1f else 0f
            if (winT > 0f) target = max(target, winT * 0.6f)
            if (state == FAIL && i == correctCol) target = if (((timer * 7f).toInt() and 1) == 0) 1f else 0.1f
            val k = if (target > lit[i]) 30f else 9f
            lit[i] += (target - lit[i]) * min(1f, dt * k)
        }

        var it = ((round - 1) / 16f).coerceIn(0f, 1f)
        if (state == INPUT) it *= 0.35f
        intens += (it - intens) * min(1f, dt * 1.2f)
    }

    private fun startShow() {
        state = SHOW; showIdx = 0; showOn = false; showLit = -1
        timer = 0.35f
    }

    private fun fail(wrong: Int) {
        state = FAIL; timer = 1.6f
        failCol = wrong
        correctCol = seq[inputIdx]
        failFlash = 1f
        host.shake(0.7f)
        if (wrong >= 0) {
            host.sfx(5)
            host.burst(cx[wrong], roseY, 0xFF3A3A3A.toInt(), 30)
        } else {
            host.sfx(7)
        }
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (done || state != INPUT) return
        if (y < host.h * 0.1f) return
        val col = (x / colW).toInt().coerceIn(0, N - 1)
        flash[col] = 0.22f
        host.sfx(col)
        if (col == seq[inputIdx]) {
            inputIdx++
            host.addScore(1)
            host.burst(cx[col], roseY, ROSE[col], 10)
            idle = idleLimit
            if (inputIdx >= len) roundComplete()
        } else {
            fail(col)
        }
    }

    private fun roundComplete() {
        val u = host.u
        host.addScore(len)
        host.popup(playW * 0.5f, u * 0.28f, "+$len", GOLD)
        host.sfx(4)
        for (i in 0 until N) host.burst(cx[i], roseY, if (i % 2 == 0) GOLD else ROSE[i], 8)
        if (round % 5 == 0) {
            host.sfx(6); host.shake(0.25f)
            host.burst(playW * 0.5f, u * 0.5f, GOLD, 40)
        }
        winT = 1f
        round++
        if (len < MAX_SEQ) seq[len++] = host.rnd.nextInt(N)
        state = WIN; timer = 0.95f
    }

    override fun intensity() = intens

    // --- Zeichnen ----------------------------------------------------------

    override fun render(c: Canvas) {
        if (host.w != sizeW || host.h != sizeH) buildGeometry()
        val u = host.u
        val t = host.time
        c.drawRect(0f, 0f, host.w, host.h, bgPaint)

        // Mond mit Schein
        c.drawCircle(u * 0.1f, u * 0.085f, u * 0.3f, moonGlow)
        p.style = Paint.Style.FILL
        p.color = 0xFFE4E0F0.toInt()
        c.drawCircle(u * 0.1f, u * 0.085f, u * 0.048f, p)
        p.color = 0x30605878
        c.drawCircle(u * 0.088f, u * 0.075f, u * 0.011f, p)
        c.drawCircle(u * 0.115f, u * 0.098f, u * 0.008f, p)
        c.drawCircle(u * 0.108f, u * 0.068f, u * 0.006f, p)

        // Fledermäuse
        p.color = 0xFF060206.toInt()
        for (i in 0 until BATS) drawBat(c, batX[i], batY[i] + sin(t * 1.7f + i * 2f) * u * 0.01f, u * 0.028f, sin(t * 11f + i * 1.3f))

        // Blütenblätter im Hintergrund
        for (i in 0 until PETALS) {
            p.color = if (i % 3 == 0) 0x90A0122A.toInt() else 0x705A0A1A
            c.save()
            c.rotate(petRot[i], petX[i], petY[i])
            rf.set(petX[i] - u * 0.012f, petY[i] - u * 0.007f, petX[i] + u * 0.012f, petY[i] + u * 0.007f)
            c.drawOval(rf, p)
            c.restore()
        }

        // Altartuch
        p.color = BORDEAUX
        c.drawRect(0f, archBottom, host.w, host.h, p)
        sp.color = GOLD_DARK; sp.strokeWidth = u * 0.006f
        c.drawLine(0f, archBottom, host.w, archBottom, sp)

        // Lichtschein hinter den Fenstern
        for (i in 0 until N) {
            val l = lit[i]
            if (l > 0.02f) {
                glow[i].alpha = (l * 255f).toInt().coerceIn(0, 255)
                c.drawCircle(cx[i], roseY, u * 0.42f, glow[i])
            }
        }

        for (i in 0 until N) drawWindow(c, i, t)

        // Spitzenbordüren
        p.color = 0x50D4AF37
        c.drawPath(lacePath, p)
        drawLaceHoles(c, 0f)
        c.save()
        c.translate(0f, archBottom + u * 0.006f)
        p.color = 0x46D4AF37
        c.drawPath(lacePath, p)
        drawLaceHoles(c, 0f)
        c.restore()

        drawProgress(c)

        c.drawRect(0f, 0f, host.w, host.h, vignette)

        if (failFlash > 0f) {
            p.color = withAlpha(0xFF6A0010.toInt(), (failFlash * 110f).toInt())
            c.drawRect(0f, 0f, host.w, host.h, p)
        }
    }

    private fun drawLaceHoles(c: Canvas, y0: Float) {
        p.color = 0xFF12060A.toInt()
        val r = laceR * 0.22f
        for (k in 0 until laceCount) {
            val x = k * laceR * 2f + laceR
            c.drawCircle(x, y0 + laceR * 0.45f, r, p)
        }
    }

    private fun drawWindow(c: Canvas, i: Int, t: Float) {
        val u = host.u
        val l = lit[i]
        val x = cx[i]
        val withered = state == FAIL && i == failCol
        val base = if (withered) 0xFF4A4448.toInt() else ROSE[i]

        // Glas
        p.style = Paint.Style.FILL
        p.color = withAlpha(mix(0xFF0C0408.toInt(), base, 0.10f + 0.42f * l), 235)
        c.drawPath(archPath[i], p)
        // Mondlicht-Schimmer im Glas
        p.color = withAlpha(0xFFB8B4D8.toInt(), 14 + (8 * sin(t * 0.8f + i)).toInt())
        c.drawPath(innerPath[i], p)

        // Maßwerk
        sp.color = STONE; sp.strokeWidth = u * 0.03f
        c.drawPath(archPath[i], sp)
        sp.color = mix(GOLD_DARK, GOLD, l); sp.strokeWidth = u * 0.009f
        c.drawPath(archPath[i], sp)
        sp.color = withAlpha(GOLD_DARK, 150); sp.strokeWidth = u * 0.004f
        c.drawPath(innerPath[i], sp)
        val rosetteY = u * 0.255f
        sp.strokeWidth = u * 0.004f
        c.drawCircle(x, rosetteY, u * 0.03f, sp)
        for (k in 0 until 4) {
            val ox = if (k == 0) -1f else if (k == 1) 1f else 0f
            val oy = if (k == 2) -1f else if (k == 3) 1f else 0f
            c.drawCircle(x + ox * u * 0.014f, rosetteY + oy * u * 0.014f, u * 0.013f, sp)
        }

        // Rose
        val sway = sin(t * 0.9f + i * 1.7f) * 4f + if (withered) 18f else 0f
        drawRose(c, x, roseY + (if (withered) u * 0.02f else 0f), roseR * (1f + 0.07f * l) * (if (withered) 0.85f else 1f), base, l, sway)

        // Kerze
        val cw = u * 0.022f
        p.color = mix(WAX, 0xFFFFF4DE.toInt(), l * 0.6f)
        c.drawRect(x - cw, candleTop, x + cw, archBottom - u * 0.004f, p)
        p.color = 0xFFCFC0A6.toInt()
        c.drawCircle(x - cw * 0.55f, candleTop + u * 0.018f, cw * 0.42f, p)
        rf.set(x - cw * 0.95f, candleTop, x - cw * 0.15f, candleTop + u * 0.045f)
        c.drawOval(rf, p)
        sp.color = 0xFF2A1A12.toInt(); sp.strokeWidth = u * 0.004f
        c.drawLine(x, candleTop, x, candleTop - u * 0.012f, sp)
        if (!withered) {
            val fl = 1f + 0.08f * sin(t * 13f + i * 2.1f) + 0.05f * sin(t * 23f + i)
            val fh = u * 0.045f * (1f + l * 0.9f) * fl
            val fw = u * 0.016f * (1f + l * 0.45f)
            val fy = candleTop - u * 0.008f
            p.color = withAlpha(0xFFFF9A2E.toInt(), 40 + (l * 70f).toInt())
            c.drawCircle(x, fy - fh * 0.45f, fh * 0.9f, p)
            c.save(); c.translate(x, fy); c.scale(fw, fh)
            p.color = 0xFFFF8A1E.toInt()
            c.drawPath(flamePath, p)
            c.scale(0.55f, 0.6f)
            p.color = 0xFFFFF3C0.toInt()
            c.drawPath(flamePath, p)
            c.restore()
        } else {
            // Rauchfaden
            sp.color = 0x60909090; sp.strokeWidth = u * 0.003f
            val sy = candleTop - u * 0.012f
            c.drawLine(x, sy, x + sin(t * 3f) * u * 0.01f, sy - u * 0.04f, sp)
        }
    }

    private fun drawRose(c: Canvas, x: Float, y: Float, r: Float, base: Int, l: Float, sway: Float) {
        val u = host.u
        // Blätter
        p.color = mix(LEAF, 0xFF3C6E40.toInt(), l * 0.5f)
        for (k in 0 until 2) {
            c.save()
            c.rotate(sway + if (k == 0) 140f else 220f, x, y)
            rf.set(x + r * 0.55f, y - r * 0.2f, x + r * 1.35f, y + r * 0.2f)
            c.drawOval(rf, p)
            c.restore()
        }
        sp.strokeWidth = u * 0.0035f
        sp.color = 0x50000000
        // äußere Blätter
        val outer = mix(mix(0xFF000000.toInt(), base, 0.42f + 0.5f * l), 0xFFFFFFFF.toInt(), 0.18f * l)
        p.color = outer
        for (j in 0 until 6) {
            c.save(); c.rotate(sway + j * 60f, x, y)
            rf.set(x - r * 0.4f, y - r * 0.95f, x + r * 0.4f, y - r * 0.25f)
            c.drawOval(rf, p); c.drawOval(rf, sp)
            c.restore()
        }
        // mittlere
        p.color = mix(mix(0xFF000000.toInt(), base, 0.55f + 0.45f * l), 0xFFFFFFFF.toInt(), 0.28f * l)
        for (j in 0 until 5) {
            c.save(); c.rotate(sway * 1.4f + 30f + j * 72f, x, y)
            rf.set(x - r * 0.3f, y - r * 0.62f, x + r * 0.3f, y - r * 0.1f)
            c.drawOval(rf, p); c.drawOval(rf, sp)
            c.restore()
        }
        // innere
        p.color = mix(mix(0xFF000000.toInt(), base, 0.36f + 0.5f * l), 0xFFFFFFFF.toInt(), 0.12f * l)
        for (j in 0 until 4) {
            c.save(); c.rotate(sway * 2f + 15f + j * 90f, x, y)
            rf.set(x - r * 0.2f, y - r * 0.36f, x + r * 0.2f, y - r * 0.02f)
            c.drawOval(rf, p); c.drawOval(rf, sp)
            c.restore()
        }
        // Knospe mit Spirale
        p.color = mix(0xFF000000.toInt(), base, 0.3f + 0.45f * l)
        c.drawCircle(x, y, r * 0.16f, p)
        sp.color = 0x70000000
        rf.set(x - r * 0.12f, y - r * 0.12f, x + r * 0.12f, y + r * 0.12f)
        c.drawArc(rf, sway * 3f, 250f, false, sp)
        rf.set(x - r * 0.06f, y - r * 0.06f, x + r * 0.06f, y + r * 0.06f)
        c.drawArc(rf, sway * 3f + 180f, 220f, false, sp)
        // Glanzpunkt
        if (l > 0.05f) {
            p.color = withAlpha(0xFFFFFFFF.toInt(), (l * 120f).toInt())
            c.drawCircle(x - r * 0.25f, y - r * 0.35f, r * 0.07f, p)
        }
    }

    private fun drawBat(c: Canvas, x: Float, y: Float, s: Float, flap: Float) {
        val wy = -flap * s * 0.45f
        batPath.rewind()
        batPath.moveTo(x, y - s * 0.12f)
        batPath.lineTo(x - s * 0.35f, y + wy - s * 0.12f)
        batPath.lineTo(x - s, y + wy)
        batPath.lineTo(x - s * 0.72f, y + wy * 0.4f + s * 0.1f)
        batPath.lineTo(x - s * 0.45f, y + wy * 0.2f + s * 0.05f)
        batPath.lineTo(x - s * 0.2f, y + s * 0.18f)
        batPath.lineTo(x, y + s * 0.12f)
        batPath.lineTo(x + s * 0.2f, y + s * 0.18f)
        batPath.lineTo(x + s * 0.45f, y + wy * 0.2f + s * 0.05f)
        batPath.lineTo(x + s * 0.72f, y + wy * 0.4f + s * 0.1f)
        batPath.lineTo(x + s, y + wy)
        batPath.lineTo(x + s * 0.35f, y + wy - s * 0.12f)
        batPath.close()
        c.drawPath(batPath, p)
        c.drawCircle(x, y - s * 0.05f, s * 0.13f, p)
    }

    /** Perlenreihe auf dem Altartuch: Länge der Folge und Fortschritt. */
    private fun drawProgress(c: Canvas) {
        val u = host.u
        val y = u * 0.95f
        val n = min(len, 60)
        val spacing = min(u * 0.04f, playW * 0.8f / max(1, n))
        val r = min(u * 0.012f, spacing * 0.36f)
        val x0 = playW * 0.5f - spacing * (n - 1) * 0.5f
        if (turnCue > 0f) {
            p.color = withAlpha(GOLD, (turnCue * 90f).toInt())
            rf.set(x0 - u * 0.03f, y - u * 0.025f, x0 + spacing * (n - 1) + u * 0.03f, y + u * 0.025f)
            c.drawRoundRect(rf, u * 0.025f, u * 0.025f, p)
        }
        for (k in 0 until n) {
            val filled = when (state) {
                SHOW -> k < showIdx || (k == showIdx && showOn)
                INPUT, FAIL -> k < inputIdx
                WIN -> true
                else -> false
            }
            p.color = when {
                state == FAIL && k == inputIdx -> theme.accent2
                filled && state == SHOW -> 0xFFCFC8E0.toInt()
                filled -> GOLD
                else -> 0x40D4AF37
            }
            c.drawCircle(x0 + k * spacing, y, r, p)
        }
        if (state == INPUT) {
            val f = (idle / idleLimit).coerceIn(0f, 1f)
            val half = playW * 0.18f * f
            sp.color = mix(theme.accent2, GOLD, f); sp.strokeWidth = u * 0.005f
            c.drawLine(playW * 0.5f - half, y + u * 0.03f, playW * 0.5f + half, y + u * 0.03f, sp)
        }
    }

    // --- Farbhilfen --------------------------------------------------------

    private fun withAlpha(col: Int, a: Int) = (col and 0x00FFFFFF) or (a.coerceIn(0, 255) shl 24)

    private fun mix(a: Int, b: Int, t: Float): Int {
        val k = t.coerceIn(0f, 1f)
        return Color.argb(
            (Color.alpha(a) + (Color.alpha(b) - Color.alpha(a)) * k).toInt(),
            (Color.red(a) + (Color.red(b) - Color.red(a)) * k).toInt(),
            (Color.green(a) + (Color.green(b) - Color.green(a)) * k).toInt(),
            (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * k).toInt()
        )
    }
}
