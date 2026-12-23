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
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

/**
 * Shake the Bear – inspiriert von Timberman (2014).
 * Ein Bär schüttelt einen Honigbaum: Tippen links/rechts stellt ihn auf diese Seite, er schüttelt,
 * das unterste Stammsegment fällt mit Honig heraus. Äste mit Bienenkörben dürfen ihn nicht treffen.
 * Der Honig-Zeitbalken leert sich stetig, jedes Schütteln füllt nach.
 */
class ShakeTheBear : MiniGame() {
    override val info = GameInfo(
        18, "shakethebear", "Shake the Bear", "Timberman (2014)",
        "Tippe links oder rechts, um zu schütteln – weiche den Bienenästen aus.",
        "Tap left or right to shake the tree – dodge the beehive branches."
    )
    override val theme = Theme(
        0xFF2B1A12.toInt(), 0xCC4A2C17.toInt(), 0xFFFFF1D6.toInt(),
        0xFFFFB627.toInt(), 0xFFE8603C.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 138f, bpmMax = 196f, root = 55, scale = Scales.MIXOLYDIAN,
        progression = intArrayOf(0, 0, 6, 3, 0, 3, 6, 0),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.SHUFFLE, bassStyle = BassStyle.OOMPAH,
        swing = 0.25f, density = 0.7f, leadOctave = 1, echo = 0.12f, vibrato = 0.2f, seed = 23
    )
    override val sfx = arrayOf(
        SfxDef(Wave.NOISE, 420f, 110f, 0.09f, 0.28f),                                        // 0 Schütteln/Plumps
        SfxDef(Wave.PULSE25, 660f, 660f, 0.08f, 0.16f, arp = intArrayOf(0, 7)),              // 1 Honigpunkt
        SfxDef(Wave.PULSE50, 784f, 784f, 0.28f, 0.25f, arp = intArrayOf(0, 4, 7, 12)),       // 2 Goldhonig
        SfxDef(Wave.SAW, 950f, 140f, 0.5f, 0.32f, crush = 0.3f, vibrato = 0.8f),             // 3 Bienenstich
        SfxDef(Wave.TRI, 420f, 90f, 0.8f, 0.3f, vibrato = 0.4f),                             // 4 Zeit um (Gähnen)
        SfxDef(Wave.PULSE25, 523f, 523f, 0.45f, 0.24f, arp = intArrayOf(0, 4, 7, 12, 16)),   // 5 Meilenstein
        SfxDef(Wave.PULSE12, 1200f, 1500f, 0.12f, 0.1f, vibrato = 1f)                       // 6 Summen (Warnung)
    )

    // ---------------------------------------------------------------- Zustand
    private val N = 12
    private val segBranch = IntArray(N)      // -1 links, 0 keiner, +1 rechts
    private val segGold = BooleanArray(N)
    private var lastBranch = 0
    private var sinceGold = 0
    private var nextGold = 14

    private var side = -1
    private var timer = 0.7f
    private var drain = 0.16f
    private var started = false
    private var chops = 0
    private var dropOff = 0f
    private var shakeAnim = 0f
    private var trunkWobble = 0f
    private var dead = false
    private var deadT = 0f
    private var deathByTime = false
    private var over = false
    private var lowWarn = 0f

    // Fliegende Stammstücke
    private val FP = 8
    private val fx = FloatArray(FP); private val fy = FloatArray(FP)
    private val fvx = FloatArray(FP); private val fvy = FloatArray(FP)
    private val frot = FloatArray(FP); private val fvr = FloatArray(FP)
    private val fBranch = IntArray(FP); private val fGold = BooleanArray(FP); private val fOn = BooleanArray(FP)

    // Honigtöpfe
    private val HP = 12
    private val px = FloatArray(HP); private val py = FloatArray(HP)
    private val pvx = FloatArray(HP); private val pvy = FloatArray(HP)
    private val pLife = FloatArray(HP); private val pGold = BooleanArray(HP); private val pOn = BooleanArray(HP)

    // Laub
    private val LN = 26
    private val lx = FloatArray(LN); private val ly = FloatArray(LN)
    private val lvx = FloatArray(LN); private val lvy = FloatArray(LN)
    private val lrot = FloatArray(LN); private val lph = FloatArray(LN); private val lcol = IntArray(LN)
    private val leafColors = intArrayOf(0xFFE8603C.toInt(), 0xFFF2A33A.toInt(), 0xFFC8452B.toInt(), 0xFFFFC94A.toInt(), 0xFFB5652A.toInt())

