package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Pixel Ocean – Space-Invaders-Prinzip unter Wasser.
 * Ein U-Boot am Meeresgrund feuert Torpedos auf absinkende Formationen aus Quallen, Fischen und Krabben.
 * Korallen dienen als zerstörbare Deckung. Jede Welle ist schneller.
 */
class PixelOcean : MiniGame() {

    override val info = GameInfo(
        20, "pixelocean", "Pixel Ocean", "Space Invaders (1978)",
        "Ziehe das U-Boot nach links und rechts, es feuert von selbst. Tippen feuert sofort.",
        "Drag the submarine left and right, it fires on its own. Tap to fire at once."
    )

    override val theme = Theme(
        0xFF04122A.toInt(), 0xCC0A2A4A.toInt(), 0xFFCFF6FF.toInt(),
        0xFF3BF0D6.toInt(), 0xFFFF7AB6.toInt(),
        Typeface.create("monospace", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 104f, bpmMax = 150f, root = 50, scale = Scales.DORIAN,
        progression = intArrayOf(0, 3, 0, 6, 0, 3, 5, 4),
        leadWave = Wave.TRI, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.HALF, bassStyle = BassStyle.OOMPAH,
        swing = 0.12f, density = 0.5f, leadOctave = 1, echo = 0.42f, vibrato = 0.45f, seed = 2020
    )

    override val sfx = arrayOf(
        SfxDef(Wave.PULSE25, 900f, 280f, 0.12f, 0.16f, noise = 0.25f),                         // 0 Torpedo
        SfxDef(Wave.SINE, 320f, 1300f, 0.09f, 0.26f, arp = intArrayOf(0, 7, 12), crush = 0.3f), // 1 Gegner platzt
        SfxDef(Wave.NOISE, 900f, 70f, 0.6f, 0.36f, crush = 0.6f),                               // 2 U-Boot getroffen
        SfxDef(Wave.TRI, 523f, 523f, 0.55f, 0.28f, arp = intArrayOf(0, 3, 7, 10, 14, 19), vibrato = 0.3f), // 3 Welle geschafft
        SfxDef(Wave.SINE, 1200f, 2400f, 0.05f, 0.14f),                                         // 4 Blase platzt
        SfxDef(Wave.TRI, 440f, 440f, 0.45f, 0.3f, arp = intArrayOf(0, 5, 7, 12, 17, 24)),      // 5 Manta erwischt
        SfxDef(Wave.TRI, 420f, 55f, 1.1f, 0.34f, vibrato = 0.6f, crush = 0.3f),                 // 6 Spielende
        SfxDef(Wave.NOISE, 400f, 120f, 0.12f, 0.14f, crush = 0.4f)                              // 7 Koralle bröckelt
    )

    // ---------------------------------------------------------------- Konstanten
    private val COLS = 10
    private val ROWS = 5
    private val N = COLS * ROWS
    private val MAXT = 4
    private val MAXB = 16
    private val MAXD = 40
    private val MAXTR = 48
    private val NBUNK = 4
    private val CW = 12
    private val CH = 7
    private val CELLS = CW * CH

    // ---------------------------------------------------------------- Sprites
    private val jellyA = arrayOf("..XXXX..", ".XhhXXX.", "XXXXXXXX", "XoXXXXoX", "XXXXXXXX", ".X.X.X.X", "X.X.X.X.")
    private val jellyB = arrayOf("........", "..XXXX..", ".XhhXXX.", "XoXXXXoX", "XXXXXXXX", "X..XX..X", ".X.XX.X.")
    private val fishA = arrayOf("...XXX.X", ".XXXXXXX", "XoXXhXXX", "XXXXXXX.", ".XXXXXXX", "...XXX.X")
    private val fishB = arrayOf("...XXX..", ".XXXXX.X", "XoXXhXXX", "XXXXXXXX", ".XXXXX.X", "...XXX..")
    private val crabA = arrayOf("XX....XX", "X.o..o.X", ".XXXXXX.", "XXhXXXXX", ".XXXXXX.", "X.X..X.X")
    private val crabB = arrayOf("XX....XX", "X.o..o.X", ".XXXXXX.", "XXhXXXXX", ".XXXXXX.", ".X.XX.X.")
    private val subS = arrayOf(".....XXX.....", ".....XhX.....", ".XXXXXXXXXXX.", "XXhXXXXXXXXXX", "XXoXXoXXoXXXX", ".XXXXXXXXXXX.")
    private val mantaS = arrayOf("......XX......", "...XXXXXXXX...", "XXXXoXXXXoXXXX", ".XXXXhhXXXXXX.", "......XX......", "......X.......")
    private val coralMask = arrayOf("..XXXXXXXX..", ".XXXXXXXXXX.", "XXXXXXXXXXXX", "XXXXXXXXXXXX", "XXXXXXXXXXXX", "XXXX....XXXX", "XXX......XXX")

    // Sprite-Index: 0/1 Qualle, 2/3 Fisch, 4/5 Krabbe, 6 U-Boot, 7 Manta. Je 3 Ebenen: X, h, o
    private val spPaths = Array(8) { Array(3) { Path() } }
    private val spCol = arrayOf(
        intArrayOf(0xFFC77DFF.toInt(), 0xFFF4D8FF.toInt(), 0xFF2A0A40.toInt()),
        intArrayOf(0xFFC77DFF.toInt(), 0xFFF4D8FF.toInt(), 0xFF2A0A40.toInt()),
        intArrayOf(0xFFFFC23B.toInt(), 0xFFFFF4C8.toInt(), 0xFF1A1205.toInt()),
        intArrayOf(0xFFFFC23B.toInt(), 0xFFFFF4C8.toInt(), 0xFF1A1205.toInt()),
        intArrayOf(0xFFFF5A4E.toInt(), 0xFFFFB3A0.toInt(), 0xFF1A0505.toInt()),
        intArrayOf(0xFFFF5A4E.toInt(), 0xFFFFB3A0.toInt(), 0xFF1A0505.toInt()),
        intArrayOf(0xFF2EE6C8.toInt(), 0xFFE8FFFB.toInt(), 0xFFFFF59A.toInt()),
        intArrayOf(0xFF5AB0FF.toInt(), 0xFFD6ECFF.toInt(), 0xFFFFFFFF.toInt())
    )
    private val typeColor = intArrayOf(0xFFC77DFF.toInt(), 0xFFFFC23B.toInt(), 0xFFFF5A4E.toInt())
    private var builtU = -1f

    // ---------------------------------------------------------------- Zeichnen
    private val paint = Paint().apply { isAntiAlias = false }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create("monospace", Typeface.BOLD)
    }
    private val rayPath = Path()
    private val bandCol = IntArray(14)
    private val sandX = FloatArray(60)
    private val sandY = FloatArray(60)
    private val weedX = FloatArray(7)
    private val weedH = IntArray(7)

