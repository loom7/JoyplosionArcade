package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Robot Factory – Sortier-Reaktionsspiel (in der Tradition von Tapper, 1983).
 * Ein Förderband bringt Roboterteile in Orange und Cyan zur Weiche. Wischen/Tippen nach oben oder unten
 * sortiert das vorderste Teil in die Kiste seiner Farbe. Goldteile läuft man einfach durch – sie landen
 * geradeaus in der Bonus-Kiste. Fehler = Funken und ein Leben weniger (3). Ab und zu werden die Kisten umgestellt.
 */
class RobotFactory : MiniGame() {

    override val info = GameInfo(
        23, "robotfactory", "Robot Factory", "Tapper (1983)",
        "Wische oder tippe oben/unten, um jedes Teil in die Kiste seiner Farbe zu sortieren – Goldteile durchlaufen lassen.",
        "Swipe or tap up/down to sort each part into the crate of its color – let gold parts pass."
    )

    override val theme = Theme(
        0xFF10141C.toInt(), 0xCC1E2633.toInt(), 0xFFE8EDF2.toInt(),
        0xFFFFB020.toInt(), 0xFF2EE6FF.toInt(),
        Typeface.create("sans-serif-condensed", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 116f, bpmMax = 164f, root = 45, scale = Scales.MINOR,
        progression = intArrayOf(0, 0, 5, 4, 0, 0, 3, 4),
        leadWave = Wave.PULSE12, bassWave = Wave.TRI, arpWave = Wave.PULSE25,
        drums = Drums.MARCH, bassStyle = BassStyle.ROOT8, swing = 0f, density = 0.55f,
        leadOctave = 1, echo = 0.08f, vibrato = 0.1f, seed = 23
    )

    override val sfx = arrayOf(
        SfxDef(Wave.PULSE50, 520f, 260f, 0.07f, 0.20f, crush = 0.4f),                              // 0 Weiche klackt
        SfxDef(Wave.PULSE25, 660f, 660f, 0.12f, 0.20f, arp = intArrayOf(0, 7, 12)),                 // 1 richtig einsortiert
        SfxDef(Wave.PULSE25, 880f, 880f, 0.32f, 0.26f, arp = intArrayOf(0, 4, 7, 12, 16, 19)),      // 2 Goldteil
        SfxDef(Wave.NOISE, 3200f, 250f, 0.38f, 0.32f, noise = 1f, crush = 0.5f),                    // 3 Funken / Fehler
        SfxDef(Wave.PULSE12, 440f, 440f, 0.28f, 0.24f, arp = intArrayOf(0, 5, 7, 12, 17)),          // 4 Combo
        SfxDef(Wave.SAW, 720f, 480f, 0.45f, 0.18f, vibrato = 0.9f),                                 // 5 Umstell-Alarm
        SfxDef(Wave.NOISE, 7000f, 3500f, 0.25f, 0.12f, noise = 1f),                                 // 6 Dampfzischen
        SfxDef(Wave.SAW, 380f, 50f, 0.95f, 0.32f, noise = 0.3f, crush = 0.6f)                      // 7 Band steht – Ende
    )

    // ---- Farben ----
    private val colPart = intArrayOf(0xFFFF8A1F.toInt(), 0xFF2EE6FF.toInt(), 0xFFFFD23F.toInt())
    private val colPartDark = intArrayOf(0xFF9A4508.toInt(), 0xFF0E7C8E.toInt(), 0xFF9C7A0C.toInt())
    private val colPartLight = intArrayOf(0xFFFFC48A.toInt(), 0xFFB8F7FF.toInt(), 0xFFFFF2B0.toInt())
    private val cSteel = 0xFF3A4556.toInt()
    private val cSteelDark = 0xFF232B37.toInt()
    private val cSteelLight = 0xFF6A7A90.toInt()
    private val cHazard = 0xFFFFC21A.toInt()
    private val cBlack = 0xFF14161A.toInt()
    private val cRed = 0xFFFF3B30.toInt()
    private val cSpark = 0xFFFFE070.toInt()

    // ---- Paints / Pfade (vorab) ----
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val stripe = Paint().apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.BUTT }
    private val bgPaint = Paint()
    private val beltPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val gearPath = Path()     // Einheitsradius 1, mit Loch
    private val starPath = Path()     // Einheitsradius 1
    private val tmpPath = Path()
    private val rect = RectF()

    // ---- Geometrie ----
    private var W = 0f; private var H = 0f; private var U = 0f
    private var beltY = 0f; private var beltTop = 0f; private var gateX = 0f
    private var binL = 0f; private var binR = 0f; private var binH = 0f
    private val binCy = FloatArray(3)
    private var partR = 0f

