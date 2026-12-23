package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Laser Labyrinth – Neon-Rasterlabyrinth nach dem Prinzip von Pac-Man (1980), eigene Gestaltung.
 * Ein Lichtpunkt sammelt Energiepunkte, Wachdrohnen jagen ihn, Kraftkristalle erlauben das Zappen
 * der Drohnen, ab Level 2 fegen angekündigte Laserstrahlen durch Reihen und Spalten.
 */
class LaserLabyrinth : MiniGame() {

    override val info = GameInfo(12, "laserlabyrinth", "Laser Labyrinth", "Pac-Man (1980)",
        "Wische, um die Richtung zu wählen, sammle alle Energiepunkte und meide die Drohnen.",
        "Swipe to steer, collect every energy dot and dodge the drones.")

    override val theme = Theme(0xFF05030F.toInt(), 0xCC140A2E.toInt(), 0xFFE8F6FF.toInt(),
        0xFF00F0FF.toInt(), 0xFFFF2BD6.toInt(), Typeface.create("monospace", Typeface.BOLD))

    override val song = Song(bpm = 132f, bpmMax = 172f, root = 57, scale = Scales.HARM_MINOR,
        progression = intArrayOf(0, 5, 3, 4, 0, 5, 1, 4), leadWave = Wave.PULSE12, bassWave = Wave.TRI,
        arpWave = Wave.PULSE25, drums = Drums.BREAK, bassStyle = BassStyle.ARP, swing = 0f,
        density = 0.62f, leadOctave = 1, echo = 0.28f, vibrato = 0.2f, seed = 1980)

    override val sfx = arrayOf(
        SfxDef(Wave.PULSE12, 1180f, 1420f, 0.045f, 0.12f),                                   // 0 Punkt A
        SfxDef(Wave.PULSE12, 990f, 1180f, 0.045f, 0.12f),                                    // 1 Punkt B
        SfxDef(Wave.SAW, 440f, 440f, 0.4f, 0.24f, arp = intArrayOf(0, 3, 7, 12, 15, 19)),     // 2 Kraftkristall
        SfxDef(Wave.PULSE50, 1800f, 160f, 0.28f, 0.28f, noise = 0.3f, crush = 0.5f),         // 3 Drohne gezappt
        SfxDef(Wave.PULSE25, 523f, 523f, 0.7f, 0.26f, arp = intArrayOf(0, 7, 12, 15, 19, 24)),// 4 Level geschafft
        SfxDef(Wave.SINE, 620f, 660f, 0.3f, 0.16f, vibrato = 0.8f),                          // 5 Laser-Warnung
        SfxDef(Wave.SAW, 260f, 55f, 0.5f, 0.3f, noise = 0.45f, crush = 0.6f),                // 6 Laser feuert
        SfxDef(Wave.SAW, 900f, 40f, 0.9f, 0.35f, noise = 0.6f, crush = 0.4f)                 // 7 Tod
    )

    // ---------------------------------------------------------------- Raster
    private companion object {
        const val C = 27
        const val R = 11
        const val N = C * R
        const val MAXD = 5
        const val TRAIL = 14
        val DX = intArrayOf(1, 0, -1, 0)
        val DY = intArrayOf(0, 1, 0, -1)
        val NEON = intArrayOf(0xFF00F0FF.toInt(), 0xFFFF2BD6.toInt(), 0xFF7CFF3A.toInt(),
            0xFFFFA21F.toInt(), 0xFF8A5CFF.toInt(), 0xFF00FFA8.toInt())
        val DRONE_COL = intArrayOf(0xFFFF3355.toInt(), 0xFFFF8A1F.toInt(), 0xFFFF2BD6.toInt(),
            0xFFFFE03A.toInt(), 0xFFB4FF2E.toInt())
        const val SPAWN_X = 13
        const val SPAWN_Y = 5
        const val START_X = 13
        const val START_Y = 9
    }

    private val wall = BooleanArray(N)
    private val dot = BooleanArray(N)
    private val crystal = BooleanArray(N)
    private val visited = BooleanArray(65)
    private val stack = IntArray(70)
    private val opts = IntArray(4)
    private var dotsLeft = 0
    private var dotsTotal = 1

