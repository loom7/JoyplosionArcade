package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Pirate Cannons – Küstenfestung gegen anrückende Segelschiffe.
 * Prinzip: Artillery / Gorillas – Flugbahn mit Schwerkraft und Wind; nach hinten ziehen = zielen, loslassen = feuern.
 */
class PirateCannons : MiniGame() {
    override val info = GameInfo(
        26, "piratecannons", "Pirate Cannons", "Artillery / Gorillas (1991)",
        "Ziehe nach hinten zum Zielen, lass los zum Feuern – versenke die Schiffe vor dem Hafen.",
        "Pull back to aim, release to fire – sink the ships before they reach the harbor."
    )
    override val theme = Theme(
        0xFF0E2A3F.toInt(), 0xCC3B2414.toInt(), 0xFFF6E7C1.toInt(), 0xFFFFC94A.toInt(), 0xFFE0482F.toInt(),
        Typeface.create("serif", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 112f, bpmMax = 152f, root = 50, scale = Scales.DORIAN,
        progression = intArrayOf(0, 0, 6, 6, 0, 0, 6, 4),
        leadWave = Wave.PULSE12, bassWave = Wave.TRI, arpWave = Wave.PULSE50,
        drums = Drums.MARCH, bassStyle = BassStyle.OOMPAH,
        swing = 0.12f, density = 0.6f, leadOctave = 1, echo = 0.18f, vibrato = 0.45f, seed = 26
    )
    override val sfx = arrayOf(
        SfxDef(Wave.NOISE, 180f, 40f, 0.45f, 0.38f, noise = 1f, crush = 0.3f),                 // 0 Kanonenschuss
        SfxDef(Wave.NOISE, 1400f, 300f, 0.3f, 0.18f, noise = 0.9f),                              // 1 Platsch
        SfxDef(Wave.PULSE50, 300f, 90f, 0.25f, 0.3f, noise = 0.6f, crush = 0.4f),                // 2 Treffer (Holz splittert)
        SfxDef(Wave.PULSE25, 660f, 660f, 0.5f, 0.24f, arp = intArrayOf(12, 7, 3, 0, -5)),         // 3 Schiff versenkt
        SfxDef(Wave.TRI, 220f, 55f, 0.7f, 0.35f, noise = 0.3f, vibrato = 0.5f),                  // 4 Schiff im Hafen / Schatz weg
        SfxDef(Wave.PULSE50, 988f, 988f, 0.3f, 0.24f, arp = intArrayOf(0, 4, 7, 12, 16)),         // 5 Schatzbonus
        SfxDef(Wave.NOISE, 500f, 1600f, 0.6f, 0.12f, noise = 1f),                                // 6 Windwechsel
        SfxDef(Wave.PULSE25, 440f, 110f, 1.1f, 0.3f, arp = intArrayOf(0, -2, -5, -7, -12), vibrato = 0.4f) // 7 Spielende
    )

    // ---------- Konstanten ----------
    private val MAXS = 10
    private val MAXB = 8
    private val DOTS = 16

    // ---------- Paints / Paths ----------
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sp = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val tp = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER; typeface = Typeface.create("serif", Typeface.BOLD) }
    private val skyP = Paint()
    private val seaP = Paint(Paint.ANTI_ALIAS_FLAG)
    private val sunP = Paint(Paint.ANTI_ALIAS_FLAG)
    private val hullPath = Path()
    private val castlePath = Path()
    private val sailPath = Path()
    private val sailSmall = Path()
    private val jibPath = Path()
    private val cliffPath = Path()
    private val islandPath = Path()
    private val wavePath = Path()
    private val flagPath = Path()
    private val pennant = Path()
    private val rf = RectF()

    // ---------- Geometrie ----------
    private var seaY = 0f
    private var platY = 0f
    private var harborX = 0f
    private var cliffEdge = 0f
    private var pivX = 0f
    private var pivY = 0f
    private var shipL = 0f
    private var grav = 0f
    private var maxV = 0f
    private var pullMax = 0f
    private var ballR = 0f

    // ---------- Zustand ----------
    private var t = 0f
    private var over = false
    private var lives = 3
    private var lostFlash = 0f
    private var wind = 0f
    private var windTarget = 0f
    private var windTimer = 0f
    private var cooldown = 0f
    private var recoil = 0f
    private var angle = 0.6f
    private var spawnT = 0f
    private var streak = 0

    private var aiming = false
    private var aimId = -1
    private var ax0 = 0f
    private var ay0 = 0f
    private var avx = 0f
    private var avy = 0f

    private val shOn = BooleanArray(MAXS)
    private val shX = FloatArray(MAXS)
    private val shS = FloatArray(MAXS)
    private val shV = FloatArray(MAXS)
    private val shHp = IntArray(MAXS)
    private val shMaxHp = IntArray(MAXS)
    private val shPts = IntArray(MAXS)
    private val shSink = FloatArray(MAXS)
    private val shPhase = FloatArray(MAXS)
    private val shFlash = FloatArray(MAXS)
    private val shType = IntArray(MAXS)

    private val bOn = BooleanArray(MAXB)
    private val bx = FloatArray(MAXB)
    private val by = FloatArray(MAXB)
    private val bvx = FloatArray(MAXB)
    private val bvy = FloatArray(MAXB)

    private val dotX = FloatArray(DOTS)
    private val dotY = FloatArray(DOTS)

