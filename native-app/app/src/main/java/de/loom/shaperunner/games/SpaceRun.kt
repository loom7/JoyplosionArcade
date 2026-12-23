package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Space Run – Endlos-Flug durch ein Asteroidenfeld im Vektorgrafik-Look der späten 70er.
 * Das Schiff schießt automatisch nach rechts; Ziehen nach oben/unten steuert.
 * Große Brocken zerfallen in mittlere, mittlere in kleine. Kollision = Ende.
 */
class SpaceRun : MiniGame() {
    override val info = GameInfo(8, "spacerun", "Space Run", "Asteroids (1979)",
        "Ziehe nach oben oder unten zum Steuern – dein Schiff schießt von selbst.",
        "Drag up or down to steer – your ship fires on its own.")

    override val theme = Theme(0xFF05030F.toInt(), 0xCC120A2A.toInt(), 0xFFE8F6FF.toInt(),
        0xFF3CF2FF.toInt(), 0xFFFF3CA8.toInt(), Typeface.create("monospace", Typeface.BOLD))

    override val song = Song(bpm = 132f, bpmMax = 178f, root = 45, scale = Scales.MINOR,
        progression = intArrayOf(0, 5, 6, 0, 0, 5, 3, 4),
        leadWave = Wave.SAW, bassWave = Wave.TRI, arpWave = Wave.PULSE25,
        drums = Drums.ROCK, bassStyle = BassStyle.ROOT8, swing = 0f, density = 0.62f,
        leadOctave = 1, echo = 0.22f, vibrato = 0.25f, seed = 23)

    override val sfx = arrayOf(
        SfxDef(Wave.PULSE12, 1500f, 600f, 0.06f, 0.10f),                                    // 0 Schuss
        SfxDef(Wave.NOISE, 900f, 80f, 0.45f, 0.32f, noise = 1f, crush = 0.5f),               // 1 großer Brocken platzt
        SfxDef(Wave.NOISE, 2200f, 300f, 0.18f, 0.24f, noise = 0.8f, crush = 0.4f),           // 2 kleiner Brocken
        SfxDef(Wave.PULSE25, 660f, 660f, 0.30f, 0.26f, arp = intArrayOf(0, 4, 7, 12, 16)),   // 3 Power-up
        SfxDef(Wave.SAW, 420f, 40f, 1.0f, 0.35f, noise = 0.6f, crush = 0.6f),                // 4 Schiff zerstört
        SfxDef(Wave.PULSE50, 220f, 880f, 0.35f, 0.18f, vibrato = 0.3f),                  // 5 Warp-Stufe
        SfxDef(Wave.TRI, 300f, 220f, 0.05f, 0.14f)                                           // 6 Treffer ohne Zerfall
    )

    // ---- Konstanten ----
    private val MAX_A = 48
    private val NV = 10
    private val MAX_B = 40
    private val MAX_S = 110

    // ---- Paints / Paths ----
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val star = Paint().apply { strokeCap = Paint.Cap.ROUND }
    private val neb = Paint(Paint.ANTI_ALIAS_FLAG)
    private val scan = Paint()
    private val path = Path()
    private val shipPath = Path()
    private val flamePath = Path()

    // ---- Schiff ----
    private var shipX = 0f; private var shipY = 0f; private var targetY = 0f
    private var touchId = -1; private var touchY0 = 0f; private var shipY0 = 0f
    private var fireT = 0f; private var shotCount = 0
    private var triple = 0f
    private var tilt = 0f
    private var dead = false
    private var grace = 0f

    // ---- Welt ----
    private var scroll = 0f
    private var spawnT = 0f
    private var crystalT = 0f
    private var survT = 0f
    private var stage = 0
    private var bandTop = 0f; private var bandBot = 0f

    // ---- Asteroiden ----
    private val aOn = BooleanArray(MAX_A)
    private val aX = FloatArray(MAX_A); private val aY = FloatArray(MAX_A)
    private val aVx = FloatArray(MAX_A); private val aVy = FloatArray(MAX_A)
    private val aR = FloatArray(MAX_A); private val aSize = IntArray(MAX_A); private val aHp = IntArray(MAX_A)
    private val aRot = FloatArray(MAX_A); private val aSpin = FloatArray(MAX_A); private val aFlash = FloatArray(MAX_A)
    private val aShape = FloatArray(MAX_A * NV)
    private val vCos = FloatArray(NV); private val vSin = FloatArray(NV)