    // Geometrie
    private var cs = 0f
    private var ox = 0f
    private var oy = 0f

    // Spieler
    private var px = 0; private var py = 0; private var pDir = -1; private var pProg = 0f; private var queued = -1
    private var pSpeed = 5f
    private var eatToggle = false
    private val trailX = FloatArray(TRAIL); private val trailY = FloatArray(TRAIL); private var trailHead = 0

    // Drohnen: state 0 = wartet, 1 = aktiv, 2 = zerstört (Respawn)
    private val dState = IntArray(MAXD); private val dx = IntArray(MAXD); private val dy = IntArray(MAXD)
    private val dDir = IntArray(MAXD); private val dProg = FloatArray(MAXD); private val dTimer = FloatArray(MAXD)
    private val dFright = BooleanArray(MAXD); private val dTx = IntArray(MAXD); private val dTy = IntArray(MAXD)
    private val dRetarget = FloatArray(MAXD)
    private var droneCount = 3
    private var dSpeed = 4f
    private var frightT = 0f
    private var combo = 0
    private var modeT = 0f
    private var scatter = false

    // Laser
    private var laserMode = 0; private var laserRow = true; private var laserIdx = 0
    private var laserT = 0f; private var laserNext = 8f

    private var level = 1
    private var levelPause = 0f
    private var levelTime = 0f
    private var over = false
    private var anim = 0f
    private var neon = NEON[0]

    // Ausgabe von pos()
    private var outX = 0f; private var outY = 0f

    // Zeichenmittel
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val glow = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val bgPaint = Paint()
    private val wallFill = Path()
    private val wallEdge = Path()
    private val shape = Path()
    private var bgShader: LinearGradient? = null
    private var shaderH = -1f

    // ---------------------------------------------------------------- Hilfen
    private fun open(x: Int, y: Int) = x in 0 until C && y in 0 until R && !wall[y * C + x]

    private fun carve(x: Int, y: Int) { wall[y * C + x] = false; wall[y * C + (C - 1 - x)] = false }

    private fun pos(tx: Int, ty: Int, dir: Int, prog: Float) {
        val fx = if (dir >= 0) DX[dir] * prog else 0f
        val fy = if (dir >= 0) DY[dir] * prog else 0f
        outX = ox + (tx + fx + 0.5f) * cs
        outY = oy + (ty + fy + 0.5f) * cs
    }

    private fun layout() {
        cs = min(host.w * 0.865f / C, host.h * 0.835f / R)
        ox = (host.w - C * cs) / 2f
        oy = host.h * 0.14f + (host.h * 0.845f - R * cs) / 2f
    }