    // ---------------------------------------------------------------- Zustand
    private var u = 1f
    private var ps = 1f
    private var left = 0f
    private var right = 0f

    private var subX = 0f
    private var subY = 0f
    private var targetX = 0f
    private var grabX = 0f
    private var grabSub = 0f
    private var lives = 3
    private var invul = 0f
    private var fireCd = 0f
    private var over = false

    private val alive = BooleanArray(N)
    private var aliveCount = 0
    private var fx = 0f
    private var fy = 0f
    private var sx = 0f
    private var sy = 0f
    private var dir = 1
    private var dropLeft = 0f
    private var animT = 0f
    private var frame = 0
    private var wave = 1
    private var waveTimer = 0f
    private var bannerT = 0f
    private var waveLabel = "WAVE 1"
    private var shootT = 0f

    private val tx = FloatArray(MAXT); private val ty = FloatArray(MAXT); private val ton = BooleanArray(MAXT)
    private val bx = FloatArray(MAXB); private val by = FloatArray(MAXB); private val bph = FloatArray(MAXB); private val bon = BooleanArray(MAXB)
    private var bubbleR = 0f
    private val dx = FloatArray(MAXD); private val dy = FloatArray(MAXD); private val ds = FloatArray(MAXD); private val dv = FloatArray(MAXD)
    private val trX = FloatArray(MAXTR); private val trY = FloatArray(MAXTR); private val trL = FloatArray(MAXTR)
    private var trIdx = 0
    private var trT = 0f