    // ---- Kristall (Power-up) ----
    private var cOn = false; private var cX = 0f; private var cY = 0f; private var cPh = 0f

    // ---- Schüsse ----
    private val bOn = BooleanArray(MAX_B)
    private val bX = FloatArray(MAX_B); private val bY = FloatArray(MAX_B); private val bVy = FloatArray(MAX_B)

    // ---- Sterne ----
    private val sX = FloatArray(MAX_S); private val sY = FloatArray(MAX_S); private val sD = FloatArray(MAX_S)

    // ---- Nebel ----
    private val nebShader = arrayOfNulls<RadialGradient>(3)
    private val nebX = FloatArray(3); private val nebY = FloatArray(3); private val nebR = FloatArray(3)
    private var scanLines = FloatArray(0)

    private val ptsText = arrayOf("", "+100", "+50", "+20")
    private val colRock = intArrayOf(0, 0xFFFFD23C.toInt(), 0xFF9CFF5A.toInt(), 0xFF3CF2FF.toInt())

    init {
        for (k in 0 until NV) {
            val a = (k.toFloat() / NV) * (Math.PI * 2).toFloat()
            vCos[k] = cos(a); vSin[k] = sin(a)
        }
    }

    override fun reset() {
        val u = host.u; val w = host.w; val h = host.h
        bandTop = h * 0.15f; bandBot = h * 0.96f
        shipX = w * 0.16f; shipY = (bandTop + bandBot) * 0.5f; targetY = shipY
        touchId = -1; fireT = 0.4f; shotCount = 0; triple = 0f; tilt = 0f
        dead = false; grace = 1.8f
        scroll = u * 0.45f; spawnT = 1.6f; crystalT = 14f; survT = 0f; stage = 0
        aOn.fill(false); bOn.fill(false); cOn = false
        for (i in 0 until MAX_S) {
            sX[i] = host.rnd.nextFloat() * w; sY[i] = host.rnd.nextFloat() * h
            sD[i] = 0.15f + host.rnd.nextFloat() * host.rnd.nextFloat() * 0.85f
        }
        val nebCol = intArrayOf(0x55FF2A9A, 0x443C5CFF, 0x3322E0C8)
        for (k in 0 until 3) {
            nebR[k] = u * (0.55f + 0.25f * k)
            nebX[k] = w * (0.25f + 0.35f * k); nebY[k] = h * (0.3f + 0.25f * (k % 2))
            nebShader[k] = RadialGradient(0f, 0f, nebR[k], nebCol[k], 0x00000000, Shader.TileMode.CLAMP)
        }
        val step = u * 0.008f
        val n = (h / step).toInt()
        scanLines = FloatArray(n * 4)
        for (i in 0 until n) { val y = i * step; scanLines[i * 4] = 0f; scanLines[i * 4 + 1] = y; scanLines[i * 4 + 2] = w; scanLines[i * 4 + 3] = y }
    }

    // ------------------------------------------------------------------ Logik
    private fun spawnRock(size: Int, x: Float, y: Float, vx: Float, vy: Float): Int {
        var i = -1
        for (k in 0 until MAX_A) if (!aOn[k]) { i = k; break }
        if (i < 0) return -1
        val u = host.u
        aOn[i] = true; aSize[i] = size
        aR[i] = when (size) { 3 -> u * 0.085f; 2 -> u * 0.055f; else -> u * 0.032f }
        aHp[i] = when (size) { 3 -> 3; 2 -> 2; else -> 1 }
        aX[i] = x; aY[i] = y; aVx[i] = vx; aVy[i] = vy
        aRot[i] = host.rnd.nextFloat() * 6.28f
        aSpin[i] = (host.rnd.nextFloat() - 0.5f) * (4.5f - size)
        aFlash[i] = 0f
        for (k in 0 until NV) aShape[i * NV + k] = 0.72f + host.rnd.nextFloat() * 0.38f
        return i
    }

