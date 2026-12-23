package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Cows Can Not Swim – Sortier-/Rettungsspiel von oben (Tradition: Lemmings 1991, Flight Control 2009).
 * Kälbchen in zwei Sorten (blau mit weißen Punkten / orange mit Streifen und Herz-Blesse) purzeln
 * von oben und unten auf die Wiese, sitzen kurz, schauen sich nach dem nächsten Planschbecken um
 * und laufen los. Antippen und ziehen = hochheben, über dem passenden Stall loslassen = gerettet.
 */
class CowsCantSwim : MiniGame() {
    override val info = GameInfo(
        22, "cowscantswim", "Cows Can Not Swim", "Lemmings (1991) & Flight Control (2009)",
        "Tippe ein Kälbchen an, zieh es in den Stall mit gleichem Muster, bevor es ins Planschbecken springt.",
        "Tap and drag each calf into the barn with the same pattern before it jumps into a pool."
    )
    override val theme = Theme(
        0xFF3F8F45.toInt(), 0xCC2C6A31.toInt(), 0xFFFFFDF2.toInt(),
        0xFFFFB547.toInt(), 0xFF8EC1FF.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )
    override val song = Song(
        bpm = 118f, bpmMax = 150f, root = 60, scale = Scales.MAJOR,
        progression = intArrayOf(0, 3, 0, 4, 0, 3, 4, 0),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.SHUFFLE, bassStyle = BassStyle.OOMPAH,
        swing = 0.3f, density = 0.6f, leadOctave = 1, echo = 0.15f, vibrato = 0.2f, seed = 77
    )
    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 520f, 980f, 0.11f, 0.22f),                                       // 0 hochheben (Plopp)
        SfxDef(Wave.PULSE25, 784f, 784f, 0.26f, 0.22f, arp = intArrayOf(0, 4, 7, 12)),     // 1 gerettet (Jubel)
        SfxDef(Wave.PULSE50, 200f, 150f, 0.55f, 0.2f, vibrato = 0.45f, crush = 0.15f),     // 2 Muh
        SfxDef(Wave.NOISE, 2200f, 260f, 0.45f, 0.3f, noise = 0.9f),                        // 3 Platsch
        SfxDef(Wave.TRI, 330f, 160f, 0.24f, 0.28f, vibrato = 0.6f),                        // 4 falscher Stall (Boing)
        SfxDef(Wave.SINE, 320f, 120f, 0.1f, 0.22f),                                        // 5 abgesetzt (Plumps)
        SfxDef(Wave.SINE, 1046f, 1046f, 0.42f, 0.24f, arp = intArrayOf(0, 4, 7, 12, 16)),  // 6 Serie
        SfxDef(Wave.TRI, 520f, 130f, 1.0f, 0.3f, vibrato = 0.3f)                           // 7 Spielende
    )

    // ---------------- Zustände ----------------
    private val ROLL = 0
    private val SIT = 1
    private val LOOK = 2
    private val WALK = 3
    private val JUMP = 4
    private val RING = 5
    private val HOME = 6
    private val PUSH = 7

    // ---------------- Paints / Formen ----------------
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND
    }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        textAlign = Paint.Align.CENTER; typeface = Typeface.create("casual", Typeface.BOLD)
    }
    private val heartPath = Path()
    private val path = Path()
    private val rect = RectF()
    private val numBuf = CharArray(6)

    // ---------------- Farben ----------------
    private val bodyCol = intArrayOf(0xFF4F86D9.toInt(), 0xFFFFB547.toInt())
    private val bodyDark = intArrayOf(0xFF2F5FAE.toInt(), 0xFFD9861E.toInt())
    private val fenceCol = intArrayOf(0xFF3C6FC4.toInt(), 0xFFF0902A.toInt())
    private val roofCol = intArrayOf(0xFF2C5AA8.toInt(), 0xFFE0781C.toInt())
    private val stripeCol = 0xFF8E4A1A.toInt()

    // ---------------- Layout ----------------
    private var w = 0f; private var h = 0f; private var u = 0f; private var s = 0f
    private val penX0 = FloatArray(2); private val penX1 = FloatArray(2)
    private var penT = 0f; private var penB = 0f; private var hutB = 0f
    private var meadL = 0f; private var meadR = 0f; private var meadT = 0f; private var meadB = 0f
    private var poolR = 0f

    // ---------------- Kälbchen ----------------
    private val NC = 24
    private val cOn = BooleanArray(NC)
    private val cKind = IntArray(NC)
    private val cSpec = IntArray(NC)        // 0 normal, 1 schläfrig, 2 flink
    private val cState = IntArray(NC)
    private val cT = FloatArray(NC)          // Zeit im Zustand
    private val cDur = FloatArray(NC)        // Dauer des Zustands
    private val cx = FloatArray(NC); private val cy = FloatArray(NC)
    private val sx = FloatArray(NC); private val sy = FloatArray(NC)   // Startpunkt (Bewegung)
    private val tx = FloatArray(NC); private val ty = FloatArray(NC)   // Zielpunkt
    private val cAng = FloatArray(NC)
    private val cHead = FloatArray(NC)
    private val cPhase = FloatArray(NC)
    private val cPool = IntArray(NC)
    private val cWet = FloatArray(NC)
    private val cBlink = FloatArray(NC)
    private val cCarry = IntArray(NC)        // Pointer-ID oder -1
    private val gOffX = FloatArray(NC); private val gOffY = FloatArray(NC)
    private val pointerCalf = IntArray(16)
    private val fingX = FloatArray(16); private val fingY = FloatArray(16)

    // ---------------- Planschbecken ----------------
    private val NP = 6
    private val pState = IntArray(NP)        // 0 aus, 1 aufblasen, 2 aktiv, 3 Luft raus
    private val pScale = FloatArray(NP)
    private val px = FloatArray(NP); private val py = FloatArray(NP)
    private val pRip = FloatArray(NP)
    private val pDuck = FloatArray(NP)       // Bademeister-Ente sichtbar (Restzeit)

    // ---------------- Herzchen / Tröpfchen ----------------
    private val NH = 48
    private val hOn = BooleanArray(NH)
    private val hx = FloatArray(NH); private val hy = FloatArray(NH)
    private val hvx = FloatArray(NH); private val hvy = FloatArray(NH)
    private val hLife = FloatArray(NH); private val hCol = IntArray(NH); private val hType = IntArray(NH)

    // ---------------- Deko ----------------
    private val NF = 46
    private val fx = FloatArray(NF); private val fy = FloatArray(NF); private val fCol = IntArray(NF)
    private val NT = 40
    private val tuX = FloatArray(NT); private val tuY = FloatArray(NT)

    // ---------------- Spielzustand ----------------
    private var t = 0f
    private var lives = 3
    private var lifeFlash = 0f
    private var spawnT = 0f
    private var combo = 0
    private var saved = 0
    private val penCount = IntArray(2)
    private val penJoy = FloatArray(2)
    private var poolTimer = 0f
    private var ending = false
    private var endT = 0f
    private var over = false

    override fun reset() {
        w = host.w; h = host.h; u = host.u; s = u * 0.058f
        penX0[0] = w * 0.085f; penX1[0] = w * 0.205f
        penX0[1] = w * 0.795f; penX1[1] = w * 0.915f
        penT = h * 0.17f; penB = h * 0.93f; hutB = penT + h * 0.16f
        meadL = w * 0.235f; meadR = w * 0.765f; meadT = h * 0.17f; meadB = h * 0.9f
        poolR = u * 0.085f

        heartPath.reset()
        heartPath.moveTo(0f, 0.35f)
        heartPath.cubicTo(-0.9f, -0.25f, -0.45f, -0.95f, 0f, -0.45f)
        heartPath.cubicTo(0.45f, -0.95f, 0.9f, -0.25f, 0f, 0.35f)
        heartPath.close()

        cOn.fill(false); cCarry.fill(-1); pointerCalf.fill(-1)
        pState.fill(0); pScale.fill(0f); pDuck.fill(0f)
        hOn.fill(false)
        t = 0f; lives = 3; lifeFlash = 0f; spawnT = 1.0f; combo = 0; saved = 0
        penCount.fill(0); penJoy.fill(0f); poolTimer = 0f
        ending = false; endT = 0f; over = false

        val r = host.rnd
        val flowers = intArrayOf(0xFFFFFFFF.toInt(), 0xFFFFE066.toInt(), 0xFFFFB3D1.toInt(), 0xFFE6D3FF.toInt())
        for (i in 0 until NF) {
            fx[i] = w * (0.03f + r.nextFloat() * 0.94f); fy[i] = h * (0.04f + r.nextFloat() * 0.94f)
            fCol[i] = flowers[r.nextInt(flowers.size)]
        }
        for (i in 0 until NT) { tuX[i] = w * (0.22f + r.nextFloat() * 0.56f); tuY[i] = h * (0.14f + r.nextFloat() * 0.82f) }

        // Startbecken
        placePool(); placePool()
        for (i in 0 until NP) if (pState[i] == 1) { pState[i] = 2; pScale[i] = 1f }
    }

    // ---------------- Schwierigkeit ----------------
    private fun spawnInterval() = max(0.62f, 2.5f - t * 0.024f)
    private fun sitTime() = max(0.55f, 2.3f - t * 0.019f)
    private fun lookTime() = max(0.45f, 1.35f - t * 0.01f)
    private fun walkSpeed() = u * min(0.19f, 0.065f + t * 0.0013f)
    private fun maxPools() = when { t < 15f -> 2; t < 40f -> 3; t < 75f -> 4; else -> 5 }

    override fun intensity() = (t / 100f).coerceIn(0f, 1f)

    // ---------------- Becken ----------------
    private fun placePool(): Boolean {
        val slot = pState.indexOfFirst { it == 0 }
        if (slot < 0) return false
        val r = host.rnd
        for (tries in 0 until 40) {
            val x = w * (0.31f + r.nextFloat() * 0.38f)
            val y = h * (0.37f + r.nextFloat() * 0.3f)
            var ok = true
            for (j in 0 until NP) if (pState[j] != 0 && pState[j] != 3) {
                val dx = px[j] - x; val dy = py[j] - y
                if (dx * dx + dy * dy < (poolR * 2.9f) * (poolR * 2.9f)) { ok = false; break }
            }
            if (ok) for (k in 0 until NC) if (cOn[k]) {
                val dx = cx[k] - x; val dy = cy[k] - y
                if (dx * dx + dy * dy < (poolR + s * 1.8f) * (poolR + s * 1.8f)) { ok = false; break }
            }
            if (ok) { px[slot] = x; py[slot] = y; pState[slot] = 1; pScale[slot] = 0f; pRip[slot] = r.nextFloat() * 6f; return true }
        }
        return false
    }

    private fun activePools(): Int { var n = 0; for (j in 0 until NP) if (pState[j] == 1 || pState[j] == 2) n++; return n }

    private fun nearestPool(x: Float, y: Float): Int {
        var best = -1; var bd = Float.MAX_VALUE
        for (j in 0 until NP) if (pState[j] == 2 || (pState[j] == 1 && pScale[j] > 0.5f)) {
            val dx = px[j] - x; val dy = py[j] - y; val d = dx * dx + dy * dy
            if (d < bd) { bd = d; best = j }
        }
        return best
    }

    // ---------------- Kälbchen erzeugen ----------------
    private fun spawnCalf(fromTop: Boolean, xx: Float, kind: Int, spec: Int): Int {
        val i = cOn.indexOfFirst { !it }
        if (i < 0) return -1
        cOn[i] = true; cKind[i] = kind; cSpec[i] = spec; cCarry[i] = -1
        cState[i] = ROLL; cT[i] = 0f; cDur[i] = 0.95f
        sx[i] = xx; tx[i] = xx
        if (fromTop) { sy[i] = -h * 0.08f; ty[i] = h * (0.2f + host.rnd.nextFloat() * 0.04f) }
        else { sy[i] = h * 1.08f; ty[i] = h * (0.8f + host.rnd.nextFloat() * 0.04f) }
        cx[i] = sx[i]; cy[i] = sy[i]
        cAng[i] = if (fromTop) (PI / 2).toFloat() else (-PI / 2).toFloat()
        cHead[i] = 0f; cPhase[i] = host.rnd.nextFloat() * 6f; cPool[i] = -1; cWet[i] = 0f
        cBlink[i] = 1f + host.rnd.nextFloat() * 3f
        return i
    }

    private fun spawnWave() {
        val r = host.rnd
        val fromTop = r.nextBoolean()
        val kind = r.nextInt(2)
        var spec = 0
        if (t > 20f && r.nextFloat() < 0.13f) spec = 1
        else if (t > 38f && r.nextFloat() < 0.16f) spec = 2
        val x = w * (0.28f + r.nextFloat() * 0.44f)
        spawnCalf(fromTop, x, kind, spec)
        val twinP = if (t < 28f) 0f else min(0.32f, 0.1f + (t - 28f) * 0.004f)
        if (r.nextFloat() < twinP) {
            val x2 = (x + (if (x < w * 0.5f) 1f else -1f) * s * 2.6f)
            spawnCalf(fromTop, x2, if (r.nextFloat() < 0.6f) kind else 1 - kind, 0)
        }
    }

    private fun startSit(i: Int, dur: Float) { cState[i] = SIT; cT[i] = 0f; cDur[i] = dur }

    private fun sitFor(i: Int): Float = sitTime() * when (cSpec[i]) { 1 -> 2.4f; 2 -> 0.5f; else -> 1f }

    // ---------------- Update ----------------
    override fun update(dt: Float) {
        if (over) return
        t += dt
        lifeFlash = max(0f, lifeFlash - dt)
        penJoy[0] = max(0f, penJoy[0] - dt); penJoy[1] = max(0f, penJoy[1] - dt)
        updateHearts(dt)
        updatePools(dt)

        if (ending) {
            endT -= dt
            for (i in 0 until NC) if (cOn[i] && cState[i] == RING) cT[i] += dt
            if (endT <= 0f) { over = true; host.sfx(7); host.gameOver() }
            return
        }

        // Spawnen
        spawnT -= dt
        if (spawnT <= 0f) {
            spawnT = spawnInterval() * (0.8f + host.rnd.nextFloat() * 0.4f)
            spawnWave()
        }
        // Becken wechseln
        poolTimer += dt
        if (activePools() < maxPools()) placePool()
        if (poolTimer > 17f && t > 25f) {
            poolTimer = 0f
            // ein aktives Becken ohne Badegast verschwindet, ein neues erscheint
            var pick = -1
            for (j in 0 until NP) if (pState[j] == 2) {
                var busy = false
                for (k in 0 until NC) if (cOn[k] && cState[k] == RING && cPool[k] == j) busy = true
                if (!busy) { pick = j; if (host.rnd.nextBoolean()) break }
            }
            if (pick >= 0 && placePool()) pState[pick] = 3
        }

        val sp = walkSpeed()
        for (i in 0 until NC) {
            if (!cOn[i]) continue
            cPhase[i] += dt
            cBlink[i] -= dt; if (cBlink[i] < -0.14f) cBlink[i] = 1.5f + host.rnd.nextFloat() * 3f
            if (cWet[i] > 0f) {
                cWet[i] -= dt
                if (host.rnd.nextFloat() < dt * 6f) emit(cx[i] + (host.rnd.nextFloat() - 0.5f) * s * 1.6f, cy[i], 0f, u * 0.05f, 0xFF9FD8FF.toInt(), 1)
            }
            if (cCarry[i] >= 0) {
                // schwebt dem Finger hinterher
                val id = cCarry[i]
                gOffX[i] *= exp(-dt * 6f); gOffY[i] = gOffY[i] * exp(-dt * 6f) + (-u * 0.035f) * (1f - exp(-dt * 6f))
                val txx = fingX[id] + gOffX[i]; val tyy = fingY[id] + gOffY[i]
                val k = 1f - exp(-dt * 18f)
                cx[i] += (txx - cx[i]) * k; cy[i] += (tyy - cy[i]) * k
                cT[i] += dt
                if (host.rnd.nextFloat() < dt * 3.5f) emit(cx[i], cy[i] - s * 1.1f, (host.rnd.nextFloat() - 0.5f) * u * 0.1f, -u * 0.12f, 0xFFFF7FA8.toInt(), 0)
                continue
            }
            cT[i] += dt
            when (cState[i]) {
                ROLL -> {
                    val p = min(1f, cT[i] / cDur[i])
                    val e = 1f - (1f - p) * (1f - p) * (1f - p)
                    cx[i] = sx[i] + (tx[i] - sx[i]) * e; cy[i] = sy[i] + (ty[i] - sy[i]) * e
                    if (p >= 1f) {
                        host.burst(cx[i], cy[i] + s * 0.4f, 0xFFB7E07A.toInt(), 6)
                        startSit(i, sitFor(i))
                        cAng[i] = if (cy[i] < h * 0.5f) (PI / 2).toFloat() else (-PI / 2).toFloat()
                    }
                }
                SIT -> if (cT[i] >= cDur[i]) {
                    cState[i] = LOOK; cT[i] = 0f
                    cDur[i] = lookTime() * (if (cSpec[i] == 2) 0.6f else if (cSpec[i] == 1) 1.5f else 1f)
                }
                LOOK -> {
                    cHead[i] = sin(cT[i] * 5.5f) * 0.75f
                    if (cT[i] >= cDur[i]) { cState[i] = WALK; cT[i] = 0f; cHead[i] = 0f }
                }
                WALK -> {
                    val j = nearestPool(cx[i], cy[i])
                    cPool[i] = j
                    if (j >= 0) {
                        val dx = px[j] - cx[i]; val dy = py[j] - cy[i]
                        val d = sqrt(dx * dx + dy * dy)
                        val targetAng = atan2(dy, dx)
                        var da = targetAng - cAng[i]
                        while (da > PI) da -= (2 * PI).toFloat()
                        while (da < -PI) da += (2 * PI).toFloat()
                        cAng[i] += da * min(1f, dt * 6f)
                        val v = sp * (if (cSpec[i] == 2) 1.55f else if (cSpec[i] == 1) 0.6f else 1f) *
                            (0.85f + 0.15f * sin(cPhase[i] * 9f))
                        if (d < poolR * pScale[j] + s * 0.7f) {
                            cState[i] = JUMP; cT[i] = 0f; cDur[i] = 0.5f
                            sx[i] = cx[i]; sy[i] = cy[i]; tx[i] = px[j]; ty[i] = py[j]
                        } else { cx[i] += dx / d * v * dt; cy[i] += dy / d * v * dt }
                    }
                }
                JUMP -> {
                    val p = min(1f, cT[i] / cDur[i])
                    cx[i] = sx[i] + (tx[i] - sx[i]) * p; cy[i] = sy[i] + (ty[i] - sy[i]) * p
                    if (p >= 1f) splash(i)
                }
                RING -> {
                    // Bademeister-Ente fischt das Kälbchen heraus
                    if (cT[i] >= cDur[i]) {
                        val j = cPool[i]
                        val a = atan2(cy[i] - h * 0.5f, cx[i] - w * 0.5f) + 0.6f
                        var nx = (if (j >= 0) px[j] else cx[i]) + cos(a) * (poolR + s * 1.6f)
                        var ny = (if (j >= 0) py[j] else cy[i]) + sin(a) * (poolR + s * 1.6f)
                        nx = nx.coerceIn(meadL, meadR); ny = ny.coerceIn(meadT, meadB)
                        cx[i] = nx; cy[i] = ny
                        cWet[i] = 2.6f
                        startSit(i, max(2.2f, sitFor(i) * 1.5f))
                        host.burst(cx[i], cy[i], 0xFF9FD8FF.toInt(), 10)
                    }
                }
                HOME -> {
                    val p = min(1f, cT[i] / cDur[i])
                    cx[i] = sx[i] + (tx[i] - sx[i]) * p; cy[i] = sy[i] + (ty[i] - sy[i]) * p
                    if (p >= 1f) { cOn[i] = false; penCount[cKind[i]]++ }
                }
                PUSH -> {
                    val p = min(1f, cT[i] / cDur[i])
                    val e = 1f - (1f - p) * (1f - p)
                    cx[i] = sx[i] + (tx[i] - sx[i]) * e; cy[i] = sy[i] + (ty[i] - sy[i]) * e
                    if (p >= 1f) startSit(i, sitFor(i) * 0.8f)
                }
            }
        }
    }

    private fun splash(i: Int) {
        val j = cPool[i]
        cState[i] = RING; cT[i] = 0f; cDur[i] = 1.5f
        if (j >= 0) { cx[i] = px[j]; cy[i] = py[j]; pDuck[j] = 1.6f; pRip[j] = 0f }
        host.sfx(3); host.shake(0.35f)
        host.burst(cx[i], cy[i], 0xFF8FD3FF.toInt(), 26)
        host.burst(cx[i], cy[i], 0xFFFFFFFF.toInt(), 10)
        host.popup(cx[i], cy[i] - s * 2f, "Splash!", 0xFF8FD3FF.toInt())
        combo = 0
        lives--; lifeFlash = 0.8f
        if (lives <= 0) { ending = true; endT = 1.3f; releaseAll() }
    }

    private fun releaseAll() {
        for (i in 0 until NC) if (cOn[i] && cCarry[i] >= 0) { cCarry[i] = -1; startSit(i, 1f) }
        pointerCalf.fill(-1)
    }

    private fun updatePools(dt: Float) {
        for (j in 0 until NP) {
            pRip[j] += dt
            pDuck[j] = max(0f, pDuck[j] - dt)
            when (pState[j]) {
                1 -> { pScale[j] = min(1f, pScale[j] + dt * 1.1f); if (pScale[j] >= 1f) pState[j] = 2 }
                3 -> { pScale[j] = max(0f, pScale[j] - dt * 1.0f); if (pScale[j] <= 0f) pState[j] = 0 }
            }
        }
    }

    // ---------------- Herzchen ----------------
    private fun emit(x: Float, y: Float, vx: Float, vy: Float, col: Int, type: Int) {
        val k = hOn.indexOfFirst { !it }
        if (k < 0) return
        hOn[k] = true; hx[k] = x; hy[k] = y; hvx[k] = vx; hvy[k] = vy; hLife[k] = 1f; hCol[k] = col; hType[k] = type
    }

    private fun updateHearts(dt: Float) {
        for (k in 0 until NH) if (hOn[k]) {
            hx[k] += hvx[k] * dt; hy[k] += hvy[k] * dt
            hLife[k] -= dt * (if (hType[k] == 1) 2.2f else 1.1f)
            if (hLife[k] <= 0f) hOn[k] = false
        }
    }

    // ---------------- Eingabe ----------------
    private fun canGrab(i: Int): Boolean = cOn[i] && cCarry[i] < 0 && when (cState[i]) {
        ROLL, SIT, LOOK, WALK -> true
        JUMP -> cT[i] < cDur[i] * 0.65f
        else -> false
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (ending || over || id !in 0..15) return
        fingX[id] = x; fingY[id] = y
        if (pointerCalf[id] >= 0) return
        var best = -1; var bd = (u * 0.12f) * (u * 0.12f)
        for (i in 0 until NC) if (canGrab(i)) {
            val dx = cx[i] - x; val dy = cy[i] - y; val d = dx * dx + dy * dy
            if (d < bd) { bd = d; best = i }
        }
        if (best < 0) return
        val i = best
        if (cState[i] == JUMP) { host.popup(cx[i], cy[i] - s * 2f, "Phew!", 0xFFFFFFFF.toInt()) }
        cCarry[i] = id; pointerCalf[id] = i
        gOffX[i] = cx[i] - x; gOffY[i] = cy[i] - y
        cT[i] = 0f; cHead[i] = 0f
        host.sfx(0)
        for (n in 0 until 4) emit(cx[i] + (host.rnd.nextFloat() - 0.5f) * s * 2f, cy[i] - s * 0.5f,
            (host.rnd.nextFloat() - 0.5f) * u * 0.2f, -u * (0.15f + host.rnd.nextFloat() * 0.1f), 0xFFFF7FA8.toInt(), 0)
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id !in 0..15) return
        fingX[id] = x; fingY[id] = y
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id !in 0..15) return
        fingX[id] = x; fingY[id] = y
        val i = pointerCalf[id]
        pointerCalf[id] = -1
        if (i < 0 || !cOn[i] || cCarry[i] != id) return
        cCarry[i] = -1
        if (ending || over) return
        drop(i)
    }

    private fun penAt(x: Float, y: Float): Int {
        val m = u * 0.05f
        for (p in 0..1) if (x > penX0[p] - m && x < penX1[p] + m && y > penT - m && y < penB + m) return p
        return -1
    }

    private fun drop(i: Int) {
        val p = penAt(cx[i], cy[i])
        if (p == cKind[i]) {
            // gerettet
            combo++; saved++
            var pts = 1 + min(3, combo / 5)
            if (cSpec[i] == 2) pts += 2
            host.addScore(pts)
            host.sfx(1); host.sfx(2)
            host.popup(cx[i], cy[i] - s * 2f, "+$pts", if (p == 0) 0xFFBFDBFF.toInt() else 0xFFFFD79A.toInt())
            host.burst(cx[i], cy[i], bodyCol[p], 18)
            for (n in 0 until 6) emit(cx[i], cy[i], (host.rnd.nextFloat() - 0.5f) * u * 0.5f, -u * (0.2f + host.rnd.nextFloat() * 0.2f), 0xFFFF6F9C.toInt(), 0)
            penJoy[p] = 1f
            if (combo > 0 && combo % 5 == 0) {
                host.sfx(6)
                host.popup(w * 0.5f, h * 0.2f, "Combo x$combo!", 0xFFFFF27A.toInt())
            }
            cState[i] = HOME; cT[i] = 0f; cDur[i] = 0.45f
            sx[i] = cx[i]; sy[i] = cy[i]
            val slot = penCount[p] % 10
            tx[i] = penSlotX(p, slot); ty[i] = penSlotY(slot)
        } else if (p >= 0) {
            // falscher Stall – freundlich hinausgeschubst
            combo = 0
            host.sfx(4); host.shake(0.12f)
            host.popup(cx[i], cy[i] - s * 2f, "Oops!", 0xFFFFFFFF.toInt())
            cState[i] = PUSH; cT[i] = 0f; cDur[i] = 0.55f
            sx[i] = cx[i]; sy[i] = cy[i]
            tx[i] = if (p == 0) meadL + s * 0.8f else meadR - s * 0.8f
            ty[i] = cy[i].coerceIn(meadT + s, meadB - s)
            cAng[i] = if (p == 0) 0f else PI.toFloat()
        } else {
            // auf der Wiese abgesetzt
            var nx = cx[i].coerceIn(meadL, meadR); var ny = cy[i].coerceIn(meadT, meadB)
            for (j in 0 until NP) if (pState[j] != 0) {
                val dx = nx - px[j]; val dy = ny - py[j]; val d = sqrt(dx * dx + dy * dy)
                val minD = poolR * pScale[j] + s * 1.1f
                if (d < minD) {
                    if (d < 1f) { nx = px[j]; ny = py[j] - minD } else { nx = px[j] + dx / d * minD; ny = py[j] + dy / d * minD }
                }
            }
            cx[i] = nx; cy[i] = ny
            host.sfx(5)
            host.burst(cx[i], cy[i] + s * 0.5f, 0xFFB7E07A.toInt(), 6)
            startSit(i, sitFor(i) * 0.6f)
        }
    }

    private fun penSlotX(p: Int, slot: Int): Float {
        val mid = (penX0[p] + penX1[p]) * 0.5f
        val off = (penX1[p] - penX0[p]) * 0.22f
        return if (slot % 2 == 0) mid - off else mid + off
    }

    private fun penSlotY(slot: Int): Float {
        val top = hutB + h * 0.07f; val bot = penB - h * 0.12f
        return top + (bot - top) * (slot / 2) / 4f
    }

    // ---------------- Zeichnen ----------------
    override fun render(c: Canvas) {
        drawMeadow(c)
        for (p in 0..1) drawPen(c, p)
        for (j in 0 until NP) if (pState[j] != 0) drawPool(c, j)

        // Schatten getragener Kälbchen zuerst, dann Kälbchen am Boden, dann getragene obenauf
        for (i in 0 until NC) if (cOn[i] && cState[i] != RING && cCarry[i] < 0) drawCalfState(c, i)
        for (i in 0 until NC) if (cOn[i] && cState[i] == RING) drawRing(c, i)
        for (i in 0 until NC) if (cOn[i] && cCarry[i] >= 0) {
            paint.color = 0x33000000
            rect.set(cx[i] - s * 1.1f + u * 0.03f, cy[i] - s * 0.6f + u * 0.07f, cx[i] + s * 1.1f + u * 0.03f, cy[i] + s * 0.6f + u * 0.07f)
            c.drawOval(rect, paint)
        }
        for (i in 0 until NC) if (cOn[i] && cCarry[i] >= 0) drawCalfState(c, i)

        // Herzchen / Tropfen
        for (k in 0 until NH) if (hOn[k]) {
            val a = (hLife[k].coerceIn(0f, 1f) * 255).toInt()
            paint.color = (hCol[k] and 0x00FFFFFF) or (a shl 24)
            if (hType[k] == 0) {
                c.save(); c.translate(hx[k], hy[k]); c.scale(u * 0.022f, u * 0.022f); c.drawPath(heartPath, paint); c.restore()
            } else c.drawCircle(hx[k], hy[k], u * 0.008f, paint)
        }
        drawLives(c)
    }

    private fun drawMeadow(c: Canvas) {
        // Außenbereich (dunkler, mit Büschen)
        c.drawColor(0xFF3A8A3F.toInt())
        // Wiese mit Mähstreifen
        val bands = 8
        val bw = (w * 0.56f) / bands
        for (b in 0 until bands) {
            paint.color = if (b % 2 == 0) 0xFF6CC155.toInt() else 0xFF63B84E.toInt()
            c.drawRect(w * 0.22f + b * bw, 0f, w * 0.22f + (b + 1) * bw, h, paint)
        }
        // Wiesenränder (weicher Übergang)
        paint.color = 0xFF57A848.toInt()
        c.drawRect(w * 0.212f, 0f, w * 0.22f, h, paint)
        c.drawRect(w * 0.78f, 0f, w * 0.788f, h, paint)
        // Grasbüschel
        stroke.color = 0xFF4E9E40.toInt(); stroke.strokeWidth = u * 0.005f
        for (i in 0 until NT) {
            val x = tuX[i]; val y = tuY[i]
            c.drawLine(x, y, x - u * 0.008f, y - u * 0.016f, stroke)
            c.drawLine(x, y, x + u * 0.002f, y - u * 0.02f, stroke)
            c.drawLine(x, y, x + u * 0.01f, y - u * 0.014f, stroke)
        }
        // Blumen
        for (i in 0 until NF) {
            paint.color = fCol[i]
            val r = u * 0.007f
            c.drawCircle(fx[i] - r, fy[i], r, paint); c.drawCircle(fx[i] + r, fy[i], r, paint)
            c.drawCircle(fx[i], fy[i] - r, r, paint); c.drawCircle(fx[i], fy[i] + r, r, paint)
            paint.color = 0xFFFFC93C.toInt(); c.drawCircle(fx[i], fy[i], r * 0.8f, paint)
        }
        // Büsche außen
        for (side in 0..1) {
            val bx = if (side == 0) w * 0.035f else w * 0.965f
            for (k in 0 until 6) {
                val by = h * (0.12f + k * 0.16f)
                paint.color = 0xFF2F7434.toInt(); c.drawCircle(bx, by + u * 0.01f, u * 0.055f, paint)
                paint.color = 0xFF3F9445.toInt(); c.drawCircle(bx - u * 0.01f, by, u * 0.048f, paint)
                paint.color = 0xFF56AE5A.toInt(); c.drawCircle(bx - u * 0.02f, by - u * 0.015f, u * 0.02f, paint)
            }
        }
    }

    private fun drawPen(c: Canvas, p: Int) {
        val x0 = penX0[p]; val x1 = penX1[p]
        val joy = penJoy[p]
        // Strohboden
        paint.color = 0xFFF2D58A.toInt()
        rect.set(x0, penT, x1, penB); c.drawRoundRect(rect, u * 0.02f, u * 0.02f, paint)
        stroke.color = 0x55C9A14A; stroke.strokeWidth = u * 0.004f
        var yy = hutB + u * 0.03f
        var n = 0
        while (yy < penB - u * 0.01f) {
            val xa = x0 + (x1 - x0) * (0.15f + 0.6f * ((n * 37) % 10) / 10f)
            c.drawLine(xa, yy, xa + u * 0.04f, yy + u * 0.012f, stroke)
            yy += u * 0.045f; n++
        }
        // Bewohner (schlafende Kälbchen)
        val shown = min(10, penCount[p])
        for (k in 0 until shown) {
            val bob = if (joy > 0f) abs(sin(joy * 12f + k)) * u * 0.012f else 0f
            drawCalf(c, penSlotX(p, k), penSlotY(k) - bob, if (p == 0) 0f else PI.toFloat(), p, 0, 0.62f,
                pose = 1, headAng = 0f, eyes = 2, legPhase = 0f, tail = sin(t * 2f + k) * 0.4f)
        }
        // Zaun
        stroke.color = fenceCol[p]; stroke.strokeWidth = u * 0.016f
        val inner = if (p == 0) x1 else x0
        val outer = if (p == 0) x0 else x1
        c.drawLine(x0, penT, x1, penT, stroke)
        c.drawLine(x0, penB, x1, penB, stroke)
        c.drawLine(outer, penT, outer, penB, stroke)
        // Tor zur Wiese: Zaunstücke oben/unten, Mitte offen
        val gT = hutB + (penB - hutB) * 0.12f; val gB = penB - (penB - hutB) * 0.12f
        c.drawLine(inner, penT, inner, gT, stroke)
        c.drawLine(inner, gB, inner, penB, stroke)
        paint.color = 0xFFFFFFFF.toInt()
        for (k in 0..6) {
            val yp = penT + (penB - penT) * k / 6f
            c.drawCircle(outer, yp, u * 0.012f, paint)
        }
        c.drawCircle(inner, gT, u * 0.014f, paint); c.drawCircle(inner, gB, u * 0.014f, paint)
        // Pfeile im offenen Tor
        paint.color = (fenceCol[p] and 0x00FFFFFF) or (0x70 shl 24)
        val dir = if (p == 0) -1f else 1f
        for (k in 0..2) {
            val ay = gT + (gB - gT) * (0.25f + 0.25f * k)
            val pulse = (sin(t * 4f - k) * 0.5f + 0.5f) * u * 0.01f
            path.reset()
            path.moveTo(inner + dir * (u * 0.03f + pulse), ay)
            path.lineTo(inner - dir * (u * 0.01f - pulse), ay - u * 0.03f)
            path.lineTo(inner - dir * (u * 0.01f - pulse), ay + u * 0.03f)
            path.close(); c.drawPath(path, paint)
        }
        // Hütte (Dach von oben)
        val jump = if (joy > 0f) sin(joy * PI.toFloat()) * u * 0.01f else 0f
        paint.color = roofCol[p]
        rect.set(x0 - u * 0.01f, penT - u * 0.03f - jump, x1 + u * 0.01f, hutB - jump)
        c.drawRoundRect(rect, u * 0.015f, u * 0.015f, paint)
        paint.color = fenceCol[p]
        val midY = (penT - u * 0.03f + hutB) * 0.5f - jump
        rect.set(x0 - u * 0.01f, midY, x1 + u * 0.01f, hutB - jump)
        c.drawRoundRect(rect, u * 0.015f, u * 0.015f, paint)
        stroke.color = 0x33000000; stroke.strokeWidth = u * 0.004f
        var lx = x0 + u * 0.02f
        while (lx < x1) { c.drawLine(lx, penT - u * 0.025f - jump, lx, hutB - u * 0.005f - jump, stroke); lx += u * 0.035f }
        stroke.color = 0x55FFFFFF; stroke.strokeWidth = u * 0.008f
        c.drawLine(x0, midY, x1, midY, stroke)
        // Abzeichen mit Muster der Sorte
        val bx = (x0 + x1) * 0.5f; val by = midY
        val br = u * 0.06f * (1f + joy * 0.15f)
        paint.color = 0xFFFFFFFF.toInt(); c.drawCircle(bx, by, br * 1.15f, paint)
        drawBadge(c, bx, by, br, p)
        // Zähler unter dem Abzeichen
        val cnt = penCount[p]
        if (cnt > 0) {
            text.textSize = u * 0.045f; text.color = 0xFF5A3A10.toInt()
            val len = intToChars(cnt)
            c.drawText(numBuf, numBuf.size - len, len, bx, penB - u * 0.02f, text)
        }
    }

    /** Muster-Symbol: Sorte 0 = Punkte, Sorte 1 = Streifen + Herz. */
    private fun drawBadge(c: Canvas, x: Float, y: Float, r: Float, kind: Int) {
        paint.color = bodyCol[kind]; c.drawCircle(x, y, r, paint)
        if (kind == 0) {
            paint.color = 0xFFFFFFFF.toInt()
            c.drawCircle(x - r * 0.35f, y - r * 0.3f, r * 0.26f, paint)
            c.drawCircle(x + r * 0.38f, y - r * 0.1f, r * 0.2f, paint)
            c.drawCircle(x - r * 0.05f, y + r * 0.42f, r * 0.24f, paint)
        } else {
            stroke.color = stripeCol; stroke.strokeWidth = r * 0.22f
            c.drawLine(x - r * 0.45f, y - r * 0.75f, x - r * 0.45f, y + r * 0.75f, stroke)
            c.drawLine(x + r * 0.45f, y - r * 0.75f, x + r * 0.45f, y + r * 0.75f, stroke)
            paint.color = 0xFFFFFFFF.toInt()
            c.save(); c.translate(x, y + r * 0.08f); c.scale(r * 0.55f, r * 0.55f); c.drawPath(heartPath, paint); c.restore()
        }
        stroke.color = 0x40000000; stroke.strokeWidth = r * 0.08f
        c.drawCircle(x, y, r, stroke)
    }

    private fun intToChars(v: Int): Int {
        var n = v; var len = 0
        do { numBuf[numBuf.size - 1 - len] = ('0' + n % 10); n /= 10; len++ } while (n > 0 && len < numBuf.size)
        return len
    }

    private fun drawPool(c: Canvas, j: Int) {
        val sc = pScale[j]
        val wob = if (pState[j] == 1 || pState[j] == 3) 1f + sin(pRip[j] * 18f) * 0.05f * (1f - sc) else 1f
        val r = poolR * sc * wob
        if (r < 1f) return
        val x = px[j]; val y = py[j]
        // Schatten
        paint.color = 0x30000000; c.drawCircle(x + u * 0.008f, y + u * 0.012f, r * 1.08f, paint)
        // Aufblasring: rosa/weiße Segmente
        val segs = 12
        stroke.strokeWidth = r * 0.26f; stroke.strokeCap = Paint.Cap.BUTT
        rect.set(x - r * 0.95f, y - r * 0.95f, x + r * 0.95f, y + r * 0.95f)
        for (k in 0 until segs) {
            stroke.color = if (k % 2 == 0) 0xFFFF7FA8.toInt() else 0xFFFFF4C2.toInt()
            c.drawArc(rect, k * 360f / segs, 360f / segs + 0.5f, false, stroke)
        }
        stroke.strokeCap = Paint.Cap.ROUND
        // Wasser
        paint.color = 0xFF54C6EB.toInt(); c.drawCircle(x, y, r * 0.82f, paint)
        paint.color = 0xFF7FD8F2.toInt(); c.drawCircle(x - r * 0.12f, y - r * 0.12f, r * 0.6f, paint)
        // Wellenringe
        stroke.strokeWidth = u * 0.004f
        for (k in 0..1) {
            val ph = ((pRip[j] * 0.5f + k * 0.5f) % 1f)
            stroke.color = ((((1f - ph) * 150).toInt()) shl 24) or 0x00FFFFFF
            c.drawCircle(x + r * 0.1f, y + r * 0.05f, r * (0.15f + 0.6f * ph), stroke)
        }
        // Glitzer
        paint.color = 0xCCFFFFFF.toInt()
        c.drawCircle(x - r * 0.38f, y - r * 0.35f, r * 0.07f, paint)
        c.drawCircle(x - r * 0.22f, y - r * 0.48f, r * 0.04f, paint)
        // Glanz auf dem Ring
        stroke.color = 0x88FFFFFF.toInt(); stroke.strokeWidth = r * 0.06f
        rect.set(x - r * 0.95f, y - r * 0.95f, x + r * 0.95f, y + r * 0.95f)
        c.drawArc(rect, 200f, 50f, false, stroke)
    }

    private fun drawRing(c: Canvas, i: Int) {
        val j = cPool[i]
        val p = (cT[i] / cDur[i]).coerceIn(0f, 1f)
        val bob = sin(cT[i] * 9f) * u * 0.006f
        val x = cx[i]; val y = cy[i] + bob
        // Rettungsring
        stroke.strokeWidth = s * 0.45f; stroke.strokeCap = Paint.Cap.BUTT
        rect.set(x - s * 1.15f, y - s * 1.15f, x + s * 1.15f, y + s * 1.15f)
        for (k in 0 until 8) {
            stroke.color = if (k % 2 == 0) 0xFFFF4D4D.toInt() else 0xFFFFFFFF.toInt()
            c.drawArc(rect, k * 45f + cT[i] * 40f, 45.5f, false, stroke)
        }
        stroke.strokeCap = Paint.Cap.ROUND
        drawCalf(c, x, y, -PI.toFloat() / 2f + sin(cT[i] * 5f) * 0.2f, cKind[i], cSpec[i], 0.85f,
            pose = 1, headAng = sin(cT[i] * 7f) * 0.3f, eyes = 1, legPhase = 0f, tail = 0f)
        // Bademeister-Ente schwimmt heran
        if (j >= 0) {
            val a = -0.6f + p * 0.9f
            val dr = s * 1.9f
            drawDuck(c, x + cos(a) * dr, y + sin(a) * dr * 0.6f, cT[i])
        }
    }

    private fun drawDuck(c: Canvas, x: Float, y: Float, tt: Float) {
        val d = s * 0.75f
        paint.color = 0x30000000; c.drawCircle(x + d * 0.1f, y + d * 0.2f, d * 0.95f, paint)
        paint.color = 0xFFFFD93B.toInt()
        rect.set(x - d, y - d * 0.7f, x + d * 0.6f, y + d * 0.7f); c.drawOval(rect, paint)
        c.drawCircle(x + d * 0.55f, y - d * 0.35f, d * 0.5f, paint)
        paint.color = 0xFFFF8A1F.toInt()
        rect.set(x + d * 0.9f, y - d * 0.45f, x + d * 1.35f, y - d * 0.2f); c.drawOval(rect, paint)
        paint.color = 0xFF222222.toInt(); c.drawCircle(x + d * 0.7f, y - d * 0.48f, d * 0.08f, paint)
        // Bademeister-Mütze + Pfeife
        paint.color = 0xFFFF4D4D.toInt()
        rect.set(x + d * 0.2f, y - d * 0.95f, x + d * 0.85f, y - d * 0.6f); c.drawOval(rect, paint)
        paint.color = 0xFFFFFFFF.toInt(); c.drawCircle(x + d * 1.15f, y - d * 0.05f + sin(tt * 20f) * d * 0.04f, d * 0.12f, paint)
    }

    private fun drawCalfState(c: Canvas, i: Int) {
        val st = cState[i]
        val carried = cCarry[i] >= 0
        var ang = cAng[i]
        var scale = 1f
        var pose = 0
        var eyes = 0
        var headAng = 0f
        var leg = 0f
        var tail = sin(cPhase[i] * 3f) * 0.5f
        var x = cx[i]; var y = cy[i]
        if (carried) {
            scale = 1.22f + sin(cT[i] * 8f) * 0.03f
            eyes = 1
            leg = cPhase[i] * 22f
            ang = -PI.toFloat() / 2f + sin(cT[i] * 6f) * 0.25f
            tail = sin(cPhase[i] * 14f) * 0.8f
        } else when (st) {
            ROLL -> {
                val p = min(1f, cT[i] / cDur[i])
                ang += (1f - p) * (1f - p) * 14f * (if (sy[i] < 0f) 1f else -1f)
                pose = 1; scale = 0.9f + 0.1f * abs(sin(cT[i] * 14f))
                if (host.rnd.nextFloat() < 0.15f) emit(x, y + s * 0.5f, 0f, -u * 0.03f, 0xFFDCEFB0.toInt(), 1)
            }
            SIT -> {
                pose = 1
                if (cSpec[i] == 1) eyes = 2
                if (cWet[i] > 0f) { headAng = sin(cPhase[i] * 25f) * 0.25f * min(1f, cWet[i]) }
            }
            LOOK -> { pose = 1; headAng = cHead[i] }
            WALK -> {
                leg = cPhase[i] * (if (cSpec[i] == 2) 16f else 10f)
                scale = 1f + sin(cPhase[i] * 20f) * 0.02f
                if (cSpec[i] == 1) eyes = 2
            }
            JUMP -> {
                val p = min(1f, cT[i] / cDur[i])
                scale = 1f + sin(p * PI.toFloat()) * 0.45f
                leg = 0f; eyes = 1
                y -= sin(p * PI.toFloat()) * u * 0.04f
            }
            HOME -> {
                val p = min(1f, cT[i] / cDur[i])
                scale = 1f + sin(p * PI.toFloat()) * 0.35f - p * 0.38f
                y -= sin(p * PI.toFloat()) * u * 0.05f
                eyes = 3; pose = 1
            }
            PUSH -> {
                val p = min(1f, cT[i] / cDur[i])
                ang += (1f - p) * 6f; pose = 1; eyes = 1
            }
        }
        if (!carried && st != JUMP && st != HOME) {
            // Bodenschatten
            paint.color = 0x26000000
            rect.set(x - s * 1.0f, y - s * 0.55f + s * 0.25f, x + s * 1.0f, y + s * 0.55f + s * 0.25f)
            c.drawOval(rect, paint)
        }
        if (cBlink[i] < 0f && eyes == 0) eyes = 2
        if (cSpec[i] == 2 && st == WALK && host.rnd.nextFloat() < 0.3f)
            emit(x - cos(ang) * s, y - sin(ang) * s, 0f, 0f, 0xFFFFF27A.toInt(), 1)
        drawCalf(c, x, y, ang, cKind[i], cSpec[i], scale, pose, headAng, eyes, leg, tail)

        // Blasen über dem Kopf (nicht gedreht)
        if (!carried) {
            if (st == LOOK) {
                drawBubble(c, x + s * 0.9f, y - s * 1.7f)
                text.textSize = s * 0.9f; text.color = 0xFF3A6E2E.toInt()
                c.drawText("?", x + s * 0.9f, y - s * 1.4f, text)
            } else if (st == SIT && cSpec[i] == 1) {
                text.textSize = s * (0.6f + 0.2f * sin(cPhase[i] * 2f)); text.color = 0xCCFFFFFF.toInt()
                c.drawText("z", x + s * 0.9f, y - s * 1.1f - (cPhase[i] % 1.2f) * s * 0.6f, text)
            }
            if (st == WALK && cT[i] < 0.6f) {
                // Vorfreude: kleines Wassertropfen-Symbol
                paint.color = 0xFF54C6EB.toInt()
                c.drawCircle(x + s * 0.9f, y - s * 1.5f, s * 0.25f, paint)
            }
        }
    }

    private fun drawBubble(c: Canvas, x: Float, y: Float) {
        paint.color = 0xF2FFFFFF.toInt()
        c.drawCircle(x, y, s * 0.62f, paint)
        c.drawCircle(x - s * 0.45f, y + s * 0.55f, s * 0.13f, paint)
    }

    /**
     * Kälbchen von oben, Blick in Richtung [ang]. pose 0 = stehend/laufend (Beine), 1 = sitzend (Beine eingezogen).
     * eyes: 0 normal, 1 überrascht, 2 geschlossen, 3 glücklich.
     */
    private fun drawCalf(
        c: Canvas, x: Float, y: Float, ang: Float, kind: Int, spec: Int, scale: Float,
        pose: Int, headAng: Float, eyes: Int, legPhase: Float, tail: Float
    ) {
        val k = s * scale * (if (spec == 2) 0.9f else 1f)
        c.save()
        c.translate(x, y)
        c.rotate(ang * 180f / PI.toFloat())
        val body = bodyCol[kind]; val dark = bodyDark[kind]
        // Schwänzchen
        stroke.color = dark; stroke.strokeWidth = k * 0.13f
        val tx2 = -k * 1.25f; val ty2 = tail * k * 0.45f
        c.drawLine(-k * 0.8f, 0f, tx2, ty2, stroke)
        paint.color = 0xFF5A3A2A.toInt(); c.drawCircle(tx2, ty2, k * 0.14f, paint)
        // Beinchen
        if (pose == 0) {
            paint.color = dark
            for (n in 0..3) {
                val fx0 = if (n < 2) k * 0.32f else -k * 0.52f
                val side = if (n % 2 == 0) -1f else 1f
                val swing = sin(legPhase + (if ((n == 0) || (n == 3)) 0f else PI.toFloat())) * k * 0.2f
                rect.set(fx0 + swing - k * 0.17f, side * k * 0.58f - k * 0.12f, fx0 + swing + k * 0.17f, side * k * 0.58f + k * 0.12f)
                c.drawOval(rect, paint)
                paint.color = 0xFF4A3426.toInt()
                c.drawCircle(fx0 + swing + k * 0.1f, side * k * 0.66f, k * 0.07f, paint)
                paint.color = dark
            }
        }
        // Körper
        val bcx = -k * 0.15f; val ba = k * 0.78f; val bb = k * (if (pose == 1) 0.66f else 0.6f)
        paint.color = dark
        rect.set(bcx - ba - k * 0.04f, -bb - k * 0.04f, bcx + ba + k * 0.04f, bb + k * 0.04f); c.drawOval(rect, paint)
        paint.color = body
        rect.set(bcx - ba, -bb, bcx + ba, bb); c.drawOval(rect, paint)
        if (kind == 0) {
            paint.color = 0xFFFFFFFF.toInt()
            c.drawCircle(bcx - k * 0.35f, -k * 0.22f, k * 0.22f, paint)
            c.drawCircle(bcx + k * 0.25f, k * 0.25f, k * 0.18f, paint)
            c.drawCircle(bcx - k * 0.12f, k * 0.33f, k * 0.11f, paint)
            c.drawCircle(bcx + k * 0.35f, -k * 0.3f, k * 0.1f, paint)
        } else {
            stroke.color = stripeCol; stroke.strokeWidth = k * 0.15f
            for (n in 0..2) {
                val sxp = bcx - k * 0.42f + n * k * 0.36f
                val q = (sxp - bcx) / ba
                val half = bb * sqrt(max(0f, 1f - q * q)) * 0.78f
                c.drawLine(sxp, -half, sxp, half, stroke)
            }
        }
        // Glanz
        paint.color = 0x40FFFFFF
        rect.set(bcx - ba * 0.6f, -bb * 0.85f, bcx + ba * 0.3f, -bb * 0.35f); c.drawOval(rect, paint)

        // Kopf (dreht sich um den Hals)
        c.save()
        c.rotate(headAng * 180f / PI.toFloat(), k * 0.45f, 0f)
        val hx0 = k * 0.88f; val hr = k * 0.5f
        // Öhrchen (wackeln)
        val wig = sin((legPhase + t * 3f) * 1.3f) * k * 0.06f
        paint.color = dark
        rect.set(hx0 - k * 0.22f, -hr - k * 0.32f + wig, hx0 + k * 0.08f, -hr + k * 0.12f + wig); c.drawOval(rect, paint)
        rect.set(hx0 - k * 0.22f, hr - k * 0.12f - wig, hx0 + k * 0.08f, hr + k * 0.32f - wig); c.drawOval(rect, paint)
        paint.color = 0xFFFFB3C7.toInt()
        rect.set(hx0 - k * 0.16f, -hr - k * 0.22f + wig, hx0 + k * 0.03f, -hr + k * 0.04f + wig); c.drawOval(rect, paint)
        rect.set(hx0 - k * 0.16f, hr - k * 0.04f - wig, hx0 + k * 0.03f, hr + k * 0.22f - wig); c.drawOval(rect, paint)
        paint.color = dark; c.drawCircle(hx0, 0f, hr + k * 0.04f, paint)
        paint.color = body; c.drawCircle(hx0, 0f, hr, paint)
        // Blesse
        paint.color = 0xFFFFFFFF.toInt()
        if (kind == 1) {
            c.save(); c.translate(hx0 - k * 0.1f, 0f); c.rotate(-90f); c.scale(k * 0.4f, k * 0.4f); c.drawPath(heartPath, paint); c.restore()
        } else {
            c.drawCircle(hx0 - k * 0.15f, -k * 0.15f, k * 0.12f, paint)
        }
        // Schnäuzchen
        paint.color = 0xFFFFC2CF.toInt()
        rect.set(hx0 + k * 0.18f, -k * 0.3f, hx0 + k * 0.62f, k * 0.3f); c.drawOval(rect, paint)
        paint.color = 0xFFC9768A.toInt()
        c.drawCircle(hx0 + k * 0.46f, -k * 0.11f, k * 0.05f, paint); c.drawCircle(hx0 + k * 0.46f, k * 0.11f, k * 0.05f, paint)
        // Augen
        val ex = hx0 + k * 0.05f; val ey = k * 0.22f
        when (eyes) {
            1 -> {
                paint.color = 0xFFFFFFFF.toInt(); c.drawCircle(ex, -ey, k * 0.14f, paint); c.drawCircle(ex, ey, k * 0.14f, paint)
                paint.color = 0xFF222222.toInt(); c.drawCircle(ex + k * 0.03f, -ey, k * 0.07f, paint); c.drawCircle(ex + k * 0.03f, ey, k * 0.07f, paint)
            }
            2 -> {
                stroke.color = 0xFF222222.toInt(); stroke.strokeWidth = k * 0.05f
                c.drawLine(ex, -ey - k * 0.08f, ex, -ey + k * 0.08f, stroke)
                c.drawLine(ex, ey - k * 0.08f, ex, ey + k * 0.08f, stroke)
            }
            3 -> {
                stroke.color = 0xFF222222.toInt(); stroke.strokeWidth = k * 0.05f
                rect.set(ex - k * 0.08f, -ey - k * 0.08f, ex + k * 0.08f, -ey + k * 0.08f); c.drawArc(rect, 90f, 180f, false, stroke)
                rect.set(ex - k * 0.08f, ey - k * 0.08f, ex + k * 0.08f, ey + k * 0.08f); c.drawArc(rect, 90f, 180f, false, stroke)
            }
            else -> {
                paint.color = 0xFF222222.toInt(); c.drawCircle(ex, -ey, k * 0.09f, paint); c.drawCircle(ex, ey, k * 0.09f, paint)
                paint.color = 0xFFFFFFFF.toInt(); c.drawCircle(ex + k * 0.03f, -ey - k * 0.03f, k * 0.035f, paint)
                c.drawCircle(ex + k * 0.03f, ey - k * 0.03f, k * 0.035f, paint)
            }
        }
        // Bäckchen
        paint.color = 0x55FF6F9C
        c.drawCircle(hx0 + k * 0.05f, -k * 0.38f, k * 0.08f, paint); c.drawCircle(hx0 + k * 0.05f, k * 0.38f, k * 0.08f, paint)
        c.restore()
        c.restore()
    }

    private fun drawLives(c: Canvas) {
        val y = h * 0.075f
        for (k in 0 until 3) {
            val x = w * 0.105f + k * u * 0.075f
            val alive = k < lives
            val pop = if (!alive && k == lives && lifeFlash > 0f) 1f + lifeFlash * 0.6f else 1f
            paint.color = if (alive) 0xFFFF5C8A.toInt() else 0x55FFFFFF
            c.save(); c.translate(x, y); c.scale(u * 0.03f * pop, u * 0.03f * pop); c.drawPath(heartPath, paint); c.restore()
        }
    }
}