    private val cell = BooleanArray(NBUNK * CELLS)
    private val cellCol = IntArray(NBUNK * CELLS)
    private val bunkX = FloatArray(NBUNK)
    private var bunkY = 0f
    private var cs = 0f

    private var mOn = false
    private var mx = 0f
    private var mDir = 1
    private var mTimer = 0f
    private var my = 0f

    // ---------------------------------------------------------------- Aufbau
    private fun buildSprite(rows: Array<String>, size: Float, out: Array<Path>) {
        for (p in out) p.reset()
        val cols = rows[0].length
        val x0 = -cols * size / 2f
        val y0 = -rows.size * size / 2f
        for (r in rows.indices) for (cIdx in 0 until cols) {
            val layer = when (rows[r][cIdx]) { 'X' -> 0; 'h' -> 1; 'o' -> 2; else -> -1 }
            if (layer >= 0) {
                val l = x0 + cIdx * size
                val t = y0 + r * size
                out[layer].addRect(l, t, l + size * 1.02f, t + size * 1.02f, Path.Direction.CW)
            }
        }
    }

    private fun buildAll() {
        if (builtU == u) return
        builtU = u
        buildSprite(jellyA, ps, spPaths[0]); buildSprite(jellyB, ps, spPaths[1])
        buildSprite(fishA, ps, spPaths[2]); buildSprite(fishB, ps, spPaths[3])
        buildSprite(crabA, ps, spPaths[4]); buildSprite(crabB, ps, spPaths[5])
        buildSprite(subS, u * 0.012f, spPaths[6])
        buildSprite(mantaS, ps * 1.25f, spPaths[7])
    }

    private fun lerpColor(a: Int, b: Int, t: Float): Int {
        val r = (Color.red(a) + (Color.red(b) - Color.red(a)) * t).toInt()
        val g = (Color.green(a) + (Color.green(b) - Color.green(a)) * t).toInt()
        val bl = (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * t).toInt()
        return Color.rgb(r, g, bl)
    }

    override fun reset() {
        u = host.u
        ps = u * 0.011f
        val oldRight = host.w * 0.915f - u * 0.02f
        val fieldW = oldRight - u * 0.07f
        left = (host.w - fieldW) / 2f
        right = host.w - left
        buildAll()
        textPaint.textSize = u * 0.075f
        for (i in bandCol.indices) bandCol[i] = lerpColor(0xFF0E4A82.toInt(), 0xFF020816.toInt(), i / (bandCol.size - 1f))
        for (i in 0 until 60) { sandX[i] = host.rnd.nextFloat() * host.w; sandY[i] = host.h * (0.945f + host.rnd.nextFloat() * 0.05f) }
        for (i in 0 until 7) { weedX[i] = host.w * (0.03f + i * 0.145f) + host.rnd.nextFloat() * u * 0.05f; weedH[i] = 6 + host.rnd.nextInt(6) }
        for (i in 0 until MAXD) {
            dx[i] = host.rnd.nextFloat() * host.w; dy[i] = host.rnd.nextFloat() * host.h
            ds[i] = u * (0.005f + host.rnd.nextFloat() * 0.01f); dv[i] = u * (0.04f + host.rnd.nextFloat() * 0.08f)
        }
        for (i in 0 until MAXTR) trL[i] = 0f
        subY = host.h * 0.875f
        subX = host.w * 0.5f; targetX = subX
        lives = 3; invul = 0f; fireCd = 1.2f; over = false
        wave = 1
        bubbleR = u * 0.016f
        mOn = false; mTimer = 14f
        sx = u * 0.125f; sy = u * 0.082f
        cs = u * 0.016f
        bunkY = host.h * 0.69f
        spawnWave()
    }

