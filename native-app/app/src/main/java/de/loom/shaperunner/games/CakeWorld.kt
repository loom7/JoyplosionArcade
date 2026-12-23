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
import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Cakeworld – Torten, Cupcakes, Donuts und Erdbeeren fliegen im Bogen hoch; Wischen schneidet sie.
 * Verbrannte Rauch-Kuchen nicht anschneiden, drei heruntergefallene Kuchen beenden die Runde.
 * Inspiriert von Fruit Ninja (2010).
 */
class CakeWorld : MiniGame() {

    override val info = GameInfo(
        13, "cakeworld", "Cakeworld", "Fruit Ninja (2010)",
        "Wische über die fliegenden Kuchen – aber nie über verbrannte!",
        "Swipe across the flying cakes – but never the burnt ones!"
    )

    override val theme = Theme(
        0xFFFFE3EE.toInt(), 0xE6FFF4F8.toInt(), 0xFF7A2E4A.toInt(),
        0xFFFF4F9A.toInt(), 0xFF2FB8A0.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 152f, bpmMax = 192f, root = 60, scale = Scales.MAJOR,
        progression = intArrayOf(0, 4, 4, 0, 0, 3, 4, 0),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.SINE,
        drums = Drums.ROCK, bassStyle = BassStyle.OOMPAH,
        swing = 0f, density = 0.7f, leadOctave = 1, echo = 0.05f, vibrato = 0.15f, seed = 21
    )

    override val sfx = arrayOf(
        SfxDef(Wave.NOISE, 3200f, 900f, 0.14f, 0.16f, noise = 1f),                                  // 0 Wisch
        SfxDef(Wave.SINE, 900f, 260f, 0.16f, 0.3f, noise = 0.35f),                                   // 1 Schnitt/Sahne
        SfxDef(Wave.PULSE25, 784f, 784f, 0.42f, 0.26f, arp = intArrayOf(0, 4, 7, 12, 16, 19)),       // 2 Combo
        SfxDef(Wave.PULSE50, 440f, 110f, 0.35f, 0.28f, vibrato = 0.4f),                              // 3 Kuchen fällt
        SfxDef(Wave.NOISE, 900f, 40f, 0.9f, 0.45f, noise = 1f, crush = 0.6f),                        // 4 Rauchbombe
        SfxDef(Wave.TRI, 180f, 420f, 0.12f, 0.12f),                                                  // 5 Abschuss
        SfxDef(Wave.SINE, 1046f, 1046f, 0.5f, 0.28f, arp = intArrayOf(0, 7, 12, 19, 24), vibrato = 0.3f), // 6 Goldkuchen
        SfxDef(Wave.PULSE12, 330f, 82f, 0.8f, 0.3f, arp = intArrayOf(7, 4, 0, -5))                   // 7 Ende
    )

    // ---------------------------------------------------------------- Typen
    private val T_CUP = 0; private val T_TORTE = 1; private val T_BERRY = 2; private val T_DONUT = 3
    private val T_GOLD = 4; private val T_BOMB = 5

    // ---------------------------------------------------------------- Farben
    private val cCream = 0xFFFFF6E6.toInt()
    private val cBerry = 0xFFE8304A.toInt()
    private val cBerryDark = 0xFFB01E36.toInt()
    private val cLeaf = 0xFF3DBB5C.toInt()
    private val cChoco = 0xFF6B3A2A.toInt()
    private val cGold = 0xFFFFC93C.toInt()
    private val cDough = 0xFFE0A262.toInt()
    private val cBurnt = 0xFF2B1B17.toInt()
    private val frostCols = intArrayOf(0xFFFF8FC0.toInt(), 0xFF8FE3C8.toInt(), 0xFFC7A6FF.toInt(), 0xFFFFF1B8.toInt())
    private val wrapCols = intArrayOf(0xFF6FD0E8.toInt(), 0xFFFFD45C.toInt(), 0xFFFF9FB8.toInt(), 0xFFB79CF2.toInt())
    private val torteCols = intArrayOf(0xFFFF9EC4.toInt(), 0xFF8A4B35.toInt(), 0xFF9EE6CF.toInt(), 0xFFFFE27A.toInt())
    private val icingCols = intArrayOf(0xFFFF6FAE.toInt(), 0xFF7B4430.toInt(), 0xFFFFFFFF.toInt(), 0xFF9AD8FF.toInt())
    private val sprinkleCols = intArrayOf(0xFFFF3B6B.toInt(), 0xFF35C6F4.toInt(), 0xFFFFE14D.toInt(), 0xFF6BE07A.toInt(), 0xFFB66BFF.toInt(), 0xFFFFFFFF.toInt())
    private val sprX = floatArrayOf(-0.45f, 0.3f, -0.1f, 0.5f, -0.3f, 0.15f, 0.42f, -0.55f)
    private val sprY = floatArrayOf(-0.2f, -0.45f, -0.6f, -0.05f, -0.42f, -0.15f, -0.3f, -0.02f)
    private val sprA = floatArrayOf(20f, -40f, 75f, 10f, -70f, 45f, -15f, 60f)

