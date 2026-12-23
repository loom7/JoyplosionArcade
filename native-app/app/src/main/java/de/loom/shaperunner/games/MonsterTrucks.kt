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
import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.sin

/**
 * Monster Trucks – seitlich scrollender Arena-Rennspaß nach dem Prinzip von Spy Hunter / Road Fighter.
 * Der Truck fährt nach rechts über eine vierspurige Schlammpiste. Schrottautos plattwalzen = Punkte (Combo),
 * Betonbarrieren = Ende, Öllachen = kurzer Kontrollverlust, Rampen = Sprung (überspringt Barrieren).
 */
class MonsterTrucks : MiniGame() {
    override val info = GameInfo(11, "monstertrucks", "Monster Trucks", "Spy Hunter (1983)",
        "Wische hoch oder runter (oder tippe über/unter den Truck), um die Spur zu wechseln. Walze Schrottautos platt, meide Beton und Öl!",
        "Swipe up or down (or tap above/below the truck) to change lanes. Crush junk cars, avoid concrete and oil!")
    override val theme = Theme(0xFF140B06.toInt(), 0xDD2A1508.toInt(), 0xFFFFF1DC.toInt(), 0xFFFF6A00.toInt(), 0xFFFFD21A.toInt(),
        Typeface.create("sans-serif-condensed", Typeface.BOLD_ITALIC))
    override val song = Song(bpm = 132f, bpmMax = 172f, root = 52, scale = Scales.MIXOLYDIAN,
        progression = intArrayOf(0, 6, 3, 0, 0, 6, 3, 4),
        leadWave = Wave.SAW, bassWave = Wave.PULSE50, arpWave = Wave.PULSE25, drums = Drums.ROCK, bassStyle = BassStyle.ROOT8,
        swing = 0f, density = 0.6f, leadOctave = 1, echo = 0.15f, vibrato = 0.35f, seed = 23)
    override val sfx = arrayOf(
        SfxDef(Wave.NOISE, 420f, 55f, 0.28f, 0.35f, noise = 0.8f, crush = 0.6f),            // 0 Auto zerquetscht
        SfxDef(Wave.PULSE25, 660f, 660f, 0.22f, 0.22f, arp = intArrayOf(0, 4, 7, 12)),        // 1 Combo-Jingle
        SfxDef(Wave.SAW, 170f, 250f, 0.09f, 0.14f, crush = 0.3f),                             // 2 Spurwechsel (Motor)
        SfxDef(Wave.NOISE, 1900f, 800f, 0.55f, 0.2f, noise = 1f, vibrato = 0.7f),             // 3 Öl-Schleudern
        SfxDef(Wave.SAW, 140f, 620f, 0.38f, 0.27f, crush = 0.2f),                             // 4 Rampe / Sprung
        SfxDef(Wave.NOISE, 220f, 45f, 0.22f, 0.3f, noise = 0.9f),                             // 5 Landung
        SfxDef(Wave.NOISE, 650f, 35f, 0.85f, 0.45f, noise = 1f, crush = 0.8f),                // 6 Crash
        SfxDef(Wave.PULSE50, 880f, 880f, 0.3f, 0.22f, arp = intArrayOf(0, 7, 12, 19))         // 7 Barriere übersprungen
    )

    // ---------- Konstanten ----------
    private val LANES = 4
    private val MAXO = 40
    private val T_CAR = 0; private val T_BAR = 1; private val T_OIL = 2; private val T_RAMP = 3
    private val MAXP = 64

    // ---------- Zeichenwerkzeuge ----------
    private val pFill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val pSky = Paint()
    private val pCone = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pTrack = Paint()
    private val pFlame = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pGlow = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()
    private val bodyPath = Path()
    private val flamePath = Path()
    private val winPath = Path()
    private val barrierPath = Path()
    private val rampPath = Path()
    private val conePath = Path()

    private val carColors = intArrayOf(0xFF3E7C7A.toInt(), 0xFFA8432E.toInt(), 0xFFC9A030.toInt(), 0xFF6B7A3A.toInt(),
        0xFF6E4A8A.toInt(), 0xFF8A8F96.toInt())
    private val crowdColors = intArrayOf(0xFFE04A2A.toInt(), 0xFFF2C14E.toInt(), 0xFF3C8DDB.toInt(), 0xFFEEEEEE.toInt(),
        0xFF55B85A.toInt(), 0xFFD9632B.toInt(), 0xFF9A5BD0.toInt())

    private val ptsStr = Array(6) { "+${10 * it}" }
    private val comboStr = Array(6) { "COMBO x$it" }

    // ---------- Geometrie ----------
    private var trackTop = 0f; private var laneH = 0f; private var tx = 0f; private var r = 0f