    // ---------------------------------------------------------------- Labyrinth
    private fun generate() {
        val rnd = host.rnd
        wall.fill(true); visited.fill(false)
        // Zellen auf ungeraden Koordinaten: 13 × 5
        fun cell(cx: Int, cy: Int) = cy * 13 + cx
        var sp = 0
        val sx = 6; val sy = 4
        carve(2 * sx + 1, 2 * sy + 1)
        visited[cell(sx, sy)] = true; visited[cell(12 - sx, sy)] = true
        stack[sp++] = cell(sx, sy)
        while (sp > 0) {
            val cur = stack[sp - 1]
            val cx = cur % 13; val cy = cur / 13
            var n = 0
            for (d in 0..3) {
                val nx = cx + DX[d]; val ny = cy + DY[d]
                if (nx in 0..12 && ny in 0..4 && !visited[cell(nx, ny)]) opts[n++] = d
            }
            if (n == 0) { sp--; continue }
            val d = opts[rnd.nextInt(n)]
            val nx = cx + DX[d]; val ny = cy + DY[d]
            carve(2 * cx + 1 + DX[d], 2 * cy + 1 + DY[d])
            carve(2 * nx + 1, 2 * ny + 1)
            visited[cell(nx, ny)] = true; visited[cell(12 - nx, ny)] = true
            if (sp < stack.size) stack[sp++] = cell(nx, ny)
        }
        // Sackgassen entfernen (Labyrinth mit Schleifen wie beim Vorbild)
        for (pass in 0..2) for (cy in 0..4) for (cx in 0..6) {
            val x = 2 * cx + 1; val y = 2 * cy + 1
            var links = 0; var n = 0
            for (d in 0..3) {
                if (open(x + DX[d], y + DY[d])) links++
                else if (x + 2 * DX[d] in 1 until C - 1 && y + 2 * DY[d] in 1 until R - 1) opts[n++] = d
            }
            if (links < 2 && n > 0) { val d = opts[rnd.nextInt(n)]; carve(x + DX[d], y + DY[d]) }
        }
        // Zusätzliche Schleifen
        var extra = 5 + rnd.nextInt(4)
        var guard = 0
        while (extra > 0 && guard++ < 200) {
            val cx = rnd.nextInt(7); val cy = rnd.nextInt(5); val d = rnd.nextInt(4)
            val x = 2 * cx + 1; val y = 2 * cy + 1
            val wx = x + DX[d]; val wy = y + DY[d]
            if (x + 2 * DX[d] in 1 until C - 1 && y + 2 * DY[d] in 1 until R - 1 && !open(wx, wy)) { carve(wx, wy); extra-- }
        }
        // Punkte und Kristalle
        dotsLeft = 0
        for (i in 0 until N) { dot[i] = !wall[i]; crystal[i] = false }
        dot[START_Y * C + START_X] = false
        dot[SPAWN_Y * C + SPAWN_X] = false
        val cIdx1 = 1 * C + 1; val cIdx2 = 1 * C + (C - 2); val cIdx3 = 9 * C + 1; val cIdx4 = 9 * C + (C - 2)
        crystal[cIdx1] = true; crystal[cIdx2] = true; crystal[cIdx3] = true; crystal[cIdx4] = true
        dot[cIdx1] = false; dot[cIdx2] = false; dot[cIdx3] = false; dot[cIdx4] = false
        for (i in 0 until N) if (dot[i]) dotsLeft++
        dotsTotal = dotsLeft + 4
        dotsLeft += 4
        buildWallPaths()
    }

    private fun buildWallPaths() {
        wallFill.reset(); wallEdge.reset()
        for (y in 0 until R) for (x in 0 until C) {
            if (!wall[y * C + x]) continue
            val l = ox + x * cs; val t = oy + y * cs
            wallFill.addRect(l, t, l + cs, t + cs, Path.Direction.CW)
            val ins = cs * 0.18f
            if (open(x + 1, y)) { wallEdge.moveTo(l + cs - ins, t); wallEdge.lineTo(l + cs - ins, t + cs) }
            if (open(x - 1, y)) { wallEdge.moveTo(l + ins, t); wallEdge.lineTo(l + ins, t + cs) }
            if (open(x, y + 1)) { wallEdge.moveTo(l, t + cs - ins); wallEdge.lineTo(l + cs, t + cs - ins) }
            if (open(x, y - 1)) { wallEdge.moveTo(l, t + ins); wallEdge.lineTo(l + cs, t + ins) }
        }
    }

    // ---------------------------------------------------------------- Rundenlogik
    override fun reset() {
        layout()
        level = 1; over = false; anim = 0f
        startLevel(true)
    }

    private fun startLevel(first: Boolean) {
        generate()
        neon = NEON[(level - 1) % NEON.size]
        px = START_X; py = START_Y; pDir = -1; pProg = 0f; queued = -1
        pSpeed = min(7f, 5.2f + 0.25f * (level - 1))
        dSpeed = min(7.1f, 4.0f + 0.42f * (level - 1))
        droneCount = min(MAXD, 2 + level)
        val delay = if (first) 1.6f else 1.2f
        for (i in 0 until MAXD) {
            dState[i] = 0; dx[i] = SPAWN_X; dy[i] = SPAWN_Y; dDir[i] = -1; dProg[i] = 0f
            dTimer[i] = delay + i * 1.4f; dFright[i] = false; dRetarget[i] = 0f
        }
        frightT = 0f; combo = 0; modeT = 0f; scatter = false
        laserMode = 0; laserNext = 6f + host.rnd.nextFloat() * 3f
        levelTime = 0f
        pos(px, py, -1, 0f)
        for (i in 0 until TRAIL) { trailX[i] = outX; trailY[i] = outY }
        host.popup(outX, outY - cs, if (first) "GO!" else "LEVEL $level", neon)
    }