    override fun update(dt: Float) {
        if (dead) return
        val u = host.u; val w = host.w; val t = host.time
        grace -= dt

        // Tempo steigt stetig
        scroll = u * min(1.45f, 0.45f + 0.028f * t)
        val newStage = (t / 15f).toInt()
        if (newStage > stage) {
            stage = newStage; host.sfx(5)
            host.popup(w * 0.5f, host.h * 0.22f, "WARP ${stage + 1}", theme.accent2)
        }

        // Überlebenspunkte
        survT += dt
        if (survT >= 1f) { survT -= 1f; host.addScore(10) }

        // Schiff
        val prevY = shipY
        shipY += (targetY - shipY) * min(1f, dt * 14f)
        val vy = (shipY - prevY) / dt
        tilt += ((vy / u).coerceIn(-3f, 3f) * 0.12f - tilt) * min(1f, dt * 10f)
        triple = (triple - dt).coerceAtLeast(0f)

        // Sterne
        for (i in 0 until MAX_S) {
            sX[i] -= scroll * (0.3f + sD[i] * 2.2f) * dt
            if (sX[i] < -u * 0.3f) { sX[i] = w + host.rnd.nextFloat() * u * 0.2f; sY[i] = host.rnd.nextFloat() * host.h }
        }
        for (k in 0 until 3) {
            nebX[k] -= scroll * (0.06f + 0.04f * k) * dt
            if (nebX[k] < -nebR[k]) { nebX[k] = w + nebR[k]; nebY[k] = host.h * (0.2f + host.rnd.nextFloat() * 0.6f) }
        }

        // Automatisches Feuer
        fireT -= dt
        if (fireT <= 0f) {
            fireT = if (triple > 0f) 0.15f else 0.19f
            fireBullet(0f)
            if (triple > 0f) { fireBullet(-u * 0.55f); fireBullet(u * 0.55f) }
            shotCount++
            if (shotCount % 2 == 0) host.sfx(0)
        }
        val bs = u * 2.4f
        for (i in 0 until MAX_B) if (bOn[i]) {
            bX[i] += bs * dt; bY[i] += bVy[i] * dt
            if (bX[i] > w + u * 0.05f || bY[i] < bandTop - u * 0.05f || bY[i] > host.h) bOn[i] = false
        }

        // Spawnen
        spawnT -= dt
        if (spawnT <= 0f && grace < 0.3f) {
            spawnT = (1.15f - t * 0.012f).coerceAtLeast(0.38f) * (0.75f + host.rnd.nextFloat() * 0.5f)
            val roll = host.rnd.nextFloat()
            val size = if (roll < 0.55f) 3 else if (roll < 0.85f) 2 else 1
            val r = when (size) { 3 -> u * 0.085f; 2 -> u * 0.055f; else -> u * 0.032f }
            val y = bandTop + r + host.rnd.nextFloat() * (bandBot - bandTop - 2 * r)
            val vx = -scroll * (0.75f + host.rnd.nextFloat() * 0.55f) * (if (size == 1) 1.25f else 1f)
            val vyy = (host.rnd.nextFloat() - 0.5f) * u * 0.25f
            spawnRock(size, w + r * 1.3f, y, vx, vyy)
        }
        crystalT -= dt
        if (crystalT <= 0f && !cOn) {
            crystalT = 16f + host.rnd.nextFloat() * 8f
            cOn = true; cX = w + u * 0.05f; cY = bandTop + u * 0.08f + host.rnd.nextFloat() * (bandBot - bandTop - u * 0.16f); cPh = 0f
        }
        if (cOn) {
            cX -= scroll * 0.8f * dt; cPh += dt
            if (cX < -u * 0.1f) cOn = false
            else {
                val dx = cX - shipX; val dy = cY - shipY
                if (dx * dx + dy * dy < (u * 0.07f) * (u * 0.07f)) {
                    cOn = false; triple = 7f; host.sfx(3)
                    host.burst(cX, cY, theme.accent2, 30)
                    host.popup(cX, cY - u * 0.05f, "TRIPLE SHOT", theme.accent2)
                    host.addScore(50)
                }
            }
        }

        // Asteroiden bewegen + Kollisionen
        val shipR = u * 0.026f
        for (i in 0 until MAX_A) if (aOn[i]) {
            aX[i] += aVx[i] * dt; aY[i] += aVy[i] * dt; aRot[i] += aSpin[i] * dt
            if (aFlash[i] > 0f) aFlash[i] -= dt
            val r = aR[i]
            if (aY[i] < bandTop + r) { aY[i] = bandTop + r; aVy[i] = abs(aVy[i]) }
            if (aY[i] > bandBot - r) { aY[i] = bandBot - r; aVy[i] = -abs(aVy[i]) }
            if (aX[i] < -r * 2f) { aOn[i] = false; continue }

            // Schüsse
            for (b in 0 until MAX_B) if (bOn[b]) {
                val dx = bX[b] - aX[i]; val dy = bY[b] - aY[i]
                if (dx * dx + dy * dy < r * r * 0.95f) {
                    bOn[b] = false
                    aHp[i]--; aFlash[i] = 0.08f
                    aX[i] += u * 0.01f
                    if (aHp[i] <= 0) { breakRock(i); break } else host.sfx(6)
                }
            }
            if (!aOn[i]) continue

            // Schiff
            if (grace <= 0f) {
                val dx = aX[i] - shipX; val dy = aY[i] - shipY
                val rr = r * 0.82f + shipR
                if (dx * dx + dy * dy < rr * rr) { die(); return }
            }
        }
    }

