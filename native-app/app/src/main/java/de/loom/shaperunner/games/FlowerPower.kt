package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin

/**
 * Flower Power – eine Hippie-Blumenraupe auf einer Blumenwiese (Prinzip: Snake, 1976).
 * Wischen lenkt, Gänseblümchen machen die Raupe länger und schneller,
 * Regenbogenblüten bringen Bonuspunkte, Dornenbüsche und der Wiesenrand sind tödlich.
 */
class FlowerPower : MiniGame() {

    override val info = GameInfo(
        1, "flowerpower", "Flower Power", "Snake (1976)",
        "Wische, um die Blumenraupe zu lenken – sammle Blüten, meide Dornen, Rand und dich selbst.",
        "Swipe to steer the flower caterpillar – collect blossoms, avoid thorns, walls and yourself."
    )

    override val theme = Theme(
        0xFF2E1A47.toInt(), 0xCC5B2A86.toInt(), 0xFFFFF4D6.toInt(),
        0xFFFFC93C.toInt(), 0xFFFF6FB5.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 112f, bpmMax = 152f, root = 60, scale = Scales.MIXOLYDIAN,
        progression = intArrayOf(0, 6, 3, 0, 0, 6, 4, 4),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.SHUFFLE, bassStyle = BassStyle.WALK,
        swing = 0.3f, density = 0.6f, leadOctave = 1, echo = 0.25f, vibrato = 0.4f, seed = SONG_SEED
    )

    override val sfx = arrayOf(
        SfxDef(Wave.PULSE25, 660f, 990f, 0.12f, 0.24f, arp = intArrayOf(0, 4, 7)),              // 0 Blüte gefressen
        SfxDef(Wave.PULSE50, 523f, 1046f, 0.42f, 0.26f, arp = intArrayOf(0, 4, 7, 12, 16, 19), vibrato = 0.3f), // 1 Regenbogenblüte
        SfxDef(Wave.TRI, 520f, 620f, 0.04f, 0.14f),                                                // 2 Richtungswechsel
        SfxDef(Wave.NOISE, 1400f, 90f, 0.6f, 0.34f, noise = 0.7f, crush = 0.4f),                    // 3 Aua / Ende
        SfxDef(Wave.SAW, 180f, 110f, 0.22f, 0.18f, crush = 0.3f),                                  // 4 Dornbusch wächst
        SfxDef(Wave.SINE, 880f, 1320f, 0.3f, 0.2f, arp = intArrayOf(0, 7, 12, 7, 12), vibrato = 0.5f), // 5 Groovy (Tempo-Stufe)
        SfxDef(Wave.PULSE12, 440f, 330f, 0.18f, 0.18f)                                              // 6 Bonus verwelkt
    )

    private companion object {
        const val SONG_SEED = 1969
        const val MAXC = 1600
        const val NONE = -1
        const val INTERVAL0 = 0.185f
        const val INTERVAL_MIN = 0.075f
        const val SPEEDUP = 0.978f
        const val MAX_BUSH = 14
        const val BONUS_TIME = 6.5f
        const val PETALS = 16
        val DX = intArrayOf(1, 0, -1, 0)
        val DY = intArrayOf(0, 1, 0, -1)
        val RAINBOW = intArrayOf(
            0xFFFF5E7E.toInt(), 0xFFFF9F43.toInt(), 0xFFFFD93D.toInt(), 0xFF6BCB77.toInt(),
            0xFF4D96FF.toInt(), 0xFF9B5DE5.toInt(), 0xFFF15BB5.toInt(), 0xFF00BBF9.toInt()
        )
        val SWIRL = intArrayOf(
            0xFF3D1F5E.toInt(), 0xFF5A2373.toInt(), 0xFF2E1A47.toInt(), 0xFF6B2C5F.toInt()
        )
        val GROOVY = arrayOf("Groovy!", "Far out!", "Peace!", "Flower power!", "Right on!", "Love!")
    }

