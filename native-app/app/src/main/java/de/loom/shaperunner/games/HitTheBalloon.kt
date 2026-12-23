package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Hit the Balloon – Jahrmarkt-Ballonplatzen (nach Pang 1989 / Casual-Balloon-Pop).
 * Ballons steigen auf, Tippen lässt sie platzen. Kleine Ballons bringen mehr Punkte, schnelle
 * Treffer bauen eine Kombo auf. Stachel-Ballons mit Totenkopf kosten ein Leben, Ballontrauben
 * zerfallen in mehrere kleine Ballons. Fünf entwischte Ballons oder alle Leben weg = Ende.
 */
class HitTheBalloon : MiniGame() {

    override val info = GameInfo(
        14, "balloon", "Hit the Balloon", "Pang (1989)",
        "Tippe auf die Ballons, aber nie auf die Stachel-Ballons mit Totenkopf!",
        "Tap the balloons to pop them, but never tap the spiky skull balloons!"
    )

    override val theme = Theme(
        0xFF5BB8F0.toInt(), 0xDDB8264A.toInt(), Color.WHITE, 0xFFFFD23F.toInt(), 0xFFFF4F7B.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )

    // Jahrmarkt-Walzer in Dur, Drehorgel-artige Pulswellen, Umpa-Bass
    override val song = Song(
        bpm = 138f, bpmMax = 178f, root = 60, scale = Scales.MAJOR,
        progression = intArrayOf(0, 0, 4, 4, 3, 0, 4, 0),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.WALTZ, bassStyle = BassStyle.OOMPAH,
        swing = 0.1f, density = 0.6f, leadOctave = 1, echo = 0.18f, vibrato = 0.45f, seed = 1414
    )

    override val sfx = arrayOf(
        SfxDef(Wave.PULSE50, 2400f, 600f, 0.06f, 0.26f, noise = 0.65f),                       // 0 Plopp klein
        SfxDef(Wave.PULSE50, 1500f, 320f, 0.08f, 0.28f, noise = 0.7f),                        // 1 Plopp mittel
        SfxDef(Wave.PULSE50, 900f, 150f, 0.11f, 0.30f, noise = 0.75f),                        // 2 Plopp groß
        SfxDef(Wave.SAW, 220f, 55f, 0.45f, 0.32f, noise = 0.35f, crush = 0.5f),               // 3 Stachel-Treffer
        SfxDef(Wave.PULSE25, 900f, 220f, 0.5f, 0.2f, vibrato = 0.6f),                         // 4 Ballon entwischt
        SfxDef(Wave.PULSE25, 1046f, 1046f, 0.3f, 0.24f, arp = intArrayOf(0, 4, 7, 12, 16)),   // 5 Goldballon
        SfxDef(Wave.TRI, 523f, 523f, 0.35f, 0.3f, arp = intArrayOf(0, 7, 12, 19)),           // 6 Extraleben
        SfxDef(Wave.PULSE50, 660f, 660f, 0.8f, 0.28f, arp = intArrayOf(12, 7, 4, 0, -5, -12)) // 7 Spielende
    )

    // ---------------------------------------------------------------- Typen
    private val T_SMALL = 0
    private val T_MED = 1
    private val T_LARGE = 2
    private val T_CLUSTER = 3
    private val T_SPIKY = 4
    private val T_GOLD = 5
    private val T_HEART = 6

    // ---------------------------------------------------------------- Farben
    private val balMain = intArrayOf(
        0xFFFF3B4E.toInt(), 0xFFFF9A1F.toInt(), 0xFFFFD620.toInt(), 0xFF3DD16B.toInt(),
        0xFF2F8BFF.toInt(), 0xFF9B5CFF.toInt(), 0xFFFF5FB8.toInt()
    )
    private val balDark = IntArray(balMain.size)
    private val balLine = IntArray(balMain.size)
    private val flagCols = intArrayOf(
        0xFFFF3B4E.toInt(), 0xFFFFD620.toInt(), 0xFF2F8BFF.toInt(), 0xFF3DD16B.toInt(),
        0xFFFF9A1F.toInt(), 0xFFFF5FB8.toInt()
    )
    private val GOLD = 0xFFFFC72C.toInt()
    private val GOLD_D = 0xFFC98A00.toInt()
    private val SPIKE = 0xFF3A2348.toInt()
    private val SPIKE_D = 0xFF1C0F26.toInt()
    private val HEART = 0xFFFF6FA8.toInt()
    private val HEART_D = 0xFFD43C7A.toInt()

    // ---------------------------------------------------------------- Ballons
    private val MAX = 56
    private val bOn = BooleanArray(MAX)
    private val bType = IntArray(MAX)
    private val bX = FloatArray(MAX)
    private val bY = FloatArray(MAX)
    private val bR = FloatArray(MAX)
    private val bVx = FloatArray(MAX)
    private val bVy = FloatArray(MAX)
    private val bPh = FloatArray(MAX)
    private val bCol = IntArray(MAX)
    private val bN = IntArray(MAX)          // Anzahl Ballons in einer Traube
    private val bAge = FloatArray(MAX)
    private val bSubCol = IntArray(MAX * 5) // Farben der Traubenballons

    // ---------------------------------------------------------------- Plopp-Ringe
    private val RMAX = 20
    private val rX = FloatArray(RMAX)
    private val rY = FloatArray(RMAX)
    private val rR = FloatArray(RMAX)
    private val rT = FloatArray(RMAX)
    private val rC = IntArray(RMAX)