    // ---------------------------------------------------------------- Zeichenwerkzeuge
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val ps = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val bgPaint = Paint()
    private val glowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val path2 = Path()
    private val hillPath = Path()
    private val hillPath2 = Path()
    private val rf = RectF()

    // ---------------------------------------------------------------- Kuchen
    private val N = 18
    private val cx = FloatArray(N); private val cy = FloatArray(N)
    private val cvx = FloatArray(N); private val cvy = FloatArray(N)
    private val crot = FloatArray(N); private val cvrot = FloatArray(N)
    private val cr = FloatArray(N); private val ctype = IntArray(N); private val cvar = IntArray(N)
    private val con = BooleanArray(N); private val cage = FloatArray(N)

    // ---------------------------------------------------------------- Hälften
    private val P = 40
    private val px = FloatArray(P); private val py = FloatArray(P)
    private val pvx = FloatArray(P); private val pvy = FloatArray(P)
    private val prot = FloatArray(P); private val pvrot = FloatArray(P)
    private val pcut = FloatArray(P); private val pcake = FloatArray(P)
    private val ptype = IntArray(P); private val pvar = IntArray(P); private val pside = IntArray(P)
    private val pr = FloatArray(P); private val pon = BooleanArray(P)

    // ---------------------------------------------------------------- Sahne-Spritzer
    private val S = 24
    private val sx = FloatArray(S); private val sy = FloatArray(S); private val sr = FloatArray(S)
    private val scol = IntArray(S); private val slife = FloatArray(S); private val sseed = FloatArray(S)
    private val son = BooleanArray(S)
    private var sNext = 0

    // ---------------------------------------------------------------- Schnittspur
    private val TN = 24
    private val tx = FloatArray(TN); private val ty = FloatArray(TN); private val tt = FloatArray(TN)
    private var tHead = 0
    private var tCount = 0

    // ---------------------------------------------------------------- Zustand
    private var fingerId = -1
    private var lastX = 0f; private var lastY = 0f
    private var lastSwoosh = -1f
    private var comboCount = 0; private var comboTimer = 0f
    private var comboX = 0f; private var comboY = 0f
    private var misses = 0
    private var missFlash = 0f
    private var dead = false; private var deathTimer = 0f; private var overCalled = false
    private var bombFlash = 0f; private var bombX = 0f; private var bombY = 0f
    private var elapsed = 0f
    private var waveTimer = 0f; private var waveLeft = 0; private var staggerTimer = 0f
    private var waveBombs = 0
    private var g = 1f
    private var clock = 0f

    override fun reset() {
        val w = host.w; val h = host.h; val u = host.u
        con.fill(false); pon.fill(false); son.fill(false)
        tCount = 0; tHead = 0; fingerId = -1; lastSwoosh = -1f
        comboCount = 0; comboTimer = 0f; misses = 0; missFlash = 0f
        dead = false; deathTimer = 0f; overCalled = false; bombFlash = 0f
        elapsed = 0f; clock = 0f
        waveTimer = 1.3f; waveLeft = 0; staggerTimer = 0f; waveBombs = 0
        g = u * 1.7f
        bgPaint.shader = LinearGradient(0f, 0f, 0f, h, intArrayOf(0xFFFFD3E6.toInt(), 0xFFFFE6F0.toInt(), 0xFFFFF5DD.toInt()), null, Shader.TileMode.CLAMP)
        glowPaint.shader = RadialGradient(0f, 0f, 1f, intArrayOf(0x88FF2020.toInt(), 0x00FF2020), null, Shader.TileMode.CLAMP)
        // Torten-Hügel im Hintergrund (statisch)
        hillPath.reset()
        hillPath.moveTo(0f, h)
        var x = 0f
        hillPath.lineTo(0f, h * 0.72f)
        while (x < w) {
            val nx = x + u * 0.5f
            hillPath.quadTo(x + u * 0.25f, h * (0.62f + 0.04f * sin(x / u * 1.7f)), nx, h * 0.72f)
            x = nx
        }
        hillPath.lineTo(w, h); hillPath.close()
        hillPath2.reset()
        hillPath2.moveTo(0f, h)
        hillPath2.lineTo(0f, h * 0.8f)
        x = 0f
        var k = 0
        while (x < w) {
            val nx = x + u * 0.16f
            val drip = if (k % 3 == 0) h * 0.86f else h * 0.82f
            hillPath2.quadTo(x + u * 0.08f, drip, nx, h * 0.8f)
            x = nx; k++
        }
        hillPath2.lineTo(w, h); hillPath2.close()
    }

    private fun diff() = (elapsed / 100f).coerceIn(0f, 1f)
    override fun intensity() = diff()