    private val cloudX = FloatArray(4)
    private val cloudY = FloatArray(4)
    private val cloudS = FloatArray(4)

    private var chestOn = false
    private var chestX = 0f
    private var chestTimer = 0f
    private var chestPhase = 0f

    // ============================================================
    override fun reset() {
        val u = host.u; val w = host.w; val h = host.h
        seaY = h * 0.74f
        platY = h * 0.60f
        cliffEdge = u * 0.40f
        harborX = u * 0.55f
        pivX = u * 0.31f
        pivY = platY - u * 0.045f
        shipL = u * 0.2f
        grav = u * 1.6f
        maxV = u * 2.15f
        pullMax = u * 0.32f
        ballR = u * 0.017f

        skyP.shader = LinearGradient(0f, 0f, 0f, seaY, intArrayOf(0xFF142B57.toInt(), 0xFF5A3F78.toInt(), 0xFFE58A5A.toInt(), 0xFFF7C779.toInt()),
            floatArrayOf(0f, 0.45f, 0.82f, 1f), Shader.TileMode.CLAMP)
        seaP.shader = LinearGradient(0f, seaY, 0f, h, intArrayOf(0xFF2E7F93.toInt(), 0xFF155069.toInt(), 0xFF0A2C45.toInt()),
            floatArrayOf(0f, 0.4f, 1f), Shader.TileMode.CLAMP)
        sunP.shader = RadialGradient(u * 1.55f, seaY - u * 0.05f, u * 0.4f, intArrayOf(0x99FFE7A0.toInt(), 0x33FFB060, 0x00FFB060),
            floatArrayOf(0f, 0.4f, 1f), Shader.TileMode.CLAMP)

        // Rumpf (Bug zeigt nach links), Wasserlinie y=0
        val L = shipL
        hullPath.reset()
        hullPath.moveTo(-0.64f * L, -0.2f * L)
        hullPath.quadTo(-0.1f * L, -0.12f * L, 0.36f * L, -0.17f * L)
        hullPath.lineTo(0.52f * L, -0.24f * L)
        hullPath.lineTo(0.46f * L, 0.02f * L)
        hullPath.quadTo(0.4f * L, 0.12f * L, 0.2f * L, 0.12f * L)
        hullPath.lineTo(-0.34f * L, 0.12f * L)
        hullPath.quadTo(-0.5f * L, 0.05f * L, -0.64f * L, -0.2f * L)
        hullPath.close()
        castlePath.reset()
        castlePath.moveTo(0.24f * L, -0.17f * L); castlePath.lineTo(0.28f * L, -0.31f * L); castlePath.lineTo(0.56f * L, -0.33f * L)
        castlePath.lineTo(0.52f * L, -0.22f * L); castlePath.close()
        sailPath.reset()
        sailPath.moveTo(-0.2f * L, -0.92f * L); sailPath.lineTo(0.2f * L, -0.92f * L)
        sailPath.quadTo(0.14f * L, -0.62f * L, 0.22f * L, -0.34f * L); sailPath.lineTo(-0.22f * L, -0.34f * L)
        sailPath.quadTo(-0.34f * L, -0.62f * L, -0.2f * L, -0.92f * L); sailPath.close()
        sailSmall.reset()
        sailSmall.moveTo(-0.14f * L, -0.74f * L); sailSmall.lineTo(0.14f * L, -0.74f * L)
        sailSmall.quadTo(0.1f * L, -0.55f * L, 0.15f * L, -0.36f * L); sailSmall.lineTo(-0.15f * L, -0.36f * L)
        sailSmall.quadTo(-0.24f * L, -0.55f * L, -0.14f * L, -0.74f * L); sailSmall.close()
        jibPath.reset()
        jibPath.moveTo(-0.08f * L, -0.86f * L); jibPath.quadTo(-0.42f * L, -0.5f * L, -0.62f * L, -0.22f * L)
        jibPath.lineTo(-0.1f * L, -0.3f * L); jibPath.close()

        cliffPath.reset()
        cliffPath.moveTo(0f, platY)
        cliffPath.lineTo(cliffEdge - u * 0.02f, platY)
        cliffPath.lineTo(cliffEdge, platY + u * 0.04f)
        cliffPath.lineTo(cliffEdge - u * 0.01f, platY + u * 0.08f)
        cliffPath.lineTo(cliffEdge + u * 0.03f, seaY - u * 0.02f)
        cliffPath.lineTo(cliffEdge + u * 0.06f, h)
        cliffPath.lineTo(0f, h); cliffPath.close()

        islandPath.reset()
        islandPath.moveTo(u * 0.9f, seaY)
        islandPath.quadTo(u * 1.05f, seaY - u * 0.07f, u * 1.2f, seaY - u * 0.035f)
        islandPath.quadTo(u * 1.3f, seaY - u * 0.1f, u * 1.45f, seaY)
        islandPath.close()
        islandPath.moveTo(w * 0.78f, seaY)
        islandPath.quadTo(w * 0.83f, seaY - u * 0.05f, w * 0.9f, seaY - u * 0.02f)
        islandPath.quadTo(w * 0.93f, seaY - u * 0.04f, w * 0.97f, seaY)
        islandPath.close()

        for (i in 0 until 4) {
            cloudX[i] = w * (0.15f + 0.25f * i) + host.rnd.nextFloat() * u * 0.2f
            cloudY[i] = h * (0.17f + 0.12f * host.rnd.nextFloat())
            cloudS[i] = 0.7f + host.rnd.nextFloat() * 0.6f
        }

        t = 0f; over = false; lives = 3; lostFlash = 0f
        wind = 0f; windTarget = 0f; windTimer = 8f
        cooldown = 0f; recoil = 0f; angle = 0.6f; spawnT = 1.6f
        streak = 0
        aiming = false; aimId = -1
        shOn.fill(false); bOn.fill(false)
        chestOn = false; chestTimer = 14f
    }