    // ---------------- Zeichenwerkzeuge (vorab angelegt) ----------------
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val border = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val checker = Path()
    private val fieldRect = RectF()
    private val swirlRect = RectF()
    private val tmpRect = RectF()

    // ---------------- Raster ----------------
    private var cell = 0f
    private var cols = 0
    private var rows = 0
    private var offX = 0f
    private var offY = 0f

    // ---------------- Raupe (Ringpuffer, Kopf bei buf[head]) ----------------
    private val buf = IntArray(MAXC)
    private val occ = IntArray(MAXC)
    private var head = 0
    private var len = 0
    private var oldTail = 0
    private var lastGrew = false
    private var pendingGrow = 0
    private var dir = 0
    private var dirAngle = 0f
    private val queue = IntArray(3)
    private var qn = 0

    // ---------------- Objekte ----------------
    private val bush = BooleanArray(MAXC)
    private val bushCells = IntArray(MAX_BUSH)
    private val bushAge = FloatArray(MAX_BUSH)
    private var bushN = 0
    private var food = NONE
    private var foodAge = 0f
    private var bonus = NONE
    private var bonusTimer = 0f

    // ---------------- Spielzustand ----------------
    private var interval = INTERVAL0
    private var stepTimer = 0f
    private var grace = 0f
    private var started = false
    private var eaten = 0
    private var chomp = 0f
    private var dead = false
    private var groovyIdx = 0

    // ---------------- Touch ----------------
    private var tId = -1
    private var tSX = 0f
    private var tSY = 0f
    private var swiped = false

    // ---------------- Deko: fallende Blütenblätter ----------------
    private val pX = FloatArray(PETALS)
    private val pY = FloatArray(PETALS)
    private val pV = FloatArray(PETALS)
    private val pR = FloatArray(PETALS)
    private val pC = IntArray(PETALS)

    // =====================================================================
    override fun reset() {
        val u = host.u; val w = host.w; val h = host.h
        cell = u * 0.068f
        val top = h * 0.13f; val bottom = h * 0.97f
        val left = w * 0.055f; val right = w * 0.945f
        rows = min(((bottom - top) / cell).toInt(), 40)
        cols = min(((right - left) / cell).toInt(), MAXC / max(rows, 1))
        offX = left + ((right - left) - cols * cell) / 2f
        offY = top + ((bottom - top) - rows * cell) / 2f
        fieldRect.set(offX, offY, offX + cols * cell, offY + rows * cell)
        swirlRect.set(w * 0.5f - w, h * 0.55f - w, w * 0.5f + w, h * 0.55f + w)

        checker.rewind()
        for (y in 0 until rows) for (x in 0 until cols) if ((x + y) and 1 == 0) {
            checker.addRect(offX + x * cell, offY + y * cell, offX + (x + 1) * cell, offY + (y + 1) * cell, Path.Direction.CW)
        }
        border.strokeWidth = cell * 0.22f
        border.shader = LinearGradient(fieldRect.left, 0f, fieldRect.right, 0f,
            RAINBOW, null, Shader.TileMode.CLAMP)
        text.typeface = theme.font

        occ.fill(0); bush.fill(false)
        bushN = 0
        len = 3; head = 2
        val sy = rows / 2; val sx = max(4, cols / 5)
        for (k in 0 until len) {
            val c = sy * cols + (sx - (len - 1 - k))
            buf[k] = c; occ[c]++
        }
        oldTail = buf[0]; lastGrew = true
        pendingGrow = 0; dir = 0; dirAngle = 0f; qn = 0
        food = NONE; bonus = NONE; bonusTimer = 0f
        placeFood()
        interval = INTERVAL0; stepTimer = 0f
        grace = 1.4f; started = false
        eaten = 0; chomp = 0f; dead = false; groovyIdx = 0
        tId = -1; swiped = false

        for (i in 0 until PETALS) {
            pX[i] = host.rnd.nextFloat() * w; pY[i] = host.rnd.nextFloat() * h
            pV[i] = u * (0.02f + host.rnd.nextFloat() * 0.04f)
            pR[i] = host.rnd.nextFloat() * 360f
            pC[i] = RAINBOW[i % RAINBOW.size]
        }
    }