    // ---------------------------------------------------------------- Grafik
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ps = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val pSky = Paint()
    private val pSun = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pGround = Paint()
    private val pRay = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pText = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val rf = RectF()
    private val farTrees = Path(); private val midTrees = Path(); private val nearTrees = Path()
    private val rays = Path(); private val grass = Path(); private val tmp = Path()
    private var builtW = -1f; private var builtH = -1f

    private var u = 1f
    private var cx = 0f
    private var groundY = 0f
    private var segH = 0f
    private var stumpH = 0f
    private var tw = 0f

    // ---------------------------------------------------------------- Lebenszyklus
    override fun reset() {
        u = host.u; cx = host.w * 0.5f; groundY = host.h * 0.88f
        segH = u * 0.12f; stumpH = u * 0.07f; tw = u * 0.15f
        if (builtW != host.w || builtH != host.h) buildBackground()

        lastBranch = 0; sinceGold = 0; nextGold = 14
        for (i in 0 until N) {
            if (i < 3) { segBranch[i] = 0; segGold[i] = false } else genSegment(i)
        }
        side = -1; timer = 0.7f; drain = 0.16f; started = false; chops = 0
        dropOff = 0f; shakeAnim = 0f; trunkWobble = 0f
        dead = false; deadT = 0f; deathByTime = false; over = false; lowWarn = 0f
        fOn.fill(false); pOn.fill(false)
        val r = host.rnd
        for (i in 0 until LN) {
            lx[i] = r.nextFloat() * host.w; ly[i] = r.nextFloat() * host.h
            lvx[i] = u * (0.03f + r.nextFloat() * 0.06f); lvy[i] = u * (0.05f + r.nextFloat() * 0.06f)
            lrot[i] = r.nextFloat() * 360f; lph[i] = r.nextFloat() * 6.28f
            lcol[i] = leafColors[r.nextInt(leafColors.size)]
        }
    }

    private fun genSegment(i: Int) {
        val r = host.rnd
        sinceGold++
        if (lastBranch == 0 && sinceGold >= nextGold) {
            segBranch[i] = 0; segGold[i] = true; sinceGold = 0; nextGold = 12 + r.nextInt(10)
            lastBranch = 0; return
        }
        segGold[i] = false
        val prob = 0.5f + min(chops, 100) * 0.003f
        val b = if (lastBranch != 0) {
            // Nach einem Ast nie direkt die Gegenseite (sonst unlösbar)
            if (r.nextFloat() < 0.25f + min(chops, 100) * 0.0025f) lastBranch else 0
        } else {
            if (r.nextFloat() < prob) (if (r.nextBoolean()) -1 else 1) else 0
        }
        segBranch[i] = b; lastBranch = b
    }