    // ---------- Zustand ----------
    private var runT = 0f
    private var speed = 0f
    private var dist = 0f
    private var distPts = 0f
    private var rowAcc = 0f
    private var safeLane = 1
    private var rows = 0
    private var lane = 1
    private var tl = 1f
    private var spinT = 0f
    private var air = false
    private var airT = 0f
    private val airDur = 0.85f
    private var bounceT = 0f
    private var combo = 0
    private var comboT = 0f
    private var wheelA = 0f
    private var dead = false
    private var deadT = 0f
    private var tilt = 0f

    private val ox = FloatArray(MAXO); private val ol = IntArray(MAXO); private val ot = IntArray(MAXO)
    private val oOn = BooleanArray(MAXO); private val oHit = BooleanArray(MAXO); private val oCol = IntArray(MAXO)
    private val oSq = FloatArray(MAXO); private val oPh = FloatArray(MAXO)

    private val px = FloatArray(MAXP); private val py = FloatArray(MAXP); private val pvx = FloatArray(MAXP)
    private val pvy = FloatArray(MAXP); private val pl = FloatArray(MAXP); private val ps = FloatArray(MAXP)
    private var pNext = 0
    private var emitAcc = 0f

    // Schlamm-Deko
    private val mudX = FloatArray(24); private val mudY = FloatArray(24); private val mudR = FloatArray(24)

    // ---------- Touch ----------
    private var tId = -1
    private var tY0 = 0f
    private var tMoved = false

    override fun reset() {
        val u = host.u; val w = host.w; val h = host.h
        trackTop = h * 0.30f
        laneH = (h * 0.98f - trackTop) / LANES
        tx = w * 0.17f
        r = u * 0.068f

        runT = 0f; speed = u * 0.95f; dist = 0f; distPts = 0f; rowAcc = 0f; safeLane = 1; rows = 0
        lane = 2; tl = 2f; spinT = 0f; air = false; airT = 0f; bounceT = 0f; combo = 0; comboT = 0f
        wheelA = 0f; dead = false; deadT = 0f; tilt = 0f
        oOn.fill(false); pl.fill(0f); pNext = 0; emitAcc = 0f
        tId = -1

        for (i in 0 until 24) {
            mudX[i] = host.rnd.nextFloat() * (w + u * 0.5f)
            mudY[i] = trackTop + host.rnd.nextFloat() * (h - trackTop)
            mudR[i] = u * (0.02f + host.rnd.nextFloat() * 0.05f)
        }

        pSky.shader = LinearGradient(0f, 0f, 0f, trackTop, 0xFF05030C.toInt(), 0xFF2A1430.toInt(), Shader.TileMode.CLAMP)
        pTrack.shader = LinearGradient(0f, trackTop, 0f, h, 0xFF5A3A22.toInt(), 0xFF3A2414.toInt(), Shader.TileMode.CLAMP)
        pCone.shader = LinearGradient(0f, h * 0.04f, 0f, h, 0x66FFF4C8, 0x00FFF4C8, Shader.TileMode.CLAMP)
        pGlow.shader = RadialGradient(0f, 0f, u * 0.09f, 0xCCFFF6D0.toInt(), 0x00FFF6D0, Shader.TileMode.CLAMP)
        pFlame.shader = LinearGradient(u * 0.15f, 0f, -u * 0.14f, 0f,
            intArrayOf(0xFFFFF27A.toInt(), 0xFFFFB000.toInt(), 0xFFFF5A00.toInt(), 0xFFD01A10.toInt()),
            null, Shader.TileMode.CLAMP)

        // Lichtkegel (lokal: Spitze bei 0,0)
        conePath.reset()
        conePath.moveTo(-u * 0.04f, 0f); conePath.lineTo(u * 0.04f, 0f)
        conePath.lineTo(u * 0.55f, h); conePath.lineTo(-u * 0.25f, h); conePath.close()

        // Truck-Karosserie (lokal: Bodenlinie y=0, Mitte x=0)
        bodyPath.reset()
        bodyPath.moveTo(-u * 0.155f, -u * 0.108f)
        bodyPath.lineTo(-u * 0.158f, -u * 0.165f)
        bodyPath.lineTo(-u * 0.035f, -u * 0.165f)
        bodyPath.lineTo(-u * 0.02f, -u * 0.225f)
        bodyPath.lineTo(u * 0.06f, -u * 0.225f)
        bodyPath.lineTo(u * 0.09f, -u * 0.17f)
        bodyPath.quadTo(u * 0.15f, -u * 0.168f, u * 0.162f, -u * 0.145f)
        bodyPath.lineTo(u * 0.165f, -u * 0.108f)
        bodyPath.close()

        winPath.reset()
        winPath.moveTo(-u * 0.008f, -u * 0.168f)
        winPath.lineTo(u * 0.003f, -u * 0.215f)
        winPath.lineTo(u * 0.053f, -u * 0.215f)
        winPath.lineTo(u * 0.077f, -u * 0.17f)
        winPath.close()

        // Flammen-Lackierung: Zungen lecken von vorne nach hinten
        flamePath.reset()
        flamePath.moveTo(u * 0.16f, -u * 0.112f)
        flamePath.lineTo(-u * 0.06f, -u * 0.112f)
        flamePath.quadTo(-u * 0.10f, -u * 0.118f, -u * 0.145f, -u * 0.128f)
        flamePath.quadTo(-u * 0.08f, -u * 0.13f, -u * 0.05f, -u * 0.138f)
        flamePath.quadTo(-u * 0.10f, -u * 0.15f, -u * 0.13f, -u * 0.158f)
        flamePath.quadTo(-u * 0.05f, -u * 0.152f, u * 0.0f, -u * 0.146f)
        flamePath.quadTo(-u * 0.02f, -u * 0.158f, -u * 0.03f, -u * 0.168f)
        flamePath.quadTo(u * 0.04f, -u * 0.16f, u * 0.08f, -u * 0.15f)
        flamePath.quadTo(u * 0.12f, -u * 0.152f, u * 0.16f, -u * 0.14f)
        flamePath.close()

        // Betonbarriere (Jersey-Profil)
        barrierPath.reset()
        barrierPath.moveTo(-u * 0.085f, 0f)
        barrierPath.lineTo(-u * 0.07f, -u * 0.035f)
        barrierPath.lineTo(-u * 0.04f, -u * 0.05f)
        barrierPath.lineTo(-u * 0.035f, -u * 0.12f)
        barrierPath.lineTo(u * 0.035f, -u * 0.12f)
        barrierPath.lineTo(u * 0.04f, -u * 0.05f)
        barrierPath.lineTo(u * 0.07f, -u * 0.035f)
        barrierPath.lineTo(u * 0.085f, 0f)
        barrierPath.close()

        // Rampe: niedrig links (Truck kommt von links), hoch rechts
        rampPath.reset()
        rampPath.moveTo(-u * 0.11f, 0f)
        rampPath.quadTo(u * 0.02f, -u * 0.02f, u * 0.1f, -u * 0.085f)
        rampPath.lineTo(u * 0.11f, 0f)
        rampPath.close()
    }