    override fun update(dt: Float) {
        if (over) return
        anim += dt
        if (levelPause > 0f) {
            levelPause -= dt
            if (levelPause <= 0f) { level++; startLevel(false) }
            return
        }
        levelTime += dt

        movePlayer(dt)
        if (over || levelPause > 0f) return
        updateMode(dt)
        if (frightT > 0f) {
            frightT -= dt
            if (frightT <= 0f) { for (i in 0 until MAXD) dFright[i] = false }
        }
        for (i in 0 until droneCount) updateDrone(i, dt)
        updateLaser(dt)
        if (!over) checkCollisions()

        pos(px, py, pDir, pProg)
        trailHead = (trailHead + 1) % TRAIL
        trailX[trailHead] = outX; trailY[trailHead] = outY
    }

    private fun movePlayer(dt: Float) {
        if (pDir < 0) {
            if (queued >= 0 && open(px + DX[queued], py + DY[queued])) { pDir = queued; pProg = 0f } else return
        }
        if (queued >= 0 && queued == (pDir + 2) % 4) {
            px += DX[pDir]; py += DY[pDir]; pDir = queued; pProg = 1f - pProg
        }
        pProg += pSpeed * dt
        while (pProg >= 1f) {
            px += DX[pDir]; py += DY[pDir]; pProg -= 1f
            arrive()
            if (levelPause > 0f) return
            if (queued >= 0 && open(px + DX[queued], py + DY[queued])) pDir = queued
            else if (!open(px + DX[pDir], py + DY[pDir])) { pDir = -1; pProg = 0f; return }
        }
    }

    private fun arrive() {
        val i = py * C + px
        if (dot[i]) {
            dot[i] = false; dotsLeft--
            host.addScore(1)
            eatToggle = !eatToggle
            host.sfx(if (eatToggle) 0 else 1)
        } else if (crystal[i]) {
            crystal[i] = false; dotsLeft--
            host.addScore(5); host.sfx(2)
            pos(px, py, -1, 0f)
            host.burst(outX, outY, theme.accent, 30)
            host.popup(outX, outY - cs * 0.6f, "OVERCHARGE", theme.accent)
            frightT = (6.2f - 0.45f * level).coerceAtLeast(2.6f); combo = 0
            for (k in 0 until droneCount) if (dState[k] == 1) {
                dFright[k] = true
                if (dDir[k] >= 0) { dx[k] += DX[dDir[k]]; dy[k] += DY[dDir[k]]; dDir[k] = (dDir[k] + 2) % 4; dProg[k] = 1f - dProg[k] }
            }
        }
        if (dotsLeft <= 0) levelClear()
    }

    private fun levelClear() {
        val bonus = 20 * level
        host.addScore(bonus); host.sfx(4); host.shake(0.3f)
        pos(px, py, -1, 0f)
        host.popup(outX, outY - cs, "CLEAR +$bonus", theme.accent2)
        for (k in 0 until 5) {
            host.burst(ox + C * cs * (0.1f + 0.2f * k), oy + R * cs * 0.5f, NEON[(level + k) % NEON.size], 18)
        }
        levelPause = 1.4f; laserMode = 0
    }

    private fun updateMode(dt: Float) {
        modeT += dt
        if (scatter && modeT > 4f) { scatter = false; modeT = 0f }
        else if (!scatter && modeT > 17f) { scatter = true; modeT = 0f }
    }

    private fun droneSpeed(i: Int): Float {
        val elroy = 0.9f * (1f - dotsLeft.toFloat() / dotsTotal)
        val creep = min(0.6f, levelTime * 0.008f)
        val s = dSpeed + elroy + creep
        return if (dFright[i]) s * 0.55f else s
    }