    // ---- Teile ----
    private val N = 28
    private val pState = IntArray(N)        // 0 frei, 1 Band, 2 Flug
    private val pX = FloatArray(N); private val pY = FloatArray(N)
    private val pColor = IntArray(N)        // 0 orange, 1 cyan, 2 gold
    private val pShape = IntArray(N)
    private val pRot = FloatArray(N); private val pSpin = FloatArray(N)
    private val pT = FloatArray(N)
    private val pX0 = FloatArray(N); private val pY0 = FloatArray(N)
    private val pX1 = FloatArray(N); private val pY1 = FloatArray(N)
    private val pBin = IntArray(N); private val pOk = BooleanArray(N)
    private val pWob = FloatArray(N)

    // ---- Dampf ----
    private val S = 18
    private val sX = FloatArray(S); private val sY = FloatArray(S); private val sLife = FloatArray(S); private val sSize = FloatArray(S)
    private var ventTimer = 0f

    // ---- Zustand ----
    private var beltSpeed = 0f
    private var beltOffset = 0f
    private var spawnDist = 0f
    private var nextGap = 0f
    private var lastGold = false
    private var lives = 3
    private var combo = 0
    private var comboStr = "0"
    private var mapTop = 0          // welche Farbe (0/1) gehört in die obere Kiste
    private var swapTimer = 0f
    private var swapWarn = 0f
    private var flap = 0f
    private var redFlash = 0f
    private var dying = -1f
    private var over = false
    private var elapsed = 0f
    private val binBump = FloatArray(3)
    private val binFill = IntArray(3)
    private var swapAnim = 0f

    // ---- Touch ----
    private val tDownX = FloatArray(8); private val tDownY = FloatArray(8)
    private val tActive = BooleanArray(8); private val tFired = BooleanArray(8)

    override fun reset() {
        W = host.w; H = host.h; U = host.u
        beltY = H * 0.60f
        beltTop = beltY - U * 0.035f
        gateX = W * 0.60f
        binL = W * 0.70f; binR = W * 0.885f; binH = U * 0.18f
        binCy[0] = H * 0.27f; binCy[1] = H * 0.875f; binCy[2] = H * 0.585f
        partR = U * 0.055f

        bgPaint.shader = LinearGradient(0f, 0f, 0f, H, 0xFF1D2533.toInt(), 0xFF0B0E14.toInt(), Shader.TileMode.CLAMP)
        beltPaint.shader = LinearGradient(0f, beltTop, 0f, beltY + U * 0.03f, 0xFF3B3F46.toInt(), 0xFF15171B.toInt(), Shader.TileMode.CLAMP)
        text.typeface = theme.font

        // Zahnrad (Einheitsradius)
        gearPath.reset()
        val teeth = 10
        for (i in 0 until teeth * 4) {
            val a = (i / (teeth * 4f)) * 2f * PI.toFloat()
            val r = if ((i % 4) == 1 || (i % 4) == 2) 1f else 0.78f
            val x = cos(a) * r; val y = sin(a) * r
            if (i == 0) gearPath.moveTo(x, y) else gearPath.lineTo(x, y)
        }
        gearPath.close()
        gearPath.addCircle(0f, 0f, 0.32f, Path.Direction.CCW)
        gearPath.fillType = Path.FillType.EVEN_ODD

        starPath.reset()
        for (i in 0 until 10) {
            val a = -PI.toFloat() / 2f + i * PI.toFloat() / 5f
            val r = if (i % 2 == 0) 1f else 0.45f
            if (i == 0) starPath.moveTo(cos(a) * r, sin(a) * r) else starPath.lineTo(cos(a) * r, sin(a) * r)
        }
        starPath.close()

        pState.fill(0); sLife.fill(0f)
        beltSpeed = U * 0.30f
        beltOffset = 0f
        spawnDist = U * 0.30f      // erstes Teil kommt fast sofort ins Bild, braucht aber ~4 s bis zur Weiche
        nextGap = U * 0.30f
        lastGold = false
        lives = 3; combo = 0; comboStr = "0"
        mapTop = 0
        swapTimer = 38f; swapWarn = 0f; swapAnim = 0f
        flap = 0f; redFlash = 0f; dying = -1f; over = false; elapsed = 0f
        binBump.fill(0f); binFill.fill(0)
        tActive.fill(false); tFired.fill(false)
        ventTimer = 0.5f
    }

    // ------------------------------------------------------------------ Logik