    private fun groundY(laneF: Float) = trackTop + laneH * (laneF + 0.5f) + laneH * 0.32f

    private fun diff(): Float = ((speed / host.u - 0.95f) / 1.4f).coerceIn(0f, 1f)

    override fun intensity(): Float = diff()

    private fun changeLane(d: Int) {
        if (dead || spinT > 0f) return
        val n = (lane + d).coerceIn(0, LANES - 1)
        if (n != lane) { lane = n; host.sfx(2) }
    }

    private fun freeSlot(): Int { for (i in 0 until MAXO) if (!oOn[i]) return i; return -1 }

    private fun spawn(type: Int, ln: Int, x: Float) {
        val i = freeSlot(); if (i < 0) return
        oOn[i] = true; ot[i] = type; ol[i] = ln; ox[i] = x; oHit[i] = false
        oCol[i] = host.rnd.nextInt(carColors.size); oSq[i] = 1f; oPh[i] = host.rnd.nextFloat() * 6.28f
    }

    private fun spawnRow() {
        val u = host.u
        val d = diff()
        rows++
        val x0 = host.w + u * 0.25f
        // sicherer Pfad: höchstens eine Spur Versatz zur vorherigen Reihe
        safeLane = (safeLane + host.rnd.nextInt(3) - 1).coerceIn(0, LANES - 1)
        val pBar = if (rows < 4) 0f else 0.22f + 0.38f * d
        var bars = 0
        val maxBars = if (d < 0.25f) 1 else if (d < 0.6f) 2 else 3
        for (ln in 0 until LANES) {
            val x = x0 + (host.rnd.nextFloat() - 0.5f) * u * 0.18f
            val rv = host.rnd.nextFloat()
            if (ln == safeLane) {
                if (rv < 0.55f) spawn(T_CAR, ln, x)
                else if (rv < 0.63f && rows > 6) spawn(T_RAMP, ln, x)
                continue
            }
            if (rv < pBar && bars < maxBars) { spawn(T_BAR, ln, x); bars++ }
            else if (rv < pBar + 0.3f) spawn(T_CAR, ln, x)
            else if (rv < pBar + 0.3f + 0.08f + 0.08f * d && rows > 5) spawn(T_OIL, ln, x)
            else if (rv < pBar + 0.3f + 0.16f + 0.08f * d && rows > 6) spawn(T_RAMP, ln, x)
        }
    }