    private fun fireBullet(vy: Float) {
        for (i in 0 until MAX_B) if (!bOn[i]) {
            bOn[i] = true; bX[i] = shipX + host.u * 0.04f; bY[i] = shipY; bVy[i] = vy; return
        }
    }

    private fun breakRock(i: Int) {
        val size = aSize[i]; val x = aX[i]; val y = aY[i]; val vx = aVx[i]
        aOn[i] = false
        host.addScore(when (size) { 3 -> 20; 2 -> 50; else -> 100 })
        host.popup(x, y - aR[i], ptsText[size], colRock[size])
        host.burst(x, y, colRock[size], if (size == 3) 28 else 16)
        if (size == 3) { host.sfx(1); host.shake(0.25f) } else host.sfx(2)
        if (size > 1) {
            val u = host.u
            val sp = u * (0.28f + host.rnd.nextFloat() * 0.12f)
            spawnRock(size - 1, x, y - aR[i] * 0.3f, vx * 0.9f, -sp)
            spawnRock(size - 1, x, y + aR[i] * 0.3f, vx * 0.9f, sp)
        }
    }

    private fun die() {
        dead = true
        host.sfx(4); host.shake(1f)
        host.burst(shipX, shipY, theme.accent, 40)
        host.burst(shipX, shipY, theme.accent2, 30)
        host.burst(shipX, shipY, Color.WHITE, 20)
        host.gameOver()
    }

    // ------------------------------------------------------------------ Grafik
    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h
        c.drawColor(theme.bg)

        // Nebel
        for (k in 0 until 3) {
            val s = nebShader[k] ?: continue
            neb.shader = s
            c.save(); c.translate(nebX[k], nebY[k]); c.drawCircle(0f, 0f, nebR[k], neb); c.restore()
        }

        // Sternenstreifen
        val streak = scroll / u
        for (i in 0 until MAX_S) {
            val d = sD[i]
            val a = (60 + d * 195).toInt()
            star.color = if (i % 7 == 0) (a shl 24) or 0xFFB8F0 else if (i % 5 == 0) (a shl 24) or 0x9CE8FF else (a shl 24) or 0xFFFFFF
            star.strokeWidth = u * (0.002f + d * 0.004f)
            val len = u * (0.004f + d * d * streak * 0.12f)
            c.drawLine(sX[i], sY[i], sX[i] + len, sY[i], star)
        }

        val sw = u * 0.0045f
        glow.strokeWidth = sw * 4.5f; line.strokeWidth = sw

        // Kristall
        if (cOn) {
            val pr = u * (0.032f + 0.006f * sin(cPh * 8f))
            path.reset()
            path.moveTo(cX, cY - pr * 1.3f); path.lineTo(cX + pr, cY); path.lineTo(cX, cY + pr * 1.3f); path.lineTo(cX - pr, cY); path.close()
            fill.color = 0x55FF3CA8; c.drawPath(path, fill)
            glow.color = 0x55FF3CA8; c.drawPath(path, glow)
            line.color = theme.accent2; c.drawPath(path, line)
            line.color = Color.WHITE; c.drawLine(cX, cY - pr * 1.3f, cX, cY + pr * 1.3f, line)
        }