    private fun spawnWave() {
        for (i in 0 until N) alive[i] = true
        aliveCount = N
        fx = left + u * 0.06f
        fy = host.h * 0.2f + min(wave - 1, 5) * u * 0.022f
        dir = 1; dropLeft = 0f; animT = 0f; frame = 0
        for (i in 0 until MAXT) ton[i] = false
        for (i in 0 until MAXB) bon[i] = false
        shootT = 2.0f
        waveTimer = 0f
        bannerT = 1.6f
        waveLabel = "WAVE $wave"
        // Korallen
        val span = right - left
        for (b in 0 until NBUNK) {
            bunkX[b] = left + span * (b + 0.5f) / NBUNK - CW * cs / 2f
            for (r in 0 until CH) for (c2 in 0 until CW) {
                val k = b * CELLS + r * CW + c2
                cell[k] = coralMask[r][c2] == 'X'
                val pick = host.rnd.nextInt(10)
                cellCol[k] = when {
                    pick < 4 -> 0xFFFF6FA8.toInt()
                    pick < 7 -> 0xFFFF9E5E.toInt()
                    pick < 9 -> 0xFFD06BFF.toInt()
                    else -> 0xFFFFD1E6.toInt()
                }
            }
        }
    }

    // ---------------------------------------------------------------- Hilfen
    private fun ex(i: Int) = fx + (i % COLS) * sx
    private fun ey(i: Int) = fy + (i / COLS) * sy
    private fun typeOf(i: Int) = when (i / COLS) { 0 -> 0; 1, 2 -> 1; else -> 2 }
    private fun halfH(t: Int) = when (t) { 0 -> ps * 3.5f; else -> ps * 3f }
    private val halfW get() = ps * 4f

    private fun points(t: Int): Int = (when (t) { 0 -> 30; 1 -> 20; else -> 10 }) * (1 + (wave - 1) / 2)

    /** Zerstört Korallenzelle an Punkt (x,y); radius in Zellen. Liefert true bei Treffer. */
    private fun hitCoral(x: Float, y: Float, radius: Int): Boolean {
        if (y < bunkY || y >= bunkY + CH * cs) return false
        val r = ((y - bunkY) / cs).toInt()
        for (b in 0 until NBUNK) {
            val lx = x - bunkX[b]
            if (lx < 0f || lx >= CW * cs) continue
            val c2 = (lx / cs).toInt()
            val k = b * CELLS + r * CW + c2
            if (!cell[k]) return false
            for (rr in max(0, r - radius)..min(CH - 1, r + radius)) for (cc in max(0, c2 - radius)..min(CW - 1, c2 + radius)) {
                val kk = b * CELLS + rr * CW + cc
                if (abs(rr - r) + abs(cc - c2) <= radius && (rr == r && cc == c2 || host.rnd.nextFloat() < 0.7f)) cell[kk] = false
            }
            return true
        }
        return false
    }

    private fun clearCoralRect(l: Float, t: Float, r: Float, b: Float) {
        if (b < bunkY || t > bunkY + CH * cs) return
        val r0 = max(0, ((t - bunkY) / cs).toInt()); val r1 = min(CH - 1, ((b - bunkY) / cs).toInt())
        for (bk in 0 until NBUNK) {
            val c0 = ((l - bunkX[bk]) / cs).toInt(); val c1 = ((r - bunkX[bk]) / cs).toInt()
            if (r - bunkX[bk] < 0f || c0 >= CW) continue
            for (rr in r0..r1) for (cc in max(0, c0)..min(CW - 1, c1)) cell[bk * CELLS + rr * CW + cc] = false
        }
    }

    private fun fire() {
        for (i in 0 until MAXT) if (!ton[i]) {
            ton[i] = true; tx[i] = subX; ty[i] = subY - u * 0.045f
            fireCd = max(0.3f, 0.46f - (wave - 1) * 0.02f)
            host.sfx(0)
            return
        }
    }