    // ============================================================
    override fun update(dt: Float) {
        if (over) return
        val u = host.u; val w = host.w; val h = host.h
        t += dt
        lostFlash = max(0f, lostFlash - dt)
        cooldown -= dt
        recoil = max(0f, recoil - dt * 4f)

        // Wind
        windTimer -= dt
        if (windTimer <= 0f) {
            windTimer = 9f + host.rnd.nextFloat() * 7f
            val maxW = 0.12f + 0.3f * intensity()
            var nt = (host.rnd.nextFloat() * 2f - 1f) * maxW * u
            if (abs(nt - windTarget) < u * 0.06f) nt = -nt
            windTarget = nt
            host.sfx(6)
            host.popup(u * 0.7f, h * 0.3f, if (nt < 0f) "◄ WIND" else "WIND ►", 0xFFE8F4FF.toInt())
        }
        wind += (windTarget - wind) * min(1f, dt * 1.2f)

        for (i in 0 until 4) {
            cloudX[i] += (u * 0.02f + wind * 0.25f) * dt * cloudS[i]
            if (cloudX[i] > w + u * 0.3f) cloudX[i] = -u * 0.3f
            if (cloudX[i] < -u * 0.3f) cloudX[i] = w + u * 0.3f
        }

        // Schiffe erzeugen
        if (t > 1.5f) {
            spawnT -= dt
            if (spawnT <= 0f) {
                spawnShip()
                val base = max(1.05f, 3.5f - t * 0.028f)
                spawnT = base * (0.8f + host.rnd.nextFloat() * 0.45f)
            }
        }

        // Kugeln
        for (i in 0 until MAXB) {
            if (!bOn[i]) continue
            bvx[i] += wind * dt
            bvy[i] += grav * dt
            bx[i] += bvx[i] * dt
            by[i] += bvy[i] * dt
            val x = bx[i]; val y = by[i]
            var consumed = false
            for (s in 0 until MAXS) {
                if (!shOn[s] || shSink[s] >= 0f) continue
                val L = shipL * shS[s]
                val wy = shipWaterY(s)
                val dx = x - shX[s]
                val hull = dx > -0.64f * L - ballR && dx < 0.55f * L + ballR && y > wy - 0.34f * L - ballR && y < wy + 0.08f * L
                val sail = abs(dx) < 0.3f * L + ballR && y > wy - 0.95f * L && y < wy - 0.3f * L
                if (hull || sail) {
                    hitShip(s, x, y)
                    consumed = true
                    break
                }
            }
            if (!consumed && chestOn) {
                val cy = seaY - u * 0.012f + sin(chestPhase) * u * 0.006f
                if (abs(x - chestX) < u * 0.04f + ballR && abs(y - cy) < u * 0.035f + ballR) {
                    chestOn = false; consumed = true
                    val dist = ((chestX - harborX) / (w - harborX)).coerceIn(0f, 1f)
                    val pts = 50 + (dist * 50f).toInt() / 5 * 5
                    host.addScore(pts)
                    host.sfx(5)
                    host.burst(chestX, cy, 0xFFFFD34A.toInt(), 36)
                    host.popup(chestX, cy - u * 0.08f, "+$pts", 0xFFFFD34A.toInt())
                }
            }
            if (consumed) { bOn[i] = false; continue }
            if (x < cliffEdge + u * 0.03f && y > platY) {
                bOn[i] = false
                host.burst(x, y, 0xFF8A7A66.toInt(), 10)
                continue
            }
            if (y > seaY + u * 0.01f) {
                bOn[i] = false
                host.sfx(1)
                host.burst(x, seaY, 0xFFBFE9F5.toInt(), 14)
                streak = 0
                continue
            }
            if (x > w + u * 0.2f || x < -u * 0.2f || y > h) { bOn[i] = false; streak = 0 }
        }

        // Schiffe bewegen
        for (s in 0 until MAXS) {
            if (!shOn[s]) continue
            shPhase[s] += dt * (2f + shS[s])
            shFlash[s] = max(0f, shFlash[s] - dt * 3f)
            if (shSink[s] >= 0f) {
                shSink[s] += dt
                if (shSink[s] > 1.8f) shOn[s] = false
                continue
            }
            shX[s] -= shV[s] * dt
            val L = shipL * shS[s]
            if (shX[s] - 0.64f * L < harborX) {
                shOn[s] = false
                lives--
                lostFlash = 1f
                streak = 0
                host.sfx(4)
                host.shake(0.8f)
                host.burst(harborX, seaY - u * 0.06f, 0xFFFF8A3A.toInt(), 30)
                host.burst(u * (0.14f + 0.045f * max(lives, 0)), platY - u * 0.03f, 0xFFFFD34A.toInt(), 18)
                host.popup(u * 0.45f, platY - u * 0.12f, "TREASURE LOST!", 0xFFE0482F.toInt())
                if (lives <= 0) {
                    over = true
                    aiming = false
                    host.sfx(7)
                    host.gameOver()
                    return
                }
            }
        }

        // Schatzkiste treibt
        if (chestOn) {
            chestPhase += dt * 3f
            chestX -= u * 0.07f * dt
            if (chestX < harborX + u * 0.1f) chestOn = false
        } else {
            chestTimer -= dt
            if (chestTimer <= 0f) {
                chestTimer = 15f + host.rnd.nextFloat() * 10f
                chestOn = true
                chestX = w * (0.6f + host.rnd.nextFloat() * 0.25f)
                chestPhase = 0f
            }
        }

        if (aiming) computeDots()
    }

