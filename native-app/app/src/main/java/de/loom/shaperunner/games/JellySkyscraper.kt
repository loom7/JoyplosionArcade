package de.loom.shaperunner.games

import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Jelly Skyscraper – nach dem Prinzip von Tower Bloxx (2005).
 * Ein Pendel-Kran schwingt ein Wackelpudding-Stockwerk; Tippen lässt es fallen.
 *
 * Physik:
 *  - Globales Schwanken des Turms (gedämpfter Oszillator, Modalform (h/H)^1.5): Periode wächst mit der Höhe,
 *    jeder schiefe Treffer stößt ihn an, perfekte Treffer beruhigen ihn, ab Stockwerk 12 gibt es Windböen.
 *  - Lokale Wackelpudding-Kette je Stockwerk (Scherung + Stauchung, gekoppelte Feder-Dämpfer):
 *    Aufprallwellen laufen sichtbar durch den Turm.
 *  - Schwerpunkt-Prüfung: Liegt der Schwerpunkt der oberen Stockwerke außerhalb der Auflage, rutschen sie ab.
 *    Zu starkes Schwanken wirft die Spitze ab. Beides kostet einen Versuch (3 insgesamt).
 *  - Abwurf-Timer: Wer zu lange wartet, dem rutscht das Stockwerk vom Haken (ohne Punkte).
 */
class JellySkyscraper : MiniGame() {

    override val info = GameInfo(
        15, "jellyskyscraper", "Jelly Skyscraper", "Tower Bloxx (2005)",
        "Tippe, um das schwingende Wackelpudding-Stockwerk genau auf die schwankende Turmspitze fallen zu lassen.",
        "Tap to drop the swinging jelly floor right onto the wobbling tower top."
    )