    override fun update(dt: Float) {
        if (over) return
        elapsed += dt

        // Animationen, die immer laufen
        flap *= (1f - min(1f, dt * 9f))
        if (redFlash > 0f) redFlash -= dt * 2.5f
        for (k in 0..2) if (binBump[k] > 0f) binBump[k] -= dt * 4f
        if (swapAnim > 0f) swapAnim -= dt * 2f
        updateSteam(dt)

        if (dying >= 0f) {
            dying += dt
            beltSpeed *= (1f - min(1f, dt * 3f))
            beltOffset += beltSpeed * dt
            updateFlights(dt, false)
            if (dying > 0.9f) { over = true; host.gameOver() }
            return
        }

        // Schwierigkeit
        val k = ((elapsed - 1.5f) / 74f).coerceIn(0f, 1f)
        beltSpeed = U * (0.30f + 0.85f * k)
        beltOffset += beltSpeed * dt

        // Umstellung der Kisten
        if (swapWarn > 0f) {
            swapWarn -= dt
            if (swapWarn <= 0f) {
                mapTop = 1 - mapTop
                swapAnim = 1f
                host.sfx(6)
                host.shake(0.25f)
                host.popup(binL + (binR - binL) * 0.5f, binCy[0] - binH * 0.75f, "⇅", theme.accent)
                puff(binL, binCy[0], 3); puff(binL, binCy[1], 3)
            }
        } else {
            swapTimer -= dt
            if (swapTimer <= 0f) {
                swapWarn = 1.5f
                swapTimer = 15f + host.rnd.nextFloat() * 10f
                host.sfx(5)
            }
        }

        // Neue Teile
        spawnDist += beltSpeed * dt
        if (spawnDist >= nextGap) {
            spawnDist = 0f
            spawnPart(k)
        }

        // Band bewegen
        for (i in 0 until N) if (pState[i] == 1) {
            pX[i] += beltSpeed * dt
            pWob[i] += dt * 10f
            if (pX[i] >= gateX) {
                // läuft geradeaus in die mittlere Bonus-Kiste
                launch(i, 2, pColor[i] == 2)
            }
        }

        updateFlights(dt, true)

        // Dampf aus den Rohren
        ventTimer -= dt
        if (ventTimer <= 0f) {
            ventTimer = 0.35f + host.rnd.nextFloat() * 0.5f
            val v = host.rnd.nextInt(3)
            val vx = when (v) { 0 -> W * 0.14f; 1 -> W * 0.36f; else -> W * 0.58f }
            puff(vx, H * 0.15f, 1)
        }
    }

    private fun spawnPart(k: Float) {
        var slot = -1
        for (i in 0 until N) if (pState[i] == 0) { slot = i; break }
        if (slot < 0) return
        val gold = !lastGold && elapsed > 6f && host.rnd.nextFloat() < 0.11f
        lastGold = gold
        pState[slot] = 1
        pColor[slot] = if (gold) 2 else host.rnd.nextInt(2)
        pShape[slot] = host.rnd.nextInt(4)
        pX[slot] = -partR * 1.4f
        pY[slot] = beltTop - partR * 0.92f
        pRot[slot] = 0f
        pWob[slot] = host.rnd.nextFloat() * 6f
        val base = U * (0.44f - 0.17f * k)
        nextGap = base + host.rnd.nextFloat() * U * 0.14f * (1f - 0.5f * k)
        if (gold) nextGap += U * 0.09f
    }

    private fun launch(i: Int, bin: Int, ok: Boolean) {
        pState[i] = 2
        pT[i] = 0f
        pX0[i] = pX[i]; pY0[i] = pY[i]
        pX1[i] = binL + (binR - binL) * (0.3f + host.rnd.nextFloat() * 0.4f)
        pY1[i] = binCy[bin] - binH * 0.12f
        pBin[i] = bin; pOk[i] = ok
        pSpin[i] = (if (bin == 0) -1f else 1f) * (4f + host.rnd.nextFloat() * 5f)
    }

    private fun updateFlights(dt: Float, judge: Boolean) {
        for (i in 0 until N) if (pState[i] == 2) {
            pT[i] += dt / 0.30f
            pRot[i] += pSpin[i] * dt
            val t = min(1f, pT[i])
            pX[i] = pX0[i] + (pX1[i] - pX0[i]) * t
            pY[i] = pY0[i] + (pY1[i] - pY0[i]) * t - sin(t * PI.toFloat()) * U * 0.10f
            if (pT[i] >= 1f) {
                pState[i] = 0
                if (judge) land(i)
                if (dying >= 0f || over) return
            }
        }
    }

    private fun land(i: Int) {
        val b = pBin[i]
        binBump[b] = 1f
        if (pOk[i]) {
            combo++
            comboStr = combo.toString()
            binFill[b]++
            val mult = 1 + min(4, combo / 10)
            val pts = if (pColor[i] == 2) 5 * mult else mult
            host.addScore(pts)
            host.burst(pX[i], pY[i], colPart[pColor[i]], if (pColor[i] == 2) 30 else 14)
            host.popup(pX[i], pY[i] - U * 0.06f, "+$pts", colPart[pColor[i]])
            if (combo % 10 == 0) {
                host.sfx(4)
                host.popup(W * 0.42f, H * 0.34f, "COMBO $combo!", theme.accent)
                puff(gateX, beltY - U * 0.05f, 3)
            } else host.sfx(if (pColor[i] == 2) 2 else 1)
        } else {
            error(pX[i], pY[i])
        }
    }

    private fun error(x: Float, y: Float) {
        lives--
        combo = 0; comboStr = "0"
        host.sfx(3)
        host.shake(0.55f)
        host.burst(x, y, cSpark, 26)
        host.burst(x, y, cRed, 14)
        redFlash = 1f
        puff(x, y, 2)
        if (lives <= 0) {
            dying = 0f
            host.sfx(7)
            host.shake(0.9f)
        }
    }