    private fun spawnShip() {
        var s = -1
        for (i in 0 until MAXS) if (!shOn[i]) { s = i; break }
        if (s < 0) return
        val r = host.rnd.nextFloat()
        val speedMul = 1f + t / 75f
        val base = host.u * 0.12f * speedMul
        when {
            r < 0.33f -> { shType[s] = 0; shS[s] = 0.72f; shV[s] = base * 1.55f; shMaxHp[s] = 1; shPts[s] = 30 }
            r < 0.75f -> { shType[s] = 1; shS[s] = 1f; shV[s] = base; shMaxHp[s] = 1; shPts[s] = 20 }
            else -> { shType[s] = 2; shS[s] = 1.35f; shV[s] = base * 0.72f; shMaxHp[s] = 2; shPts[s] = 40 }
        }
        shV[s] *= 0.9f + host.rnd.nextFloat() * 0.2f
        shHp[s] = shMaxHp[s]
        shX[s] = host.w + shipL * shS[s] * 0.7f
        shSink[s] = -1f
        shPhase[s] = host.rnd.nextFloat() * 6.28f
        shFlash[s] = 0f
        shOn[s] = true
    }

    private fun shipWaterY(s: Int): Float = seaY + sin(shPhase[s]) * host.u * 0.006f

    private fun hitShip(s: Int, x: Float, y: Float) {
        val u = host.u
        shHp[s]--
        shFlash[s] = 1f
        host.sfx(2)
        host.burst(x, y, 0xFFB07A44.toInt(), 16)
        host.burst(x, y, 0xFFFF9A3A.toInt(), 10)
        if (shHp[s] > 0) {
            host.popup(x, y - u * 0.06f, "CRACK!", 0xFFFFC94A.toInt())
            host.shake(0.2f)
            return
        }
        shSink[s] = 0f
        streak++
        val dist = ((shX[s] - harborX) / (host.w - harborX)).coerceIn(0f, 1f)
        var pts = (shPts[s] * (1f + 2f * dist)).toInt() / 5 * 5
        if (streak >= 3) pts += 10 * min(streak - 2, 5)
        host.addScore(pts)
        host.sfx(3)
        host.shake(0.35f)
        host.burst(shX[s], shipWaterY(s) - shipL * shS[s] * 0.3f, 0xFF9AA0A8.toInt(), 22)
        val label = if (dist > 0.72f) "LONG SHOT +$pts" else if (streak >= 3) "x$streak +$pts" else "+$pts"
        host.popup(shX[s], max(host.h * 0.2f, shipWaterY(s) - shipL * shS[s] * 1.05f), label, 0xFFFFC94A.toInt())
    }

    // ---------- Zielen ----------
    private fun muzzleX(a: Float) = pivX + cos(a) * host.u * (0.1f - recoil * 0.025f)
    private fun muzzleY(a: Float) = pivY - sin(a) * host.u * (0.1f - recoil * 0.025f)

    private fun setAim(x: Float, y: Float) {
        var dx = ax0 - x
        var dy = ay0 - y
        val len = sqrt(dx * dx + dy * dy)
        if (len > pullMax) { dx *= pullMax / len; dy *= pullMax / len }
        avx = dx / pullMax * maxV
        avy = dy / pullMax * maxV
        if (avx < 0f) avx = 0f
        val a = atan2(-avy, max(avx, 0.001f))
        angle = a.coerceIn(-0.25f, 1.45f)
        computeDots()
    }

    private fun computeDots() {
        var x = muzzleX(angle); var y = muzzleY(angle)
        var vx = avx; var vy = avy
        val step = 0.045f
        for (i in 0 until DOTS) {
            vx += wind * step; vy += grav * step
            x += vx * step; y += vy * step
            dotX[i] = x; dotY[i] = y
        }
    }