    // ---------------------------------------------------------------- Logik
    override fun update(dt: Float) {
        if (overCalled) return
        val u = host.u; val w = host.w; val h = host.h
        clock += dt
        if (dead) {
            deathTimer -= dt
            animate(dt * 0.35f)
            bombFlash = max(0f, bombFlash - dt * 0.9f)
            if (deathTimer <= 0f) { overCalled = true; host.gameOver() }
            return
        }
        elapsed += dt
        val speed = 1f + 0.4f * diff()
        val sdt = dt * speed
        missFlash = max(0f, missFlash - dt * 2f)

        // Wellen
        waveTimer -= dt
        if (waveTimer <= 0f && waveLeft == 0) {
            val maxSize = min(6, 1 + (elapsed / 14f).toInt())
            waveLeft = 1 + host.rnd.nextInt(maxSize)
            waveBombs = 0
            staggerTimer = 0f
            waveTimer = max(0.75f, 2.3f - elapsed * 0.018f) + waveLeft * 0.12f
        }
        if (waveLeft > 0) {
            staggerTimer -= dt
            if (staggerTimer <= 0f) {
                spawnCake(waveLeft)
                waveLeft--
                staggerTimer = if (host.rnd.nextFloat() < 0.35f) 0.02f else 0.12f + host.rnd.nextFloat() * 0.18f
            }
        }

        // Kuchen bewegen
        for (i in 0 until N) if (con[i]) {
            cvy[i] += g * sdt
            cx[i] += cvx[i] * sdt; cy[i] += cvy[i] * sdt
            crot[i] += cvrot[i] * sdt
            cage[i] += dt
            if (cvy[i] > 0f && cy[i] > h + cr[i] * 1.3f) {
                con[i] = false
                if (ctype[i] != T_BOMB) {
                    misses++; missFlash = 1f
                    host.sfx(3); host.shake(0.35f)
                    host.popup(cx[i].coerceIn(u * 0.1f, w * 0.88f), h * 0.86f, "✕", cBerry)
                    if (misses >= 3) { die(false); return }
                }
            }
        }
        animate(sdt)

        // Combo auswerten
        if (comboCount > 0) {
            comboTimer -= dt
            if (comboTimer <= 0f) finishCombo()
        }
    }

    private fun animate(sdt: Float) {
        val h = host.h
        for (i in 0 until P) if (pon[i]) {
            pvy[i] += g * sdt
            px[i] += pvx[i] * sdt; py[i] += pvy[i] * sdt
            prot[i] += pvrot[i] * sdt
            if (py[i] > h + pr[i] * 2f) pon[i] = false
        }
        for (i in 0 until S) if (son[i]) {
            slife[i] -= sdt * 0.4f
            if (slife[i] <= 0f) son[i] = false
        }
    }

    private fun spawnCake(remaining: Int) {
        var i = -1
        for (k in 0 until N) if (!con[k]) { i = k; break }
        if (i < 0) return
        val u = host.u; val w = host.w; val h = host.h; val r = host.rnd
        val bombChance = if (elapsed < 7f) 0f else min(0.3f, 0.08f + elapsed * 0.0035f)
        val t = when {
            r.nextFloat() < bombChance && waveBombs < 2 && !(remaining == 1 && waveBombs == 0 && waveLeft == 1 && elapsed < 15f) -> { waveBombs++; T_BOMB }
            elapsed > 10f && r.nextFloat() < 0.04f -> T_GOLD
            else -> r.nextInt(4)
        }
        ctype[i] = t; cvar[i] = r.nextInt(4)
        cr[i] = u * when (t) { T_TORTE -> 0.095f; T_BERRY -> 0.07f; T_GOLD -> 0.075f; T_BOMB -> 0.085f; else -> 0.08f }
        val x0 = w * (0.1f + r.nextFloat() * 0.68f)
        val y0 = h + cr[i]
        val peak = h * (0.2f + r.nextFloat() * 0.28f)
        val vy = -sqrt(2f * g * (y0 - peak))
        val tUp = -vy / g
        val target = x0 + (w * 0.45f - x0) * (0.25f + r.nextFloat() * 0.55f)
        cx[i] = x0; cy[i] = y0
        cvx[i] = (target - x0) / tUp; cvy[i] = vy
        crot[i] = r.nextFloat() * 40f - 20f
        cvrot[i] = (if (r.nextBoolean()) 1f else -1f) * (25f + r.nextFloat() * 90f)
        cage[i] = 0f
        con[i] = true
        host.sfx(5)
    }