    private fun die(x: Float, y: Float) {
        over = true
        host.burst(x, y, 0xFF2EE6C8.toInt(), 48)
        host.burst(x, y, Color.WHITE, 24)
        host.shake(1f)
        host.sfx(6)
        host.gameOver()
    }

    // ---------------------------------------------------------------- Update
    override fun update(dt: Float) {
        if (over) return
        val t = host.time

        // Deko-Blasen
        for (i in 0 until MAXD) {
            dy[i] -= dv[i] * dt
            if (dy[i] < host.h * 0.05f) { dy[i] = host.h * 1.02f; dx[i] = host.rnd.nextFloat() * host.w }
        }
        for (i in 0 until MAXTR) if (trL[i] > 0f) { trL[i] -= dt; trY[i] -= u * 0.05f * dt }

        // U-Boot
        val maxV = u * 2.4f * dt
        val d = (targetX - subX).coerceIn(-maxV, maxV)
        subX = (subX + d).coerceIn(left + u * 0.02f, right - u * 0.02f)
        if (invul > 0f) invul -= dt
        fireCd -= dt
        if (fireCd <= 0f && waveTimer <= 0f) fire()
        if (bannerT > 0f) bannerT -= dt

        // Torpedos
        trT -= dt
        val spawnTrail = trT <= 0f
        if (spawnTrail) trT = 0.035f
        for (i in 0 until MAXT) if (ton[i]) {
            ty[i] -= u * 1.35f * dt
            if (spawnTrail) {
                trX[trIdx] = tx[i] + (host.rnd.nextFloat() - 0.5f) * u * 0.012f; trY[trIdx] = ty[i] + u * 0.03f; trL[trIdx] = 0.45f
                trIdx = (trIdx + 1) % MAXTR
            }
            if (ty[i] < host.h * 0.11f) { ton[i] = false; continue }
            if (hitCoral(tx[i], ty[i], 1)) { ton[i] = false; host.sfx(7); host.burst(tx[i], ty[i], theme.accent2, 6); continue }
            // Blasen abschießen
            var hit = false
            for (j in 0 until MAXB) if (bon[j] && abs(bx[j] - tx[i]) < bubbleR * 1.4f && abs(by[j] - ty[i]) < bubbleR * 1.6f) {
                bon[j] = false; ton[i] = false; hit = true
                host.addScore(5); host.sfx(4); host.burst(bx[j], by[j], 0xFFBFF6FF.toInt(), 8)
                break
            }
            if (hit) continue
            // Manta
            if (mOn && abs(mx - tx[i]) < ps * 8.5f && abs(my - ty[i]) < ps * 4.5f) {
                ton[i] = false; mOn = false
                val v = when (host.rnd.nextInt(4)) { 0 -> 50; 1 -> 100; 2 -> 150; else -> 300 } * (1 + (wave - 1) / 2)
                host.addScore(v); host.sfx(5); host.shake(0.3f)
                host.burst(mx, my, 0xFF5AB0FF.toInt(), 36)
                host.popup(mx, my, "+$v", 0xFF5AB0FF.toInt())
                continue
            }
            // Formation
            if (waveTimer <= 0f) for (e in 0 until N) if (alive[e]) {
                val tp = typeOf(e)
                if (abs(ex(e) - tx[i]) < halfW && abs(ey(e) - ty[i]) < halfH(tp) + u * 0.01f) {
                    alive[e] = false; aliveCount--; ton[i] = false
                    val p = points(tp)
                    host.addScore(p); host.sfx(1)
                    host.burst(ex(e), ey(e), typeColor[tp], 18)
                    host.popup(ex(e), ey(e), "+$p", typeColor[tp])
                    break
                }
            }
        }

        // Welle beendet?
        if (waveTimer > 0f) {
            waveTimer -= dt
            if (waveTimer <= 0f) { wave++; spawnWave() }
        } else if (aliveCount <= 0) {
            val bonus = 100 * wave
            host.addScore(bonus); host.sfx(3)
            host.popup(host.w * 0.5f, host.h * 0.45f, "WAVE CLEAR +$bonus", theme.accent)
            waveTimer = 1.4f
            for (j in 0 until MAXB) bon[j] = false
        } else {
            updateFormation(dt)
            if (over) return
        }

        // Manta
        mTimer -= dt
        if (!mOn && mTimer <= 0f && waveTimer <= 0f) {
            mOn = true; mDir = if (host.rnd.nextBoolean()) 1 else -1
            mx = if (mDir > 0) -u * 0.1f else host.w + u * 0.1f
            my = host.h * 0.155f
            mTimer = 14f + host.rnd.nextFloat() * 10f
        }
        if (mOn) {
            mx += mDir * u * 0.38f * dt
            my = host.h * 0.155f + sin(t * 3f) * u * 0.008f
            if (mx < -u * 0.15f || mx > host.w + u * 0.15f) mOn = false
        }

        // Feindliche Blasen
        val bv = u * (0.30f + min(wave - 1, 8) * 0.03f)
        for (j in 0 until MAXB) if (bon[j]) {
            by[j] += bv * dt
            bph[j] += dt * 5f
            bx[j] += sin(bph[j]) * u * 0.08f * dt
            if (by[j] > host.h * 0.95f) { bon[j] = false; host.burst(bx[j], host.h * 0.94f, 0xFFBFF6FF.toInt(), 4); continue }
            if (hitCoral(bx[j], by[j] + bubbleR, 1)) { bon[j] = false; host.sfx(7); host.burst(bx[j], by[j], theme.accent2, 6); continue }
            if (invul <= 0f && abs(bx[j] - subX) < u * 0.075f && abs(by[j] - subY) < u * 0.03f + bubbleR) {
                bon[j] = false
                lives--
                host.shake(0.7f); host.sfx(2)
                host.burst(subX, subY, 0xFF2EE6C8.toInt(), 30)
                if (lives <= 0) { die(subX, subY); return }
                invul = 1.8f
                for (k in 0 until MAXB) bon[k] = false
                shootT = max(shootT, 1.2f)
                break
            }
        }
    }