    private fun emit(x: Float, y: Float, vx: Float, vy: Float, size: Float) {
        val i = pNext; pNext = (pNext + 1) % MAXP
        px[i] = x; py[i] = y; pvx[i] = vx; pvy[i] = vy; pl[i] = 0.5f + host.rnd.nextFloat() * 0.3f; ps[i] = size
    }

    private fun mudSplash(x: Float, y: Float, n: Int, power: Float) {
        val u = host.u
        for (k in 0 until n) emit(x, y, -u * (0.2f + host.rnd.nextFloat() * 0.8f) * power,
            -u * (0.3f + host.rnd.nextFloat() * 0.9f) * power, u * (0.008f + host.rnd.nextFloat() * 0.014f))
    }

    override fun update(dt: Float) {
        if (dead) return
        val u = host.u
        runT += dt
        speed = u * (0.95f + 1.35f * (1f - exp(-runT / 55f)) + 0.003f * runT)
        val move = speed * dt
        dist += move
        wheelA += move / r * 57.3f

        // Fahrpunkte
        distPts += move
        while (distPts >= u * 1.2f) { distPts -= u * 1.2f; host.addScore(1) }

        // Spur
        val target = lane.toFloat()
        val dl = target - tl
        val step = 7.5f * dt
        tl = if (abs(dl) <= step) target else tl + (if (dl > 0) step else -step)

        if (spinT > 0f) { spinT -= dt; if (spinT < 0f) spinT = 0f }
        if (bounceT > 0f) bounceT -= dt
        if (comboT > 0f) { comboT -= dt; if (comboT <= 0f) combo = 0 }
        tilt = if (spinT > 0f) sin(runT * 26f) * 0.22f * min(1f, spinT * 1.5f) else 0f

        val gy = groundY(tl)
        if (air) {
            airT += dt
            if (airT >= airDur) {
                air = false; host.sfx(5); host.shake(0.35f)
                mudSplash(tx, gy, 10, 1.2f)
            }
        }

        // Schlammspritzer
        if (!air) {
            emitAcc += dt * (14f + 22f * diff())
            while (emitAcc >= 1f) { emitAcc -= 1f
                emit(tx - u * 0.1f, gy - u * 0.01f, -u * (0.4f + host.rnd.nextFloat() * 0.6f), -u * (0.15f + host.rnd.nextFloat() * 0.45f),
                    u * (0.006f + host.rnd.nextFloat() * 0.01f)) }
        }
        for (i in 0 until MAXP) if (pl[i] > 0f) {
            pl[i] -= dt; pvy[i] += u * 2.4f * dt
            px[i] += (pvx[i] - speed * 0.3f) * dt; py[i] += pvy[i] * dt
        }

        // Spawns (Schonfrist 1.6 s)
        if (runT > 1.6f) {
            rowAcc += move
            val gapT = 1.25f - 0.6f * diff()
            if (rowAcc >= speed * gapT) { rowAcc = 0f; spawnRow() }
        }

        // Objekte
        val halfT = u * 0.15f
        for (i in 0 until MAXO) if (oOn[i]) {
            ox[i] -= move
            if (ot[i] == T_CAR && oHit[i] && oSq[i] > 0.28f) oSq[i] = (oSq[i] - dt * 6f).coerceAtLeast(0.28f)
            if (ox[i] < -u * 0.4f) { oOn[i] = false; continue }
            if (oHit[i]) continue
            if (abs(tl - ol[i]) > 0.45f) continue
            val half = when (ot[i]) { T_CAR -> u * 0.09f; T_BAR -> u * 0.07f; T_OIL -> u * 0.08f; else -> u * 0.08f }
            if (abs(ox[i] - tx) > (halfT + half) * 0.78f) continue
            when (ot[i]) {
                T_BAR -> {
                    if (air) {
                        oHit[i] = true; host.addScore(15); host.sfx(7)
                        host.popup(ox[i], gy - u * 0.32f, "CLEAR +15", theme.accent2)
                    } else {
                        dead = true
                        host.sfx(6); host.shake(1f)
                        host.burst(tx + u * 0.12f, gy - u * 0.1f, theme.accent, 40)
                        host.burst(ox[i], gy - u * 0.06f, 0xFFB8B2A8.toInt(), 28)
                        host.gameOver()
                        return
                    }
                }
                T_CAR -> {
                    if (air) continue
                    oHit[i] = true
                    combo = if (comboT > 0f) min(combo + 1, 5) else 1
                    comboT = 2.4f
                    val pts = 10 * combo
                    host.addScore(pts); host.sfx(0)
                    if (combo >= 2) host.sfx(1)
                    host.shake(0.25f + 0.05f * combo)
                    host.burst(ox[i], gy - u * 0.05f, carColors[oCol[i]], 22)
                    host.popup(ox[i], gy - u * 0.28f, ptsStr[combo], theme.accent2)
                    if (combo >= 2) host.popup(ox[i], gy - u * 0.38f, comboStr[combo], theme.accent)
                    bounceT = 0.3f
                    mudSplash(ox[i], gy, 6, 0.8f)
                }
                T_OIL -> {
                    if (air) continue
                    oHit[i] = true
                    spinT = 1.1f; host.sfx(3); host.shake(0.2f)
                    host.popup(tx, gy - u * 0.3f, "OIL!", 0xFF9AE6FF.toInt())
                }
                T_RAMP -> {
                    if (air) continue
                    oHit[i] = true
                    air = true; airT = 0f; host.sfx(4)
                    host.addScore(20)
                    host.popup(tx, gy - u * 0.34f, "BIG AIR +20", theme.accent)
                }
            }
        }
    }