    // ---------------------------------------------------------------- Wolken
    private val CL = 6
    private val cX = FloatArray(CL)
    private val cY = FloatArray(CL)
    private val cS = FloatArray(CL)
    private val cV = FloatArray(CL)

    // Traubenversatz (Einheitskreis), für bis zu 5 Ballons
    private val subDx = floatArrayOf(-0.55f, 0.55f, 0f, -0.9f, 0.9f)
    private val subDy = floatArrayOf(-0.2f, -0.2f, -0.85f, 0.35f, 0.35f)

    // ---------------------------------------------------------------- Zustand
    private var t = 0f
    private var diff = 0f
    private var spawnT = 0f
    private var lives = 3
    private var escaped = 0
    private val MAX_ESC = 5
    private var combo = 0
    private var comboT = 0f
    private var dead = false
    private var wheelA = 0f
    private var escFlash = 0f
    private var hurtFlash = 0f
    private var lifeFlash = 0f
    private var lastBand = 0

    // ---------------------------------------------------------------- Zeichenwerkzeuge
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val skyP = Paint()
    private val path = Path()
    private val path2 = Path()
    private val oval = RectF()
    private var skyH = -1f
    private var skyW = -1f

    // ======================================================================
    override fun reset() {
        for (i in balMain.indices) {
            balDark[i] = shade(balMain[i], 0.72f)
            balLine[i] = shade(balMain[i], 0.45f)
        }
        val w = host.w; val h = host.h; val u = host.u
        if (h != skyH || w != skyW) {
            skyH = h; skyW = w
            skyP.shader = LinearGradient(0f, 0f, 0f, h,
                intArrayOf(0xFF3FA7EE.toInt(), 0xFF8FD3F7.toInt(), 0xFFFFE9B8.toInt()),
                floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        }
        bOn.fill(false); rT.fill(0f)
        for (i in 0 until CL) {
            cX[i] = host.rnd.nextFloat() * w
            cY[i] = h * (0.16f + host.rnd.nextFloat() * 0.32f)
            cS[i] = u * (0.05f + host.rnd.nextFloat() * 0.05f)
            cV[i] = u * (0.01f + host.rnd.nextFloat() * 0.025f)
        }
        t = 0f; diff = 0f; spawnT = 1.6f   // Schonfrist
        lives = 3; escaped = 0; combo = 0; comboT = 0f
        dead = false; wheelA = 0f; escFlash = 0f; hurtFlash = 0f; lifeFlash = 0f; lastBand = 0
    }

    private fun shade(c: Int, f: Float): Int =
        Color.argb(255, (Color.red(c) * f).toInt(), (Color.green(c) * f).toInt(), (Color.blue(c) * f).toInt())

    private fun freeSlot(): Int { for (i in 0 until MAX) if (!bOn[i]) return i; return -1 }

    private fun radiusOf(type: Int): Float {
        val u = host.u
        return when (type) {
            T_SMALL -> u * 0.045f
            T_MED -> u * 0.064f
            T_LARGE -> u * 0.085f
            T_CLUSTER -> u * 0.04f
            T_SPIKY -> u * 0.068f
            T_GOLD -> u * 0.04f
            else -> u * 0.06f
        }
    }

    private fun speedMul(): Float = 1f + 1.35f * diff + 0.012f * (t - 90f).coerceAtLeast(0f)

    private fun spawnOne() {
        val i = freeSlot(); if (i < 0) return
        val rnd = host.rnd
        val roll = rnd.nextFloat()
        val spikyP = 0.07f + 0.2f * diff
        val clusterP = 0.06f + 0.08f * diff
        val type = when {
            t > 6f && roll < spikyP -> T_SPIKY
            t > 10f && roll < spikyP + clusterP -> T_CLUSTER
            t > 15f && roll < spikyP + clusterP + 0.04f -> T_GOLD
            lives < 3 && t > 20f && roll < spikyP + clusterP + 0.06f -> T_HEART
            else -> {
                val s = rnd.nextFloat()
                val smallP = 0.2f + 0.25f * diff
                if (s < smallP) T_SMALL else if (s < smallP + 0.4f) T_MED else T_LARGE
            }
        }
        val r = radiusOf(type)
        val ext = if (type == T_CLUSTER) r * 2.0f else r
        val minX = host.w * 0.04f + ext
        val maxX = host.w * 0.96f - ext
        bOn[i] = true; bType[i] = type; bR[i] = r
        bX[i] = minX + rnd.nextFloat() * (maxX - minX)
        bY[i] = host.h + r * 1.3f + (if (type == T_CLUSTER) r * 1.5f else 0f)
        bVx[i] = 0f
        val sizeF = when (type) {
            T_SMALL -> 1.3f; T_MED -> 1.1f; T_LARGE -> 0.9f; T_CLUSTER -> 0.8f
            T_SPIKY -> 0.95f; T_GOLD -> 1.65f; else -> 1.05f
        }
        bVy[i] = -host.u * (0.19f + rnd.nextFloat() * 0.07f) * sizeF * speedMul()
        bPh[i] = rnd.nextFloat() * 6.28f
        bCol[i] = rnd.nextInt(balMain.size)
        bAge[i] = 0f
        if (type == T_CLUSTER) {
            bN[i] = 3 + rnd.nextInt(if (diff > 0.4f) 3 else 2)
            for (k in 0 until 5) bSubCol[i * 5 + k] = rnd.nextInt(balMain.size)
        }
    }

    private fun spawnChild(x: Float, y: Float, col: Int, vx: Float) {
        val i = freeSlot(); if (i < 0) return
        bOn[i] = true; bType[i] = T_SMALL; bR[i] = radiusOf(T_SMALL) * 0.95f
        bX[i] = x; bY[i] = y; bVx[i] = vx
        bVy[i] = -host.u * (0.24f + host.rnd.nextFloat() * 0.08f) * speedMul()
        bPh[i] = host.rnd.nextFloat() * 6.28f; bCol[i] = col; bAge[i] = 0f
    }

    private fun ring(x: Float, y: Float, r: Float, col: Int) {
        var best = 0; var bt = 99f
        for (k in 0 until RMAX) if (rT[k] < bt) { bt = rT[k]; best = k }
        rX[best] = x; rY[best] = y; rR[best] = r; rT[best] = 1f; rC[best] = col
    }

    // ======================================================================
    override fun update(dt: Float) {
        if (dead) return
        val u = host.u; val w = host.w; val h = host.h
        t += dt
        diff = min(1f, t / 95f)
        wheelA += dt * 0.18f
        escFlash = (escFlash - dt * 2.5f).coerceAtLeast(0f)
        hurtFlash = (hurtFlash - dt * 2f).coerceAtLeast(0f)
        lifeFlash = (lifeFlash - dt * 1.5f).coerceAtLeast(0f)
        if (comboT > 0f) { comboT -= dt; if (comboT <= 0f) combo = 0 }

        for (k in 0 until CL) {
            cX[k] += cV[k] * dt
            if (cX[k] - cS[k] * 3f > w) cX[k] = -cS[k] * 3f
        }
        for (k in 0 until RMAX) if (rT[k] > 0f) rT[k] -= dt * 3.2f

        // Spawnen
        spawnT -= dt
        if (spawnT <= 0f) {
            spawnOne()
            if (diff > 0.35f && host.rnd.nextFloat() < diff * 0.45f) spawnOne()
            if (diff > 0.75f && host.rnd.nextFloat() < 0.2f) spawnOne()
            spawnT = (1.05f - 0.6f * diff) * (0.75f + host.rnd.nextFloat() * 0.5f)
        }

        // Kleine Belohnungs-Popups bei Fortschritt
        val band = (t / 30f).toInt()
        if (band > lastBand) { lastBand = band; host.popup(w * 0.45f, h * 0.3f, "FASTER!", theme.accent) }

        // Bewegung
        for (i in 0 until MAX) if (bOn[i]) {
            bAge[i] += dt
            bPh[i] += dt * (if (bType[i] == T_GOLD) 5f else 1.6f)
            val drift = sin(bPh[i]) * u * (if (bType[i] == T_GOLD) 0.22f else 0.035f)
            bVx[i] *= exp(-2.2f * dt)
            bX[i] += (bVx[i] + drift) * dt
            bY[i] += bVy[i] * dt
            val r = bR[i]
            if (bX[i] < r) { bX[i] = r; bVx[i] = -bVx[i] * 0.5f }
            if (bX[i] > w - r) { bX[i] = w - r; bVx[i] = -bVx[i] * 0.5f }
            val top = if (bType[i] == T_CLUSTER) bY[i] + r * 1.2f else bY[i] + r
            if (top < 0f) {
                bOn[i] = false
                val ty = bType[i]
                if (ty != T_SPIKY && ty != T_GOLD && ty != T_HEART) {
                    escaped++
                    escFlash = 1f
                    host.sfx(4); host.shake(0.25f)
                    host.popup(bX[i].coerceIn(w * 0.08f, w * 0.92f), h * 0.18f, "ESCAPED!", 0xFFFF3B4E.toInt())
                    combo = 0; comboT = 0f
                    if (escaped >= MAX_ESC) { endGame(); return }
                }
            }
        }
    }

    private fun endGame() {
        if (dead) return
        dead = true
        host.sfx(7)
        host.shake(0.6f)
        host.gameOver()
    }

    // ======================================================================
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (dead) return
        val u = host.u
        var best = -1; var bestD = 9f
        for (i in 0 until MAX) if (bOn[i]) {
            val ty = bType[i]
            val hitR = when (ty) {
                T_SPIKY -> bR[i] * 0.85f
                T_CLUSTER -> bR[i] * 2.3f
                else -> (bR[i] * 1.3f).coerceAtLeast(u * 0.065f)
            }
            val cy = if (ty == T_CLUSTER) bY[i] - bR[i] * 0.2f else bY[i]
            val dx = x - bX[i]; val dy = y - cy
            val d = sqrt(dx * dx + dy * dy) / hitR
            // Stachel-Ballons nur, wenn sie wirklich gemeint sind
            val dd = if (ty == T_SPIKY) d * 1.15f else d
            if (d < 1f && dd < bestD) { bestD = dd; best = i }
        }
        if (best < 0) return
        pop(best)
    }