    private fun updateFormation(dt: Float) {
        val killed = 1f - aliveCount / N.toFloat()
        val speedMul = 1f + 3f * killed * killed + (if (aliveCount == 1) 1.5f else 0f)
        val sp = u * (0.11f + min(wave - 1, 10) * 0.022f) * speedMul

        // Grenzen der lebenden Spalten
        var minC = COLS; var maxC = -1; var maxR = -1
        for (e in 0 until N) if (alive[e]) {
            val c2 = e % COLS; val r = e / COLS
            if (c2 < minC) minC = c2
            if (c2 > maxC) maxC = c2
            if (r > maxR) maxR = r
        }
        if (dropLeft > 0f) {
            val step = min(dropLeft, u * 0.35f * dt)
            fy += step; dropLeft -= step
        } else {
            fx += dir * sp * dt
            val lx = fx + minC * sx - halfW
            val rx = fx + maxC * sx + halfW
            if (dir > 0 && rx > right) { fx -= rx - right; dir = -1; dropLeft = sy * 0.45f }
            else if (dir < 0 && lx < left) { fx += left - lx; dir = 1; dropLeft = sy * 0.45f }
        }
        animT += dt * speedMul
        if (animT > 0.45f) { animT = 0f; frame = 1 - frame }

        // Korallen zerdrücken, Boden erreicht?
        val bottom = fy + maxR * sy + ps * 3.5f
        if (bottom > bunkY) {
            for (e in 0 until N) if (alive[e]) {
                val x = ex(e); val y = ey(e)
                clearCoralRect(x - halfW, y - ps * 3.5f, x + halfW, y + ps * 3.5f)
            }
        }
        if (bottom > subY - u * 0.035f) {
            host.popup(host.w * 0.5f, host.h * 0.5f, "OVERRUN!", theme.accent2)
            die(subX, subY)
            return
        }

        // Schießen
        shootT -= dt
        if (shootT <= 0f) {
            shootT = max(0.28f, 1.25f - (wave - 1) * 0.1f - killed * 0.45f) * (0.7f + host.rnd.nextFloat() * 0.6f)
            for (tries in 0 until 10) {
                val c2 = host.rnd.nextInt(COLS)
                var shooter = -1
                for (r in ROWS - 1 downTo 0) if (alive[r * COLS + c2]) { shooter = r * COLS + c2; break }
                if (shooter >= 0) {
                    for (j in 0 until MAXB) if (!bon[j]) {
                        bon[j] = true; bx[j] = ex(shooter); by[j] = ey(shooter) + ps * 4f; bph[j] = host.rnd.nextFloat() * 6f
                        break
                    }
                    break
                }
            }
        }
    }