    private fun buildBackground() {
        builtW = host.w; builtH = host.h
        val w = host.w; val h = host.h; val gy = h * 0.88f
        pSky.shader = LinearGradient(0f, 0f, 0f, gy,
            intArrayOf(0xFF4E2F5E.toInt(), 0xFFC4614A.toInt(), 0xFFF2A55C.toInt(), 0xFFFAD58A.toInt()),
            floatArrayOf(0f, 0.38f, 0.75f, 1f), Shader.TileMode.CLAMP)
        val sx = w * 0.74f; val sy = h * 0.52f
        pSun.shader = RadialGradient(sx, sy, u * 0.55f,
            intArrayOf(0xFFFFF4C8.toInt(), 0x88FFD27A.toInt(), 0x00FFB060), floatArrayOf(0f, 0.18f, 1f), Shader.TileMode.CLAMP)
        pGround.shader = LinearGradient(0f, gy, 0f, h,
            intArrayOf(0xFF6B5A24.toInt(), 0xFF4A3418.toInt(), 0xFF2E1E10.toInt()), null, Shader.TileMode.CLAMP)
        pRay.shader = LinearGradient(sx, sy, sx - u * 0.6f, gy,
            intArrayOf(0x40FFE9A8, 0x00FFE9A8), null, Shader.TileMode.CLAMP)

        val r = Random(18)
        fun firs(path: Path, count: Int, baseY: Float, minH: Float, maxH: Float) {
            path.reset()
            var x = -u * 0.1f
            for (i in 0 until count) {
                x += w / count * (0.6f + r.nextFloat() * 0.8f)
                val th = minH + r.nextFloat() * (maxH - minH); val hw = th * 0.28f
                // dreistufige Tanne
                for (k in 0 until 3) {
                    val top = baseY - th + k * th * 0.22f
                    val bot = baseY - th * 0.45f + k * th * 0.2f
                    val ww = hw * (0.6f + k * 0.25f)
                    path.moveTo(x, top); path.lineTo(x + ww, bot); path.lineTo(x - ww, bot); path.close()
                }
                path.addRect(x - hw * 0.1f, baseY - th * 0.1f, x + hw * 0.1f, baseY + u * 0.02f, Path.Direction.CW)
            }
        }
        firs(farTrees, 30, gy - u * 0.05f, u * 0.18f, u * 0.32f)
        firs(midTrees, 18, gy - u * 0.01f, u * 0.28f, u * 0.48f)
        firs(nearTrees, 9, gy + u * 0.02f, u * 0.45f, u * 0.75f)

        rays.reset()
        for (k in 0 until 5) {
            val a0 = 2.1f + k * 0.22f; val a1 = a0 + 0.07f
            rays.moveTo(sx, sy)
            rays.lineTo(sx + cos(a0) * w, sy + sin(a0) * w)
            rays.lineTo(sx + cos(a1) * w, sy + sin(a1) * w); rays.close()
        }
        grass.reset()
        var gx = 0f
        while (gx < w) {
            val gh = u * (0.015f + r.nextFloat() * 0.03f)
            grass.moveTo(gx, gy + u * 0.005f); grass.lineTo(gx + u * 0.006f, gy - gh); grass.lineTo(gx + u * 0.012f, gy + u * 0.005f); grass.close()
            gx += u * (0.01f + r.nextFloat() * 0.02f)
        }
    }

    // ---------------------------------------------------------------- Logik
    override fun update(dt: Float) {
        if (over) return
        val t = host.time
        // Laub
        for (i in 0 until LN) {
            lx[i] += (lvx[i] * (0.5f + sin(t * 1.3f + lph[i]))) * dt
            ly[i] += lvy[i] * dt; lrot[i] += 90f * dt * (if (i % 2 == 0) 1f else -1f)
            if (ly[i] > host.h) { ly[i] = -u * 0.03f; lx[i] = host.rnd.nextFloat() * host.w }
            if (lx[i] > host.w) lx[i] = 0f
        }
        dropOff -= dropOff * min(1f, dt * 22f)
        shakeAnim = maxOf(0f, shakeAnim - dt * 6f)
        trunkWobble = maxOf(0f, trunkWobble - dt * 4f)

        for (i in 0 until FP) if (fOn[i]) {
            fvy[i] += u * 3.2f * dt
            fx[i] += fvx[i] * dt; fy[i] += fvy[i] * dt; frot[i] += fvr[i] * dt
            if (fy[i] > host.h + u * 0.4f || fx[i] < -u * 0.6f || fx[i] > host.w + u * 0.6f) fOn[i] = false
        }
        for (i in 0 until HP) if (pOn[i]) {
            pLife[i] -= dt
            pvy[i] += u * 3f * dt
            px[i] += pvx[i] * dt; py[i] += pvy[i] * dt
            if (py[i] > groundY - u * 0.02f) { py[i] = groundY - u * 0.02f; pvy[i] = -pvy[i] * 0.4f; pvx[i] *= 0.6f }
            if (pLife[i] <= 0f) pOn[i] = false
        }

        if (dead) {
            deadT += dt
            if (deadT > 0.9f) { over = true; host.gameOver() }
            return
        }
        if (!started && t > 2f) started = true
        if (started) {
            timer -= drain * dt
            if (timer < 0.25f) {
                lowWarn -= dt
                if (lowWarn <= 0f) { host.sfx(6); lowWarn = 0.45f }
            }
            if (timer <= 0f) {
                timer = 0f; deathByTime = true; die(false)
            }
        }
    }