    // ================= Rendering =================

    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h
        val t = host.time

        // Himmel
        c.drawRect(0f, 0f, w, trackTop, pSky)
        // Flutlichtmasten
        for (k in 0 until 3) {
            val lx = w * (0.12f + 0.36f * k)
            pFill.color = 0xFF2A2630.toInt()
            c.drawRect(lx - u * 0.008f, h * 0.06f, lx + u * 0.008f, h * 0.2f, pFill)
            c.save(); c.translate(lx, h * 0.05f)
            c.drawPath(conePath, pCone)
            c.drawCircle(0f, 0f, u * 0.09f, pGlow)
            pFill.color = 0xFF3A3640.toInt(); rect.set(-u * 0.05f, -u * 0.025f, u * 0.05f, u * 0.02f)
            c.drawRoundRect(rect, u * 0.006f, u * 0.006f, pFill)
            pFill.color = 0xFFFFF8E0.toInt()
            for (a in 0 until 4) for (b in 0 until 2) c.drawCircle(-u * 0.034f + a * u * 0.023f, -u * 0.011f + b * u * 0.02f, u * 0.008f, pFill)
            c.restore()
        }

        // Tribünen mit Publikum (langsame Parallaxe)
        val sTop = h * 0.15f
        pFill.color = 0xFF1C1218.toInt(); c.drawRect(0f, sTop, w, trackTop, pFill)
        val sp = u * 0.032f
        val off = dist * 0.25f
        val k0 = floor(off / sp).toInt()
        val fr = off - k0 * sp
        val nHeads = (w / sp).toInt() + 2
        for (row in 0 until 3) {
            val ry = sTop + u * 0.025f + row * u * 0.035f
            pFill.color = 0xFF2C1E26.toInt(); c.drawRect(0f, ry + u * 0.006f, w, ry + u * 0.02f, pFill)
            for (i in 0 until nHeads) {
                val idx = i + k0 + row * 3
                val hx = i * sp - fr + (row and 1) * sp * 0.5f
                val jump = if (((idx * 7 + row) % 5) == 0) abs(sin(t * 9f + idx)) * u * 0.008f * (1f + diff()) else 0f
                pFill.color = crowdColors[((idx % crowdColors.size) + crowdColors.size) % crowdColors.size]
                c.drawCircle(hx, ry - jump, u * 0.009f, pFill)
            }
        }
        // Blitzlichter
        if (host.rnd.nextFloat() < 0.25f) {
            pFill.color = Color.WHITE
            c.drawCircle(host.rnd.nextFloat() * w, sTop + host.rnd.nextFloat() * (trackTop - sTop - u * 0.03f), u * 0.006f, pFill)
        }
        // Bande rot/weiß
        val bh = u * 0.022f
        val bOff = dist % (u * 0.12f)
        pFill.color = 0xFFEDE6DA.toInt(); c.drawRect(0f, trackTop - bh, w, trackTop, pFill)
        pFill.color = 0xFFD0251A.toInt()
        var bx = -bOff
        while (bx < w) { c.drawRect(bx, trackTop - bh, bx + u * 0.06f, trackTop, pFill); bx += u * 0.12f }

        // Piste
        c.drawRect(0f, trackTop, w, h, pTrack)
        pFill.color = 0x40261408
        val span = w + u * 0.5f
        for (i in 0 until 24) {
            var mx = (mudX[i] - dist) % span; if (mx < 0f) mx += span
            rect.set(mx - mudR[i] * 1.8f - u * 0.25f, mudY[i] - mudR[i] * 0.5f, mx + mudR[i] * 1.8f - u * 0.25f, mudY[i] + mudR[i] * 0.5f)
            c.drawOval(rect, pFill)
        }
        // Reifenspuren je Spur
        pFill.color = 0x22000000
        for (ln in 0 until LANES) {
            val gy = groundY(ln.toFloat())
            c.drawRect(0f, gy - u * 0.012f, w, gy + u * 0.006f, pFill)
        }
        // Spurtrenner (gestrichelt)
        pStroke.color = 0x66F4E2C0; pStroke.strokeWidth = u * 0.008f
        val dSp = u * 0.2f
        val dOff = dist % dSp
        for (b in 1 until LANES) {
            val y = trackTop + laneH * b
            var x = -dOff
            while (x < w) { c.drawLine(x, y, x + dSp * 0.5f, y, pStroke); x += dSp }
        }