    private fun seg(k: Int): Int = buf[(head - k + MAXC) % MAXC]
    private fun cx(c: Int) = offX + (c % cols + 0.5f) * cell
    private fun cy(c: Int) = offY + (c / cols + 0.5f) * cell

    private fun freeCell(c: Int) = occ[c] == 0 && !bush[c] && c != food && c != bonus

    private fun randomFree(minDist: Int): Int {
        val hc = seg(0); val hx = hc % cols; val hy = hc / cols
        val total = cols * rows
        for (tries in 0 until 300) {
            val c = host.rnd.nextInt(total)
            if (!freeCell(c)) continue
            val x = c % cols; val y = c / cols
            if (abs(x - hx) + abs(y - hy) < minDist) continue
            // nicht direkt in Laufrichtung vor den Kopf setzen
            if (minDist > 0) {
                val ax = x - hx; val ay = y - hy
                val ahead = when (dir) { 0 -> ay == 0 && ax > 0; 2 -> ay == 0 && ax < 0; 1 -> ax == 0 && ay > 0; else -> ax == 0 && ay < 0 }
                if (ahead && abs(ax) + abs(ay) < 8) continue
            }
            return c
        }
        for (c in 0 until total) if (freeCell(c)) return c
        return NONE
    }

    private fun placeFood() {
        food = randomFree(2); foodAge = 0f
    }

    // =====================================================================
    override fun update(dt: Float) {
        if (dead) return
        val u = host.u
        chomp = max(0f, chomp - dt * 4f)
        foodAge += dt
        for (i in 0 until bushN) bushAge[i] += dt

        // Deko
        for (i in 0 until PETALS) {
            pY[i] += pV[i] * dt; pX[i] += sin(host.time * 0.8f + i) * u * 0.02f * dt; pR[i] += 40f * dt
            if (pY[i] > host.h + u * 0.03f) { pY[i] = -u * 0.03f; pX[i] = host.rnd.nextFloat() * host.w }
        }

        // Bonus-Blüte
        if (bonus != NONE) {
            bonusTimer -= dt
            if (bonusTimer <= 0f) {
                host.burst(cx(bonus), cy(bonus), 0xFFB0A0C0.toInt(), 10)
                host.sfx(6); bonus = NONE
            }
        }

        // Richtungswinkel weich nachführen
        val target = dir * 90f
        var diff = target - dirAngle
        while (diff > 180f) diff -= 360f
        while (diff < -180f) diff += 360f
        dirAngle += diff * min(1f, dt * 18f)

        if (!started) {
            grace -= dt
            if (grace <= 0f || qn > 0) { started = true; stepTimer = interval }
            return
        }

        stepTimer += dt
        while (stepTimer >= interval && !dead) {
            stepTimer -= interval
            step()
        }
    }

    private fun step() {
        if (qn > 0) {
            dir = queue[0]
            for (i in 1 until qn) queue[i - 1] = queue[i]
            qn--
        }
        val hc = seg(0)
        val nx = hc % cols + DX[dir]; val ny = hc / cols + DY[dir]
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) { die(); return }
        val nc = ny * cols + nx
        val grow = pendingGrow > 0
        val tail = seg(len - 1)
        if (bush[nc]) { die(); return }
        if (occ[nc] > 0 && !(nc == tail && !grow)) { die(); return }

        oldTail = tail
        if (grow) { pendingGrow--; len++ } else occ[tail]--
        head = (head + 1) % MAXC
        buf[head] = nc; occ[nc]++
        lastGrew = grow

