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
import kotlin.math.floor
import kotlin.math.sin

/**
 * Happy Future – Spuren-Überquerung im Stil von Frogger/Crossy Road.
 * Ein kleiner Roboter hüpft nach rechts durch eine freundliche Zukunftsstadt:
 * Parks mit Solarbäumen, Straßen mit Schwebeautos, Himmelsschluchten mit schwebenden
 * Laufbändern und Magnetbahn-Gleise. Von links rückt ein Pastell-Wolkenvorhang nach.
 */
class HappyFuture : MiniGame() {
    override val info = GameInfo(3, "happyfuture", "Happy Future", "Frogger (1981)",
        "Tippe für einen Schritt nach rechts, wische hoch oder runter zum Ausweichen.",
        "Tap to hop right, swipe up or down to dodge sideways.")
    override val theme = Theme(0xFFE6FAF6.toInt(), 0xE6FFFFFF.toInt(), 0xFF22305A.toInt(), 0xFF19BFB0.toInt(),
        0xFFFF7EB6.toInt(), Typeface.create("sans-serif", Typeface.BOLD))
    override val song = Song(bpm = 118f, bpmMax = 148f, root = 60, scale = Scales.MAJOR,
        progression = intArrayOf(0, 4, 5, 3, 0, 4, 3, 4), leadWave = Wave.PULSE25, bassWave = Wave.TRI,
        arpWave = Wave.PULSE12, drums = Drums.DISCO, bassStyle = BassStyle.OCTAVE, swing = 0f, density = 0.6f,
        leadOctave = 1, echo = 0.22f, vibrato = 0.25f, seed = 2077)
    override val sfx = arrayOf(
        SfxDef(Wave.PULSE50, 520f, 820f, 0.06f, 0.15f),                                        // 0 Hüpfer
        SfxDef(Wave.SINE, 1046f, 1046f, 0.2f, 0.25f, arp = intArrayOf(0, 4, 7, 12)),           // 1 Energiekugel
        SfxDef(Wave.NOISE, 1400f, 90f, 0.45f, 0.35f, noise = 0.7f, crush = 0.4f),              // 2 Zusammenstoß
        SfxDef(Wave.TRI, 900f, 70f, 0.7f, 0.3f, vibrato = 0.3f),                               // 3 Absturz
        SfxDef(Wave.PULSE25, 784f, 784f, 0.4f, 0.25f, arp = intArrayOf(0, 4, 7, 12, 16, 19)),  // 4 Meilenstein
        SfxDef(Wave.PULSE50, 170f, 120f, 0.07f, 0.15f),                                        // 5 blockiert
        SfxDef(Wave.SINE, 1500f, 1500f, 0.09f, 0.14f, arp = intArrayOf(0, 0, 12)),             // 6 Bahn-Warnung
        SfxDef(Wave.SAW, 500f, 60f, 0.6f, 0.3f, crush = 0.3f)                                  // 7 vom Vorhang erwischt
    )

    // ---- Spaltentypen ----
    private val PARK = 0; private val ROAD = 1; private val SKY = 2; private val RAIL = 3
    private val ROWS = 7
    private val RING = 64
    private val cType = IntArray(RING); private val cDir = IntArray(RING); private val cSpeed = FloatArray(RING)
    private val cMask = IntArray(RING); private val cNext = FloatArray(RING); private val cCoin = IntArray(RING)
    private val cGapMin = FloatArray(RING); private val cGapVar = FloatArray(RING)
    private val cLenMin = FloatArray(RING); private val cLenVar = FloatArray(RING)
    private val cWarned = BooleanArray(RING)
    private var genCol = 0
    private var runType = 0; private var runLeft = 0; private var lastType = 0; private var lastFree = 0x7F

    // ---- Fahrzeuge / Plattformen / Züge ----
    private val MAXC = 160
    private val oOn = BooleanArray(MAXC); private val oCol = IntArray(MAXC); private val oY = FloatArray(MAXC)
    private val oLen = FloatArray(MAXC); private val oColor = IntArray(MAXC)
    private val carColors = intArrayOf(0xFFFF9EC7.toInt(), 0xFFFFC48A.toInt(), 0xFFB9A6FF.toInt(),
        0xFF7FD6FF.toInt(), 0xFFFFE27A.toInt(), 0xFF7FF0C8.toInt())

    // ---- Spieler ----
    private var pCol = 0; private var pFromCol = 0; private var pY = 0f
    private var hopT = 1f; private var fromX = 0f; private var fromY = 0f; private var toX = 0f; private var toY = 0f
    private var faceX = 1f; private var faceY = 0f
    private var maxCol = 0; private var startCol = 0
    private var queued = 0 // 0 nichts, 1 vor, 2 hoch, 3 runter, 4 zurück
    private var dead = false
    private var bumpT = 0f

    // ---- Kamera ----
    private var camX = 0f
    private var diff = 0f
    private var edgeWarn = 0f

    // ---- Geometrie ----
    private var cs = 1f; private var top = 0f

    // ---- Touch ----
    private var tId = -1; private var tX = 0f; private var tY = 0f; private var tUsed = false