    private fun slice(i: Int, dirX: Float, dirY: Float) {
        con[i] = false
        val u = host.u
        val t = ctype[i]
        if (t == T_BOMB) {
            bombX = cx[i]; bombY = cy[i]
            die(true)
            return
        }
        val pts = if (t == T_GOLD) 5 else 1
        host.addScore(pts)
        val col = splatColor(t, cvar[i])
        host.burst(cx[i], cy[i], col, 18)
        host.burst(cx[i], cy[i], sprinkleCols[(cvar[i] + t) % sprinkleCols.size], 10)
        if (t == T_GOLD) {
            host.sfx(6); host.popup(cx[i], cy[i] - cr[i], "+5", cGold); host.burst(cx[i], cy[i], cGold, 30)
        } else {
            host.sfx(1)
        }
        // Hälften
        val ang = atan2(dirY, dirX) - (PI / 2).toFloat()
        val nx = cos(ang); val ny = sin(ang)
        for (s in 0 until 2) {
            var j = -1
            for (k in 0 until P) if (!pon[k]) { j = k; break }
            if (j < 0) break
            val side = if (s == 0) -1 else 1
            px[j] = cx[i] + side * nx * cr[i] * 0.1f; py[j] = cy[i] + side * ny * cr[i] * 0.1f
            pvx[j] = cvx[i] * 0.6f + side * nx * u * 0.32f
            pvy[j] = min(cvy[i] * 0.4f, 0f) + side * ny * u * 0.32f - u * 0.12f
            prot[j] = 0f
            pvrot[j] = side * (120f + host.rnd.nextFloat() * 160f)
            pcut[j] = ang * (180f / PI.toFloat())
            pcake[j] = crot[i]
            ptype[j] = t; pvar[j] = cvar[i]; pside[j] = side; pr[j] = cr[i]
            pon[j] = true
        }
        // Spritzer
        val k = sNext; sNext = (sNext + 1) % S
        sx[k] = cx[i]; sy[k] = cy[i]; sr[k] = cr[i] * (0.9f + host.rnd.nextFloat() * 0.5f)
        scol[k] = col; slife[k] = 1f; sseed[k] = host.rnd.nextFloat() * 6.28f; son[k] = true
        // Combo
        comboCount++
        comboTimer = 0.28f
        comboX = cx[i]; comboY = cy[i]
    }

    private fun finishCombo() {
        if (comboCount >= 3) {
            val bonus = comboCount * 2
            host.addScore(bonus)
            host.popup(comboX, comboY - host.u * 0.12f, "COMBO ×$comboCount  +$bonus", theme.accent)
            host.sfx(2)
            host.shake(0.25f)
            host.burst(comboX, comboY, cGold, 30)
        } else if (comboCount == 2) {
            host.addScore(1)
            host.popup(comboX, comboY - host.u * 0.1f, "DOUBLE +1", theme.accent2)
        }
        comboCount = 0
    }

    private fun die(bomb: Boolean) {
        if (dead) return
        dead = true
        if (comboCount > 0) { comboCount = 0 }
        if (bomb) {
            bombFlash = 1f
            host.sfx(4)
            host.shake(1f)
            host.burst(bombX, bombY, 0xFF3A3030.toInt(), 40)
            host.burst(bombX, bombY, 0xFFFF7A1A.toInt(), 24)
            host.burst(bombX, bombY, 0xFF8A8080.toInt(), 30)
            deathTimer = 1.1f
        } else {
            host.sfx(7)
            host.shake(0.7f)
            deathTimer = 0.8f
        }
    }