    override val theme = Theme(
        0xFFFFE6F1.toInt(), 0xE6FFFFFF.toInt(), 0xFF4A2350.toInt(),
        0xFFFF3D7F.toInt(), 0xFF22B8A0.toInt(),
        Typeface.create("casual", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 104f, bpmMax = 150f, root = 60, scale = Scales.MAJOR,
        progression = intArrayOf(0, 5, 3, 4, 0, 3, 1, 4),
        leadWave = Wave.SINE, bassWave = Wave.TRI, arpWave = Wave.PULSE50,
        drums = Drums.SHUFFLE, bassStyle = BassStyle.OOMPAH, swing = 0.3f, density = 0.55f,
        leadOctave = 1, echo = 0.3f, vibrato = 0.85f, seed = 23
    )

    override val sfx = arrayOf(
        SfxDef(Wave.SINE, 700f, 350f, 0.12f, 0.2f),                                        // 0 loslassen
        SfxDef(Wave.SINE, 240f, 110f, 0.22f, 0.35f, vibrato = 0.9f),                         // 1 Platsch-Landung
        SfxDef(Wave.PULSE25, 880f, 880f, 0.22f, 0.25f, arp = intArrayOf(0, 4, 7, 12)),        // 2 perfekt
        SfxDef(Wave.TRI, 600f, 80f, 0.6f, 0.3f, vibrato = 0.5f),                             // 3 fällt runter
        SfxDef(Wave.NOISE, 900f, 100f, 0.35f, 0.3f, noise = 0.8f, crush = 0.4f),             // 4 Versuch verloren
        SfxDef(Wave.SINE, 660f, 660f, 0.4f, 0.25f, arp = intArrayOf(0, 4, 7, 12, 16)),        // 5 Extraversuch / Kirsche
        SfxDef(Wave.PULSE12, 300f, 520f, 0.15f, 0.12f),                                      // 6 Seilwinde
        SfxDef(Wave.TRI, 400f, 60f, 1.0f, 0.35f, vibrato = 0.7f, crush = 0.3f)               // 7 Spielende / Einsturz
    )

    // ---------------- Farben ----------------
    private val fruitMain = intArrayOf(
        0xFFFF3D6E.toInt(), 0xFFFF9A2E.toInt(), 0xFFFFD93B.toInt(), 0xFF7BDB3A.toInt(),
        0xFFA35BFF.toInt(), 0xFF3FA9FF.toInt(), 0xFFFF6FC8.toInt(), 0xFF2ED3B5.toInt()
    )
    private val NC = 8
    private val fruitDark = IntArray(NC) { shade(fruitMain[it], 0.62f) }
    private val fruitLight = IntArray(NC) { tint(fruitMain[it], 0.5f) }

    private fun shade(c: Int, f: Float): Int {
        val r = ((c shr 16 and 0xFF) * f).toInt(); val g = ((c shr 8 and 0xFF) * f).toInt(); val b = ((c and 0xFF) * f).toInt()
        return (0xFF shl 24) or (r shl 16) or (g shl 8) or b
    }
    private fun tint(c: Int, f: Float): Int {
        val r = (c shr 16 and 0xFF); val g = (c shr 8 and 0xFF); val b = (c and 0xFF)
        return (0xFF shl 24) or ((r + (255 - r) * f).toInt() shl 16) or ((g + (255 - g) * f).toInt() shl 8) or (b + (255 - b) * f).toInt()
    }
    private fun withAlpha(c: Int, a: Int): Int = (c and 0x00FFFFFF) or (a shl 24)

    // ---------------- Zeichenwerkzeuge ----------------
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val jellyPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val skyPaint = Paint()
    private val rect = RectF()
    private val path = Path()
    private var skyH = -1f
    private var shaderFh = -1f
    private val jellyShader = arrayOfNulls<Shader>(NC)

    // ---------------- Turm ----------------
    private val MAXF = 400
    private val baseX = FloatArray(MAXF)      // statischer Versatz (Welt, Mitte), relativ zur Turmachse
    private val lo = FloatArray(MAXF)         // lokale Scherung (Oberkante gegen Unterkante)
    private val loV = FloatArray(MAXF)
    private val sq = FloatArray(MAXF)         // Stauchung (+) / Streckung (−)
    private val sqV = FloatArray(MAXF)
    private val col = IntArray(MAXF)
    private val perfectF = BooleanArray(MAXF)
    private val cherry = BooleanArray(MAXF)
    // pro Frame berechnet
    private val bxA = FloatArray(MAXF)        // Unterkante Mitte x (Welt)
    private val txA = FloatArray(MAXF)        // Oberkante Mitte x (Welt)
    private val ybA = FloatArray(MAXF)        // Unterkante y (Welt, inkl. Stauchung)
    private val hA = FloatArray(MAXF)         // aktuelle Höhe
    private var n = 0
    private var placed = 0                    // alle je gesetzten Stockwerke (Schwierigkeit)
    private var nS = 0f                       // geglättete Höhe für die Schwankungsform

    // globales Schwanken (Auslenkung der Turmspitze)
    private var swA = 0f; private var swV = 0f; private var swW = 4f

    private var fw = 0f; private var fh = 0f
    private var camX = 0f; private var camY = 0f
    private var baseY = 0f; private var centerX = 0f

    // Kran / Pendel
    private var pivotY = 0f; private var ropeL = 0f; private var cab = 0f
    private var swingT = 0f; private var theta = 0f; private var swingW = 2.3f; private var swingAmp = 0.5f
    private var reel = 0f
    private var trolley = 0f; private var trolleyPh = 0f
    private var nextCol = 0
    private var dropTimer = 0f; private var dropMax = 5f

    // fallender Block (Welt, Mittelpunkt)
    private var falling = false; private var fAuto = false
    private var fx = 0f; private var fy = 0f; private var fvx = 0f; private var fvy = 0f
    private var frot = 0f; private var fcol = 0

    // Trümmer (abgerutschte/verfehlte Stockwerke)
    private val DM = 24
    private val dX = FloatArray(DM); private val dY = FloatArray(DM)
    private val dVX = FloatArray(DM); private val dVY = FloatArray(DM)
    private val dR = FloatArray(DM); private val dVR = FloatArray(DM)
    private val dC = IntArray(DM); private val dOn = BooleanArray(DM); private val dT = FloatArray(DM)

    // Gummibärchen-Bewohner mit Schirm
    private val GM = 10
    private val gOn = BooleanArray(GM); private val gT = FloatArray(GM); private val gFloor = IntArray(GM)
    private val gSX = FloatArray(GM); private val gSY = FloatArray(GM); private val gC = IntArray(GM)

    // Wind
    private var windT = 0f; private var windDir = 1f; private var windStr = 0f; private var windNext = 8f
    private val WS = 14
    private val streakX = FloatArray(WS); private val streakY = FloatArray(WS); private val streakL = FloatArray(WS)

    private var danger = 0f; private var dangerDir = 1f
    private var lives = 3; private var combo = 0; private var lifeBlink = 0f
    private var over = false; private var overDelay = -1f
    private var flash = 0f; private var glowFloor = -1
    private var floorLabel = "0"; private var labelN = -1

    // Deko
    private val CL = 12
    private val cloudX = FloatArray(CL); private val cloudP = FloatArray(CL); private val cloudS = FloatArray(CL)
    private val ST = 60
    private val starX = FloatArray(ST); private val starY = FloatArray(ST); private val starS = FloatArray(ST)
    private val BL = 18
    private val bldX = FloatArray(BL); private val bldW = FloatArray(BL); private val bldH = FloatArray(BL)

    override fun reset() {
        val u = host.u
        fw = u * 0.25f; fh = u * 0.1f
        baseY = host.h * 0.9f; centerX = host.w * 0.5f
        pivotY = host.h * 0.06f; ropeL = host.h * 0.19f; cab = host.h * 0.045f
        n = 0; placed = 0; nS = 0f; camX = 0f; camY = 0f
        baseX.fill(0f); lo.fill(0f); loV.fill(0f); sq.fill(0f); sqV.fill(0f)
        swA = 0f; swV = 0f; swW = 4f
        swingT = 0f; theta = 0f; swingW = 2.4f; swingAmp = 0.5f
        reel = -0.6f; trolley = 0f; trolleyPh = 0f
        dropMax = 5.5f; dropTimer = dropMax + 1.5f   // Schonfrist beim ersten Stockwerk
        nextCol = host.rnd.nextInt(NC)
        falling = false; fAuto = false
        dOn.fill(false); gOn.fill(false)
        windT = 0f; windNext = 8f; windStr = 0f
        lives = 3; combo = 0; lifeBlink = 0f; over = false; overDelay = -1f; flash = 0f; glowFloor = -1
        labelN = -1
        for (i in 0 until CL) {
            cloudX[i] = host.rnd.nextFloat() * host.w; cloudP[i] = host.h * 0.15f + i * host.h * 0.17f
            cloudS[i] = 0.7f + host.rnd.nextFloat() * 0.7f
        }
        for (i in 0 until ST) { starX[i] = host.rnd.nextFloat() * host.w; starY[i] = host.rnd.nextFloat() * host.h; starS[i] = host.rnd.nextFloat() }
        for (i in 0 until WS) { streakX[i] = host.rnd.nextFloat() * host.w; streakY[i] = host.h * (0.15f + host.rnd.nextFloat() * 0.8f); streakL[i] = 0.5f + host.rnd.nextFloat() }
        var x = -host.w * 0.1f
        for (i in 0 until BL) {
            bldW[i] = u * (0.12f + host.rnd.nextFloat() * 0.14f); bldX[i] = x
            bldH[i] = u * (0.12f + host.rnd.nextFloat() * 0.25f); x += bldW[i] + u * 0.02f
        }
        if (skyH != host.h) {
            skyH = host.h
            skyPaint.shader = LinearGradient(0f, 0f, 0f, host.h, 0xFF7CCBFF.toInt(), 0xFFFFE0EE.toInt(), Shader.TileMode.CLAMP)
        }
        if (shaderFh != fh) {
            shaderFh = fh
            for (i in 0 until NC) {
                jellyShader[i] = LinearGradient(0f, 0f, 0f, -fh,
                    intArrayOf(withAlpha(fruitDark[i], 235), withAlpha(fruitMain[i], 215), withAlpha(fruitLight[i], 225)),
                    floatArrayOf(0f, 0.45f, 1f), Shader.TileMode.CLAMP)
            }
        }
        computeShape()
    }

    // ---------------- Hilfen ----------------
    private fun sy(wy: Float) = baseY - (wy - camY)
    private fun sx(wx: Float) = centerX + (wx - camX)

    /** Modalform des Schwankens: 0 am Boden, 1 an der Spitze. */
    private fun phi(level: Float): Float {
        if (nS < 0.5f) return 0f
        val s = min(1.2f, max(0f, level / nS))
        return s * sqrt(s)
    }

    private fun towerPeriod() = min(3.0f, 1.5f + n * 0.03f)
    private fun minSway() = min(fw * 0.42f, max(0, n - 3) * host.u * 0.0028f)
    private fun topY(): Float = if (n == 0) 0f else ybA[n - 1] + hA[n - 1]
    private fun topX(): Float = if (n == 0) 0f else txA[n - 1]

    private fun computeShape() {
        var y = 0f
        for (i in 0 until n) {
            val s = sq[i]
            bxA[i] = baseX[i] + swA * phi(i.toFloat()) + (if (i > 0) lo[i - 1] else 0f)
            txA[i] = baseX[i] + swA * phi(i + 1f) + lo[i]
            ybA[i] = y
            hA[i] = fh * (1f - s)
            y += hA[i]
        }
    }

    override fun update(dt: Float) {
        if (over) return
        val u = host.u
        flash = max(0f, flash - dt * 2.5f)
        lifeBlink = max(0f, lifeBlink - dt)
        nS += (n - nS) * min(1f, dt * 5f)

        // Kamera
        val tgtY = max(0f, n * fh - host.h * 0.34f)
        camY += (tgtY - camY) * min(1f, dt * 3f)
        val tgtX = if (n == 0) 0f else baseX[n - 1] * 0.85f
        camX += (tgtX - camX) * min(1f, dt * 2f)

        // Wind (ab 12 Stockwerken)
        var windF = 0f
        if (n >= 12 && overDelay < 0f) {
            if (windT > 0f) {
                windT -= dt
                val k = sin(PI.toFloat() * max(0f, windT) / 2.4f)
                windF = windDir * windStr * k
            } else {
                windNext -= dt
                if (windNext <= 0f) {
                    windT = 2.4f; windDir = if (host.rnd.nextBoolean()) 1f else -1f
                    windStr = min(1f, 0.4f + (n - 12) * 0.025f)
                    windNext = 6f + host.rnd.nextFloat() * 5f
                }
            }
        } else windT = 0f

        // Globales Schwanken
        swW = 2f * PI.toFloat() / towerPeriod()
        val zeta = max(0.018f, 0.06f - n * 0.0012f)
        val acc = -swW * swW * swA - 2f * zeta * swW * swV + windF * u * 0.9f
        swV += acc * dt; swA += swV * dt
        val env = sqrt(swA * swA + (swV / swW) * (swV / swW))
        val mn = minSway()
        if (mn > 0f && env < mn) {
            if (env < 1e-3f) swV = swW * mn * 0.3f
            else { val g = 1f + dt * 0.9f; swA *= g; swV *= g }
        }

        // Lokale Wackelpudding-Kette (2 Unterschritte)
        val lo0 = max(0, n - 24)
        val h2 = dt * 0.5f
        for (step in 0 until 2) {
            for (i in lo0 until n) {
                val below = if (i > 0) lo[i - 1] else 0f
                val above = if (i < n - 1) lo[i + 1] else lo[i]
                val aL = -170f * lo[i] + 260f * (below + above - 2f * lo[i]) - 4.2f * loV[i]
                loV[i] += aL * h2
                val sb = if (i > 0) sq[i - 1] else 0f
                val sa = if (i < n - 1) sq[i + 1] else sq[i]
                val aS = -330f * sq[i] + 300f * (sb + sa - 2f * sq[i]) - 6.5f * sqV[i]
                sqV[i] += aS * h2
            }
            for (i in lo0 until n) {
                lo[i] += loV[i] * h2
                sq[i] = max(-0.3f, min(0.42f, sq[i] + sqV[i] * h2))
            }
        }
        computeShape()

        // Spitze abgeworfen, wenn der Turm zu stark schwingt
        if (overDelay < 0f && n >= 3 && sqrt(swA * swA + (swV / swW) * (swV / swW)) > fw * 0.72f) {
            val k = min(n - 1, 2 + n / 12)
            collapse(n - k - 1, if (swA > 0f) 1f else -1f, "TOO WOBBLY!")
        }
        // Schwerpunkt-Prüfung
        danger = 0f
        if (overDelay < 0f && n >= 2) {
            var sum = 0f; var cnt = 0; var fail = -1; var dir = 0f
            var j = n - 2
            val jMin = max(0, n - 13)   // tiefere Stockwerke sind fest geworden
            while (j >= jMin) {
                val i = j + 1
                sum += baseX[i] + swA * phi(i + 0.5f); cnt++
                val sup = baseX[j] + swA * phi(j + 1f)
                val oh = sum / cnt - sup
                val ratio = abs(oh) / (fw * 0.5f)
                if (ratio > danger) { danger = ratio; dangerDir = if (oh > 0f) 1f else -1f }
                if (ratio > 1f) { fail = j; dir = if (oh > 0f) 1f else -1f }
                j--
            }
            if (fail >= 0) collapse(fail, dir, "SLIDE!")
        }

        // Kran
        if (reel < 1f) {
            val before = reel
            reel = min(1f, reel + dt * 2.4f)
            if (before < 0f && reel >= 0f) host.sfx(6)
        }
        swingT += dt * swingW
        theta = swingAmp * sin(swingT)
        if (placed >= 8) {
            trolleyPh += dt * (0.6f + min(0.8f, placed * 0.012f))
            trolley = sin(trolleyPh) * min(u * 0.13f, (placed - 7) * u * 0.006f)
        } else trolley *= 0.98f
        if (!falling && reel >= 1f && overDelay < 0f) {
            dropTimer -= dt
            if (dropTimer <= 0f) drop(true)
        }

        // Fallender Block
        if (falling) {
            fvy -= u * 3.6f * dt
            fvx += windF * u * 0.35f * dt
            fx += fvx * dt; fy += fvy * dt
            frot *= max(0f, 1f - dt * 9f)
            if (fy - fh * 0.5f <= topY()) land()
        }

        // Trümmer
        for (k in 0 until DM) {
            if (!dOn[k]) continue
            dT[k] += dt
            dVY[k] -= u * 3.6f * dt
            dX[k] += dVX[k] * dt; dY[k] += dVY[k] * dt; dR[k] += dVR[k] * dt
            if (sy(dY[k]) > host.h + fh * 3f) dOn[k] = false
        }
        // Bewohner
        for (k in 0 until GM) {
            if (!gOn[k]) continue
            gT[k] += dt / 1.6f
            if (gT[k] >= 1f || gFloor[k] >= n) {
                gOn[k] = false
                if (gFloor[k] < n) {
                    val f = gFloor[k]
                    host.burst(sx((bxA[f] + txA[f]) * 0.5f), sy(ybA[f] + hA[f] * 0.5f), 0xFFFFFFFF.toInt(), 5)
                }
            }
        }

        if (overDelay > 0f) {
            overDelay -= dt
            if (overDelay <= 0f) { over = true; host.gameOver(); return }
        }
    }

    private fun spawnDebris(x: Float, y: Float, vx: Float, vy: Float, vr: Float, c: Int, rot: Float) {
        for (k in 0 until DM) if (!dOn[k]) {
            dOn[k] = true; dX[k] = x; dY[k] = y; dVX[k] = vx; dVY[k] = vy; dR[k] = rot; dVR[k] = vr; dC[k] = c; dT[k] = 0f
            return
        }
    }

    private fun loseLife() {
        lives--; lifeBlink = 1f; combo = 0
        host.sfx(4); host.shake(0.55f)
        if (lives <= 0) { overDelay = 1.3f; host.sfx(7) }
    }

    /** Alle Stockwerke oberhalb von j rutschen ab. */
    private fun collapse(j: Int, dir: Float, label: String) {
        val u = host.u
        val first = j + 1
        if (first >= n) return
        for (i in first until n) {
            val cx = (bxA[i] + txA[i]) * 0.5f
            val cy = ybA[i] + hA[i] * 0.5f
            if (sy(cy) > -fh * 2f && sy(cy) < host.h + fh * 2f) {
                val up = (i - first).toFloat()
                spawnDebris(cx, cy, dir * u * (0.35f + up * 0.12f + host.rnd.nextFloat() * 0.2f),
                    u * (0.3f + host.rnd.nextFloat() * 0.3f), dir * (120f + up * 40f), col[i], 0f)
            }
            lo[i] = 0f; loV[i] = 0f; sq[i] = 0f; sqV[i] = 0f
        }
        val px = sx(topX()); val py = sy(topY())
        host.popup(px, max(host.h * 0.2f, py - fh), label, 0xFFFFFFFF.toInt())
        host.burst(px, max(host.h * 0.15f, py), fruitMain[col[n - 1]], 26)
        n = first
        swA *= 0.35f; swV *= 0.35f
        if (n > 0) { sqV[n - 1] += 3f; loV[n - 1] -= dir * 2f }
        glowFloor = -1
        host.sfx(3)
        loseLife()
        computeShape()
    }

    private fun drop(auto: Boolean) {
        val u = host.u
        val d = ropeL + cab + fh * 0.5f
        val px = centerX + trolley
        val cx = px - d * sin(theta)
        val cy = pivotY + d * cos(theta)
        fx = cx - centerX + camX
        fy = baseY - cy + camY
        val thetaDot = swingAmp * swingW * cos(swingT)
        fvx = -d * cos(theta) * thetaDot * 0.35f
        fvy = 0f
        frot = Math.toDegrees(theta.toDouble()).toFloat()
        fcol = nextCol
        falling = true; fAuto = auto
        host.sfx(0)
        if (auto) host.popup(sx(fx), sy(fy) + fh, "TOO SLOW!", 0xFFFFE07A.toInt())
        if (u <= 0f) falling = false
    }

    private fun land() {
        val u = host.u
        val tx = topX()
        var dx = fx - tx
        val tol = if (n == 0) fw * 0.7f else fw * 0.45f
        falling = false
        reel = 0f
        nextCol = (nextCol + 1 + host.rnd.nextInt(NC - 1)) % NC
        newSwing()
        if (abs(dx) > tol || n >= MAXF - 1) {
            // daneben – kippt über die Kante
            val s = if (dx > 0f) 1f else -1f
            spawnDebris(fx, fy, s * u * 0.5f + fvx * 0.3f, u * 0.35f, s * 260f, fcol, frot)
            host.sfx(3); host.shake(0.35f)
            host.burst(sx(tx + s * fw * 0.5f), sy(topY()), fruitMain[fcol], 14)
            host.popup(sx(fx), sy(topY()) - fh, "OOPS!", 0xFFFFFFFF.toInt())
            if (n > 0) { loV[n - 1] += s * 3f; sqV[n - 1] += 2f; swV += s * swW * fw * 0.08f }
            loseLife()
            return
        }
        val perfect = abs(dx) < fw * 0.065f
        if (perfect) dx = 0f
        val i = n
        baseX[i] = (if (n == 0) 0f else baseX[n - 1]) + dx
        col[i] = fcol; perfectF[i] = perfect
        placed++
        cherry[i] = (i + 1) % 10 == 0
        // Wackelpudding-Aufprall: Stauchen + Scherung, Welle läuft nach unten
        val impact = min(1f, abs(fvy) / (u * 2.2f))
        sq[i] = 0f; sqV[i] = 4.5f + impact * 5f
        lo[i] = dx * 0.3f; loV[i] = fvx * 0.7f + dx * 3f
        if (i > 0) { sqV[i - 1] += 2.5f * impact + 1f; loV[i - 1] += dx * 1.5f }
        // globaler Stoß
        if (perfect) { swA *= 0.5f; swV *= 0.5f }
        else { swV += dx * swW * 0.55f + fvx * 0.08f }
        n++
        computeShape()
        val px = sx(fx); val py = sy(ybA[i])
        var pts = 0
        if (fAuto) {
            combo = 0
            host.sfx(1); host.shake(0.12f)
            host.burst(px, py, fruitMain[fcol], 10)
            host.popup(px, py - fh * 1.2f, "+0", 0xCCFFFFFF.toInt())
        } else if (perfect) {
            combo++
            pts = 2 + min(combo, 8)
            host.sfx(2); flash = 1f; glowFloor = i
            host.burst(px, py, 0xFFFFFFFF.toInt(), 30)
            host.burst(px, py, fruitMain[fcol], 20)
            host.popup(px, py - fh * 1.3f, if (combo > 1) "PERFECT x$combo  +$pts" else "PERFECT +$pts", 0xFFFFF27A.toInt())
            if (combo % 5 == 0 && lives < 3) {
                lives++; host.sfx(5)
                host.popup(px, py - fh * 2.2f, "+1 LIFE", 0xFF7CFFB0.toInt())
            }
            spawnGummies(i, 3)
        } else {
            combo = 0
            pts = 1
            host.sfx(1)
            host.burst(px, py, fruitMain[fcol], 14)
            host.popup(px, py - fh * 1.2f, "+1", fruitLight[fcol])
            host.shake(0.1f + abs(dx) / fw * 0.4f)
            spawnGummies(i, 1)
        }
        if (cherry[i] && !fAuto) {
            pts += 5
            host.sfx(5)
            host.popup(px, py - fh * 2.4f, "CHERRY FLOOR +5", 0xFFFF7AA8.toInt())
            host.burst(px, py - fh, 0xFFFF2D55.toInt(), 22)
        }
        if (pts > 0) host.addScore(pts)
    }

    private fun newSwing() {
        val p = placed
        val baseW = min(4.6f, 2.4f + p * 0.045f)
        val baseAmp = min(0.85f, 0.5f + p * 0.009f)
        swingW = baseW * (0.85f + host.rnd.nextFloat() * 0.3f)
        swingAmp = baseAmp * (0.85f + host.rnd.nextFloat() * 0.3f)
        dropMax = max(2.8f, 5.5f - p * 0.06f)
        dropTimer = dropMax
    }

    private fun spawnGummies(floor: Int, count: Int) {
        var c = count
        for (k in 0 until GM) {
            if (c <= 0) return
            if (gOn[k]) continue
            gOn[k] = true; gT[k] = -0.15f * (count - c); gFloor[k] = floor
            val side = if (host.rnd.nextBoolean()) 1f else -1f
            gSX[k] = side * host.u * (0.35f + host.rnd.nextFloat() * 0.25f)
            gSY[k] = host.u * (0.45f + host.rnd.nextFloat() * 0.2f)
            gC[k] = host.rnd.nextInt(NC)
            c--
        }
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        if (over || overDelay > 0f || falling || reel < 1f) return
        drop(false)
    }

    override fun intensity() = min(1f, placed / 40f)

    // =====================================================================
    // Zeichnen
    // =====================================================================
    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h
        val alt = min(1f, camY / (u * 6f))

        // Himmel
        c.drawRect(0f, 0f, w, h, skyPaint)
        if (alt > 0f) {
            paint.color = 0xFF2A1A5E.toInt(); paint.alpha = (alt * 200).toInt()
            c.drawRect(0f, 0f, w, h, paint); paint.alpha = 255
            paint.color = 0xFFFFFFFF.toInt()
            for (i in 0 until ST) {
                val tw = 0.5f + 0.5f * sin(host.time * 2f + starS[i] * 20f)
                paint.alpha = (alt * alt * 220 * tw).toInt()
                c.drawCircle(starX[i], starY[i], u * (0.002f + starS[i] * 0.004f), paint)
            }
            paint.alpha = 255
        }

        // Sonne
        paint.color = 0x55FFF5B0; c.drawCircle(w * 0.16f, h * 0.32f + camY * 0.05f, u * 0.13f, paint)
        paint.color = 0xFFFFF1A0.toInt(); c.drawCircle(w * 0.16f, h * 0.32f + camY * 0.05f, u * 0.085f, paint)

        // Wolken (Parallaxe)
        for (i in 0 until CL) {
            cloudX[i] += u * 0.012f * cloudS[i] * (1f / 60f) * (1f + (if (windT > 0f) windDir * 6f else 0f))
            if (cloudX[i] > w + u * 0.3f) cloudX[i] = -u * 0.3f
            if (cloudX[i] < -u * 0.3f) cloudX[i] = w + u * 0.3f
            var cy = baseY - (cloudP[i] - camY * 0.55f)
            if (cy > h + u * 0.2f) { cloudP[i] += CL * h * 0.17f; cy = baseY - (cloudP[i] - camY * 0.55f) }
            if (cy < -u * 0.2f) continue
            drawCloud(c, cloudX[i], cy, u * 0.06f * cloudS[i])
        }

        // Stadt im Hintergrund
        val cityY = baseY + camY * 0.35f
        if (cityY - u * 0.4f < h) {
            paint.color = 0xFFC9A6E8.toInt()
            for (i in 0 until BL) {
                val x = bldX[i] - camX * 0.2f
                c.drawRect(x, cityY - bldH[i], x + bldW[i], cityY + u, paint)
            }
            paint.color = 0xFFE5CCF5.toInt()
            for (i in 0 until BL) {
                val x = bldX[i] - camX * 0.2f
                var wy = cityY - bldH[i] + u * 0.03f
                while (wy < cityY - u * 0.02f) {
                    var wx = x + u * 0.02f
                    while (wx < x + bldW[i] - u * 0.03f) { c.drawRect(wx, wy, wx + u * 0.015f, wy + u * 0.02f, paint); wx += u * 0.035f }
                    wy += u * 0.045f
                }
            }
        }

        // Boden mit Kuchenteller
        val gy = sy(0f)
        if (gy < h + u * 0.2f) {
            paint.color = 0xFF6FD66A.toInt(); c.drawRect(0f, gy, w, h + u, paint)
            paint.color = 0xFF55B954.toInt(); c.drawRect(0f, gy + u * 0.03f, w, h + u, paint)
            val fxs = sx(0f)
            paint.color = 0xFFB8C6D8.toInt()
            rect.set(fxs - fw * 0.85f, gy - u * 0.01f, fxs + fw * 0.85f, gy + u * 0.04f); c.drawOval(rect, paint)
            paint.color = 0xFFF4F8FF.toInt()
            rect.set(fxs - fw * 0.8f, gy - u * 0.018f, fxs + fw * 0.8f, gy + u * 0.022f); c.drawOval(rect, paint)
        }

        // Turm
        for (i in 0 until n) {
            val by = sy(ybA[i])
            if (by < -fh * 0.2f || by - fh * 1.5f > h) continue
            c.save()
            c.translate(sx(bxA[i]), by)
            // Gelee hinkt der Schwankbewegung leicht hinterher (nur Optik)
            val lag = -swV * 0.05f * (phi(i + 1f) - phi(i.toFloat())) * nS * 0.6f
            drawJelly(c, col[i], txA[i] - bxA[i] + lag, hA[i], sq[i], i, cherry[i], i == glowFloor && i == n - 1)
            c.restore()
        }

        // Bewohner (Gummibärchen mit Schirm)
        for (k in 0 until GM) {
            if (!gOn[k] || gT[k] < 0f || gFloor[k] >= n) continue
            val f = gFloor[k]
            val tx = (bxA[f] + txA[f]) * 0.5f; val ty = ybA[f] + hA[f] * 0.45f
            val t = gT[k]; val e = 1f - (1f - t) * (1f - t)
            val x = sx(tx + gSX[k] * (1f - e)) + sin(t * 9f + k) * u * 0.012f * (1f - t)
            val y = sy(ty + gSY[k] * (1f - e))
            drawGummy(c, x, y, gC[k], 1f - max(0f, (t - 0.85f) / 0.15f))
        }

        // Stockwerk-Fähnchen
        if (n > 0) {
            if (labelN != n) { labelN = n; floorLabel = n.toString() }
            val lx = sx(bxA[n - 1]) - fw * 0.5f - u * 0.08f
            val ly = sy(ybA[n - 1]) - fh * 0.5f
            paint.color = 0xCCFFFFFF.toInt()
            rect.set(lx - u * 0.045f, ly - u * 0.03f, lx + u * 0.045f, ly + u * 0.03f)
            c.drawRoundRect(rect, u * 0.03f, u * 0.03f, paint)
            text.typeface = theme.font; text.textSize = u * 0.042f; text.color = theme.text
            c.drawText(floorLabel, lx, ly + u * 0.015f, text)
        }

        // Warnung: Schwerpunkt nahe der Kante
        if (n > 1 && danger > 0.7f && overDelay < 0f) {
            val pulse = 0.5f + 0.5f * sin(host.time * 14f)
            val wx = sx(txA[n - 1]) + dangerDir * (fw * 0.5f + u * 0.07f)
            val wy = sy(topY()) - fh * 0.7f
            paint.color = 0xFFFF3D6E.toInt(); paint.alpha = (150 + 105 * pulse).toInt()
            path.reset()
            path.moveTo(wx, wy - u * 0.045f); path.lineTo(wx + u * 0.04f, wy + u * 0.028f); path.lineTo(wx - u * 0.04f, wy + u * 0.028f); path.close()
            c.drawPath(path, paint); paint.alpha = 255
            text.typeface = theme.font; text.textSize = u * 0.045f; text.color = 0xFFFFFFFF.toInt()
            c.drawText("!", wx, wy + u * 0.022f, text)
        }

        // Trümmer
        for (k in 0 until DM) {
            if (!dOn[k]) continue
            c.save()
            c.translate(sx(dX[k]), sy(dY[k]))
            c.rotate(dR[k])
            c.translate(0f, fh * 0.5f)
            val wob = 0.12f * sin(dT[k] * 18f) * max(0f, 1f - dT[k])
            drawJelly(c, dC[k], wob * fw * 0.3f, fh * (1f - wob), wob, -1, false, false)
            c.restore()
        }

        // Fallender Block (gestreckt durch die Geschwindigkeit)
        if (falling) {
            val st = min(0.16f, abs(fvy) / (u * 14f))
            c.save()
            c.translate(sx(fx), sy(fy))
            c.rotate(frot)
            c.translate(0f, fh * 0.5f * (1f + st))
            drawJelly(c, fcol, -fvx / u * fw * 0.04f, fh * (1f + st), -st, -1, (n + 1) % 10 == 0, false)
            c.restore()
        }

        // Wind
        if (windT > 0f) {
            val k = sin(PI.toFloat() * windT / 2.4f)
            stroke.color = 0xFFFFFFFF.toInt(); stroke.strokeWidth = u * 0.006f
            stroke.alpha = (k * 150).toInt()
            for (i in 0 until WS) {
                streakX[i] += windDir * u * 1.6f * (1f / 60f) * (0.6f + streakL[i])
                if (streakX[i] > w + u * 0.2f) streakX[i] = -u * 0.2f
                if (streakX[i] < -u * 0.2f) streakX[i] = w + u * 0.2f
                val l = u * 0.09f * streakL[i]
                c.drawLine(streakX[i], streakY[i], streakX[i] - windDir * l, streakY[i], stroke)
            }
            stroke.alpha = 255
        }

        // Kran
        drawCrane(c)

        // Versuche (Wackelpudding-Herzen)
        for (i in 0 until 3) {
            val x = w * 0.035f + i * u * 0.075f; val y = h * 0.17f
            val alive = i < lives
            val blink = i == lives && lifeBlink > 0f && ((lifeBlink * 10f).toInt() % 2 == 0)
            rect.set(x - u * 0.028f, y - u * 0.024f, x + u * 0.028f, y + u * 0.024f)
            if (alive || blink) {
                paint.color = 0xFFFF3D6E.toInt(); c.drawRoundRect(rect, u * 0.014f, u * 0.014f, paint)
                paint.color = 0x88FFFFFF.toInt()
                c.drawCircle(x - u * 0.011f, y - u * 0.009f, u * 0.007f, paint)
            } else {
                stroke.color = 0x88FFFFFF.toInt(); stroke.strokeWidth = u * 0.005f
                c.drawRoundRect(rect, u * 0.014f, u * 0.014f, stroke)
            }
        }
        // Windanzeige
        if (windT > 0f) {
            val x = w * 0.035f + u * 0.075f; val y = h * 0.26f
            val k = sin(PI.toFloat() * windT / 2.4f)
            paint.color = 0xCCFFFFFF.toInt()
            rect.set(x - u * 0.1f, y - u * 0.035f, x + u * 0.1f, y + u * 0.035f)
            c.drawRoundRect(rect, u * 0.035f, u * 0.035f, paint)
            stroke.color = theme.accent2; stroke.strokeWidth = u * 0.012f
            val al = u * 0.065f * (0.5f + 0.5f * k)
            c.drawLine(x - windDir * al, y, x + windDir * al, y, stroke)
            c.drawLine(x + windDir * al, y, x + windDir * (al - u * 0.025f), y - u * 0.02f, stroke)
            c.drawLine(x + windDir * al, y, x + windDir * (al - u * 0.025f), y + u * 0.02f, stroke)
        }

        if (flash > 0f) {
            paint.color = 0xFFFFFFFF.toInt(); paint.alpha = (flash * 60).toInt()
            c.drawRect(0f, 0f, w, h, paint); paint.alpha = 255
        }
    }