    // ---------------------------------------------------------------- Render
    private fun drawSprite(c: Canvas, idx: Int, x: Float, y: Float, mirror: Boolean, alpha: Int) {
        c.save()
        c.translate(x, y)
        if (mirror) c.scale(-1f, 1f)
        val cols = spCol[idx]
        for (l in 0 until 3) {
            paint.color = cols[l]
            paint.alpha = alpha
            c.drawPath(spPaths[idx][l], paint)
        }
        c.restore()
    }

    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val t = host.time
        // Hintergrund: gepixelte Farbbänder
        val bh = h / bandCol.size
        for (i in bandCol.indices) {
            paint.color = bandCol[i]
            c.drawRect(0f, i * bh, w, (i + 1) * bh + 1f, paint)
        }
        // Lichtstrahlen
        for (i in 0 until 5) {
            val x0 = w * (0.08f + i * 0.2f) + sin(t * 0.3f + i * 1.7f) * u * 0.06f
            val wd = u * (0.05f + (i % 3) * 0.025f)
            val lean = u * 0.35f
            rayPath.reset()
            rayPath.moveTo(x0, 0f)
            rayPath.lineTo(x0 + wd, 0f)
            rayPath.lineTo(x0 + wd * 3f + lean, h * 0.95f)
            rayPath.lineTo(x0 + lean, h * 0.95f)
            rayPath.close()
            paint.color = 0xFFBFF6FF.toInt()
            paint.alpha = (14 + 10 * sin(t * 0.8f + i * 2.1f)).toInt().coerceIn(2, 40)
            c.drawPath(rayPath, paint)
        }
        // Deko-Blasen
        paint.color = 0x55BFF6FF
        for (i in 0 until MAXD) {
            val s = ds[i]; val x = dx[i] + sin(t * 1.3f + i) * u * 0.01f
            c.drawRect(x - s, dy[i] - s, x + s, dy[i] + s, paint)
        }
        // Seegras
        val wp = u * 0.014f
        for (i in 0 until 7) {
            paint.color = if (i % 2 == 0) 0xFF1E7A4E.toInt() else 0xFF2FA36A.toInt()
            for (s in 0 until weedH[i]) {
                val ox = sin(t * 1.4f + i + s * 0.45f) * s * wp * 0.25f
                val x = weedX[i] + ox
                val y = h * 0.95f - (s + 1) * wp
                c.drawRect(x, y, x + wp, y + wp, paint)
            }
        }
        // Sand
        paint.color = 0xFF2C2A4A.toInt()
        c.drawRect(0f, h * 0.945f, w, h, paint)
        paint.color = 0xFF4A3F66.toInt()
        for (i in 0 until 60) c.drawRect(sandX[i], sandY[i], sandX[i] + wp * 0.6f, sandY[i] + wp * 0.6f, paint)

        // Korallen
        for (b in 0 until NBUNK) for (r in 0 until CH) for (c2 in 0 until CW) {
            val k = b * CELLS + r * CW + c2
            if (!cell[k]) continue
            paint.color = cellCol[k]
            val l = bunkX[b] + c2 * cs; val tp = bunkY + r * cs
            c.drawRect(l, tp, l + cs + 0.5f, tp + cs + 0.5f, paint)
        }