    private fun pop(i: Int) {
        val x = bX[i]; val y = bY[i]; val r = bR[i]; val ty = bType[i]
        bOn[i] = false
        if (ty == T_SPIKY) {
            lives--
            combo = 0; comboT = 0f
            hurtFlash = 1f
            host.sfx(3); host.shake(0.75f)
            host.burst(x, y, 0xFFFF2040.toInt(), 30)
            host.burst(x, y, SPIKE, 16)
            ring(x, y, r * 1.6f, 0xFFFF2040.toInt())
            host.popup(x, y - r, "OUCH!", 0xFFFF2040.toInt())
            if (lives <= 0) endGame()
            return
        }
        combo++; comboT = 1.25f
        val mult = 1 + min(combo, 20) / 5
        val base = when (ty) {
            T_SMALL -> 30; T_MED -> 20; T_LARGE -> 10; T_CLUSTER -> 10
            T_GOLD -> 100; else -> 25
        }
        val pts = base * mult
        host.addScore(pts)
        when (ty) {
            T_CLUSTER -> {
                host.sfx(1)
                val n = bN[i]
                for (k in 0 until n) {
                    val sx = x + subDx[k] * r * 1.4f
                    val sy = y + subDy[k] * r * 1.4f
                    spawnChild(sx, sy, bSubCol[i * 5 + k], subDx[k] * host.u * 0.9f + (k - n / 2f) * host.u * 0.15f)
                }
                host.burst(x, y + r * 1.8f, 0xFFFFFFFF.toInt(), 10)
                ring(x, y, r * 2.4f, 0xFFFFFFFF.toInt())
            }
            T_GOLD -> {
                host.sfx(5); host.shake(0.2f)
                host.burst(x, y, GOLD, 34)
                host.burst(x, y, 0xFFFFFFFF.toInt(), 12)
                ring(x, y, r * 2.5f, GOLD)
            }
            T_HEART -> {
                host.sfx(6)
                if (lives < 3) { lives++; lifeFlash = 1f }
                host.burst(x, y, HEART, 26)
                ring(x, y, r * 2f, HEART)
                host.popup(x, y - r * 1.5f, "+LIFE", HEART)
            }
            else -> {
                host.sfx(ty)          // 0/1/2 = Plopp klein/mittel/groß
                host.burst(x, y, balMain[bCol[i]], if (ty == T_LARGE) 26 else 18)
                ring(x, y, r * 1.8f, balMain[bCol[i]])
            }
        }
        host.popup(x, y - r * 0.5f, "+$pts", if (ty == T_GOLD) GOLD else Color.WHITE)
        if (combo == 5 || combo == 10 || combo == 15 || combo == 20) {
            host.popup(x, y - r * 2.2f, "COMBO x$mult", theme.accent)
        }
    }

