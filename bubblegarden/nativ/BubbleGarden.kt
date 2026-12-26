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
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/**
 * Bubble Garden – Blütenblasen-Schießen im Stil von Puzzle Bobble (1994).
 * Hochkant-Spielschacht mittig im 21:9-Feld, Seiten als Blumengarten dekoriert.
 */
class BubbleGarden : MiniGame() {

    override val info = GameInfo(
        29, "bubblegarden", "Bubble Garden", "Puzzle Bobble (1994)",
        "Ziehe zum Zielen, lass los zum Schießen, drei gleiche Blüten platzen.",
        "Drag to aim, release to shoot, three matching blossoms pop."
    )

    override val theme = Theme(
        0xFFFFF1F6.toInt(), 0xDDFFFFFF.toInt(), 0xFF5A3D6B.toInt(),
        0xFFFF7EB6.toInt(), 0xFF5CC79A.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 112f, bpmMax = 148f, root = 65, scale = Scales.MAJOR,
        progression = intArrayOf(0, 5, 3, 4, 0, 5, 1, 4),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.SINE,
        drums = Drums.SHUFFLE, bassStyle = BassStyle.ARP,
        swing = 0.22f, density = 0.55f, leadOctave = 1, echo = 0.25f, vibrato = 0.3f, seed = 23
    )

    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 520f, 980f, 0.09f, 0.2f),                                        // 0 schießen
        SfxDef(Wave.TRI, 330f, 210f, 0.07f, 0.18f),                                        // 1 andocken
        SfxDef(Wave.PULSE25, 880f, 880f, 0.16f, 0.24f, arp = intArrayOf(0, 4, 7, 12)),     // 2 platzen
        SfxDef(Wave.PULSE12, 1046f, 1046f, 0.32f, 0.22f, arp = intArrayOf(12, 7, 4, 0, -5)), // 3 Abfallen-Bonus
        SfxDef(Wave.TRI, 240f, 130f, 0.28f, 0.26f, noise = 0.12f),                         // 4 neue Reihe
        SfxDef(Wave.SINE, 700f, 1050f, 0.07f, 0.15f),                                      // 5 tauschen
        SfxDef(Wave.PULSE50, 440f, 98f, 0.95f, 0.3f, vibrato = 0.45f),                     // 6 Spielende
        SfxDef(Wave.PULSE25, 523f, 523f, 0.6f, 0.28f, arp = intArrayOf(0, 4, 7, 12, 16, 19, 24)) // 7 Garten leer
    )

    private companion object {
        const val COLS = 13
        const val MAXR = 12
        const val DEAD_ROW = 9
        const val N = COLS * MAXR
        const val MAXF = 96
        const val MAXDOTS = 120
        const val NDECO = 16
        const val NBUT = 5
        const val NSPARK = 24
        val BCOL = intArrayOf(
            0, 0xFFFF9EC7.toInt(), 0xFFC3A6FF.toInt(), 0xFF8FE3C0.toInt(),
            0xFFFFE27A.toInt(), 0xFFFFB38A.toInt(), 0xFF8CCBFF.toInt()
        )
        val PETALS = intArrayOf(0, 5, 4, 6, 3, 8, 7)

        fun mix(a: Int, b: Int, t: Float): Int {
            val ar = (a shr 16) and 255; val ag = (a shr 8) and 255; val ab = a and 255
            val br = (b shr 16) and 255; val bg = (b shr 8) and 255; val bb = b and 255
            val r = (ar + (br - ar) * t).toInt(); val g = (ag + (bg - ag) * t).toInt(); val bl = (ab + (bb - ab) * t).toInt()
            return (0xFF shl 24) or (r shl 16) or (g shl 8) or bl
        }
    }

    // ---------- Geometrie ----------
    private var u = 1f; private var R = 1f; private var rowH = 1f
    private var left = 0f; private var right = 0f; private var top = 0f
    private var cx = 0f; private var shooterY = 0f; private var deadY = 0f
    private var nxX = 0f; private var nxY = 0f; private var clkX = 0f; private var clkY = 0f

    // ---------- Zustand ----------
    private val grid = IntArray(N)
    private val jig = FloatArray(N)
    private var parity = 0
    private var cur = 1; private var next = 2
    private var nColors = 4
    private var pushTimer = 12f; private var pushInterval = 11.5f
    private var slide = 0f
    private var dead = false
    private var streak = 0
    private var danger = 0f
    private var loadAnim = 1f
    private var swapAnim = 1f

    private var aiming = false; private var aimId = -1; private var aimA = (PI / 2).toFloat()
    private var pendingShot = false

    private var flying = false
    private var fX = 0f; private var fY = 0f; private var fVX = 0f; private var fVY = 0f; private var fCol = 1

    private val aimPts = FloatArray(MAXDOTS * 2); private var aimN = 0
    private var ghostX = 0f; private var ghostY = 0f; private var ghostOn = false

    // Flood-Fill-Hilfen
    private val stack = IntArray(N + 8); private val mark = IntArray(N); private var stamp = 1
    private val grp = IntArray(N); private val nbF = IntArray(6); private val nbH = IntArray(6)
    private val cnt = IntArray(7); private val present = IntArray(7)

    // Effekte
    private val fxX = FloatArray(MAXF); private val fxY = FloatArray(MAXF)
    private val fxVX = FloatArray(MAXF); private val fxVY = FloatArray(MAXF)
    private val fxL = FloatArray(MAXF); private val fxRot = FloatArray(MAXF)
    private val fxC = IntArray(MAXF); private val fxK = IntArray(MAXF)

    // Dekoration
    private val dX = FloatArray(NDECO); private val dY = FloatArray(NDECO); private val dS = FloatArray(NDECO)
    private val dC = IntArray(NDECO); private val dP = FloatArray(NDECO)
    private val bX = FloatArray(NBUT); private val bY = FloatArray(NBUT); private val bAX = FloatArray(NBUT)
    private val bAY = FloatArray(NBUT); private val bSp = FloatArray(NBUT); private val bPh = FloatArray(NBUT); private val bC = IntArray(NBUT)
    private val sX = FloatArray(NSPARK); private val sPh = FloatArray(NSPARK); private val sSp = FloatArray(NSPARK)

    // ---------- Grafik ----------
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val skyP = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sunGlowP = Paint(Paint.ANTI_ALIAS_FLAG)
    private val hillP = Paint(Paint.ANTI_ALIAS_FLAG)
    private val hill2P = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ceilP = Paint(Paint.ANTI_ALIAS_FLAG)
    private val dashP = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val bubP = Array(7) { Paint(Paint.ANTI_ALIAS_FLAG) }
    private val glyP = Array(7) { Paint(Paint.ANTI_ALIAS_FLAG) }
    private val rimP = Array(7) { Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE } }
    private val glyph = Array(7) { Path() }
    private val centerP = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFF8D8.toInt() }
    private val hiP = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt() }
    private val hiRect = RectF()
    private val sunRays = Path()
    private val hill1 = Path(); private val hill2 = Path()
    private val leaf = Path()
    private val potPath = Path()
    private val wellRect = RectF(); private val ceilRect = RectF()
    private val tmpRect = RectF(); private val arcRect = RectF()

    // =====================================================================
    override fun reset() {
        u = host.u
        R = u * 0.04f
        rowH = R * sqrt(3f)
        top = host.h * 0.135f
        left = (host.w - COLS * 2f * R) / 2f
        right = left + COLS * 2f * R
        cx = host.w / 2f
        deadY = top + R + (DEAD_ROW - 1) * rowH + R + R * 0.15f
        shooterY = deadY + R * 2.4f
        nxX = cx - R * 3.8f; nxY = shooterY + R * 0.6f
        clkX = cx + R * 3.8f; clkY = shooterY + R * 0.6f

        // Paints mit Größenbezug
        skyP.shader = LinearGradient(0f, 0f, 0f, host.h,
            intArrayOf(0xFFBFE6FF.toInt(), 0xFFFFE9F2.toInt(), 0xFFFFF6E0.toInt()), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        sunGlowP.shader = RadialGradient(0f, 0f, u * 0.22f,
            intArrayOf(0xCCFFF3B0.toInt(), 0x55FFE07A, 0x00FFE07A), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        hillP.shader = LinearGradient(0f, host.h * 0.7f, 0f, host.h,
            0xFFA8E6B4.toInt(), 0xFF6CC48A.toInt(), Shader.TileMode.CLAMP)
        hill2P.shader = LinearGradient(0f, host.h * 0.6f, 0f, host.h,
            0xFFCFF2C9.toInt(), 0xFF9AD9A6.toInt(), Shader.TileMode.CLAMP)
        ceilP.shader = LinearGradient(0f, top - u * 0.035f, 0f, top,
            0xFF9FDDB0.toInt(), 0xFF5FB585.toInt(), Shader.TileMode.CLAMP)
        dashP.strokeWidth = u * 0.006f
        dashP.pathEffect = DashPathEffect(floatArrayOf(u * 0.018f, u * 0.014f), 0f)

        for (i in 1..6) {
            val col = BCOL[i]
            bubP[i].shader = RadialGradient(-R * 0.35f, -R * 0.4f, R * 1.55f,
                intArrayOf(mix(col, 0xFFFFFFFF.toInt(), 0.7f), col, mix(col, 0xFF6A3E7A.toInt(), 0.28f)),
                floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
            glyP[i].color = mix(col, 0xFF8A3E78.toInt(), 0.38f)
            rimP[i].color = mix(col, 0xFF6A3E7A.toInt(), 0.45f)
            rimP[i].strokeWidth = R * 0.07f
            val g = glyph[i]; g.reset()
            val k = PETALS[i]; val d = R * 0.3f; val pr = if (k <= 4) R * 0.2f else R * 0.16f
            for (j in 0 until k) {
                val a = (2.0 * PI * j / k - PI / 2).toFloat()
                g.addCircle(cos(a) * d, sin(a) * d, pr, Path.Direction.CW)
            }
        }
        hiRect.set(-R * 0.58f, -R * 0.68f, -R * 0.12f, -R * 0.38f)

        sunRays.reset()
        val rIn = u * 0.075f; val rOut = u * 0.16f
        for (j in 0 until 12) {
            val a = (2.0 * PI * j / 12).toFloat(); val da = 0.11f
            sunRays.moveTo(cos(a - da) * rIn, sin(a - da) * rIn)
            sunRays.lineTo(cos(a) * rOut, sin(a) * rOut)
            sunRays.lineTo(cos(a + da) * rIn, sin(a + da) * rIn)
            sunRays.close()
        }
        val W = host.w; val H = host.h
        hill2.reset(); hill2.moveTo(0f, H * 0.78f)
        hill2.quadTo(W * 0.12f, H * 0.6f, W * 0.27f, H * 0.74f)
        hill2.quadTo(W * 0.5f, H * 0.9f, W * 0.73f, H * 0.72f)
        hill2.quadTo(W * 0.88f, H * 0.6f, W, H * 0.76f)
        hill2.lineTo(W, H); hill2.lineTo(0f, H); hill2.close()
        hill1.reset(); hill1.moveTo(0f, H * 0.88f)
        hill1.quadTo(W * 0.15f, H * 0.78f, W * 0.3f, H * 0.9f)
        hill1.quadTo(W * 0.5f, H * 1.0f, W * 0.7f, H * 0.9f)
        hill1.quadTo(W * 0.86f, H * 0.8f, W, H * 0.9f)
        hill1.lineTo(W, H); hill1.lineTo(0f, H); hill1.close()

        leaf.reset()
        leaf.moveTo(0f, 0f)
        leaf.quadTo(R * 0.9f, -R * 1.1f, 0f, -R * 2.2f)
        leaf.quadTo(-R * 0.9f, -R * 1.1f, 0f, 0f)
        leaf.close()

        potPath.reset()
        potPath.moveTo(nxX - R * 1.05f, nxY + R * 0.35f)
        potPath.lineTo(nxX + R * 1.05f, nxY + R * 0.35f)
        potPath.lineTo(nxX + R * 0.75f, nxY + R * 1.35f)
        potPath.lineTo(nxX - R * 0.75f, nxY + R * 1.35f)
        potPath.close()

        wellRect.set(left - u * 0.014f, top - u * 0.01f, right + u * 0.014f, host.h * 0.985f)
        ceilRect.set(left - u * 0.025f, top - u * 0.035f, right + u * 0.025f, top)
        arcRect.set(clkX - R * 1.05f, clkY - R * 1.05f, clkX + R * 1.05f, clkY + R * 1.05f)

        // Deko deterministisch
        val dr = Random(29)
        val sideL = left - u * 0.09f
        for (i in 0 until NDECO) {
            val onLeft = i % 2 == 0
            dX[i] = if (onLeft) u * 0.05f + dr.nextFloat() * (sideL - u * 0.08f)
            else right + u * 0.09f + dr.nextFloat() * (host.w - right - u * 0.14f)
            dY[i] = host.h * (0.6f + dr.nextFloat() * 0.3f)
            dS[i] = u * (0.028f + dr.nextFloat() * 0.03f)
            dC[i] = 1 + dr.nextInt(6)
            dP[i] = dr.nextFloat() * 6.28f
        }
        for (i in 0 until NBUT) {
            val onLeft = i % 2 == 0
            bX[i] = if (onLeft) u * 0.15f + dr.nextFloat() * (left - u * 0.4f) else right + u * 0.15f + dr.nextFloat() * (host.w - right - u * 0.45f)
            bY[i] = host.h * (0.25f + dr.nextFloat() * 0.3f)
            bAX[i] = u * (0.06f + dr.nextFloat() * 0.08f)
            bAY[i] = u * (0.04f + dr.nextFloat() * 0.06f)
            bSp[i] = 0.5f + dr.nextFloat() * 0.6f
            bPh[i] = dr.nextFloat() * 6.28f
            bC[i] = 1 + dr.nextInt(6)
        }
        for (i in 0 until NSPARK) { sX[i] = dr.nextFloat(); sPh[i] = dr.nextFloat(); sSp[i] = 0.03f + dr.nextFloat() * 0.06f }

        // Spielzustand
        grid.fill(0); jig.fill(0f); fxL.fill(0f)
        parity = 0; nColors = 4; streak = 0; danger = 0f
        dead = false; flying = false; aiming = false; aimId = -1; pendingShot = false
        aimA = (PI / 2).toFloat(); aimN = 0; ghostOn = false
        pushInterval = 11.5f; pushTimer = 12f; slide = 0f; loadAnim = 1f; swapAnim = 1f
        for (rr in 0 until 5) fillRow(rr)
        cur = pickColor(); next = pickColor()
    }

    // ---------- Gitter-Hilfen ----------
    private fun off(rr: Int) = ((rr + parity) and 1) == 1
    private fun rowCols(rr: Int) = if (off(rr)) COLS - 1 else COLS
    private fun cellX(rr: Int, cc: Int) = left + R + cc * 2f * R + (if (off(rr)) R else 0f)
    private fun cellY(rr: Int) = top + R + rr * rowH

    private fun addN(out: IntArray, n: Int, rr: Int, cc: Int): Int {
        if (rr < 0 || rr >= MAXR || cc < 0 || cc >= rowCols(rr)) return n
        out[n] = rr * COLS + cc
        return n + 1
    }

    private fun neighbors(rr: Int, cc: Int, out: IntArray): Int {
        var n = addN(out, 0, rr, cc - 1)
        n = addN(out, n, rr, cc + 1)
        val a = if (off(rr)) cc else cc - 1
        n = addN(out, n, rr - 1, a); n = addN(out, n, rr - 1, a + 1)
        n = addN(out, n, rr + 1, a); n = addN(out, n, rr + 1, a + 1)
        return n
    }

    private fun hasNeighbor(rr: Int, cc: Int): Boolean {
        val n = neighbors(rr, cc, nbH)
        for (k in 0 until n) if (grid[nbH[k]] != 0) return true
        return false
    }

    private fun fillRow(rr: Int) {
        val base = rr * COLS
        for (cc in 0 until COLS) grid[base + cc] = 0
        val rnd = host.rnd
        for (cc in 0 until rowCols(rr)) {
            grid[base + cc] = if (cc > 0 && rnd.nextFloat() < 0.45f) grid[base + cc - 1] else 1 + rnd.nextInt(nColors)
        }
    }

    private fun pickColor(): Int {
        cnt.fill(0)
        for (i in 0 until N) if (grid[i] != 0) cnt[grid[i]]++
        var np = 0
        for (c in 1..6) if (cnt[c] > 0) { present[np] = c; np++ }
        return if (np == 0) 1 + host.rnd.nextInt(nColors) else present[host.rnd.nextInt(np)]
    }

    private fun collides(x: Float, y: Float): Boolean {
        val thr = (2f * R * 0.86f).let { it * it }
        val rg = ((y - top - R) / rowH).toInt()
        for (rr in max(0, rg - 1)..min(MAXR - 1, rg + 2)) {
            val yy = cellY(rr); val dy = y - yy
            if (dy * dy > thr) continue
            val base = rr * COLS
            for (cc in 0 until rowCols(rr)) {
                if (grid[base + cc] == 0) continue
                val dx = x - cellX(rr, cc)
                if (dx * dx + dy * dy < thr) return true
            }
        }
        return false
    }

    private fun findSnap(x: Float, y: Float): Int {
        var best = -1; var bestD = Float.MAX_VALUE
        val rg = ((y - top - R) / rowH).roundToInt().coerceIn(0, MAXR - 1)
        for (pass in 0..1) {
            val r0 = if (pass == 0) max(0, rg - 1) else 0
            val r1 = if (pass == 0) min(MAXR - 1, rg + 1) else MAXR - 1
            for (rr in r0..r1) for (cc in 0 until rowCols(rr)) {
                val i = rr * COLS + cc
                if (grid[i] != 0) continue
                if (rr != 0 && !hasNeighbor(rr, cc)) continue
                val dx = x - cellX(rr, cc); val dy = y - cellY(rr)
                val d = dx * dx + dy * dy
                if (d < bestD) { bestD = d; best = i }
            }
            if (best >= 0) return best
        }
        return best
    }

    // ---------- Spiellogik ----------
    override fun update(dt: Float) {
        if (dead) return
        val t = host.time
        nColors = if (t < 35f) 4 else if (t < 75f) 5 else 6
        pushInterval = max(4.8f, 11.5f - t * 0.055f)

        pushTimer -= dt
        if (pushTimer <= 0f) {
            pushRow(); if (dead) return
            pushTimer = pushInterval
        }
        slide = max(0f, slide - dt * rowH * 5f)
        for (i in 0 until N) if (jig[i] > 0f) jig[i] = max(0f, jig[i] - dt * 4f)
        loadAnim = min(1f, loadAnim + dt * 6f)
        swapAnim = min(1f, swapAnim + dt * 7f)

        if (flying) { stepFlying(dt); if (dead) return }
        if (!flying && pendingShot && loadAnim >= 1f) { pendingShot = false; shoot() }

        // Effekte
        for (i in 0 until MAXF) {
            if (fxL[i] <= 0f) continue
            if (fxK[i] == 0) {
                fxVY[i] += u * 3.2f * dt
                fxX[i] += fxVX[i] * dt; fxY[i] += fxVY[i] * dt
                fxRot[i] += dt * 4f
                if (fxY[i] > host.h * 0.96f) {
                    host.burst(fxX[i], fxY[i], BCOL[fxC[i]], 6)
                    fxL[i] = 0f
                }
            } else {
                fxL[i] -= dt * 3.2f
            }
        }

        if (aiming) simulateAim() else ghostOn = false

        var lowest = -1
        for (i in N - 1 downTo 0) if (grid[i] != 0) { lowest = i / COLS; break }
        danger = ((lowest + 1f) / DEAD_ROW).coerceIn(0f, 1f)
    }

    private fun shoot() {
        if (dead) return
        flying = true
        fX = cx; fY = shooterY
        val sp = u * 2.5f
        fVX = cos(aimA) * sp; fVY = -sin(aimA) * sp
        fCol = cur; cur = next; next = pickColor()
        loadAnim = 0f
        host.sfx(0)
    }

    private fun stepFlying(dt: Float) {
        val dist = sqrt(fVX * fVX + fVY * fVY) * dt
        val steps = max(1, ceil(dist / (R * 0.4f)).toInt())
        val sdt = dt / steps
        for (s in 0 until steps) {
            fX += fVX * sdt; fY += fVY * sdt
            if (fX < left + R) { fX = 2f * (left + R) - fX; fVX = abs(fVX) }
            if (fX > right - R) { fX = 2f * (right - R) - fX; fVX = -abs(fVX) }
            if (fY - R <= top || collides(fX, fY)) { land(); return }
        }
    }

    private fun land() {
        flying = false
        val idx = findSnap(fX, fY)
        if (idx < 0) { die(); return }
        grid[idx] = fCol
        jig[idx] = 1f
        val rr = idx / COLS; val cc = idx % COLS
        val n = neighbors(rr, cc, nbH)
        for (k in 0 until n) if (grid[nbH[k]] != 0) jig[nbH[k]] = 0.7f
        host.sfx(1)
        resolve(idx)
    }

    private fun resolve(idx: Int) {
        val col = grid[idx]
        // gleichfarbige Gruppe
        stamp++
        var sp = 0; var gn = 0
        stack[sp++] = idx; mark[idx] = stamp
        while (sp > 0) {
            val i = stack[--sp]
            grp[gn++] = i
            val n = neighbors(i / COLS, i % COLS, nbF)
            for (k in 0 until n) {
                val j = nbF[k]
                if (mark[j] != stamp && grid[j] == col) { mark[j] = stamp; stack[sp++] = j }
            }
        }
        val rr0 = idx / COLS; val px = cellX(rr0, idx % COLS); val py = cellY(rr0)
        if (gn < 3) { streak = 0; checkDeath(); return }

        for (k in 0 until gn) {
            val i = grp[k]; val r = i / COLS; val x = cellX(r, i % COLS); val y = cellY(r)
            grid[i] = 0
            addFx(1, x, y, 0f, 0f, col)
            host.burst(x, y, BCOL[col], 8)
        }
        // freihängende Blasen finden
        stamp++
        sp = 0
        for (cc in 0 until rowCols(0)) if (grid[cc] != 0) { mark[cc] = stamp; stack[sp++] = cc }
        while (sp > 0) {
            val i = stack[--sp]
            val n = neighbors(i / COLS, i % COLS, nbF)
            for (k in 0 until n) {
                val j = nbF[k]
                if (mark[j] != stamp && grid[j] != 0) { mark[j] = stamp; stack[sp++] = j }
            }
        }
        var dropped = 0
        for (i in 0 until N) {
            if (grid[i] != 0 && mark[i] != stamp) {
                val r = i / COLS
                addFx(0, cellX(r, i % COLS), cellY(r), (host.rnd.nextFloat() - 0.5f) * u * 0.5f, -u * (0.2f + host.rnd.nextFloat() * 0.4f), grid[i])
                grid[i] = 0
                dropped++
            }
        }
        streak++
        val mult = 2 + min(streak - 1, 6)
        val pts = ((gn * 10 + dropped * 20 + dropped * dropped * 10) * mult) / 2
        host.addScore(pts)
        host.popup(px, py - R, "+$pts", theme.text)
        if (streak >= 2) host.popup(px, py - R * 3f, "COMBO x${mult / 2}${if (mult % 2 == 1) ".5" else ""}", theme.accent)
        if (dropped > 0) {
            host.sfx(3); host.shake(min(0.5f, 0.1f + dropped * 0.03f))
        } else host.sfx(2)

        var empty = true
        for (i in 0 until N) if (grid[i] != 0) { empty = false; break }
        if (empty) {
            val bonus = 1000 + (host.time * 10f).toInt()
            host.addScore(bonus)
            host.popup(cx, top + u * 0.2f, "GARDEN CLEAR! +$bonus", theme.accent2)
            host.sfx(7); host.shake(0.3f)
            for (rr in 0 until 4) fillRow(rr)
            pushTimer = pushInterval
        }
        run {
            // nächste Blase aktualisieren, falls Farbe nicht mehr vorhanden
            var has = false
            for (i in 0 until N) if (grid[i] == next) { has = true; break }
            if (!has) next = pickColor()
        }
        checkDeath()
    }

    private fun pushRow() {
        for (rr in MAXR - 2 downTo 0) {
            val a = rr * COLS; val b = (rr + 1) * COLS
            for (cc in 0 until COLS) { grid[b + cc] = grid[a + cc]; jig[b + cc] = jig[a + cc] }
        }
        parity = parity xor 1
        for (cc in 0 until COLS) jig[cc] = 0f
        fillRow(0)
        slide = rowH
        host.sfx(4); host.shake(0.15f)
        checkDeath()
    }

    private fun checkDeath() {
        for (i in DEAD_ROW * COLS until N) if (grid[i] != 0) { die(); return }
    }

    private fun die() {
        if (dead) return
        dead = true; aiming = false; flying = false
        host.sfx(6); host.shake(0.8f)
        var bursts = 0
        for (i in (DEAD_ROW - 1) * COLS until N) {
            if (grid[i] != 0 && bursts < 10) {
                val r = i / COLS
                host.burst(cellX(r, i % COLS), cellY(r), BCOL[grid[i]], 12); bursts++
            }
        }
        host.gameOver()
    }

    private fun addFx(kind: Int, x: Float, y: Float, vx: Float, vy: Float, col: Int) {
        for (i in 0 until MAXF) if (fxL[i] <= 0f) {
            fxK[i] = kind; fxX[i] = x; fxY[i] = y; fxVX[i] = vx; fxVY[i] = vy; fxC[i] = col
            fxL[i] = 1f; fxRot[i] = 0f
            return
        }
    }

    private fun simulateAim() {
        var x = cx; var y = shooterY
        var vx = cos(aimA); var vy = -sin(aimA)
        val step = R * 0.35f
        aimN = 0; ghostOn = false
        var k = 0
        while (k < 700) {
            x += vx * step; y += vy * step
            if (x < left + R) { x = 2f * (left + R) - x; vx = abs(vx) }
            if (x > right - R) { x = 2f * (right - R) - x; vx = -abs(vx) }
            if (y - R <= top || collides(x, y)) {
                val idx = findSnap(x, y)
                if (idx >= 0) { val r = idx / COLS; ghostX = cellX(r, idx % COLS); ghostY = cellY(r); ghostOn = true }
                break
            }
            if (k % 4 == 3 && aimN < MAXDOTS && k > 6) { aimPts[aimN * 2] = x; aimPts[aimN * 2 + 1] = y; aimN++ }
            k++
        }
    }

    private fun setAim(x: Float, y: Float) {
        val dy = max(shooterY - y, R * 0.5f)
        aimA = atan2(dy, x - cx).coerceIn(0.13f, (PI - 0.13).toFloat())
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (dead) return
        val dx = x - nxX; val dy = y - nxY
        if (dx * dx + dy * dy < R * R * 2.6f) {
            val tmp = cur; cur = next; next = tmp; swapAnim = 0f
            host.sfx(5)
            return
        }
        aiming = true; aimId = id
        setAim(x, y)
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (dead || !aiming || id != aimId) return
        setAim(x, y)
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (dead || !aiming || id != aimId) return
        setAim(x, y)
        aiming = false; aimId = -1
        if (host.time < 0.4f) return
        if (!flying && loadAnim >= 1f) shoot() else pendingShot = true
    }

    override fun intensity(): Float {
        val tn = (host.time / 120f).coerceIn(0f, 1f)
        return (0.75f * tn + 0.25f * danger).coerceIn(0f, 1f)
    }

    // ---------- Zeichnen ----------
    private fun drawBubble(c: Canvas, x: Float, y: Float, col: Int, s: Float, alpha: Int) {
        if (col <= 0) return
        c.save(); c.translate(x, y)
        if (s != 1f) c.scale(s, s)
        bubP[col].alpha = alpha; c.drawCircle(0f, 0f, R, bubP[col])
        glyP[col].alpha = alpha; c.drawPath(glyph[col], glyP[col])
        centerP.alpha = alpha; c.drawCircle(0f, 0f, R * 0.12f, centerP)
        rimP[col].alpha = alpha * 3 / 4; c.drawCircle(0f, 0f, R * 0.965f, rimP[col])
        hiP.alpha = alpha * 4 / 5; c.drawOval(hiRect, hiP)
        c.restore()
    }

    private fun drawFlower(c: Canvas, x: Float, y: Float, s: Float, col: Int, rot: Float) {
        c.save(); c.translate(x, y); c.rotate(rot)
        p.color = BCOL[col]
        for (j in 0 until 5) {
            val a = (2.0 * PI * j / 5).toFloat()
            c.drawCircle(cos(a) * s * 0.55f, sin(a) * s * 0.55f, s * 0.45f, p)
        }
        p.color = 0xFFFFD45E.toInt(); c.drawCircle(0f, 0f, s * 0.32f, p)
        p.color = 0x88FFFFFF.toInt(); c.drawCircle(-s * 0.08f, -s * 0.1f, s * 0.12f, p)
        c.restore()
    }

    override fun render(c: Canvas) {
        val t = host.time
        val W = host.w; val H = host.h
        c.drawRect(0f, 0f, W, H, skyP)

        // Sonne
        val sunX = u * 0.3f; val sunY = H * 0.26f
        c.save(); c.translate(sunX, sunY)
        c.drawCircle(0f, 0f, u * 0.22f, sunGlowP)
        c.rotate(t * 8f)
        p.color = 0x88FFE58A.toInt(); c.drawPath(sunRays, p)
        c.restore()
        p.color = 0xFFFFE27A.toInt(); c.drawCircle(sunX, sunY, u * 0.07f, p)
        p.color = 0xFFFFF3B8.toInt(); c.drawCircle(sunX - u * 0.015f, sunY - u * 0.015f, u * 0.04f, p)

        // Wolke rechts
        p.color = 0xCCFFFFFF.toInt()
        val clx = W * 0.86f + sin(t * 0.15f) * u * 0.05f; val cly = H * 0.24f
        c.drawCircle(clx, cly, u * 0.05f, p); c.drawCircle(clx + u * 0.06f, cly + u * 0.01f, u * 0.04f, p)
        c.drawCircle(clx - u * 0.06f, cly + u * 0.015f, u * 0.035f, p)
        tmpRect.set(clx - u * 0.1f, cly + u * 0.005f, clx + u * 0.1f, cly + u * 0.05f); c.drawRoundRect(tmpRect, u * 0.025f, u * 0.025f, p)

        c.drawPath(hill2, hill2P)
        c.drawPath(hill1, hillP)

        // Blumen an den Seiten
        stroke.color = 0xFF4FA772.toInt(); stroke.strokeWidth = u * 0.007f
        for (i in 0 until NDECO) {
            val sway = sin(t * 1.3f + dP[i]) * u * 0.012f
            c.drawLine(dX[i], H, dX[i] + sway, dY[i], stroke)
            drawFlower(c, dX[i] + sway, dY[i], dS[i], dC[i], t * 10f + dP[i] * 50f)
        }

        // Schmetterlinge
        for (i in 0 until NBUT) {
            val x = bX[i] + sin(t * bSp[i] + bPh[i]) * bAX[i]
            val y = bY[i] + sin(t * bSp[i] * 1.7f + bPh[i]) * bAY[i]
            val flap = 0.25f + 0.75f * abs(sin(t * 11f + bPh[i]))
            val ws = u * 0.028f
            c.save(); c.translate(x, y); c.rotate(cos(t * bSp[i] + bPh[i]) * 15f)
            p.color = BCOL[bC[i]]
            tmpRect.set(-ws * 1.1f * flap, -ws, 0f, ws * 0.1f); c.drawOval(tmpRect, p)
            tmpRect.set(0f, -ws, ws * 1.1f * flap, ws * 0.1f); c.drawOval(tmpRect, p)
            p.color = mix(BCOL[bC[i]], 0xFFFFFFFF.toInt(), 0.4f)
            tmpRect.set(-ws * 0.8f * flap, 0f, 0f, ws * 0.7f); c.drawOval(tmpRect, p)
            tmpRect.set(0f, 0f, ws * 0.8f * flap, ws * 0.7f); c.drawOval(tmpRect, p)
            p.color = 0xFF5A3D6B.toInt()
            tmpRect.set(-ws * 0.12f, -ws * 0.8f, ws * 0.12f, ws * 0.7f); c.drawOval(tmpRect, p)
            c.restore()
        }

        // Schacht
        p.color = 0x70FFFFFF; c.drawRoundRect(wellRect, u * 0.03f, u * 0.03f, p)
        stroke.color = 0xFF7CC896.toInt(); stroke.strokeWidth = u * 0.01f
        c.drawRoundRect(wellRect, u * 0.03f, u * 0.03f, stroke)
        // Blätter an der Ranke
        p.color = 0xFF6BBF88.toInt()
        var ly = top + u * 0.03f
        while (ly < wellRect.bottom - u * 0.03f) {
            c.save(); c.translate(wellRect.left, ly); c.rotate(-60f + sin(t * 1.5f + ly) * 8f); c.scale(0.45f, 0.45f); c.drawPath(leaf, p); c.restore()
            c.save(); c.translate(wellRect.right, ly + u * 0.035f); c.rotate(60f + sin(t * 1.5f + ly) * 8f); c.scale(0.45f, 0.45f); c.drawPath(leaf, p); c.restore()
            ly += u * 0.075f
        }
        c.drawRoundRect(ceilRect, u * 0.015f, u * 0.015f, ceilP)
        // Knospen am Dachbalken
        var bx = ceilRect.left + u * 0.03f; var bi = 0
        while (bx < ceilRect.right - u * 0.02f) {
            p.color = BCOL[1 + bi % 6]; c.drawCircle(bx, ceilRect.top + u * 0.004f, u * 0.011f, p)
            bx += u * 0.08f; bi++
        }

        // Gitter
        val shakeX = if (pushTimer < 2f && !dead) sin(t * 45f) * R * 0.08f * (1f - pushTimer / 2f) else 0f
        for (rr in 0 until MAXR) {
            val y = cellY(rr) - slide
            val base = rr * COLS
            for (cc in 0 until rowCols(rr)) {
                val col = grid[base + cc]
                if (col == 0) continue
                val j = jig[base + cc]
                val s = 1f + sin(j * 9f) * j * 0.1f
                drawBubble(c, cellX(rr, cc) + shakeX, y + (if (dead) R * 0.2f else 0f), col, s, if (dead) 150 else 255)
            }
        }

        // Grenzlinie
        val dAlpha = if (danger > 0.75f) (150 + 100 * abs(sin(t * 8f))).toInt() else 150
        dashP.color = if (danger > 0.75f) 0xFFFF5C8A.toInt() else 0xFFE58BB5.toInt()
        dashP.alpha = dAlpha
        c.drawLine(left, deadY, right, deadY, dashP)

        // Zielhilfe
        if (aiming && !dead) {
            for (k in 0 until aimN) {
                val a = 230 - k * 200 / max(1, aimN)
                p.color = 0xFFFFFFFF.toInt(); p.alpha = a
                c.drawCircle(aimPts[k * 2], aimPts[k * 2 + 1], R * 0.17f, p)
                p.color = BCOL[cur]; p.alpha = a
                c.drawCircle(aimPts[k * 2], aimPts[k * 2 + 1], R * 0.1f, p)
            }
            p.alpha = 255
            if (ghostOn) {
                stroke.color = BCOL[cur]; stroke.alpha = 200; stroke.strokeWidth = R * 0.12f
                c.drawCircle(ghostX, ghostY - slide, R * 0.9f, stroke)
                stroke.alpha = 255
            }
        }

        if (flying) drawBubble(c, fX, fY, fCol, 1f, 255)

        // Abschussblume
        c.save(); c.translate(cx, shooterY)
        p.color = 0xFF79CC92.toInt()
        for (k in 0 until 5) {
            c.save(); c.rotate(-130f + k * 65f + sin(t * 2f + k) * 3f); c.scale(0.8f, 0.8f); c.drawPath(leaf, p); c.restore()
        }
        p.color = 0xFFFFC2DC.toInt()
        for (k in 0 until 8) {
            val a = (2.0 * PI * k / 8).toFloat() + t * 0.3f
            c.drawCircle(cos(a) * R * 1.1f, sin(a) * R * 1.1f, R * 0.5f, p)
        }
        c.restore()
        // Stängel-Pfeil
        stroke.color = 0xFF3F9C66.toInt(); stroke.strokeWidth = R * 0.28f
        val ax = cos(aimA); val ay = -sin(aimA)
        c.drawLine(cx + ax * R * 1.2f, shooterY + ay * R * 1.2f, cx + ax * R * 2.7f, shooterY + ay * R * 2.7f, stroke)
        p.color = 0xFF3F9C66.toInt(); c.drawCircle(cx + ax * R * 2.85f, shooterY + ay * R * 2.85f, R * 0.25f, p)
        drawBubble(c, cx, shooterY, cur, 0.3f + 0.7f * loadAnim, 255)

        // Nächste Blase im Topf
        p.color = 0xFFF2A98C.toInt(); c.drawPath(potPath, p)
        p.color = 0xFFE08C72.toInt()
        tmpRect.set(nxX - R * 1.15f, nxY + R * 0.25f, nxX + R * 1.15f, nxY + R * 0.6f); c.drawRoundRect(tmpRect, R * 0.15f, R * 0.15f, p)
        drawBubble(c, nxX, nxY - R * 0.2f, next, 0.72f * (0.6f + 0.4f * swapAnim), 255)

        // Blumenuhr: Zeit bis zur nächsten Reihe
        val frac = (pushTimer / pushInterval).coerceIn(0f, 1f)
        p.color = 0xAAFFFFFF.toInt(); c.drawCircle(clkX, clkY, R * 1.05f, p)
        val warn = pushTimer < 2f
        p.color = if (warn) mix(0xFFFF9EC7.toInt(), 0xFFFF4F7E.toInt(), abs(sin(t * 10f))) else 0xFF8FE3C0.toInt()
        c.drawArc(arcRect, -90f, 360f * frac, true, p)
        stroke.color = 0xFF5A3D6B.toInt(); stroke.strokeWidth = R * 0.1f
        c.drawCircle(clkX, clkY, R * 1.05f, stroke)
        p.color = 0xFFFFE27A.toInt(); c.drawCircle(clkX, clkY, R * 0.3f, p)

        // Effekte
        for (i in 0 until MAXF) {
            if (fxL[i] <= 0f) continue
            if (fxK[i] == 0) {
                c.save(); c.translate(fxX[i], fxY[i]); c.rotate(fxRot[i] * 57f)
                drawBubble(c, 0f, 0f, fxC[i], 1f, 230)
                c.restore()
            } else {
                val l = fxL[i]
                stroke.color = BCOL[fxC[i]]; stroke.alpha = (l * 255).toInt(); stroke.strokeWidth = R * 0.18f * l
                c.drawCircle(fxX[i], fxY[i], R * (1f + (1f - l) * 0.9f), stroke)
                stroke.alpha = 255
            }
        }

        // Tau- und Pollenfunkeln
        for (i in 0 until NSPARK) {
            var ph = (t * sSp[i] + sPh[i]) % 1f
            if (ph < 0f) ph += 1f
            val x = sX[i] * W + sin(t * 0.8f + sPh[i] * 9f) * u * 0.02f
            val y = H - ph * H * 0.9f
            val tw = 0.5f + 0.5f * sin(t * 4f + sPh[i] * 20f)
            p.color = 0xFFFFFFFF.toInt(); p.alpha = (tw * 200 * (1f - ph)).toInt().coerceIn(0, 255)
            c.drawCircle(x, y, u * 0.004f * (1f + tw), p)
        }
        p.alpha = 255

        if (dead) {
            p.color = 0x55B8A0B8; c.drawRoundRect(wellRect, u * 0.03f, u * 0.03f, p)
        }
    }
}