        // Torpedo-Spur
        paint.color = 0xFFBFF6FF.toInt()
        for (i in 0 until MAXTR) if (trL[i] > 0f) {
            paint.alpha = (trL[i] / 0.45f * 160f).toInt()
            val s = u * 0.005f
            c.drawRect(trX[i] - s, trY[i] - s, trX[i] + s, trY[i] + s, paint)
        }
        // Torpedos
        for (i in 0 until MAXT) if (ton[i]) {
            val tw = u * 0.008f
            paint.color = 0xFFDDE7EE.toInt()
            c.drawRect(tx[i] - tw, ty[i] - u * 0.02f, tx[i] + tw, ty[i] + u * 0.025f, paint)
            paint.color = 0xFFFFE04A.toInt()
            c.drawRect(tx[i] - tw, ty[i] - u * 0.03f, tx[i] + tw, ty[i] - u * 0.018f, paint)
        }

        // Formation
        if (waveTimer <= 0f) {
            val mirrorFish = dir > 0
            for (e in 0 until N) if (alive[e]) {
                val tp = typeOf(e)
                val base = tp * 2 + frame
                val bob = sin(t * 3f + (e % COLS) * 0.6f) * ps * 0.5f
                drawSprite(c, base, ex(e), ey(e) + bob, tp == 1 && mirrorFish, 255)
            }
        }
        // Manta
        if (mOn) drawSprite(c, 7, mx, my, mDir < 0, 255)

        // Feindliche Blasen (pixelige Ringe)
        val r = bubbleR
        for (j in 0 until MAXB) if (bon[j]) {
            val x = bx[j]; val y = by[j]
            paint.color = 0xFFBFF6FF.toInt()
            c.drawRect(x - r * 0.5f, y - r, x + r * 0.5f, y - r * 0.5f, paint)
            c.drawRect(x - r * 0.5f, y + r * 0.5f, x + r * 0.5f, y + r, paint)
            c.drawRect(x - r, y - r * 0.5f, x - r * 0.5f, y + r * 0.5f, paint)
            c.drawRect(x + r * 0.5f, y - r * 0.5f, x + r, y + r * 0.5f, paint)
            paint.color = 0x664FD8FF
            c.drawRect(x - r * 0.5f, y - r * 0.5f, x + r * 0.5f, y + r * 0.5f, paint)
            paint.color = Color.WHITE
            c.drawRect(x - r * 0.45f, y - r * 0.45f, x - r * 0.1f, y - r * 0.1f, paint)
        }

        // U-Boot
        val blink = invul > 0f && ((invul * 10f).toInt() % 2 == 0)
        if (!over) {
            val bobY = subY + sin(t * 2.5f) * u * 0.004f
            drawSprite(c, 6, subX, bobY, false, if (blink) 90 else 255)
            // Propeller
            paint.color = 0xFFFFE04A.toInt()
            val pr = if (((t * 14f).toInt() % 2) == 0) u * 0.014f else u * 0.006f
            c.drawRect(subX + u * 0.08f, bobY - pr, subX + u * 0.09f, bobY + pr, paint)
        }

        // Leben
        for (i in 0 until lives) {
            val x = u * 0.06f + i * u * 0.075f
            c.save(); c.translate(x, h * 0.972f); c.scale(0.4f, 0.4f)
            paint.color = 0xFF2EE6C8.toInt()
            c.drawPath(spPaths[6][0], paint)
            c.restore()
        }

        // Wellen-Banner
        if (bannerT > 0f) {
            val a = (min(1f, bannerT / 0.4f) * 255f).toInt()
            textPaint.color = theme.accent
            textPaint.alpha = a
            c.drawText(waveLabel, w * 0.5f, h * 0.5f, textPaint)
        }
    }

    // ---------------------------------------------------------------- Touch
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (over) return
        grabX = x; grabSub = subX; targetX = subX
        if (fireCd < 0.2f && waveTimer <= 0f) fire()
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (over) return
        targetX = (grabSub + (x - grabX) * 1.25f).coerceIn(left + u * 0.02f, right - u * 0.02f)
    }

    override fun intensity(): Float {
        val killed = 1f - aliveCount / N.toFloat()
        return ((wave - 1) * 0.16f + killed * 0.35f).coerceIn(0f, 1f)
    }
}