    override fun intensity(): Float = diff

    // ======================================================================
    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val u = host.u
        c.drawRect(0f, 0f, w, h, skyP)
        drawSun(c, w * 0.1f, h * 0.24f, u * 0.075f)
        p.style = Paint.Style.FILL
        for (k in 0 until CL) drawCloud(c, cX[k], cY[k], cS[k])

        drawWheel(c, w * 0.22f, h * 0.6f, h * 0.27f)
        drawTent(c, w * 0.6f, h * 0.93f, u * 0.5f, h * 0.24f, h * 0.13f, 0xFFE8323F.toInt())
        drawTent(c, w * 0.8f, h * 0.93f, u * 0.3f, h * 0.16f, h * 0.09f, 0xFF2F7BEF.toInt())
        drawTent(c, w * 0.4f, h * 0.93f, u * 0.26f, h * 0.13f, h * 0.08f, 0xFF27A85A.toInt())

        // Wiese + Zaun
        p.color = 0xFF5CC264.toInt()
        c.drawRect(0f, h * 0.92f, w, h, p)
        p.color = 0xFF46A651.toInt()
        c.drawRect(0f, h * 0.96f, w, h, p)
        sp.color = 0xFFF6EBD0.toInt(); sp.strokeWidth = u * 0.008f
        c.drawLine(0f, h * 0.935f, w, h * 0.935f, sp)
        var fx = u * 0.03f
        while (fx < w) { c.drawLine(fx, h * 0.915f, fx, h * 0.97f, sp); fx += u * 0.09f }

        drawBunting(c, w, h, u)

        // Ballons
        for (i in 0 until MAX) if (bOn[i]) {
            when (bType[i]) {
                T_CLUSTER -> drawCluster(c, i)
                T_SPIKY -> drawSpiky(c, bX[i], bY[i], bR[i], bPh[i])
                T_GOLD -> drawBalloon(c, bX[i], bY[i], bR[i], GOLD, GOLD_D, shade(GOLD, 0.45f), bPh[i], true)
                T_HEART -> {
                    drawBalloon(c, bX[i], bY[i], bR[i], HEART, HEART_D, shade(HEART, 0.45f), bPh[i], false)
                    p.color = Color.WHITE
                    heartPath(bX[i], bY[i] + bR[i] * 0.1f, bR[i] * 0.5f)
                    c.drawPath(path, p)
                }
                else -> { val ci = bCol[i]; drawBalloon(c, bX[i], bY[i], bR[i], balMain[ci], balDark[ci], balLine[ci], bPh[i], false) }
            }
        }