    private fun drawCloud(c: Canvas, x: Float, y: Float, r: Float) {
        paint.color = 0xCCFFFFFF.toInt()
        c.drawCircle(x, y, r, paint)
        c.drawCircle(x + r * 0.9f, y + r * 0.2f, r * 0.75f, paint)
        c.drawCircle(x - r * 0.9f, y + r * 0.25f, r * 0.7f, paint)
        rect.set(x - r * 1.5f, y + r * 0.1f, x + r * 1.5f, y + r * 0.8f)
        c.drawRoundRect(rect, r * 0.35f, r * 0.35f, paint)
    }

    /**
     * Wackelpudding-Stockwerk, Unterkante Mitte im Ursprung. [shear] = Versatz der Oberkante,
     * [hgt] = aktuelle Höhe, [s] = Stauchung (+ beult seitlich aus, − wird schmaler).
     */
    private fun drawJelly(c: Canvas, ci: Int, shear: Float, hgt: Float, s: Float, idx: Int, cherryTop: Boolean, glow: Boolean) {
        val hwB = fw * 0.5f * (1f + s * 0.12f)
        val hwT = fw * 0.5f * (1f + s * 0.28f)
        val bulge = s * fw * 0.28f + fw * 0.012f
        val r = min(fh * 0.26f, hgt * 0.3f)
        val sr = shear * r / hgt
        // Umriss
        path.reset()
        path.moveTo(-hwB + r, 0f)
        path.lineTo(hwB - r, 0f)
        path.quadTo(hwB, 0f, hwB + sr, -r)
        path.quadTo(shear * 0.5f + (hwB + hwT) * 0.5f + bulge * 2f, -hgt * 0.5f, shear + hwT - sr, -hgt + r)
        path.quadTo(shear + hwT, -hgt, shear + hwT - r, -hgt)
        path.lineTo(shear - hwT + r, -hgt)
        path.quadTo(shear - hwT, -hgt, shear - hwT + sr, -hgt + r)
        path.quadTo(shear * 0.5f - (hwB + hwT) * 0.5f - bulge * 2f, -hgt * 0.5f, -hwB - sr, -r)
        path.quadTo(-hwB, 0f, -hwB + r, 0f)
        path.close()
        // Schatten unten
        paint.color = 0x33000000
        rect.set(-hwB * 0.9f, -fh * 0.04f, hwB * 0.9f, fh * 0.05f)
        c.drawOval(rect, paint)
        // Körper mit Verlauf (durchscheinend)
        jellyPaint.shader = jellyShader[ci]
        c.drawPath(path, jellyPaint)
        stroke.color = fruitDark[ci]; stroke.strokeWidth = fh * 0.045f; stroke.alpha = 200
        c.drawPath(path, stroke)
        stroke.alpha = 255
        // Fenster (wandern mit der Scherung)
        val wy = 0.48f
        val wx0 = shear * wy
        val ww = fw * 0.12f * (1f + s * 0.25f); val wh = hgt * 0.3f
        paint.color = fruitLight[ci]; paint.alpha = 150
        for (k in -1..1) {
            val wx = wx0 + k * fw * 0.26f * (1f + s * 0.2f)
            rect.set(wx - ww * 0.5f, -hgt * wy - wh * 0.5f, wx + ww * 0.5f, -hgt * wy + wh * 0.5f)
            c.drawRoundRect(rect, ww * 0.35f, ww * 0.35f, paint)
        }
        // Gummibärchen hinter einem Fenster
        if (idx >= 0 && idx % 3 == 1) {
            val wx = wx0 + fw * 0.26f
            paint.color = 0xAAFFFFFF.toInt()
            c.drawCircle(wx, -hgt * wy + wh * 0.12f, ww * 0.28f, paint)
            c.drawCircle(wx - ww * 0.22f, -hgt * wy - wh * 0.12f, ww * 0.12f, paint)
            c.drawCircle(wx + ww * 0.22f, -hgt * wy - wh * 0.12f, ww * 0.12f, paint)
        }
        // Bläschen im Gelee
        paint.color = 0x66FFFFFF
        val bub = if (idx >= 0) idx * 7 else 3
        for (k in 0 until 3) {
            val fxk = ((bub + k * 37) % 17) / 17f - 0.5f
            val fyk = 0.15f + ((bub + k * 23) % 7) / 7f * 0.12f
            c.drawCircle(fxk * fw * 0.8f + shear * fyk, -hgt * fyk, fh * (0.035f + 0.015f * k), paint)
        }
        paint.alpha = 255
        // Glanz: Streifen links oben + Lichtpunkt
        stroke.color = 0xAAFFFFFF.toInt(); stroke.strokeWidth = fh * 0.07f
        val gx = shear * 0.78f - hwT * 0.62f
        c.drawLine(gx, -hgt * 0.78f, gx + fw * 0.2f, -hgt * 0.8f, stroke)
        paint.color = 0xDDFFFFFF.toInt()
        c.drawCircle(shear * 0.8f + hwT * 0.78f, -hgt * 0.78f, fh * 0.055f, paint)
        // Sahne-Haube
        paint.color = 0xFFFFFBF2.toInt()
        val tx = shear
        rect.set(tx - hwT * 0.94f, -hgt - fh * 0.07f, tx + hwT * 0.94f, -hgt + fh * 0.09f)
        c.drawRoundRect(rect, fh * 0.08f, fh * 0.08f, paint)
        c.drawCircle(tx - hwT * 0.55f, -hgt + fh * 0.1f, fh * 0.07f, paint)
        c.drawCircle(tx + hwT * 0.05f, -hgt + fh * 0.12f, fh * 0.09f, paint)
        c.drawCircle(tx + hwT * 0.6f, -hgt + fh * 0.1f, fh * 0.06f, paint)
        if (cherryTop) {
            stroke.color = 0xFF3F8A2E.toInt(); stroke.strokeWidth = fh * 0.035f
            c.drawLine(tx, -hgt - fh * 0.2f, tx + fh * 0.12f, -hgt - fh * 0.42f, stroke)
            paint.color = 0xFFE0103C.toInt(); c.drawCircle(tx, -hgt - fh * 0.17f, fh * 0.15f, paint)
            paint.color = 0xAAFFFFFF.toInt(); c.drawCircle(tx - fh * 0.05f, -hgt - fh * 0.22f, fh * 0.04f, paint)
        }
        if (glow && flash > 0f) {
            stroke.color = 0xFFFFF27A.toInt(); stroke.strokeWidth = fh * 0.07f
            stroke.alpha = (flash * 255).toInt()
            c.drawPath(path, stroke)
            stroke.alpha = 255
        }
    }