    private fun sort(dir: Int) {
        if (dying >= 0f || over) return
        var front = -1
        var fx = W * 0.04f
        for (i in 0 until N) if (pState[i] == 1 && pX[i] > fx) { fx = pX[i]; front = i }
        if (front < 0) return
        val c = pColor[front]
        val ok = c != 2 && (if (dir == 0) c == mapTop else c != mapTop)
        launch(front, dir, ok)
        flap = if (dir == 0) -0.7f else 0.7f
        host.sfx(0)
    }

    private fun puff(x: Float, y: Float, n: Int) {
        var left = n
        for (i in 0 until S) if (sLife[i] <= 0f) {
            sX[i] = x + (host.rnd.nextFloat() - 0.5f) * U * 0.05f
            sY[i] = y
            sLife[i] = 1f
            sSize[i] = U * (0.025f + host.rnd.nextFloat() * 0.025f)
            if (--left <= 0) return
        }
    }

    private fun updateSteam(dt: Float) {
        for (i in 0 until S) if (sLife[i] > 0f) {
            sLife[i] -= dt * 0.9f
            sY[i] -= U * 0.12f * dt
            sX[i] += U * 0.03f * dt
            sSize[i] += U * 0.05f * dt
        }
    }

    // ------------------------------------------------------------------ Touch

    override fun touchDown(id: Int, x: Float, y: Float) {
        val s = id and 7
        tDownX[s] = x; tDownY[s] = y; tActive[s] = true; tFired[s] = false
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        val s = id and 7
        if (!tActive[s] || tFired[s]) return
        val dy = y - tDownY[s]
        if (abs(dy) > U * 0.06f && abs(dy) > abs(x - tDownX[s]) * 0.6f) {
            tFired[s] = true
            sort(if (dy < 0f) 0 else 1)
        }
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        val s = id and 7
        if (!tActive[s]) return
        tActive[s] = false
        if (tFired[s]) return
        val dy = y - tDownY[s]
        if (abs(dy) > U * 0.06f) sort(if (dy < 0f) 0 else 1)
        else sort(if (tDownY[s] < beltY) 0 else 1)
    }

    override fun intensity(): Float = ((beltSpeed / U - 0.30f) / 0.85f).coerceIn(0f, 1f)

    // ------------------------------------------------------------------ Zeichnen

    override fun render(c: Canvas) {
        val time = host.time
        c.drawRect(0f, 0f, W, H, bgPaint)
        drawBackground(c, time)
        drawSteam(c)
        drawChutes(c)
        drawBelt(c)
        drawBins(c, time)
        drawGate(c, time)
        for (i in 0 until N) if (pState[i] == 1) {
            val bob = sin(pWob[i]) * U * 0.003f
            drawPart(c, pX[i], pY[i] + bob, pColor[i], pShape[i], 0f, time)
        }
        for (i in 0 until N) if (pState[i] == 2) drawPart(c, pX[i], pY[i], pColor[i], pShape[i], pRot[i], time)
        drawFrontMarker(c, time)
        drawPanel(c, time)
        if (redFlash > 0f) {
            fill.color = cRed; fill.alpha = (redFlash * 70f).toInt().coerceIn(0, 255)
            c.drawRect(0f, 0f, W, H, fill)
            fill.alpha = 255
        }
    }

    private fun drawBackground(c: Canvas, time: Float) {
        // Fensterreihe oben
        fill.color = 0xFF2A3648.toInt()
        val winW = U * 0.22f
        var x = U * 0.1f
        while (x < W) {
            rect.set(x, H * 0.02f, x + winW, H * 0.11f)
            c.drawRect(rect, fill)
            x += winW + U * 0.08f
        }
        stroke.color = 0xFF151B25.toInt(); stroke.strokeWidth = U * 0.008f
        x = U * 0.1f
        while (x < W) {
            c.drawLine(x + winW * 0.5f, H * 0.02f, x + winW * 0.5f, H * 0.11f, stroke)
            c.drawLine(x, H * 0.065f, x + winW, H * 0.065f, stroke)
            x += winW + U * 0.08f
        }
        // Wandgitter / Träger
        stroke.color = 0xFF1A212C.toInt(); stroke.strokeWidth = U * 0.02f
        var bx = U * 0.35f
        while (bx < W) { c.drawLine(bx, H * 0.12f, bx, H, stroke); bx += U * 0.55f }

        // große Zahnräder
        drawGear(c, W * 0.22f, H * 0.36f, U * 0.20f, time * 0.35f, 0xFF222A37.toInt())
        drawGear(c, W * 0.22f + U * 0.32f, H * 0.30f, U * 0.13f, -time * 0.54f + 0.2f, 0xFF262F3D.toInt())
        drawGear(c, W * 0.47f, H * 0.33f, U * 0.16f, -time * 0.42f, 0xFF212935.toInt())
        drawGear(c, W * 0.06f, H * 0.80f, U * 0.14f, time * 0.5f, 0xFF1C232E.toInt())

        // Rohrleitung
        fill.color = 0xFF485466.toInt()
        c.drawRect(0f, H * 0.135f, W * 0.66f, H * 0.165f, fill)
        fill.color = 0xFF5E6C80.toInt()
        c.drawRect(0f, H * 0.137f, W * 0.66f, H * 0.145f, fill)
        fill.color = 0xFF363F4D.toInt()
        val vx = floatArrayOfVents
        for (v in vx) {
            rect.set(W * v - U * 0.02f, H * 0.125f, W * v + U * 0.02f, H * 0.175f)
            c.drawRoundRect(rect, U * 0.008f, U * 0.008f, fill)
        }
    }
    private val floatArrayOfVents = floatArrayOf(0.14f, 0.36f, 0.58f)