    private fun updateDrone(i: Int, dt: Float) {
        when (dState[i]) {
            0, 2 -> {
                dTimer[i] -= dt
                if (dTimer[i] <= 0f) {
                    dState[i] = 1; dx[i] = SPAWN_X; dy[i] = SPAWN_Y; dDir[i] = -1; dProg[i] = 0f; dFright[i] = false
                    chooseDir(i)
                    pos(dx[i], dy[i], -1, 0f)
                    host.burst(outX, outY, DRONE_COL[i], 10)
                }
                return
            }
        }
        dRetarget[i] -= dt
        if (dDir[i] < 0) { chooseDir(i); if (dDir[i] < 0) return }
        dProg[i] += droneSpeed(i) * dt
        while (dProg[i] >= 1f) {
            dx[i] += DX[dDir[i]]; dy[i] += DY[dDir[i]]; dProg[i] -= 1f
            chooseDir(i)
            if (dDir[i] < 0) { dProg[i] = 0f; return }
        }
    }

    private fun target(i: Int) {
        if (scatter) {
            dTx[i] = if (i % 2 == 0) 1 else C - 2; dTy[i] = if (i < 2) 1 else R - 2
            if (i == 4) { dTx[i] = C / 2; dTy[i] = R - 2 }
            return
        }
        when (i) {
            1 -> {
                val d = if (pDir >= 0) pDir else 0
                dTx[i] = px + DX[d] * 4; dTy[i] = py + DY[d] * 4
            }
            2 -> {
                if (dRetarget[i] <= 0f || (dx[i] == dTx[i] && dy[i] == dTy[i])) {
                    dTx[i] = host.rnd.nextInt(C); dTy[i] = host.rnd.nextInt(R); dRetarget[i] = 3.5f
                }
            }
            3 -> {
                val far = abs(dx[i] - px) + abs(dy[i] - py) > 7
                if (far) { dTx[i] = px; dTy[i] = py } else { dTx[i] = 1; dTy[i] = R - 2 }
            }
            else -> { dTx[i] = px; dTy[i] = py }
        }
    }

    private fun chooseDir(i: Int) {
        val x = dx[i]; val y = dy[i]
        val back = if (dDir[i] >= 0) (dDir[i] + 2) % 4 else -1
        var n = 0
        for (d in 0..3) if (d != back && open(x + DX[d], y + DY[d])) opts[n++] = d
        if (n == 0) { dDir[i] = if (back >= 0 && open(x + DX[back], y + DY[back])) back else -1; return }
        if (n == 1) { dDir[i] = opts[0]; return }
        val rnd = host.rnd
        val randomness = if (dFright[i]) 0.35f else 0.14f
        if (rnd.nextFloat() < randomness) { dDir[i] = opts[rnd.nextInt(n)]; return }
        target(i)
        var best = opts[0]; var bestV = if (dFright[i]) -1 else Int.MAX_VALUE
        for (k in 0 until n) {
            val d = opts[k]
            val ex = x + DX[d] - (if (dFright[i]) px else dTx[i])
            val ey = y + DY[d] - (if (dFright[i]) py else dTy[i])
            val v = ex * ex + ey * ey
            if (if (dFright[i]) v > bestV else v < bestV) { bestV = v; best = d }
        }
        dDir[i] = best
    }

    private fun updateLaser(dt: Float) {
        if (level < 2) return
        when (laserMode) {
            0 -> {
                laserNext -= dt
                if (laserNext <= 0f) {
                    laserMode = 1; laserT = 1.6f
                    laserRow = host.rnd.nextBoolean()
                    laserIdx = if (laserRow) 1 + 2 * host.rnd.nextInt(5) else 1 + 2 * host.rnd.nextInt(13)
                    host.sfx(5)
                }
            }
            1 -> {
                laserT -= dt
                if (laserT <= 0f) { laserMode = 2; laserT = 0.55f; host.sfx(6); host.shake(0.35f) }
            }
            2 -> {
                laserT -= dt
                // Treffer prüfen
                pos(px, py, pDir, pProg)
                val beam = if (laserRow) oy + (laserIdx + 0.5f) * cs else ox + (laserIdx + 0.5f) * cs
                val p = if (laserRow) outY else outX
                if (abs(p - beam) < cs * 0.42f) { die(); return }
                for (k in 0 until droneCount) if (dState[k] == 1) {
                    pos(dx[k], dy[k], dDir[k], dProg[k])
                    val q = if (laserRow) outY else outX
                    if (abs(q - beam) < cs * 0.42f) zap(k, 15)
                }
                if (laserT <= 0f) {
                    laserMode = 0
                    laserNext = (9.5f - 0.6f * level).coerceAtLeast(3.8f) + host.rnd.nextFloat() * 2.5f
                }
            }
        }
    }

