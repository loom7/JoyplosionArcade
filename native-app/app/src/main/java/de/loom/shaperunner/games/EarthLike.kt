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
 * Earth-like – Planetenabwehr nach dem Prinzip von Missile Command (1980).
 * Meteore stürzen auf die Städte eines grünblauen Planeten. Tippen schickt eine Energiekapsel
 * vom Abwehrturm zur Tippstelle, wo sie zu einer Schutzblase aufblüht. Getroffene Meteore
 * zerplatzen selbst zu Feuerbällen und lösen Kettenreaktionen aus.
 *
 * Wie im Original ist die Munition pro Welle begrenzt (Kapseln unter dem Turm, Rest gibt Bonus),
 * und der Turm muss zwischen zwei Schüssen kurz nachladen – Dauerfeuer über einer Stadt hält nicht ewig.
 * Gegnertypen: Fels, Splitter (lila), Blitz (schnell, blau), Panzer (2 Treffer), Zickzack (grün),
 * Ufo (fliegt quer, wirft Meteore ab), Versorgungskapsel (Munition / Stadt-Reparatur) und
 * alle 5 Wellen ein Riesenbrocken (Boss mit mehreren Trefferpunkten).
 */
class EarthLike : MiniGame() {

    override val info = GameInfo(
        2, "earthlike", "Earth-like", "Missile Command (1980)",
        "Tippe in den Himmel: Schutzblasen zerstören Meteore – die Kapseln pro Welle sind begrenzt.",
        "Tap the sky: shield bubbles destroy meteors – your capsules per wave are limited."
    )

    override val theme = Theme(
        0xFF061826.toInt(), 0xCC0B2E3A.toInt(), 0xFFE8FFF4.toInt(),
        0xFF5CFFB0.toInt(), 0xFFFF8A3D.toInt(),
        Typeface.create("sans-serif-condensed", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 128f, bpmMax = 172f, root = 50, scale = Scales.HARM_MINOR,
        progression = intArrayOf(0, 5, 3, 4, 0, 5, 3, 4),
        leadWave = Wave.PULSE25, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.MARCH, bassStyle = BassStyle.OCTAVE, swing = 0f, density = 0.6f,
        leadOctave = 1, echo = 0.18f, vibrato = 0.35f, seed = 21
    )

    override val sfx = arrayOf(
        SfxDef(Wave.PULSE25, 900f, 1800f, 0.08f, 0.18f),                                   // 0 Abschuss
        SfxDef(Wave.NOISE, 700f, 120f, 0.35f, 0.22f, noise = 1f),                             // 1 Blase / Einschlag
        SfxDef(Wave.PULSE50, 660f, 660f, 0.12f, 0.2f, arp = intArrayOf(0, 7, 12)),           // 2 Meteor zerstört
        SfxDef(Wave.NOISE, 320f, 40f, 0.8f, 0.35f, noise = 1f, crush = 0.5f),                 // 3 Stadt zerstört
        SfxDef(Wave.PULSE25, 523f, 523f, 0.5f, 0.25f, arp = intArrayOf(0, 4, 7, 12, 16)),    // 4 Welle geschafft / Boss
        SfxDef(Wave.PULSE50, 160f, 120f, 0.08f, 0.15f),                                       // 5 leer / Panzer-Kratzer
        SfxDef(Wave.TRI, 440f, 55f, 1.3f, 0.35f, vibrato = 0.4f),                             // 6 Spielende
        SfxDef(Wave.SINE, 880f, 1760f, 0.1f, 0.2f, arp = intArrayOf(0, 5, 12))               // 7 Kette / Bonus
    )

    // ---------------------------------------------------------------- Konstanten
    private companion object {
        const val MAX_M = 64
        const val MAX_E = 56
        const val MAX_S = 8
        const val CITIES = 6
        const val BLD = 5
        const val STARS = 90
        const val TREES = 46
        const val CLOUDS = 6
        const val K_SHIELD = 0
        const val K_FIRE = 1
        const val K_GROUND = 2
        // Meteortypen
        const val T_ROCK = 0
        const val T_SPLIT = 1
        const val T_FAST = 2
        const val T_ARMOR = 3
        const val T_ZIG = 4
        const val T_BOSS = 5
        const val RELOAD = 0.24f      // Nachladezeit des Turms (s)
        const val HIT_COOL = 1.05f    // Panzer/Boss: pro Blase nur ein Treffer
        const val ROOTS = 16
    }

    // ---------------------------------------------------------------- Paints & Formen
    private val pFill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pStroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND }
    private val pText = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val pSky = Paint()
    private val pAtmo = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pOcean = Paint(Paint.ANTI_ALIAS_FLAG)
    private val pLand = Paint(Paint.ANTI_ALIAS_FLAG)
    private val landPath = Path()
    private val rimPath = Path()
    private val auroraPath = Path()
    private val ufoPath = Path()
    private val oval = RectF()
    private val numStr = Array(100) { it.toString() }

    // Planetengeometrie
    private var pcx = 0f; private var pcy = 0f; private var pR = 0f; private var horizon = 0f
    private var builtW = -1f; private var builtH = -1f

    // Sterne, Bäume, Wolken
    private val starX = FloatArray(STARS); private val starY = FloatArray(STARS)
    private val starS = FloatArray(STARS); private val starP = FloatArray(STARS)
    private val treeX = FloatArray(TREES); private val treeS = FloatArray(TREES)
    private val cloudX = FloatArray(CLOUDS); private val cloudY = FloatArray(CLOUDS)
    private val cloudS = FloatArray(CLOUDS); private val cloudV = FloatArray(CLOUDS)

    // Städte
    private val cityX = FloatArray(CITIES)
    private val cityAlive = BooleanArray(CITIES)
    private val cityFlash = FloatArray(CITIES)
    private val bldH = FloatArray(CITIES * BLD)
    private val bldW = FloatArray(CITIES * BLD)
    private val bldWin = IntArray(CITIES * BLD)
    private var launcherX = 0f; private var launcherY = 0f
    private var aimAngle = -1.5708f

    // Meteore
    private val mOn = BooleanArray(MAX_M)
    private val mType = IntArray(MAX_M)
    private val mx = FloatArray(MAX_M); private val my = FloatArray(MAX_M)
    private val mBx = FloatArray(MAX_M)            // Basis-x (Zickzack pendelt darum)
    private val mdx = FloatArray(MAX_M); private val mdy = FloatArray(MAX_M)
    private val mv = FloatArray(MAX_M); private val mr = FloatArray(MAX_M)
    private val mTx = FloatArray(MAX_M)            // Ziel-x am Boden
    private val mHp = IntArray(MAX_M)
    private val mHitCool = FloatArray(MAX_M)
    private val mSpin = FloatArray(MAX_M)
    private val mPh = FloatArray(MAX_M)
    private val mShed = FloatArray(MAX_M)

    // Explosionen / Blasen
    private val eOn = BooleanArray(MAX_E)
    private val ex = FloatArray(MAX_E); private val ey = FloatArray(MAX_E)
    private val eT = FloatArray(MAX_E); private val eLife = FloatArray(MAX_E)
    private val eMax = FloatArray(MAX_E); private val eKind = IntArray(MAX_E)
    private val eChain = IntArray(MAX_E); private val eRoot = IntArray(MAX_E)
    private val rootKills = IntArray(ROOTS)
    private var shotCounter = 0

    // Schüsse
    private val sOn = BooleanArray(MAX_S)
    private val sx0 = FloatArray(MAX_S); private val sy0 = FloatArray(MAX_S)
    private val stx = FloatArray(MAX_S); private val sty = FloatArray(MAX_S)
    private val sT = FloatArray(MAX_S); private val sDur = FloatArray(MAX_S)
    private val sRoot = IntArray(MAX_S)

    // Ufo
    private var ufoOn = false
    private var ufoX = 0f; private var ufoY = 0f; private var ufoV = 0f
    private var ufoDropT = 0f
    private var ufoPending = false
    // Versorgungskapsel: 0 = Munition, 1 = Stadt-Reparatur
    private var podOn = false
    private var podX = 0f; private var podY = 0f; private var podV = 0f
    private var podKind = 0
    private var podPending = false