    private fun drawGear(c: Canvas, x: Float, y: Float, r: Float, rot: Float, color: Int) {
        c.save()
        c.translate(x, y); c.rotate(rot * 57.2958f); c.scale(r, r)
        fill.color = color
        c.drawPath(gearPath, fill)
        c.restore()
    }

    private fun drawSteam(c: Canvas) {
        for (i in 0 until S) if (sLife[i] > 0f) {
            fill.color = 0xFFC8D2DC.toInt()
            fill.alpha = (sLife[i] * 70f).toInt().coerceIn(0, 255)
            c.drawCircle(sX[i], sY[i], sSize[i], fill)
        }
        fill.alpha = 255
    }

    private fun hazard(c: Canvas, l: Float, t: Float, r: Float, b: Float) {
        c.save()
        c.clipRect(l, t, r, b)
        fill.color = cHazard
        c.drawRect(l, t, r, b, fill)
        stripe.color = cBlack
        val hgt = b - t
        val sw = U * 0.028f
        stripe.strokeWidth = sw
        var x = l - hgt
        while (x < r + hgt) {
            c.drawLine(x, b, x + hgt, t, stripe)
            x += sw * 2f
        }
        c.restore()
    }

    private fun drawBelt(c: Canvas) {
        // Beine
        fill.color = cSteelDark
        var lx = U * 0.12f
        while (lx < gateX - U * 0.05f) {
            c.drawRect(lx - U * 0.018f, beltY, lx + U * 0.018f, H, fill)
            lx += U * 0.42f
        }
        // Rahmen mit Warnstreifen
        hazard(c, 0f, beltY + U * 0.005f, gateX, beltY + U * 0.045f)
        fill.color = cSteel
        c.drawRect(0f, beltY + U * 0.045f, gateX, beltY + U * 0.06f, fill)
        // Bandfläche
        c.drawRect(0f, beltTop, gateX, beltY + U * 0.005f, beltPaint)
        // Lamellen
        stroke.color = 0xFF55606E.toInt(); stroke.strokeWidth = U * 0.004f
        val sp = U * 0.06f
        var x = (beltOffset % sp) - sp
        while (x < gateX) {
            if (x > 0f) c.drawLine(x, beltTop + U * 0.004f, x, beltY, stroke)
            x += sp
        }
        // Rollen
        val rr = U * 0.017f
        val ang = beltOffset / rr
        var rx = U * 0.04f
        while (rx < gateX) {
            fill.color = cSteelLight
            c.drawCircle(rx, beltY + U * 0.025f, rr, fill)
            stroke.color = cSteelDark; stroke.strokeWidth = U * 0.005f
            c.drawLine(rx - cos(ang) * rr * 0.8f, beltY + U * 0.025f - sin(ang) * rr * 0.8f,
                rx + cos(ang) * rr * 0.8f, beltY + U * 0.025f + sin(ang) * rr * 0.8f, stroke)
            rx += U * 0.14f
        }
    }

    private fun drawChutes(c: Canvas) {
        stroke.color = cSteelDark; stroke.strokeWidth = U * 0.05f
        c.drawLine(gateX, beltTop, binL, binCy[0] + binH * 0.1f, stroke)
        c.drawLine(gateX, beltY, binL, binCy[1] - binH * 0.1f, stroke)
        c.drawLine(gateX, beltY - U * 0.01f, binL, binCy[2], stroke)
        stroke.color = cSteelLight; stroke.strokeWidth = U * 0.008f
        c.drawLine(gateX, beltTop - U * 0.02f, binL, binCy[0] + binH * 0.1f - U * 0.02f, stroke)
        c.drawLine(gateX, beltY + U * 0.02f, binL, binCy[1] - binH * 0.1f + U * 0.02f, stroke)
        c.drawLine(gateX, beltY - U * 0.03f, binL, binCy[2] - U * 0.02f, stroke)
    }

    private fun binColor(b: Int): Int = when (b) {
        0 -> mapTop
        1 -> 1 - mapTop
        else -> 2
    }