    private fun die(sting: Boolean) {
        if (dead) return
        dead = true; deadT = 0f
        val bx = cx + side * u * 0.2f
        if (sting) {
            host.sfx(3); host.shake(0.8f)
            host.burst(bx, groundY - u * 0.17f, 0xFFFFD23A.toInt(), 30)
            host.burst(bx, groundY - u * 0.17f, 0xFF222222.toInt(), 14)
        } else {
            host.sfx(4); host.shake(0.3f)
        }
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (dead || over) return
        started = true
        val s = if (x < cx) -1 else 1
        side = s
        if (segBranch[0] == s) { die(true); return }
        chop()
        if (segBranch[0] == side) die(true)
    }

    private fun chop() {
        val gold = segGold[0]
        // fliegendes Stück
        var k = -1
        for (i in 0 until FP) if (!fOn[i]) { k = i; break }
        if (k < 0) k = 0
        fOn[k] = true; fx[k] = cx; fy[k] = groundY - stumpH - segH * 0.5f
        fvx[k] = -side * u * (1.6f + host.rnd.nextFloat() * 0.5f); fvy[k] = -u * (0.7f + host.rnd.nextFloat() * 0.3f)
        frot[k] = 0f; fvr[k] = -side * (300f + host.rnd.nextFloat() * 200f)
        fBranch[k] = segBranch[0]; fGold[k] = gold
        // Honigtopf
        var q = -1
        for (i in 0 until HP) if (!pOn[i]) { q = i; break }
        if (q < 0) q = 0
        pOn[q] = true; px[q] = cx - side * tw * 0.6f; py[q] = groundY - stumpH - segH * 0.5f
        pvx[q] = -side * u * (0.3f + host.rnd.nextFloat() * 0.5f); pvy[q] = -u * (0.6f + host.rnd.nextFloat() * 0.4f)
        pLife[q] = 1.6f; pGold[q] = gold

        for (i in 0 until N - 1) { segBranch[i] = segBranch[i + 1]; segGold[i] = segGold[i + 1] }
        genSegment(N - 1)
        dropOff = min(dropOff + segH, segH * 2f)
        shakeAnim = 1f; trunkWobble = 1f
        chops++
        drain = min(0.5f, 0.16f + chops * 0.0045f)
        timer = min(1f, timer + if (gold) 0.25f else 0.085f)
        host.sfx(0)
        val hy = groundY - stumpH - segH * 0.5f
        if (gold) {
            host.addScore(4); host.sfx(2)
            host.burst(cx, hy, 0xFFFFD23A.toInt(), 32)
            host.popup(cx, hy - u * 0.1f, "+4", 0xFFFFD23A.toInt())
        } else {
            host.addScore(1); host.sfx(1)
            host.burst(cx - side * tw * 0.5f, hy, leafColors[chops % leafColors.size], 8)
        }
        if (chops % 50 == 0) {
            host.sfx(5); host.shake(0.25f)
            host.popup(cx, groundY - u * 0.55f, "$chops!", 0xFFFFF1D6.toInt())
        }
    }

    override fun intensity(): Float = ((drain - 0.16f) / (0.5f - 0.16f)).coerceIn(0f, 1f)

    // ---------------------------------------------------------------- Zeichnen
    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val t = host.time
        // Himmel, Sonne, Strahlen
        c.drawRect(0f, 0f, w, groundY, pSky)
        c.drawCircle(w * 0.74f, h * 0.52f, u * 0.55f, pSun)
        c.drawPath(rays, pRay)
        p.shader = null
        p.color = 0x99B8664E.toInt(); c.drawPath(farTrees, p)
        p.color = 0xCC7A4636.toInt(); c.drawPath(midTrees, p)
        // Boden
        c.drawRect(0f, groundY, w, h, pGround)
        p.color = 0xFF3E2A1C.toInt(); c.drawPath(nearTrees, p)
        p.color = 0xFF8A7A2E.toInt(); c.drawPath(grass, p)
        // Lichtfleck unter dem Baum
        p.color = 0x33FFE29A; rf.set(cx - u * 0.5f, groundY - u * 0.02f, cx + u * 0.5f, groundY + u * 0.05f); c.drawOval(rf, p)

        // Laub (hinten)
        for (i in 0 until LN) if (i % 2 == 0) drawLeaf(c, i)