    // Spielzustand
    private var wave = 1
    private var waveTotal = 0
    private var toSpawn = 0
    private var spawnTimer = 0f
    private var waveBreak = 0f
    private var inBreak = false
    private var ammo = 0
    private var ammoMax = 0
    private var reload = 0f
    private var launcherDown = 0f
    private var bossOn = false
    private var bossIdx = -1
    private var bossHpMax = 1
    private var dying = false
    private var dyingT = 0f
    private var over = false
    private var sfxCool = 0f
    private var noAmmoCool = 0f
    private var emptyFlash = 0f
    private var bannerT = 0f
    private var bannerText = ""
    private var bannerSub = ""
    private var flashT = 0f
    private var clock = 0f
    private var waveLabel = "WAVE 1"
    private var waveKills = 0

    private val u get() = host.u

    // ---------------------------------------------------------------- Geometrie
    private fun groundY(x: Float): Float {
        val dx = x - pcx
        return pcy - sqrt(max(0f, pR * pR - dx * dx))
    }

    private fun isLand(x: Float): Boolean {
        val f = x / host.w
        return (f in 0.03f..0.37f) || (f in 0.44f..0.56f) || (f in 0.63f..0.97f)
    }

    private fun buildScene() {
        val w = host.w; val h = host.h
        builtW = w; builtH = h
        horizon = h * 0.80f
        pR = w * 3f
        pcx = w * 0.5f
        pcy = horizon + pR

        pSky.shader = LinearGradient(0f, 0f, 0f, horizon,
            intArrayOf(0xFF02060F.toInt(), 0xFF061A2E.toInt(), 0xFF0E4A58.toInt()),
            floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        val outer = pR + u * 0.2f
        val inner = (pR - u * 0.01f) / outer
        pAtmo.shader = RadialGradient(pcx, pcy, outer,
            intArrayOf(0x9944FFD0.toInt(), 0x9944FFD0.toInt(), 0x3329B6FF, 0x0029B6FF),
            floatArrayOf(0f, inner, inner + (1f - inner) * 0.35f, 1f), Shader.TileMode.CLAMP)
        pOcean.shader = LinearGradient(0f, horizon - u * 0.1f, 0f, h,
            intArrayOf(0xFF2A8FD8.toInt(), 0xFF0F4E8C.toInt(), 0xFF082A52.toInt()),
            floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
        pLand.shader = LinearGradient(0f, horizon - u * 0.06f, 0f, h,
            intArrayOf(0xFF7EE070.toInt(), 0xFF3FA84C.toInt(), 0xFF1F5E33.toInt()),
            floatArrayOf(0f, 0.4f, 1f), Shader.TileMode.CLAMP)

        landPath.reset(); rimPath.reset()
        addLand(0.03f, 0.37f, 1.3f)
        addLand(0.44f, 0.56f, 2.1f)
        addLand(0.63f, 0.97f, 3.7f)

        val r = host.rnd
        for (i in 0 until STARS) {
            starX[i] = r.nextFloat() * w
            starY[i] = r.nextFloat() * horizon * 0.95f
            starS[i] = u * (0.0015f + r.nextFloat() * 0.0035f)
            starP[i] = r.nextFloat() * 6.28f
        }
        var t = 0
        while (t < TREES) {
            val x = r.nextFloat() * w
            if (isLand(x) && !nearCity(x, u * 0.07f) && abs(x - w * 0.5f) > u * 0.06f) {
                treeX[t] = x; treeS[t] = u * (0.010f + r.nextFloat() * 0.010f); t++
            }
        }
        for (i in 0 until CLOUDS) {
            cloudX[i] = r.nextFloat() * w
            cloudY[i] = horizon - u * (0.06f + r.nextFloat() * 0.14f)
            cloudS[i] = u * (0.03f + r.nextFloat() * 0.03f)
            cloudV[i] = u * (0.008f + r.nextFloat() * 0.015f)
        }
    }

    private fun addLand(f0: Float, f1: Float, ph: Float) {
        val w = host.w
        val x0 = f0 * w; val x1 = f1 * w
        val step = u * 0.02f
        landPath.moveTo(x0, host.h)
        var x = x0
        var first = true
        while (x <= x1 + 0.5f) {
            val edge = min(1f, min(x - x0, x1 - x) / (u * 0.06f))
            val bump = u * (0.008f + 0.006f * sin(x / u * 9f + ph) + 0.004f * sin(x / u * 23f + ph * 2f)) * edge
            val y = groundY(x) - bump + (1f - edge) * u * 0.012f
            landPath.lineTo(x, y)
            if (first) { rimPath.moveTo(x, y); first = false } else rimPath.lineTo(x, y)
            x += step
        }
        landPath.lineTo(x1, host.h)
        landPath.close()
    }

    private fun nearCity(x: Float, d: Float): Boolean {
        for (i in 0 until CITIES) if (abs(cityX[i] - x) < d) return true
        return false
    }

    private fun surfaceY(x: Float): Float = groundY(x) - (if (isLand(x)) u * 0.01f else 0f)

    // ---------------------------------------------------------------- Runde
    override fun reset() {
        val w = host.w
        val fx = floatArrayOf(0.08f, 0.19f, 0.30f, 0.70f, 0.81f, 0.92f)
        for (i in 0 until CITIES) {
            cityX[i] = fx[i] * w; cityAlive[i] = true; cityFlash[i] = 0f
        }
        launcherX = w * 0.5f
        if (builtW != host.w || builtH != host.h) buildScene()
        launcherY = groundY(launcherX) - u * 0.012f
        val r = host.rnd
        for (i in 0 until CITIES * BLD) {
            bldH[i] = u * (0.028f + r.nextFloat() * 0.05f)
            bldW[i] = u * (0.016f + r.nextFloat() * 0.01f)
            bldWin[i] = r.nextInt()
        }
        mOn.fill(false); eOn.fill(false); sOn.fill(false); rootKills.fill(0)
        ufoOn = false; podOn = false; bossOn = false; bossIdx = -1
        wave = 1; dying = false; dyingT = 0f; over = false
        sfxCool = 0f; noAmmoCool = 0f; flashT = 0f; clock = 0f; emptyFlash = 0f
        reload = 0f; launcherDown = 0f; shotCounter = 0
        aimAngle = -1.5708f
        startWave(1.6f)
    }

    private fun isBossWave() = wave % 5 == 0

    private fun startWave(delay: Float) {
        inBreak = false
        waveKills = 0
        toSpawn = if (isBossWave()) 3 + 2 * wave else 5 + 3 * wave
        waveTotal = toSpawn
        ammoMax = min(30, 10 + 2 * wave)
        ammo = ammoMax
        spawnTimer = delay
        waveBreak = 0f
        ufoPending = wave >= 3
        podPending = wave >= 2 && host.rnd.nextFloat() < 0.75f
        waveLabel = "WAVE $wave"
        bannerText = if (isBossWave()) "WAVE $wave · GIANT ROCK" else "WAVE $wave"
        bannerSub = if (wave == 1) "$ammoMax CAPSULES PER WAVE – AIM WELL" else "$ammoMax CAPSULES"
        bannerT = 2.2f
        if (isBossWave()) spawnBoss()
    }

    private fun waveSpeed(): Float = u * min(0.60f, 0.14f + 0.034f * (wave - 1))
    private fun spawnInterval(): Float = max(0.30f, 1.0f - 0.08f * (wave - 1))

    private fun freeM(): Int { for (i in 0 until MAX_M) if (!mOn[i]) return i; return -1 }
    private fun freeE(): Int { for (i in 0 until MAX_E) if (!eOn[i]) return i; return -1 }

    private fun aliveCount(): Int { var a = 0; for (i in 0 until CITIES) if (cityAlive[i]) a++; return a }

    private fun pickTarget(): Float {
        val r = host.rnd
        if (wave >= 2 && r.nextFloat() < 0.08f) return launcherX + (r.nextFloat() - 0.5f) * u * 0.03f
        if (r.nextFloat() < 0.74f) {
            val alive = aliveCount()
            if (alive > 0) {
                var k = r.nextInt(alive)
                for (i in 0 until CITIES) if (cityAlive[i]) { if (k == 0) return cityX[i] + (r.nextFloat() - 0.5f) * u * 0.05f; k-- }
            }
        }
        return host.w * (0.03f + r.nextFloat() * 0.94f)
    }

    private fun rollType(): Int {
        val r = host.rnd.nextFloat()
        val w = wave
        var acc = 0f
        if (w >= 2) { acc += min(0.22f, 0.08f + 0.02f * w); if (r < acc) return T_FAST }
        if (w >= 3) { acc += min(0.22f, 0.08f + 0.02f * w); if (r < acc) return T_SPLIT }
        if (w >= 4) { acc += min(0.20f, 0.04f + 0.02f * w); if (r < acc) return T_ARMOR }
        if (w >= 5) { acc += min(0.18f, 0.02f + 0.02f * w); if (r < acc) return T_ZIG }
        return T_ROCK
    }

    private fun spawnMeteor(x: Float, y: Float, type: Int, speedMul: Float, tx0: Float = -1f): Int {
        val i = freeM(); if (i < 0) return -1
        val r = host.rnd
        val tx = if (tx0 >= 0f) tx0 else pickTarget()
        val ty = groundY(tx)
        val dx = tx - x; val dy = ty - y
        val len = sqrt(dx * dx + dy * dy).coerceAtLeast(1f)
        mOn[i] = true; mType[i] = type
        mx[i] = x; my[i] = y; mBx[i] = x; mTx[i] = tx
        mdx[i] = dx / len; mdy[i] = dy / len
        var sp = waveSpeed() * speedMul * (0.85f + r.nextFloat() * 0.3f)
        var rad = u * (0.010f + r.nextFloat() * 0.008f)
        mHp[i] = 1
        when (type) {
            T_FAST -> { sp *= 1.65f; rad = u * 0.009f }
            T_ARMOR -> { sp *= 0.72f; rad = u * 0.019f; mHp[i] = 2 }
            T_ZIG -> { sp *= 0.85f; rad = u * 0.013f }
            T_SPLIT -> rad = u * 0.015f
        }
        mv[i] = sp; mr[i] = rad
        mHitCool[i] = 0f
        mSpin[i] = r.nextFloat() * 6.28f
        mPh[i] = r.nextFloat() * 6.28f
        mShed[i] = 0f
        return i
    }

    private fun spawnBoss() {
        // Ziel: die lebende Stadt, die der Mitte am nächsten ist
        var best = -1; var bd = 1e9f
        for (c in 0 until CITIES) if (cityAlive[c]) { val d = abs(cityX[c] - launcherX); if (d < bd) { bd = d; best = c } }
        val tx = if (best >= 0) cityX[best] else launcherX
        val sx = (tx + (host.rnd.nextFloat() - 0.5f) * u * 0.6f).coerceIn(host.w * 0.15f, host.w * 0.85f)
        val i = spawnMeteor(sx, -u * 0.04f, T_ROCK, 1f, tx)
        if (i < 0) return
        mType[i] = T_BOSS
        mv[i] = u * (0.045f + 0.003f * wave)
        mr[i] = u * 0.055f
        bossHpMax = 5 + wave / 5
        mHp[i] = bossHpMax
        mShed[i] = 2.5f
        bossOn = true; bossIdx = i
        host.sfx(4)
    }

    private fun addExplosion(x: Float, y: Float, kind: Int, maxR: Float, life: Float, chain: Int, root: Int) {
        val i = freeE(); if (i < 0) return
        eOn[i] = true; ex[i] = x; ey[i] = y; eT[i] = 0f; eLife[i] = life; eMax[i] = maxR
        eKind[i] = kind; eChain[i] = chain; eRoot[i] = root
    }

    private fun radiusOf(i: Int): Float {
        val p = eT[i] / eLife[i]
        val f = when {
            p < 0.3f -> { val q = p / 0.3f; 1f - (1f - q) * (1f - q) }
            p < 0.65f -> 1f
            else -> 1f - (p - 0.65f) / 0.35f
        }
        return eMax[i] * f.coerceIn(0f, 1f)
    }

    /** Index einer aktiven Blase/Feuerkugel, die den Kreis (x,y,r) berührt, sonst -1. */
    private fun blastAt(x: Float, y: Float, r: Float): Int {
        for (e in 0 until MAX_E) if (eOn[e] && eKind[e] != K_GROUND) {
            val rr = radiusOf(e) + r
            val dx = x - ex[e]; val dy = y - ey[e]
            if (dx * dx + dy * dy < rr * rr) return e
        }
        return -1
    }

    // ---------------------------------------------------------------- Update
    override fun update(dt: Float) {
        if (over) return
        clock += dt
        if (sfxCool > 0f) sfxCool -= dt
        if (noAmmoCool > 0f) noAmmoCool -= dt
        if (emptyFlash > 0f) emptyFlash -= dt
        if (bannerT > 0f) bannerT -= dt
        if (flashT > 0f) flashT -= dt
        if (reload > 0f) reload -= dt
        if (launcherDown > 0f) launcherDown -= dt
        for (i in 0 until CITIES) if (cityFlash[i] > 0f) cityFlash[i] -= dt
        for (i in 0 until CLOUDS) {
            cloudX[i] += cloudV[i] * dt
            if (cloudX[i] > host.w + u * 0.1f) cloudX[i] = -u * 0.1f
        }

        // Wellensteuerung
        if (!dying) {
            if (toSpawn > 0) {
                spawnTimer -= dt
                if (spawnTimer <= 0f) {
                    spawnTimer = spawnInterval() * (0.7f + host.rnd.nextFloat() * 0.6f)
                    val salvo = if (wave >= 3 && host.rnd.nextFloat() < 0.3f + 0.02f * wave) 2 else 1
                    for (k in 0 until salvo) if (toSpawn > 0) {
                        spawnMeteor(host.w * (0.02f + host.rnd.nextFloat() * 0.96f), host.h * 0.02f, rollType(), 1f)
                        toSpawn--
                    }
                    val prog = 1f - toSpawn.toFloat() / waveTotal
                    if (ufoPending && prog >= 0.35f) { ufoPending = false; spawnUfo() }
                    if (podPending && prog >= 0.55f) { podPending = false; spawnPod() }
                }
            } else if (!inBreak) {
                var any = ufoOn
                if (!any) for (i in 0 until MAX_M) if (mOn[i]) { any = true; break }
                if (!any) endWave()
            } else {
                waveBreak -= dt
                if (waveBreak <= 0f) { wave++; startWave(0.6f) }
            }
        }

        // Schüsse
        for (s in 0 until MAX_S) if (sOn[s]) {
            sT[s] += dt
            if (sT[s] >= sDur[s]) {
                sOn[s] = false
                rootKills[sRoot[s] % ROOTS] = 0
                addExplosion(stx[s], sty[s], K_SHIELD, u * 0.095f, 1.0f, 0, sRoot[s])
                if (sfxCool <= 0f) { host.sfx(1); sfxCool = 0.04f }
            }
        }

        // Explosionen
        for (e in 0 until MAX_E) if (eOn[e]) {
            eT[e] += dt
            if (eT[e] >= eLife[e]) eOn[e] = false
        }

        updateUfo(dt)
        updatePod(dt)

        // Meteore
        val splitY = host.h * 0.42f
        for (i in 0 until MAX_M) if (mOn[i]) {
            if (mHitCool[i] > 0f) mHitCool[i] -= dt
            val t = mType[i]
            mBx[i] += mdx[i] * mv[i] * dt
            my[i] += mdy[i] * mv[i] * dt
            mSpin[i] += dt * (if (t == T_BOSS) 0.8f else 4f)
            if (t == T_ZIG) {
                mPh[i] += dt * 3.2f
                mx[i] = mBx[i] + sin(mPh[i]) * u * 0.09f * zigEnv(mBx[i], my[i])
            } else mx[i] = mBx[i]

            // Treffer durch Blasen / Feuerbälle
            val hit = if (mHitCool[i] > 0f) -1 else blastAt(mx[i], my[i], mr[i])
            if (hit >= 0) {
                mHp[i]--
                if (mHp[i] <= 0) { destroyMeteor(i, eChain[hit] + 1, eRoot[hit]); continue }
                mHitCool[i] = HIT_COOL
                host.burst(mx[i], my[i], 0xFFB8C4D0.toInt(), 10)
                if (t == T_BOSS) {
                    host.addScore(20)
                    host.popup(mx[i], my[i] - mr[i] - u * 0.02f, numStr[mHp[i].coerceIn(0, 99)], theme.accent2)
                    host.shake(0.25f)
                } else host.popup(mx[i], my[i] - u * 0.03f, "CRACK", 0xFFB8C4D0.toInt())
                if (sfxCool <= 0f) { host.sfx(5); sfxCool = 0.05f }
            }
            // Aufspaltung
            if (t == T_SPLIT && my[i] > splitY && host.rnd.nextFloat() < dt * 1.6f) {
                mType[i] = T_ROCK
                spawnMeteor(mx[i], my[i], T_ROCK, 1.1f)
                if (wave >= 6) spawnMeteor(mx[i], my[i], T_ROCK, 1.15f)
                host.burst(mx[i], my[i], 0xFFD05AFF.toInt(), 10)
            }
            // Boss wirft kleine Brocken ab
            if (t == T_BOSS && my[i] < host.h * 0.6f) {
                mShed[i] -= dt
                if (mShed[i] <= 0f) {
                    mShed[i] = max(1.3f, 3f - 0.12f * wave)
                    spawnMeteor(mx[i], my[i] + mr[i] * 0.6f, T_ROCK, 1.1f)
                    host.burst(mx[i], my[i] + mr[i] * 0.6f, theme.accent2, 8)
                }
            }
            // Einschlag
            if (my[i] + (if (t == T_BOSS) mr[i] * 0.6f else 0f) >= groundY(mx[i])) { impact(i); continue }
        }

        if (dying) {
            dyingT -= dt
            if (dyingT <= 0f) { over = true; host.gameOver() }
        }
    }

    private fun spawnUfo() {
        ufoOn = true
        val fromLeft = host.rnd.nextBoolean()
        ufoX = if (fromLeft) -u * 0.08f else host.w + u * 0.08f
        ufoY = host.h * (0.20f + host.rnd.nextFloat() * 0.06f)
        val sp = u * (0.22f + 0.012f * wave)
        ufoV = if (fromLeft) sp else -sp
        ufoDropT = 1.0f
    }

    private fun updateUfo(dt: Float) {
        if (!ufoOn) return
        ufoX += ufoV * dt
        if ((ufoV > 0f && ufoX > host.w + u * 0.1f) || (ufoV < 0f && ufoX < -u * 0.1f)) { ufoOn = false; return }
        ufoDropT -= dt
        if (ufoDropT <= 0f && !dying && ufoX > u * 0.05f && ufoX < host.w - u * 0.05f) {
            ufoDropT = max(0.9f, 1.7f - 0.06f * wave)
            spawnMeteor(ufoX, ufoY + u * 0.02f, if (wave >= 6 && host.rnd.nextFloat() < 0.3f) T_FAST else T_ROCK, 1f)
        }
        val e = blastAt(ufoX, ufoY, u * 0.04f)
        if (e >= 0) {
            ufoOn = false
            val pts = 150 * (eChain[e] + 1)
            host.addScore(pts)
            ammo = min(99, ammo + 3)
            host.popup(ufoX, ufoY - u * 0.05f, "UFO +$pts", theme.accent)
            host.popup(ufoX, ufoY - u * 0.10f, "+3 CAPSULES", theme.text)
            host.burst(ufoX, ufoY, 0xFFB7FF5C.toInt(), 30)
            host.burst(ufoX, ufoY, 0xFFFFFFFF.toInt(), 12)
            addExplosion(ufoX, ufoY, K_FIRE, u * 0.09f, 0.8f, eChain[e] + 1, eRoot[e])
            host.shake(0.35f); host.sfx(7)
        }
    }

    private fun spawnPod() {
        podOn = true
        val fromLeft = host.rnd.nextBoolean()
        podX = if (fromLeft) -u * 0.04f else host.w + u * 0.04f
        podY = host.h * (0.30f + host.rnd.nextFloat() * 0.1f)
        val sp = u * 0.13f
        podV = if (fromLeft) sp else -sp
        podKind = if (aliveCount() <= 3 && host.rnd.nextFloat() < 0.6f) 1 else 0
    }

    private fun updatePod(dt: Float) {
        if (!podOn) return
        podX += podV * dt
        if ((podV > 0f && podX > host.w + u * 0.06f) || (podV < 0f && podX < -u * 0.06f)) { podOn = false; return }
        val y = podY + sin(clock * 2.5f) * u * 0.015f
        if (blastAt(podX, y, u * 0.025f) >= 0) {
            podOn = false
            host.burst(podX, y, theme.accent, 26)
            host.sfx(7)
            if (podKind == 1) {
                var best = -1; var bd = 1e9f
                for (c in 0 until CITIES) if (!cityAlive[c]) { val d = abs(cityX[c] - podX); if (d < bd) { bd = d; best = c } }
                if (best >= 0) {
                    cityAlive[best] = true; cityFlash[best] = 0.8f
                    host.burst(cityX[best], groundY(cityX[best]) - u * 0.03f, theme.accent, 24)
                    host.popup(cityX[best], groundY(cityX[best]) - u * 0.15f, "CITY REBUILT", theme.accent)
                    return
                }
            }
            ammo = min(99, ammo + 5)
            host.addScore(50)
            host.popup(podX, y - u * 0.04f, "+5 CAPSULES", theme.accent)
        }
    }

    private fun zigEnv(bx: Float, y: Float): Float =
        min(1f, (y - host.h * 0.02f) / (u * 0.15f)).coerceAtLeast(0f) * min(1f, (groundY(bx) - y) / (u * 0.15f)).coerceAtLeast(0f)

    private fun baseValue(t: Int): Int = when (t) {
        T_FAST -> 35; T_SPLIT -> 30; T_ARMOR -> 50; T_ZIG -> 40; T_BOSS -> 500; else -> 25
    }

    private fun destroyMeteor(i: Int, chain: Int, root: Int) {
        mOn[i] = false
        val t = mType[i]
        val pts = baseValue(t) * chain
        host.addScore(pts)
        val rk = root % ROOTS
        rootKills[rk]++
        waveKills++
        if (t == T_BOSS) {
            bossOn = false; bossIdx = -1
            host.burst(mx[i], my[i], theme.accent2, 40)
            host.burst(mx[i], my[i], 0xFFFFE6A0.toInt(), 30)
            addExplosion(mx[i], my[i], K_FIRE, u * 0.17f, 1.1f, chain, root)
            host.popup(mx[i], my[i] - u * 0.06f, "GIANT ROCK +$pts", theme.accent)
            host.shake(0.8f); host.sfx(4); flashT = 0.2f
            return
        }
        host.burst(mx[i], my[i], if (t == T_SPLIT) 0xFFD05AFF.toInt() else theme.accent2, 14)
        addExplosion(mx[i], my[i], K_FIRE, u * (0.05f + min(0.03f, 0.008f * chain)), 0.75f, chain, root)
        if (chain >= 2) {
            host.popup(mx[i], my[i] - u * 0.03f, "+$pts  x$chain", theme.accent)
            if (sfxCool <= 0f) { host.sfx(7); sfxCool = 0.05f }
        } else {
            host.popup(mx[i], my[i] - u * 0.03f, "+$pts", theme.text)
            if (sfxCool <= 0f) { host.sfx(2); sfxCool = 0.05f }
        }
        // Mehrfachtreffer mit einer einzigen Kapsel
        val n = rootKills[rk]
        if (n >= 3) {
            val bonus = 40 * (n - 2) * (n - 2)
            host.addScore(bonus)
            val label = when (n) { 3 -> "TRIPLE"; 4 -> "QUAD"; else -> "MEGA x$n" }
            host.popup(mx[i], my[i] - u * 0.08f, "$label +$bonus", theme.accent)
        }
    }

    private fun destroyCity(c: Int, y: Float) {
        cityAlive[c] = false
        cityFlash[c] = 0.6f
        addExplosion(cityX[c], y, K_GROUND, u * 0.11f, 0.9f, 0, 0)
        host.burst(cityX[c], y - u * 0.03f, 0xFFFFD27A.toInt(), 34)
        host.burst(cityX[c], y - u * 0.03f, theme.accent2, 20)
    }

    private fun impact(i: Int) {
        mOn[i] = false
        val x = mx[i]; val y = groundY(x)
        val boss = mType[i] == T_BOSS
        if (boss) { bossOn = false; bossIdx = -1 }
        val reach = if (boss) u * 0.30f else u * 0.065f
        var hits = 0
        for (c in 0 until CITIES) if (cityAlive[c] && abs(cityX[c] - x) < reach) {
            destroyCity(c, y); hits++
            if (!boss) break
        }
        if (abs(x - launcherX) < (if (boss) reach else u * 0.05f)) {
            launcherDown = 2.5f
            val lost = (ammo + 1) / 2
            ammo -= lost
            host.burst(launcherX, launcherY - u * 0.03f, 0xFFFFD27A.toInt(), 24)
            host.popup(launcherX, launcherY - u * 0.12f, "TOWER HIT  -$lost", theme.accent2)
            hits++
        }
        if (boss) addExplosion(x, y, K_GROUND, u * 0.25f, 1.2f, 0, 0)
        if (hits > 0) {
            host.shake(if (boss) 1f else 0.7f); host.sfx(3); flashT = 0.25f
            if (aliveCount() == 0 && !dying) {
                dying = true; dyingT = 1.6f
                toSpawn = 0
                host.sfx(6)
                bannerText = "PLANET LOST"; bannerSub = "WAVE $wave"; bannerT = 3f
            }
        } else {
            addExplosion(x, y, K_GROUND, u * 0.05f, 0.6f, 0, 0)
            host.burst(x, y, 0xFFB98A5A.toInt(), 10)
            host.shake(0.2f)
            if (sfxCool <= 0f) { host.sfx(1); sfxCool = 0.05f }
        }
    }

    private fun endWave() {
        inBreak = true
        waveBreak = 2.6f
        sOn.fill(false)
        var alive = 0
        val bonus = 50 + 10 * wave
        for (c in 0 until CITIES) if (cityAlive[c]) {
            alive++
            host.addScore(bonus)
            host.popup(cityX[c], groundY(cityX[c]) - u * 0.1f, "+$bonus", theme.accent)
        }
        val per = 10 + 2 * wave
        val ammoBonus = if (waveKills > 0) ammo * per else 0
        if (ammoBonus > 0) {
            host.addScore(ammoBonus)
            host.popup(launcherX, launcherY - u * 0.14f, "$ammo LEFT +$ammoBonus", theme.accent)
        }
        ammo = 0
        host.sfx(4)
        bannerText = "WAVE $wave CLEAR"
        bannerSub = "$alive CITIES SAFE"
        bannerT = 2.4f
        // Alle drei Wellen wird eine zerstörte Stadt wieder aufgebaut
        if (wave % 3 == 0 && alive < CITIES) {
            for (c in 0 until CITIES) if (!cityAlive[c]) {
                cityAlive[c] = true; cityFlash[c] = 0.8f
                host.burst(cityX[c], groundY(cityX[c]) - u * 0.03f, theme.accent, 24)
                host.popup(cityX[c], groundY(cityX[c]) - u * 0.15f, "NEW CITY", theme.accent)
                bannerSub = "A CITY IS REBUILT"
                break
            }
        }
    }

    // ---------------------------------------------------------------- Eingabe
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (over || dying || inBreak) return
        if (ammo <= 0 || launcherDown > 0f) {
            emptyFlash = 0.6f
            if (noAmmoCool <= 0f) { host.sfx(5); noAmmoCool = 0.3f }
            return
        }
        if (reload > 0f) return
        var s = -1
        for (k in 0 until MAX_S) if (!sOn[k]) { s = k; break }
        if (s < 0) return
        ammo--
        reload = RELOAD
        val tx = x.coerceIn(u * 0.02f, host.w - u * 0.02f)
        val ty = min(y, groundY(tx) - u * 0.04f).coerceAtLeast(u * 0.03f)
        val sx = launcherX; val sy = launcherY - u * 0.05f
        val dx = tx - sx; val dy = ty - sy
        val dist = sqrt(dx * dx + dy * dy)
        shotCounter++
        sOn[s] = true; sx0[s] = sx; sy0[s] = sy; stx[s] = tx; sty[s] = ty; sRoot[s] = shotCounter
        sT[s] = 0f; sDur[s] = 0.08f + dist / (u * 5.5f)
        aimAngle = atan2(dy, dx)
        host.sfx(0)
        if (ammo == 0) host.popup(launcherX, launcherY - u * 0.12f, "EMPTY", theme.accent2)
    }

    override fun intensity(): Float = ((wave - 1) / 10f + (if (toSpawn > 0) 0.05f else 0f) + (if (bossOn) 0.1f else 0f)).coerceIn(0f, 1f)

    // ---------------------------------------------------------------- Zeichnen
    override fun render(c: Canvas) {
        if (builtW != host.w || builtH != host.h) buildScene()
        val w = host.w; val h = host.h
        c.drawRect(0f, 0f, w, h, pSky)

        // Sterne
        pFill.shader = null
        for (i in 0 until STARS) {
            val tw = 0.55f + 0.45f * sin(clock * 2.2f + starP[i])
            pFill.color = argb((200 * tw).toInt(), 0xE8, 0xFF, 0xF4)
            c.drawCircle(starX[i], starY[i], starS[i], pFill)
        }

        // Mond
        val moX = w * 0.12f; val moY = h * 0.26f; val moR = u * 0.055f
        pFill.color = 0x22D8F0FF
        c.drawCircle(moX, moY, moR * 1.6f, pFill)
        pFill.color = 0xFFCFDCE6.toInt()
        c.drawCircle(moX, moY, moR, pFill)
        pFill.color = 0xFFA9BCC9.toInt()
        c.drawCircle(moX - moR * 0.35f, moY - moR * 0.2f, moR * 0.22f, pFill)
        c.drawCircle(moX + moR * 0.3f, moY + moR * 0.35f, moR * 0.15f, pFill)
        c.drawCircle(moX + moR * 0.4f, moY - moR * 0.4f, moR * 0.1f, pFill)

        drawAurora(c)

        // Atmosphäre + Planet
        c.drawCircle(pcx, pcy, pR + u * 0.2f, pAtmo)
        c.drawCircle(pcx, pcy, pR, pOcean)
        pStroke.shader = null
        pStroke.strokeWidth = u * 0.003f
        pStroke.color = 0x66BFF4FF
        for (k in 0 until 14) {
            val x = ((k * 0.073f + clock * 0.01f * ((k % 3) + 1)) % 1f) * w
            if (isLand(x)) continue
            val y = groundY(x) + u * (0.03f + (k % 5) * 0.025f)
            val l = u * (0.015f + 0.01f * sin(clock * 2f + k))
            c.drawLine(x - l, y, x + l, y, pStroke)
        }
        c.drawPath(landPath, pLand)
        pStroke.strokeWidth = u * 0.004f
        pStroke.color = 0xAAB8FF9A.toInt()
        c.drawPath(rimPath, pStroke)
        pStroke.strokeWidth = u * 0.006f
        pStroke.color = 0x6680FFE0
        oval.set(pcx - pR - u * 0.008f, pcy - pR - u * 0.008f, pcx + pR + u * 0.008f, pcy + pR + u * 0.008f)
        c.drawArc(oval, 260f, 20f, false, pStroke)

        // Bäume
        for (i in 0 until TREES) {
            val x = treeX[i]; val y = groundY(x) - u * 0.008f; val s = treeS[i]
            pFill.color = 0xFF6B4A2B.toInt()
            c.drawRect(x - s * 0.15f, y - s * 0.6f, x + s * 0.15f, y + s * 0.2f, pFill)
            pFill.color = if (i % 3 == 0) 0xFF1E7A3C.toInt() else 0xFF2E9A4A.toInt()
            c.drawCircle(x, y - s * 1.0f, s * 0.75f, pFill)
            pFill.color = 0x5599FF99
            c.drawCircle(x - s * 0.2f, y - s * 1.2f, s * 0.3f, pFill)
        }

        drawCities(c)
        drawLauncher(c)
        drawAmmo(c)

        // Wolken
        for (i in 0 until CLOUDS) {
            val x = cloudX[i]; val y = cloudY[i]; val s = cloudS[i]
            pFill.color = 0x44FFFFFF
            oval.set(x - s * 1.4f, y - s * 0.35f, x + s * 1.4f, y + s * 0.35f); c.drawOval(oval, pFill)
            oval.set(x - s * 0.7f, y - s * 0.6f, x + s * 0.5f, y + s * 0.2f); c.drawOval(oval, pFill)
            oval.set(x - s * 0.1f, y - s * 0.5f, x + s * 0.9f, y + s * 0.25f); c.drawOval(oval, pFill)
        }

        drawPod(c)
        drawUfo(c)
        drawShots(c)
        drawMeteors(c)
        drawExplosions(c)

        if (flashT > 0f) {
            pFill.color = argb((flashT / 0.25f * 70).toInt().coerceIn(0, 255), 0xFF, 0x9A, 0x50)
            c.drawRect(0f, 0f, w, h, pFill)
        }

        drawHud(c)
        drawBanner(c)
    }

    private fun argb(a: Int, r: Int, g: Int, b: Int): Int =
        (a.coerceIn(0, 255) shl 24) or (r shl 16) or (g shl 8) or b

    private fun drawAurora(c: Canvas) {
        val w = host.w
        pStroke.shader = null
        for (band in 0 until 3) {
            auroraPath.reset()
            val baseY = host.h * (0.30f + band * 0.07f)
            val amp = u * (0.03f + band * 0.01f)
            var x = 0f
            val step = w / 40f
            var first = true
            while (x <= w + step) {
                val y = baseY + amp * sin(x / u * 2.1f + clock * (0.4f + band * 0.15f) + band * 1.7f) +
                        amp * 0.5f * sin(x / u * 5.3f - clock * 0.7f)
                if (first) { auroraPath.moveTo(x, y); first = false } else auroraPath.lineTo(x, y)
                x += step
            }
            val pulse = 0.6f + 0.4f * sin(clock * 0.8f + band * 2f)
            pStroke.strokeWidth = u * (0.035f - band * 0.007f)
            pStroke.color = if (band == 1) argb((26 * pulse).toInt(), 0xC0, 0x6C, 0xFF)
                            else argb((34 * pulse).toInt(), 0x5C, 0xFF, 0xB0)
            c.drawPath(auroraPath, pStroke)
            pStroke.strokeWidth = u * 0.004f
            pStroke.color = argb((60 * pulse).toInt(), 0xB0, 0xFF, 0xDA)
            c.drawPath(auroraPath, pStroke)
        }
    }

    private fun drawCities(c: Canvas) {
        for (ci in 0 until CITIES) {
            val cx = cityX[ci]
            val gy = groundY(cx) - u * 0.006f
            if (cityAlive[ci]) {
                // kleine Schutzkuppel-Aura
                pFill.color = 0x1A5CFFB0
                c.drawCircle(cx, gy, u * 0.07f, pFill)
                var x = cx - u * 0.05f
                for (b in 0 until BLD) {
                    val k = ci * BLD + b
                    val bw = bldW[k]; val bh = bldH[k]
                    pFill.color = if (b % 2 == 0) 0xFF2B4D63.toInt() else 0xFF3A6680.toInt()
                    c.drawRect(x, gy - bh, x + bw, gy + u * 0.01f, pFill)
                    pFill.color = 0xFF5D8FA8.toInt()
                    c.drawRect(x, gy - bh, x + bw, gy - bh + u * 0.004f, pFill)
                    // Fenster
                    val bits = bldWin[k]
                    var row = 0
                    var wy = gy - bh + u * 0.009f
                    while (wy < gy - u * 0.006f && row < 8) {
                        for (col in 0 until 2) {
                            val bit = (bits shr ((row * 2 + col) and 31)) and 1
                            if (bit == 1) {
                                val flick = if (((row + col + ci) % 7 == 0) && sin(clock * 3f + k) > 0.6f) 0x66 else 0xFF
                                pFill.color = (flick shl 24) or 0xFFE07A
                                val wx = x + bw * (0.18f + col * 0.45f)
                                c.drawRect(wx, wy, wx + bw * 0.25f, wy + u * 0.005f, pFill)
                            }
                        }
                        wy += u * 0.01f; row++
                    }
                    x += bw + u * 0.003f
                }
                // Antennenlicht
                val blink = sin(clock * 4f + ci) > 0f
                if (blink) {
                    pFill.color = 0xFFFF5050.toInt()
                    c.drawCircle(cx - u * 0.05f + bldW[ci * BLD] * 0.5f, gy - bldH[ci * BLD] - u * 0.004f, u * 0.003f, pFill)
                }
                if (cityFlash[ci] > 0f) {
                    pFill.color = argb((cityFlash[ci] * 200).toInt(), 0x5C, 0xFF, 0xB0)
                    c.drawCircle(cx, gy - u * 0.03f, u * 0.08f * (1.4f - cityFlash[ci]), pFill)
                }
            } else {
                // Trümmer + Rauch
                pFill.color = 0xFF3B2F2A.toInt()
                oval.set(cx - u * 0.06f, gy - u * 0.015f, cx + u * 0.06f, gy + u * 0.012f)
                c.drawOval(oval, pFill)
                pFill.color = 0xFF54443A.toInt()
                c.drawRect(cx - u * 0.03f, gy - u * 0.02f, cx - u * 0.018f, gy, pFill)
                c.drawRect(cx + u * 0.01f, gy - u * 0.014f, cx + u * 0.024f, gy, pFill)
                for (p in 0 until 3) {
                    val ph = (clock * 0.35f + p / 3f) % 1f
                    pFill.color = argb(((1f - ph) * 90).toInt(), 0x80, 0x80, 0x88)
                    c.drawCircle(cx + u * 0.01f * sin(ph * 6f + p), gy - u * 0.02f - ph * u * 0.09f, u * (0.012f + ph * 0.02f), pFill)
                }
                val ember = 0.5f + 0.5f * sin(clock * 6f + ci)
                pFill.color = argb((120 * ember).toInt(), 0xFF, 0x7A, 0x2A)
                c.drawCircle(cx, gy - u * 0.006f, u * 0.008f, pFill)
            }
        }
    }

    private fun drawLauncher(c: Canvas) {
        val x = launcherX; val y = launcherY
        val down = launcherDown > 0f
        pFill.color = 0xFF27455A.toInt()
        oval.set(x - u * 0.045f, y - u * 0.035f, x + u * 0.045f, y + u * 0.035f)
        c.drawArc(oval, 180f, 180f, true, pFill)
        pFill.color = 0xFF3D6B85.toInt()
        c.drawRect(x - u * 0.05f, y - u * 0.004f, x + u * 0.05f, y + u * 0.01f, pFill)
        c.save()
        c.translate(x, y - u * 0.03f)
        c.rotate(Math.toDegrees(aimAngle.toDouble()).toFloat() + 90f)
        pFill.color = if (down) 0xFF5A6A72.toInt() else 0xFF9FD8E8.toInt()
        c.drawRect(-u * 0.006f, -u * 0.035f, u * 0.006f, 0f, pFill)
        val ready = !down && reload <= 0f && ammo > 0 && !inBreak
        pFill.color = if (ready) theme.accent else if (down || ammo <= 0) 0xFFFF5040.toInt() else 0x885CFFB0.toInt()
        c.drawCircle(0f, -u * 0.036f, u * (if (ready) 0.009f else 0.006f), pFill)
        c.restore()
        if (down) {
            for (p in 0 until 3) {
                val ph = (clock * 0.8f + p / 3f) % 1f
                pFill.color = argb(((1f - ph) * 110).toInt(), 0x70, 0x70, 0x78)
                c.drawCircle(x + u * 0.01f * sin(ph * 6f + p), y - u * 0.04f - ph * u * 0.08f, u * (0.01f + ph * 0.018f), pFill)
            }
            if (sin(clock * 12f) > 0f) {
                pFill.color = 0xFFFFD27A.toInt()
                c.drawCircle(x - u * 0.02f, y - u * 0.02f, u * 0.004f, pFill)
                c.drawCircle(x + u * 0.025f, y - u * 0.012f, u * 0.003f, pFill)
            }
        }
    }

    /** Munitionsanzeige: Kapseln in einem Kästchen unter dem Turm. */
    private fun drawAmmo(c: Canvas) {
        val cx = launcherX
        val perRow = 15
        val gap = u * 0.019f
        val rows = if (ammoMax > perRow) 2 else 1
        val top = host.h * 0.845f
        val rowH = u * 0.042f
        val halfW = gap * perRow * 0.5f + u * 0.02f
        oval.set(cx - halfW, top, cx + halfW, top + rows * rowH + u * 0.03f)
        val warn = ammo in 1..3 || ammo <= 0 || emptyFlash > 0f
        pFill.color = if (warn && !inBreak && sin(clock * 10f) > 0f) 0xCC4A1A14.toInt() else 0xCC08202C.toInt()
        c.drawRoundRect(oval, u * 0.02f, u * 0.02f, pFill)
        pStroke.strokeWidth = u * 0.003f
        pStroke.color = if (warn && !inBreak) 0xAAFF8A3D.toInt() else 0x665CFFB0
        c.drawRoundRect(oval, u * 0.02f, u * 0.02f, pStroke)
        val shown = min(ammo, perRow * 2)
        val cap = max(ammoMax, shown).coerceAtMost(perRow * 2)
        for (k in 0 until cap) {
            val row = k / perRow; val col = k % perRow
            val px = cx - gap * (perRow - 1) * 0.5f + col * gap
            val py = top + u * 0.015f + row * rowH + rowH * 0.5f
            if (k < shown) {
                pFill.color = if (row == 0 && col == 0 && reload > 0f) 0x885CFFB0.toInt() else theme.accent
                oval.set(px - u * 0.005f, py - u * 0.014f, px + u * 0.005f, py + u * 0.012f)
                c.drawRoundRect(oval, u * 0.005f, u * 0.005f, pFill)
                pFill.color = 0xFFE8FFF4.toInt()
                c.drawCircle(px, py - u * 0.009f, u * 0.0035f, pFill)
            } else {
                pFill.color = 0x33A0C0C8
                oval.set(px - u * 0.004f, py - u * 0.012f, px + u * 0.004f, py + u * 0.01f)
                c.drawRoundRect(oval, u * 0.004f, u * 0.004f, pFill)
            }
        }
        if (ammo <= 0 && !inBreak) {
            pText.typeface = theme.font
            pText.textSize = u * 0.032f
            pText.color = 0xFFFF8A3D.toInt()
            c.drawText("EMPTY", cx, top + rows * rowH * 0.5f + u * 0.027f, pText)
        }
    }

    private fun drawPod(c: Canvas) {
        if (!podOn) return
        val x = podX; val y = podY + sin(clock * 2.5f) * u * 0.015f
        val s = u * 0.022f
        // Fallschirm-Ballon
        pFill.color = 0x335CFFB0
        c.drawCircle(x, y, s * 2.2f, pFill)
        pStroke.strokeWidth = u * 0.002f
        pStroke.color = 0x99E8FFF4.toInt()
        c.drawLine(x - s * 0.9f, y - s * 1.6f, x - s * 0.6f, y - s * 0.4f, pStroke)
        c.drawLine(x + s * 0.9f, y - s * 1.6f, x + s * 0.6f, y - s * 0.4f, pStroke)
        pFill.color = if (podKind == 1) 0xFFFF7AA8.toInt() else 0xFF5CFFB0.toInt()
        oval.set(x - s * 1.3f, y - s * 2.6f, x + s * 1.3f, y - s * 1.0f)
        c.drawArc(oval, 180f, 180f, true, pFill)
        pFill.color = 0xFFE8FFF4.toInt()
        oval.set(x - s * 0.7f, y - s * 0.6f, x + s * 0.7f, y + s * 0.7f)
        c.drawRoundRect(oval, s * 0.25f, s * 0.25f, pFill)
        pFill.color = if (podKind == 1) 0xFFFF3A6E.toInt() else 0xFF1F9A62.toInt()
        if (podKind == 1) {
            // Herz = Stadt-Reparatur
            c.drawCircle(x - s * 0.2f, y - s * 0.05f, s * 0.24f, pFill)
            c.drawCircle(x + s * 0.2f, y - s * 0.05f, s * 0.24f, pFill)
            ufoPath.reset()
            ufoPath.moveTo(x - s * 0.43f, y); ufoPath.lineTo(x + s * 0.43f, y); ufoPath.lineTo(x, y + s * 0.45f); ufoPath.close()
            c.drawPath(ufoPath, pFill)
        } else {
            c.drawRect(x - s * 0.45f, y - s * 0.1f, x + s * 0.45f, y + s * 0.2f, pFill)
            c.drawRect(x - s * 0.15f, y - s * 0.4f, x + s * 0.15f, y + s * 0.5f, pFill)
        }
    }

    private fun drawUfo(c: Canvas) {
        if (!ufoOn) return
        val x = ufoX; val y = ufoY + sin(clock * 3f) * u * 0.006f
        val s = u * 0.04f
        // Zielstrahl-Schimmer
        pFill.color = 0x22B7FF5C
        ufoPath.reset()
        ufoPath.moveTo(x - s * 0.3f, y + s * 0.2f); ufoPath.lineTo(x + s * 0.3f, y + s * 0.2f)
        ufoPath.lineTo(x + s * 0.8f, y + s * 1.6f); ufoPath.lineTo(x - s * 0.8f, y + s * 1.6f); ufoPath.close()
        c.drawPath(ufoPath, pFill)
        pFill.color = 0xFF8FA6B8.toInt()
        oval.set(x - s, y - s * 0.22f, x + s, y + s * 0.28f); c.drawOval(oval, pFill)
        pFill.color = 0xFFC9D8E4.toInt()
        oval.set(x - s, y - s * 0.22f, x + s, y + s * 0.08f); c.drawOval(oval, pFill)
        pFill.color = 0xCCB7FF5C.toInt()
        oval.set(x - s * 0.45f, y - s * 0.6f, x + s * 0.45f, y + s * 0.1f)
        c.drawArc(oval, 180f, 180f, true, pFill)
        pFill.color = 0x88FFFFFF.toInt()
        c.drawCircle(x - s * 0.15f, y - s * 0.38f, s * 0.08f, pFill)
        for (k in 0 until 5) {
            val on = ((clock * 8f).toInt() + k) % 5 == 0
            pFill.color = if (on) 0xFFFFE07A.toInt() else 0xFF6A4A20.toInt()
            c.drawCircle(x + (k - 2) * s * 0.38f, y + s * 0.08f, s * 0.07f, pFill)
        }
    }

    private fun drawShots(c: Canvas) {
        for (s in 0 until MAX_S) if (sOn[s]) {
            val p = (sT[s] / sDur[s]).coerceIn(0f, 1f)
            val x = sx0[s] + (stx[s] - sx0[s]) * p
            val y = sy0[s] + (sty[s] - sy0[s]) * p
            pStroke.strokeWidth = u * 0.006f
            pStroke.color = 0x445CFFB0
            c.drawLine(sx0[s], sy0[s], x, y, pStroke)
            pStroke.strokeWidth = u * 0.0025f
            pStroke.color = 0xCCB0FFE0.toInt()
            c.drawLine(sx0[s], sy0[s], x, y, pStroke)
            pFill.color = 0xFFFFFFFF.toInt()
            c.drawCircle(x, y, u * 0.006f, pFill)
            val m = u * 0.012f
            pStroke.color = theme.accent
            pStroke.strokeWidth = u * 0.003f
            c.drawLine(stx[s] - m, sty[s] - m, stx[s] + m, sty[s] + m, pStroke)
            c.drawLine(stx[s] - m, sty[s] + m, stx[s] + m, sty[s] - m, pStroke)
        }
    }

    private fun drawMeteors(c: Canvas) {
        for (i in 0 until MAX_M) if (mOn[i]) {
            val x = mx[i]; val y = my[i]; val r = mr[i]
            val tx = mdx[i]; val ty = mdy[i]
            val t = mType[i]
            val tail = if (t == T_FAST) 1.6f else if (t == T_BOSS) 2.2f else 1f
            val cOut: Int; val cMid: Int; val cIn: Int
            when (t) {
                T_FAST -> { cOut = 0x3360C8FF; cMid = 0x7790DCFF; cIn = 0xCCE8F8FF.toInt() }
                T_ZIG -> { cOut = 0x3370FF6A; cMid = 0x77A0FF8A; cIn = 0xCCE0FFB0.toInt() }
                T_SPLIT -> { cOut = 0x33C050FF; cMid = 0x77D080FF; cIn = 0xCCF0C8FF.toInt() }
                else -> { cOut = 0x33FF6A2A; cMid = 0x77FF8A3D; cIn = 0xCCFFE08A.toInt() }
            }
            if (t != T_ZIG) {
                pStroke.strokeWidth = r * 2.2f
                pStroke.color = cOut
                c.drawLine(x - tx * u * 0.16f * tail, y - ty * u * 0.16f * tail, x, y, pStroke)
                pStroke.strokeWidth = r * 1.4f
                pStroke.color = cMid
                c.drawLine(x - tx * u * 0.09f * tail, y - ty * u * 0.09f * tail, x, y, pStroke)
                pStroke.strokeWidth = r * 0.7f
                pStroke.color = cIn
                c.drawLine(x - tx * u * 0.04f * tail, y - ty * u * 0.04f * tail, x, y, pStroke)
            } else {
                // Funkenspur als Punktkette entlang der Pendelbewegung
                for (k in 1..6) {
                    val back = k * u * 0.018f
                    val ph = mPh[i] - k * 0.22f
                    val bx = mBx[i] - tx * back; val by = y - ty * back
                    val px = bx + sin(ph) * u * 0.09f * zigEnv(bx, by)
                    val py = y - ty * back
                    pFill.color = argb(200 - k * 30, 0xA0, 0xFF, 0x8A)
                    c.drawCircle(px, py, r * (1f - k * 0.12f), pFill)
                }
            }
            pFill.color = if (t == T_FAST) 0x5590DCFF else if (t == T_ZIG) 0x5570FF6A else 0x55FF8A3D
            c.drawCircle(x, y, r * 2f, pFill)
            when (t) {
                T_ARMOR -> {
                    pFill.color = 0xFF6E7A86.toInt()
                    c.drawCircle(x, y, r, pFill)
                    pStroke.strokeWidth = r * 0.28f
                    pStroke.color = if (mHp[i] >= 2) 0xFFC8D4E0.toInt() else 0xFF8A949E.toInt()
                    c.drawCircle(x, y, r * 0.86f, pStroke)
                    pFill.color = 0xFFFFC870.toInt()
                    c.drawCircle(x + tx * r * 0.35f, y + ty * r * 0.35f, r * 0.35f, pFill)
                    if (mHp[i] < 2) {
                        pStroke.strokeWidth = u * 0.0025f
                        pStroke.color = 0xFF2A2020.toInt()
                        c.drawLine(x - r * 0.6f, y - r * 0.5f, x + r * 0.1f, y + r * 0.1f, pStroke)
                        c.drawLine(x + r * 0.1f, y + r * 0.1f, x + r * 0.5f, y - r * 0.2f, pStroke)
                    }
                }
                T_BOSS -> {
                    pFill.color = 0xFF5A3A2C.toInt()
                    c.drawCircle(x, y, r, pFill)
                    pFill.color = 0xFF7A4A35.toInt()
                    c.drawCircle(x - r * 0.12f, y - r * 0.12f, r * 0.82f, pFill)
                    pFill.color = 0xFF4A2E22.toInt()
                    for (k in 0 until 4) {
                        val a = mSpin[i] + k * 1.57f
                        c.drawCircle(x + cos(a) * r * 0.5f, y + sin(a) * r * 0.5f, r * (0.14f + 0.04f * k), pFill)
                    }
                    pFill.color = 0xFFFFC870.toInt()
                    c.drawCircle(x + tx * r * 0.55f, y + ty * r * 0.55f, r * 0.35f, pFill)
                    if (mHitCool[i] > HIT_COOL - 0.15f) {
                        pFill.color = 0x99FFFFFF.toInt()
                        c.drawCircle(x, y, r, pFill)
                    }
                    // Trefferpunkte als Ring
                    pStroke.strokeWidth = u * 0.006f
                    oval.set(x - r * 1.3f, y - r * 1.3f, x + r * 1.3f, y + r * 1.3f)
                    val seg = 360f / bossHpMax
                    for (k in 0 until bossHpMax) {
                        pStroke.color = if (k < mHp[i]) theme.accent2 else 0x44FFFFFF
                        c.drawArc(oval, -90f + k * seg + 4f, seg - 8f, false, pStroke)
                    }
                }
                else -> {
                    pFill.color = when (t) {
                        T_SPLIT -> 0xFFD05AFF.toInt()
                        T_FAST -> 0xFF4A7AA8.toInt()
                        T_ZIG -> 0xFF3E9A4A.toInt()
                        else -> 0xFF7A4A35.toInt()
                    }
                    c.drawCircle(x, y, r, pFill)
                    pFill.color = if (t == T_FAST) 0xFFE8F8FF.toInt() else if (t == T_ZIG) 0xFFE0FFB0.toInt() else 0xFFFFC870.toInt()
                    c.drawCircle(x + tx * r * 0.4f, y + ty * r * 0.4f, r * 0.55f, pFill)
                    pFill.color = 0x88402820.toInt()
                    c.drawCircle(x + sin(mSpin[i]) * r * 0.4f, y + cos(mSpin[i]) * r * 0.4f, r * 0.25f, pFill)
                    if (t == T_SPLIT) {
                        pStroke.strokeWidth = u * 0.002f
                        pStroke.color = 0xFFFFFFFF.toInt()
                        c.drawLine(x - r * 0.6f, y, x + r * 0.6f, y, pStroke)
                    }
                }
            }
        }
    }

    private fun drawExplosions(c: Canvas) {
        for (e in 0 until MAX_E) if (eOn[e]) {
            val r = radiusOf(e)
            if (r <= 0.5f) continue
            val p = eT[e] / eLife[e]
            val x = ex[e]; val y = ey[e]
            when (eKind[e]) {
                K_SHIELD -> {
                    pFill.color = 0x335CFFB0
                    c.drawCircle(x, y, r, pFill)
                    pFill.color = 0x2229B6FF
                    c.drawCircle(x, y, r * 0.7f, pFill)
                    pStroke.strokeWidth = u * 0.005f
                    pStroke.color = 0xDD8CFFD0.toInt()
                    c.drawCircle(x, y, r, pStroke)
                    pStroke.strokeWidth = u * 0.0025f
                    pStroke.color = 0x88FFFFFF.toInt()
                    c.drawCircle(x, y, r * (0.55f + 0.3f * sin(clock * 9f)), pStroke)
                    pFill.color = 0x66FFFFFF
                    c.drawCircle(x - r * 0.35f, y - r * 0.4f, r * 0.15f, pFill)
                    if (p < 0.15f) {
                        pFill.color = argb(((0.15f - p) / 0.15f * 220).toInt(), 0xFF, 0xFF, 0xFF)
                        c.drawCircle(x, y, r * 0.6f, pFill)
                    }
                }
                K_FIRE -> {
                    pFill.color = 0x66FF5A1E
                    c.drawCircle(x, y, r, pFill)
                    pFill.color = 0xAAFF9A3D.toInt()
                    c.drawCircle(x, y, r * 0.75f, pFill)
                    pFill.color = 0xDDFFE6A0.toInt()
                    c.drawCircle(x, y, r * 0.42f, pFill)
                }
                else -> {
                    pFill.color = argb(((1f - p) * 170).toInt(), 0xFF, 0x70, 0x30)
                    oval.set(x - r * 1.3f, y - r, x + r * 1.3f, y + r * 0.3f)
                    c.drawOval(oval, pFill)
                    pFill.color = argb(((1f - p) * 200).toInt(), 0xFF, 0xE0, 0x90)
                    c.drawCircle(x, y - r * 0.2f, r * 0.45f, pFill)
                }
            }
        }
    }

    private fun drawHud(c: Canvas) {
        // Welle oben links (außerhalb der mittigen Punkteanzeige)
        pText.typeface = theme.font
        pText.textAlign = Paint.Align.LEFT
        pText.textSize = u * 0.045f
        pText.color = 0xCCE8FFF4.toInt()
        val lx = host.w * 0.025f; val ly = host.h * 0.075f
        c.drawText(waveLabel, lx, ly, pText)
        pText.textAlign = Paint.Align.CENTER
        // Fortschritt der Welle: kleine Punkte für noch kommende Meteore
        if (!inBreak && waveTotal > 0) {
            val left = toSpawn
            val bw = u * 0.26f
            val by = ly + u * 0.025f
            pFill.color = 0x44A0C0C8
            c.drawRect(lx, by, lx + bw, by + u * 0.008f, pFill)
            pFill.color = theme.accent2
            c.drawRect(lx, by, lx + bw * (left.toFloat() / waveTotal), by + u * 0.008f, pFill)
        }
    }

    private fun drawBanner(c: Canvas) {
        if (bannerT <= 0f) return
        val a = min(1f, bannerT / 0.4f)
        val cx = host.w * 0.5f; val cy = host.h * 0.45f
        pText.typeface = theme.font
        pText.textSize = u * 0.085f
        pText.color = argb((a * 160).toInt(), 0x02, 0x10, 0x18)
        c.drawText(bannerText, cx + u * 0.005f, cy + u * 0.005f, pText)
        pText.color = argb((a * 255).toInt(), 0x5C, 0xFF, 0xB0)
        c.drawText(bannerText, cx, cy, pText)
        if (bannerSub.isNotEmpty()) {
            pText.textSize = u * 0.042f
            pText.color = argb((a * 230).toInt(), 0xE8, 0xFF, 0xF4)
            c.drawText(bannerSub, cx, cy + u * 0.065f, pText)
        }
    }
}