    private fun drawBins(c: Canvas, time: Float) {
        val warnBlink = swapWarn > 0f && ((time * 8f).toInt() % 2 == 0)
        for (b in 0..2) {
            val bump = if (binBump[b] > 0f) binBump[b] * U * 0.012f else 0f
            val cy = binCy[b]
            val l = binL - bump; val r = binR + bump
            val t = cy - binH * 0.5f - bump; val btm = cy + binH * 0.5f
            val col = binColor(b)
            // Innenleben (Füllstand)
            fill.color = 0xFF0C0F14.toInt()
            c.drawRect(l, t, r, btm, fill)
            val fillH = binH * 0.55f * min(1f, binFill[b] / 20f)
            if (fillH > 0f) {
                fill.color = colPartDark[col]
                c.drawRect(l + U * 0.01f, t + binH * 0.25f + (binH * 0.55f - fillH), r - U * 0.01f, t + binH * 0.8f, fill)
            }
            // Front der Kiste (unterer Teil)
            fill.color = cSteel
            c.drawRect(l, t + binH * 0.35f, r, btm, fill)
            hazard(c, l, btm - binH * 0.16f, r, btm)
            // Farbschild
            val sc = if (warnBlink && b < 2) colPart[1 - col] else colPart[col]
            fill.color = sc
            rect.set(l + U * 0.02f, t + binH * 0.42f, r - U * 0.02f, btm - binH * 0.2f)
            c.drawRoundRect(rect, U * 0.01f, U * 0.01f, fill)
            // Symbol
            val ix = (l + r) * 0.5f; val iy = (rect.top + rect.bottom) * 0.5f
            if (b == 2) {
                c.save(); c.translate(ix, iy); c.rotate(time * 40f); c.scale(U * 0.028f, U * 0.028f)
                fill.color = cBlack; c.drawPath(starPath, fill); c.restore()
            } else {
                c.save(); c.translate(ix, iy); c.scale(U * 0.026f, U * 0.026f)
                fill.color = colPartDark[if (warnBlink) 1 - col else col]
                c.drawPath(gearPath, fill); c.restore()
            }
            // Nieten
            fill.color = cSteelLight
            c.drawCircle(l + U * 0.012f, t + binH * 0.38f + U * 0.008f, U * 0.006f, fill)
            c.drawCircle(r - U * 0.012f, t + binH * 0.38f + U * 0.008f, U * 0.006f, fill)
            // Rand
            stroke.color = cSteelDark; stroke.strokeWidth = U * 0.008f
            c.drawRect(l, t, r, btm, stroke)
            if (swapAnim > 0f && b < 2) {
                stroke.color = theme.accent; stroke.alpha = (swapAnim * 255f).toInt().coerceIn(0, 255)
                stroke.strokeWidth = U * 0.012f
                c.drawRect(l - U * 0.01f, t - U * 0.01f, r + U * 0.01f, btm + U * 0.01f, stroke)
                stroke.alpha = 255
            }
        }
    }

    private fun drawGate(c: Canvas, time: Float) {
        // Pfosten
        fill.color = cSteel
        c.drawRect(gateX - U * 0.02f, beltY, gateX + U * 0.02f, H, fill)
        hazard(c, gateX - U * 0.02f, H * 0.9f, gateX + U * 0.02f, H)
        // Weichenklappe
        c.save()
        c.translate(gateX, beltTop)
        c.rotate(flap * 57.2958f)
        fill.color = cHazard
        rect.set(-U * 0.012f, -U * 0.012f, U * 0.11f, U * 0.012f)
        c.drawRoundRect(rect, U * 0.008f, U * 0.008f, fill)
        c.restore()
        fill.color = cSteelLight
        c.drawCircle(gateX, beltTop, U * 0.022f, fill)
        fill.color = cSteelDark
        c.drawCircle(gateX, beltTop, U * 0.009f, fill)
        // Rundumleuchte
        val bx = gateX; val by = beltTop - U * 0.09f
        fill.color = cSteelDark
        c.drawRect(bx - U * 0.006f, by, bx + U * 0.006f, beltTop - U * 0.02f, fill)
        val alarm = swapWarn > 0f || redFlash > 0f
        val lampCol = if (alarm) cRed else theme.accent
        val sp = if (alarm) 14f else 4f
        val glow = 0.5f + 0.5f * sin(time * sp)
        fill.color = lampCol; fill.alpha = (40 + 90 * glow).toInt()
        c.drawCircle(bx, by, U * (0.035f + 0.02f * glow), fill)
        fill.alpha = 255
        c.drawCircle(bx, by, U * 0.018f, fill)
        fill.color = 0xFFFFFFFF.toInt(); fill.alpha = 180
        c.drawCircle(bx + cos(time * sp) * U * 0.008f, by - U * 0.004f, U * 0.006f, fill)
        fill.alpha = 255
    }