    private fun power(): Float = sqrt(avx * avx + avy * avy) / maxV

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (over || aiming) return
        aiming = true; aimId = id
        ax0 = x; ay0 = y
        avx = 0f; avy = 0f
        computeDots()
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (!aiming || id != aimId) return
        setAim(x, y)
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (!aiming || id != aimId) return
        aiming = false; aimId = -1
        if (over) return
        setAim(x, y)
        if (power() < 0.12f || cooldown > 0f) return
        var b = -1
        for (i in 0 until MAXB) if (!bOn[i]) { b = i; break }
        if (b < 0) return
        bOn[b] = true
        bx[b] = muzzleX(angle); by[b] = muzzleY(angle)
        bvx[b] = avx; bvy[b] = avy
        cooldown = 0.45f
        recoil = 1f
        host.sfx(0)
        host.shake(0.18f)
        host.burst(bx[b], by[b], 0xFFDDD6CC.toInt(), 14)
        host.burst(bx[b], by[b], 0xFFFFB347.toInt(), 6)
    }

    override fun intensity(): Float = (t / 110f).coerceIn(0f, 1f)

    // ============================================================
    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h
        val tm = t

        c.drawRect(0f, 0f, w, seaY + 1f, skyP)
        c.drawRect(0f, 0f, w, seaY, sunP)
        p.color = 0xFFFFDD8C.toInt()
        c.drawCircle(u * 1.55f, seaY - u * 0.05f, u * 0.11f, p)
        for (i in 0 until 4) {
            val s = cloudS[i] * u
            p.color = 0x55FFE6D2
            c.drawCircle(cloudX[i], cloudY[i], s * 0.05f, p)
            c.drawCircle(cloudX[i] + s * 0.06f, cloudY[i] - s * 0.02f, s * 0.065f, p)
            c.drawCircle(cloudX[i] + s * 0.13f, cloudY[i], s * 0.045f, p)
            rf.set(cloudX[i] - s * 0.05f, cloudY[i], cloudX[i] + s * 0.175f, cloudY[i] + s * 0.03f)
            c.drawRoundRect(rf, s * 0.015f, s * 0.015f, p)
        }
        p.color = 0xFF4A3F66.toInt()
        c.drawPath(islandPath, p)

        for (s in 0 until MAXS) if (shOn[s]) drawShip(c, s)

        // Meer (Vordergrund verdeckt Kiel)
        wavePath.reset()
        wavePath.moveTo(0f, h)
        val seg = 48
        var i = 0
        while (i <= seg) {
            val x = w * i / seg
            val yy = seaY + sin(x / u * 9f + tm * 1.8f) * u * 0.005f + sin(x / u * 3.3f - tm * 1.1f) * u * 0.004f
            wavePath.lineTo(x, yy)
            i++
        }
        wavePath.lineTo(w, h); wavePath.close()
        c.drawPath(wavePath, seaP)
        sp.strokeWidth = u * 0.005f
        for (k in 0 until 18) {
            val row = k % 3
            val yy = seaY + u * (0.04f + row * 0.06f)
            val speed = u * (0.03f + row * 0.02f)
            var x = ((k * 0.37f * w + tm * speed) % (w + u * 0.2f)) - u * 0.1f
            x += sin(tm * 2f + k) * u * 0.01f
            sp.color = if (row == 0) 0x66E6FBFF else 0x40CFEFFF
            val len = u * (0.03f + row * 0.015f)
            c.drawLine(x, yy, x + len, yy, sp)
        }
        p.color = 0x55FFE7A0
        for (k in 0 until 6) {
            val yy = seaY + u * (0.012f + k * 0.022f)
            val ww = u * (0.11f - k * 0.012f) * (0.8f + 0.2f * sin(tm * 3f + k))
            rf.set(u * 1.55f - ww, yy, u * 1.55f + ww, yy + u * 0.006f)
            c.drawRoundRect(rf, u * 0.003f, u * 0.003f, p)
        }

        if (chestOn) drawFloatChest(c)

        // Hafensteg
        p.color = 0xFF4E3524.toInt()
        for (k in 0 until 4) {
            val x = cliffEdge + u * 0.04f + k * u * 0.035f
            c.drawRect(x, seaY - u * 0.03f, x + u * 0.012f, seaY + u * 0.05f, p)
        }
        p.color = 0xFF7A5634.toInt()
        c.drawRect(cliffEdge + u * 0.02f, seaY - u * 0.04f, harborX, seaY - u * 0.025f, p)
        p.color = 0xFF2B2B30.toInt()
        c.drawRect(harborX - u * 0.006f, seaY - u * 0.12f, harborX, seaY - u * 0.04f, p)
        p.color = if ((tm * 2f).toInt() % 2 == 0 || lostFlash > 0f) 0xFFFFC94A.toInt() else 0xFFE0A030.toInt()
        c.drawCircle(harborX - u * 0.003f, seaY - u * 0.13f, u * 0.012f, p)
        if (lostFlash > 0f) {
            p.color = ((lostFlash * 120).toInt() shl 24) or 0xE0482F
            c.drawCircle(harborX - u * 0.003f, seaY - u * 0.13f, u * 0.05f * (1.2f - lostFlash * 0.2f), p)
        }

        // Klippe & Festung
        p.color = 0xFF4A3B30.toInt()
        c.drawPath(cliffPath, p)
        p.color = 0xFF5E4C3C.toInt()
        c.drawRect(0f, platY, cliffEdge - u * 0.02f, platY + u * 0.02f, p)
        sp.color = 0x553A2C22; sp.strokeWidth = u * 0.004f
        for (k in 0 until 5) {
            val yy = platY + u * (0.05f + k * 0.07f)
            c.drawLine(u * 0.02f + k * u * 0.03f, yy, u * 0.18f + k * u * 0.03f, yy + u * 0.015f, sp)
        }
        p.color = 0xFF7D6B57.toInt()
        c.drawRect(u * 0.02f, platY - u * 0.24f, u * 0.11f, platY, p)
        p.color = 0xFF6B5A48.toInt()
        for (k in 0 until 3) c.drawRect(u * (0.02f + k * 0.035f), platY - u * 0.27f, u * (0.04f + k * 0.035f), platY - u * 0.24f, p)
        sp.color = 0x66453628; sp.strokeWidth = u * 0.003f
        for (k in 0 until 7) {
            val yy = platY - u * 0.24f + k * u * 0.034f
            c.drawLine(u * 0.02f, yy, u * 0.11f, yy, sp)
            val off = if (k % 2 == 0) 0.045f else 0.065f
            c.drawLine(u * off, yy, u * off, yy + u * 0.034f, sp)
        }
        p.color = 0xFF2A1E16.toInt()
        rf.set(u * 0.05f, platY - u * 0.17f, u * 0.08f, platY - u * 0.11f)
        c.drawRoundRect(rf, u * 0.015f, u * 0.015f, p)
        // Fahne (weht mit dem Wind)
        val poleX = u * 0.065f; val poleTop = platY - u * 0.4f
        p.color = 0xFF3A2A1E.toInt()
        c.drawRect(poleX - u * 0.003f, poleTop, poleX + u * 0.003f, platY - u * 0.27f, p)
        val dir = if (wind >= 0f) 1f else -1f
        val flen = u * (0.06f + min(0.04f, abs(wind) / u * 0.15f))
        flagPath.reset()
        flagPath.moveTo(poleX, poleTop)
        val wob = sin(tm * 7f) * u * 0.006f
        flagPath.quadTo(poleX + dir * flen * 0.5f, poleTop + wob, poleX + dir * flen, poleTop + wob * 0.5f)
        flagPath.lineTo(poleX + dir * flen, poleTop + u * 0.04f + wob * 0.5f)
        flagPath.quadTo(poleX + dir * flen * 0.5f, poleTop + u * 0.04f - wob, poleX, poleTop + u * 0.04f)
        flagPath.close()
        p.color = 0xFF15151A.toInt()
        c.drawPath(flagPath, p)
        p.color = 0xFFF1EADB.toInt()
        val fx = poleX + dir * flen * 0.5f; val fy = poleTop + u * 0.017f
        c.drawCircle(fx, fy, u * 0.009f, p)
        c.drawRect(fx - u * 0.006f, fy + u * 0.006f, fx + u * 0.006f, fy + u * 0.012f, p)
        sp.color = 0xFFF1EADB.toInt(); sp.strokeWidth = u * 0.003f
        c.drawLine(fx - u * 0.014f, fy + u * 0.017f, fx + u * 0.014f, fy + u * 0.009f, sp)
        c.drawLine(fx - u * 0.014f, fy + u * 0.009f, fx + u * 0.014f, fy + u * 0.017f, sp)
        p.color = 0xFF15151A.toInt()
        c.drawCircle(fx - u * 0.0035f, fy - u * 0.001f, u * 0.0025f, p)
        c.drawCircle(fx + u * 0.0035f, fy - u * 0.001f, u * 0.0025f, p)

        // Schatzkisten (Leben)
        for (k in 0 until 3) drawLifeChest(c, u * (0.14f + 0.045f * k), platY, k < lives)

        // Zielhilfe
        if (aiming && power() >= 0.05f) {
            val pw = power()
            for (d in 0 until DOTS) {
                val a = (1f - d.toFloat() / DOTS)
                p.color = (((200 * a).toInt()) shl 24) or 0xFFF1D0
                c.drawCircle(dotX[d], dotY[d], u * (0.009f - d * 0.0003f), p)
            }
            sp.strokeWidth = u * 0.004f
            sp.color = 0x66FFFFFF
            c.drawLine(ax0, ay0, ax0 - avx / maxV * pullMax, ay0 - avy / maxV * pullMax, sp)
            rf.set(pivX - u * 0.06f, platY + u * 0.03f, pivX + u * 0.06f, platY + u * 0.045f)
            p.color = 0x88000000.toInt()
            c.drawRoundRect(rf, u * 0.007f, u * 0.007f, p)
            rf.right = rf.left + u * 0.12f * pw
            p.color = if (pw > 0.85f) 0xFFE0482F.toInt() else 0xFFFFC94A.toInt()
            c.drawRoundRect(rf, u * 0.007f, u * 0.007f, p)
        }

        drawCannon(c)

        for (b in 0 until MAXB) if (bOn[b]) {
            p.color = 0x44D8D0C4
            c.drawCircle(bx[b] - bvx[b] * 0.02f, by[b] - bvy[b] * 0.02f, ballR * 0.9f, p)
            c.drawCircle(bx[b] - bvx[b] * 0.04f, by[b] - bvy[b] * 0.04f, ballR * 0.7f, p)
            p.color = 0xFF1C1C22.toInt()
            c.drawCircle(bx[b], by[b], ballR, p)
            p.color = 0xFF6A6A78.toInt()
            c.drawCircle(bx[b] - ballR * 0.35f, by[b] - ballR * 0.35f, ballR * 0.3f, p)
        }

        drawWind(c)
    }

    private fun drawShip(c: Canvas, s: Int) {
        val u = host.u
        val L = shipL
        val sc = shS[s]
        val wy = shipWaterY(s)
        val sink = shSink[s]
        c.save()
        c.translate(shX[s], wy)
        var rot = sin(shPhase[s] * 0.8f) * 2.5f
        if (sink >= 0f) {
            rot += -sink * 22f
            c.translate(0f, sink * sink * L * sc * 0.45f)
        }
        c.rotate(rot)
        c.scale(sc, sc)
        p.color = 0xFF3B2617.toInt()
        c.drawRect(-0.012f * L, -1.02f * L, 0.012f * L, -0.15f * L, p)
        if (shType[s] >= 1) c.drawRect(0.29f * L, -0.82f * L, 0.31f * L, -0.25f * L, p)
        val dmg = shHp[s] < shMaxHp[s] || sink >= 0f
        p.color = if (dmg) 0xFFB9A88A.toInt() else 0xFFF1E8D2.toInt()
        c.drawPath(sailPath, p)
        if (shType[s] >= 1) { c.save(); c.translate(0.3f * L, 0f); c.drawPath(sailSmall, p); c.restore() }
        if (shType[s] == 2) c.drawPath(jibPath, p)
        p.color = 0xFFB8322A.toInt()
        c.drawRect(-0.24f * L, -0.66f * L, 0.18f * L, -0.6f * L, p)
        if (dmg) {
            p.color = 0xFF2A1E16.toInt()
            c.drawCircle(-0.05f * L, -0.52f * L, 0.05f * L, p)
        }
        pennant.reset()
        val wv = sin(shPhase[s] * 2.5f) * 0.02f * L
        pennant.moveTo(0f, -1.02f * L); pennant.lineTo(0.16f * L, -0.99f * L + wv); pennant.lineTo(0f, -0.95f * L); pennant.close()
        p.color = 0xFFE0482F.toInt()
        c.drawPath(pennant, p)
        p.color = if (shFlash[s] > 0f) 0xFFE0A070.toInt() else 0xFF6B4024.toInt()
        c.drawPath(hullPath, p)
        p.color = 0xFF5A341C.toInt()
        c.drawPath(castlePath, p)
        p.color = 0xFFD9A441.toInt()
        c.drawRect(-0.5f * L, -0.1f * L, 0.44f * L, -0.075f * L, p)
        p.color = 0xFF1A120C.toInt()
        val ports = if (shType[s] == 2) 5 else if (shType[s] == 1) 3 else 2
        val gap = 0.62f * L / (ports - 1).toFloat()
        for (k in 0 until ports) {
            val px = -0.3f * L + k * gap
            c.drawRect(px - 0.025f * L, -0.05f * L, px + 0.025f * L, 0f, p)
        }
        p.color = 0xFFFFD27A.toInt()
        c.drawRect(0.36f * L, -0.29f * L, 0.42f * L, -0.25f * L, p)
        c.restore()

        if (shHp[s] < shMaxHp[s] && sink < 0f) {
            val tt = shPhase[s]
            for (k in 0 until 3) {
                val ph = ((tt * 0.4f + k / 3f) % 1f)
                p.color = (((1f - ph) * 120).toInt() shl 24) or 0x5A5A60
                c.drawCircle(shX[s] + L * sc * (0.1f + ph * 0.25f), wy - L * sc * (0.3f + ph * 0.7f), u * 0.015f * sc * (1f + ph * 1.5f), p)
            }
        }
        if (sink < 0f) {
            sp.color = 0x99FFFFFF.toInt(); sp.strokeWidth = u * 0.005f
            val bx0 = shX[s] - 0.6f * L * sc
            c.drawLine(bx0, wy + u * 0.006f, bx0 + L * sc * 0.25f, wy + u * 0.012f, sp)
        }
    }

    private fun drawLifeChest(c: Canvas, x: Float, base: Float, full: Boolean) {
        val u = host.u
        val cw = u * 0.034f; val ch = u * 0.024f
        if (full) {
            p.color = 0xFF7A4A22.toInt()
            c.drawRect(x - cw / 2, base - ch, x + cw / 2, base, p)
            p.color = 0xFF8E5A2C.toInt()
            rf.set(x - cw / 2, base - ch - u * 0.012f, x + cw / 2, base - ch + u * 0.006f)
            c.drawRoundRect(rf, u * 0.008f, u * 0.008f, p)
            p.color = 0xFFFFC94A.toInt()
            c.drawRect(x - cw / 2, base - ch - u * 0.002f, x + cw / 2, base - ch + u * 0.003f, p)
            c.drawRect(x - u * 0.004f, base - ch - u * 0.002f, x + u * 0.004f, base - ch + u * 0.009f, p)
            val g = (sin(t * 4f + x) * 0.5f + 0.5f)
            p.color = ((g * 200).toInt() shl 24) or 0xFFFFFF
            c.drawCircle(x + cw * 0.3f, base - ch - u * 0.006f, u * 0.003f, p)
        } else {
            sp.color = 0x88FFC94A.toInt(); sp.strokeWidth = u * 0.003f
            c.drawRect(x - cw / 2, base - ch, x + cw / 2, base, sp)
            c.drawLine(x - cw / 2, base - ch, x - cw / 2 - u * 0.006f, base - ch - u * 0.02f, sp)
        }
    }

    private fun drawFloatChest(c: Canvas) {
        val u = host.u
        val y = seaY - u * 0.012f + sin(chestPhase) * u * 0.006f
        c.save()
        c.translate(chestX, y)
        c.rotate(sin(chestPhase * 0.7f) * 8f)
        p.color = 0xFF7A4A22.toInt()
        c.drawRect(-u * 0.025f, -u * 0.012f, u * 0.025f, u * 0.014f, p)
        p.color = 0xFF8E5A2C.toInt()
        rf.set(-u * 0.025f, -u * 0.028f, u * 0.025f, -u * 0.008f)
        c.drawRoundRect(rf, u * 0.01f, u * 0.01f, p)
        p.color = 0xFFFFC94A.toInt()
        c.drawRect(-u * 0.025f, -u * 0.012f, u * 0.025f, -u * 0.007f, p)
        c.drawRect(-u * 0.005f, -u * 0.012f, u * 0.005f, u * 0.002f, p)
        val g = sin(chestPhase * 2f) * 0.5f + 0.5f
        p.color = ((g * 230).toInt() shl 24) or 0xFFF6C0
        c.drawCircle(u * 0.015f, -u * 0.024f, u * 0.004f + g * u * 0.003f, p)
        c.restore()
        p.color = 0xCC2E7F93.toInt()
        rf.set(chestX - u * 0.035f, seaY + u * 0.002f, chestX + u * 0.035f, seaY + u * 0.014f)
        c.drawRoundRect(rf, u * 0.006f, u * 0.006f, p)
    }

    private fun drawCannon(c: Canvas) {
        val u = host.u
        val back = recoil * u * 0.02f
        c.save()
        c.translate(pivX - cos(angle) * back, pivY + sin(angle) * back)
        c.rotate(-angle * 57.29578f)
        p.color = 0xFF2B2B33.toInt()
        rf.set(-u * 0.035f, -u * 0.02f, u * 0.1f, u * 0.02f)
        c.drawRoundRect(rf, u * 0.012f, u * 0.012f, p)
        p.color = 0xFF3E3E4A.toInt()
        c.drawRect(u * 0.085f, -u * 0.024f, u * 0.1f, u * 0.024f, p)
        c.drawRect(u * 0.02f, -u * 0.022f, u * 0.03f, u * 0.022f, p)
        p.color = 0x55FFFFFF
        c.drawRect(-u * 0.02f, -u * 0.016f, u * 0.085f, -u * 0.01f, p)
        p.color = 0xFF2B2B33.toInt()
        c.drawCircle(-u * 0.04f, 0f, u * 0.012f, p)
        c.restore()
        p.color = 0xFF6B4024.toInt()
        rf.set(pivX - u * 0.05f, pivY - u * 0.005f, pivX + u * 0.035f, pivY + u * 0.03f)
        c.drawRoundRect(rf, u * 0.006f, u * 0.006f, p)
        p.color = 0xFF3B2617.toInt()
        c.drawCircle(pivX - u * 0.03f, platY - u * 0.014f, u * 0.016f, p)
        c.drawCircle(pivX + u * 0.02f, platY - u * 0.014f, u * 0.016f, p)
        p.color = 0xFFD9A441.toInt()
        c.drawCircle(pivX - u * 0.03f, platY - u * 0.014f, u * 0.005f, p)
        c.drawCircle(pivX + u * 0.02f, platY - u * 0.014f, u * 0.005f, p)
        p.color = 0xFF1C1C22.toInt()
        val sx = pivX - u * 0.1f
        c.drawCircle(sx, platY - u * 0.01f, u * 0.01f, p)
        c.drawCircle(sx + u * 0.02f, platY - u * 0.01f, u * 0.01f, p)
        c.drawCircle(sx + u * 0.01f, platY - u * 0.027f, u * 0.01f, p)
        if (cooldown <= 0f) {
            val g = sin(t * 10f) * 0.5f + 0.5f
            p.color = ((150 + g * 105).toInt() shl 24) or 0xFFA030
            c.drawCircle(pivX - cos(angle) * u * 0.045f, pivY + sin(angle) * u * 0.045f - u * 0.012f, u * (0.004f + g * 0.003f), p)
        }
    }

    private fun drawWind(c: Canvas) {
        val u = host.u; val h = host.h
        val cx = u * 0.7f; val cy = h * 0.2f
        rf.set(cx - u * 0.13f, cy - u * 0.045f, cx + u * 0.13f, cy + u * 0.045f)
        p.color = 0x993B2414.toInt()
        c.drawRoundRect(rf, u * 0.02f, u * 0.02f, p)
        tp.textSize = u * 0.028f
        tp.color = 0xFFF6E7C1.toInt()
        c.drawText("WIND", cx, cy - u * 0.012f, tp)
        val maxW = u * 0.42f
        val frac = (wind / maxW).coerceIn(-1f, 1f)
        val len = frac * u * 0.11f
        sp.strokeWidth = u * 0.008f
        sp.color = if (abs(frac) > 0.6f) 0xFFE0482F.toInt() else 0xFFFFC94A.toInt()
        val ay = cy + u * 0.022f
        if (abs(len) < u * 0.006f) {
            p.color = sp.color
            c.drawCircle(cx, ay, u * 0.006f, p)
        } else {
            c.drawLine(cx - len * 0.2f, ay, cx + len, ay, sp)
            val d = if (len > 0f) 1f else -1f
            c.drawLine(cx + len, ay, cx + len - d * u * 0.015f, ay - u * 0.012f, sp)
            c.drawLine(cx + len, ay, cx + len - d * u * 0.015f, ay + u * 0.012f, sp)
        }
    }
}