    // ---------------------------------------------------------------- Touch
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (fingerId != -1 || dead) return
        fingerId = id
        lastX = x; lastY = y
        tCount = 0
        addTrail(x, y)
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != fingerId || dead || overCalled) return
        val u = host.u
        val dx = x - lastX; val dy = y - lastY
        val len = hypot(dx, dy)
        if (len < u * 0.012f) return
        addTrail(x, y)
        if (len > u * 0.05f && clock - lastSwoosh > 0.22f) { host.sfx(0); lastSwoosh = clock }
        for (i in 0 until N) if (con[i]) {
            // Abstand Punkt–Strecke
            val ex = cx[i] - lastX; val ey = cy[i] - lastY
            var tt0 = (ex * dx + ey * dy) / (len * len)
            tt0 = tt0.coerceIn(0f, 1f)
            val qx = lastX + dx * tt0 - cx[i]; val qy = lastY + dy * tt0 - cy[i]
            val hit = if (ctype[i] == T_BOMB) cr[i] * 0.8f else cr[i] * 1.05f
            if (qx * qx + qy * qy < hit * hit) {
                slice(i, dx, dy)
                if (dead) return
            }
        }
        lastX = x; lastY = y
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id != fingerId) return
        fingerId = -1
        if (comboCount > 0) comboTimer = min(comboTimer, 0.05f)
    }

    private fun addTrail(x: Float, y: Float) {
        tx[tHead] = x; ty[tHead] = y; tt[tHead] = clock
        tHead = (tHead + 1) % TN
        if (tCount < TN) tCount++
    }

    // ---------------------------------------------------------------- Zeichnen
    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val u = host.u
        c.drawRect(0f, 0f, w, h, bgPaint)

        // Polka-Punkte, langsam treibend
        p.color = 0x55FFFFFF
        val step = u * 0.16f
        val off = (clock * u * 0.03f) % step
        var row = 0
        var yy = -step + off
        while (yy < h * 0.75f) {
            var xx = if (row % 2 == 0) 0f else step * 0.5f
            while (xx < w + step) {
                c.drawCircle(xx, yy, u * 0.022f, p)
                xx += step
            }
            yy += step; row++
        }

        // Torten-Hügel
        p.color = 0xFFFFB8D2.toInt()
        c.drawPath(hillPath, p)
        p.color = 0xFFFFF1F6.toInt()
        c.save(); c.translate(0f, -h * 0.04f); c.drawPath(hillPath2, p); c.restore()
        p.color = 0xFFF79AC0.toInt()
        c.drawRect(0f, h * 0.84f, w, h, p)
        // Streusel auf dem Hügel (deterministisch)
        for (k in 0 until 60) {
            val sxk = ((k * 97.13f) % 1f + (k * 0.0173f)) % 1f * w
            val syk = h * (0.86f + ((k * 37.7f) % 1f) * 0.12f)
            p.color = sprinkleCols[k % sprinkleCols.size]
            c.save(); c.translate(sxk, syk); c.rotate(k * 47f)
            rf.set(-u * 0.012f, -u * 0.004f, u * 0.012f, u * 0.004f)
            c.drawRoundRect(rf, u * 0.004f, u * 0.004f, p)
            c.restore()
        }

        // Sahne-Spritzer am Hintergrund
        for (i in 0 until S) if (son[i]) {
            val a = (slife[i].coerceIn(0f, 1f) * 200f).toInt()
            p.color = (scol[i] and 0x00FFFFFF) or (a shl 24)
            val r = sr[i] * (1.1f - 0.1f * slife[i])
            c.drawCircle(sx[i], sy[i], r * 0.6f, p)
            for (k in 0 until 7) {
                val an = sseed[i] + k * 0.9f
                val d = r * (0.6f + 0.35f * sin(sseed[i] * 3f + k * 1.7f))
                val rr = r * (0.18f + 0.12f * cos(sseed[i] * 2f + k))
                c.drawCircle(sx[i] + cos(an) * d, sy[i] + sin(an) * d, rr, p)
                c.drawCircle(sx[i] + cos(an) * d * 1.45f, sy[i] + sin(an) * d * 1.45f + r * 0.1f * (1f - slife[i]), rr * 0.45f, p)
            }
        }

        // Hälften
        for (i in 0 until P) if (pon[i]) {
            val r = pr[i]
            c.save()
            c.translate(px[i], py[i])
            c.rotate(pcut[i] + prot[i])
            c.save()
            if (pside[i] < 0) c.clipRect(-r * 1.6f, -r * 1.6f, 0f, r * 1.6f) else c.clipRect(0f, -r * 1.6f, r * 1.6f, r * 1.6f)
            c.rotate(pcake[i] - pcut[i])
            drawCake(c, ptype[i], pvar[i], r, 0f)
            c.restore()
            ps.color = cutColor(ptype[i], pvar[i]); ps.strokeWidth = r * 0.14f
            c.drawLine(pside[i] * r * 0.05f, -r * 0.45f, pside[i] * r * 0.05f, r * 0.45f, ps)
            c.restore()
        }

        // Kuchen
        for (i in 0 until N) if (con[i]) {
            c.save()
            c.translate(cx[i], cy[i])
            if (ctype[i] == T_BOMB) {
                val pulse = 1.6f + 0.25f * sin(clock * 10f)
                c.save(); c.scale(cr[i] * pulse, cr[i] * pulse)
                c.drawCircle(0f, 0f, 1f, glowPaint); c.restore()
            } else if (ctype[i] == T_GOLD) {
                p.color = 0x55FFE27A
                c.drawCircle(0f, 0f, cr[i] * (1.5f + 0.15f * sin(clock * 8f)), p)
            }
            c.rotate(crot[i])
            drawCake(c, ctype[i], cvar[i], cr[i], cage[i])
            c.restore()
        }

        // Schnittspur
        if (tCount > 1) {
            var prevIdx = (tHead - 1 + TN) % TN
            for (k in 1 until tCount) {
                val idx = (tHead - 1 - k + TN * 2) % TN
                val age = clock - tt[prevIdx]
                if (age > 0.2f) break
                val f = 1f - age / 0.2f
                val taper = 1f - k.toFloat() / tCount
                ps.color = 0x88FF6FAE.toInt()
                ps.strokeWidth = u * 0.03f * f * taper + 1f
                c.drawLine(tx[idx], ty[idx], tx[prevIdx], ty[prevIdx], ps)
                ps.color = 0xFFFFFFFF.toInt()
                ps.strokeWidth = u * 0.012f * f * taper + 1f
                c.drawLine(tx[idx], ty[idx], tx[prevIdx], ty[prevIdx], ps)
                prevIdx = idx
            }
        }

        // Leben: drei Cupcake-Symbole oben links
        for (k in 0 until 3) {
            val ix = u * 0.09f + k * u * 0.1f
            val iy = h * 0.065f
            c.save(); c.translate(ix, iy)
            val lost = k < misses
            if (lost) {
                drawCake(c, T_CUP, 0, u * 0.032f, 0f)
                ps.color = cBerry; ps.strokeWidth = u * 0.012f
                val q = u * 0.035f
                c.drawLine(-q, -q, q, q, ps); c.drawLine(-q, q, q, -q, ps)
            } else {
                val bob = sin(clock * 4f + k) * u * 0.004f
                c.translate(0f, bob)
                drawCake(c, T_CUP, k + 1, u * 0.032f, 0f)
            }
            c.restore()
        }

        // Fehler-Blitz
        if (missFlash > 0f) {
            p.color = ((missFlash * 70f).toInt() shl 24) or 0xE8304A
            c.drawRect(0f, h * 0.9f, w, h, p)
        }
        // Rauchbombe
        if (bombFlash > 0f) {
            p.color = ((bombFlash * 230f).toInt().coerceIn(0, 255) shl 24) or 0xFFF8F0
            c.drawRect(0f, 0f, w, h, p)
            val sm = (1f - bombFlash)
            p.color = ((min(1f, sm * 1.5f) * 150f).toInt() shl 24) or 0x3A3030
            for (k in 0 until 9) {
                val an = k * 0.7f
                val d = u * (0.05f + sm * 0.35f) * (1f + (k % 3) * 0.3f)
                c.drawCircle(bombX + cos(an) * d, bombY + sin(an) * d - sm * u * 0.1f, u * (0.06f + sm * 0.12f), p)
            }
        }
    }

    private fun splatColor(t: Int, v: Int) = when (t) {
        T_CUP -> frostCols[v]
        T_TORTE -> if (v == 1) cChoco else cCream
        T_BERRY -> cBerry
        T_DONUT -> icingCols[v]
        T_GOLD -> cGold
        else -> cBurnt
    }

    private fun cutColor(t: Int, v: Int) = when (t) {
        T_CUP -> 0xFFF2C98E.toInt()
        T_TORTE -> cCream
        T_BERRY -> 0xFFFF9AA8.toInt()
        T_DONUT -> 0xFFF6D3A0.toInt()
        T_GOLD -> 0xFFFFF3B0.toInt()
        else -> 0xFFFF6A1A.toInt()
    }

    /** Zeichnet einen Kuchen am Ursprung mit Radius r. */
    private fun drawCake(c: Canvas, t: Int, v: Int, r: Float, age: Float) {
        when (t) {
            T_CUP -> drawCupcake(c, frostCols[v and 3], wrapCols[v and 3], r, false)
            T_GOLD -> drawCupcake(c, 0xFFFFF0A8.toInt(), cGold, r, true)
            T_TORTE -> drawTorte(c, v, r)
            T_BERRY -> drawBerry(c, r)
            T_DONUT -> drawDonut(c, v, r)
            else -> drawBomb(c, r, age)
        }
    }

    private fun drawCupcake(c: Canvas, frost: Int, wrap: Int, r: Float, gold: Boolean) {
        // Förmchen
        path.reset()
        path.moveTo(-r * 0.72f, r * 0.05f); path.lineTo(r * 0.72f, r * 0.05f)
        path.lineTo(r * 0.52f, r * 0.9f); path.lineTo(-r * 0.52f, r * 0.9f); path.close()
        p.color = wrap; c.drawPath(path, p)
        ps.color = 0x33000000; ps.strokeWidth = r * 0.07f
        var k = -2
        while (k <= 2) {
            c.drawLine(k * r * 0.26f, r * 0.12f, k * r * 0.19f, r * 0.84f, ps); k++
        }
        // Sahnehaube
        p.color = frost
        rf.set(-r * 0.86f, -r * 0.22f, r * 0.86f, r * 0.24f); c.drawOval(rf, p)
        rf.set(-r * 0.66f, -r * 0.55f, r * 0.66f, -r * 0.05f); c.drawOval(rf, p)
        rf.set(-r * 0.42f, -r * 0.85f, r * 0.42f, -r * 0.38f); c.drawOval(rf, p)
        p.color = 0x66FFFFFF
        rf.set(-r * 0.55f, -r * 0.48f, -r * 0.1f, -r * 0.3f); c.drawOval(rf, p)
        rf.set(-r * 0.7f, -r * 0.12f, -r * 0.15f, r * 0.06f); c.drawOval(rf, p)
        // Streusel
        for (i in 0 until 6) {
            p.color = if (gold) 0xFFFFFFFF.toInt() else sprinkleCols[i]
            c.save(); c.translate(sprX[i] * r, sprY[i] * r + r * 0.05f); c.rotate(sprA[i])
            rf.set(-r * 0.1f, -r * 0.035f, r * 0.1f, r * 0.035f); c.drawRoundRect(rf, r * 0.035f, r * 0.035f, p)
            c.restore()
        }
        // Kirsche
        ps.color = cLeaf; ps.strokeWidth = r * 0.06f
        c.drawLine(r * 0.05f, -r * 0.95f, r * 0.2f, -r * 1.2f, ps)
        p.color = if (gold) cGold else cBerry
        c.drawCircle(r * 0.03f, -r * 0.92f, r * 0.17f, p)
        p.color = 0x99FFFFFF.toInt()
        c.drawCircle(-r * 0.03f, -r * 0.98f, r * 0.05f, p)
        if (gold) {
            // Glitzerstern
            ps.color = 0xFFFFFFFF.toInt(); ps.strokeWidth = r * 0.05f
            c.drawLine(r * 0.6f, -r * 0.9f, r * 0.6f, -r * 0.5f, ps)
            c.drawLine(r * 0.4f, -r * 0.7f, r * 0.8f, -r * 0.7f, ps)
        }
    }

    private fun drawTorte(c: Canvas, v: Int, r: Float) {
        val body = torteCols[v and 3]
        val top = if (v == 1) 0xFF5A2E20.toInt() else cCream
        // Boden-Ellipse + Körper
        p.color = body
        rf.set(-r * 0.9f, r * 0.42f, r * 0.9f, r * 0.78f); c.drawOval(rf, p)
        c.drawRect(-r * 0.9f, -r * 0.3f, r * 0.9f, r * 0.6f, p)
        // Sahneschicht
        p.color = if (v == 1) cCream else 0xFFFFFFFF.toInt()
        c.drawRect(-r * 0.9f, r * 0.1f, r * 0.9f, r * 0.22f, p)
        p.color = 0x22000000
        c.drawRect(r * 0.45f, -r * 0.3f, r * 0.9f, r * 0.6f, p)
        // Oberseite
        p.color = top
        rf.set(-r * 0.9f, -r * 0.5f, r * 0.9f, -r * 0.1f); c.drawOval(rf, p)
        // Glasur-Tropfen
        for (i in 0 until 5) {
            val dx = -r * 0.72f + i * r * 0.36f
            val len = r * (0.12f + 0.1f * ((i * 3) % 4) / 3f)
            rf.set(dx - r * 0.07f, -r * 0.32f, dx + r * 0.07f, -r * 0.2f + len)
            c.drawRoundRect(rf, r * 0.07f, r * 0.07f, p)
        }
        // Erdbeeren oben
        for (i in 0 until 3) {
            val bx = -r * 0.45f + i * r * 0.45f
            p.color = cBerry
            c.drawCircle(bx, -r * 0.45f, r * 0.13f, p)
            p.color = cLeaf
            c.drawCircle(bx, -r * 0.57f, r * 0.05f, p)
        }
    }

    private fun drawBerry(c: Canvas, r: Float) {
        path.reset()
        path.moveTo(0f, r * 0.95f)
        path.cubicTo(-r * 0.95f, r * 0.3f, -r * 0.9f, -r * 0.7f, 0f, -r * 0.6f)
        path.cubicTo(r * 0.9f, -r * 0.7f, r * 0.95f, r * 0.3f, 0f, r * 0.95f)
        path.close()
        p.color = cBerry; c.drawPath(path, p)
        p.color = cBerryDark
        c.save(); c.translate(r * 0.2f, r * 0.1f); c.scale(0.55f, 0.75f); c.drawPath(path, p); c.restore()
        p.color = cBerry
        c.save(); c.translate(-r * 0.12f, -r * 0.05f); c.scale(0.7f, 0.8f); c.drawPath(path, p); c.restore()
        p.color = 0xFFFFE680.toInt()
        for (i in 0 until 8) {
            c.drawCircle(sprX[i] * r * 0.9f, (sprY[i] + 0.35f) * r * 1.1f, r * 0.045f, p)
        }
        p.color = 0x66FFFFFF
        rf.set(-r * 0.5f, -r * 0.4f, -r * 0.2f, -r * 0.05f); c.drawOval(rf, p)
        // Blätter
        path2.reset()
        for (i in 0 until 5) {
            val a = (-PI / 2 + (i - 2) * 0.55).toFloat()
            path2.moveTo(-r * 0.08f, -r * 0.6f)
            path2.lineTo(cos(a) * r * 0.5f, -r * 0.62f + sin(a) * r * 0.25f + r * 0.18f)
            path2.lineTo(r * 0.08f, -r * 0.6f)
            path2.close()
        }
        p.color = cLeaf; c.drawPath(path2, p)
        ps.color = cLeaf; ps.strokeWidth = r * 0.08f
        c.drawLine(0f, -r * 0.65f, r * 0.08f, -r * 0.92f, ps)
    }

    private fun drawDonut(c: Canvas, v: Int, r: Float) {
        path.reset()
        path.fillType = Path.FillType.EVEN_ODD
        path.addCircle(0f, 0f, r * 0.9f, Path.Direction.CW)
        path.addCircle(0f, 0f, r * 0.3f, Path.Direction.CW)
        p.color = cDough; c.drawPath(path, p)
        path2.reset()
        path2.fillType = Path.FillType.EVEN_ODD
        // gewellte Glasur
        for (i in 0..16) {
            val a = i / 16f * 2f * PI.toFloat()
            val rr = r * (0.74f + 0.06f * sin(i * 2.3f))
            if (i == 0) path2.moveTo(cos(a) * rr, sin(a) * rr) else path2.lineTo(cos(a) * rr, sin(a) * rr)
        }
        path2.close()
        path2.addCircle(0f, 0f, r * 0.38f, Path.Direction.CW)
        p.color = icingCols[v and 3]; c.drawPath(path2, p)
        p.color = 0x55FFFFFF
        rf.set(-r * 0.6f, -r * 0.62f, -r * 0.05f, -r * 0.42f); c.drawOval(rf, p)
        for (i in 0 until 8) {
            val a = i * 0.785f + 0.3f
            val d = r * (0.52f + (i % 2) * 0.1f)
            p.color = sprinkleCols[(i + v) % sprinkleCols.size]
            c.save(); c.translate(cos(a) * d, sin(a) * d); c.rotate(sprA[i])
            rf.set(-r * 0.09f, -r * 0.03f, r * 0.09f, r * 0.03f); c.drawRoundRect(rf, r * 0.03f, r * 0.03f, p)
            c.restore()
        }
        path.fillType = Path.FillType.WINDING
        path2.fillType = Path.FillType.WINDING
    }

    private fun drawBomb(c: Canvas, r: Float, age: Float) {
        // Rauchwolken
        for (i in 0 until 3) {
            val ph = (age * 0.9f + i / 3f) % 1f
            p.color = ((1f - ph) * 120f).toInt() shl 24 or 0x707070
            c.drawCircle(r * (0.45f + 0.15f * sin(i + age * 3f)), -r * (0.95f + ph * 0.8f), r * (0.12f + ph * 0.25f), p)
        }
        // verbrannter Körper
        p.color = 0xFF1A100D.toInt()
        rf.set(-r * 0.85f, r * 0.4f, r * 0.85f, r * 0.75f); c.drawOval(rf, p)
        p.color = cBurnt
        c.drawRect(-r * 0.85f, -r * 0.3f, r * 0.85f, r * 0.58f, p)
        p.color = 0xFF3D2620.toInt()
        rf.set(-r * 0.85f, -r * 0.5f, r * 0.85f, -r * 0.1f); c.drawOval(rf, p)
        // glühende Risse
        val glow = 0.6f + 0.4f * sin(age * 12f)
        ps.color = ((glow * 255f).toInt() shl 24) or 0xFF5A10
        ps.strokeWidth = r * 0.07f
        c.drawLine(-r * 0.6f, -r * 0.05f, -r * 0.3f, r * 0.25f, ps)
        c.drawLine(-r * 0.3f, r * 0.25f, -r * 0.45f, r * 0.5f, ps)
        c.drawLine(r * 0.2f, -r * 0.2f, r * 0.45f, r * 0.15f, ps)
        c.drawLine(r * 0.45f, r * 0.15f, r * 0.3f, r * 0.45f, ps)
        c.drawLine(-r * 0.1f, -r * 0.35f, r * 0.15f, -r * 0.25f, ps)
        // Zündschnur
        ps.color = 0xFF8A7A60.toInt(); ps.strokeWidth = r * 0.07f
        path.reset()
        path.moveTo(0f, -r * 0.35f)
        path.quadTo(r * 0.05f, -r * 0.75f, r * 0.3f, -r * 0.8f)
        c.drawPath(path, ps)
        val fl = r * (0.12f + 0.06f * sin(age * 30f))
        p.color = 0xFFFFD23C.toInt(); c.drawCircle(r * 0.32f, -r * 0.82f, fl * 1.3f, p)
        p.color = 0xFFFF5A10.toInt(); c.drawCircle(r * 0.32f, -r * 0.82f, fl * 0.7f, p)
        // Warnrand
        ps.color = 0xCCFF2D2D.toInt(); ps.strokeWidth = r * 0.06f
        rf.set(-r * 0.85f, -r * 0.5f, r * 0.85f, -r * 0.1f); c.drawOval(rf, ps)
    }
}