        // Plopp-Ringe
        sp.style = Paint.Style.STROKE
        for (k in 0 until RMAX) if (rT[k] > 0f) {
            val f = 1f - rT[k]
            sp.color = rC[k]; sp.alpha = (rT[k] * 220).toInt().coerceIn(0, 255)
            sp.strokeWidth = u * 0.012f * rT[k] + 1f
            c.drawCircle(rX[k], rY[k], rR[k] * (0.4f + f), sp)
            // kleine Strahlen
            for (j in 0 until 8) {
                val a = j * (PI.toFloat() / 4f)
                val r0 = rR[k] * (0.6f + f * 1.1f); val r1 = r0 + u * 0.02f * rT[k]
                c.drawLine(rX[k] + cos(a) * r0, rY[k] + sin(a) * r0, rX[k] + cos(a) * r1, rY[k] + sin(a) * r1, sp)
            }
        }
        sp.alpha = 255

        // Bildschirmrand-Effekte
        if (escFlash > 0f) {
            p.color = 0xFFFF3B4E.toInt(); p.alpha = (escFlash * 120).toInt()
            c.drawRect(0f, 0f, w, h * 0.035f, p)
            p.alpha = 255
        }
        if (hurtFlash > 0f) {
            sp.color = 0xFFFF2040.toInt(); sp.alpha = (hurtFlash * 160).toInt()
            sp.strokeWidth = u * 0.05f
            c.drawRect(0f, 0f, w, h, sp)
            sp.alpha = 255
        }
        drawHud(c, w, h, u)
    }

    // ---------------------------------------------------------------- Hintergrund
    private fun drawSun(c: Canvas, x: Float, y: Float, r: Float) {
        p.style = Paint.Style.FILL
        p.color = 0x55FFF2A8
        c.drawCircle(x, y, r * 1.6f, p)
        sp.color = 0xAAFFE066.toInt(); sp.strokeWidth = r * 0.12f
        for (j in 0 until 12) {
            val a = j * (PI.toFloat() / 6f) + t * 0.25f
            c.drawLine(x + cos(a) * r * 1.25f, y + sin(a) * r * 1.25f, x + cos(a) * r * 1.75f, y + sin(a) * r * 1.75f, sp)
        }
        p.color = 0xFFFFE066.toInt(); c.drawCircle(x, y, r, p)
        p.color = 0xFFFFF4B0.toInt(); c.drawCircle(x - r * 0.25f, y - r * 0.25f, r * 0.45f, p)
    }

    private fun drawCloud(c: Canvas, x: Float, y: Float, s: Float) {
        p.color = 0xCCFFFFFF.toInt()
        c.drawCircle(x, y, s, p)
        c.drawCircle(x - s * 1.1f, y + s * 0.3f, s * 0.7f, p)
        c.drawCircle(x + s * 1.2f, y + s * 0.25f, s * 0.8f, p)
        oval.set(x - s * 1.8f, y + s * 0.1f, x + s * 2f, y + s * 0.9f)
        c.drawRoundRect(oval, s * 0.4f, s * 0.4f, p)
    }

    private fun drawWheel(c: Canvas, cx: Float, cy: Float, r: Float) {
        // Stützen
        sp.color = 0xFF8A6FB0.toInt(); sp.strokeWidth = r * 0.05f
        c.drawLine(cx, cy, cx - r * 0.6f, host.h * 0.93f, sp)
        c.drawLine(cx, cy, cx + r * 0.6f, host.h * 0.93f, sp)
        // Ring + Speichen
        sp.color = 0xFFB49AD8.toInt(); sp.strokeWidth = r * 0.035f
        c.drawCircle(cx, cy, r, sp)
        sp.strokeWidth = r * 0.018f
        c.drawCircle(cx, cy, r * 0.82f, sp)
        val n = 10
        for (j in 0 until n) {
            val a = wheelA + j * (2f * PI.toFloat() / n)
            c.drawLine(cx, cy, cx + cos(a) * r, cy + sin(a) * r, sp)
        }
        // Lichter
        p.style = Paint.Style.FILL
        for (j in 0 until 20) {
            val a = wheelA + j * (PI.toFloat() / 10f)
            val on = ((t * 4f).toInt() + j) % 3 == 0
            p.color = if (on) 0xFFFFF2A0.toInt() else 0xFFE0C8FF.toInt()
            c.drawCircle(cx + cos(a) * r, cy + sin(a) * r, r * (if (on) 0.03f else 0.02f), p)
        }
        // Gondeln (hängen immer senkrecht)
        for (j in 0 until n) {
            val a = wheelA + j * (2f * PI.toFloat() / n)
            val gx = cx + cos(a) * r; val gy = cy + sin(a) * r
            p.color = flagCols[j % flagCols.size]; p.alpha = 200
            oval.set(gx - r * 0.09f, gy + r * 0.02f, gx + r * 0.09f, gy + r * 0.16f)
            c.drawRoundRect(oval, r * 0.04f, r * 0.04f, p)
            oval.set(gx - r * 0.1f, gy - r * 0.01f, gx + r * 0.1f, gy + r * 0.04f)
            c.drawRoundRect(oval, r * 0.02f, r * 0.02f, p)
        }
        p.alpha = 255
        p.color = 0xFF8A6FB0.toInt(); c.drawCircle(cx, cy, r * 0.07f, p)
    }

    private fun drawTent(c: Canvas, cx: Float, baseY: Float, width: Float, roofH: Float, bodyH: Float, col: Int) {
        val hw = width * 0.5f
        val bodyTop = baseY - bodyH
        val apexY = bodyTop - roofH
        // Körper mit Streifen
        val stripes = 8
        val sw = width / stripes
        for (s in 0 until stripes) {
            p.color = if (s % 2 == 0) col else 0xFFFFF7EC.toInt()
            c.drawRect(cx - hw + s * sw, bodyTop, cx - hw + (s + 1) * sw + 0.5f, baseY, p)
        }
        // Eingang
        p.color = 0xFF3A1F2A.toInt()
        path.reset()
        path.moveTo(cx - width * 0.1f, baseY); path.lineTo(cx, bodyTop + bodyH * 0.25f); path.lineTo(cx + width * 0.1f, baseY); path.close()
        c.drawPath(path, p)
        // Dach mit Streifen (Clip)
        path.reset()
        path.moveTo(cx, apexY); path.lineTo(cx + hw * 1.12f, bodyTop); path.lineTo(cx - hw * 1.12f, bodyTop); path.close()
        c.save()
        c.clipPath(path)
        val rs = 10
        for (s in 0 until rs) {
            p.color = if (s % 2 == 0) col else 0xFFFFF7EC.toInt()
            path2.reset()
            val x0 = cx - hw * 1.12f + s * (hw * 2.24f / rs)
            val x1 = x0 + hw * 2.24f / rs
            path2.moveTo(cx, apexY - 2f); path2.lineTo(x1, bodyTop + 1f); path2.lineTo(x0, bodyTop + 1f); path2.close()
            c.drawPath(path2, p)
        }
        c.restore()
        // Zacken-Bordüre
        p.color = col
        path.reset()
        val zn = 9
        val zw = hw * 2.24f / zn
        for (z in 0 until zn) {
            val zx = cx - hw * 1.12f + z * zw
            path.moveTo(zx, bodyTop); path.lineTo(zx + zw, bodyTop); path.lineTo(zx + zw * 0.5f, bodyTop + zw * 0.55f); path.close()
        }
        c.drawPath(path, p)
        // Fahne
        sp.color = 0xFF5A3A2A.toInt(); sp.strokeWidth = width * 0.015f
        c.drawLine(cx, apexY, cx, apexY - roofH * 0.35f, sp)
        p.color = 0xFFFFD620.toInt()
        val fy = apexY - roofH * 0.35f
        val wave = sin(t * 5f + cx) * width * 0.02f
        path.reset()
        path.moveTo(cx, fy); path.lineTo(cx + width * 0.16f, fy + roofH * 0.07f + wave); path.lineTo(cx, fy + roofH * 0.14f); path.close()
        c.drawPath(path, p)
    }

    private fun drawBunting(c: Canvas, w: Float, h: Float, u: Float) {
        for (line in 0..1) {
            val y0 = h * (if (line == 0) 0.015f else 0.0f)
            val sag = h * (if (line == 0) 0.07f else 0.1f)
            val x0 = if (line == 0) 0f else w * 0.35f
            val x1 = if (line == 0) w * 0.6f else w
            val span = x1 - x0
            sp.color = 0xFF6B4A3A.toInt(); sp.strokeWidth = u * 0.004f
            path.reset()
            path.moveTo(x0, y0); path.quadTo((x0 + x1) * 0.5f, y0 + sag * 2f, x1, y0)
            c.drawPath(path, sp)
            val n = (span / (u * 0.07f)).toInt()
            val fw = u * 0.022f; val fh = u * 0.05f
            for (k in 1 until n) {
                val f = k / n.toFloat()
                val x = x0 + span * f
                val y = y0 + sag * 4f * f * (1f - f)
                val sway = sin(t * 2.2f + k * 0.8f + line) * u * 0.006f
                p.color = flagCols[(k + line * 3) % flagCols.size]
                path.reset()
                path.moveTo(x - fw, y); path.lineTo(x + fw, y); path.lineTo(x + sway, y + fh); path.close()
                c.drawPath(path, p)
            }
        }
    }

    // ---------------------------------------------------------------- Ballons
    private fun drawString(c: Canvas, x: Float, y: Float, len: Float, ph: Float, col: Int) {
        sp.color = col; sp.strokeWidth = host.u * 0.004f
        val sw = len * 0.12f
        path.reset()
        path.moveTo(x, y)
        path.quadTo(x + sin(ph * 1.3f) * sw, y + len * 0.33f, x, y + len * 0.5f)
        path.quadTo(x - sin(ph * 1.3f + 1f) * sw, y + len * 0.75f, x + sin(ph) * sw * 0.5f, y + len)
        c.drawPath(path, sp)
    }

    private fun drawBalloon(c: Canvas, x: Float, y: Float, r: Float, main: Int, dark: Int, line: Int, ph: Float, sparkle: Boolean) {
        drawString(c, x, y + r * 1.08f, r * 2.1f, ph, 0xAA4A3A3A.toInt())
        p.style = Paint.Style.FILL
        // Knoten
        p.color = dark
        path.reset()
        path.moveTo(x, y + r * 0.95f); path.lineTo(x + r * 0.16f, y + r * 1.14f); path.lineTo(x - r * 0.16f, y + r * 1.14f); path.close()
        c.drawPath(path, p)
        // Körper: dunkle Seite, Hauptfarbe, Glanzlichter
        oval.set(x - r * 0.88f, y - r, x + r * 0.88f, y + r)
        p.color = dark; c.drawOval(oval, p)
        oval.set(x - r * 0.84f, y - r * 0.98f, x + r * 0.7f, y + r * 0.8f)
        p.color = main; c.drawOval(oval, p)
        sp.color = line; sp.strokeWidth = r * 0.05f; sp.alpha = 140
        oval.set(x - r * 0.88f, y - r, x + r * 0.88f, y + r)
        c.drawOval(oval, sp)
        sp.alpha = 255
        p.color = 0x55FFFFFF
        oval.set(x - r * 0.6f, y - r * 0.78f, x + r * 0.05f, y + r * 0.1f)
        c.drawOval(oval, p)
        p.color = 0xDDFFFFFF.toInt()
        oval.set(x - r * 0.5f, y - r * 0.66f, x - r * 0.24f, y - r * 0.22f)
        c.drawOval(oval, p)
        c.drawCircle(x - r * 0.2f, y - r * 0.72f, r * 0.07f, p)
        if (sparkle) {
            val s = r * (0.35f + 0.2f * sin(ph * 3f))
            val sx = x + r * 0.55f; val sy = y - r * 0.75f
            p.color = Color.WHITE
            path.reset()
            path.moveTo(sx, sy - s); path.lineTo(sx + s * 0.22f, sy - s * 0.22f); path.lineTo(sx + s, sy)
            path.lineTo(sx + s * 0.22f, sy + s * 0.22f); path.lineTo(sx, sy + s); path.lineTo(sx - s * 0.22f, sy + s * 0.22f)
            path.lineTo(sx - s, sy); path.lineTo(sx - s * 0.22f, sy - s * 0.22f); path.close()
            c.drawPath(path, p)
        }
    }

    private fun drawCluster(c: Canvas, i: Int) {
        val x = bX[i]; val y = bY[i]; val r = bR[i]; val n = bN[i]
        val knotY = y + r * 2.4f
        sp.color = 0xAA4A3A3A.toInt(); sp.strokeWidth = host.u * 0.004f
        for (k in 0 until n) {
            c.drawLine(x + subDx[k] * r * 1.4f, y + subDy[k] * r * 1.4f + r, x, knotY, sp)
        }
        drawString(c, x, knotY, r * 2.2f, bPh[i], 0xAA4A3A3A.toInt())
        p.color = 0xFFFFFFFF.toInt()
        // Schleife am Bündelpunkt
        oval.set(x - r * 0.35f, knotY - r * 0.15f, x, knotY + r * 0.15f); c.drawOval(oval, p)
        oval.set(x, knotY - r * 0.15f, x + r * 0.35f, knotY + r * 0.15f); c.drawOval(oval, p)
        // hinten zuerst (k = 2 oben hinten), damit es plastisch wirkt
        for (o in 0 until n) {
            val k = if (o == 0 && n > 2) 2 else if (o <= 2 && n > 2) o - 1 else o
            val ci = bSubCol[i * 5 + k]
            val sx = x + subDx[k] * r * 1.4f; val sy = y + subDy[k] * r * 1.4f
            drawBalloonBody(c, sx, sy, r, balMain[ci], balDark[ci])
        }
    }

    private fun drawBalloonBody(c: Canvas, x: Float, y: Float, r: Float, main: Int, dark: Int) {
        oval.set(x - r * 0.88f, y - r, x + r * 0.88f, y + r)
        p.color = dark; c.drawOval(oval, p)
        oval.set(x - r * 0.84f, y - r * 0.98f, x + r * 0.7f, y + r * 0.8f)
        p.color = main; c.drawOval(oval, p)
        p.color = 0xDDFFFFFF.toInt()
        oval.set(x - r * 0.5f, y - r * 0.66f, x - r * 0.24f, y - r * 0.22f)
        c.drawOval(oval, p)
    }

    private fun drawSpiky(c: Canvas, x: Float, y: Float, r: Float, ph: Float) {
        drawString(c, x, y + r * 1.05f, r * 1.8f, ph, 0xCC2A1A2A.toInt())
        // pulsierender Warnschein
        val pulse = 0.5f + 0.5f * sin(t * 8f + ph)
        p.color = 0xFFFF2040.toInt(); p.alpha = (50 + 60 * pulse).toInt()
        c.drawCircle(x, y, r * (1.35f + 0.1f * pulse), p)
        p.alpha = 255
        // Stacheln
        val spikes = 14
        p.color = 0xFFB8B0C8.toInt()
        path.reset()
        for (k in 0 until spikes) {
            val a = k * (2f * PI.toFloat() / spikes) + ph * 0.3f
            val a0 = a - 0.18f; val a1 = a + 0.18f
            path.moveTo(x + cos(a0) * r * 0.85f, y + sin(a0) * r * 0.85f)
            path.lineTo(x + cos(a) * r * 1.3f, y + sin(a) * r * 1.3f)
            path.lineTo(x + cos(a1) * r * 0.85f, y + sin(a1) * r * 0.85f)
            path.close()
        }
        c.drawPath(path, p)
        // Körper
        p.color = SPIKE_D; c.drawCircle(x, y, r * 0.95f, p)
        p.color = SPIKE; c.drawCircle(x - r * 0.06f, y - r * 0.06f, r * 0.85f, p)
        // Totenkopf
        p.color = 0xFFF4F0E6.toInt()
        c.drawCircle(x, y - r * 0.1f, r * 0.45f, p)
        oval.set(x - r * 0.26f, y + r * 0.12f, x + r * 0.26f, y + r * 0.45f)
        c.drawRoundRect(oval, r * 0.08f, r * 0.08f, p)
        p.color = SPIKE_D
        c.drawCircle(x - r * 0.17f, y - r * 0.12f, r * 0.12f, p)
        c.drawCircle(x + r * 0.17f, y - r * 0.12f, r * 0.12f, p)
        path.reset()
        path.moveTo(x, y + r * 0.02f); path.lineTo(x + r * 0.06f, y + r * 0.14f); path.lineTo(x - r * 0.06f, y + r * 0.14f); path.close()
        c.drawPath(path, p)
        sp.color = SPIKE_D; sp.strokeWidth = r * 0.05f
        c.drawLine(x - r * 0.09f, y + r * 0.3f, x - r * 0.09f, y + r * 0.44f, sp)
        c.drawLine(x + r * 0.09f, y + r * 0.3f, x + r * 0.09f, y + r * 0.44f, sp)
        // rote Augenglut
        p.color = 0xFFFF2040.toInt(); p.alpha = (120 + 120 * pulse).toInt()
        c.drawCircle(x - r * 0.17f, y - r * 0.12f, r * 0.045f, p)
        c.drawCircle(x + r * 0.17f, y - r * 0.12f, r * 0.045f, p)
        p.alpha = 255
        // Glanz
        p.color = 0x55FFFFFF
        oval.set(x - r * 0.62f, y - r * 0.7f, x - r * 0.32f, y - r * 0.35f)
        c.drawOval(oval, p)
    }

    private fun heartPath(cx: Float, cy: Float, s: Float) {
        path.reset()
        path.moveTo(cx, cy + s * 0.55f)
        path.cubicTo(cx - s * 1.1f, cy - s * 0.15f, cx - s * 0.5f, cy - s * 0.95f, cx, cy - s * 0.35f)
        path.cubicTo(cx + s * 0.5f, cy - s * 0.95f, cx + s * 1.1f, cy - s * 0.15f, cx, cy + s * 0.55f)
        path.close()
    }

    // ---------------------------------------------------------------- HUD (unten links)
    private fun drawHud(c: Canvas, w: Float, h: Float, u: Float) {
        val px = u * 0.03f; val py = h * 0.855f
        val pw = u * 0.62f; val ph = h * 0.12f
        p.color = 0xAA2A1630.toInt()
        oval.set(px, py, px + pw, py + ph)
        c.drawRoundRect(oval, ph * 0.3f, ph * 0.3f, p)
        sp.color = 0xFFFFD620.toInt(); sp.strokeWidth = u * 0.005f; sp.alpha = 180
        c.drawRoundRect(oval, ph * 0.3f, ph * 0.3f, sp)
        sp.alpha = 255
        // Leben
        val hs = u * 0.028f
        for (k in 0 until 3) {
            val hx = px + u * 0.05f + k * u * 0.07f
            val hy = py + ph * 0.5f
            val on = k < lives
            val grow = if (on && k == lives - 1 && lifeFlash > 0f) 1f + 0.5f * lifeFlash else 1f
            p.color = if (on) 0xFFFF3B5C.toInt() else 0x55FFFFFF
            heartPath(hx, hy, hs * grow)
            c.drawPath(path, p)
        }
        // Trennstrich
        sp.color = 0x66FFFFFF; sp.strokeWidth = u * 0.004f
        c.drawLine(px + u * 0.235f, py + ph * 0.2f, px + u * 0.235f, py + ph * 0.8f, sp)
        // Entwisch-Anzeige: verbleibende Ballons
        val br = u * 0.02f
        for (k in 0 until MAX_ESC) {
            val bx = px + u * 0.28f + k * u * 0.07f
            val by = py + ph * 0.42f
            val left = k < MAX_ESC - escaped
            if (left) {
                val ci = k % balMain.size
                val warn = MAX_ESC - escaped <= 2
                val bob = if (warn) sin(t * 10f + k) * u * 0.004f else 0f
                sp.color = 0xAAFFFFFF.toInt(); sp.strokeWidth = u * 0.003f
                c.drawLine(bx, by + br, bx, by + br * 2.3f, sp)
                drawBalloonBody(c, bx, by + bob, br, if (warn) 0xFFFF3B4E.toInt() else balMain[ci], if (warn) 0xFFB01E2E.toInt() else balDark[ci])
            } else {
                sp.color = 0x88FFFFFF.toInt(); sp.strokeWidth = u * 0.005f
                c.drawLine(bx - br * 0.6f, by - br * 0.6f, bx + br * 0.6f, by + br * 0.6f, sp)
                c.drawLine(bx + br * 0.6f, by - br * 0.6f, bx - br * 0.6f, by + br * 0.6f, sp)
            }
        }
        // Kombo-Leiste
        if (combo >= 2 && comboT > 0f) {
            val mult = 1 + min(combo, 20) / 5
            p.color = theme.accent
            val bw = u * 0.55f * (comboT / 1.25f)
            c.drawRect(px + u * 0.035f, py - h * 0.02f, px + u * 0.035f + bw, py - h * 0.008f, p)
            if (mult > 1) {
                p.color = 0xFFFFFFFF.toInt()
                for (k in 0 until mult - 1) c.drawCircle(px + u * 0.6f - k * u * 0.025f, py - h * 0.035f, u * 0.008f, p)
            }
        }
    }
}