        if (nc == food) eatFood(nc)
        else if (nc == bonus) eatBonus(nc)
    }

    private fun eatFood(c: Int) {
        eaten++; pendingGrow++; chomp = 1f
        host.addScore(1)
        host.sfx(0)
        host.burst(cx(c), cy(c), 0xFFFFFFFF.toInt(), 14)
        host.burst(cx(c), cy(c), 0xFFFFD93D.toInt(), 8)
        host.popup(cx(c), cy(c) - cell, "+1", theme.accent)
        interval = max(INTERVAL_MIN, interval * SPEEDUP)
        placeFood()
        if (eaten % 8 == 0) {
            host.sfx(5)
            host.popup(host.w * 0.5f, host.h * 0.3f, GROOVY[groovyIdx % GROOVY.size], theme.accent2)
            groovyIdx++
        }
        if (eaten % 7 == 0 && bonus == NONE) {
            bonus = randomFree(4); bonusTimer = BONUS_TIME
        }
        if (eaten >= 6 && eaten % 4 == 2 && bushN < MAX_BUSH) {
            val b = randomFree(6)
            if (b != NONE) {
                bush[b] = true; bushCells[bushN] = b; bushAge[bushN] = 0f; bushN++
                host.sfx(4)
                host.burst(cx(b), cy(b), 0xFF7A2E5C.toInt(), 10)
            }
        }
    }

    private fun eatBonus(c: Int) {
        pendingGrow += 2; chomp = 1f
        val pts = 5 + (bonusTimer).toInt()
        host.addScore(pts)
        host.sfx(1)
        host.shake(0.2f)
        for (i in 0 until 4) host.burst(cx(c), cy(c), RAINBOW[i * 2], 10)
        host.popup(cx(c), cy(c) - cell, BONUS_TXT[min(pts, BONUS_TXT.size - 1)], theme.accent2)
        bonus = NONE
    }

    private val BONUS_TXT = Array(16) { "+$it" }

    private fun die() {
        dead = true
        host.sfx(3)
        host.shake(0.8f)
        val hc = seg(0)
        host.burst(cx(hc), cy(hc), 0xFFFF5E7E.toInt(), 30)
        val n = min(len, 12)
        for (k in 1 until n) {
            val c = seg(k * len / n)
            host.burst(cx(c), cy(c), RAINBOW[k % RAINBOW.size], 8)
        }
        host.gameOver()
    }

    override fun intensity(): Float = ((INTERVAL0 - interval) / (INTERVAL0 - INTERVAL_MIN)).coerceIn(0f, 1f)

    // =====================================================================
    //  Steuerung
    // =====================================================================
    private fun pushDir(d: Int) {
        val last = if (qn > 0) queue[qn - 1] else dir
        if (d == last || d == (last + 2) % 4) return
        if (qn < queue.size) { queue[qn++] = d; host.sfx(2) }
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (tId != -1) return
        tId = id; tSX = x; tSY = y; swiped = false
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != tId) return
        val dx = x - tSX; val dy = y - tSY
        val th = host.u * 0.045f
        if (abs(dx) > th || abs(dy) > th) {
            pushDir(if (abs(dx) > abs(dy)) (if (dx > 0) 0 else 2) else (if (dy > 0) 1 else 3))
            tSX = x; tSY = y; swiped = true
        }
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id != tId) return
        tId = -1
        if (swiped || dead) return
        // Tipp als Alternative: zur Tippstelle hin abbiegen
        val hc = seg(0); val hx = cx(hc); val hy = cy(hc)
        val cur = if (qn > 0) queue[qn - 1] else dir
        if (cur == 0 || cur == 2) pushDir(if (y > hy) 1 else 3)
        else pushDir(if (x > hx) 0 else 2)
    }

    // =====================================================================
    //  Grafik
    // =====================================================================
    override fun render(c: Canvas) {
        val t = host.time
        val u = host.u

        // --- psychedelischer Wirbel-Hintergrund ---
        c.drawColor(theme.bg)
        c.save()
        c.rotate(t * 9f, swirlRect.centerX(), swirlRect.centerY())
        fill.style = Paint.Style.FILL
        for (i in 0 until 24) {
            fill.color = SWIRL[i % SWIRL.size]
            c.drawArc(swirlRect, i * 15f, 15.5f, true, fill)
        }
        c.restore()
        // pulsierende Ringe
        stroke.strokeWidth = u * 0.025f
        for (i in 0 until 5) {
            val r = ((t * 0.12f + i * 0.2f) % 1f) * host.w * 0.7f
            stroke.color = RAINBOW[i * 2 % RAINBOW.size]
            stroke.alpha = (60 * (1f - r / (host.w * 0.7f))).toInt().coerceIn(0, 255)
            c.drawCircle(swirlRect.centerX(), swirlRect.centerY(), r, stroke)
        }
        // Peace-Zeichen im oberen Band (Deko)
        drawPeace(c, host.w * 0.12f, host.h * 0.065f, u * 0.04f, 0x66FFC93C, t * 30f)
        drawPeace(c, host.w * 0.78f, host.h * 0.065f, u * 0.04f, 0x66FF6FB5, -t * 30f)

        // --- Blumenwiese ---
        fill.color = 0xFF9ED98F.toInt()
        c.drawRoundRect(fieldRect, cell * 0.4f, cell * 0.4f, fill)
        fill.color = 0xFFB5E6A3.toInt()
        c.drawPath(checker, fill)
        // Regenbogen-Rand
        tmpRect.set(fieldRect); tmpRect.inset(-border.strokeWidth * 0.5f, -border.strokeWidth * 0.5f)
        c.drawRoundRect(tmpRect, cell * 0.5f, cell * 0.5f, border)
        // Eck-Blümchen
        val cr = cell * 0.32f
        drawDaisy(c, tmpRect.left, tmpRect.top, cr, t * 40f, 0xFFFFFFFF.toInt(), 0xFFFF9F43.toInt(), 1f)
        drawDaisy(c, tmpRect.right, tmpRect.top, cr, -t * 40f, 0xFFFFFFFF.toInt(), 0xFFFF9F43.toInt(), 1f)
        drawDaisy(c, tmpRect.left, tmpRect.bottom, cr, -t * 40f, 0xFFFFFFFF.toInt(), 0xFFFF9F43.toInt(), 1f)
        drawDaisy(c, tmpRect.right, tmpRect.bottom, cr, t * 40f, 0xFFFFFFFF.toInt(), 0xFFFF9F43.toInt(), 1f)

        // --- Dornbüsche ---
        for (i in 0 until bushN) drawBush(c, bushCells[i], bushAge[i], t)

        // --- Futter ---
        if (food != NONE) {
            val s = min(1f, foodAge * 4f)
            val bob = sin(t * 4f) * cell * 0.05f
            fill.color = 0x33000000
            c.drawOval(cx(food) - cell * 0.3f, cy(food) + cell * 0.28f, cx(food) + cell * 0.3f, cy(food) + cell * 0.42f, fill)
            drawDaisy(c, cx(food), cy(food) + bob, cell * 0.42f * s * (1f + 0.06f * sin(t * 6f)), t * 50f,
                0xFFFFFFFF.toInt(), 0xFFFFD93D.toInt(), s)
        }
        if (bonus != NONE) drawBonus(c, t)

        // --- Raupe ---
        drawCaterpillar(c, t)

        // --- Startfrist-Hinweis ---
        if (!started) {
            val hc = seg(0)
            val a = (0.5f + 0.5f * sin(t * 8f))
            text.textSize = u * 0.07f
            text.color = theme.accent
            text.alpha = (255 * (0.6f + 0.4f * a)).toInt()
            c.drawText(if (grace > 0.7f) "Peace & Love" else "Swipe!", host.w * 0.5f, host.h * 0.42f, text)
            // Pfeil vor dem Kopf
            stroke.color = 0xFFFFFFFF.toInt(); stroke.alpha = (255 * a).toInt(); stroke.strokeWidth = cell * 0.12f
            val ax = cx(hc) + cell * 1.1f; val ay = cy(hc)
            c.drawLine(ax, ay, ax + cell * 0.8f, ay, stroke)
            c.drawLine(ax + cell * 0.8f, ay, ax + cell * 0.5f, ay - cell * 0.3f, stroke)
            c.drawLine(ax + cell * 0.8f, ay, ax + cell * 0.5f, ay + cell * 0.3f, stroke)
        }

        // --- fallende Blütenblätter (vorne, dezent) ---
        for (i in 0 until PETALS) {
            c.save()
            c.rotate(pR[i], pX[i], pY[i])
            fill.color = pC[i]; fill.alpha = 110
            c.drawOval(pX[i] - u * 0.012f, pY[i] - u * 0.006f, pX[i] + u * 0.012f, pY[i] + u * 0.006f, fill)
            c.restore()
        }
    }

    private fun drawCaterpillar(c: Canvas, t: Float) {
        val p = if (started) (stepTimer / interval).coerceIn(0f, 1f) else 0f
        val r = cell * 0.47f
        // Körper vom Schwanz zum Kopf
        for (k in len - 1 downTo 1) {
            val cur = seg(k)
            val from = if (k < len - 1) seg(k + 1) else if (lastGrew) cur else oldTail
            val x = cx(from) + (cx(cur) - cx(from)) * p
            val y = cy(from) + (cy(cur) - cy(from)) * p
            val wob = 1f + 0.07f * sin(t * 7f - k * 0.7f)
            val rr = r * wob * (if (k == len - 1) 0.8f else 1f)
            fill.color = 0x30000000
            c.drawCircle(x + cell * 0.06f, y + cell * 0.1f, rr, fill)
            fill.color = RAINBOW[k % RAINBOW.size]
            c.drawCircle(x, y, rr, fill)
            fill.color = 0x55FFFFFF
            c.drawCircle(x - rr * 0.3f, y - rr * 0.3f, rr * 0.35f, fill)
            if (k % 3 == 0) {
                // kleines weißes Blümchen auf dem Rücken
                fill.color = 0xEEFFFFFF.toInt()
                val pr = rr * 0.2f
                for (j in 0 until 5) {
                    val ang = j * 1.2566f + t * 1.5f
                    c.drawCircle(x + kotlin.math.cos(ang) * pr * 1.4f, y + sin(ang) * pr * 1.4f, pr, fill)
                }
                fill.color = 0xFFFFD93D.toInt()
                c.drawCircle(x, y, pr, fill)
            }
        }
        // Kopf
        val hc = seg(0)
        val from = if (len > 1) seg(1) else hc
        val hx = cx(from) + (cx(hc) - cx(from)) * p
        val hy = cy(from) + (cy(hc) - cy(from)) * p
        val hr = r * 1.15f * (1f + 0.18f * chomp)
        c.save()
        c.rotate(dirAngle, hx, hy)
        // Fühler mit Blüten
        stroke.color = 0xFF3D1F5E.toInt(); stroke.alpha = 255; stroke.strokeWidth = cell * 0.07f
        val sway = sin(t * 6f) * hr * 0.15f
        c.drawLine(hx + hr * 0.3f, hy - hr * 0.6f, hx - hr * 0.2f + sway, hy - hr * 1.35f, stroke)
        c.drawLine(hx + hr * 0.3f, hy + hr * 0.6f, hx - hr * 0.2f - sway, hy + hr * 1.35f, stroke)
        drawDaisy(c, hx - hr * 0.2f + sway, hy - hr * 1.35f, hr * 0.3f, t * 90f, 0xFFFF6FB5.toInt(), 0xFFFFD93D.toInt(), 1f)
        drawDaisy(c, hx - hr * 0.2f - sway, hy + hr * 1.35f, hr * 0.3f, -t * 90f, 0xFF00BBF9.toInt(), 0xFFFFD93D.toInt(), 1f)
        // Kopfkugel
        fill.color = 0x30000000
        c.drawCircle(hx + cell * 0.06f, hy + cell * 0.1f, hr, fill)
        fill.color = 0xFFFFC93C.toInt()
        c.drawCircle(hx, hy, hr, fill)
        // Stirnband (Regenbogen-Streifen quer zur Laufrichtung)
        tmpRect.set(hx - hr * 0.42f, hy - hr * 0.97f, hx - hr * 0.18f, hy + hr * 0.97f)
        fill.color = 0xFFFF5E7E.toInt(); c.drawRoundRect(tmpRect, hr * 0.1f, hr * 0.1f, fill)
        tmpRect.offset(hr * 0.12f, 0f); tmpRect.inset(0f, hr * 0.06f)
        fill.color = 0xFF9B5DE5.toInt(); c.drawRect(tmpRect.left, tmpRect.top, tmpRect.left + hr * 0.08f, tmpRect.bottom, fill)
        // runde Hippie-Brille
        stroke.color = 0xFF3D1F5E.toInt(); stroke.strokeWidth = cell * 0.05f
        fill.color = 0xCCFF9FD6.toInt()
        c.drawCircle(hx + hr * 0.35f, hy - hr * 0.38f, hr * 0.27f, fill)
        c.drawCircle(hx + hr * 0.35f, hy + hr * 0.38f, hr * 0.27f, fill)
        c.drawCircle(hx + hr * 0.35f, hy - hr * 0.38f, hr * 0.27f, stroke)
        c.drawCircle(hx + hr * 0.35f, hy + hr * 0.38f, hr * 0.27f, stroke)
        c.drawLine(hx + hr * 0.35f, hy - hr * 0.11f, hx + hr * 0.35f, hy + hr * 0.11f, stroke)
        fill.color = 0xFF3D1F5E.toInt()
        c.drawCircle(hx + hr * 0.42f, hy - hr * 0.38f, hr * 0.09f, fill)
        c.drawCircle(hx + hr * 0.42f, hy + hr * 0.38f, hr * 0.09f, fill)
        // Lächeln / Mampfen
        if (chomp > 0.1f) {
            fill.color = 0xFF8B1E3F.toInt()
            c.drawOval(hx + hr * 0.62f, hy - hr * 0.25f * chomp, hx + hr * 0.9f, hy + hr * 0.25f * chomp, fill)
        } else {
            tmpRect.set(hx + hr * 0.35f, hy - hr * 0.3f, hx + hr * 0.85f, hy + hr * 0.3f)
            c.drawArc(tmpRect, -60f, 120f, false, stroke)
        }
        // Wangen
        fill.color = 0x66FF5E7E
        c.drawCircle(hx + hr * 0.55f, hy - hr * 0.68f, hr * 0.13f, fill)
        c.drawCircle(hx + hr * 0.55f, hy + hr * 0.68f, hr * 0.13f, fill)
        c.restore()
    }

    private fun drawDaisy(c: Canvas, x: Float, y: Float, r: Float, rot: Float, petal: Int, center: Int, alpha: Float) {
        if (r <= 0.5f) return
        val a = (255 * alpha).toInt().coerceIn(0, 255)
        c.save()
        c.rotate(rot, x, y)
        fill.color = petal; fill.alpha = a
        for (i in 0 until 8) {
            c.drawOval(x - r * 0.2f, y - r, x + r * 0.2f, y - r * 0.15f, fill)
            c.rotate(45f, x, y)
        }
        c.restore()
        fill.color = center; fill.alpha = a
        c.drawCircle(x, y, r * 0.3f, fill)
        fill.color = 0x40B35C00; fill.alpha = (64 * alpha).toInt()
        c.drawCircle(x + r * 0.07f, y + r * 0.07f, r * 0.16f, fill)
    }

    private fun drawBonus(c: Canvas, t: Float) {
        val x = cx(bonus); val y = cy(bonus)
        val blink = bonusTimer < 2f && ((bonusTimer * 8f).toInt() and 1) == 0
        val r = cell * 0.55f * (1f + 0.1f * sin(t * 9f))
        // Glow
        fill.color = 0x44FFFFFF
        c.drawCircle(x, y, r * 1.25f, fill)
        if (!blink) {
            c.save()
            c.rotate(t * 120f, x, y)
            for (i in 0 until 8) {
                fill.color = RAINBOW[i]
                c.drawOval(x - r * 0.22f, y - r, x + r * 0.22f, y - r * 0.15f, fill)
                c.rotate(45f, x, y)
            }
            c.restore()
            fill.color = 0xFFFFFFFF.toInt()
            c.drawCircle(x, y, r * 0.3f, fill)
            fill.color = 0xFFFFC93C.toInt()
            c.drawCircle(x, y, r * 0.2f, fill)
        }
        // Zeitring
        stroke.color = 0xFFFFFFFF.toInt(); stroke.alpha = 230; stroke.strokeWidth = cell * 0.08f
        tmpRect.set(x - r * 1.3f, y - r * 1.3f, x + r * 1.3f, y + r * 1.3f)
        c.drawArc(tmpRect, -90f, 360f * (bonusTimer / BONUS_TIME).coerceIn(0f, 1f), false, stroke)
    }

    private fun drawBush(c: Canvas, b: Int, age: Float, t: Float) {
        val x = cx(b); val y = cy(b)
        val s = min(1f, age * 2.5f)
        val pop = if (age < 0.4f) 1f + 0.3f * sin(age * 7.85f) else 1f
        val r = cell * 0.48f * s * pop
        if (r < 1f) return
        fill.color = 0x30000000
        c.drawCircle(x + cell * 0.06f, y + cell * 0.1f, r, fill)
        // Dornen
        stroke.color = 0xFF4A1238.toInt(); stroke.alpha = 255; stroke.strokeWidth = cell * 0.06f
        for (i in 0 until 8) {
            val ang = i * 0.785f + 0.3f
            c.drawLine(x + kotlin.math.cos(ang) * r * 0.6f, y + sin(ang) * r * 0.6f,
                x + kotlin.math.cos(ang) * r * 1.15f, y + sin(ang) * r * 1.15f, stroke)
        }
        fill.color = 0xFF2F5D3A.toInt()
        c.drawCircle(x, y, r * 0.85f, fill)
        fill.color = 0xFF3F7A4A.toInt()
        c.drawCircle(x - r * 0.3f, y - r * 0.25f, r * 0.45f, fill)
        c.drawCircle(x + r * 0.32f, y - r * 0.1f, r * 0.4f, fill)
        c.drawCircle(x, y + r * 0.3f, r * 0.42f, fill)
        // dunkle Beeren + Warnpuls
        fill.color = 0xFFB0154A.toInt()
        c.drawCircle(x - r * 0.25f, y + r * 0.15f, r * 0.13f, fill)
        c.drawCircle(x + r * 0.3f, y + r * 0.3f, r * 0.13f, fill)
        c.drawCircle(x + r * 0.1f, y - r * 0.4f, r * 0.13f, fill)
        if (age < 1.5f) {
            stroke.color = 0xFFFF3355.toInt()
            stroke.alpha = (200 * (1f - age / 1.5f)).toInt().coerceIn(0, 255)
            c.drawCircle(x, y, r * (1.2f + age * 0.6f), stroke)
        }
    }

    private fun drawPeace(c: Canvas, x: Float, y: Float, r: Float, color: Int, rot: Float) {
        c.save()
        c.rotate(rot, x, y)
        stroke.color = color; stroke.strokeWidth = r * 0.18f
        c.drawCircle(x, y, r, stroke)
        c.drawLine(x, y - r, x, y + r, stroke)
        c.drawLine(x, y, x - r * 0.707f, y + r * 0.707f, stroke)
        c.drawLine(x, y, x + r * 0.707f, y + r * 0.707f, stroke)
        c.restore()
    }
}