    private fun drawGummy(c: Canvas, x: Float, y: Float, ci: Int, a: Float) {
        val u = host.u
        val al = (max(0f, min(1f, a)) * 255).toInt()
        // Schirm
        paint.color = 0xFFFFFFFF.toInt(); paint.alpha = al
        rect.set(x - u * 0.03f, y - u * 0.085f, x + u * 0.03f, y - u * 0.035f)
        c.drawArc(rect, 180f, 180f, true, paint)
        paint.color = fruitMain[(ci + 3) % NC]; paint.alpha = al
        rect.set(x - u * 0.012f, y - u * 0.085f, x + u * 0.012f, y - u * 0.035f)
        c.drawArc(rect, 180f, 180f, true, paint)
        stroke.color = 0xFF4A2350.toInt(); stroke.strokeWidth = u * 0.0025f; stroke.alpha = al
        c.drawLine(x, y - u * 0.06f, x, y - u * 0.02f, stroke)
        stroke.alpha = 255
        // Bärchen
        paint.color = fruitMain[ci]; paint.alpha = (al * 0.9f).toInt()
        c.drawCircle(x, y, u * 0.013f, paint)
        c.drawCircle(x, y - u * 0.016f, u * 0.01f, paint)
        c.drawCircle(x - u * 0.008f, y - u * 0.025f, u * 0.004f, paint)
        c.drawCircle(x + u * 0.008f, y - u * 0.025f, u * 0.004f, paint)
        paint.alpha = 255
    }

