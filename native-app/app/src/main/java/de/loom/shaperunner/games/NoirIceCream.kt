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

/**
 * Noir Ice Cream – Stapelspiel im Film-noir-Look (Vorbild: Stack, 2016).
 * Eiskugel-Scheiben gleiten seitlich über den Turm; Tippen lässt sie fallen.
 * Der Überstand wird abgeschnitten und fällt herunter; perfekte Treffer geben Bonus und Combo.
 */
class NoirIceCream : MiniGame() {

    override val info = GameInfo(
        7, "noiricecream", "Noir Ice Cream", "Stack (2016)",
        "Tippe, um die gleitende Eiskugel genau auf den Turm fallen zu lassen.",
        "Tap to drop the sliding scoop exactly onto the tower."
    )

    override val theme = Theme(
        0xFF0E0E10.toInt(), 0xDD1C1C20.toInt(), 0xFFEDEAE2.toInt(),
        0xFFB23A44.toInt(), 0xFF9A9A9A.toInt(),
        Typeface.create("serif", Typeface.BOLD_ITALIC)
    )

    override val song = Song(
        bpm = 96f, bpmMax = 132f, root = 50, scale = Scales.HARM_MINOR,
        progression = intArrayOf(0, 3, 4, 0, 5, 3, 1, 4),
        leadWave = Wave.TRI, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.SHUFFLE, bassStyle = BassStyle.WALK,
        swing = 0.33f, density = 0.45f, leadOctave = 1, echo = 0.35f, vibrato = 0.5f, seed = 31
    )

    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 320f, 140f, 0.09f, 0.32f),                                               // 0 Plopp (abgelegt)
        SfxDef(Wave.TRI, 660f, 660f, 0.22f, 0.26f, arp = intArrayOf(0, 3, 7, 12), vibrato = 0.3f), // 1 perfekt
        SfxDef(Wave.NOISE, 3200f, 700f, 0.12f, 0.18f, noise = 1f),                                 // 2 Schnitt
        SfxDef(Wave.PULSE50, 420f, 70f, 0.6f, 0.25f, crush = 0.3f, vibrato = 0.6f),                // 3 daneben
        SfxDef(Wave.TRI, 220f, 110f, 1.0f, 0.3f, arp = intArrayOf(0, -1, -5, -12), vibrato = 0.5f), // 4 Ende
        SfxDef(Wave.SINE, 880f, 1320f, 0.3f, 0.2f, arp = intArrayOf(0, 7, 12, 19)),                // 5 Kugel wächst
        SfxDef(Wave.PULSE25, 1200f, 900f, 0.05f, 0.12f)                                             // 6 Klick (zu früh)
    )

    // ---------------------------------------------------------------- Zustand
    private val MAXL = 600
    private val layX = FloatArray(MAXL)
    private val layW = FloatArray(MAXL)
    private val layS = IntArray(MAXL)
    private val laySq = FloatArray(MAXL)
    private var layers = 0

    private val ND = 24
    private val dOn = BooleanArray(ND)
    private val dX = FloatArray(ND); private val dY = FloatArray(ND)
    private val dW = FloatArray(ND); private val dVx = FloatArray(ND); private val dVy = FloatArray(ND)
    private val dR = FloatArray(ND); private val dVr = FloatArray(ND); private val dS = IntArray(ND)

    private val NR = 70
    private val rX = FloatArray(NR); private val rY = FloatArray(NR); private val rL = FloatArray(NR); private val rV = FloatArray(NR)

    private val NG = 260
    private val grain = FloatArray(NG * 2)
    private var grainT = 0f
    private var scratchX = -1f; private var scratchT = 0f
    private var flicker = 0f

    private var curX = 0f; private var curW = 0f; private var curDir = 1f; private var curS = 0
    private var speed = 0f; private var level = 0
    private var combo = 0
    private var camY = 0f
    private var ring = 0f; private var ringX = 0f; private var ringY = 0f; private var ringW = 0f
    private var dead = false; private var deadT = 0f; private var over = false
    private var t = 0f

    private var lh = 0f; private var baseY = 0f; private var cx = 0f; private var range = 0f; private var maxW = 0f
    private var lastW = 0f; private var lastH = 0f

    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pFill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pLine = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val pGrain = Paint().apply { strokeWidth = 2f; color = 0x30FFFFFF }
    private val pBg = Paint()
    private val pVig = Paint()
    private val pCone = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pLamp = Paint()
    private val pText = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val path = Path()
    private val rf = RectF()

    // Sorten in Graustufen: Vanille (hell), Stracciatella (mittel), Schoko (dunkel)
    private val shadeTop = intArrayOf(0xFFF2EFE8.toInt(), 0xFFB9B6B0.toInt(), 0xFF5E5A57.toInt())
    private val shadeBot = intArrayOf(0xFFC9C5BD.toInt(), 0xFF8C8984.toInt(), 0xFF3A3735.toInt())
    private val shadeHi = intArrayOf(0xFFFFFFFF.toInt(), 0xFFE2E0DC.toInt(), 0xFF8E8A86.toInt())
    private val shadeFleck = intArrayOf(0xFFD8D3C8.toInt(), 0xFF2A2826.toInt(), 0xFF2A2725.toInt())

    // vorab erzeugte Texte (keine Allokation pro Frame)
    private val comboTxt = Array(100) { "COMBO  x$it" }
    private val perfTxt = Array(100) { if (it > 1) "PERFECT x$it" else "PERFECT" }

    // ---------------------------------------------------------------- Lebenszyklus
    override fun reset() {
        val u = host.u
        pText.typeface = theme.font
        lh = u * 0.072f
        baseY = host.h * 0.80f
        cx = host.w * 0.5f
        range = u * 0.62f
        maxW = u * 0.36f
        if (lastW != host.w || lastH != host.h) buildShaders()

        layers = 0
        dOn.fill(false)
        laySq.fill(0f)
        curW = maxW; curDir = 1f; curX = cx - range - curW / 2f; curS = 0
        level = 0; speed = u * 0.55f; combo = 0; camY = 0f; ring = 0f
        dead = false; deadT = 0f; over = false; t = 0f
        for (i in 0 until NR) {
            rX[i] = host.rnd.nextFloat() * host.w; rY[i] = host.rnd.nextFloat() * host.h
            rL[i] = u * (0.03f + host.rnd.nextFloat() * 0.05f); rV[i] = u * (1.4f + host.rnd.nextFloat() * 0.9f)
        }
        refreshGrain()
    }

    private fun buildShaders() {
        lastW = host.w; lastH = host.h
        pBg.shader = LinearGradient(0f, 0f, 0f, host.h, 0xFF2A2A2E.toInt(), 0xFF0B0B0C.toInt(), Shader.TileMode.CLAMP)
        pVig.shader = RadialGradient(host.w * 0.5f, host.h * 0.5f, host.w * 0.62f,
            intArrayOf(0x00000000, 0x00000000, 0xC8000000.toInt()), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        val lx = host.u * 0.28f
        pLamp.shader = RadialGradient(lx, host.h * 0.2f, host.u * 0.95f,
            intArrayOf(0x55FFFFF0, 0x18FFFFF0, 0x00FFFFFF), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        pCone.shader = LinearGradient(0f, 0f, host.u * 0.36f, 0f, 0xFF9C958A.toInt(), 0xFF5C574F.toInt(), Shader.TileMode.CLAMP)
    }

    private fun refreshGrain() {
        for (i in 0 until NG) { grain[i * 2] = host.rnd.nextFloat() * host.w; grain[i * 2 + 1] = host.rnd.nextFloat() * host.h }
    }

    override fun intensity(): Float = ((speed / host.u - 0.55f) / 1.05f).coerceIn(0f, 1f)

    private fun layerTop(i: Int) = baseY - (i + 1) * lh

    // ---------------------------------------------------------------- Update
    override fun update(dt: Float) {
        if (over) return
        t += dt
        val u = host.u

        for (i in 0 until NR) {
            rY[i] += rV[i] * dt; rX[i] -= rV[i] * 0.18f * dt
            if (rY[i] > host.h) { rY[i] = -rL[i]; rX[i] = host.rnd.nextFloat() * host.w * 1.1f }
            if (rX[i] < -u * 0.05f) rX[i] += host.w
        }
        grainT -= dt
        if (grainT <= 0f) {
            grainT = 0.05f; refreshGrain()
            if (scratchT <= 0f && host.rnd.nextFloat() < 0.04f) { scratchT = 0.25f; scratchX = host.rnd.nextFloat() * host.w }
            flicker = if (host.rnd.nextFloat() < 0.06f) host.rnd.nextFloat() * 0.12f else flicker * 0.5f
        }
        if (scratchT > 0f) scratchT -= dt

        val from = max(0, layers - 3)
        for (i in from until layers) if (laySq[i] > 0f) laySq[i] = max(0f, laySq[i] - dt * 4f)
        if (ring > 0f) ring = max(0f, ring - dt * 1.8f)

        for (i in 0 until ND) if (dOn[i]) {
            dVy[i] += u * 2.6f * dt
            dX[i] += dVx[i] * dt; dY[i] += dVy[i] * dt; dR[i] += dVr[i] * dt
            if (dY[i] - camY > host.h + u * 0.3f) dOn[i] = false
        }

        val targetCam = min(0f, layerTop(layers) - host.h * 0.45f)
        camY += (targetCam - camY) * min(1f, dt * 4f)

        if (dead) {
            deadT += dt
            if (deadT > 1.3f) { over = true; host.sfx(4); host.gameOver() }
            return
        }

        // Schonfrist: Gleiter beschleunigt in den ersten 1,5 s sanft
        val ease = if (layers == 0) (t / 1.5f).coerceIn(0.15f, 1f) else 1f
        curX += curDir * speed * ease * dt
        val c = curX + curW / 2f
        if (c > cx + range) { curX = cx + range - curW / 2f; curDir = -1f }
        if (c < cx - range) { curX = cx - range - curW / 2f; curDir = 1f }
    }

    // ---------------------------------------------------------------- Eingabe
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (dead || over) return
        if (t < 0.35f) { host.sfx(6); return }
        drop()
    }

    private fun drop() {
        val u = host.u
        val prevX: Float; val prevW: Float
        if (layers == 0) { prevX = cx - maxW / 2f; prevW = maxW } else { prevX = layX[layers - 1]; prevW = layW[layers - 1] }
        val yTop = layerTop(layers)
        val l = max(curX, prevX); val r = min(curX + curW, prevX + prevW)
        val ov = r - l

        if (ov <= u * 0.006f) {
            spawnDebris(curX, curW, yTop, curS, curDir * u * 0.3f)
            dead = true; deadT = 0f
            host.sfx(3); host.shake(0.7f)
            host.popup(curX + curW / 2f, yTop - camY, "THE END", theme.accent)
            return
        }

        val perfect = abs(curX - prevX) < u * 0.013f
        var nx = l; var nw = ov
        if (perfect) {
            nx = prevX; nw = prevW
            combo++
            host.sfx(1)
            if (combo >= 3 && nw < maxW) {
                val grow = min(u * 0.02f, maxW - nw)
                nx -= grow / 2f; nw += grow
                host.sfx(5)
            }
            ring = 1f; ringX = nx + nw / 2f; ringY = yTop + lh / 2f; ringW = nw
            host.popup(nx + nw / 2f, yTop - camY - u * 0.06f, perfTxt[min(combo, 99)], theme.accent)
            host.burst(nx + nw / 2f, yTop - camY + lh * 0.5f, 0xFFF4F1EA.toInt(), 18)
            host.shake(0.08f)
            host.addScore(1 + min(combo, 5))
        } else {
            combo = 0
            if (curX < l) spawnDebris(curX, l - curX, yTop, curS, -u * 0.25f)
            if (curX + curW > r) spawnDebris(r, curX + curW - r, yTop, curS, u * 0.25f)
            host.sfx(2); host.sfx(0)
            host.shake(0.12f)
            host.burst(if (curX < l) l else r, yTop - camY + lh * 0.5f, 0xFFBDBAB3.toInt(), 10)
            host.addScore(1)
        }

        if (layers < MAXL) {
            layX[layers] = nx; layW[layers] = nw; layS[layers] = curS; laySq[layers] = 1f
            layers++
        } else {
            for (i in 1 until MAXL) { layX[i - 1] = layX[i]; layW[i - 1] = layW[i]; layS[i - 1] = layS[i]; laySq[i - 1] = laySq[i] }
            layX[MAXL - 1] = nx; layW[MAXL - 1] = nw; layS[MAXL - 1] = curS; laySq[MAXL - 1] = 1f
            baseY += lh
        }

        level++
        speed = min(u * 1.6f, u * (0.55f + 0.04f * level))
        curW = nw
        curS = (curS + 1 + host.rnd.nextInt(2)) % 3
        curDir = if (level % 2 == 0) 1f else -1f
        curX = if (curDir > 0f) cx - range - curW / 2f else cx + range - curW / 2f
    }

    private fun spawnDebris(x: Float, wd: Float, yTop: Float, s: Int, vx: Float) {
        if (wd <= 0.5f) return
        for (i in 0 until ND) if (!dOn[i]) {
            dOn[i] = true; dX[i] = x + wd / 2f; dY[i] = yTop + lh / 2f; dW[i] = wd; dS[i] = s
            dVx[i] = vx; dVy[i] = -host.u * 0.15f; dR[i] = 0f
            dVr[i] = if (vx >= 0f) 140f + host.rnd.nextFloat() * 120f else -140f - host.rnd.nextFloat() * 120f
            return
        }
    }

    // ---------------------------------------------------------------- Zeichnen
    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h
        c.drawRect(0f, 0f, w, h, pBg)
        drawBlinds(c)
        drawLamp(c)
        drawSkyline(c)

        c.save()
        c.translate(0f, -camY)
        drawCone(c)
        val first = max(0, ((baseY - (camY + h)) / lh).toInt() - 1)
        val last = min(layers - 1, ((baseY - camY) / lh).toInt() + 1)
        for (i in first..last) {
            val sq = laySq[i]
            val sy = 1f - 0.25f * sq * sq
            val sx = 1f + 0.08f * sq * sq
            val yT = layerTop(i)
            val ccx = layX[i] + layW[i] / 2f
            drawScoop(c, ccx - layW[i] * sx / 2f, yT + lh * (1f - sy), layW[i] * sx, lh * sy, layS[i], i, true)
        }
        if (layers > 0 && !dead) {
            // Schatten des Gleiters auf dem Turm
            val pxL = layX[layers - 1]; val pxR = pxL + layW[layers - 1]
            val sl = max(curX, pxL); val sr = min(curX + curW, pxR)
            if (sr > sl) {
                p.shader = null; p.color = 0x40000000
                rf.set(sl, layerTop(layers - 1) - lh * 0.05f, sr, layerTop(layers - 1) + lh * 0.18f)
                c.drawOval(rf, p)
            }
        }
        if (ring > 0f) {
            pLine.color = theme.accent; pLine.alpha = (ring * 200).toInt(); pLine.strokeWidth = u * 0.008f
            val e = (1f - ring) * u * 0.12f
            rf.set(ringX - ringW / 2f - e, ringY - lh * 0.5f - e * 0.4f, ringX + ringW / 2f + e, ringY + lh * 0.5f + e * 0.4f)
            c.drawRoundRect(rf, lh * 0.5f + e * 0.3f, lh * 0.5f + e * 0.3f, pLine)
        }
        if (!dead) {
            val hover = lh * (0.22f + 0.06f * sin(t * 6f))
            drawScoop(c, curX, layerTop(layers) - hover, curW, lh, curS, layers, false)
            // Kirsche (einziger Farbakzent)
            val chx = curX + curW / 2f; val chy = layerTop(layers) - hover - lh * 0.12f
            pLine.color = 0xFF2A2A2A.toInt(); pLine.strokeWidth = u * 0.004f
            c.drawLine(chx, chy - u * 0.012f, chx + u * 0.014f, chy - u * 0.04f, pLine)
            p.shader = null; p.color = theme.accent
            c.drawCircle(chx, chy, u * 0.016f, p)
            p.color = 0x88FFFFFF.toInt(); c.drawCircle(chx - u * 0.005f, chy - u * 0.005f, u * 0.005f, p)
        }
        for (i in 0 until ND) if (dOn[i]) {
            c.save()
            c.rotate(dR[i], dX[i], dY[i])
            drawScoop(c, dX[i] - dW[i] / 2f, dY[i] - lh / 2f, dW[i], lh, dS[i], i * 7, true)
            c.restore()
        }
        c.restore()

        drawRain(c)
        // Bodennebel
        p.shader = null; p.color = 0x22D8D8D8
        val fogY = h - u * 0.05f
        for (k in 0 until 4) {
            val fx = ((t * u * 0.03f * (k + 1) + k * w * 0.3f) % (w + u)) - u * 0.5f
            rf.set(fx - u * 0.5f, fogY - u * 0.04f, fx + u * 0.5f, fogY + u * 0.06f)
            c.drawOval(rf, p)
        }

        if (combo >= 2 && !dead) {
            pText.textSize = u * 0.05f; pText.color = theme.accent; pText.alpha = 220
            c.drawText(comboTxt[min(combo, 99)], u * 0.32f, h * 0.93f, pText)
        }
        if (t < 2.2f && layers == 0) {
            pText.textSize = u * 0.045f; pText.color = theme.text
            pText.alpha = (255 * (1f - t / 2.2f)).toInt().coerceIn(0, 255)
            c.drawText("TAP TO DROP", cx, h * 0.97f, pText)
        }

        // Filmkorn, Kratzer, Vignette, Flackern
        c.drawPoints(grain, 0, NG * 2, pGrain)
        if (scratchT > 0f) {
            pLine.color = 0x55FFFFFF; pLine.strokeWidth = u * 0.002f
            c.drawLine(scratchX, 0f, scratchX + u * 0.01f, h, pLine)
        }
        c.drawRect(0f, 0f, w, h, pVig)
        if (flicker > 0.01f) { p.color = Color.argb((flicker * 255).toInt(), 0, 0, 0); c.drawRect(0f, 0f, w, h, p) }
        if (dead) {
            val a = (deadT / 1.3f).coerceIn(0f, 1f)
            p.color = Color.argb((a * 150).toInt(), 0, 0, 0); c.drawRect(0f, 0f, w, h, p)
        }
    }

    private fun drawBlinds(c: Canvas) {
        val u = host.u
        p.shader = null; p.color = 0x16FFFFFF
        val slant = u * 0.35f
        val x0 = host.w * 0.55f; val x1 = host.w * 0.98f
        for (k in 0 until 9) {
            val y = host.h * 0.06f + k * u * 0.085f
            path.reset()
            path.moveTo(x0, y); path.lineTo(x1, y + slant * 0.25f)
            path.lineTo(x1, y + slant * 0.25f + u * 0.045f); path.lineTo(x0, y + u * 0.045f); path.close()
            c.drawPath(path, p)
        }
    }

    private fun drawLamp(c: Canvas) {
        val u = host.u; val h = host.h
        val lx = u * 0.28f
        c.drawRect(0f, 0f, u * 1.2f, h, pLamp)
        p.shader = null; p.color = 0xFF111113.toInt()
        c.drawRect(lx - u * 0.012f, h * 0.22f, lx + u * 0.012f, h, p)
        c.drawRect(lx - u * 0.035f, h - u * 0.05f, lx + u * 0.035f, h, p)
        path.reset()
        path.moveTo(lx - u * 0.05f, h * 0.2f); path.lineTo(lx + u * 0.05f, h * 0.2f)
        path.lineTo(lx + u * 0.03f, h * 0.15f); path.lineTo(lx - u * 0.03f, h * 0.15f); path.close()
        c.drawPath(path, p)
        p.color = 0xFFF8F6EC.toInt()
        p.alpha = (230 * (1f - flicker * 3f)).toInt().coerceIn(60, 255)
        c.drawCircle(lx, h * 0.205f, u * 0.018f, p)
        p.color = 0x14FFFFFF
        path.reset()
        path.moveTo(lx - u * 0.04f, h * 0.21f); path.lineTo(lx + u * 0.04f, h * 0.21f)
        path.lineTo(lx + u * 0.32f, h); path.lineTo(lx - u * 0.3f, h); path.close()
        c.drawPath(path, p)
    }

    private fun drawSkyline(c: Canvas) {
        val u = host.u; val h = host.h
        val off = -camY * 0.15f
        p.shader = null
        var x = u * 0.55f; var k = 0
        while (x < host.w) {
            val bh = u * (0.18f + ((k * 37) % 7) * 0.035f)
            val bw = u * (0.12f + ((k * 13) % 5) * 0.03f)
            p.color = 0xFF16161A.toInt()
            c.drawRect(x, h - bh + off, x + bw, h + off + u, p)
            if (k % 2 == 0) {
                p.color = 0x30E8E4D8
                c.drawRect(x + bw * 0.3f, h - bh * 0.7f + off, x + bw * 0.45f, h - bh * 0.7f + u * 0.025f + off, p)
            }
            x += bw + u * 0.02f; k++
        }
    }

    private fun drawCone(c: Canvas) {
        val u = host.u
        val top = baseY; val l = cx - maxW / 2f; val r = cx + maxW / 2f
        val tip = top + u * 0.42f
        c.save()
        c.translate(l, 0f)
        path.reset()
        path.moveTo(0f, top); path.lineTo(maxW, top); path.lineTo(maxW / 2f, tip); path.close()
        c.drawPath(path, pCone)
        c.restore()
        c.save()
        path.reset()
        path.moveTo(l, top); path.lineTo(r, top); path.lineTo(cx, tip); path.close()
        c.clipPath(path)
        pLine.color = 0x70302C28; pLine.strokeWidth = u * 0.005f
        for (k in -6..6) {
            val ox = k * u * 0.055f
            c.drawLine(cx + ox - u * 0.3f, top, cx + ox + u * 0.3f, tip + u * 0.1f, pLine)
            c.drawLine(cx + ox + u * 0.3f, top, cx + ox - u * 0.3f, tip + u * 0.1f, pLine)
        }
        c.restore()
        p.shader = null; p.color = 0xFF7A746B.toInt()
        rf.set(l - u * 0.01f, top - u * 0.008f, r + u * 0.01f, top + u * 0.02f)
        c.drawRoundRect(rf, u * 0.01f, u * 0.01f, p)
    }

    private fun drawScoop(c: Canvas, x: Float, y: Float, wd: Float, ht: Float, s: Int, seed: Int, drips: Boolean) {
        if (wd <= 0.5f) return
        val u = host.u
        val rad = min(ht * 0.5f, wd * 0.5f)
        pFill.shader = null
        pFill.color = shadeBot[s]
        rf.set(x, y, x + wd, y + ht)
        c.drawRoundRect(rf, rad, rad, pFill)
        pFill.color = shadeTop[s]
        rf.set(x, y, x + wd, y + ht * 0.72f)
        c.drawRoundRect(rf, rad, rad * 0.8f, pFill)
        if (drips && wd > u * 0.05f) {
            pFill.color = shadeBot[s]
            val n = 1 + (wd / (u * 0.09f)).toInt()
            for (k in 0 until n) {
                val hsh = ((seed * 31 + k * 17) and 0x7FFF)
                val fx = x + rad + (wd - 2 * rad) * ((hsh % 97) / 97f)
                val len = ht * (0.12f + (hsh % 5) * 0.06f)
                val r = ht * 0.11f
                rf.set(fx - r, y + ht * 0.7f, fx + r, y + ht + len)
                c.drawRoundRect(rf, r, r, pFill)
            }
        }
        if (s != 0 && wd > u * 0.03f) {
            pFill.color = shadeFleck[s]
            val n = (wd / (u * 0.04f)).toInt().coerceAtMost(10)
            for (k in 0 until n) {
                val hsh = ((seed * 53 + k * 29) and 0x7FFF)
                val fx = x + rad * 0.6f + (wd - rad * 1.2f) * ((hsh % 89) / 89f)
                val fy = y + ht * (0.25f + (hsh % 7) * 0.06f)
                c.drawCircle(fx, fy, ht * 0.06f, pFill)
            }
        }
        pFill.color = shadeHi[s]; pFill.alpha = 170
        rf.set(x + rad * 0.5f, y + ht * 0.1f, x + max(rad * 0.5f + u * 0.01f, wd * 0.45f), y + ht * 0.26f)
        c.drawRoundRect(rf, ht * 0.08f, ht * 0.08f, pFill)
        pFill.alpha = 255
    }

    private fun drawRain(c: Canvas) {
        pLine.color = 0x40D0D0D8; pLine.strokeWidth = host.u * 0.0025f
        for (i in 0 until NR) c.drawLine(rX[i], rY[i], rX[i] - rL[i] * 0.18f, rY[i] + rL[i], pLine)
    }
}
