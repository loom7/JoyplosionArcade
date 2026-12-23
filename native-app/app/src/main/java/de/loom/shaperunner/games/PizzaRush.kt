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
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.cos

/**
 * Pizza Rush – Top-down-Pizzabote im Hochformat (inspiriert von Paperboy, 1984).
 * Die Gasse einer italienischen Altstadt scrollt nach unten, der Roller fährt nach oben.
 * Tipp auf die linke/rechte Häuserseite wirft einen Karton auf diese Seite (bestellte Häuser zeigen
 * eine pulsierende Pizza), Ziehen auf der Straße lenkt den Roller seitlich (relativ) um Katzen, Omas
 * mit Rollator, Rowdys, Baustellen, Lieferwagen, Bälle und Pfützen herum. Kartonvorrat über Kisten
 * auf der Straße auffüllen. 3 Leben: Kollision oder verpasste Bestellung kostet eins.
 * Alle Objekte liegen in Bildschirmkoordinaten und wandern mit der Fahrt nach unten.
 */
class PizzaRush : MiniGame() {
    override val info = GameInfo(
        24, "pizzarush", "Pizza Rush", "Paperboy (1984)",
        "Ziehe auf der Straße zum Ausweichen, tippe links oder rechts auf die Häuser zum Werfen.",
        "Drag on the street to dodge, tap the houses left or right to throw a pizza."
    )
    override val theme = Theme(
        0xFF2A140E.toInt(), 0xDD5A2A1A.toInt(), 0xFFFFF1D6.toInt(),
        0xFFE63B2E.toInt(), 0xFF4FB35A.toInt(),
        Typeface.create("serif", Typeface.BOLD)
    )
    override val portrait = true
    override val song = Song(
        bpm = 132f, bpmMax = 176f, root = 57, scale = Scales.HARM_MINOR,
        progression = intArrayOf(0, 3, 4, 0, 0, 3, 4, 0),
        leadWave = Wave.PULSE12, bassWave = Wave.TRI, arpWave = Wave.PULSE25,
        drums = Drums.SHUFFLE, bassStyle = BassStyle.OOMPAH, swing = 0.33f, density = 0.8f,
        leadOctave = 1, echo = 0.15f, vibrato = 0.5f, seed = 24
    )
    override val sfx = arrayOf(
        SfxDef(Wave.TRI, 300f, 750f, 0.13f, 0.18f, noise = 0.35f),                        // 0 Wurf
        SfxDef(Wave.PULSE25, 660f, 660f, 0.2f, 0.25f, arp = intArrayOf(0, 4, 7, 12)),     // 1 Lieferung
        SfxDef(Wave.SINE, 1320f, 1320f, 0.24f, 0.25f, arp = intArrayOf(0, 7, 12, 19)),    // 2 Perfetto / Trinkgeld
        SfxDef(Wave.PULSE50, 440f, 880f, 0.18f, 0.22f, arp = intArrayOf(0, 5, 9)),        // 3 Kartons aufgenommen
        SfxDef(Wave.TRI, 320f, 150f, 0.16f, 0.2f),                                        // 4 falsche Tür / leer
        SfxDef(Wave.SAW, 330f, 110f, 0.45f, 0.25f, vibrato = 0.5f),                       // 5 Bestellung verpasst
        SfxDef(Wave.NOISE, 900f, 60f, 0.5f, 0.38f, noise = 1f, crush = 0.5f),             // 6 Crash
        SfxDef(Wave.PULSE12, 950f, 520f, 0.25f, 0.16f, vibrato = 0.8f),                   // 7 Fauchen / Schimpfen
        SfxDef(Wave.SINE, 700f, 250f, 0.35f, 0.18f, noise = 0.25f, vibrato = 0.6f),       // 8 Rutschen
        SfxDef(Wave.NOISE, 2400f, 1200f, 0.22f, 0.12f, noise = 0.8f)                      // 9 Tauben flattern
    )

    // ---------------- Konstanten ----------------
    private val NH = 12            // Häuser je Seite
    private val NO = 18            // Hindernisse
    private val NB = 10            // Kartons (fliegend / liegend)
    private val FLIGHT = 0.34f
    private val MAXBOX = 12

    private val CAT = 0; private val OMA = 1; private val ROWDY = 2; private val WORKS = 3; private val VAN = 4
    private val PUDDLE = 5; private val OIL = 6; private val PIGEONS = 7; private val BALL = 8; private val PICKUP = 9

    // ---------------- Layout ----------------
    private var W = 0f; private var H = 0f; private var U = 0f
    private var roadL = 0f; private var roadR = 0f; private var sw = 0f
    private var frontL = 0f; private var frontR = 0f
    private var SY = 0f

    // ---------------- Zustand ----------------
    private var ended = false
    private var playTime = 0f
    private var diff = 0f
    private var speed = 0f
    private var dist = 0f
    private var lives = 3
    private var boxes = 10
    private var streak = 0
    private var deliveries = 0
    private var invuln = 0f
    private var throwCd = 0f
    private var flashMiss = 0f
    private var flashEmpty = 0f
    private var px = 0f; private var tx = 0f; private var vx = 0f; private var tilt = 0f
    private var slip = 0f; private var slipV = 0f; private var spin = 0f
    private var steerId = -1; private var steerFx = 0f; private var steerPx = 0f
    private var spawnAcc = 0f; private var nextGap = 0f; private var sinceBlocker = 99f; private var pickupAcc = 0f
    private var noOrderRun = 0
    private var roadScroll = 0f

    // Häuser: Index s*NH + k
    private val hUse = BooleanArray(2 * NH)
    private val hy = FloatArray(2 * NH); private val hl = FloatArray(2 * NH)
    private val hCol = IntArray(2 * NH); private val hVar = IntArray(2 * NH)
    private val hOrd = IntArray(2 * NH)          // 0 keine, 1 offen, 2 geliefert, 3 verpasst, 4 falscher Wurf (Ärger)
    private val hA = FloatArray(2 * NH)
    private val topY = FloatArray(2)

    // Hindernisse
    private val oUse = BooleanArray(NO)
    private val oT = IntArray(NO)
    private val ox = FloatArray(NO); private val oy = FloatArray(NO)
    private val ow = FloatArray(NO); private val ol = FloatArray(NO)
    private val ovx = FloatArray(NO); private val ovy = FloatArray(NO)
    private val oBx = FloatArray(NO); private val oTrig = FloatArray(NO)
    private val oS = IntArray(NO)                // 0 wartet, 1 unterwegs, 2 getroffen/reagiert, 3 angekommen/weg
    private val oA = FloatArray(NO); private val oR = FloatArray(NO)
    private val oV = IntArray(NO)                // Variante / Seite

    // Kartons
    private val bS = IntArray(NB)                // 0 frei, 1 fliegt, 2 liegt, 3 geliefert (verschwindet in Tür)
    private val bT = FloatArray(NB); private val bSide = IntArray(NB)
    private val bx0 = FloatArray(NB); private val by0 = FloatArray(NB)
    private val bx = FloatArray(NB); private val by = FloatArray(NB); private val bLx = FloatArray(NB); private val bLy = FloatArray(NB)