    private fun drawFrontMarker(c: Canvas, time: Float) {
        if (dying >= 0f) return
        var front = -1
        var fx = W * 0.04f
        for (i in 0 until N) if (pState[i] == 1 && pX[i] > fx) { fx = pX[i]; front = i }
        if (front < 0) return
        val x = pX[front]; val y = pY[front]
        val danger = ((x - gateX * 0.6f) / (gateX * 0.4f)).coerceIn(0f, 1f)
        stroke.color = if (pColor[front] == 2) colPart[2] else (if (danger > 0.7f && (time * 10f).toInt() % 2 == 0) cRed else 0xFFFFFFFF.toInt())
        stroke.alpha = 200
        stroke.strokeWidth = U * 0.006f
        val r = partR * (1.35f + 0.08f * sin(time * 10f))
        // Eckklammern wie ein Scanner
        val l = x - r; val t = y - r; val rr = x + r; val b = y + r; val s = r * 0.4f
        c.drawLine(l, t, l + s, t, stroke); c.drawLine(l, t, l, t + s, stroke)
        c.drawLine(rr, t, rr - s, t, stroke); c.drawLine(rr, t, rr, t + s, stroke)
        c.drawLine(l, b, l + s, b, stroke); c.drawLine(l, b, l, b - s, stroke)
        c.drawLine(rr, b, rr - s, b, stroke); c.drawLine(rr, b, rr, b - s, stroke)
        stroke.alpha = 255
    }

    private fun drawPart(c: Canvas, x: Float, y: Float, col: Int, shape: Int, rot: Float, time: Float) {
        val r = partR
        c.save()
        c.translate(x, y)
        if (rot != 0f) c.rotate(rot * 57.2958f)
        val main = colPart[col]; val dark = colPartDark[col]; val light = colPartLight[col]
        stroke.color = dark; stroke.strokeWidth = r * 0.14f
        if (col == 2) {
            // Goldener Energiekern
            val g = 0.5f + 0.5f * sin(time * 8f)
            fill.color = main; fill.alpha = (50 + 60 * g).toInt()
            c.drawCircle(0f, 0f, r * (1.35f + 0.15f * g), fill)
            fill.alpha = 255
            tmpPath.reset()
            for (i in 0 until 6) {
                val a = i * PI.toFloat() / 3f
                if (i == 0) tmpPath.moveTo(cos(a) * r, sin(a) * r) else tmpPath.lineTo(cos(a) * r, sin(a) * r)
            }
            tmpPath.close()
            fill.color = main; c.drawPath(tmpPath, fill); c.drawPath(tmpPath, stroke)
            c.save(); c.rotate(time * 120f); c.scale(r * 0.55f, r * 0.55f)
            fill.color = light; c.drawPath(starPath, fill)
            c.restore()
        } else when (shape) {
            0 -> { // Kopf
                stroke.strokeWidth = r * 0.1f
                c.drawLine(0f, -r * 0.8f, 0f, -r * 1.25f, stroke)
                fill.color = cRed; c.drawCircle(0f, -r * 1.25f, r * 0.14f, fill)
                rect.set(-r, -r * 0.8f, r, r * 0.85f)
                fill.color = main; c.drawRoundRect(rect, r * 0.3f, r * 0.3f, fill)
                stroke.strokeWidth = r * 0.12f; c.drawRoundRect(rect, r * 0.3f, r * 0.3f, stroke)
                fill.color = light; c.drawRect(-r * 0.75f, -r * 0.62f, r * 0.75f, -r * 0.48f, fill)
                fill.color = cBlack
                rect.set(-r * 0.72f, -r * 0.32f, r * 0.72f, r * 0.22f)
                c.drawRoundRect(rect, r * 0.2f, r * 0.2f, fill)
                fill.color = 0xFFFFFFFF.toInt()
                c.drawCircle(-r * 0.35f, -r * 0.05f, r * 0.17f, fill)
                c.drawCircle(r * 0.35f, -r * 0.05f, r * 0.17f, fill)
                fill.color = dark
                c.drawRect(-r * 0.45f, r * 0.45f, r * 0.45f, r * 0.6f, fill)
            }
            1 -> { // Zahnrad
                c.save(); c.rotate(-x / r * 57.2958f * 0.5f); c.scale(r * 1.05f, r * 1.05f)
                fill.color = dark; c.drawPath(gearPath, fill)
                c.scale(0.86f, 0.86f)
                fill.color = main; c.drawPath(gearPath, fill)
                c.restore()
                fill.color = light; c.drawCircle(-r * 0.3f, -r * 0.3f, r * 0.12f, fill)
            }
            2 -> { // Greifarm
                stroke.strokeWidth = r * 0.16f
                c.drawLine(r * 0.45f, -r * 0.1f, r * 1.0f, -r * 0.55f, stroke)
                c.drawLine(r * 0.45f, r * 0.1f, r * 1.0f, r * 0.55f, stroke)
                rect.set(-r * 1.05f, -r * 0.35f, r * 0.55f, r * 0.35f)
                fill.color = main; c.drawRoundRect(rect, r * 0.35f, r * 0.35f, fill)
                stroke.strokeWidth = r * 0.12f; c.drawRoundRect(rect, r * 0.35f, r * 0.35f, stroke)
                fill.color = dark; c.drawCircle(-r * 0.25f, 0f, r * 0.2f, fill)
                fill.color = light; c.drawRect(-r * 0.8f, -r * 0.25f, r * 0.3f, -r * 0.14f, fill)
            }
            else -> { // Rumpf
                rect.set(-r * 0.95f, -r * 0.9f, r * 0.95f, r * 0.9f)
                fill.color = main; c.drawRoundRect(rect, r * 0.15f, r * 0.15f, fill)
                stroke.strokeWidth = r * 0.12f; c.drawRoundRect(rect, r * 0.15f, r * 0.15f, stroke)
                fill.color = light; c.drawRect(-r * 0.8f, -r * 0.78f, r * 0.8f, -r * 0.62f, fill)
                val blink = 0.5f + 0.5f * sin(time * 6f + x)
                fill.color = cBlack; c.drawCircle(0f, 0f, r * 0.38f, fill)
                fill.color = theme.accent2; fill.alpha = (120 + 135 * blink).toInt()
                c.drawCircle(0f, 0f, r * 0.24f, fill); fill.alpha = 255
                fill.color = dark
                c.drawCircle(-r * 0.7f, r * 0.68f, r * 0.09f, fill)
                c.drawCircle(r * 0.7f, r * 0.68f, r * 0.09f, fill)
            }
        }
        c.restore()
    }