    private fun zap(k: Int, pts: Int) {
        pos(dx[k], dy[k], dDir[k], dProg[k])
        host.addScore(pts); host.sfx(3); host.shake(0.25f)
        host.burst(outX, outY, DRONE_COL[k], 26)
        host.burst(outX, outY, Color.WHITE, 10)
        host.popup(outX, outY - cs * 0.5f, "+$pts", DRONE_COL[k])
        dState[k] = 2; dTimer[k] = 3.5f; dFright[k] = false
    }

    private fun checkCollisions() {
        pos(px, py, pDir, pProg)
        val pX = outX; val pY = outY
        val lim = cs * 0.62f
        for (k in 0 until droneCount) {
            if (dState[k] != 1) continue
            pos(dx[k], dy[k], dDir[k], dProg[k])
            if (abs(outX - pX) < lim && abs(outY - pY) < lim) {
                if (dFright[k]) {
                    val pts = 10 shl min(combo, 3); combo++
                    zap(k, pts)
                } else { die(); return }
            }
        }
    }

    private fun die() {
        if (over) return
        over = true
        pos(px, py, pDir, pProg)
        host.sfx(7); host.shake(1f)
        host.burst(outX, outY, Color.WHITE, 40)
        host.burst(outX, outY, theme.accent2, 30)
        host.gameOver()
    }

    // ---------------------------------------------------------------- Eingabe
    private var tX = 0f; private var tY = 0f; private var tId = -1