    private fun drawCrane(c: Canvas) {
        val u = host.u; val w = host.w
        val px = centerX + trolley
        // Ausleger (Gitter)
        val y0 = pivotY - u * 0.035f; val y1 = pivotY - u * 0.005f
        val xEnd = min(w, px + u * 0.3f)
        paint.color = 0xFFFFB627.toInt()
        c.drawRect(0f, y0, xEnd, y0 + u * 0.008f, paint)
        c.drawRect(0f, y1 - u * 0.008f, xEnd, y1, paint)
        stroke.color = 0xFFE59500.toInt(); stroke.strokeWidth = u * 0.005f
        var x = 0f; var up = true
        while (x < xEnd - u * 0.04f) {
            c.drawLine(x, if (up) y1 else y0, x + u * 0.04f, if (up) y0 else y1, stroke)
            x += u * 0.04f; up = !up
        }
        // Laufkatze
        paint.color = 0xFF4A2350.toInt()
        rect.set(px - u * 0.03f, y0 - u * 0.005f, px + u * 0.03f, y1 + u * 0.012f)
        c.drawRoundRect(rect, u * 0.008f, u * 0.008f, paint)

        if (falling || lives <= 0 || reel < 0f) {
            val l = ropeL * 0.6f
            stroke.color = 0xFF3B2A44.toInt(); stroke.strokeWidth = u * 0.004f
            c.drawLine(px, pivotY, px, pivotY + l, stroke)
            drawHook(c, px, pivotY + l)
            return
        }
        val k = reel
        val ease = 1f - (1f - k).pow(3)
        val l = ropeL * (0.25f + 0.75f * ease)
        c.save()
        c.rotate(Math.toDegrees((theta * ease).toDouble()).toFloat(), px, pivotY)
        stroke.color = 0xFF3B2A44.toInt(); stroke.strokeWidth = u * 0.004f
        c.drawLine(px, pivotY, px, pivotY + l, stroke)
        val top = pivotY + l + cab
        stroke.strokeWidth = u * 0.003f
        c.drawLine(px, pivotY + l, px - fw * 0.38f, top, stroke)
        c.drawLine(px, pivotY + l, px + fw * 0.38f, top, stroke)
        // hängender Block wackelt am Seil
        val jig = 0.06f * sin(host.time * 11f) * (1f - ease * 0.6f) + 0.025f * sin(host.time * 7f)
        val shear = fw * 0.05f * sin(host.time * 6f + 1f) * (0.4f + theta)
        c.save()
        c.translate(px, top + fh * (1f - jig))
        drawJelly(c, nextCol, shear, fh * (1f - jig), jig, -1, (n + 1) % 10 == 0, false)
        c.restore()
        // Abwurf-Timer als Ring am Haken
        if (k >= 1f) {
            val frac = max(0f, dropTimer / dropMax)
            val rr = u * 0.024f
            paint.color = 0xCCFFFFFF.toInt(); c.drawCircle(px, pivotY + l, rr, paint)
            val warn = frac < 0.35f
            stroke.color = if (warn) 0xFFFF3D6E.toInt() else theme.accent2
            stroke.strokeWidth = u * 0.008f
            if (!warn || ((host.time * 8f).toInt() % 2 == 0)) {
                rect.set(px - rr * 0.72f, pivotY + l - rr * 0.72f, px + rr * 0.72f, pivotY + l + rr * 0.72f)
                c.drawArc(rect, -90f, 360f * frac, false, stroke)
            }
        } else drawHook(c, px, pivotY + l)
        c.restore()
    }

    private fun drawHook(c: Canvas, x: Float, y: Float) {
        paint.color = 0xFF6B5A75.toInt()
        c.drawCircle(x, y, host.u * 0.009f, paint)
    }
}