    // ---- Zeichnen ----
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val pSky = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pCurtain = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pBg = Paint(Paint.ANTI_ALIAS_FLAG)
    private val path = Path()
    private val r = RectF()

    private fun idx(c: Int) = Math.floorMod(c, RING)
    private fun rowY(row: Int) = top + (row + 0.5f) * cs
    private fun rowOf(y: Float) = floor((y - top) / cs).toInt().coerceIn(0, ROWS - 1)

    override fun reset() {
        val h = host.h; val w = host.w
        top = h * 0.12f; cs = (h - top) / ROWS
        pSky.shader = LinearGradient(0f, 0f, 0f, h, intArrayOf(0xFFBDEBFF.toInt(), 0xFF8FD3F5.toInt(), 0xFFD9C8FF.toInt()),
            floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
        pCurtain.shader = LinearGradient(0f, 0f, cs * 1.8f, 0f, intArrayOf(0xF0FFC2E2.toInt(), 0xA0FFD9EC.toInt(), 0x00FFFFFF),
            floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
        pBg.shader = LinearGradient(0f, 0f, 0f, top, intArrayOf(0xFFFFFFFF.toInt(), 0xFFE6FAF6.toInt()), null, Shader.TileMode.CLAMP)
        oOn.fill(false)
        runType = PARK; runLeft = 0; lastType = PARK; lastFree = 0x7F
        diff = 0f; dead = false; queued = 0; tId = -1; bumpT = 0f; edgeWarn = 0f
        startCol = 8
        genCol = startCol - 12
        pCol = startCol; pFromCol = startCol; maxCol = startCol
        pY = rowY(3); hopT = 1f; faceX = 1f; faceY = 0f
        camX = (startCol + 0.5f) * cs - w * 0.3f
        ensureGen()
        cMask[idx(startCol)] = 0; cCoin[idx(startCol)] = -1
    }

    // ------------------------------------------------------------------ Generierung
    private fun ensureGen() {
        val need = floor((camX + host.w) / cs).toInt() + 3
        while (genCol <= need) { genColumn(genCol); genCol++ }
    }

    private fun genColumn(c: Int) {
        val i = idx(c); val rnd = host.rnd
        // alte Objekte dieser Ringposition entfernen
        for (k in 0 until MAXC) if (oOn[k] && idx(oCol[k]) == i) oOn[k] = false
        cWarned[i] = false; cCoin[i] = -1; cMask[i] = 0
        if (c <= startCol + 3) { runType = PARK; runLeft = 0 }
        else if (runLeft <= 0) {
            if (lastType != PARK && rnd.nextFloat() < 0.7f) { runType = PARK; runLeft = 1 + (if (rnd.nextFloat() < 0.35f - diff * 0.2f) 1 else 0) }
            else {
                val roll = rnd.nextFloat()
                if (roll < 0.45f) { runType = ROAD; runLeft = 1 + rnd.nextInt(2 + (diff * 2.5f).toInt()) }
                else if (roll < 0.75f) { runType = SKY; runLeft = 1 + rnd.nextInt(2 + (diff * 1.5f).toInt()) }
                else if (roll < 0.9f) { runType = RAIL; runLeft = 1 }
                else { runType = PARK; runLeft = 1 }
            }
        }
        runLeft--
        val t = runType
        cType[i] = t
        val prevDir = cDir[idx(c - 1)]
        cDir[i] = if (lastType == t && rnd.nextFloat() < 0.75f) -prevDir else if (rnd.nextBoolean()) 1 else -1
        when (t) {
            PARK -> {
                var m = 0
                if (c > startCol + 1) {
                    val maxTrees = if (lastType == SKY) 1 else 1 + (diff * 2.5f).toInt()
                    val n = rnd.nextInt(maxTrees + 1)
                    for (k in 0 until n) m = m or (1 shl rnd.nextInt(ROWS))
                    // mindestens eine freie Verbindung zur Vorspalte sicherstellen
                    var guard = 0
                    while ((lastFree and m.inv() and 0x7F) == 0 && guard < 10) { m = m and (1 shl rnd.nextInt(ROWS)).inv(); guard++ }
                    if ((lastFree and m.inv() and 0x7F) == 0) m = 0
                }
                cMask[i] = m
                if (c > startCol + 2 && rnd.nextFloat() < 0.3f) {
                    val row = rnd.nextInt(ROWS); if ((m and (1 shl row)) == 0) cCoin[i] = row
                }
                lastFree = m.inv() and 0x7F
            }
            ROAD -> {
                cSpeed[i] = cs * (1.5f + rnd.nextFloat() * 1.3f + diff * 2.6f)
                cGapMin[i] = cs * (2.4f - diff * 0.8f); cGapVar[i] = cs * (3.2f - diff * 1.2f)
                cLenMin[i] = cs * 0.95f; cLenVar[i] = cs * 0.55f
                prefill(c); lastFree = 0x7F
            }
            SKY -> {
                cSpeed[i] = cs * (0.9f + rnd.nextFloat() * 0.8f + diff * 1.3f)
                cGapMin[i] = cs * (0.7f + diff * 0.5f); cGapVar[i] = cs * (0.9f + diff * 0.5f)
                cLenMin[i] = cs * (2.3f - diff * 0.8f); cLenVar[i] = cs * 0.9f
                prefill(c); lastFree = 0x7F
            }
            else -> { // RAIL
                cSpeed[i] = cs * 24f
                cNext[i] = 1.5f + rnd.nextFloat() * (3.2f - diff * 1.4f)
                lastFree = 0x7F
            }
        }
        lastType = t
    }

    private fun spawnObj(c: Int, y: Float, len: Float, color: Int): Boolean {
        for (k in 0 until MAXC) if (!oOn[k]) {
            oOn[k] = true; oCol[k] = c; oY[k] = y; oLen[k] = len; oColor[k] = color; return true
        }
        return false
    }

    private fun topFromS(i: Int, s: Float, len: Float) = if (cDir[i] > 0) -len + s else host.h - s

    private fun prefill(c: Int) {
        val i = idx(c); val rnd = host.rnd
        var s = rnd.nextFloat() * cGapMin[i]
        val s0 = s
        var firstStep = 0f
        while (s < host.h + cs * 3f) {
            val len = cLenMin[i] + rnd.nextFloat() * cLenVar[i]
            val gap = cGapMin[i] + rnd.nextFloat() * cGapVar[i]
            spawnObj(c, topFromS(i, s, len), len, carColors[rnd.nextInt(carColors.size)])
            if (firstStep == 0f) firstStep = len + gap
            s += len + gap
        }
        cNext[i] = firstStep - s0
    }

    // ------------------------------------------------------------------ Update
    override fun update(dt: Float) {
        if (dead) return
        val w = host.w; val h = host.h
        diff = ((maxCol - startCol) / 160f).coerceIn(0f, 1f)
        if (bumpT > 0f) bumpT -= dt

        // Kamera: Nachziehen zum Spieler + stetiges Nachrücken
        val px = playerX()
        val target = px - w * 0.4f
        if (camX < target) camX += (target - camX) * (dt * 3f).coerceAtMost(1f)
        if (host.time > 1.8f) camX += cs * (0.28f + diff * 0.75f) * dt
        ensureGen()

        val leftCol = floor(camX / cs).toInt() - 2
        val rightCol = genCol - 1

        // Spalten-Logik: Spawns und Bahn-Timer
        for (c in leftCol..rightCol) {
            val i = idx(c)
            when (cType[i]) {
                ROAD, SKY -> {
                    cNext[i] -= cSpeed[i] * dt
                    if (cNext[i] <= 0f) {
                        val len = cLenMin[i] + host.rnd.nextFloat() * cLenVar[i]
                        val gap = cGapMin[i] + host.rnd.nextFloat() * cGapVar[i]
                        spawnObj(c, topFromS(i, -cNext[i], len), len, carColors[host.rnd.nextInt(carColors.size)])
                        cNext[i] += len + gap
                    }
                }
                RAIL -> {
                    cNext[i] -= dt
                    if (cNext[i] < 1.1f && !cWarned[i]) {
                        cWarned[i] = true
                        if (abs(c - pCol) <= 3) host.sfx(6)
                    }
                    if (cNext[i] <= 0f) {
                        val len = cs * 8f
                        spawnObj(c, if (cDir[i] > 0) -len else h, len, 0)
                        cNext[i] = 2.2f + host.rnd.nextFloat() * (3.5f - diff * 1.6f)
                        cWarned[i] = false
                    }
                }
            }
        }

        // Objekte bewegen
        for (k in 0 until MAXC) if (oOn[k]) {
            val i = idx(oCol[k])
            if (oCol[k] < leftCol || oCol[k] > rightCol + 2) { oOn[k] = false; continue }
            oY[k] += cDir[i] * cSpeed[i] * dt
            if (cDir[i] > 0 && oY[k] > h + cs) oOn[k] = false
            else if (cDir[i] < 0 && oY[k] + oLen[k] < -cs) oOn[k] = false
        }

        // Spieler-Hüpfer
        if (hopT < 1f) {
            if (cType[idx(pCol)] == SKY && pFromCol == pCol) {
                val v = cDir[idx(pCol)] * cSpeed[idx(pCol)] * dt; fromY += v; toY += v
            }
            hopT = (hopT + dt / 0.11f).coerceAtMost(1f)
            pY = fromY + (toY - fromY) * hopT
            if (hopT >= 1f) { land(); if (dead) return }
        } else {
            if (queued != 0) { val q = queued; queued = 0; tryMove(q) }
            if (hopT >= 1f && cType[idx(pCol)] == SKY) {
                val pk = platformAt(pCol, pY)
                if (pk < 0) { die(true); return }
                pY += cDir[idx(pCol)] * cSpeed[idx(pCol)] * dt
                if (pY < top + cs * 0.15f || pY > h - cs * 0.15f) { die(true); return }
            }
        }

        // Kollision mit Autos / Zügen
        val colNow = if (hopT < 0.5f) pFromCol else pCol
        val ti = idx(colNow)
        if (cType[ti] == ROAD || cType[ti] == RAIL) {
            val half = cs * 0.3f
            for (k in 0 until MAXC) if (oOn[k] && oCol[k] == colNow) {
                if (pY + half > oY[k] + cs * 0.08f && pY - half < oY[k] + oLen[k] - cs * 0.08f) { die(false); return }
            }
        }

        // Vorhang
        val sx = playerX() - camX
        edgeWarn = ((cs * 2.5f - sx) / (cs * 2f)).coerceIn(0f, 1f)
        if (sx < cs * 0.45f) {
            host.sfx(7); host.shake(0.7f); host.burst(playerX() - camX, pY, 0xFFFF9EC7.toInt(), 36)
            dead = true; host.gameOver(); return
        }
    }

    private fun playerX(): Float {
        val a = (pFromCol + 0.5f) * cs; val b = (pCol + 0.5f) * cs
        return if (hopT >= 1f) b else a + (b - a) * hopT
    }

    private fun platformAt(c: Int, y: Float): Int {
        for (k in 0 until MAXC) if (oOn[k] && oCol[k] == c && y >= oY[k] - cs * 0.12f && y <= oY[k] + oLen[k] + cs * 0.12f) return k
        return -1
    }

    private fun isBlocked(c: Int, row: Int): Boolean {
        val i = idx(c); return cType[i] == PARK && (cMask[i] and (1 shl row)) != 0
    }

    private fun tryMove(dir: Int) {
        if (dead) return
        if (hopT < 1f) { queued = dir; return }
        val curSky = cType[idx(pCol)] == SKY
        var nc = pCol; var ny = pY
        when (dir) {
            1, 4 -> {
                nc = if (dir == 1) pCol + 1 else pCol - 1
                if (nc >= genCol) return
                val tSky = cType[idx(nc)] == SKY
                ny = if (tSky && curSky) pY else rowY(rowOf(pY))
                if (!tSky && isBlocked(nc, rowOf(ny))) { bump(); return }
                faceX = if (dir == 1) 1f else -1f; faceY = 0f
            }
            2, 3 -> {
                val d = if (dir == 2) -1 else 1
                if (curSky) {
                    ny = pY + d * cs
                    if (ny < top + cs * 0.3f || ny > host.h - cs * 0.3f) { bump(); return }
                } else {
                    val row = rowOf(pY) + d
                    if (row < 0 || row >= ROWS || isBlocked(pCol, row)) { bump(); return }
                    ny = rowY(row)
                }
                faceX = 0f; faceY = d.toFloat()
            }
        }
        pFromCol = pCol; pCol = nc
        fromY = pY; toY = ny; hopT = 0f
        host.sfx(0)
        if (nc > maxCol) {
            maxCol = nc; host.addScore(1)
            val sc = maxCol - startCol
            if (sc % 25 == 0) {
                host.sfx(4); host.popup((nc + 0.5f) * cs - camX, ny - cs, "$sc!", theme.accent2)
                host.burst((nc + 0.5f) * cs - camX, ny, theme.accent, 30)
            }
        }
    }

    private fun bump() { bumpT = 0.15f; host.sfx(5) }

    private fun land() {
        pY = toY; pFromCol = pCol
        val i = idx(pCol)
        if (cType[i] == SKY) {
            if (platformAt(pCol, pY) < 0) { die(true); return }
        } else if (cType[i] == PARK && cCoin[i] >= 0 && cCoin[i] == rowOf(pY)) {
            cCoin[i] = -1; host.addScore(3); host.sfx(1)
            val x = (pCol + 0.5f) * cs - camX
            host.popup(x, pY - cs * 0.6f, "+3", theme.accent)
            host.burst(x, pY, 0xFFFFE27A.toInt(), 18)
        }
    }

    private fun die(fall: Boolean) {
        if (dead) return
        dead = true
        val x = playerX() - camX
        if (fall) { host.sfx(3); host.burst(x, pY, 0xFF7FD6FF.toInt(), 30); host.shake(0.4f) }
        else { host.sfx(2); host.burst(x, pY, 0xFFFF7EB6.toInt(), 40); host.burst(x, pY, 0xFFFFFFFF.toInt(), 16); host.shake(0.9f) }
        host.gameOver()
    }

    // ------------------------------------------------------------------ Touch
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (tId != -1) return
        tId = id; tX = x; tY = y; tUsed = false
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != tId || tUsed) return
        val dy = y - tY; val dx = x - tX; val th = host.u * 0.06f
        if (abs(dy) > th && abs(dy) > abs(dx)) { tUsed = true; tryMove(if (dy < 0) 2 else 3) }
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id != tId) return
        tId = -1
        if (tUsed) return
        val dy = y - tY; val dx = x - tX; val th = host.u * 0.06f
        when {
            abs(dy) > th && abs(dy) > abs(dx) -> tryMove(if (dy < 0) 2 else 3)
            dx < -th && abs(dx) > abs(dy) -> tryMove(4)
            else -> tryMove(1)
        }
    }

    override fun intensity() = diff

    // ------------------------------------------------------------------ Render
    override fun render(c: Canvas) {
        val w = host.w; val h = host.h; val t = host.time
        c.drawColor(0xFFE6FAF6.toInt())
        val c0 = floor(camX / cs).toInt() - 1
        val c1 = c0 + (w / cs).toInt() + 3
        for (col in c0..c1) {
            if (col >= genCol) break
            val x0 = col * cs - camX; val x1 = x0 + cs; val i = idx(col)
            when (cType[i]) {
                PARK -> drawPark(c, col, i, x0, x1, t)
                ROAD -> drawRoad(c, col, i, x0, x1, t)
                SKY -> drawSky(c, col, i, x0, x1, t)
                else -> drawRail(c, col, i, x0, x1, t)
            }
        }
        // Objekte
        for (k in 0 until MAXC) if (oOn[k]) {
            val i = idx(oCol[k]); val x0 = oCol[k] * cs - camX
            if (x0 > w + cs || x0 < -2 * cs) continue
            when (cType[i]) {
                ROAD -> drawCar(c, x0, oY[k], oLen[k], oColor[k], cDir[i])
                SKY -> drawPlatform(c, x0, oY[k], oLen[k], cDir[i], t)
                RAIL -> drawTrain(c, x0, oY[k], oLen[k], cDir[i])
            }
        }
        // Bäume nach Objekten nicht nötig; Spieler
        drawPlayer(c, t)
        // Kopfbereich weich abdecken
        p.shader = null
        p.color = 0x66FFFFFF; c.drawRect(0f, 0f, w, top * 0.9f, p)
        // Vorhang
        drawCurtain(c, t)
    }

    private fun drawPark(c: Canvas, col: Int, i: Int, x0: Float, x1: Float, t: Float) {
        p.shader = null
        p.color = if ((col and 1) == 0) 0xFFC9F5DF.toInt() else 0xFFBEEFD5.toInt()
        c.drawRect(x0, 0f, x1, host.h, p)
        // Wegplatten und Blümchen
        for (row in 0 until ROWS) {
            val cy = rowY(row); val hsh = (col * 73 + row * 31) and 15
            if (hsh < 3) {
                p.color = 0xFFFFFFFF.toInt(); c.drawCircle(x0 + cs * (0.25f + hsh * 0.2f), cy + cs * 0.3f, cs * 0.05f, p)
                p.color = if (hsh == 1) 0xFFFF9EC7.toInt() else 0xFFFFE27A.toInt()
                c.drawCircle(x0 + cs * (0.25f + hsh * 0.2f), cy + cs * 0.3f, cs * 0.028f, p)
            } else if (hsh == 7) {
                p.color = 0x40FFFFFF; r.set(x0 + cs * 0.15f, cy - cs * 0.2f, x1 - cs * 0.15f, cy + cs * 0.2f)
                c.drawRoundRect(r, cs * 0.1f, cs * 0.1f, p)
            }
            if ((cMask[i] and (1 shl row)) != 0) drawSolarTree(c, (x0 + x1) * 0.5f, cy, t, col + row)
        }
        // Energiekugel
        if (cCoin[i] >= 0) {
            val cx = (x0 + x1) * 0.5f; val cy = rowY(cCoin[i]) + sin(t * 4f + col) * cs * 0.06f
            val pulse = 0.5f + 0.5f * sin(t * 6f + col)
            p.color = 0x55FFE27A; c.drawCircle(cx, cy, cs * (0.26f + pulse * 0.06f), p)
            p.color = 0xFFFFD24A.toInt(); c.drawCircle(cx, cy, cs * 0.16f, p)
            p.color = 0xFFFFF6C8.toInt(); c.drawCircle(cx - cs * 0.05f, cy - cs * 0.05f, cs * 0.06f, p)
        }
    }

    private fun drawSolarTree(c: Canvas, cx: Float, cy: Float, t: Float, seed: Int) {
        p.color = 0x2A22305A; c.drawOval(cx - cs * 0.36f, cy + cs * 0.12f, cx + cs * 0.4f, cy + cs * 0.42f, p)
        p.color = 0xFFFFFFFF.toInt(); r.set(cx - cs * 0.05f, cy, cx + cs * 0.05f, cy + cs * 0.32f); c.drawRoundRect(r, cs * 0.03f, cs * 0.03f, p)
        p.color = 0xFF3FD1C7.toInt(); c.drawCircle(cx, cy - cs * 0.05f, cs * 0.36f, p)
        p.color = 0xFF7FE8DE.toInt(); c.drawCircle(cx - cs * 0.06f, cy - cs * 0.1f, cs * 0.26f, p)
        // Solarpaneele im Kreis
        for (k in 0 until 6) {
            val a = k * 1.0472f + seed * 0.3f
            val px = cx + kotlin.math.cos(a) * cs * 0.22f; val py = cy - cs * 0.05f + sin(a) * cs * 0.22f
            p.color = 0xFF4A6FE3.toInt(); r.set(px - cs * 0.065f, py - cs * 0.065f, px + cs * 0.065f, py + cs * 0.065f)
            c.drawRoundRect(r, cs * 0.02f, cs * 0.02f, p)
            val glint = 0.5f + 0.5f * sin(t * 2.5f + k + seed)
            p.color = (((glint * 200).toInt() + 30) shl 24) or 0xFFFFFF
            c.drawRect(px - cs * 0.045f, py - cs * 0.045f, px - cs * 0.005f, py - cs * 0.025f, p)
        }
        p.color = 0xFFFFF1A6.toInt(); c.drawCircle(cx, cy - cs * 0.05f, cs * 0.07f, p)
    }

    private fun drawRoad(c: Canvas, col: Int, i: Int, x0: Float, x1: Float, t: Float) {
        p.shader = null
        p.color = 0xFFDCD6F7.toInt(); c.drawRect(x0, 0f, x1, host.h, p)
        p.color = 0xFFCFC8F2.toInt(); c.drawRect(x0, 0f, x0 + cs * 0.06f, host.h, p)
        // gestrichelte Trennlinie zur nächsten Straße
        if (cType[idx(col + 1)] == ROAD) {
            p.color = 0xCCFFFFFF.toInt()
            var y = -((t * cs * 0.3f) % (cs * 0.6f))
            while (y < host.h) { c.drawRect(x1 - cs * 0.025f, y, x1 + cs * 0.025f, y + cs * 0.3f, p); y += cs * 0.6f }
        } else { p.color = 0xFFFFFFFF.toInt(); c.drawRect(x1 - cs * 0.04f, 0f, x1, host.h, p) }
        if (cType[idx(col - 1)] != ROAD) { p.color = 0xFFFFFFFF.toInt(); c.drawRect(x0, 0f, x0 + cs * 0.04f, host.h, p) }
        // Richtungs-Pfeile
        pStroke.color = 0x559C8CF0.toInt(); pStroke.strokeWidth = cs * 0.05f
        val d = cDir[i]; val cx = (x0 + x1) * 0.5f
        val off = (t * cSpeed[i] * 0.4f) % (cs * 2f)
        var y = top - cs * 2f + if (d > 0) off else cs * 2f - off
        while (y < host.h + cs) {
            path.reset()
            path.moveTo(cx - cs * 0.15f, y - d * cs * 0.08f); path.lineTo(cx, y + d * cs * 0.08f); path.lineTo(cx + cs * 0.15f, y - d * cs * 0.08f)
            c.drawPath(path, pStroke)
            y += cs * 2f
        }
    }

    private fun drawSky(c: Canvas, col: Int, i: Int, x0: Float, x1: Float, t: Float) {
        c.drawRect(x0, 0f, x1, host.h, pSky)
        // ferne Stadt tief unten (Parallax-Punkte)
        p.shader = null
        for (k in 0 until 5) {
            val hs = (col * 37 + k * 53) and 63
            val bx = x0 + cs * ((hs and 7) / 8f) + cs * 0.05f
            val by = ((hs * 0.13f + t * 0.02f * (1 + (k and 1))) % 1f) * host.h
            p.color = if ((k and 1) == 0) 0x55FFFFFF else 0x40A6F0E8
            r.set(bx, by, bx + cs * 0.1f, by + cs * (0.12f + (hs and 3) * 0.05f)); c.drawRect(r, p)
        }
        // Wölkchen
        val cyc = ((col * 0.37f + t * 0.03f) % 1f) * (host.h + cs * 2f) - cs
        p.color = 0x99FFFFFF.toInt()
        c.drawOval(x0 + cs * 0.1f, cyc, x0 + cs * 0.7f, cyc + cs * 0.25f, p)
        c.drawOval(x0 + cs * 0.35f, cyc - cs * 0.08f, x0 + cs * 0.9f, cyc + cs * 0.2f, p)
        // leuchtende Führungsschienen
        val glow = 0.6f + 0.4f * sin(t * 3f + col)
        p.color = (((glow * 160).toInt()) shl 24) or 0x5FF2E6
        c.drawRect(x0, 0f, x0 + cs * 0.03f, host.h, p); c.drawRect(x1 - cs * 0.03f, 0f, x1, host.h, p)
    }

    private fun drawRail(c: Canvas, col: Int, i: Int, x0: Float, x1: Float, t: Float) {
        p.shader = null
        p.color = 0xFFEFF2F8.toInt(); c.drawRect(x0, 0f, x1, host.h, p)
        p.color = 0xFFD8DEEA.toInt()
        var y = 0f
        while (y < host.h) { c.drawRect(x0 + cs * 0.12f, y, x1 - cs * 0.12f, y + cs * 0.06f, p); y += cs * 0.25f }
        p.color = 0xFF9AA6C2.toInt()
        c.drawRect(x0 + cs * 0.22f, 0f, x0 + cs * 0.27f, host.h, p); c.drawRect(x1 - cs * 0.27f, 0f, x1 - cs * 0.22f, host.h, p)
        p.color = 0xFF5FF2E6.toInt(); c.drawRect(x0 + cs * 0.47f, 0f, x0 + cs * 0.53f, host.h, p)
        // Warnung
        val warn = cNext[i] < 1.1f
        val ly = top + cs * 0.2f; val lx = (x0 + x1) * 0.5f
        p.color = 0xFF22305A.toInt(); r.set(lx - cs * 0.2f, ly - cs * 0.14f, lx + cs * 0.2f, ly + cs * 0.14f); c.drawRoundRect(r, cs * 0.1f, cs * 0.1f, p)
        val on = warn && ((t * 8f).toInt() and 1) == 0
        p.color = if (on) 0xFFFF5C8A.toInt() else 0xFF55607E.toInt(); c.drawCircle(lx - cs * 0.09f, ly, cs * 0.07f, p)
        p.color = if (warn && !on) 0xFFFF5C8A.toInt() else 0xFF55607E.toInt(); c.drawCircle(lx + cs * 0.09f, ly, cs * 0.07f, p)
        if (warn) { p.color = if (on) 0x40FF5C8A else 0x18FF5C8A; c.drawRect(x0, top, x1, host.h, p) }
    }

    private fun drawCar(c: Canvas, x0: Float, y: Float, len: Float, color: Int, dir: Int) {
        val cx = x0 + cs * 0.5f; val hw = cs * 0.34f
        p.shader = null
        p.color = 0x3022305A; r.set(cx - hw + cs * 0.06f, y + cs * 0.1f, cx + hw + cs * 0.06f, y + len + cs * 0.1f); c.drawRoundRect(r, hw, hw * 0.9f, p)
        p.color = 0x665FF2E6; r.set(cx - hw - cs * 0.04f, y - cs * 0.02f, cx + hw + cs * 0.04f, y + len + cs * 0.02f); c.drawRoundRect(r, hw, hw, p)
        p.color = color; r.set(cx - hw, y, cx + hw, y + len); c.drawRoundRect(r, hw * 0.9f, hw * 0.8f, p)
        p.color = 0x50FFFFFF; r.set(cx - hw * 0.7f, y + cs * 0.05f, cx - hw * 0.2f, y + len - cs * 0.05f); c.drawRoundRect(r, hw * 0.3f, hw * 0.3f, p)
        // Glaskuppel vorn
        val fy = if (dir > 0) y + len - cs * 0.3f else y + cs * 0.3f
        p.color = 0xFF22305A.toInt(); c.drawCircle(cx, fy, hw * 0.62f, p)
        p.color = 0xFF9BE8F5.toInt(); c.drawCircle(cx - hw * 0.15f, fy - hw * 0.15f, hw * 0.22f, p)
        // Scheinwerfer
        val hy = if (dir > 0) y + len else y
        p.color = 0x66FFF6C8; c.drawCircle(cx, hy + dir * cs * 0.12f, cs * 0.18f, p)
        p.color = 0xFFFFFFFF.toInt(); c.drawCircle(cx - hw * 0.55f, hy - dir * cs * 0.04f, cs * 0.04f, p); c.drawCircle(cx + hw * 0.55f, hy - dir * cs * 0.04f, cs * 0.04f, p)
        // Rücklicht
        val ty = if (dir > 0) y + cs * 0.04f else y + len - cs * 0.04f
        p.color = 0xFFFF7EB6.toInt(); c.drawRect(cx - hw * 0.5f, ty - cs * 0.02f, cx + hw * 0.5f, ty + cs * 0.02f, p)
    }

    private fun drawPlatform(c: Canvas, x0: Float, y: Float, len: Float, dir: Int, t: Float) {
        val cx = x0 + cs * 0.5f; val hw = cs * 0.42f
        p.shader = null
        p.color = 0x3022305A; r.set(cx - hw + cs * 0.08f, y + cs * 0.14f, cx + hw + cs * 0.08f, y + len + cs * 0.14f); c.drawRoundRect(r, cs * 0.12f, cs * 0.12f, p)
        p.color = 0xFF5FF2E6.toInt(); r.set(cx - hw, y, cx + hw, y + len); c.drawRoundRect(r, cs * 0.14f, cs * 0.14f, p)
        p.color = 0xFFF7FCFF.toInt(); r.set(cx - hw + cs * 0.05f, y + cs * 0.05f, cx + hw - cs * 0.05f, y + len - cs * 0.05f); c.drawRoundRect(r, cs * 0.1f, cs * 0.1f, p)
        // laufende Bandstreifen
        p.color = 0xFFD5EEF7.toInt()
        val step = cs * 0.22f
        var sy = y + cs * 0.08f + ((t * cSpeedDirOff(dir)) % step + step) % step
        while (sy < y + len - cs * 0.1f) { c.drawRect(cx - hw + cs * 0.1f, sy, cx + hw - cs * 0.1f, sy + cs * 0.04f, p); sy += step }
        // Lichter an den Enden
        val blink = 0.5f + 0.5f * sin(t * 6f + y * 0.01f)
        p.color = (((blink * 200).toInt() + 55) shl 24) or 0xFF7EB6
        c.drawCircle(cx, y + cs * 0.07f, cs * 0.04f, p); c.drawCircle(cx, y + len - cs * 0.07f, cs * 0.04f, p)
    }

    private fun cSpeedDirOff(dir: Int) = dir * cs * 0.6f

    private fun drawTrain(c: Canvas, x0: Float, y: Float, len: Float, dir: Int) {
        val cx = x0 + cs * 0.5f; val hw = cs * 0.4f
        p.shader = null
        p.color = 0x3022305A; r.set(cx - hw + cs * 0.08f, y + cs * 0.1f, cx + hw + cs * 0.08f, y + len + cs * 0.1f); c.drawRoundRect(r, hw, hw, p)
        p.color = 0xFFFFFFFF.toInt(); r.set(cx - hw, y, cx + hw, y + len); c.drawRoundRect(r, hw, hw * 1.6f, p)
        p.color = 0xFF19BFB0.toInt(); c.drawRect(cx - hw * 0.15f, y + cs * 0.3f, cx + hw * 0.15f, y + len - cs * 0.3f, p)
        p.color = 0xFF9BE8F5.toInt()
        var wy = y + cs * 0.5f
        while (wy < y + len - cs * 0.6f) {
            c.drawRect(cx - hw * 0.75f, wy, cx - hw * 0.35f, wy + cs * 0.3f, p); c.drawRect(cx + hw * 0.35f, wy, cx + hw * 0.75f, wy + cs * 0.3f, p)
            wy += cs * 0.5f
        }
        val ny = if (dir > 0) y + len - cs * 0.25f else y + cs * 0.25f
        p.color = 0xFFFF7EB6.toInt(); c.drawCircle(cx, ny, hw * 0.45f, p)
    }

    private fun drawPlayer(c: Canvas, t: Float) {
        if (dead) return
        val x = playerX() - camX
        val arc = sin(hopT * Math.PI.toFloat()) * cs * 0.18f
        val squash = if (hopT < 1f) 1f + 0.12f * sin(hopT * Math.PI.toFloat()) else 1f + 0.03f * sin(t * 5f)
        val bx = if (bumpT > 0f) sin(bumpT * 80f) * cs * 0.04f else 0f
        val cx = x + bx; val cy = pY - arc
        val rad = cs * 0.3f
        p.shader = null
        // Schwebeschatten + Düsenlicht
        p.color = 0x3322305A; c.drawOval(x - rad * (1f - arc / cs), pY + rad * 0.6f, x + rad * (1f - arc / cs), pY + rad * 1.0f, p)
        p.color = 0x885FF2E6.toInt(); c.drawOval(cx - rad * 0.5f, cy + rad * 0.75f, cx + rad * 0.5f, cy + rad * 1.0f, p)
        // Antenne
        pStroke.color = 0xFF9AA6C2.toInt(); pStroke.strokeWidth = cs * 0.03f
        c.drawLine(cx, cy - rad * squash, cx + faceX * rad * 0.2f, cy - rad * squash - cs * 0.16f, pStroke)
        val blink = ((t * 3f).toInt() and 1) == 0
        p.color = if (blink) 0xFFFF7EB6.toInt() else 0xFFFFB8D8.toInt()
        c.drawCircle(cx + faceX * rad * 0.2f, cy - rad * squash - cs * 0.17f, cs * 0.05f, p)
        // Körper
        p.color = 0xFFC9D4EA.toInt(); r.set(cx - rad / squash - cs * 0.015f, cy - rad * squash - cs * 0.015f, cx + rad / squash + cs * 0.015f, cy + rad * squash + cs * 0.015f); c.drawOval(r, p)
        p.color = 0xFFFFFFFF.toInt(); r.set(cx - rad / squash, cy - rad * squash, cx + rad / squash, cy + rad * squash); c.drawOval(r, p)
        // Visier
        val vx = cx + faceX * rad * 0.2f; val vy = cy + faceY * rad * 0.15f - rad * 0.08f
        p.color = 0xFF22305A.toInt(); r.set(vx - rad * 0.68f, vy - rad * 0.36f, vx + rad * 0.68f, vy + rad * 0.36f); c.drawRoundRect(r, rad * 0.36f, rad * 0.36f, p)
        // Augen (blinzeln)
        val eyeOpen = if ((t % 3.2f) < 0.12f) 0.25f else 1f
        p.color = 0xFF5FF2E6.toInt()
        r.set(vx - rad * 0.4f, vy - rad * 0.16f * eyeOpen, vx - rad * 0.14f, vy + rad * 0.16f * eyeOpen); c.drawOval(r, p)
        r.set(vx + rad * 0.14f, vy - rad * 0.16f * eyeOpen, vx + rad * 0.4f, vy + rad * 0.16f * eyeOpen); c.drawOval(r, p)
        // Wangen
        p.color = 0x66FF9EC7; c.drawCircle(cx - rad * 0.55f, cy + rad * 0.4f, rad * 0.14f, p); c.drawCircle(cx + rad * 0.55f, cy + rad * 0.4f, rad * 0.14f, p)
    }

    private fun drawCurtain(c: Canvas, t: Float) {
        c.drawRect(0f, 0f, cs * 1.8f, host.h, pCurtain)
        p.shader = null
        // wogende Wolkenkante
        for (k in 0..10) {
            val yy = k * host.h / 10f
            val rr = cs * (0.35f + 0.12f * sin(t * 2.2f + k * 1.3f))
            p.color = 0xE6FFD9EC.toInt(); c.drawCircle(cs * 0.2f + sin(t * 1.7f + k) * cs * 0.08f, yy, rr, p)
            p.color = 0xCCFFFFFF.toInt(); c.drawCircle(cs * 0.05f + sin(t * 1.3f + k * 2f) * cs * 0.06f, yy + cs * 0.2f, rr * 0.7f, p)
        }
        if (edgeWarn > 0f) {
            val a = (edgeWarn * (0.5f + 0.5f * sin(t * 12f)) * 120f).toInt()
            p.color = (a shl 24) or 0xFF5C8A
            c.drawRect(0f, 0f, cs * 0.12f, host.h, p)
        }
    }
}