        // Baumstamm
        val wob = sin(t * 55f) * trunkWobble * u * 0.012f
        val baseTop = groundY - stumpH
        // Stumpf mit Wurzeln
        p.color = 0xFF5A3620.toInt()
        rf.set(cx - tw * 0.6f, baseTop, cx + tw * 0.6f, groundY + u * 0.01f); c.drawRoundRect(rf, u * 0.02f, u * 0.02f, p)
        tmp.reset()
        tmp.moveTo(cx - tw * 0.6f, groundY - stumpH * 0.4f); tmp.lineTo(cx - tw * 1.0f, groundY + u * 0.01f); tmp.lineTo(cx - tw * 0.4f, groundY + u * 0.01f); tmp.close()
        tmp.moveTo(cx + tw * 0.6f, groundY - stumpH * 0.4f); tmp.lineTo(cx + tw * 1.0f, groundY + u * 0.01f); tmp.lineTo(cx + tw * 0.4f, groundY + u * 0.01f); tmp.close()
        c.drawPath(tmp, p)
        val topLimit = host.h * 0.08f
        for (i in 0 until N) {
            val cy = baseTop - segH * (i + 0.5f) - dropOff
            if (cy + segH * 0.5f < topLimit - segH) break
            drawSegment(c, cx + wob * (1f + i * 0.3f), cy, segBranch[i], segGold[i], t, i)
        }
        // Baumkrone oben (blättrig, verdeckt Abbruch)
        p.color = 0xFFC8452B.toInt(); c.drawCircle(cx, topLimit - u * 0.02f, u * 0.16f, p)
        p.color = 0xFFE8803C.toInt(); c.drawCircle(cx - u * 0.12f, topLimit + u * 0.01f, u * 0.1f, p)
        p.color = 0xFFF2A33A.toInt(); c.drawCircle(cx + u * 0.13f, topLimit, u * 0.11f, p)

        // Honigtöpfe
        for (i in 0 until HP) if (pOn[i]) drawPot(c, px[i], py[i], pGold[i], min(1f, pLife[i] * 2f))
        // fliegende Stücke
        for (i in 0 until FP) if (fOn[i]) {
            c.save(); c.translate(fx[i], fy[i]); c.rotate(frot[i])
            drawSegment(c, 0f, 0f, fBranch[i], fGold[i], t, 0)
            c.restore()
        }

        drawBear(c, t)

        // Laub (vorne)
        for (i in 0 until LN) if (i % 2 == 1) drawLeaf(c, i)