    private fun drawPanel(c: Canvas, time: Float) {
        // Steuerpult unten links
        val px = W * 0.12f; val py = H * 0.84f
        rect.set(px - U * 0.11f, py - U * 0.1f, px + U * 0.52f, py + U * 0.12f)
        fill.color = 0xEE1E2633.toInt()
        c.drawRoundRect(rect, U * 0.02f, U * 0.02f, fill)
        stroke.color = cSteelLight; stroke.strokeWidth = U * 0.005f
        c.drawRoundRect(rect, U * 0.02f, U * 0.02f, stroke)

        // Tachometer (Bandgeschwindigkeit)
        val gr = U * 0.075f
        fill.color = 0xFFE8E2D0.toInt(); c.drawCircle(px, py + U * 0.01f, gr, fill)
        stroke.color = cSteelDark; stroke.strokeWidth = U * 0.008f
        c.drawCircle(px, py + U * 0.01f, gr, stroke)
        rect.set(px - gr * 0.8f, py + U * 0.01f - gr * 0.8f, px + gr * 0.8f, py + U * 0.01f + gr * 0.8f)
        stroke.color = cRed; stroke.strokeWidth = U * 0.01f; stroke.strokeCap = Paint.Cap.BUTT
        c.drawArc(rect, -45f, 45f, false, stroke)
        stroke.strokeCap = Paint.Cap.ROUND
        val inten = intensity()
        val a = (PI.toFloat() * (0.75f + 1.5f * inten)) + sin(time * 30f) * 0.03f * (0.3f + inten)
        stroke.color = cBlack; stroke.strokeWidth = U * 0.007f
        c.drawLine(px, py + U * 0.01f, px + cos(a) * gr * 0.75f, py + U * 0.01f + sin(a) * gr * 0.75f, stroke)
        fill.color = cRed; c.drawCircle(px, py + U * 0.01f, U * 0.01f, fill)

        // Leben als Signallampen
        for (i in 0 until 3) {
            val lx = px + U * 0.14f + i * U * 0.075f
            val ly = py - U * 0.035f
            fill.color = cSteelDark; c.drawCircle(lx, ly, U * 0.03f, fill)
            if (i < lives) {
                val pulse = if (lives == 1) 0.5f + 0.5f * sin(time * 10f) else 1f
                fill.color = 0xFF39FF6A.toInt(); fill.alpha = (100 + 155 * pulse).toInt()
                c.drawCircle(lx, ly, U * 0.022f, fill); fill.alpha = 255
                fill.color = 0xFFD8FFE0.toInt(); c.drawCircle(lx - U * 0.007f, ly - U * 0.007f, U * 0.006f, fill)
            } else {
                fill.color = 0xFF4A1512.toInt(); c.drawCircle(lx, ly, U * 0.022f, fill)
            }
        }
        // Combo-Anzeige
        text.textSize = U * 0.045f
        text.color = 0xFF8C99AA.toInt()
        text.textAlign = Paint.Align.LEFT
        c.drawText("COMBO", px + U * 0.11f, py + U * 0.07f, text)
        text.textSize = U * 0.06f
        text.color = if (combo >= 10) theme.accent else theme.text
        c.drawText("×", px + U * 0.27f, py + U * 0.075f, text)
        c.drawText(comboStr, px + U * 0.31f, py + U * 0.075f, text)
        text.textAlign = Paint.Align.CENTER
    }
}