    // ---------------- Grafik ----------------
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val st = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val road = Paint()
    private val beam = Paint(Paint.ANTI_ALIAS_FLAG)
    private val vign = Paint()
    private val txt = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER; typeface = Typeface.create("serif", Typeface.BOLD) }
    private val path = Path()
    private val rf = RectF()
    private val lines = FloatArray(4 * 520)
    private val wallCols = intArrayOf(0xFFE8B04B.toInt(), 0xFFD9775A.toInt(), 0xFFF2D48A.toInt(), 0xFFC9894E.toInt(), 0xFFE7A38A.toInt(), 0xFFB9C27A.toInt())
    private val roofCols = intArrayOf(0xFFB5502F.toInt(), 0xFFC4623A.toInt(), 0xFF9A4A34.toInt(), 0xFFD98A52.toInt(), 0xFFB8684A.toInt())
    private val flowerCols = intArrayOf(0xFFE8394A.toInt(), 0xFFFFD34A.toInt(), 0xFFF28AC0.toInt(), 0xFFFFFFFF.toInt())
    private val boxNums = arrayOf("0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12")

    private fun rr(a: Float, b: Float) = a + host.rnd.nextFloat() * (b - a)
    private fun clamp(v: Float, a: Float, b: Float) = if (v < a) a else if (v > b) b else v

    // =====================================================================
    override fun reset() {
        W = host.w; H = host.h; U = host.u
        roadL = W * 0.26f; roadR = W * 0.74f; sw = U * 0.075f
        frontL = roadL - sw; frontR = roadR + sw
        SY = H * 0.76f
        road.shader = LinearGradient(roadL, 0f, roadR, 0f,
            intArrayOf(0xFF4A4550.toInt(), 0xFF5C5662.toInt(), 0xFF4A4550.toInt()), floatArrayOf(0f, 0.5f, 1f), Shader.TileMode.CLAMP)
        beam.shader = LinearGradient(0f, 0f, 0f, -U * 0.32f, 0x66FFE9A0, 0x00FFE9A0, Shader.TileMode.CLAMP)
        vign.shader = RadialGradient(W / 2, H / 2, H * 0.62f, intArrayOf(0x00000000, 0x00000000, 0xCCE0202A.toInt()),
            floatArrayOf(0f, 0.6f, 1f), Shader.TileMode.CLAMP)
        txt.textSize = U * 0.055f

        ended = false; playTime = 0f; diff = 0f; speed = U * 0.5f; dist = 0f
        lives = 3; boxes = 10; streak = 0; deliveries = 0
        invuln = 0f; throwCd = 0f; flashMiss = 0f; flashEmpty = 0f
        px = W / 2; tx = px; vx = 0f; tilt = 0f; slip = 0f; slipV = 0f; spin = 0f
        steerId = -1
        spawnAcc = 0f; nextGap = U * 0.9f; sinceBlocker = 99f; pickupAcc = U * 2f
        noOrderRun = 0; roadScroll = 0f
        hUse.fill(false); oUse.fill(false); bS.fill(0)
        for (s in 0..1) {
            topY[s] = H + U * rr(0f, 0.25f)
            while (topY[s] > -U * 0.1f) spawnHouse(s)
        }
        host.popup(W / 2, H * 0.45f, "Andiamo!", 0xFFFFD34A.toInt())
    }

    private fun spawnHouse(s: Int) {
        var k = -1
        for (i in 0 until NH) if (!hUse[s * NH + i]) { k = s * NH + i; break }
        val len = U * rr(0.42f, 0.66f)
        val y = topY[s] - len - U * 0.03f
        topY[s] = y
        if (k < 0) return
        hUse[k] = true; hy[k] = y; hl[k] = len
        hCol[k] = host.rnd.nextInt(wallCols.size); hVar[k] = host.rnd.nextInt(1000)
        hA[k] = 0f
        // Bestellungen erst, wenn das Haus oberhalb des Bildes entsteht (Schonfrist am Anfang)
        val pOrder = 0.18f + 0.12f * diff
        hOrd[k] = 0
        if (playTime > 0.8f && (host.rnd.nextFloat() < pOrder || noOrderRun >= 6)) {
            hOrd[k] = 1; noOrderRun = 0
        } else noOrderRun++
    }

    private fun doorY(k: Int) = hy[k] + hl[k] * 0.5f
    private fun matX(s: Int) = if (s == 0) frontL + sw * 0.42f else frontR - sw * 0.42f

    // =====================================================================
    override fun update(dt: Float) {
        if (ended) return
        playTime += dt
        diff = min(1f, playTime / 100f)
        speed = U * (0.5f + 0.72f * diff + 0.004f * max(0f, playTime - 100f))
        val dy = speed * dt
        dist += dy; roadScroll = (roadScroll + dy) % (U * 0.12f)
        if (invuln > 0f) invuln -= dt
        if (throwCd > 0f) throwCd -= dt
        if (flashMiss > 0f) flashMiss -= dt
        if (flashEmpty > 0f) flashEmpty -= dt

        // ---- Roller ----
        if (slip > 0f) {
            slip -= dt
            tx += slipV * dt; steerPx += slipV * dt
            spin += dt * 14f
        } else spin *= 0.85f
        val minX = roadL + U * 0.04f; val maxX = roadR - U * 0.04f
        tx = clamp(tx, minX, maxX)
        val maxV = U * 1.9f
        vx = clamp((tx - px) * 16f, -maxV, maxV)
        px = clamp(px + vx * dt, minX, maxX)
        tilt += (vx / maxV - tilt) * min(1f, dt * 10f)

        // ---- Häuser ----
        for (k in 0 until 2 * NH) {
            if (!hUse[k]) continue
            hy[k] += dy; hA[k] += dt
            if (hOrd[k] == 1 && doorY(k) > SY + U * 0.3f && !boxFlying(k / NH)) missOrder(k)
            if (hy[k] > H + U * 0.05f) hUse[k] = false
        }
        for (s in 0..1) { topY[s] += dy; while (topY[s] > -U * 0.1f) spawnHouse(s) }

        // ---- Kartons ----
        for (i in 0 until NB) {
            when (bS[i]) {
                1 -> {
                    bT[i] += dt; bLy[i] += dy
                    val f = min(1f, bT[i] / FLIGHT)
                    bx[i] = bx0[i] + (bLx[i] - bx0[i]) * f
                    by[i] = by0[i] + (bLy[i] - by0[i]) * f
                    if (bT[i] >= FLIGHT) landBox(i)
                }
                2 -> { by[i] += dy; bT[i] += dt; if (by[i] > H + U * 0.1f) bS[i] = 0 }
                3 -> { by[i] += dy; bT[i] += dt; if (bT[i] > 0.45f) bS[i] = 0 }
            }
        }

        // ---- Spawns ----
        spawnAcc += dy; sinceBlocker += dy; pickupAcc += dy
        if (playTime > 2.2f && spawnAcc >= nextGap) {
            spawnAcc = 0f
            spawnObstacle(false)
            if (diff > 0.4f && host.rnd.nextFloat() < diff * 0.45f) spawnObstacle(true)
            nextGap = U * (1.05f - 0.6f * diff) * rr(0.8f, 1.25f)
        }
        val pickGap = if (boxes <= 4) U * 2.4f else U * 4.4f
        if (playTime > 3f && pickupAcc >= pickGap && boxes < MAXBOX - 2) { pickupAcc = 0f; spawnPickup() }

        // ---- Hindernisse ----
        val hx = U * 0.032f; val hyh = U * 0.065f
        for (i in 0 until NO) {
            if (!oUse[i]) continue
            oA[i] += dt
            val t = oT[i]
            when (t) {
                CAT, BALL -> {
                    if (oS[i] == 0 && oy[i] > oTrig[i]) { oS[i] = 1; if (t == BALL) oA[i] = 0f }
                    if (oS[i] == 1 || (oS[i] == 2 && oA[i] < 0.8f && t == BALL)) ox[i] += ovx[i] * dt
                    if (oS[i] == 2 && t == CAT && oA[i] > 0.7f) ox[i] += ovx[i] * dt * 1.3f
                    oR[i] += ovx[i] * dt / (U * 0.02f)
                }
                OMA -> {
                    if (oV[i] == 0) { // überquert
                        if (oS[i] == 0 && oy[i] > oTrig[i]) oS[i] = 1
                        if (oS[i] == 1) {
                            ox[i] += ovx[i] * dt
                            val dest = if (ovx[i] > 0) frontR - sw * 0.5f else frontL + sw * 0.5f
                            if ((ovx[i] > 0 && ox[i] >= dest) || (ovx[i] < 0 && ox[i] <= dest)) { ox[i] = dest; oS[i] = 3 }
                        }
                    }
                    oy[i] += ovy[i] * dt
                }
                ROWDY -> {
                    oy[i] += ovy[i] * dt
                    ox[i] = clamp(oBx[i] + sin(oA[i] * (2.2f + diff * 1.4f)) * U * 0.1f, roadL + ow[i] * 0.6f, roadR - ow[i] * 0.6f)
                }
                PIGEONS -> {
                    if (oS[i] == 0 && abs(oy[i] - SY) < U * 0.42f && abs(ox[i] - px) < U * 0.2f) {
                        oS[i] = 3; oA[i] = 0f; host.sfx(9)
                    }
                }
            }
            oy[i] += dy
            if (oy[i] - ol[i] > H + U * 0.1f || ox[i] < -U * 0.2f || ox[i] > W + U * 0.2f) { oUse[i] = false; continue }

            // Kollision
            if (t == PIGEONS) continue
            if (abs(ox[i] - px) < ow[i] * 0.42f + hx && abs(oy[i] - SY) < ol[i] * 0.42f + hyh) {
                when (t) {
                    PICKUP -> {
                        oUse[i] = false
                        val add = min(6, MAXBOX - boxes); boxes += add
                        host.addScore(2); host.sfx(3)
                        host.popup(ox[i], oy[i] - U * 0.08f, "+$add", 0xFFFFE08A.toInt())
                        host.burst(ox[i], oy[i], 0xFFFFC23A.toInt(), 18)
                    }
                    PUDDLE, OIL -> if (oS[i] == 0) {
                        oS[i] = 2; oA[i] = 0f
                        slip = if (t == OIL) 0.75f else 0.4f
                        slipV = (if (host.rnd.nextBoolean()) 1f else -1f) * U * (if (t == OIL) 0.55f else 0.3f)
                        host.sfx(8)
                        host.burst(px, SY, if (t == OIL) 0xFF6A5A8A.toInt() else 0xFF8FD3FF.toInt(), 14)
                        if (t == OIL) host.popup(px, SY - U * 0.12f, "Uiii!", 0xFFDDCCFF.toInt())
                    }
                    else -> if (oS[i] != 2 && invuln <= 0f) crash(i)
                }
            }
        }
    }

    private fun boxFlying(s: Int): Boolean {
        for (i in 0 until NB) if (bS[i] == 1 && bSide[i] == s) return true
        return false
    }

    private fun loseLife() {
        lives--
        streak = 0
        if (lives <= 0) { ended = true; host.shake(0.8f); host.gameOver() }
    }

    private fun missOrder(k: Int) {
        hOrd[k] = 3; hA[k] = 0f
        host.sfx(5); host.shake(0.3f); flashMiss = 0.5f
        val s = k / NH
        host.popup(if (s == 0) W * 0.13f else W * 0.87f, min(doorY(k), H * 0.9f) - U * 0.06f, "Mamma mia!", 0xFFFF7A6A.toInt())
        loseLife()
    }

    private fun crash(i: Int) {
        oS[i] = 2; oA[i] = 0f
        invuln = 1.7f
        host.sfx(6)
        if (oT[i] == CAT || oT[i] == OMA) host.sfx(7)
        host.shake(0.55f); flashMiss = 0.45f
        host.burst(px, SY - U * 0.03f, 0xFFFFD34A.toInt(), 26)
        val pushDir = if (px >= ox[i]) 1f else -1f
        tx = clamp(px + pushDir * U * 0.07f, roadL + U * 0.04f, roadR - U * 0.04f); steerPx += pushDir * U * 0.07f
        val word = when (oT[i]) { CAT -> "Fffff!"; OMA -> "Basta!"; ROWDY -> "Hehe!"; BALL -> "Ahi!"; else -> "Ahia!" }
        host.popup(ox[i], oy[i] - U * 0.1f, word, 0xFFFFFFFF.toInt())
        loseLife()
    }

    private fun freeO(): Int { for (i in 0 until NO) if (!oUse[i]) return i; return -1 }

    private fun spawnPickup() {
        val i = freeO(); if (i < 0) return
        var x = rr(roadL + U * 0.07f, roadR - U * 0.07f)
        // nicht in eine Absperrung legen
        for (j in 0 until NO) if (oUse[j] && (oT[j] == WORKS || oT[j] == VAN) && oy[j] < U * 0.6f &&
            abs(x - ox[j]) < ow[j] * 0.5f + U * 0.06f) {
            x = if (ox[j] < W / 2) roadR - U * 0.08f else roadL + U * 0.08f
        }
        initO(i, PICKUP, x, U * 0.09f, U * 0.09f)
    }

    private fun initO(i: Int, t: Int, x: Float, w: Float, l: Float) {
        oUse[i] = true; oT[i] = t; ox[i] = x; oBx[i] = x; ow[i] = w; ol[i] = l
        oy[i] = -l * 0.5f - U * 0.06f
        ovx[i] = 0f; ovy[i] = 0f; oS[i] = 0; oA[i] = 0f; oR[i] = 0f; oV[i] = 0; oTrig[i] = 0f
    }

    private fun spawnObstacle(extra: Boolean) {
        val i = freeO(); if (i < 0) return
        val pt = playTime
        // Gewichte
        val wCat = 3f
        val wOma = if (pt > 4f) 2f else 0f
        val wRow = if (pt > 14f) 0.8f + 2f * diff else 0f
        val wWork = if (pt > 7f && !extra && sinceBlocker > U * 0.8f) 1.6f + diff else 0f
        val wVan = if (pt > 22f && !extra && sinceBlocker > U * 0.8f) 1f + diff else 0f
        val wPud = 1.1f
        val wOil = if (pt > 30f) 0.9f * diff + 0.3f else 0f
        val wPig = 0.9f
        val wBall = if (pt > 18f) 0.6f + 1.2f * diff else 0f
        val sum = wCat + wOma + wRow + wWork + wVan + wPud + wOil + wPig + wBall
        var r = host.rnd.nextFloat() * sum
        var t = CAT
        val ws = floatArrayOfCache; ws[0] = wCat; ws[1] = wOma; ws[2] = wRow; ws[3] = wWork; ws[4] = wVan; ws[5] = wPud; ws[6] = wOil; ws[7] = wPig; ws[8] = wBall
        for (k in 0..8) { if (r < ws[k]) { t = k; break }; r -= ws[k] }
        val side = host.rnd.nextInt(2)
        val dir = if (side == 0) 1f else -1f
        val rw = roadR - roadL
        when (t) {
            CAT -> {
                initO(i, CAT, if (side == 0) roadL - sw * 0.35f else roadR + sw * 0.35f, U * 0.07f, U * 0.095f)
                ovx[i] = dir * U * (0.5f + 0.25f * diff)
                oTrig[i] = H * rr(0.22f, 0.4f)
                oV[i] = host.rnd.nextInt(3)
            }
            OMA -> {
                if (host.rnd.nextFloat() < 0.6f) {
                    initO(i, OMA, if (side == 0) frontL + sw * 0.5f else frontR - sw * 0.5f, U * 0.1f, U * 0.12f)
                    ovx[i] = dir * U * (0.12f + 0.05f * diff); oTrig[i] = H * rr(0.05f, 0.22f); oV[i] = 0
                } else {
                    initO(i, OMA, rr(roadL + U * 0.08f, roadR - U * 0.08f), U * 0.1f, U * 0.13f)
                    ovy[i] = U * 0.05f; oV[i] = 1
                }
            }
            ROWDY -> {
                initO(i, ROWDY, rr(roadL + U * 0.12f, roadR - U * 0.12f), U * 0.07f, U * 0.14f)
                oy[i] = -U * 0.55f
                ovy[i] = U * (0.3f + 0.3f * diff)
                oV[i] = host.rnd.nextInt(2) // 0 Moped, 1 Skateboard
                oA[i] = rr(0f, 6f)
            }
            WORKS -> {
                val center = diff > 0.35f && host.rnd.nextFloat() < 0.35f
                val ww = if (center) U * 0.19f else U * rr(0.2f, 0.27f)
                val x = if (center) W / 2 else if (side == 0) roadL + ww * 0.5f else roadR - ww * 0.5f
                initO(i, WORKS, x, ww, U * rr(0.15f, 0.22f))
                oV[i] = if (center) 2 else side
                sinceBlocker = 0f
            }
            VAN -> {
                initO(i, VAN, if (side == 0) roadL + U * 0.095f else roadR - U * 0.095f, U * 0.17f, U * 0.32f)
                oV[i] = side
                sinceBlocker = 0f
            }
            PUDDLE -> initO(i, PUDDLE, rr(roadL + U * 0.08f, roadR - U * 0.08f), U * 0.14f, U * 0.1f)
            OIL -> initO(i, OIL, rr(roadL + U * 0.08f, roadR - U * 0.08f), U * 0.13f, U * 0.11f)
            PIGEONS -> { initO(i, PIGEONS, rr(roadL + U * 0.1f, roadR - U * 0.1f), U * 0.14f, U * 0.1f); oV[i] = 3 + host.rnd.nextInt(3) }
            BALL -> {
                initO(i, BALL, if (side == 0) roadL - sw * 0.45f else roadR + sw * 0.45f, U * 0.045f, U * 0.045f)
                ovx[i] = dir * U * (0.75f + 0.25f * diff)
                oTrig[i] = H * rr(0.2f, 0.36f)
                oV[i] = side
            }
        }
        if (extra) oy[i] -= U * rr(0.25f, 0.45f)
        if (rw <= 0f) oUse[i] = false
    }
    private val floatArrayOfCache = FloatArray(9)

    // =====================================================================
    private fun landBox(i: Int) {
        val s = bSide[i]
        var best = -1; var bd = U * 0.12f
        for (k in s * NH until s * NH + NH) {
            if (!hUse[k]) continue
            val d = abs(doorY(k) - bLy[i])
            if (d < bd) { bd = d; best = k }
        }
        bx[i] = bLx[i]; by[i] = bLy[i]; bT[i] = 0f
        if (best >= 0 && hOrd[best] == 1) {
            hOrd[best] = 2; hA[best] = 0f
            streak++; deliveries++
            val perfect = bd < U * 0.04f
            val pts = 10 + min(streak, 10) * 2 + (if (perfect) 15 else 0)
            host.addScore(pts)
            bS[i] = 3; by[i] = doorY(best)
            val tx0 = if (s == 0) W * 0.15f else W * 0.85f
            if (perfect) {
                host.sfx(2)
                host.popup(tx0, by[i] - U * 0.1f, "Perfetto! +$pts", 0xFFFFE08A.toInt())
                host.burst(bLx[i], by[i], 0xFFFFD34A.toInt(), 26)
            } else {
                host.sfx(1)
                host.popup(tx0, by[i] - U * 0.1f, "Grazie! +$pts", 0xFFB8F5B0.toInt())
                host.burst(bLx[i], by[i], 0xFF7DDC6A.toInt(), 16)
            }
            if (deliveries % 10 == 0 && lives < 3) {
                lives++
                host.popup(W / 2, SY - U * 0.25f, "+1 ♥", 0xFFFF8A9A.toInt())
            }
        } else {
            bS[i] = 2
            streak = 0
            host.sfx(4)
            if (best >= 0 && hOrd[best] != 2) { hOrd[best] = 4; hA[best] = 0f }
            host.popup(if (s == 0) W * 0.15f else W * 0.85f, bLy[i] - U * 0.08f, "No, grazie!", 0xFFCCCCCC.toInt())
        }
    }

    private fun throwBox(s: Int) {
        if (throwCd > 0f) return
        if (boxes <= 0) {
            if (flashEmpty <= 0f) { host.sfx(4); host.popup(px, SY - U * 0.15f, "0!", 0xFFFF7A6A.toInt()) }
            flashEmpty = 0.6f; return
        }
        var i = -1
        for (k in 0 until NB) if (bS[k] == 0) { i = k; break }
        if (i < 0) for (k in 0 until NB) if (bS[k] == 2) { i = k; break }
        if (i < 0) return
        throwCd = 0.16f
        boxes--
        bS[i] = 1; bT[i] = 0f; bSide[i] = s
        bx0[i] = px; by0[i] = SY + U * 0.03f
        bLx[i] = matX(s); bLy[i] = SY - U * 0.04f - speed * FLIGHT
        bx[i] = bx0[i]; by[i] = by0[i]
        host.sfx(0)
    }

    // =====================================================================
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (ended) return
        if (x < roadL) throwBox(0)
        else if (x > roadR) throwBox(1)
        else { steerId = id; steerFx = x; steerPx = tx }
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        if (id != steerId || ended) return
        tx = clamp(steerPx + (x - steerFx) * 1.3f, roadL + U * 0.04f, roadR - U * 0.04f)
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (id == steerId) steerId = -1
    }

    override fun intensity() = diff

    // =====================================================================
    override fun render(c: Canvas) {
        val t = host.time
        // Hintergrund (Häuserblöcke-Untergrund = schattige Gassen)
        c.drawColor(0xFF3A2620.toInt())
        // Gehwege
        p.color = 0xFFB8A58C.toInt()
        c.drawRect(frontL, 0f, roadL, H, p); c.drawRect(roadR, 0f, frontR, H, p)
        // Gehwegplatten
        var n = 0
        val slab = U * 0.06f
        var yy = (roadScroll % slab) - slab
        while (yy < H && n < lines.size - 8) {
            lines[n++] = frontL; lines[n++] = yy; lines[n++] = roadL; lines[n++] = yy
            lines[n++] = roadR; lines[n++] = yy; lines[n++] = frontR; lines[n++] = yy
            yy += slab
        }
        st.color = 0x55705A44; st.strokeWidth = U * 0.004f
        c.drawLines(lines, 0, n, st)
        // Straße
        c.drawRect(roadL, 0f, roadR, H, road)
        drawCobbles(c)
        // Bordsteinkanten
        p.color = 0xFFDCCFB8.toInt()
        c.drawRect(roadL - U * 0.008f, 0f, roadL, H, p); c.drawRect(roadR, 0f, roadR + U * 0.008f, H, p)
        // Rinne in der Mitte
        st.color = 0x33000000; st.strokeWidth = U * 0.012f
        c.drawLine(W / 2, 0f, W / 2, H, st)

        // Häuser
        for (k in 0 until 2 * NH) if (hUse[k]) drawHouse(c, k, t)
        // Liegende Kartons
        for (i in 0 until NB) if (bS[i] == 2) drawBox(c, bx[i], by[i], 0.85f, 0.3f, 255)
        for (i in 0 until NB) if (bS[i] == 3) {
            val f = 1f - bT[i] / 0.45f
            drawBox(c, bx[i], by[i], 0.8f * f + 0.2f, 0f, (255 * f).toInt())
        }
        // Zielmarken
        drawAim(c, t)

        // Bodenobjekte zuerst
        for (i in 0 until NO) if (oUse[i] && (oT[i] == PUDDLE || oT[i] == OIL)) drawSlick(c, i, t)
        for (i in 0 until NO) if (oUse[i] && (oT[i] == WORKS || oT[i] == VAN)) { if (oT[i] == WORKS) drawWorks(c, i, t) else drawVan(c, i, t) }
        for (i in 0 until NO) if (oUse[i] && oT[i] == PICKUP) drawPickup(c, i, t)
        for (i in 0 until NO) if (oUse[i]) when (oT[i]) {
            CAT -> drawCat(c, i, t); OMA -> drawOma(c, i, t); BALL -> drawBall(c, i, t); PIGEONS -> drawPigeons(c, i, t)
        }
        for (i in 0 until NO) if (oUse[i] && oT[i] == ROWDY) drawRowdy(c, i, t)

        // Roller
        if (!(invuln > 0f && ((invuln * 10f).toInt() % 2 == 0))) drawScooter(c, t)
        // fliegende Kartons
        for (i in 0 until NB) if (bS[i] == 1) {
            val f = min(1f, bT[i] / FLIGHT)
            val sc = 0.85f + sin(f * Math.PI.toFloat()) * 0.55f
            drawBox(c, bx[i], by[i] - sin(f * Math.PI.toFloat()) * U * 0.05f, sc, f * 6f, 255)
        }
        // Reaktionsblasen
        for (i in 0 until NO) if (oUse[i] && oS[i] == 2 && oA[i] < 1.4f && oT[i] != PUDDLE && oT[i] != OIL) drawBubble(c, i)

        // Vorwarnungen am oberen Rand
        for (i in 0 until NO) {
            if (!oUse[i]) continue
            val tt = oT[i]
            if ((tt == ROWDY || tt == WORKS || tt == VAN) && oy[i] + ol[i] * 0.5f < H * 0.06f) drawWarn(c, ox[i], H * 0.1f, t)
        }

        // HUD
        drawHud(c, t)
        if (flashMiss > 0f) { vign.alpha = (255 * min(1f, flashMiss * 2f)).toInt(); c.drawRect(0f, 0f, W, H, vign) }
    }

    private fun drawCobbles(c: Canvas) {
        var n = 0
        val rowH = U * 0.04f
        val colW = U * 0.06f
        var y = (roadScroll % (rowH * 2f)) - rowH * 2f
        var row = 0
        while (y < H && n < lines.size - 40) {
            lines[n++] = roadL; lines[n++] = y; lines[n++] = roadR; lines[n++] = y
            val off = if (row % 2 == 0) 0f else colW * 0.5f
            var x = roadL + off + colW * 0.5f
            while (x < roadR && n < lines.size - 4) {
                lines[n++] = x; lines[n++] = y + rowH * 0.15f; lines[n++] = x; lines[n++] = y + rowH * 0.85f
                x += colW
            }
            y += rowH; row++
        }
        st.color = 0x40201A24; st.strokeWidth = U * 0.005f
        c.drawLines(lines, 0, n, st)
    }

    // ---------------- Häuser ----------------
    private fun drawHouse(c: Canvas, k: Int, t: Float) {
        val s = k / NH
        val y0 = hy[k]; val y1 = y0 + hl[k]
        if (y1 < 0f || y0 > H) return
        val x0 = if (s == 0) 0f else frontR
        val x1 = if (s == 0) frontL else W
        val v = hVar[k]
        val front = if (s == 0) x1 else x0
        val back = if (s == 0) x0 else x1
        val dir = if (s == 0) -1f else 1f        // von der Front nach hinten
        // Fassadenstreifen (Hauswand von oben)
        p.color = wallCols[hCol[k]]
        c.drawRect(x0, y0, x1, y1, p)
        // Dach
        val inset = U * 0.03f
        val rx0 = if (s == 0) x0 else x0 + inset
        val rx1 = if (s == 0) x1 - inset else x1
        val ridge = (rx0 + rx1) * 0.5f
        val rc = roofCols[v % roofCols.size]
        p.color = rc
        c.drawRect(rx0, y0 + U * 0.008f, rx1, y1 - U * 0.008f, p)
        // dunklere hintere Dachhälfte
        p.color = 0x33000000
        if (s == 0) c.drawRect(rx0, y0 + U * 0.008f, ridge, y1 - U * 0.008f, p)
        else c.drawRect(ridge, y0 + U * 0.008f, rx1, y1 - U * 0.008f, p)
        // Ziegelreihen
        var n = 0
        var xx = rx0 + U * 0.018f
        while (xx < rx1 - U * 0.005f && n < 200) {
            lines[n++] = xx; lines[n++] = y0 + U * 0.012f; lines[n++] = xx; lines[n++] = y1 - U * 0.012f
            xx += U * 0.018f
        }
        st.color = 0x30000000; st.strokeWidth = U * 0.003f
        c.drawLines(lines, 0, n, st)
        st.color = 0x55FFE0C0; st.strokeWidth = U * 0.006f
        c.drawLine(ridge, y0 + U * 0.01f, ridge, y1 - U * 0.01f, st)
        // Schornstein / Dachterrasse
        val cy = y0 + hl[k] * (0.2f + (v % 7) * 0.02f)
        if (v % 3 == 0) {
            p.color = 0xFF8E5A40.toInt()
            c.drawRect(ridge + dir * U * 0.02f - U * 0.015f, cy - U * 0.015f, ridge + dir * U * 0.02f + U * 0.015f, cy + U * 0.015f, p)
            p.color = 0xFF3A2620.toInt(); c.drawCircle(ridge + dir * U * 0.02f, cy, U * 0.008f, p)
        } else if (v % 5 == 2) {
            val tx0 = ridge + dir * U * 0.005f; val ty = y0 + hl[k] * 0.62f
            p.color = 0xFFE6D3B0.toInt()
            c.drawRect(min(tx0, tx0 + dir * U * 0.085f), ty - U * 0.06f, max(tx0, tx0 + dir * U * 0.085f), ty + U * 0.06f, p)
            val ux = tx0 + dir * U * 0.045f
            for (j in 0 until 8) {
                p.color = if (j % 2 == 0) 0xFFE0412E.toInt() else 0xFFFFFFFF.toInt()
                rf.set(ux - U * 0.035f, ty - U * 0.035f, ux + U * 0.035f, ty + U * 0.035f)
                c.drawArc(rf, j * 45f + v, 45f, true, p)
            }
            p.color = 0xFF6B3A22.toInt(); c.drawCircle(ux, ty, U * 0.005f, p)
        } else if (v % 3 == 1) {
            p.color = 0xFF5D9C4A.toInt(); c.drawCircle(ridge + dir * U * 0.03f, y1 - hl[k] * 0.22f, U * 0.022f, p)
            p.color = 0xFF7DBE5E.toInt(); c.drawCircle(ridge + dir * U * 0.025f, y1 - hl[k] * 0.22f - U * 0.006f, U * 0.013f, p)
        }
        // Blumenkästen an der Front
        val fx = front + dir * U * 0.01f
        var fy = y0 + U * 0.05f
        var fi = v
        while (fy < y1 - U * 0.04f) {
            if (abs(fy - (y0 + hl[k] * 0.5f)) > U * 0.07f) {
                p.color = 0xFF5D9C4A.toInt(); c.drawRect(fx - U * 0.006f, fy - U * 0.018f, fx + U * 0.006f, fy + U * 0.018f, p)
                p.color = flowerCols[fi % flowerCols.size]
                c.drawCircle(fx, fy - U * 0.01f, U * 0.006f, p); c.drawCircle(fx, fy + U * 0.01f, U * 0.006f, p)
                fi++
            }
            fy += U * 0.09f
        }
        // Tür + Markise + Fußmatte
        val dY = y0 + hl[k] * 0.5f
        val ord = hOrd[k]
        p.color = 0xFF6B3A22.toInt()
        c.drawRect(min(front, front - dir * U * 0.012f), dY - U * 0.028f, max(front, front - dir * U * 0.012f), dY + U * 0.028f, p)
        // Markise (gestreift)
        val aw = U * 0.03f
        for (j in 0 until 4) {
            p.color = if (j % 2 == 0) (if (v % 2 == 0) 0xFF2E7D4F.toInt() else 0xFFC8303A.toInt()) else 0xFFF6EEDC.toInt()
            val a0 = dY - U * 0.04f + j * U * 0.02f
            c.drawRect(min(front, front - dir * aw), a0, max(front, front - dir * aw), a0 + U * 0.02f, p)
        }
        // Fußmatte auf dem Gehweg
        val mx = matX(s)
        p.color = if (ord == 1) 0xFF9C6B3F.toInt() else 0xFF7A5A3C.toInt()
        rf.set(mx - sw * 0.3f, dY - U * 0.03f, mx + sw * 0.3f, dY + U * 0.03f)
        c.drawRoundRect(rf, U * 0.006f, U * 0.006f, p)

        // Bestellmarke auf dem Dach (Form-codiert)
        val mxk = front + dir * U * 0.075f
        when (ord) {
            1 -> {
                val pulse = 1f + 0.12f * sin(t * 7f + k)
                st.color = 0xCCFFFFFF.toInt(); st.strokeWidth = U * 0.006f
                c.drawCircle(mxk, dY, U * 0.05f * pulse + U * 0.008f * ((t * 2f + k) % 1f) * 4f, st)
                drawPizza(c, mxk, dY, U * 0.042f * pulse)
                // Zeiger zur Tür
                path.reset()
                path.moveTo(mxk - dir * U * 0.045f, dY - U * 0.015f)
                path.lineTo(mxk - dir * U * 0.07f, dY)
                path.lineTo(mxk - dir * U * 0.045f, dY + U * 0.015f)
                path.close()
                p.color = 0xEEFFFFFF.toInt(); c.drawPath(path, p)
            }
            2 -> {
                val a = min(1f, hA[k] * 4f)
                p.color = 0xFF3FA34D.toInt(); c.drawCircle(mxk, dY, U * 0.036f * a, p)
                st.color = 0xFFFFFFFF.toInt(); st.strokeWidth = U * 0.009f
                c.drawLine(mxk - U * 0.016f, dY, mxk - U * 0.004f, dY + U * 0.013f, st)
                c.drawLine(mxk - U * 0.004f, dY + U * 0.013f, mxk + U * 0.018f, dY - U * 0.014f, st)
                if (hA[k] < 1.2f) { // Herzchen steigen auf
                    val hyy = dY - hA[k] * U * 0.12f
                    p.color = 0xFFFF6B8A.toInt(); p.alpha = (255 * (1f - hA[k] / 1.2f)).toInt()
                    drawHeart(c, mxk + dir * U * 0.03f, hyy, U * 0.018f)
                    p.alpha = 255
                }
            }
            3 -> {
                p.color = 0xFF5E5A60.toInt(); c.drawCircle(mxk, dY, U * 0.034f, p)
                st.color = 0xFFFF6B5E.toInt(); st.strokeWidth = U * 0.009f
                c.drawLine(mxk - U * 0.014f, dY - U * 0.014f, mxk + U * 0.014f, dY + U * 0.014f, st)
                c.drawLine(mxk + U * 0.014f, dY - U * 0.014f, mxk - U * 0.014f, dY + U * 0.014f, st)
            }
            4 -> if (hA[k] < 1.2f) { // Bewohner verwundert: Fragezeichen-Blase
                p.color = 0xEEFFFFFF.toInt(); c.drawCircle(mxk, dY, U * 0.03f, p)
                txt.color = 0xFF5A3A2A.toInt(); txt.textSize = U * 0.045f
                c.drawText("?", mxk, dY + U * 0.016f, txt)
                txt.textSize = U * 0.055f
            }
        }
    }

    private fun drawPizza(c: Canvas, x: Float, y: Float, r: Float) {
        p.color = 0xFFD89A4A.toInt(); c.drawCircle(x, y, r, p)
        p.color = 0xFFF5C94A.toInt(); c.drawCircle(x, y, r * 0.8f, p)
        p.color = 0xFFE0412E.toInt()
        c.drawCircle(x - r * 0.35f, y - r * 0.25f, r * 0.17f, p)
        c.drawCircle(x + r * 0.3f, y - r * 0.3f, r * 0.15f, p)
        c.drawCircle(x + r * 0.05f, y + r * 0.38f, r * 0.17f, p)
        c.drawCircle(x + r * 0.42f, y + r * 0.2f, r * 0.12f, p)
        p.color = 0xFF3E8E3A.toInt()
        c.drawCircle(x - r * 0.3f, y + r * 0.25f, r * 0.1f, p)
        st.color = 0x66A0602A; st.strokeWidth = r * 0.07f
        c.drawLine(x - r * 0.8f, y, x + r * 0.8f, y, st)
        c.drawLine(x, y - r * 0.8f, x, y + r * 0.8f, st)
    }

    private fun drawHeart(c: Canvas, x: Float, y: Float, s: Float) {
        c.drawCircle(x - s * 0.5f, y - s * 0.2f, s * 0.55f, p)
        c.drawCircle(x + s * 0.5f, y - s * 0.2f, s * 0.55f, p)
        path.reset(); path.moveTo(x - s * 1.02f, y); path.lineTo(x + s * 1.02f, y); path.lineTo(x, y + s * 1.1f); path.close()
        c.drawPath(path, p)
    }

    private fun drawBox(c: Canvas, x: Float, y: Float, sc: Float, rot: Float, alpha: Int) {
        if (alpha <= 0) return
        val s = U * 0.032f * sc
        c.save(); c.translate(x, y); c.rotate(rot * 57.3f)
        p.color = 0x44000000; p.alpha = alpha / 4
        rf.set(-s + U * 0.006f, -s + U * 0.008f, s + U * 0.006f, s + U * 0.008f); c.drawRect(rf, p)
        p.color = 0xFFF3E6CC.toInt(); p.alpha = alpha
        rf.set(-s, -s, s, s); c.drawRect(rf, p)
        st.color = 0xFFB89870.toInt(); st.alpha = alpha; st.strokeWidth = s * 0.12f
        c.drawRect(rf, st)
        p.color = 0xFFE0412E.toInt(); p.alpha = alpha
        c.drawCircle(0f, 0f, s * 0.45f, p)
        p.color = 0xFFF3E6CC.toInt(); p.alpha = alpha
        c.drawCircle(0f, 0f, s * 0.2f, p)
        p.alpha = 255; st.alpha = 255
        c.restore()
    }

    private fun drawAim(c: Canvas, t: Float) {
        val ay = SY - U * 0.04f
        for (s in 0..1) {
            // leuchtet, wenn ein Wurf jetzt eine offene Bestellung trifft
            var hot = false
            val land = ay - speed * FLIGHT
            for (k in s * NH until s * NH + NH) if (hUse[k] && hOrd[k] == 1 && abs(doorY(k) - land) < U * 0.1f) hot = true
            val mx = matX(s)
            val dir = if (s == 0) -1f else 1f
            val a = if (hot) 230 else 90
            val sz = if (hot) U * (0.026f + 0.004f * sin(t * 20f)) else U * 0.02f
            p.color = if (hot) 0xFFFFE08A.toInt() else 0xFFFFFFFF.toInt(); p.alpha = a
            path.reset()
            path.moveTo(mx + dir * sz, ay)
            path.lineTo(mx - dir * sz * 0.4f, ay - sz)
            path.lineTo(mx - dir * sz * 0.1f, ay)
            path.lineTo(mx - dir * sz * 0.4f, ay + sz)
            path.close()
            c.drawPath(path, p)
            p.alpha = 255
            if (hot && deliveries == 0 && playTime < 25f) {
                val hxp = if (s == 0) roadL * 0.5f else (roadR + W) * 0.5f
                val ph = (t * 1.8f) % 1f
                st.color = 0xFFFFE08A.toInt(); st.alpha = (255 * (1f - ph)).toInt(); st.strokeWidth = U * 0.01f
                c.drawCircle(hxp, ay, U * (0.03f + 0.07f * ph), st); st.alpha = 255
                p.color = 0xFFFFE08A.toInt(); c.drawCircle(hxp, ay, U * 0.025f, p)
            }
        }
    }

    // ---------------- Roller ----------------
    private fun drawScooter(c: Canvas, t: Float) {
        c.save()
        c.translate(px, SY)
        c.rotate(tilt * 14f + sin(spin) * 25f * min(1f, slip * 3f))
        c.scale(1.25f, 1.25f)
        // Scheinwerferkegel
        path.reset(); path.moveTo(-U * 0.012f, -U * 0.07f); path.lineTo(-U * 0.09f, -U * 0.36f); path.lineTo(U * 0.09f, -U * 0.36f); path.lineTo(U * 0.012f, -U * 0.07f); path.close()
        c.drawPath(path, beam)
        // Abgaswölkchen
        for (j in 0 until 3) {
            val ph = (t * 2.5f + j / 3f) % 1f
            p.color = 0xFFDDD6CC.toInt(); p.alpha = (110 * (1f - ph)).toInt()
            c.drawCircle(U * 0.018f + sin(j * 2.1f + t) * U * 0.01f, U * 0.075f + ph * U * 0.08f, U * (0.008f + ph * 0.012f), p)
        }
        p.alpha = 255
        // Schatten
        p.color = 0x55000000; rf.set(-U * 0.036f, -U * 0.06f, U * 0.044f, U * 0.075f); c.drawOval(rf, p)
        // Räder
        p.color = 0xFF222222.toInt()
        rf.set(-U * 0.011f, -U * 0.075f, U * 0.011f, -U * 0.04f); c.drawRoundRect(rf, U * 0.008f, U * 0.008f, p)
        rf.set(-U * 0.012f, U * 0.04f, U * 0.012f, U * 0.075f); c.drawRoundRect(rf, U * 0.008f, U * 0.008f, p)
        // Karosserie
        p.color = 0xFFD8352B.toInt()
        rf.set(-U * 0.03f, -U * 0.055f, U * 0.03f, U * 0.062f); c.drawOval(rf, p)
        p.color = 0xFFF0584A.toInt()
        rf.set(-U * 0.018f, -U * 0.05f, U * 0.01f, U * 0.03f); c.drawOval(rf, p)
        // Lenker
        st.color = 0xFF333333.toInt(); st.strokeWidth = U * 0.008f
        c.drawLine(-U * 0.038f, -U * 0.038f, U * 0.038f, -U * 0.038f, st)
        p.color = 0xFF111111.toInt()
        c.drawCircle(-U * 0.04f, -U * 0.038f, U * 0.007f, p); c.drawCircle(U * 0.04f, -U * 0.038f, U * 0.007f, p)
        p.color = 0xFFFFF2B0.toInt(); c.drawCircle(0f, -U * 0.058f, U * 0.008f, p)
        // Kartonstapel auf dem Gepäckträger
        val stack = min(3, boxes)
        for (j in 0 until stack) {
            val o = j * U * 0.004f
            p.color = 0xFFB89870.toInt(); rf.set(-U * 0.026f - o, U * 0.02f - o, U * 0.026f - o, U * 0.07f - o); c.drawRect(rf, p)
            p.color = 0xFFF3E6CC.toInt(); rf.set(-U * 0.023f - o, U * 0.023f - o, U * 0.023f - o, U * 0.067f - o); c.drawRect(rf, p)
        }
        if (stack > 0) { p.color = 0xFFE0412E.toInt(); c.drawCircle(-U * 0.008f, U * 0.037f, U * 0.009f, p) }
        // Fahrer: Schultern + Helm
        p.color = 0xFF2E7D4F.toInt()
        rf.set(-U * 0.03f, -U * 0.02f, U * 0.03f, U * 0.016f); c.drawOval(rf, p)
        p.color = 0xFFF6EEDC.toInt()
        rf.set(-U * 0.012f, -U * 0.02f, U * 0.012f, U * 0.016f); c.drawRect(rf, p)
        // Arme zum Lenker
        st.color = 0xFF2E7D4F.toInt(); st.strokeWidth = U * 0.01f
        c.drawLine(-U * 0.024f, -U * 0.008f, -U * 0.034f, -U * 0.036f, st)
        c.drawLine(U * 0.024f, -U * 0.008f, U * 0.034f, -U * 0.036f, st)
        p.color = 0xFFFFFFFF.toInt(); c.drawCircle(0f, -U * 0.006f, U * 0.02f, p)
        p.color = 0xFFD8352B.toInt(); rf.set(-U * 0.006f, -U * 0.026f, U * 0.006f, U * 0.014f); c.drawRect(rf, p)
        p.color = 0xFF2A2A40.toInt(); rf.set(-U * 0.014f, -U * 0.026f, U * 0.014f, -U * 0.017f); c.drawRect(rf, p)
        c.restore()
    }

    // ---------------- Hindernisse ----------------
    private fun drawCat(c: Canvas, i: Int, t: Float) {
        val x = ox[i]; val y = oy[i]
        val moving = oS[i] == 1 || (oS[i] == 2 && oA[i] > 0.7f)
        val col = when (oV[i]) { 0 -> 0xFFF09A3E.toInt(); 1 -> 0xFF8A8A92.toInt(); else -> 0xFF3A3236.toInt() }
        val stripe = when (oV[i]) { 0 -> 0xFFC46A1E.toInt(); 1 -> 0xFF5E5E66.toInt(); else -> 0xFFFFFFFF.toInt() }
        val dir = if (ovx[i] > 0) 1f else -1f
        c.save(); c.translate(x, y)
        val puff = if (oS[i] == 2 && oA[i] < 0.7f) 1.6f else 1.3f
        c.scale(puff, puff)
        p.color = 0x44000000; rf.set(-U * 0.032f, -U * 0.016f, U * 0.034f, U * 0.024f); c.drawOval(rf, p)
        if (moving) {
            val leg = sin(t * 30f) * U * 0.01f
            // Schwanz
            st.color = col; st.strokeWidth = U * 0.008f
            c.drawLine(-dir * U * 0.025f, 0f, -dir * U * 0.048f, -U * 0.012f + leg, st)
            p.color = col; rf.set(-U * 0.03f, -U * 0.014f, U * 0.03f, U * 0.014f); c.drawOval(rf, p)
            st.color = stripe; st.strokeWidth = U * 0.004f
            c.drawLine(-U * 0.008f, -U * 0.012f, -U * 0.008f, U * 0.012f, st); c.drawLine(U * 0.006f, -U * 0.012f, U * 0.006f, U * 0.012f, st)
            p.color = col; c.drawCircle(dir * U * 0.03f, 0f, U * 0.015f, p)
            path.reset(); path.moveTo(dir * U * 0.028f, -U * 0.01f); path.lineTo(dir * U * 0.038f, -U * 0.024f); path.lineTo(dir * U * 0.042f, -U * 0.006f); path.close(); c.drawPath(path, p)
            path.reset(); path.moveTo(dir * U * 0.028f, U * 0.01f); path.lineTo(dir * U * 0.038f, U * 0.024f); path.lineTo(dir * U * 0.042f, U * 0.006f); path.close(); c.drawPath(path, p)
        } else {
            // sitzend, schaut zur Straße, Schwanz wippt
            st.color = col; st.strokeWidth = U * 0.008f
            val sw2 = sin(t * 5f + i) * U * 0.012f
            c.drawLine(0f, U * 0.015f, -dir * U * 0.02f + sw2, U * 0.032f, st)
            p.color = col; c.drawCircle(0f, U * 0.006f, U * 0.02f, p)
            c.drawCircle(dir * U * 0.004f, -U * 0.016f, U * 0.016f, p)
            path.reset(); path.moveTo(-U * 0.015f, -U * 0.022f); path.lineTo(-U * 0.012f, -U * 0.04f); path.lineTo(-U * 0.002f, -U * 0.028f); path.close(); c.drawPath(path, p)
            path.reset(); path.moveTo(U * 0.015f, -U * 0.022f); path.lineTo(U * 0.012f, -U * 0.04f); path.lineTo(U * 0.002f, -U * 0.028f); path.close(); c.drawPath(path, p)
            p.color = 0xFF2A2A2A.toInt()
            c.drawCircle(-U * 0.006f, -U * 0.016f, U * 0.003f, p); c.drawCircle(U * 0.008f, -U * 0.016f, U * 0.003f, p)
            p.color = 0xFFF28AA0.toInt(); c.drawCircle(U * 0.001f, -U * 0.009f, U * 0.0025f, p)
        }
        if (oS[i] == 2 && oA[i] < 0.7f) { // gesträubtes Fell
            st.color = col; st.strokeWidth = U * 0.004f
            for (j in 0 until 8) {
                val a = j * 0.785f + t * 2f
                c.drawLine(cos(a) * U * 0.02f, sin(a) * U * 0.014f, cos(a) * U * 0.036f, sin(a) * U * 0.026f, st)
            }
        }
        c.restore()
    }

    private fun drawOma(c: Canvas, i: Int, t: Float) {
        val x = ox[i]; val y = oy[i]
        val crossing = oV[i] == 0
        val walking = (crossing && oS[i] == 1) || !crossing
        val bob = if (walking) sin(t * 8f + i) * U * 0.003f else 0f
        c.save(); c.translate(x, y + bob); c.scale(1.3f, 1.3f)
        // Rollator vor ihr (in Laufrichtung)
        val fdx = if (crossing) (if (ovx[i] > 0) 1f else -1f) else 0f
        val fdy = if (crossing) 0f else 1f
        c.save()
        if (crossing) c.rotate(if (fdx > 0) -90f else 90f)
        // lokale Achse: Laufrichtung = +y
        p.color = 0x44000000; rf.set(-U * 0.04f, -U * 0.02f, U * 0.045f, U * 0.075f); c.drawOval(rf, p)
        st.color = 0xFF9AA6B5.toInt(); st.strokeWidth = U * 0.006f
        rf.set(-U * 0.03f, U * 0.022f, U * 0.03f, U * 0.062f); c.drawRect(rf, st)
        p.color = 0xFF404040.toInt()
        c.drawCircle(-U * 0.03f, U * 0.062f, U * 0.006f, p); c.drawCircle(U * 0.03f, U * 0.062f, U * 0.006f, p)
        c.drawCircle(-U * 0.03f, U * 0.022f, U * 0.006f, p); c.drawCircle(U * 0.03f, U * 0.022f, U * 0.006f, p)
        // Korb mit Brot
        p.color = 0xFFC79A5A.toInt(); rf.set(-U * 0.018f, U * 0.035f, U * 0.018f, U * 0.058f); c.drawRect(rf, p)
        p.color = 0xFFE8C07A.toInt(); rf.set(-U * 0.014f, U * 0.03f, U * 0.004f, U * 0.062f); c.drawOval(rf, p)
        // Körper (Kleid) + Schal
        p.color = 0xFF9B6FC2.toInt(); rf.set(-U * 0.03f, -U * 0.024f, U * 0.03f, U * 0.022f); c.drawOval(rf, p)
        p.color = 0xFFE87AA0.toInt(); rf.set(-U * 0.02f, -U * 0.004f, U * 0.02f, U * 0.008f); c.drawRect(rf, p)
        // Arme zum Rollator
        st.color = 0xFF9B6FC2.toInt(); st.strokeWidth = U * 0.008f
        c.drawLine(-U * 0.022f, U * 0.004f, -U * 0.026f, U * 0.024f, st); c.drawLine(U * 0.022f, U * 0.004f, U * 0.026f, U * 0.024f, st)
        c.restore()
        // Kopf: graue Haare mit Dutt, Gesicht Richtung Spieler
        p.color = 0xFFF2C9A8.toInt(); c.drawCircle(0f + fdx * U * 0.006f, U * 0.004f + fdy * U * 0.004f, U * 0.016f, p)
        p.color = 0xFFDADADF.toInt(); c.drawCircle(-fdx * U * 0.004f, -U * 0.004f - fdy * U * 0.004f, U * 0.015f, p)
        c.drawCircle(-fdx * U * 0.014f, -U * 0.012f - fdy * U * 0.01f, U * 0.008f, p)
        // Brille
        st.color = 0xFF404040.toInt(); st.strokeWidth = U * 0.0025f
        c.drawCircle(-U * 0.006f + fdx * U * 0.008f, U * 0.01f, U * 0.005f, st); c.drawCircle(U * 0.006f + fdx * U * 0.008f, U * 0.01f, U * 0.005f, st)
        // schimpfend: Fäustchen/Handtasche schwingt
        if (oS[i] == 2 && oA[i] < 1.4f) {
            val sw2 = sin(oA[i] * 18f) * U * 0.012f
            p.color = 0xFF7A3E5A.toInt(); rf.set(U * 0.03f + sw2, -U * 0.03f, U * 0.05f + sw2, -U * 0.012f); c.drawRoundRect(rf, U * 0.004f, U * 0.004f, p)
        }
        c.restore()
    }

    private fun drawRowdy(c: Canvas, i: Int, t: Float) {
        val x = ox[i]; val y = oy[i]
        c.save(); c.translate(x, y); c.scale(1.2f, 1.2f)
        // fährt nach unten (auf den Spieler zu): Kopf zeigt nach unten
        c.rotate(cos(oA[i] * (2.2f + diff * 1.4f)) * 14f)
        p.color = 0x44000000; rf.set(-U * 0.03f, -U * 0.055f, U * 0.036f, U * 0.068f); c.drawOval(rf, p)
        if (oV[i] == 0) {
            p.color = 0xFF222222.toInt()
            rf.set(-U * 0.009f, -U * 0.064f, U * 0.009f, -U * 0.034f); c.drawRoundRect(rf, U * 0.006f, U * 0.006f, p)
            rf.set(-U * 0.009f, U * 0.034f, U * 0.009f, U * 0.064f); c.drawRoundRect(rf, U * 0.006f, U * 0.006f, p)
            p.color = 0xFF3FB0A0.toInt(); rf.set(-U * 0.022f, -U * 0.048f, U * 0.022f, U * 0.05f); c.drawOval(rf, p)
            st.color = 0xFF333333.toInt(); st.strokeWidth = U * 0.007f
            c.drawLine(-U * 0.03f, U * 0.036f, U * 0.03f, U * 0.036f, st)
            p.color = 0xFFFFF2B0.toInt(); c.drawCircle(0f, U * 0.055f, U * 0.007f, p)
        } else {
            p.color = 0xFFE8A030.toInt(); rf.set(-U * 0.017f, -U * 0.055f, U * 0.017f, U * 0.055f); c.drawRoundRect(rf, U * 0.015f, U * 0.015f, p)
            p.color = 0xFF222222.toInt()
            c.drawCircle(-U * 0.014f, -U * 0.038f, U * 0.005f, p); c.drawCircle(U * 0.014f, -U * 0.038f, U * 0.005f, p)
            c.drawCircle(-U * 0.014f, U * 0.038f, U * 0.005f, p); c.drawCircle(U * 0.014f, U * 0.038f, U * 0.005f, p)
        }
        // Fahrer mit verkehrter Kappe, grinst
        p.color = 0xFFF2C14A.toInt(); rf.set(-U * 0.026f, -U * 0.012f, U * 0.026f, U * 0.016f); c.drawOval(rf, p)
        p.color = 0xFFE9B48E.toInt(); c.drawCircle(0f, U * 0.008f, U * 0.016f, p)
        p.color = 0xFF2850B0.toInt(); c.drawCircle(0f, U * 0.001f, U * 0.015f, p)
        rf.set(-U * 0.01f, -U * 0.024f, U * 0.01f, -U * 0.008f); c.drawRect(rf, p)
        p.color = 0xFF222222.toInt()
        c.drawCircle(-U * 0.006f, U * 0.014f, U * 0.0028f, p); c.drawCircle(U * 0.006f, U * 0.014f, U * 0.0028f, p)
        st.color = 0xFF702020.toInt(); st.strokeWidth = U * 0.003f
        rf.set(-U * 0.008f, U * 0.012f, U * 0.008f, U * 0.024f); c.drawArc(rf, 20f, 140f, false, st)
        c.restore()
    }

    private fun drawWorks(c: Canvas, i: Int, t: Float) {
        val x0 = ox[i] - ow[i] * 0.5f; val x1 = ox[i] + ow[i] * 0.5f
        val y0 = oy[i] - ol[i] * 0.5f; val y1 = oy[i] + ol[i] * 0.5f
        // Vorwarnschild auf dem Gehweg weiter vorne
        val sx = if (oV[i] == 1) roadR + sw * 0.5f else roadL - sw * 0.5f
        val sgY = y1 + U * 0.38f
        if (sgY > -U * 0.05f && sgY < H + U * 0.05f) drawSign(c, sx, sgY, t)
        if (oV[i] == 2) drawSign(c, roadR + sw * 0.5f, sgY, t)
        // Grube
        p.color = 0xFF2A1E18.toInt(); rf.set(x0 + ow[i] * 0.18f, y0 + ol[i] * 0.22f, x1 - ow[i] * 0.18f, y1 - ol[i] * 0.22f); c.drawOval(rf, p)
        p.color = 0xFF8A6A4A.toInt(); rf.set(x0 + ow[i] * 0.55f, y0 + ol[i] * 0.15f, x1 - ow[i] * 0.05f, y0 + ol[i] * 0.5f); c.drawOval(rf, p)
        // Absperrbaken rot/weiß (oben und unten)
        val bh = U * 0.022f
        drawBarrier(c, x0, y0, x1, y0 + bh)
        drawBarrier(c, x0, y1 - bh, x1, y1)
        // Kegel an den Ecken
        drawCone(c, x0 + U * 0.012f, oy[i]); drawCone(c, x1 - U * 0.012f, oy[i])
        // Blinklampen
        val on = ((t * 3f + i).toInt() % 2) == 0
        p.color = if (on) 0xFFFFD34A.toInt() else 0xFF8A6A20.toInt()
        c.drawCircle(x0 + U * 0.01f, y0 + bh * 0.5f, U * 0.008f, p); c.drawCircle(x1 - U * 0.01f, y0 + bh * 0.5f, U * 0.008f, p)
    }

    private fun drawBarrier(c: Canvas, x0: Float, y0: Float, x1: Float, y1: Float) {
        p.color = 0xFFFFFFFF.toInt(); c.drawRect(x0, y0, x1, y1, p)
        p.color = 0xFFE0302A.toInt()
        val sw2 = U * 0.03f
        var x = x0
        var j = 0
        while (x < x1) {
            if (j % 2 == 0) c.drawRect(x, y0, min(x1, x + sw2), y1, p)
            x += sw2; j++
        }
        st.color = 0x66000000; st.strokeWidth = U * 0.003f; c.drawRect(x0, y0, x1, y1, st)
    }

    private fun drawCone(c: Canvas, x: Float, y: Float) {
        p.color = 0x44000000; c.drawCircle(x + U * 0.004f, y + U * 0.005f, U * 0.018f, p)
        p.color = 0xFFFF7A1A.toInt(); c.drawCircle(x, y, U * 0.017f, p)
        p.color = 0xFFFFFFFF.toInt(); c.drawCircle(x, y, U * 0.011f, p)
        p.color = 0xFFFF7A1A.toInt(); c.drawCircle(x, y, U * 0.006f, p)
    }

    private fun drawSign(c: Canvas, x: Float, y: Float, t: Float) {
        val s = U * 0.03f * (1f + 0.08f * sin(t * 8f))
        path.reset(); path.moveTo(x, y - s); path.lineTo(x + s * 1.05f, y + s * 0.8f); path.lineTo(x - s * 1.05f, y + s * 0.8f); path.close()
        p.color = 0xFFFFFFFF.toInt(); c.drawPath(path, p)
        st.color = 0xFFE0302A.toInt(); st.strokeWidth = U * 0.006f; c.drawPath(path, st)
        // Bauarbeiter-Symbol: Schaufel-Strich
        st.color = 0xFF222222.toInt(); st.strokeWidth = U * 0.005f
        c.drawLine(x - s * 0.3f, y + s * 0.5f, x + s * 0.3f, y - s * 0.2f, st)
        p.color = 0xFF222222.toInt(); c.drawCircle(x + s * 0.1f, y - s * 0.1f, s * 0.14f, p)
    }

    private fun drawWarn(c: Canvas, x: Float, y: Float, t: Float) {
        val a = if (((t * 6f).toInt() % 2) == 0) 255 else 150
        val s = U * 0.035f
        path.reset(); path.moveTo(x, y - s); path.lineTo(x + s * 1.1f, y + s * 0.85f); path.lineTo(x - s * 1.1f, y + s * 0.85f); path.close()
        p.color = 0xFFFFD34A.toInt(); p.alpha = a; c.drawPath(path, p)
        st.color = 0xFF2A1A10.toInt(); st.alpha = a; st.strokeWidth = U * 0.005f; c.drawPath(path, st)
        st.strokeWidth = U * 0.008f
        c.drawLine(x, y - s * 0.4f, x, y + s * 0.25f, st)
        p.color = 0xFF2A1A10.toInt(); p.alpha = a; c.drawCircle(x, y + s * 0.55f, U * 0.0045f, p)
        p.alpha = 255; st.alpha = 255
    }

    private fun drawVan(c: Canvas, i: Int, t: Float) {
        val x0 = ox[i] - ow[i] * 0.5f; val x1 = ox[i] + ow[i] * 0.5f
        val y0 = oy[i] - ol[i] * 0.5f; val y1 = oy[i] + ol[i] * 0.5f
        p.color = 0x55000000; rf.set(x0 + U * 0.008f, y0 + U * 0.01f, x1 + U * 0.008f, y1 + U * 0.01f); c.drawRoundRect(rf, U * 0.02f, U * 0.02f, p)
        p.color = 0xFFF4F1EA.toInt(); rf.set(x0, y0, x1, y1); c.drawRoundRect(rf, U * 0.02f, U * 0.02f, p)
        // Fahrerhaus vorne (oben) mit Scheibe
        p.color = 0xFF2F6FA8.toInt(); rf.set(x0, y0, x1, y0 + ol[i] * 0.28f); c.drawRoundRect(rf, U * 0.02f, U * 0.02f, p)
        p.color = 0xFF9ED4F0.toInt(); rf.set(x0 + U * 0.012f, y0 + ol[i] * 0.06f, x1 - U * 0.012f, y0 + ol[i] * 0.17f); c.drawRoundRect(rf, U * 0.008f, U * 0.008f, p)
        // Ladefläche: Gemüsekisten
        val cw = (ow[i] - U * 0.03f) / 2f
        for (r in 0 until 3) for (q in 0 until 2) {
            val cx0 = x0 + U * 0.015f + q * cw; val cy0 = y0 + ol[i] * 0.33f + r * ol[i] * 0.2f
            p.color = 0xFFC79A5A.toInt(); rf.set(cx0 + U * 0.003f, cy0, cx0 + cw - U * 0.003f, cy0 + ol[i] * 0.18f); c.drawRect(rf, p)
            p.color = if ((r + q) % 2 == 0) 0xFFE0412E.toInt() else 0xFF5DAA3E.toInt()
            c.drawCircle(cx0 + cw * 0.3f, cy0 + ol[i] * 0.06f, U * 0.01f, p); c.drawCircle(cx0 + cw * 0.65f, cy0 + ol[i] * 0.11f, U * 0.01f, p)
        }
        // Warnblinker
        val on = ((t * 2.5f).toInt() % 2) == 0
        p.color = if (on) 0xFFFFA21A.toInt() else 0xFF8A5A20.toInt()
        c.drawCircle(x0 + U * 0.008f, y0 + U * 0.01f, U * 0.008f, p); c.drawCircle(x1 - U * 0.008f, y0 + U * 0.01f, U * 0.008f, p)
        c.drawCircle(x0 + U * 0.008f, y1 - U * 0.01f, U * 0.008f, p); c.drawCircle(x1 - U * 0.008f, y1 - U * 0.01f, U * 0.008f, p)
    }

    private fun drawSlick(c: Canvas, i: Int, t: Float) {
        val x = ox[i]; val y = oy[i]; val w2 = ow[i] * 0.5f; val l2 = ol[i] * 0.5f
        val oil = oT[i] == OIL
        p.color = if (oil) 0xFF231C2C.toInt() else 0xFF6FB6E0.toInt()
        rf.set(x - w2, y - l2 * 0.8f, x + w2 * 0.7f, y + l2); c.drawOval(rf, p)
        rf.set(x - w2 * 0.4f, y - l2, x + w2, y + l2 * 0.6f); c.drawOval(rf, p)
        if (oil) {
            st.strokeWidth = U * 0.004f
            st.color = 0x8866E0FF.toInt(); rf.set(x - w2 * 0.6f, y - l2 * 0.5f, x + w2 * 0.4f, y + l2 * 0.5f); c.drawArc(rf, 200f, 80f, false, st)
            st.color = 0x88FF66D0.toInt(); rf.set(x - w2 * 0.4f, y - l2 * 0.3f, x + w2 * 0.6f, y + l2 * 0.7f); c.drawArc(rf, 210f, 70f, false, st)
            st.color = 0x88FFE066.toInt(); rf.set(x - w2 * 0.2f, y - l2 * 0.6f, x + w2 * 0.5f, y + l2 * 0.2f); c.drawArc(rf, 190f, 90f, false, st)
        } else {
            p.color = 0x88FFFFFF.toInt(); rf.set(x - w2 * 0.5f, y - l2 * 0.5f, x - w2 * 0.1f, y - l2 * 0.25f); c.drawOval(rf, p)
            val ph = (t * 0.8f + i * 0.3f) % 1f
            st.color = 0xFFFFFFFF.toInt(); st.alpha = (120 * (1f - ph)).toInt(); st.strokeWidth = U * 0.003f
            c.drawCircle(x + w2 * 0.2f, y + l2 * 0.1f, U * 0.03f * ph + U * 0.005f, st); st.alpha = 255
        }
    }

    private fun drawPigeons(c: Canvas, i: Int, t: Float) {
        c.save(); c.scale(1.5f, 1.5f, ox[i], oy[i])
        drawPigeons0(c, i, t)
        c.restore()
    }
    private fun drawPigeons0(c: Canvas, i: Int, t: Float) {
        val nP = oV[i]
        for (j in 0 until nP) {
            val bxj = ox[i] + ((j * 37) % 11 - 5) * U * 0.012f
            val byj = oy[i] + ((j * 23) % 9 - 4) * U * 0.011f
            if (oS[i] == 3) { // fliegen weg
                val f = oA[i]
                val dx = if (j % 2 == 0) 1f else -1f
                val xx = bxj + dx * f * U * 0.35f * (0.6f + j * 0.2f)
                val yyy = byj - f * U * 0.5f
                val sc = 1f + f * 1.2f
                val al = (255 * max(0f, 1f - f / 1.2f)).toInt()
                if (al <= 0) continue
                val wing = sin(t * 40f + j) * U * 0.02f * sc
                p.color = 0xFF9AA0AC.toInt(); p.alpha = al
                rf.set(xx - U * 0.03f * sc, yyy - U * 0.006f + wing * 0.3f, xx + U * 0.03f * sc, yyy + U * 0.006f + wing * 0.3f); c.drawOval(rf, p)
                p.color = 0xFF7A808C.toInt(); p.alpha = al
                rf.set(xx - U * 0.008f * sc, yyy - U * 0.014f * sc, xx + U * 0.008f * sc, yyy + U * 0.014f * sc); c.drawOval(rf, p)
                p.alpha = 255
            } else {
                val peck = if (sin(t * 6f + j * 1.7f) > 0.6f) U * 0.005f else 0f
                p.color = 0xFF8A909C.toInt()
                rf.set(bxj - U * 0.009f, byj - U * 0.013f, bxj + U * 0.009f, byj + U * 0.013f); c.drawOval(rf, p)
                p.color = 0xFF6A6F7A.toInt(); c.drawCircle(bxj, byj - U * 0.014f - peck, U * 0.0065f, p)
                p.color = 0xFF5BBE9A.toInt(); c.drawCircle(bxj, byj - U * 0.008f, U * 0.004f, p)
            }
        }
    }

    private fun drawBall(c: Canvas, i: Int, t: Float) {
        // Kind am Straßenrand (bleibt stehen)
        val kx = if (oV[i] == 0) roadL - sw * 0.5f else roadR + sw * 0.5f
        drawKid(c, kx, oy[i], t, i)
        val x = ox[i]; val y = oy[i]
        p.color = 0x44000000; c.drawCircle(x + U * 0.004f, y + U * 0.006f, U * 0.022f, p)
        p.color = 0xFFFFFFFF.toInt(); c.drawCircle(x, y, U * 0.021f, p)
        p.color = 0xFF222222.toInt()
        val a = oR[i]
        c.drawCircle(x + cos(a) * U * 0.008f, y + sin(a) * U * 0.004f, U * 0.007f, p)
        c.drawCircle(x + cos(a + 2.1f) * U * 0.014f, y + sin(a + 2.1f) * U * 0.012f, U * 0.004f, p)
        c.drawCircle(x + cos(a + 4.2f) * U * 0.014f, y + sin(a + 4.2f) * U * 0.012f, U * 0.004f, p)
    }

    private fun drawKid(c: Canvas, x: Float, y: Float, t: Float, i: Int) {
        c.save(); c.scale(1.3f, 1.3f, x, y + U * 0.05f)
        val yy = y + U * 0.05f
        p.color = 0x44000000; c.drawCircle(x + U * 0.004f, yy + U * 0.006f, U * 0.02f, p)
        p.color = if (i % 2 == 0) 0xFF3A7BD5.toInt() else 0xFFE8A030.toInt()
        rf.set(-U * 0.02f + x, yy - U * 0.012f, U * 0.02f + x, yy + U * 0.014f); c.drawOval(rf, p)
        p.color = 0xFF6B4226.toInt(); c.drawCircle(x, yy, U * 0.012f, p)
        val wave = sin(t * 12f) * U * 0.008f
        st.color = 0xFFE9B48E.toInt(); st.strokeWidth = U * 0.006f
        c.drawLine(x + U * 0.016f, yy, x + U * 0.026f, yy - U * 0.016f + wave, st)
        c.restore()
    }

    private fun drawPickup(c: Canvas, i: Int, t: Float) {
        val x = ox[i]; val y = oy[i] + sin(t * 4f + i) * U * 0.004f
        val pulse = 0.5f + 0.5f * sin(t * 6f)
        p.color = 0xFFFFD34A.toInt(); p.alpha = (70 + 80 * pulse).toInt()
        c.drawCircle(x, y, U * 0.055f, p); p.alpha = 255
        // Stapel aus Kartons auf einer Holzkiste
        p.color = 0xFF9C6B3F.toInt(); rf.set(x - U * 0.04f, y - U * 0.035f, x + U * 0.04f, y + U * 0.04f); c.drawRoundRect(rf, U * 0.006f, U * 0.006f, p)
        for (j in 0 until 3) drawBox(c, x - U * 0.004f + j * U * 0.004f, y - j * U * 0.006f, 1f, 0f, 255)
        // Plus-Zeichen (Form-codiert)
        p.color = 0xFF2E9D4F.toInt(); c.drawCircle(x + U * 0.035f, y - U * 0.035f, U * 0.016f, p)
        st.color = 0xFFFFFFFF.toInt(); st.strokeWidth = U * 0.005f
        c.drawLine(x + U * 0.027f, y - U * 0.035f, x + U * 0.043f, y - U * 0.035f, st)
        c.drawLine(x + U * 0.035f, y - U * 0.043f, x + U * 0.035f, y - U * 0.027f, st)
    }

    private fun drawBubble(c: Canvas, i: Int) {
        val x = clamp(ox[i] + U * 0.05f, roadL, roadR); val y = oy[i] - U * 0.085f
        val a = (255 * min(1f, (1.4f - oA[i]) * 3f)).toInt()
        p.color = 0xFFFFFFFF.toInt(); p.alpha = a
        rf.set(x - U * 0.045f, y - U * 0.03f, x + U * 0.045f, y + U * 0.03f); c.drawRoundRect(rf, U * 0.02f, U * 0.02f, p)
        path.reset(); path.moveTo(x - U * 0.02f, y + U * 0.025f); path.lineTo(x - U * 0.04f, y + U * 0.05f); path.lineTo(x - U * 0.005f, y + U * 0.028f); path.close(); c.drawPath(path, p)
        when (oT[i]) {
            OMA -> { // Gewitterwolke + Blitz
                p.color = 0xFF6A6A78.toInt(); p.alpha = a
                c.drawCircle(x - U * 0.016f, y - U * 0.005f, U * 0.011f, p); c.drawCircle(x, y - U * 0.01f, U * 0.014f, p); c.drawCircle(x + U * 0.017f, y - U * 0.004f, U * 0.01f, p)
                p.color = 0xFFFFC21A.toInt(); p.alpha = a
                path.reset(); path.moveTo(x + U * 0.002f, y); path.lineTo(x - U * 0.008f, y + U * 0.018f); path.lineTo(x, y + U * 0.014f); path.lineTo(x - U * 0.004f, y + U * 0.026f)
                path.lineTo(x + U * 0.01f, y + U * 0.008f); path.lineTo(x + U * 0.003f, y + U * 0.011f); path.close(); c.drawPath(path, p)
            }
            CAT -> { // Zickzack-Fauchen
                st.color = 0xFFE0302A.toInt(); st.alpha = a; st.strokeWidth = U * 0.005f
                path.reset(); path.moveTo(x - U * 0.03f, y)
                for (j in 1..6) path.lineTo(x - U * 0.03f + j * U * 0.01f, y + (if (j % 2 == 0) U * 0.01f else -U * 0.01f))
                c.drawPath(path, st)
            }
            ROWDY -> { // breites Grinsen
                st.color = 0xFF222222.toInt(); st.alpha = a; st.strokeWidth = U * 0.005f
                rf.set(x - U * 0.022f, y - U * 0.02f, x + U * 0.022f, y + U * 0.016f); c.drawArc(rf, 15f, 150f, false, st)
                p.color = 0xFF222222.toInt(); p.alpha = a
                c.drawCircle(x - U * 0.01f, y - U * 0.01f, U * 0.004f, p); c.drawCircle(x + U * 0.01f, y - U * 0.01f, U * 0.004f, p)
            }
            else -> { // Sterne
                p.color = 0xFFFFC21A.toInt(); p.alpha = a
                c.drawCircle(x - U * 0.015f, y, U * 0.007f, p); c.drawCircle(x + U * 0.015f, y - U * 0.006f, U * 0.006f, p); c.drawCircle(x, y + U * 0.01f, U * 0.005f, p)
            }
        }
        p.alpha = 255; st.alpha = 255
    }

    // ---------------- HUD ----------------
    private fun drawHud(c: Canvas, t: Float) {
        val y = H * 0.1f
        // Leben als Pizzastücke (links)
        for (j in 0 until 3) {
            val x = W * 0.055f + j * U * 0.075f
            val s = U * 0.032f
            path.reset(); path.moveTo(x - s, y - s * 0.75f); path.lineTo(x + s, y - s * 0.75f); path.lineTo(x, y + s); path.close()
            if (j < lives) {
                p.color = 0xFFF5C94A.toInt(); c.drawPath(path, p)
                p.color = 0xFFD89A4A.toInt(); rf.set(x - s * 1.05f, y - s * 0.95f, x + s * 1.05f, y - s * 0.6f); c.drawRoundRect(rf, s * 0.2f, s * 0.2f, p)
                p.color = 0xFFE0412E.toInt(); c.drawCircle(x - s * 0.3f, y - s * 0.25f, s * 0.18f, p); c.drawCircle(x + s * 0.25f, y - s * 0.2f, s * 0.16f, p); c.drawCircle(x, y + s * 0.3f, s * 0.14f, p)
            } else {
                st.color = 0x88FFFFFF.toInt(); st.strokeWidth = U * 0.004f; c.drawPath(path, st)
            }
        }
        // Kartonvorrat (rechts)
        val bxh = W * 0.86f
        val low = boxes <= 2
        val blink = (low || flashEmpty > 0f) && ((t * 6f).toInt() % 2 == 0)
        p.color = 0x88000000.toInt(); rf.set(bxh - U * 0.1f, y - U * 0.04f, bxh + U * 0.095f, y + U * 0.04f); c.drawRoundRect(rf, U * 0.04f, U * 0.04f, p)
        drawBox(c, bxh - U * 0.05f, y, 1f, 0f, 255)
        txt.color = if (blink) 0xFFFF5A4A.toInt() else 0xFFFFF1D6.toInt()
        txt.textSize = U * 0.05f
        c.drawText(boxNums[clampI(boxes)], bxh + U * 0.035f, y + U * 0.018f, txt)
        txt.textSize = U * 0.055f
    }
    private fun clampI(v: Int) = if (v < 0) 0 else if (v > MAXBOX) MAXBOX else v
}