        drawTimer(c, t)
        if (!started) drawHint(c, t)
    }

    private fun drawLeaf(c: Canvas, i: Int) {
        c.save(); c.translate(lx[i], ly[i]); c.rotate(lrot[i])
        p.color = lcol[i]
        val s = u * 0.012f
        rf.set(-s * 1.6f, -s * 0.7f, s * 1.6f, s * 0.7f); c.drawOval(rf, p)
        c.restore()
    }

    private fun drawSegment(c: Canvas, x: Float, cy: Float, branch: Int, gold: Boolean, t: Float, idx: Int) {
        val top = cy - segH * 0.5f; val bot = cy + segH * 0.5f
        // Stamm
        p.color = 0xFF7A4A2A.toInt()
        c.drawRect(x - tw * 0.5f, top, x + tw * 0.5f, bot + 1f, p)
        p.color = 0xFF94603A.toInt()
        c.drawRect(x - tw * 0.5f + tw * 0.12f, top, x - tw * 0.5f + tw * 0.35f, bot + 1f, p)
        p.color = 0xFF5A3620.toInt()
        c.drawRect(x + tw * 0.28f, top, x + tw * 0.5f, bot + 1f, p)
        // Rindenlinien
        ps.color = 0xFF4A2C18.toInt(); ps.strokeWidth = u * 0.005f
        val off = if ((idx and 1) == 0) 0f else tw * 0.1f
        c.drawLine(x - tw * 0.15f + off, top + segH * 0.15f, x - tw * 0.12f + off, top + segH * 0.6f, ps)
        c.drawLine(x + tw * 0.12f - off, top + segH * 0.4f, x + tw * 0.15f - off, bot - segH * 0.1f, ps)
        // Ring zwischen Segmenten
        ps.color = 0x664A2C18; ps.strokeWidth = u * 0.004f
        c.drawLine(x - tw * 0.5f, bot, x + tw * 0.5f, bot, ps)

        if (gold) {
            // leuchtende Honigwabe
            val glow = 0.6f + 0.4f * sin(t * 6f)
            p.color = Color.argb((90 * glow).toInt(), 255, 210, 60)
            c.drawCircle(x, cy, segH * 0.75f, p)
            p.color = 0xFFFFC22E.toInt()
            hexagon(c, x, cy, segH * 0.32f)
            p.color = 0xFFFFE58A.toInt()
            hexagon(c, x, cy, segH * 0.18f)
        } else {
            // Honigtropfen am Stamm
            p.color = 0xFFF0A020.toInt()
            rf.set(x - tw * 0.18f, cy - segH * 0.15f, x + tw * 0.05f, cy + segH * 0.05f); c.drawOval(rf, p)
            c.drawCircle(x - tw * 0.06f, cy + segH * 0.12f, tw * 0.05f, p)
            p.color = 0xAAFFF0B0.toInt(); c.drawCircle(x - tw * 0.1f, cy - segH * 0.08f, tw * 0.025f, p)
        }

        if (branch != 0) {
            val d = branch.toFloat()
            val by = top + segH * 0.22f
            // Ast
            ps.color = 0xFF5A3620.toInt(); ps.strokeWidth = u * 0.03f
            c.drawLine(x + d * tw * 0.4f, by + segH * 0.12f, x + d * u * 0.38f, by - segH * 0.05f, ps)
            ps.strokeWidth = u * 0.014f
            c.drawLine(x + d * u * 0.3f, by - segH * 0.02f, x + d * u * 0.36f, by - segH * 0.3f, ps)
            // Laub am Ast
            p.color = 0xFFC8452B.toInt(); c.drawCircle(x + d * u * 0.38f, by - segH * 0.12f, u * 0.035f, p)
            p.color = 0xFFF2A33A.toInt(); c.drawCircle(x + d * u * 0.35f, by - segH * 0.32f, u * 0.028f, p)
            p.color = 0xFFE8803C.toInt(); c.drawCircle(x + d * u * 0.42f, by - segH * 0.28f, u * 0.025f, p)
            // Bienenkorb
            val hx = x + d * u * 0.22f
            ps.color = 0xFF3A2414.toInt(); ps.strokeWidth = u * 0.004f
            c.drawLine(hx, by + segH * 0.04f, hx, by + segH * 0.2f, ps)
            val hy = by + segH * 0.5f
            val hr = u * 0.045f
            for (k in 0 until 4) {
                val ww = hr * (1f - k * 0.18f)
                val yy = hy + hr * 0.55f - k * hr * 0.42f
                p.color = if (k % 2 == 0) 0xFFD98E2B.toInt() else 0xFFE9A83E.toInt()
                rf.set(hx - ww, yy - hr * 0.28f, hx + ww, yy + hr * 0.28f); c.drawOval(rf, p)
            }
            p.color = 0xFF2A180C.toInt(); c.drawCircle(hx, hy + hr * 0.45f, hr * 0.2f, p)
            // Bienen
            for (b in 0 until 2) {
                val ph = b * 3.1f + idx * 1.3f
                val bx = hx + cos(t * 5f + ph) * u * 0.07f
                val byy = hy + sin(t * 7.3f + ph) * u * 0.045f
                drawBee(c, bx, byy, cos(t * 5f + ph + 1.57f) < 0f, t)
            }
        }
    }

    private fun hexagon(c: Canvas, x: Float, y: Float, r: Float) {
        tmp.reset()
        for (k in 0 until 6) {
            val a = k * 1.0472f + 0.5236f
            val px0 = x + cos(a) * r; val py0 = y + sin(a) * r
            if (k == 0) tmp.moveTo(px0, py0) else tmp.lineTo(px0, py0)
        }
        tmp.close(); c.drawPath(tmp, p)
    }

    private fun drawBee(c: Canvas, x: Float, y: Float, left: Boolean, t: Float) {
        val s = u * 0.013f
        val flap = 0.5f + 0.5f * sin(t * 60f)
        p.color = 0xCCFFFFFF.toInt()
        rf.set(x - s * 0.8f, y - s * (1.2f + flap), x + s * 0.2f, y - s * 0.2f); c.drawOval(rf, p)
        p.color = 0xFFFFD23A.toInt()
        rf.set(x - s * 1.2f, y - s * 0.7f, x + s * 1.2f, y + s * 0.7f); c.drawOval(rf, p)
        p.color = 0xFF1E140A.toInt()
        c.drawRect(x - s * 0.2f, y - s * 0.65f, x + s * 0.2f, y + s * 0.65f, p)
        c.drawCircle(if (left) x - s * 1.1f else x + s * 1.1f, y, s * 0.4f, p)
    }

    private fun drawPot(c: Canvas, x: Float, y: Float, gold: Boolean, alpha: Float) {
        val s = u * 0.028f
        val a = (alpha * 255).toInt()
        p.color = if (gold) Color.argb(a, 255, 214, 60) else Color.argb(a, 200, 120, 50)
        rf.set(x - s, y - s * 1.1f, x + s, y + s * 0.6f); c.drawOval(rf, p)
        p.color = Color.argb(a, 240, 160, 30)
        rf.set(x - s * 0.7f, y - s * 1.35f, x + s * 0.7f, y - s * 0.95f); c.drawOval(rf, p)
        p.color = Color.argb(a, 240, 230, 200)
        rf.set(x - s * 0.75f, y - s * 0.5f, x + s * 0.75f, y - s * 0.05f); c.drawRect(rf, p)
        p.color = Color.argb((a * 0.6f).toInt(), 255, 250, 220)
        c.drawCircle(x - s * 0.45f, y - s * 0.75f, s * 0.18f, p)
    }

    private fun drawBear(c: Canvas, t: Float) {
        val bx = cx + side * u * 0.2f
        c.save()
        c.translate(bx, groundY)
        c.scale(-side.toFloat(), 1f) // lokal: +x zeigt zum Stamm
        var sy = 1f
        if (dead && !deathByTime) sy = 1f - min(1f, deadT * 5f) * 0.35f
        val breathe = if (dead) 0f else sin(t * 3f) * 0.01f
        c.scale(1f, sy + breathe)
        val sh = sin(t * 70f) * shakeAnim * u * 0.012f
        val U = u
        // Schatten
        p.color = 0x55000000; rf.set(-U * 0.1f, -U * 0.01f, U * 0.1f, U * 0.015f); c.drawOval(rf, p)
        // Beine
        p.color = 0xFF5B3A22.toInt()
        rf.set(-U * 0.07f, -U * 0.05f, -U * 0.01f, U * 0.005f); c.drawOval(rf, p)
        rf.set(U * 0.01f, -U * 0.05f, U * 0.07f, U * 0.005f); c.drawOval(rf, p)
        // Körper
        p.color = 0xFF7A4E2D.toInt()
        rf.set(-U * 0.085f, -U * 0.15f, U * 0.075f, -U * 0.02f); c.drawOval(rf, p)
        p.color = 0xFFC8955E.toInt()
        rf.set(-U * 0.03f, -U * 0.12f, U * 0.05f, -U * 0.035f); c.drawOval(rf, p)
        // Kopf
        val hx = U * 0.025f; val hy = -U * 0.175f + sh * 0.5f
        p.color = 0xFF7A4E2D.toInt()
        c.drawCircle(hx - U * 0.035f, hy - U * 0.045f, U * 0.02f, p)
        c.drawCircle(hx + U * 0.03f, hy - U * 0.05f, U * 0.02f, p)
        p.color = 0xFFC8955E.toInt()
        c.drawCircle(hx - U * 0.035f, hy - U * 0.045f, U * 0.01f, p)
        c.drawCircle(hx + U * 0.03f, hy - U * 0.05f, U * 0.01f, p)
        p.color = 0xFF8A5A34.toInt()
        c.drawCircle(hx, hy, U * 0.055f, p)
        p.color = 0xFFD8A86E.toInt()
        rf.set(hx + U * 0.015f, hy - U * 0.005f, hx + U * 0.07f, hy + U * 0.035f); c.drawOval(rf, p)
        p.color = 0xFF1E140A.toInt()
        c.drawCircle(hx + U * 0.062f, hy + U * 0.006f, U * 0.011f, p)
        // Augen
        if (dead) {
            ps.color = 0xFF1E140A.toInt(); ps.strokeWidth = U * 0.005f
            val ex = hx + U * 0.025f; val ey = hy - U * 0.018f; val e = U * 0.009f
            if (deathByTime) {
                c.drawLine(ex - e, ey, ex + e, ey, ps)
            } else {
                c.drawLine(ex - e, ey - e, ex + e, ey + e, ps); c.drawLine(ex - e, ey + e, ex + e, ey - e, ps)
            }
        } else {
            p.color = 0xFF1E140A.toInt(); c.drawCircle(hx + U * 0.028f, hy - U * 0.018f, U * 0.008f, p)
            p.color = Color.WHITE; c.drawCircle(hx + U * 0.031f, hy - U * 0.021f, U * 0.003f, p)
        }
        // Wange
        p.color = 0x55FF6A4A; c.drawCircle(hx + U * 0.005f, hy + U * 0.015f, U * 0.01f, p)
        // Arme zum Stamm
        ps.color = 0xFF6B4226.toInt(); ps.strokeWidth = U * 0.032f
        val reach = U * 0.2f - tw * 0.5f - U * 0.01f
        c.drawLine(U * 0.02f, -U * 0.115f, reach, -U * 0.12f + sh, ps)
        c.drawLine(U * 0.02f, -U * 0.075f, reach, -U * 0.08f - sh, ps)
        p.color = 0xFF5B3A22.toInt()
        c.drawCircle(reach, -U * 0.12f + sh, U * 0.018f, p)
        c.drawCircle(reach, -U * 0.08f - sh, U * 0.018f, p)
        c.restore()

        if (dead && deathByTime) {
            pText.color = 0xFFFFF1D6.toInt(); pText.typeface = theme.font; pText.textSize = u * 0.05f
            val zy = groundY - u * 0.28f - (deadT * u * 0.08f)
            c.drawText("z", bx + side * u * 0.05f, zy, pText)
            pText.textSize = u * 0.035f
            c.drawText("z", bx + side * u * 0.09f, zy - u * 0.05f, pText)
        }
        if (dead && !deathByTime) {
            // Bienen umschwirren den Kopf
            for (b in 0 until 4) {
                val a = t * 8f + b * 1.57f
                drawBee(c, bx + cos(a) * u * 0.08f, groundY - u * 0.2f + sin(a) * u * 0.03f, sin(a) > 0f, t)
            }
        }
    }

    private fun drawTimer(c: Canvas, t: Float) {
        val bw = u * 0.6f; val bh = u * 0.035f
        val x0 = cx - bw * 0.5f; val y0 = host.h * 0.135f
        p.color = 0xAA2B1A12.toInt()
        rf.set(x0 - u * 0.01f, y0 - u * 0.01f, x0 + bw + u * 0.01f, y0 + bh + u * 0.01f)
        c.drawRoundRect(rf, bh, bh, p)
        val low = timer < 0.25f
        val pulse = if (low) 0.5f + 0.5f * sin(t * 18f) else 1f
        p.color = if (low) Color.argb(255, 232, (96 + 80 * pulse).toInt(), 60) else 0xFFFFB627.toInt()
        rf.set(x0, y0, x0 + bw * timer.coerceIn(0f, 1f), y0 + bh)
        if (rf.width() > 1f) c.drawRoundRect(rf, bh * 0.5f, bh * 0.5f, p)
        p.color = 0x55FFFFFF
        rf.set(x0 + bh * 0.3f, y0 + bh * 0.15f, x0 + maxOf(bh * 0.3f, bw * timer - bh * 0.3f), y0 + bh * 0.4f)
        if (rf.width() > 1f) c.drawRoundRect(rf, bh * 0.2f, bh * 0.2f, p)
        // Honigtopf-Symbol links
        drawPot(c, x0 - u * 0.04f, y0 + bh * 0.9f, false, 1f)
    }

    private fun drawHint(c: Canvas, t: Float) {
        val a = (110 + 80 * sin(t * 5f)).toInt()
        p.color = Color.argb(a, 255, 241, 214)
        val y = groundY - u * 0.35f
        val s = u * 0.06f
        for (d in -1..1 step 2) {
            val x = cx + d * u * 0.6f
            tmp.reset()
            tmp.moveTo(x + d * s, y); tmp.lineTo(x - d * s * 0.6f, y - s); tmp.lineTo(x - d * s * 0.6f, y + s); tmp.close()
            c.drawPath(tmp, p)
            // Tatze
            val px0 = x - d * s * 2.2f
            c.drawCircle(px0, y + s * 0.2f, s * 0.5f, p)
            c.drawCircle(px0 - s * 0.45f, y - s * 0.45f, s * 0.18f, p)
            c.drawCircle(px0, y - s * 0.6f, s * 0.18f, p)
            c.drawCircle(px0 + s * 0.45f, y - s * 0.45f, s * 0.18f, p)
        }
    }
}