    override fun touchDown(id: Int, x: Float, y: Float) { tId = id; tX = x; tY = y }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != tId) return
        val ddx = x - tX; val ddy = y - tY
        val th = host.u * 0.035f
        if (abs(ddx) < th && abs(ddy) < th) return
        queued = if (abs(ddx) > abs(ddy)) (if (ddx > 0) 0 else 2) else (if (ddy > 0) 1 else 3)
        tX = x; tY = y
    }

    override fun touchUp(id: Int, x: Float, y: Float) { touchMove(id, x, y); if (id == tId) tId = -1 }

    override fun intensity(): Float =
        ((level - 1) * 0.16f + (1f - dotsLeft.toFloat() / dotsTotal) * 0.14f).coerceIn(0f, 1f)

    // ---------------------------------------------------------------- Zeichnen
    private fun withAlpha(c: Int, a: Int) = (c and 0x00FFFFFF) or (a.coerceIn(0, 255) shl 24)

    override fun render(c: Canvas) {
        val w = host.w; val h = host.h
        if (shaderH != h || bgShader == null) {
            bgShader = LinearGradient(0f, 0f, 0f, h, 0xFF0A0420.toInt(), 0xFF02010A.toInt(), Shader.TileMode.CLAMP)
            shaderH = h
            if (cs == 0f) layout()
        }
        bgPaint.shader = bgShader
        c.drawRect(0f, 0f, w, h, bgPaint)

        // Hintergrundraster (Cyberpunk-Gitter)
        line.strokeWidth = h * 0.0018f
        line.color = 0x1A8A5CFF
        var gx = ox % cs
        while (gx < w) { c.drawLine(gx, 0f, gx, h, line); gx += cs }
        var gy = oy % cs
        while (gy < h) { c.drawLine(0f, gy, w, gy, line); gy += cs }

        val flash = levelPause > 0f && ((anim * 10f).toInt() % 2 == 0)
        val wallCol = if (flash) Color.WHITE else neon

        // Wände
        paint.style = Paint.Style.FILL
        paint.color = withAlpha(wallCol, 0x22)
        c.drawPath(wallFill, paint)
        glow.color = withAlpha(wallCol, 0x38); glow.strokeWidth = cs * 0.26f
        c.drawPath(wallEdge, glow)
        line.color = wallCol; line.strokeWidth = cs * 0.07f
        c.drawPath(wallEdge, line)

        // Energiepunkte
        val pulse = 0.75f + 0.25f * sin(anim * 6f)
        for (y in 0 until R) for (x in 0 until C) {
            val i = y * C + x
            val cx = ox + (x + 0.5f) * cs; val cy = oy + (y + 0.5f) * cs
            if (dot[i]) {
                paint.color = 0x3300F0FF
                c.drawCircle(cx, cy, cs * 0.2f * pulse, paint)
                paint.color = 0xFFBFFBFF.toInt()
                c.drawCircle(cx, cy, cs * 0.075f, paint)
            } else if (crystal[i]) drawCrystal(c, cx, cy)
        }

        drawLaser(c)

        // Drohnen
        for (k in 0 until droneCount) drawDrone(c, k)

        drawPlayer(c)

        // Scanlines-Vignette am Rand
        paint.color = 0x14000000
        var sy = 0f
        val step = h * 0.012f
        while (sy < h) { c.drawRect(0f, sy, w, sy + step * 0.4f, paint); sy += step }
    }

    private fun drawCrystal(c: Canvas, cx: Float, cy: Float) {
        val r = cs * (0.32f + 0.05f * sin(anim * 5f))
        val a = anim * 2f
        shape.reset()
        for (k in 0..3) {
            val ang = a + k * 1.5708f
            val rr = if (k % 2 == 0) r else r * 0.6f
            val xx = cx + cos(ang) * rr; val yy = cy + sin(ang) * rr
            if (k == 0) shape.moveTo(xx, yy) else shape.lineTo(xx, yy)
        }
        shape.close()
        paint.color = withAlpha(theme.accent2, 0x40)
        c.drawCircle(cx, cy, r * 1.4f, paint)
        paint.color = theme.accent2
        c.drawPath(shape, paint)
        line.color = Color.WHITE; line.strokeWidth = cs * 0.04f
        c.drawPath(shape, line)
    }

    private fun drawLaser(c: Canvas) {
        if (laserMode == 0) return
        val beam = if (laserRow) oy + (laserIdx + 0.5f) * cs else ox + (laserIdx + 0.5f) * cs
        val a0: Float; val a1: Float
        if (laserRow) { a0 = ox; a1 = ox + C * cs } else { a0 = oy; a1 = oy + R * cs }
        val red = 0xFFFF1E4B.toInt()
        if (laserMode == 1) {
            val blink = ((laserT * 12f).toInt() % 2 == 0)
            line.color = withAlpha(red, if (blink) 0xC0 else 0x50); line.strokeWidth = cs * 0.04f
            glow.color = withAlpha(red, 0x30); glow.strokeWidth = cs * (0.9f - laserT * 0.4f)
            if (laserRow) { c.drawLine(a0, beam, a1, beam, glow); c.drawLine(a0, beam, a1, beam, line) }
            else { c.drawLine(beam, a0, beam, a1, glow); c.drawLine(beam, a0, beam, a1, line) }
        } else {
            val wob = 1f + 0.15f * sin(anim * 60f)
            glow.color = withAlpha(red, 0x60); glow.strokeWidth = cs * 0.85f * wob
            line.color = 0xFFFFD0DC.toInt(); line.strokeWidth = cs * 0.16f
            if (laserRow) { c.drawLine(a0, beam, a1, beam, glow); c.drawLine(a0, beam, a1, beam, line) }
            else { c.drawLine(beam, a0, beam, a1, glow); c.drawLine(beam, a0, beam, a1, line) }
        }
        // Emitter an beiden Enden
        paint.color = red
        if (laserRow) {
            c.drawCircle(a0 - cs * 0.05f, beam, cs * 0.22f, paint); c.drawCircle(a1 + cs * 0.05f, beam, cs * 0.22f, paint)
        } else {
            c.drawCircle(beam, a0 - cs * 0.05f, cs * 0.22f, paint); c.drawCircle(beam, a1 + cs * 0.05f, cs * 0.22f, paint)
        }
    }

    private fun drawDrone(c: Canvas, k: Int) {
        if (dState[k] != 1) {
            if (dState[k] == 0 || dState[k] == 2) {
                // Ladeanzeige im Startfeld
                if (dTimer[k] < 1f) {
                    val cx = ox + (SPAWN_X + 0.5f) * cs; val cy = oy + (SPAWN_Y + 0.5f) * cs
                    line.color = withAlpha(DRONE_COL[k], (200 * (1f - dTimer[k])).toInt()); line.strokeWidth = cs * 0.05f
                    c.drawCircle(cx, cy, cs * 0.45f * dTimer[k] + cs * 0.1f, line)
                }
            }
            return
        }
        pos(dx[k], dy[k], dDir[k], dProg[k])
        val cx = outX; val cy = outY
        val r = cs * 0.36f
        var col = DRONE_COL[k]
        if (dFright[k]) {
            col = if (frightT < 1.6f && ((anim * 8f).toInt() % 2 == 0)) Color.WHITE else 0xFF2F5BFF.toInt()
        }
        // Schweben
        val bob = sin(anim * 7f + k) * cs * 0.04f
        val by = cy + bob
        paint.color = withAlpha(col, 0x30)
        c.drawCircle(cx, by, r * 1.5f, paint)
        // Rotoren
        val spin = anim * 22f + k
        line.color = withAlpha(col, 0xB0); line.strokeWidth = cs * 0.05f
        for (q in 0..1) {
            val ang = spin + q * 1.5708f
            val ex = cos(ang) * r * 1.25f; val ey = sin(ang) * r * 0.45f
            c.drawLine(cx - ex, by - r * 0.55f - ey, cx + ex, by - r * 0.55f + ey, line)
        }
        // Körper: Sechseck
        shape.reset()
        for (q in 0..5) {
            val ang = q * 1.0472f + 0.5236f
            val xx = cx + cos(ang) * r; val yy = by + sin(ang) * r
            if (q == 0) shape.moveTo(xx, yy) else shape.lineTo(xx, yy)
        }
        shape.close()
        paint.color = 0xFF120818.toInt()
        c.drawPath(shape, paint)
        line.color = col; line.strokeWidth = cs * 0.07f
        c.drawPath(shape, line)
        // Auge in Blickrichtung
        val d = dDir[k]
        val ex = if (d >= 0) DX[d] * r * 0.3f else 0f
        val ey = if (d >= 0) DY[d] * r * 0.3f else 0f
        paint.color = col
        c.drawCircle(cx + ex, by + ey, r * 0.32f, paint)
        paint.color = Color.WHITE
        c.drawCircle(cx + ex * 1.3f, by + ey * 1.3f, r * 0.12f, paint)
    }

    private fun drawPlayer(c: Canvas) {
        // Leuchtspur
        for (q in 1 until TRAIL) {
            val idx = (trailHead - q + TRAIL) % TRAIL
            val f = 1f - q.toFloat() / TRAIL
            paint.color = withAlpha(theme.accent, (120 * f).toInt())
            c.drawCircle(trailX[idx], trailY[idx], cs * 0.26f * f, paint)
        }
        pos(px, py, pDir, pProg)
        val cx = outX; val cy = outY
        val pul = 1f + 0.12f * sin(anim * 10f)
        val charged = frightT > 0f
        val core = if (charged) theme.accent2 else theme.accent
        paint.color = withAlpha(core, 0x30)
        c.drawCircle(cx, cy, cs * 0.62f * pul, paint)
        paint.color = withAlpha(core, 0x70)
        c.drawCircle(cx, cy, cs * 0.42f * pul, paint)
        paint.color = Color.WHITE
        c.drawCircle(cx, cy, cs * 0.24f, paint)
        // rotierende Lichtzacken
        line.color = core; line.strokeWidth = cs * 0.05f
        val a = anim * 4f
        for (q in 0..2) {
            val ang = a + q * 2.0944f
            c.drawLine(cx + cos(ang) * cs * 0.3f, cy + sin(ang) * cs * 0.3f,
                cx + cos(ang) * cs * 0.48f, cy + sin(ang) * cs * 0.48f, line)
        }
    }
}