        // flache Objekte zuerst (Öl, Rampen)
        for (i in 0 until MAXO) if (oOn[i] && (ot[i] == T_OIL || ot[i] == T_RAMP)) {
            val gy = groundY(ol[i].toFloat())
            if (ot[i] == T_OIL) drawOil(c, ox[i], gy, oPh[i] + t) else drawRamp(c, ox[i], gy)
        }

        // Partikel (Schlamm)
        pFill.color = 0xFF6A4426.toInt()
        for (i in 0 until MAXP) if (pl[i] > 0f) c.drawCircle(px[i], py[i], ps[i], pFill)

        // Spuren von oben nach unten: Autos, Barrieren, Truck
        val truckLane = floor(tl + 0.5f).toInt()
        for (ln in 0 until LANES) {
            val gy = groundY(ln.toFloat())
            for (i in 0 until MAXO) if (oOn[i] && ol[i] == ln) {
                if (ot[i] == T_CAR) drawCar(c, ox[i], gy, i) else if (ot[i] == T_BAR) drawBarrier(c, ox[i], gy, t)
            }
            if (ln == truckLane) drawTruck(c, t)
        }

        // Kontrollverlust-Hinweis
        if (spinT > 0f) {
            pStroke.color = 0xAA9AE6FF.toInt(); pStroke.strokeWidth = u * 0.006f
            val gy = groundY(tl)
            c.drawCircle(tx, gy - u * 0.12f, u * (0.2f + 0.03f * sin(t * 20f)), pStroke)
        }
    }

    private fun drawOil(c: Canvas, x: Float, gy: Float, ph: Float) {
        val u = host.u
        pFill.color = 0xF0101014.toInt()
        rect.set(x - u * 0.1f, gy - u * 0.04f, x + u * 0.1f, gy + u * 0.012f); c.drawOval(rect, pFill)
        rect.set(x - u * 0.06f, gy - u * 0.055f, x + u * 0.03f, gy - u * 0.015f); c.drawOval(rect, pFill)
        pFill.color = (0x70000000 or (if (sin(ph * 2f) > 0f) 0x9A5BFF else 0x3FD8E0))
        rect.set(x - u * 0.05f, gy - u * 0.03f, x + u * 0.02f, gy - u * 0.012f); c.drawOval(rect, pFill)
        pFill.color = 0x50FFE066
        rect.set(x + u * 0.01f, gy - u * 0.022f, x + u * 0.06f, gy - u * 0.008f); c.drawOval(rect, pFill)
    }

    private fun drawRamp(c: Canvas, x: Float, gy: Float) {
        val u = host.u
        c.save(); c.translate(x, gy)
        pFill.color = 0xFF2E2A28.toInt()
        c.drawPath(rampPath, pFill)
        pStroke.color = 0xFFFFD21A.toInt(); pStroke.strokeWidth = u * 0.01f
        c.drawLine(-u * 0.04f, -u * 0.012f, -u * 0.015f, -u * 0.03f, pStroke)
        c.drawLine(-u * 0.015f, -u * 0.03f, -u * 0.04f, -u * 0.048f + u * 0.018f * 0f + u * 0.006f, pStroke)
        c.drawLine(u * 0.02f, -u * 0.025f, u * 0.045f, -u * 0.045f, pStroke)
        c.drawLine(u * 0.045f, -u * 0.045f, u * 0.025f, -u * 0.062f + u * 0.012f, pStroke)
        pStroke.color = 0xFFFF6A00.toInt(); pStroke.strokeWidth = u * 0.007f
        c.drawLine(-u * 0.1f, -u * 0.002f, u * 0.1f, -u * 0.083f, pStroke)
        c.restore()
    }

    private fun drawBarrier(c: Canvas, x: Float, gy: Float, t: Float) {
        val u = host.u
        c.save(); c.translate(x, gy)
        pFill.color = 0x55000000
        rect.set(-u * 0.1f, -u * 0.012f, u * 0.1f, u * 0.012f); c.drawOval(rect, pFill)
        pFill.color = 0xFFB8B2A8.toInt(); c.drawPath(barrierPath, pFill)
        pFill.color = 0xFF8E887E.toInt(); c.drawRect(-u * 0.085f, -u * 0.01f, u * 0.085f, 0f, pFill)
        // Warnstreifen
        pFill.color = 0xFF1A1A1A.toInt(); c.drawRect(-u * 0.035f, -u * 0.105f, u * 0.035f, -u * 0.075f, pFill)
        pFill.color = 0xFFFFC400.toInt()
        for (k in 0 until 3) {
            val sx = -u * 0.035f + k * u * 0.025f
            c.drawRect(sx, -u * 0.105f, sx + u * 0.012f, -u * 0.075f, pFill)
        }
        // Blinklicht
        val on = sin(t * 10f) > 0f
        pFill.color = if (on) 0xFFFF2A1A.toInt() else 0xFF601008.toInt()
        c.drawCircle(0f, -u * 0.128f, u * 0.01f, pFill)
        if (on) { pFill.color = 0x55FF2A1A; c.drawCircle(0f, -u * 0.128f, u * 0.025f, pFill) }
        c.restore()
    }

    private fun drawCar(c: Canvas, x: Float, gy: Float, i: Int) {
        val u = host.u
        val sq = oSq[i]
        c.save(); c.translate(x, gy)
        pFill.color = 0x44000000
        rect.set(-u * 0.1f, -u * 0.01f, u * 0.1f, u * 0.01f); c.drawOval(rect, pFill)
        c.scale(1f + (1f - sq) * 0.3f, sq)
        // Räder
        pFill.color = 0xFF151515.toInt()
        c.drawCircle(-u * 0.055f, -u * 0.026f, u * 0.026f, pFill)
        c.drawCircle(u * 0.055f, -u * 0.026f, u * 0.026f, pFill)
        pFill.color = 0xFF5A5A5A.toInt()
        c.drawCircle(-u * 0.055f, -u * 0.026f, u * 0.01f, pFill)
        c.drawCircle(u * 0.055f, -u * 0.026f, u * 0.01f, pFill)
        // Karosserie
        val col = carColors[oCol[i]]
        pFill.color = col
        rect.set(-u * 0.09f, -u * 0.085f, u * 0.09f, -u * 0.03f); c.drawRoundRect(rect, u * 0.012f, u * 0.012f, pFill)
        rect.set(-u * 0.052f, -u * 0.125f, u * 0.035f, -u * 0.08f); c.drawRoundRect(rect, u * 0.014f, u * 0.014f, pFill)
        // Fenster (eins kaputt)
        pFill.color = 0xFF9FC4CC.toInt()
        c.drawRect(-u * 0.043f, -u * 0.117f, -u * 0.01f, -u * 0.088f, pFill)
        pFill.color = 0xFF2A2A2A.toInt()
        c.drawRect(-u * 0.004f, -u * 0.117f, u * 0.026f, -u * 0.088f, pFill)
        // Rost
        pFill.color = 0xCC7A3A16.toInt()
        c.drawCircle(-u * 0.06f, -u * 0.06f, u * 0.012f, pFill)
        c.drawCircle(u * 0.03f, -u * 0.045f, u * 0.009f, pFill)
        c.drawCircle(u * 0.07f, -u * 0.07f, u * 0.007f, pFill)
        // Scheinwerfer
        pFill.color = 0xFFE8E0B0.toInt(); c.drawRect(u * 0.08f, -u * 0.075f, u * 0.09f, -u * 0.062f, pFill)
        c.restore()
        if (oHit[i]) {
            // Funken/Splitter auf platten Autos
            pFill.color = 0xFFFFD21A.toInt()
            c.drawCircle(x - u * 0.06f, gy - u * 0.04f, u * 0.005f, pFill)
            c.drawCircle(x + u * 0.05f, gy - u * 0.045f, u * 0.004f, pFill)
        }
    }

    private fun drawWheel(c: Canvas, x: Float, y: Float) {
        val u = host.u
        c.save(); c.translate(x, y); c.rotate(wheelA)
        pFill.color = 0xFF0E0E0E.toInt(); c.drawCircle(0f, 0f, r, pFill)
        // Profilstollen
        pFill.color = 0xFF262626.toInt()
        for (k in 0 until 10) {
            c.drawRect(r * 0.82f, -r * 0.12f, r * 1.07f, r * 0.12f, pFill)
            c.rotate(36f)
        }
        pFill.color = 0xFF1C1C1C.toInt(); c.drawCircle(0f, 0f, r * 0.78f, pFill)
        pFill.color = 0xFFB0B4BA.toInt(); c.drawCircle(0f, 0f, r * 0.45f, pFill)
        pStroke.color = 0xFF55585E.toInt(); pStroke.strokeWidth = u * 0.006f
        for (k in 0 until 5) { c.drawLine(0f, 0f, r * 0.42f, 0f, pStroke); c.rotate(72f) }
        pFill.color = 0xFFFF6A00.toInt(); c.drawCircle(0f, 0f, r * 0.13f, pFill)
        c.restore()
    }

    private fun drawTruck(c: Canvas, t: Float) {
        val u = host.u
        val gy = groundY(tl)
        val airH = if (air) sin(Math.PI.toFloat() * (airT / airDur)) * u * 0.2f else 0f
        val bob = if (bounceT > 0f) -abs(sin(bounceT * 20f)) * u * 0.025f else sin(t * 30f) * u * 0.003f
        // Schatten
        val sh = 1f - airH / (u * 0.3f)
        pFill.color = 0x66000000
        rect.set(tx - u * 0.17f * sh, gy - u * 0.014f, tx + u * 0.17f * sh, gy + u * 0.014f); c.drawOval(rect, pFill)

        c.save()
        c.translate(tx, gy - airH)
        var rot = tilt * 57.3f
        if (air) rot -= sin(Math.PI.toFloat() * (airT / airDur)) * 8f - 4f * (airT / airDur)
        if (dead) rot = -25f
        c.rotate(rot, 0f, -u * 0.1f)

        // Räder
        drawWheel(c, -u * 0.1f, -r)
        drawWheel(c, u * 0.1f, -r)

        val by = bob
        c.save(); c.translate(0f, by)
        // Fahrwerk / Federn
        pStroke.color = 0xFFFFD21A.toInt(); pStroke.strokeWidth = u * 0.008f
        c.drawLine(-u * 0.1f, -r, -u * 0.08f, -u * 0.108f, pStroke)
        c.drawLine(u * 0.1f, -r, u * 0.08f, -u * 0.108f, pStroke)
        pFill.color = 0xFF2A2A2E.toInt()
        c.drawRect(-u * 0.13f, -u * 0.115f, u * 0.13f, -u * 0.1f, pFill)
        // Karosserie
        pFill.color = 0xFF14182E.toInt(); c.drawPath(bodyPath, pFill)
        c.drawPath(flamePath, pFlame)
        pFill.color = 0xFF7FD4FF.toInt(); c.drawPath(winPath, pFill)
        pFill.color = 0x55FFFFFF; c.drawRect(u * 0.008f, -u * 0.21f, u * 0.02f, -u * 0.175f, pFill)
        // Überrollbügel + Ladefläche
        pStroke.color = 0xFFC8CCD2.toInt(); pStroke.strokeWidth = u * 0.007f
        c.drawLine(-u * 0.04f, -u * 0.165f, -u * 0.06f, -u * 0.2f, pStroke)
        c.drawLine(-u * 0.06f, -u * 0.2f, -u * 0.12f, -u * 0.2f, pStroke)
        c.drawLine(-u * 0.12f, -u * 0.2f, -u * 0.135f, -u * 0.165f, pStroke)
        // Auspuffrohre
        pFill.color = 0xFFB0B4BA.toInt()
        c.drawRect(-u * 0.03f, -u * 0.245f, -u * 0.02f, -u * 0.165f, pFill)
        val inten = diff()
        if (inten > 0.15f && !dead) {
            val fl = u * (0.02f + 0.03f * inten) * (0.7f + 0.3f * sin(t * 40f))
            pFill.color = 0xFFFF7A00.toInt(); c.drawCircle(-u * 0.025f, -u * 0.25f - fl * 0.4f, fl * 0.6f, pFill)
            pFill.color = 0xFFFFE066.toInt(); c.drawCircle(-u * 0.025f, -u * 0.25f - fl * 0.2f, fl * 0.3f, pFill)
        }
        // Scheinwerfer + Lichtstrahl
        pFill.color = 0xFFFFF4B0.toInt(); c.drawCircle(u * 0.158f, -u * 0.13f, u * 0.01f, pFill)
        pFill.color = 0x22FFF4B0
        rect.set(u * 0.16f, -u * 0.16f, u * 0.5f, -u * 0.1f); c.drawOval(rect, pFill)
        // Stoßstange
        pFill.color = 0xFFC8CCD2.toInt()
        c.drawRect(u * 0.15f, -u * 0.115f, u * 0.175f, -u * 0.1f, pFill)
        c.restore()
        c.restore()
    }

    // ================= Touch =================

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (tId != -1) return
        tId = id; tY0 = y; tMoved = false
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != tId) return
        val th = laneH * 0.45f
        val dy = y - tY0
        if (dy > th) { changeLane(1); tY0 += th; tMoved = true }
        else if (dy < -th) { changeLane(-1); tY0 -= th; tMoved = true }
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id != tId) return
        tId = -1
        if (!tMoved) {
            val ty = groundY(tl) - host.u * 0.1f
            if (y < ty - laneH * 0.25f) changeLane(-1) else if (y > ty + laneH * 0.25f) changeLane(1)
        }
    }
}