        // Asteroiden
        for (i in 0 until MAX_A) if (aOn[i]) {
            val r = aR[i]; val x = aX[i]; val y = aY[i]
            val cr = cos(aRot[i]); val sr = sin(aRot[i])
            path.reset()
            for (k in 0 until NV) {
                val m = aShape[i * NV + k] * r
                val px = (vCos[k] * cr - vSin[k] * sr) * m
                val py = (vSin[k] * cr + vCos[k] * sr) * m
                if (k == 0) path.moveTo(x + px, y + py) else path.lineTo(x + px, y + py)
            }
            path.close()
            val col = colRock[aSize[i]]
            val flash = aFlash[i] > 0f
            fill.color = if (flash) 0x88FFFFFF.toInt() else (col and 0x00FFFFFF) or 0x18000000
            c.drawPath(path, fill)
            glow.color = (col and 0x00FFFFFF) or 0x40000000
            c.drawPath(path, glow)
            line.color = if (flash) Color.WHITE else col
            c.drawPath(path, line)
            // Krater-Strich für Tiefe
            line.color = (col and 0x00FFFFFF) or 0x77000000
            c.drawCircle(x + r * 0.25f * cr, y + r * 0.2f * sr, r * 0.22f, line)
        }

        // Schüsse
        for (i in 0 until MAX_B) if (bOn[i]) {
            glow.color = 0x66FF3CA8
            c.drawLine(bX[i] - u * 0.03f, bY[i], bX[i], bY[i], glow)
            line.color = Color.WHITE
            c.drawLine(bX[i] - u * 0.025f, bY[i], bX[i], bY[i], line)
        }

        // Schiff
        if (!dead) drawShip(c, u)

        // Scanlines (Vektor-Monitor-Feeling)
        scan.color = 0x14000000; scan.strokeWidth = u * 0.003f
        c.drawLines(scanLines, scan)

        // Triple-Shot-Leiste
        if (triple > 0f) {
            fill.color = 0xAAFF3CA8.toInt()
            c.drawRect(shipX - u * 0.04f, shipY + u * 0.05f, shipX - u * 0.04f + u * 0.08f * (triple / 7f), shipY + u * 0.056f, fill)
        }
    }

    private fun drawShip(c: Canvas, u: Float) {
        if (grace > 0f && ((host.time * 12f).toInt() and 1) == 0) return
        val s = u * 0.04f
        c.save()
        c.translate(shipX, shipY)
        c.rotate(tilt * 57.3f)
        // Triebwerksflamme
        val fl = s * (0.9f + 0.5f * sin(host.time * 40f) + 0.4f * (scroll / u))
        flamePath.reset()
        flamePath.moveTo(-s * 0.55f, -s * 0.28f); flamePath.lineTo(-s * 0.55f - fl, 0f); flamePath.lineTo(-s * 0.55f, s * 0.28f)
        glow.color = 0x66FF3CA8; c.drawPath(flamePath, glow)
        line.color = 0xFFFFB03C.toInt(); c.drawPath(flamePath, line)
        // Rumpf
        shipPath.reset()
        shipPath.moveTo(s, 0f); shipPath.lineTo(-s * 0.7f, -s * 0.62f); shipPath.lineTo(-s * 0.45f, 0f); shipPath.lineTo(-s * 0.7f, s * 0.62f); shipPath.close()
        fill.color = 0x553CF2FF; c.drawPath(shipPath, fill)
        glow.color = 0x663CF2FF; c.drawPath(shipPath, glow)
        line.color = theme.accent; c.drawPath(shipPath, line)
        line.color = Color.WHITE; c.drawLine(-s * 0.1f, 0f, s * 0.55f, 0f, line)
        c.restore()
    }

    // ------------------------------------------------------------------ Eingabe
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (touchId != -1) return
        touchId = id; touchY0 = y; shipY0 = targetY
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != touchId) return
        targetY = (shipY0 + (y - touchY0) * 1.35f).coerceIn(bandTop + host.u * 0.03f, bandBot - host.u * 0.03f)
    }

    override fun touchUp(id: Int, x: Float, y: Float) { if (id == touchId) touchId = -1 }

    override fun intensity(): Float = ((scroll / host.u - 0.45f) / 1.0f).coerceIn(0f, 1f)
}
