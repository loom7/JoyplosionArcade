package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Spirit Breeze – ein kleiner, eigener Waldgeist reitet auf einem Blatt durch eine sanfte,
 * handgemalt wirkende Hügellandschaft. Tippen = Aufwind. Zwischen Baumstämmen (unten) und
 * Wolkensäulen (oben) hindurchschweben; Lücken werden enger, der Wind schneller.
 * Prinzip angelehnt an Flappy Bird (2013), Gestaltung komplett eigen.
 */
class SpiritBreeze : MiniGame() {

    override val info = GameInfo(
        5, "spiritbreeze", "Spirit Breeze", "Flappy Bird (2013)",
        "Tippe für Aufwind und schwebe durch die Lücken zwischen Bäumen und Wolken.",
        "Tap for an updraft and glide through the gaps between trees and clouds."
    )

    override val theme = Theme(
        0xFFBFE3EC.toInt(),     // Himmelblau, hell
        0xE6FFF8EA.toInt(),     // cremefarbenes Papier
        0xFF2E4A36.toInt(),     // tiefes Moosgrün
        0xFF5FA85A.toInt(),     // Blattgrün
        0xFFF0A955.toInt(),     // warmes Abendgold
        Typeface.create("casual", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 92f, bpmMax = 126f, root = 62, scale = Scales.PENTA_MAJOR,
        progression = intArrayOf(0, 3, 1, 4, 0, 3, 2, 4),
        leadWave = Wave.TRI, bassWave = Wave.SINE, arpWave = Wave.SINE,
        drums = Drums.WALTZ, bassStyle = BassStyle.OOMPAH,
        swing = 0.12f, density = 0.45f, leadOctave = 1, echo = 0.38f, vibrato = 0.45f, seed = 7
    )

    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 420f, 760f, 0.11f, 0.17f, noise = 0.25f),                                   // 0 Aufwind
        SfxDef(Wave.SINE, 1046f, 1046f, 0.12f, 0.16f, arp = intArrayOf(0, 7)),                          // 1 Lücke geschafft
        SfxDef(Wave.TRI, 784f, 784f, 0.28f, 0.26f, arp = intArrayOf(0, 4, 7, 12), vibrato = 0.2f),      // 2 Lichtsamen
        SfxDef(Wave.TRI, 523f, 523f, 0.55f, 0.24f, arp = intArrayOf(0, 2, 4, 7, 9, 12), vibrato = 0.3f),// 3 Meilenstein
        SfxDef(Wave.NOISE, 1400f, 160f, 0.35f, 0.30f),                                                  // 4 Aufprall
        SfxDef(Wave.TRI, 440f, 98f, 0.75f, 0.26f, vibrato = 0.6f),                                       // 5 Absturz / Ende
        SfxDef(Wave.NOISE, 500f, 2200f, 0.4f, 0.10f)                                                    // 6 Windböe
    )

    // ------------------------------------------------------------------ Konstanten / Zustand
    private val GN = 8
    private val gx = FloatArray(GN); private val gGapY = FloatArray(GN); private val gGapH = FloatArray(GN)
    private val gOn = BooleanArray(GN); private val gPassed = BooleanArray(GN)
    private val gSeed = BooleanArray(GN); private val gVar = FloatArray(GN)

    private val FN = 26        // schwebende Pusteblumen-Samen
    private val fx = FloatArray(FN); private val fy = FloatArray(FN); private val fph = FloatArray(FN); private val fs = FloatArray(FN)

    private val WN = 9         // Windschlieren
    private val wx = FloatArray(WN); private val wy = FloatArray(WN); private val wl = FloatArray(WN); private val wsp = FloatArray(WN)

    private val PN = 24        // eigene kleine Aufwind-Partikel
    private val ppx = FloatArray(PN); private val ppy = FloatArray(PN); private val pvx = FloatArray(PN); private val pvy = FloatArray(PN)
    private val plife = FloatArray(PN); private var pNext = 0

    private val CN = 5         // Wolkentürme im Hintergrund
    private val CC = 9         // Kreise pro Turm
    private val cBaseX = FloatArray(CN); private val cBaseY = FloatArray(CN); private val cScale = FloatArray(CN)
    private val cOx = FloatArray(CN * CC); private val cOy = FloatArray(CN * CC); private val cR = FloatArray(CN * CC)

    private val TN = 9         // Bäumchen auf dem mittleren Hügel (je Kachel)
    private val tX = FloatArray(TN); private val tY = FloatArray(TN); private val tS = FloatArray(TN)

    private val BN = 46        // Grashalme je Kachel
    private val bX = FloatArray(BN); private val bH = FloatArray(BN); private val bPh = FloatArray(BN)

    private var px = 0f; private var py = 0f; private var vy = 0f
    private var r = 0f; private var gw = 0f; private var groundY = 0f
    private var speed = 0f; private var spacing = 0f
    private var worldX = 0f
    private var gates = 0; private var diff = 0f
    private var started = false; private var tapped = false
    private var dead = false; private var deadT = 0f; private var over = false
    private var spin = 0f; private var squash = 0f; private var lastGapY = 0f
    private var flashT = 0f

    // ------------------------------------------------------------------ Zeichenwerkzeuge
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val skyPaint = Paint(); private val duskPaint = Paint()
    private val sunPaint = Paint(Paint.ANTI_ALIAS_FLAG); private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val hintPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }

    private val hillFar = Path(); private val hillMid = Path(); private val hillNear = Path()
    private val leafPath = Path(); private val ribPath = Path(); private val sproutPath = Path()
    private val tmpPath = Path()
    private var builtW = -1f; private var builtH = -1f

    private fun lerpColor(a: Int, b: Int, t: Float): Int {
        val tt = t.coerceIn(0f, 1f)
        val aa = (a ushr 24) and 0xFF; val ar = (a shr 16) and 0xFF; val ag = (a shr 8) and 0xFF; val ab = a and 0xFF
        val ba = (b ushr 24) and 0xFF; val br = (b shr 16) and 0xFF; val bg = (b shr 8) and 0xFF; val bb = b and 0xFF
        return ((aa + (ba - aa) * tt).toInt() shl 24) or ((ar + (br - ar) * tt).toInt() shl 16) or
                ((ag + (bg - ag) * tt).toInt() shl 8) or (ab + (bb - ab) * tt).toInt()
    }

    private fun hillY(x: Float, w: Float, base: Float, a1: Float, k1: Int, p1: Float, a2: Float, k2: Int, p2: Float): Float {
        val t = (2.0 * PI * x / w).toFloat()
        return base + a1 * sin(t * k1 + p1) + a2 * sin(t * k2 + p2)
    }

    private fun buildHill(p: Path, w: Float, h: Float, base: Float, a1: Float, k1: Int, p1: Float, a2: Float, k2: Int, p2: Float) {
        p.reset()
        p.moveTo(0f, h)
        val n = 64
        for (i in 0..n) {
            val x = w * i / n
            p.lineTo(x, hillY(x, w, base, a1, k1, p1, a2, k2, p2))
        }
        p.lineTo(w, h); p.close()
    }

    private fun buildStatic() {
        val w = host.w; val h = host.h; val u = host.u
        builtW = w; builtH = h
        skyPaint.shader = LinearGradient(0f, 0f, 0f, h,
            intArrayOf(0xFF7FC0E3.toInt(), 0xFFBFE3EC.toInt(), 0xFFFFF0D2.toInt()), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        duskPaint.shader = LinearGradient(0f, 0f, 0f, h,
            intArrayOf(0xFF9A88C9.toInt(), 0xFFF4B3A0.toInt(), 0xFFFFD58A.toInt()), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        sunPaint.shader = RadialGradient(0f, 0f, u * 0.32f,
            intArrayOf(0xFFFFFBEA.toInt(), 0x99FFF0C0.toInt(), 0x00FFE9B0), floatArrayOf(0f, 0.25f, 1f), Shader.TileMode.CLAMP)
        glowPaint.shader = RadialGradient(0f, 0f, u * 0.09f,
            intArrayOf(0x88FFF6C8.toInt(), 0x33FFF0B0, 0x00FFF0B0), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)

        buildHill(hillFar, w, h, h * 0.62f, h * 0.05f, 2, 0.4f, h * 0.025f, 5, 1.3f)
        buildHill(hillMid, w, h, h * 0.74f, h * 0.04f, 3, 2.1f, h * 0.02f, 7, 0.2f)
        buildHill(hillNear, w, h, h * 0.915f, h * 0.008f, 4, 0.9f, h * 0.005f, 9, 2.4f)

        val rr = u * 0.034f
        val L = rr * 3.1f
        val ly = rr * 0.62f
        leafPath.reset()
        leafPath.moveTo(-L * 0.55f, ly - L * 0.10f)
        leafPath.quadTo(-L * 0.05f, ly + L * 0.34f, L * 0.52f, ly - L * 0.16f)
        leafPath.quadTo(-L * 0.02f, ly + L * 0.06f, -L * 0.55f, ly - L * 0.10f)
        leafPath.close()
        ribPath.reset()
        ribPath.moveTo(-L * 0.62f, ly - L * 0.18f)
        ribPath.quadTo(-L * 0.6f, ly - L * 0.06f, -L * 0.5f, ly - L * 0.07f)
        ribPath.quadTo(-L * 0.04f, ly + L * 0.17f, L * 0.45f, ly - L * 0.13f)
        sproutPath.reset()
        val sy = -rr * 0.95f
        sproutPath.moveTo(0f, sy + rr * 0.15f)
        sproutPath.quadTo(-rr * 0.5f, sy - rr * 0.55f, -rr * 0.05f, sy - rr * 0.5f)
        sproutPath.quadTo(-rr * 0.12f, sy - rr * 0.2f, 0f, sy + rr * 0.15f)
        sproutPath.moveTo(0f, sy + rr * 0.15f)
        sproutPath.quadTo(rr * 0.55f, sy - rr * 0.35f, rr * 0.12f, sy - rr * 0.38f)
        sproutPath.quadTo(rr * 0.12f, sy - rr * 0.1f, 0f, sy + rr * 0.15f)

        // Bäumchen auf dem mittleren Hügel
        for (i in 0 until TN) {
            tX[i] = w * (i + 0.2f + host.rnd.nextFloat() * 0.6f) / TN
            tY[i] = hillY(tX[i], w, h * 0.74f, h * 0.04f, 3, 2.1f, h * 0.02f, 7, 0.2f)
            tS[i] = 0.7f + host.rnd.nextFloat() * 0.6f
        }
        for (i in 0 until BN) {
            bX[i] = w * (i + host.rnd.nextFloat() * 0.8f) / BN
            bH[i] = h * (0.025f + host.rnd.nextFloat() * 0.03f)
            bPh[i] = host.rnd.nextFloat() * 6.28f
        }
        // Wolkentürme
        for (c in 0 until CN) {
            cBaseX[c] = w * 1.3f * c / CN + host.rnd.nextFloat() * u * 0.2f
            cBaseY[c] = h * (0.62f + host.rnd.nextFloat() * 0.08f)
            cScale[c] = 0.7f + host.rnd.nextFloat() * 0.6f
            for (k in 0 until CC) {
                val i = c * CC + k
                val lvl = k / 3
                cOx[i] = ((k % 3) - 1) * u * 0.09f + (host.rnd.nextFloat() - 0.5f) * u * 0.05f
                cOy[i] = -lvl * u * 0.11f - host.rnd.nextFloat() * u * 0.03f
                cR[i] = u * (0.085f - lvl * 0.012f + host.rnd.nextFloat() * 0.025f)
            }
        }
    }

    // ------------------------------------------------------------------ Runde
    override fun reset() {
        if (builtW != host.w || builtH != host.h) buildStatic()
        val w = host.w; val h = host.h; val u = host.u
        r = u * 0.034f; gw = u * 0.12f; groundY = h * 0.905f
        px = w * 0.24f; py = h * 0.46f; vy = 0f
        worldX = 0f; gates = 0; diff = 0f
        started = false; tapped = false; dead = false; deadT = 0f; over = false
        spin = 0f; squash = 0f; flashT = 0f
        speed = u * 0.45f; spacing = u * 0.8f
        gOn.fill(false); lastGapY = h * 0.5f
        spawnGate(w + u * 0.45f)
        for (i in 0 until FN) {
            fx[i] = host.rnd.nextFloat() * w; fy[i] = h * (0.15f + host.rnd.nextFloat() * 0.7f)
            fph[i] = host.rnd.nextFloat() * 6.28f; fs[i] = 0.6f + host.rnd.nextFloat() * 0.8f
        }
        for (i in 0 until WN) resetStreak(i, host.rnd.nextFloat() * w)
        plife.fill(0f)
    }

    private fun resetStreak(i: Int, x: Float) {
        wx[i] = x; wy[i] = host.h * (0.16f + host.rnd.nextFloat() * 0.62f)
        wl[i] = host.u * (0.12f + host.rnd.nextFloat() * 0.22f); wsp[i] = 1.4f + host.rnd.nextFloat() * 0.9f
    }

    private fun spawnGate(x: Float) {
        var slot = -1
        for (i in 0 until GN) if (!gOn[i]) { slot = i; break }
        if (slot < 0) return
        val h = host.h
        val gapH = h * (0.315f - 0.095f * diff)
        val minC = h * 0.15f + gapH * 0.5f
        val maxC = groundY - h * 0.04f - gapH * 0.5f
        val maxD = h * (0.17f + 0.17f * diff)
        var c = lastGapY + (host.rnd.nextFloat() * 2f - 1f) * maxD
        c = c.coerceIn(minC, maxC)
        lastGapY = c
        gx[slot] = x; gGapY[slot] = c; gGapH[slot] = gapH
        gOn[slot] = true; gPassed[slot] = false
        gSeed[slot] = gates > 1 && host.rnd.nextFloat() < 0.33f
        gVar[slot] = host.rnd.nextFloat()
    }

    private fun puff(x: Float, y: Float, n: Int) {
        for (k in 0 until n) {
            val i = pNext; pNext = (pNext + 1) % PN
            ppx[i] = x + (host.rnd.nextFloat() - 0.5f) * r * 2f; ppy[i] = y + r * 0.8f
            pvx[i] = -host.u * (0.15f + host.rnd.nextFloat() * 0.25f)
            pvy[i] = host.u * (0.12f + host.rnd.nextFloat() * 0.2f)
            plife[i] = 0.45f + host.rnd.nextFloat() * 0.25f
        }
    }

    // ------------------------------------------------------------------ Logik
    override fun update(dt: Float) {
        if (over) return
        val w = host.w; val h = host.h; val u = host.u

        // Partikel & Deko laufen immer weiter
        for (i in 0 until PN) if (plife[i] > 0f) {
            plife[i] -= dt; ppx[i] += pvx[i] * dt; ppy[i] += pvy[i] * dt; pvy[i] -= u * 0.4f * dt
        }
        if (flashT > 0f) flashT -= dt
        squash = max(0f, squash - dt * 4f)

        if (dead) {
            deadT += dt
            vy = min(vy + u * 3.2f * dt, u * 1.6f)
            py += vy * dt; spin += dt * 9f
            if (py > groundY - r * 0.5f) py = groundY - r * 0.5f
            if (deadT > 0.6f) { over = true; host.gameOver() }
            return
        }

        for (i in 0 until FN) {
            fph[i] += dt * 1.7f
            fx[i] -= (speed * 0.35f * fs[i] + u * 0.03f) * dt
            fy[i] += sin(fph[i]) * u * 0.04f * dt - u * 0.008f * dt
            if (fx[i] < -u * 0.05f) { fx[i] = w + u * 0.05f; fy[i] = h * (0.15f + host.rnd.nextFloat() * 0.7f) }
            if (fy[i] < h * 0.08f) fy[i] = h * 0.85f
        }
        for (i in 0 until WN) {
            wx[i] -= speed * wsp[i] * dt
            if (wx[i] + wl[i] < 0f) resetStreak(i, w + host.rnd.nextFloat() * u * 0.6f)
        }

        // Schonfrist: Geist schwebt, bis getippt wird oder 1,4 s vergangen sind
        if (!started) {
            py = h * 0.46f + sin(host.time * 3.2f) * h * 0.02f
            vy = 0f
            if (tapped || host.time > 1.4f) started = true
        } else {
            vy = min(vy + u * 2.6f * dt, u * 1.3f)
            py += vy * dt
            if (py - r < h * 0.03f) { py = h * 0.03f + r; if (vy < 0f) vy = 0f }
        }

        // Schwierigkeit
        diff = (gates / 45f).coerceIn(0f, 1f)
        speed = u * (0.45f + 0.36f * diff)
        spacing = u * (0.8f - 0.12f * diff)

        worldX += speed * dt
        var rightmost = -1e9f
        for (i in 0 until GN) if (gOn[i]) {
            gx[i] -= speed * dt
            if (gx[i] > rightmost) rightmost = gx[i]
            if (gx[i] < -gw * 2f) { gOn[i] = false; continue }
            // Lichtsamen einsammeln
            if (gSeed[i]) {
                val dx = gx[i] - px; val dy = gGapY[i] + sin(host.time * 3f + gVar[i] * 6f) * u * 0.015f - py
                if (dx * dx + dy * dy < (r + u * 0.03f) * (r + u * 0.03f)) {
                    gSeed[i] = false; host.addScore(1); host.sfx(2)
                    host.burst(gx[i], gGapY[i], 0xFFFFE27A.toInt(), 18)
                    host.popup(gx[i], gGapY[i] - u * 0.05f, "+1", 0xFFF0A955.toInt())
                }
            }
            // Lücke passiert
            if (!gPassed[i] && gx[i] + gw * 0.5f < px - r) {
                gPassed[i] = true; gates++; host.addScore(1)
                if (gates % 10 == 0) {
                    host.sfx(3); host.popup(px, py - u * 0.08f, "Breeze!", 0xFF5FA85A.toInt())
                    host.burst(px, py, 0xFFB9E6A0.toInt(), 30); flashT = 0.5f
                } else host.sfx(1)
            }
            // Kollision (Kreis vs. Rechtecke, etwas nachsichtig)
            val hr = r * 0.82f
            val top = gGapY[i] - gGapH[i] * 0.5f
            val bot = gGapY[i] + gGapH[i] * 0.5f
            if (hitRect(px, py, hr, gx[i] - gw * 0.55f, -h, gx[i] + gw * 0.55f, top) ||
                hitRect(px, py, hr, gx[i] - gw * 0.5f, bot + u * 0.05f, gx[i] + gw * 0.5f, h * 2f) ||
                hitRect(px, py, hr, gx[i] - gw * 0.72f, bot + u * 0.008f, gx[i] + gw * 0.72f, bot + u * 0.06f)) {
                die(true); return
            }
        }
        if (rightmost < w + gw - spacing) spawnGate(rightmost + spacing)

        if (py + r * 0.8f > groundY) { py = groundY - r * 0.8f; die(false); return }
    }

    private fun hitRect(cx: Float, cy: Float, rad: Float, l: Float, t: Float, rr: Float, b: Float): Boolean {
        val nx = cx.coerceIn(l, rr); val ny = cy.coerceIn(t, b)
        val dx = cx - nx; val dy = cy - ny
        return dx * dx + dy * dy < rad * rad
    }

    private fun die(obstacle: Boolean) {
        dead = true; deadT = 0f
        host.sfx(if (obstacle) 4 else 5)
        if (obstacle) host.sfx(5)
        host.shake(0.55f)
        host.burst(px, py, 0xFF7DBE5E.toInt(), 22)
        host.burst(px, py, 0xFFFFF6DC.toInt(), 14)
        vy = if (obstacle) -host.u * 0.35f else 0f
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (dead || over) return
        tapped = true; started = true
        vy = -host.u * 0.78f
        squash = 1f
        host.sfx(0)
        puff(px, py, 4)
    }

    override fun intensity(): Float = diff

    // ------------------------------------------------------------------ Zeichnen
    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val u = host.u
        val t = host.time

        // Himmel, mit zunehmender Schwierigkeit Richtung Abendlicht
        c.drawRect(0f, 0f, w, h, skyPaint)
        duskPaint.alpha = (diff * 170f).toInt()
        if (duskPaint.alpha > 0) c.drawRect(0f, 0f, w, h, duskPaint)

        // Sonne
        val sunX = w * 0.68f; val sunY = h * (0.26f + diff * 0.22f)
        c.save(); c.translate(sunX, sunY); c.drawCircle(0f, 0f, u * 0.32f, sunPaint); c.restore()
        fill.color = lerpColor(0xFFFFFBEC.toInt(), 0xFFFFE0A0.toInt(), diff)
        c.drawCircle(sunX, sunY, u * 0.055f, fill)

        // Wolkentürme (langsame Parallaxe)
        val span = w * 1.3f
        for (k in 0 until CN) {
            var bx = (cBaseX[k] - worldX * 0.08f) % span
            if (bx < -u * 0.35f) bx += span
            val s = cScale[k]
            fill.color = lerpColor(0xFFD7E6F0.toInt(), 0xFFE9C9C8.toInt(), diff)
            for (j in 0 until CC) { val i = k * CC + j
                c.drawCircle(bx + cOx[i] * s, cBaseY[k] + cOy[i] * s + u * 0.012f, cR[i] * s, fill) }
            fill.color = lerpColor(0xFFFAFCFF.toInt(), 0xFFFFEFE2.toInt(), diff)
            for (j in 0 until CC) { val i = k * CC + j
                c.drawCircle(bx + cOx[i] * s - u * 0.008f, cBaseY[k] + cOy[i] * s, cR[i] * s * 0.93f, fill) }
        }

        // Hügel
        drawTiled(c, hillFar, worldX * 0.15f, lerpColor(0xFFA9CFB8.toInt(), 0xFFB9A9C2.toInt(), diff))
        val midOff = (worldX * 0.35f) % w
        fill.color = lerpColor(0xFF86BE7A.toInt(), 0xFF8FA77A.toInt(), diff)
        c.save(); c.translate(-midOff, 0f); c.drawPath(hillMid, fill); c.translate(w, 0f); c.drawPath(hillMid, fill); c.restore()
        for (tile in 0..1) {
            val ox = -midOff + tile * w
            for (i in 0 until TN) {
                val x = tX[i] + ox
                if (x < -u * 0.1f || x > w + u * 0.1f) continue
                val s = tS[i] * u
                stroke.color = 0xFF6B5A48.toInt(); stroke.strokeWidth = s * 0.008f
                c.drawLine(x, tY[i] + s * 0.01f, x, tY[i] - s * 0.04f, stroke)
                fill.color = lerpColor(0xFF5E9E5A.toInt(), 0xFF6E8A60.toInt(), diff)
                c.drawCircle(x, tY[i] - s * 0.055f, s * 0.03f, fill)
                c.drawCircle(x - s * 0.018f, tY[i] - s * 0.04f, s * 0.022f, fill)
                fill.color = lerpColor(0xFF79B86C.toInt(), 0xFF89A070.toInt(), diff)
                c.drawCircle(x + s * 0.006f, tY[i] - s * 0.064f, s * 0.017f, fill)
            }
        }

        // Windschlieren
        stroke.strokeWidth = u * 0.004f
        for (i in 0 until WN) {
            stroke.color = 0x88FFFFFF.toInt()
            tmpPath.reset()
            val x = wx[i]; val y = wy[i] + sin(t * 1.5f + i) * u * 0.01f; val l = wl[i]
            tmpPath.moveTo(x, y)
            tmpPath.quadTo(x + l * 0.5f, y - l * 0.09f, x + l, y)
            tmpPath.quadTo(x + l * 1.12f, y + l * 0.06f, x + l * 1.04f, y + l * 0.1f)
            c.drawPath(tmpPath, stroke)
        }

        // Hindernisse
        for (i in 0 until GN) if (gOn[i]) drawGate(c, i, t)

        // Lichtsamen
        for (i in 0 until GN) if (gOn[i] && gSeed[i]) {
            val sx = gx[i]; val sy = gGapY[i] + sin(t * 3f + gVar[i] * 6f) * u * 0.015f
            c.save(); c.translate(sx, sy); c.drawCircle(0f, 0f, u * 0.09f, glowPaint); c.restore()
            fill.color = 0xFFFFF3B0.toInt(); c.drawCircle(sx, sy, u * 0.016f, fill)
            stroke.color = 0xCCFFFFFF.toInt(); stroke.strokeWidth = u * 0.003f
            val rot = t * 1.4f + gVar[i] * 6f
            for (k in 0 until 6) {
                val a = rot + k * 1.047f
                val cx = kotlin.math.cos(a); val sn = sin(a)
                c.drawLine(sx + cx * u * 0.02f, sy + sn * u * 0.02f, sx + cx * u * 0.032f, sy + sn * u * 0.032f, stroke)
            }
        }

        // Pusteblumen-Samen
        for (i in 0 until FN) {
            val x = fx[i]; val y = fy[i]; val s = u * 0.008f * fs[i]
            stroke.color = 0x99FFFFFF.toInt(); stroke.strokeWidth = u * 0.0018f
            c.drawLine(x, y, x + s * 0.4f, y + s * 1.6f, stroke)
            fill.color = 0xCCFFFFFF.toInt(); c.drawCircle(x, y, s, fill)
        }

        // Aufwind-Partikel
        for (i in 0 until PN) if (plife[i] > 0f) {
            val a = (plife[i] / 0.7f).coerceIn(0f, 1f)
            fill.color = ((a * 200f).toInt() shl 24) or 0xFFFFFF
            c.drawCircle(ppx[i], ppy[i], u * 0.008f * (1.5f - a * 0.5f), fill)
        }

        drawSpirit(c, t)

        // Vordergrund-Wiese
        val nearOff = worldX % w
        fill.color = lerpColor(0xFF6FAE55.toInt(), 0xFF7E9A58.toInt(), diff)
        c.save(); c.translate(-nearOff, 0f); c.drawPath(hillNear, fill); c.translate(w, 0f); c.drawPath(hillNear, fill); c.restore()
        fill.color = lerpColor(0xFF5B9646.toInt(), 0xFF6B864A.toInt(), diff)
        c.drawRect(0f, h * 0.955f, w, h, fill)
        stroke.strokeWidth = u * 0.005f
        val sway = sin(t * 2.3f) * u * 0.01f * (0.6f + diff)
        for (tile in 0..1) {
            val ox = -nearOff + tile * w
            for (i in 0 until BN) {
                val x = bX[i] + ox
                if (x < -u * 0.03f || x > w + u * 0.03f) continue
                stroke.color = if (i % 3 == 0) 0xFF8CCB6A.toInt() else 0xFF4E8A3E.toInt()
                val by = h * 0.918f
                c.drawLine(x, by, x + sway + sin(t * 3f + bPh[i]) * u * 0.004f - bH[i] * 0.2f, by - bH[i], stroke)
            }
        }

        // Meilenstein-Leuchten
        if (flashT > 0f) {
            fill.color = ((flashT / 0.5f * 70f).toInt().coerceIn(0, 255) shl 24) or 0xFFF6C8
            c.drawRect(0f, 0f, w, h, fill)
        }

        // Hinweis während der Schonfrist
        if (!started) {
            val a = 0.5f + 0.5f * sin(t * 6f)
            stroke.color = (((80 + a * 120).toInt()) shl 24) or 0xFFFFFF
            stroke.strokeWidth = u * 0.006f
            c.drawCircle(px, py + u * 0.11f, u * (0.03f + a * 0.015f), stroke)
            hintPaint.typeface = theme.font; hintPaint.textSize = u * 0.045f
            hintPaint.color = theme.text
            c.drawText("TAP", px, py + u * 0.2f, hintPaint)
        }
    }

    private fun drawTiled(c: Canvas, p: Path, off: Float, color: Int) {
        val w = host.w
        val o = off % w
        fill.color = color
        c.save(); c.translate(-o, 0f); c.drawPath(p, fill); c.translate(w, 0f); c.drawPath(p, fill); c.restore()
    }

    private fun drawGate(c: Canvas, i: Int, t: Float) {
        val h = host.h; val u = host.u
        val x = gx[i]
        val top = gGapY[i] - gGapH[i] * 0.5f
        val bot = gGapY[i] + gGapH[i] * 0.5f
        val v = gVar[i]

        // --- Wolkensäule oben
        val cw = gw * 0.55f
        fill.color = lerpColor(0xFFC9D9E6.toInt(), 0xFFDDB9C2.toInt(), diff)
        c.drawRect(x - cw, -u * 0.02f, x + cw, top - u * 0.03f, fill)
        var yy = top - u * 0.05f
        var k = 0
        while (yy > -u * 0.05f) {
            val wob = sin(t * 1.2f + k * 1.7f + v * 5f) * u * 0.004f
            c.drawCircle(x - cw + wob, yy, u * 0.034f, fill)
            c.drawCircle(x + cw - wob, yy - u * 0.03f, u * 0.032f, fill)
            yy -= u * 0.065f; k++
        }
        c.drawCircle(x - cw * 0.55f, top - u * 0.028f, u * 0.03f, fill)
        c.drawCircle(x + cw * 0.5f, top - u * 0.026f, u * 0.032f, fill)
        c.drawCircle(x, top - u * 0.032f, u * 0.036f, fill)
        fill.color = lerpColor(0xFFF8FBFF.toInt(), 0xFFFFEDE6.toInt(), diff)
        c.drawRect(x - cw * 0.85f, -u * 0.02f, x + cw * 0.6f, top - u * 0.045f, fill)
        c.drawCircle(x - cw * 0.5f, top - u * 0.038f, u * 0.024f, fill)
        c.drawCircle(x + cw * 0.25f, top - u * 0.04f, u * 0.026f, fill)
        yy = top - u * 0.09f; k = 0
        while (yy > -u * 0.05f) {
            c.drawCircle(x - cw * 0.85f, yy, u * 0.022f, fill)
            yy -= u * 0.07f; k++
        }

        // --- Baumstamm unten
        val tw = gw * 0.5f
        val trunkTop = bot + u * 0.04f
        fill.color = 0xFF7A5B43.toInt()
        c.drawRect(x - tw, trunkTop, x + tw, h, fill)
        // Wurzeln
        tmpPath.reset()
        tmpPath.moveTo(x - tw, groundY - u * 0.05f)
        tmpPath.quadTo(x - tw, groundY, x - tw * 1.7f, groundY + u * 0.02f)
        tmpPath.lineTo(x + tw * 1.7f, groundY + u * 0.02f)
        tmpPath.quadTo(x + tw, groundY, x + tw, groundY - u * 0.05f)
        tmpPath.close()
        c.drawPath(tmpPath, fill)
        fill.color = 0xFF98765A.toInt()
        c.drawRect(x - tw * 0.75f, trunkTop, x - tw * 0.2f, h, fill)
        stroke.color = 0xFF5E4433.toInt(); stroke.strokeWidth = u * 0.004f
        for (b in 0 until 3) {
            val lx = x - tw * 0.5f + b * tw * 0.5f + (v - 0.5f) * tw * 0.3f
            val y0 = trunkTop + u * (0.05f + ((v * 7f + b * 0.37f) % 1f) * 0.12f)
            c.drawLine(lx, y0, lx + tw * 0.08f, y0 + u * 0.07f, stroke)
        }
        // kleines Astloch
        fill.color = 0xFF4E3828.toInt()
        c.drawCircle(x + tw * 0.25f, trunkTop + u * (0.12f + v * 0.1f), u * 0.009f, fill)

        // Blätterkrone an der Lückenkante
        val cy = bot + u * 0.034f
        fill.color = 0xFF4F8F48.toInt()
        c.drawCircle(x - gw * 0.48f, cy + u * 0.006f, u * 0.026f, fill)
        c.drawCircle(x + gw * 0.48f, cy + u * 0.006f, u * 0.026f, fill)
        c.drawCircle(x, cy, u * 0.032f, fill)
        c.drawCircle(x - gw * 0.24f, cy - u * 0.004f, u * 0.03f, fill)
        c.drawCircle(x + gw * 0.24f, cy - u * 0.004f, u * 0.03f, fill)
        fill.color = 0xFF74B460.toInt()
        c.drawCircle(x - gw * 0.3f, cy - u * 0.012f, u * 0.018f, fill)
        c.drawCircle(x + gw * 0.12f, cy - u * 0.016f, u * 0.02f, fill)
        fill.color = 0xFFA6D88A.toInt()
        c.drawCircle(x - gw * 0.34f, cy - u * 0.019f, u * 0.007f, fill)
        c.drawCircle(x + gw * 0.08f, cy - u * 0.024f, u * 0.008f, fill)
    }

    private fun drawSpirit(c: Canvas, t: Float) {
        val u = host.u
        val ang = if (dead) spin * 57.3f else (vy / u * 38f).coerceIn(-24f, 55f)
        c.save()
        c.translate(px, py)
        c.drawCircle(0f, 0f, u * 0.09f, glowPaint)
        c.rotate(ang)
        val sq = 1f - squash * 0.12f
        c.scale(1f + squash * 0.08f, sq)

        // Blatt
        fill.color = 0xFF5FA85A.toInt(); c.drawPath(leafPath, fill)
        stroke.color = 0xFF3F7A3E.toInt(); stroke.strokeWidth = u * 0.0035f
        c.drawPath(ribPath, stroke)

        // Körper (runder Lichtball)
        val bob = sin(t * 5f) * r * 0.05f
        fill.color = 0xFFFFF7E6.toInt()
        c.drawCircle(0f, -r * 0.2f + bob, r * 0.78f, fill)
        fill.color = 0xFFFFE7C4.toInt()
        c.drawCircle(r * 0.12f, -r * 0.05f + bob, r * 0.55f, fill)
        fill.color = 0xFFFFFDF8.toInt()
        c.drawCircle(-r * 0.25f, -r * 0.45f + bob, r * 0.22f, fill)
        // Ärmchen am Blattstiel
        stroke.color = 0xFFEBD3B0.toInt(); stroke.strokeWidth = r * 0.16f
        c.drawLine(r * 0.45f, r * 0.05f + bob, r * 0.75f, r * 0.3f, stroke)

        // Spross
        fill.color = 0xFF7CC066.toInt()
        c.save(); c.translate(0f, bob); c.rotate(sin(t * 4f) * 10f); c.drawPath(sproutPath, fill); c.restore()

        // Augen
        val blink = dead || (t % 3.7f) < 0.12f
        fill.color = 0xFF2E3A33.toInt()
        if (blink) {
            stroke.color = 0xFF2E3A33.toInt(); stroke.strokeWidth = r * 0.09f
            c.drawLine(r * 0.05f, -r * 0.25f + bob, r * 0.25f, -r * 0.25f + bob, stroke)
            c.drawLine(r * 0.4f, -r * 0.25f + bob, r * 0.58f, -r * 0.25f + bob, stroke)
        } else {
            c.drawCircle(r * 0.16f, -r * 0.25f + bob, r * 0.1f, fill)
            c.drawCircle(r * 0.5f, -r * 0.25f + bob, r * 0.1f, fill)
            fill.color = 0xFFFFFFFF.toInt()
            c.drawCircle(r * 0.19f, -r * 0.29f + bob, r * 0.035f, fill)
            c.drawCircle(r * 0.53f, -r * 0.29f + bob, r * 0.035f, fill)
        }
        // Bäckchen
        fill.color = 0x88FF9F8A.toInt()
        c.drawCircle(r * 0.02f, -r * 0.08f + bob, r * 0.09f, fill)
        c.drawCircle(r * 0.62f, -r * 0.08f + bob, r * 0.09f, fill)
        c.restore()
    }
}
