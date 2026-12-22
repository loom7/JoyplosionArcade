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
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Ninja Dojo – Seilschwing-Spiel (Prinzip wie Stickman Hook, 2018).
 * Halten = Seil zum nächsten Laternenhaken vor dem Ninja, Loslassen = Absprung mit Schwung.
 * Wasser unten oder vom Nebel links eingeholt = Ende. Punkte = Strecke + Saltos + hohe Bögen.
 */
class NinjaDojo : MiniGame() {

    override val info = GameInfo(
        27, "ninjadojo", "Ninja Dojo", "Stickman Hook (2018)",
        "Halten schwingt am Seil zur nächsten Laterne, loslassen springt ab.",
        "Hold to swing from the next lantern, release to leap."
    )

    override val theme = Theme(
        0xFF120E2A.toInt(), 0xDD1E1740.toInt(), 0xFFF6EEDC.toInt(),
        0xFFE8402E.toInt(), 0xFFFFB7D0.toInt(),
        Typeface.create("serif", Typeface.BOLD)
    )

    override val song = Song(
        bpm = 104f, bpmMax = 148f, root = 57, scale = Scales.PHRYGIAN,
        progression = intArrayOf(0, 1, 0, 6, 0, 1, 5, 4),
        leadWave = Wave.PULSE50, bassWave = Wave.TRI, arpWave = Wave.PULSE12,
        drums = Drums.MARCH, bassStyle = BassStyle.OOMPAH,
        swing = 0f, density = 0.5f, leadOctave = 1, echo = 0.3f, vibrato = 0.8f, seed = 314
    )

    override val sfx = arrayOf(
        SfxDef(Wave.PULSE12, 700f, 1600f, 0.07f, 0.16f, noise = 0.35f),                  // 0 Seil werfen
        SfxDef(Wave.TRI, 1100f, 520f, 0.06f, 0.26f),                                      // 1 Haken greift
        SfxDef(Wave.PULSE25, 420f, 980f, 0.10f, 0.18f),                                   // 2 Absprung
        SfxDef(Wave.PULSE50, 880f, 880f, 0.22f, 0.24f, arp = intArrayOf(0, 3, 5, 7, 12)), // 3 Salto
        SfxDef(Wave.TRI, 170f, 55f, 0.20f, 0.36f, noise = 0.25f),                         // 4 Taiko-Sprung
        SfxDef(Wave.NOISE, 1400f, 90f, 0.65f, 0.34f, crush = 0.3f),                       // 5 Platsch / Ende
        SfxDef(Wave.PULSE25, 660f, 660f, 0.25f, 0.22f, arp = intArrayOf(0, 5, 7, 10, 12, 17), vibrato = 0.4f), // 6 hoher Bogen
        SfxDef(Wave.PULSE12, 320f, 180f, 0.08f, 0.12f)                                    // 7 Fehlwurf
    )

    // ---------------------------------------------------------------- Farben
    private val cSkyTop = 0xFF0B0820.toInt()
    private val cSkyMid = 0xFF2A1850.toInt()
    private val cSkyLow = 0xFF5A2A5E.toInt()
    private val cMoon = 0xFFFFF3D6.toInt()
    private val cFar = 0xFF2A2048.toInt()
    private val cMid = 0xFF1A1433.toInt()
    private val cNear = 0xFF0E0A1E.toInt()
    private val cWindow = 0xFFFFC266.toInt()
    private val cWater = 0xFF0C1230.toInt()
    private val cLantern = 0xFFE8402E.toInt()
    private val cLanternHi = 0xFFFF8A4C.toInt()
    private val cGold = 0xFFFFD36B.toInt()
    private val cRope = 0xFFE9D9B0.toInt()
    private val cNinja = 0xFF07060D.toInt()
    private val cScarf = 0xFFE8302A.toInt()
    private val cBamboo = 0xFF2E6B3C.toInt()
    private val cBambooHi = 0xFF4E9A5A.toInt()
    private val cPetal = 0xFFFFB7D0.toInt()
    private val cMist = 0xFF7A4FB0.toInt()
    private val cDrum = 0xFF8A3A22.toInt()

    // ---------------------------------------------------------------- Zeichenwerkzeuge
    private val p = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val skyPaint = Paint()
    private val waterPaint = Paint()
    private val mistPaint = Paint()
    private val path = Path()
    private val rect = RectF()
    private var shaderH = -1f

    // ---------------------------------------------------------------- Zustand Ninja
    private var px = 0f; private var py = 0f
    private var vx = 0f; private var vy = 0f
    private var ang = 0f          // Körperdrehung
    private var spin = 0f         // Drehrate in der Luft
    private var spinAcc = 0f
    private var attached = -1     // Index des Hakens
    private var ropeL = 0f
    private var holding = false
    private var autoHold = true
    private var airTime = 0f
    private var highGiven = false
    private var flipsThisAir = 0
    private var dead = false
    private var deadT = 0f
    private var ropeFlash = 0f
    private var missX = 0f; private var missY = 0f

    // Schal-Spur
    private val trailN = 10
    private val trailX = FloatArray(trailN); private val trailY = FloatArray(trailN)
    private var trailTick = 0f

    // ---------------------------------------------------------------- Welt
    private val hookN = 20
    private val hookX = FloatArray(hookN); private val hookY = FloatArray(hookN)
    private val hookOn = BooleanArray(hookN)
    private val hookSway = FloatArray(hookN)
    private var nextHookX = 0f
    private var lastHookY = 0f
    private var target = -1

    private val drumN = 6
    private val drumX = FloatArray(drumN); private val drumOn = BooleanArray(drumN)
    private val drumHit = FloatArray(drumN)

    private val petalN = 36
    private val petX = FloatArray(petalN); private val petY = FloatArray(petalN)
    private val petPh = FloatArray(petalN); private val petS = FloatArray(petalN)

    private var camX = 0f
    private var scrollX = 0f
    private var scrollV = 0f
    private var startX = 0f
    private var distTicks = 0
    private var maxX = 0f
    private var diff = 0f

    // ---------------------------------------------------------------- Konstanten (in u)
    private val G = 4.0f
    private val MAX_ROPE = 0.95f
    private val MIN_ROPE = 0.22f
    private val REEL = 0.18f
    private val MAX_SPEED = 3.6f
    private val NINJA_R = 0.028f

    private val waterY get() = host.h * 0.9f

    // ================================================================= Lebenszyklus
    override fun reset() {
        val u = host.u
        dead = false; deadT = 0f
        hookOn.fill(false); drumOn.fill(false)
        camX = 0f; scrollX = 0f; scrollV = 0f; diff = 0f
        distTicks = 0
        // Erster Haken + Startschwung
        hookX[0] = u * 0.75f; hookY[0] = host.h * 0.28f; hookOn[0] = true; hookSway[0] = 0f
        nextHookX = hookX[0]; lastHookY = hookY[0]
        for (i in 1 until hookN) spawnHook(i)
        var d = 0
        while (d < drumN) { drumOn[d] = false; d++ }
        attached = 0
        ropeL = u * 0.42f
        val a = -0.9f // links unten am Haken
        px = hookX[0] + sin(a) * ropeL; py = hookY[0] + cos(a) * ropeL
        vx = u * 1.3f; vy = 0f
        ang = 0f; spin = 0f; spinAcc = 0f
        holding = true; autoHold = true
        airTime = 0f; highGiven = false; flipsThisAir = 0
        ropeFlash = 0f
        startX = px; maxX = px
        for (i in 0 until trailN) { trailX[i] = px; trailY[i] = py }
        for (i in 0 until petalN) {
            petX[i] = host.rnd.nextFloat() * host.w; petY[i] = host.rnd.nextFloat() * host.h
            petPh[i] = host.rnd.nextFloat() * 6.28f; petS[i] = 0.6f + host.rnd.nextFloat() * 0.8f
        }
        target = -1
    }

    private fun spawnHook(i: Int) {
        val u = host.u
        val gapBase = u * (0.55f + 0.55f * diff)
        val gap = gapBase * (0.85f + host.rnd.nextFloat() * 0.3f)
        nextHookX += gap
        var y = lastHookY + (host.rnd.nextFloat() - 0.5f) * host.h * 0.22f
        y = y.coerceIn(host.h * 0.19f, host.h * (0.46f + 0.06f * diff))
        hookX[i] = nextHookX; hookY[i] = y; hookOn[i] = true
        hookSway[i] = host.rnd.nextFloat() * 6.28f
        lastHookY = y
        // Taiko-Trommel als Rettungsinsel (wird mit der Zeit seltener)
        if (diff < 0.85f && host.rnd.nextFloat() < 0.28f * (1f - diff)) {
            for (d in 0 until drumN) if (!drumOn[d]) {
                drumOn[d] = true; drumX[d] = nextHookX - gap * 0.5f; drumHit[d] = 0f; break
            }
        }
    }

    override fun intensity(): Float = max(diff, ((scrollV / host.u - 0.22f) / 0.5f)).coerceIn(0f, 1f)

    // ================================================================= Eingabe
    override fun touchDown(id: Int, x: Float, y: Float) {
        if (dead) return
        autoHold = false
        holding = true
        if (attached < 0) tryAttach(true)
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        if (dead) return
        autoHold = false
        holding = false
        if (attached >= 0) release()
    }

    private fun findTarget(): Int {
        val u = host.u
        var best = -1; var bestS = Float.MAX_VALUE
        for (i in 0 until hookN) if (hookOn[i]) {
            val dx = hookX[i] - px
            if (dx < -u * 0.08f) continue
            val dy = hookY[i] - py
            val d = sqrt(dx * dx + dy * dy)
            if (d > u * MAX_ROPE || d < u * 0.12f) continue
            val s = d - dx * 0.45f
            if (s < bestS) { bestS = s; best = i }
        }
        return best
    }

    private fun tryAttach(fromTap: Boolean) {
        val t = findTarget()
        if (t >= 0) {
            attached = t
            val dx = px - hookX[t]; val dy = py - hookY[t]
            ropeL = sqrt(dx * dx + dy * dy)
            ropeFlash = 0f
            host.sfx(0); host.sfx(1)
            host.burst(hookX[t], hookY[t], cGold, 8)
            // Landen beendet die Luftphase
            airTime = 0f
        } else if (fromTap) {
            host.sfx(7)
            ropeFlash = 0.18f
            missX = px + host.u * 0.35f; missY = py - host.u * 0.3f
        }
    }

    private fun release() {
        attached = -1
        host.sfx(2)
        val sp = sqrt(vx * vx + vy * vy) / host.u
        spin = (if (vx >= 0f) 1f else -1f) * (1.5f + sp * 2.6f)
        spinAcc = 0f; flipsThisAir = 0; highGiven = false; airTime = 0f
        // kleiner Schwungbonus beim Absprung nach vorn oben
        if (vx > 0f && vy < 0f) { vx *= 1.06f; vy *= 1.04f }
    }

    // ================================================================= Spiellogik
    override fun update(dt: Float) {
        val u = host.u
        updatePetals(dt)
        for (i in 0 until drumN) if (drumHit[i] > 0f) drumHit[i] -= dt
        if (ropeFlash > 0f) ropeFlash -= dt
        if (dead) return

        val t = host.time
        // Schwierigkeit: wächst mit Strecke und Zeit
        val dist = (maxX - startX) / u
        diff = min(1f, dist / 110f + t / 240f)

        // Nebel-Wand (zwingt zum Vorankommen), Schonfrist am Anfang
        if (t > 1.8f) {
            scrollV = u * (0.22f + 0.5f * min(1f, t / 110f) * (0.4f + 0.6f * diff))
            scrollX += scrollV * dt
        }

        // Halten: solange gehalten und kein Haken, weiter versuchen
        if (holding && attached < 0) tryAttach(false)
        target = if (attached < 0) findTarget() else attached

        // Physik in 2 Unterschritten
        val sub = 2
        val h = dt / sub
        for (s in 0 until sub) {
            vy += G * u * h
            if (attached >= 0) {
                val hx = hookX[attached]; val hy = hookY[attached]
                // leichtes Pumpen in Bewegungsrichtung, solange unter dem Haken
                if (py > hy) {
                    val dx = px - hx; val dy = py - hy
                    val d = max(1f, sqrt(dx * dx + dy * dy))
                    val tx = dy / d; val ty = -dx / d   // Tangente (gegen den Uhrzeigersinn)
                    val vt = vx * tx + vy * ty
                    val pump = (if (vt >= 0f) 1f else -1f) * u * 0.55f * h
                    vx += tx * pump; vy += ty * pump
                }
                ropeL = max(u * MIN_ROPE, ropeL - u * REEL * h)
            }
            px += vx * h; py += vy * h
            if (attached >= 0) {
                val hx = hookX[attached]; val hy = hookY[attached]
                val dx = px - hx; val dy = py - hy
                val d = sqrt(dx * dx + dy * dy)
                if (d > ropeL && d > 0.0001f) {
                    val nx = dx / d; val ny = dy / d
                    px = hx + nx * ropeL; py = hy + ny * ropeL
                    val vr = vx * nx + vy * ny
                    if (vr > 0f) { vx -= vr * nx; vy -= vr * ny }
                }
            }
            val sp = sqrt(vx * vx + vy * vy)
            if (sp > u * MAX_SPEED) { val k = u * MAX_SPEED / sp; vx *= k; vy *= k }
        }

        // Ausrichtung / Saltos
        if (attached >= 0) {
            val target = atan2(hookX[attached] - px, -(hookY[attached] - py))
            var dA = target - ang
            while (dA > 3.14159f) dA -= 6.28318f
            while (dA < -3.14159f) dA += 6.28318f
            ang += dA * min(1f, dt * 14f)
        } else {
            airTime += dt
            val dAng = spin * dt
            ang += dAng
            spinAcc += abs(dAng)
            if (spinAcc >= 6.28318f && airTime > 0.15f) {
                spinAcc -= 6.28318f
                flipsThisAir++
                val bonus = 15 * flipsThisAir
                host.addScore(bonus)
                host.sfx(3)
                host.popup(px, py - u * 0.08f, if (flipsThisAir > 1) "SALTO x$flipsThisAir +$bonus" else "SALTO +$bonus", cGold)
                host.burst(px, py, cPetal, 14)
            }
            if (!highGiven && py < host.h * 0.2f && vy < 0f) {
                highGiven = true
                host.addScore(10)
                host.sfx(6)
                host.popup(px, max(host.h * 0.16f, py + u * 0.1f), "HIGH +10", cPetal)
            }
        }
        while (ang > 6.28318f) ang -= 6.28318f
        while (ang < -6.28318f) ang += 6.28318f

        // Trommeln
        val wy = waterY
        for (d in 0 until drumN) if (drumOn[d]) {
            val top = wy - u * 0.075f
            if (vy > 0f && abs(px - drumX[d]) < u * 0.085f && py > top - u * NINJA_R && py < top + u * 0.04f && attached < 0) {
                py = top - u * NINJA_R
                vy = -max(abs(vy) * 0.85f, u * 2.4f)
                vx = max(vx, u * 0.9f)
                drumHit[d] = 0.3f
                host.sfx(4); host.shake(0.25f)
                host.burst(drumX[d], top, cGold, 16)
                host.addScore(5)
                host.popup(drumX[d], top - u * 0.08f, "+5", cGold)
                spin = 4f; spinAcc = 0f; flipsThisAir = 0; highGiven = false; airTime = 0f
            }
            if (drumX[d] < camX - u * 0.4f) drumOn[d] = false
        }

        // Strecke → Punkte
        if (px > maxX) maxX = px
        val ticks = ((maxX - startX) / (u * 0.2f)).toInt()
        if (ticks > distTicks) { host.addScore(ticks - distTicks); distTicks = ticks }

        // Kamera
        val want = px - host.w * 0.32f
        if (want > camX) camX += (want - camX) * min(1f, dt * 4f)
        if (camX < scrollX) camX = scrollX

        // Haken nachladen
        for (i in 0 until hookN) if (hookOn[i] && hookX[i] < camX - u * 0.6f && i != attached) spawnHook(i)

        // Schal-Spur
        trailTick += dt
        if (trailTick > 0.016f) {
            trailTick = 0f
            for (i in trailN - 1 downTo 1) { trailX[i] = trailX[i - 1]; trailY[i] = trailY[i - 1] }
        }
        trailX[0] = px; trailY[0] = py

        // Tod
        if (py > wy - u * 0.01f) {
            die(true); return
        }
        if (px < camX - u * 0.02f) {
            die(false); return
        }
    }

    private fun die(water: Boolean) {
        dead = true
        attached = -1
        host.sfx(5)
        host.shake(0.8f)
        if (water) {
            host.burst(px, waterY, 0xFF9FC4FF.toInt(), 34)
            host.burst(px, waterY, cScarf, 10)
        } else {
            host.burst(max(px, camX + host.u * 0.05f), py, cMist, 34)
        }
        host.gameOver()
    }

    private fun updatePetals(dt: Float) {
        val u = host.u
        for (i in 0 until petalN) {
            petPh[i] += dt * 2.2f * petS[i]
            petX[i] -= dt * u * (0.12f + 0.1f * petS[i]) + sin(petPh[i]) * dt * u * 0.05f
            petY[i] += dt * u * 0.07f * petS[i]
            if (petX[i] < -u * 0.05f || petY[i] > host.h) {
                petX[i] = host.w + host.rnd.nextFloat() * u * 0.3f
                petY[i] = host.rnd.nextFloat() * host.h * 0.8f
            }
        }
    }

    // ================================================================= Grafik
    private fun ensureShaders() {
        if (shaderH == host.h) return
        shaderH = host.h
        skyPaint.shader = LinearGradient(0f, 0f, 0f, host.h * 0.9f,
            intArrayOf(cSkyTop, cSkyMid, cSkyLow), floatArrayOf(0f, 0.55f, 1f), Shader.TileMode.CLAMP)
        waterPaint.shader = LinearGradient(0f, host.h * 0.9f, 0f, host.h,
            0xFF1C2350.toInt(), 0xFF05081A.toInt(), Shader.TileMode.CLAMP)
        mistPaint.shader = LinearGradient(0f, 0f, host.u * 0.35f, 0f,
            0xEE3A1E66.toInt(), 0x003A1E66, Shader.TileMode.CLAMP)
    }

    private fun hash(i: Int): Float {
        var x = i * 374761393 + 668265263
        x = (x xor (x ushr 13)) * 1274126177
        x = x xor (x ushr 16)
        return (x and 0xFFFF) / 65535f
    }

    override fun render(c: Canvas) {
        ensureShaders()
        val u = host.u; val w = host.w; val hh = host.h
        val t = host.time

        // Himmel
        c.drawRect(0f, 0f, w, hh, skyPaint)

        // Sterne
        p.style = Paint.Style.FILL
        for (i in 0 until 40) {
            val sx = (hash(i) * w * 1.3f - camX * 0.02f) % (w * 1.3f)
            val xx = if (sx < 0) sx + w * 1.3f else sx
            val sy = hash(i + 500) * hh * 0.55f
            val tw = 0.5f + 0.5f * sin(t * (1f + hash(i + 77) * 2f) + i)
            p.color = cMoon; p.alpha = (60 + 140 * tw).toInt()
            c.drawCircle(xx, sy, u * (0.002f + 0.003f * hash(i + 9)), p)
        }

        // Mond mit Glanz
        val mx = w * 0.72f - (camX * 0.01f) % (w * 0.1f); val my = hh * 0.3f
        for (k in 4 downTo 1) {
            p.color = cMoon; p.alpha = 14
            c.drawCircle(mx, my, u * (0.1f + k * 0.045f), p)
        }
        p.color = cMoon; p.alpha = 255
        c.drawCircle(mx, my, u * 0.1f, p)
        p.color = 0xFFEADDBE.toInt()
        c.drawCircle(mx - u * 0.03f, my - u * 0.02f, u * 0.018f, p)
        c.drawCircle(mx + u * 0.035f, my + u * 0.03f, u * 0.012f, p)

        // Ferne Berge
        drawMountains(c, 0.08f, hh * 0.62f, u * 0.28f, cFar, 0)
        // Pagoden-Dächer (mittel)
        drawRoofs(c, 0.25f, u * 0.55f, hh * 0.66f, cMid, 100, false)
        // Dächer nah
        drawRoofs(c, 0.5f, u * 0.75f, hh * 0.76f, cNear, 300, true)

        // Wasser
        val wy = waterY
        c.drawRect(0f, wy, w, hh, waterPaint)
        // Mondspiegelung
        p.color = cMoon
        for (k in 0 until 6) {
            val yy = wy + u * 0.012f + k * u * 0.014f
            val ww = u * (0.09f - k * 0.01f) * (0.8f + 0.2f * sin(t * 2f + k))
            p.alpha = 110 - k * 15
            c.drawRect(mx - ww, yy, mx + ww, yy + u * 0.004f, p)
        }
        stroke.color = 0x55A8B8FF; stroke.strokeWidth = u * 0.003f
        for (k in 0 until 8) {
            val wx = ((k * 0.37f * w - camX * 0.9f) % w + w) % w
            val yy = wy + u * (0.02f + (k % 3) * 0.022f)
            c.drawLine(wx, yy, wx + u * 0.08f, yy, stroke)
        }

        // Bambus im Vordergrund (Wasserkante)
        drawBamboo(c, 1.0f)

        // Trommeln
        for (d in 0 until drumN) if (drumOn[d]) drawDrum(c, drumX[d] - camX, wy, drumHit[d])

        // Haken/Laternen
        for (i in 0 until hookN) if (hookOn[i]) {
            val sx = hookX[i] - camX
            if (sx < -u * 0.2f || sx > w + u * 0.2f) continue
            drawLantern(c, sx, hookY[i], i, i == target && attached < 0, i == attached)
        }

        // Reichweite-Hilfe: gestrichelte Linie zum Ziel
        if (!dead && attached < 0 && target >= 0) {
            val sx = px - camX
            stroke.color = cGold; stroke.alpha = 90; stroke.strokeWidth = u * 0.004f
            val tx = hookX[target] - camX; val ty = hookY[target]
            for (k in 0 until 8) {
                val a0 = k / 8f; val a1 = a0 + 0.05f
                c.drawLine(sx + (tx - sx) * a0, py + (ty - py) * a0, sx + (tx - sx) * a1, py + (ty - py) * a1, stroke)
            }
        }

        // Seil
        if (attached >= 0) {
            stroke.color = cRope; stroke.alpha = 255; stroke.strokeWidth = u * 0.006f
            c.drawLine(px - camX, py, hookX[attached] - camX, hookY[attached] + u * 0.035f, stroke)
        } else if (ropeFlash > 0f) {
            stroke.color = cRope; stroke.alpha = (255 * ropeFlash / 0.18f).toInt(); stroke.strokeWidth = u * 0.004f
            c.drawLine(px - camX, py, missX - camX, missY, stroke)
        }

        // Ninja
        drawNinja(c)

        // Kirschblüten
        for (i in 0 until petalN) {
            p.color = cPetal; p.alpha = 200
            c.save()
            c.translate(petX[i], petY[i])
            c.rotate(petPh[i] * 40f)
            rect.set(-u * 0.008f * petS[i], -u * 0.004f * petS[i], u * 0.008f * petS[i], u * 0.004f * petS[i])
            c.drawOval(rect, p)
            c.restore()
        }

        // Nebelwand links
        val near = ((px - camX) / (u * 0.5f)).coerceIn(0f, 1f)
        c.save()
        mistPaint.alpha = (120 + 135 * (1f - near)).toInt()
        c.drawRect(0f, 0f, u * 0.35f, hh, mistPaint)
        c.restore()
        p.color = cMist
        for (k in 0 until 7) {
            val yy = hh * (0.15f + k * 0.12f)
            val r = u * (0.05f + 0.02f * sin(t * 1.7f + k * 1.3f))
            p.alpha = (50 + 70 * (1f - near)).toInt()
            c.drawCircle(u * 0.02f + r * 0.4f * sin(t + k), yy, r, p)
        }

        // Ninja oberhalb des Bildes: Pfeil-Indikator
        if (!dead && py < host.h * 0.05f) {
            val sx = px - camX
            p.color = cGold; p.alpha = 220
            path.reset()
            path.moveTo(sx, hh * 0.13f)
            path.lineTo(sx - u * 0.018f, hh * 0.16f)
            path.lineTo(sx + u * 0.018f, hh * 0.16f)
            path.close()
            c.drawPath(path, p)
        }
        p.alpha = 255
    }

    private fun drawMountains(c: Canvas, par: Float, base: Float, amp: Float, col: Int, seed: Int) {
        val u = host.u
        val step = u * 0.45f
        val off = camX * par
        val i0 = (off / step).toInt() - 1
        path.reset()
        path.moveTo(0f, waterY)
        var first = true
        var i = i0
        while (true) {
            val x = i * step - off
            val y = base - amp * (0.35f + 0.65f * hash(i + seed))
            if (first) { path.lineTo(x, y); first = false } else path.lineTo(x, y)
            if (x > host.w + step) break
            i++
        }
        path.lineTo(host.w, waterY)
        path.close()
        p.color = col; p.alpha = 255
        c.drawPath(path, p)
    }

    private fun drawRoofs(c: Canvas, par: Float, spacing: Float, base: Float, col: Int, seed: Int, near: Boolean) {
        val u = host.u
        val off = camX * par
        val i0 = (off / spacing).toInt() - 1
        var i = i0
        val wy = waterY
        while (true) {
            val x0 = i * spacing - off
            if (x0 > host.w + spacing) break
            val r = hash(i + seed)
            if (r > 0.12f) {
                val bw = spacing * (0.55f + 0.3f * hash(i + seed + 1))
                val top = base - u * (0.05f + 0.12f * hash(i + seed + 2))
                val cx = x0 + spacing * 0.5f
                p.color = col; p.alpha = 255
                // Gebäudekörper
                c.drawRect(cx - bw * 0.42f, top, cx + bw * 0.42f, wy, p)
                // geschwungenes Dach
                val rh = u * 0.06f
                path.reset()
                path.moveTo(cx - bw * 0.62f, top + u * 0.012f)
                path.quadTo(cx - bw * 0.4f, top, cx - bw * 0.22f, top - rh)
                path.lineTo(cx + bw * 0.22f, top - rh)
                path.quadTo(cx + bw * 0.4f, top, cx + bw * 0.62f, top + u * 0.012f)
                path.lineTo(cx + bw * 0.5f, top + u * 0.02f)
                path.lineTo(cx - bw * 0.5f, top + u * 0.02f)
                path.close()
                c.drawPath(path, p)
                // zweites Stockwerk bei manchen
                if (hash(i + seed + 3) > 0.55f) {
                    val t2 = top - rh - u * 0.06f
                    c.drawRect(cx - bw * 0.22f, t2, cx + bw * 0.22f, top - rh, p)
                    path.reset()
                    path.moveTo(cx - bw * 0.38f, t2 + u * 0.008f)
                    path.quadTo(cx - bw * 0.25f, t2, cx - bw * 0.12f, t2 - rh * 0.8f)
                    path.lineTo(cx + bw * 0.12f, t2 - rh * 0.8f)
                    path.quadTo(cx + bw * 0.25f, t2, cx + bw * 0.38f, t2 + u * 0.008f)
                    path.close()
                    c.drawPath(path, p)
                }
                // Fenster mit warmem Licht
                if (near) {
                    p.color = cWindow
                    val nWin = 2 + (hash(i + seed + 4) * 2).toInt()
                    for (k in 0 until nWin) {
                        if (hash(i * 7 + k + seed) < 0.4f) continue
                        val wx = cx - bw * 0.3f + k * (bw * 0.6f / max(1, nWin - 1))
                        val wyy = top + u * 0.05f
                        p.alpha = (150 + 60 * sin(host.time * 1.3f + k + i)).toInt()
                        c.drawRect(wx - u * 0.012f, wyy, wx + u * 0.012f, wyy + u * 0.03f, p)
                    }
                } else {
                    p.color = cWindow; p.alpha = 70
                    c.drawRect(cx - u * 0.008f, top + u * 0.04f, cx + u * 0.008f, top + u * 0.06f, p)
                }
            }
            i++
        }
        p.alpha = 255
    }

    private fun drawBamboo(c: Canvas, par: Float) {
        val u = host.u
        val spacing = u * 0.9f
        val off = camX * par
        val i0 = (off / spacing).toInt() - 1
        var i = i0
        val wy = waterY
        while (true) {
            val x0 = i * spacing - off
            if (x0 > host.w + spacing) break
            if (hash(i + 900) > 0.4f) {
                val n = 2 + (hash(i + 901) * 3).toInt()
                for (k in 0 until n) {
                    val bx = x0 + k * u * 0.025f + hash(i * 3 + k) * u * 0.03f
                    val topY = wy - u * (0.1f + 0.14f * hash(i * 5 + k + 3))
                    val sway = sin(host.time * 1.2f + i + k) * u * 0.006f
                    stroke.color = cBamboo; stroke.alpha = 255; stroke.strokeWidth = u * 0.011f
                    c.drawLine(bx, wy + u * 0.02f, bx + sway, topY, stroke)
                    stroke.color = cBambooHi; stroke.strokeWidth = u * 0.013f
                    var yy = wy - u * 0.035f
                    while (yy > topY + u * 0.01f) {
                        val f = (wy - yy) / (wy - topY)
                        c.drawLine(bx + sway * f - u * 0.007f, yy, bx + sway * f + u * 0.007f, yy, stroke)
                        yy -= u * 0.045f
                    }
                    // Blatt
                    p.color = cBambooHi; p.alpha = 255
                    path.reset()
                    path.moveTo(bx + sway, topY)
                    path.quadTo(bx + sway + u * 0.03f, topY - u * 0.02f, bx + sway + u * 0.05f, topY + u * 0.005f)
                    path.quadTo(bx + sway + u * 0.025f, topY + u * 0.005f, bx + sway, topY)
                    c.drawPath(path, p)
                }
            }
            i++
        }
    }

    private fun drawDrum(c: Canvas, x: Float, wy: Float, hit: Float) {
        val u = host.u
        val squash = if (hit > 0f) hit / 0.3f else 0f
        val top = wy - u * 0.075f + squash * u * 0.012f
        // Pfahl
        p.color = 0xFF2A1A12.toInt(); p.alpha = 255
        c.drawRect(x - u * 0.01f, top + u * 0.04f, x + u * 0.01f, wy + u * 0.03f, p)
        // Trommelkörper
        p.color = cDrum
        rect.set(x - u * 0.07f, top, x + u * 0.07f, top + u * 0.05f)
        c.drawRoundRect(rect, u * 0.02f, u * 0.02f, p)
        stroke.color = cGold; stroke.alpha = 255; stroke.strokeWidth = u * 0.004f
        c.drawLine(x - u * 0.065f, top + u * 0.012f, x + u * 0.065f, top + u * 0.012f, stroke)
        c.drawLine(x - u * 0.065f, top + u * 0.04f, x + u * 0.065f, top + u * 0.04f, stroke)
        // Fell
        p.color = 0xFFF0E2C0.toInt()
        rect.set(x - u * 0.075f, top - u * 0.012f, x + u * 0.075f, top + u * 0.012f)
        c.drawOval(rect, p)
        // Tomoe-Punkt
        p.color = cScarf
        c.drawCircle(x, top, u * 0.008f, p)
        if (hit > 0f) {
            stroke.color = cGold; stroke.alpha = (255 * squash).toInt(); stroke.strokeWidth = u * 0.004f
            rect.set(x - u * (0.08f + 0.06f * (1 - squash)), top - u * 0.02f, x + u * (0.08f + 0.06f * (1 - squash)), top + u * 0.02f)
            c.drawOval(rect, stroke)
        }
    }

    private fun drawLantern(c: Canvas, x: Float, y: Float, i: Int, isTarget: Boolean, isAttached: Boolean) {
        val u = host.u
        val t = host.time
        // Aufhängung
        stroke.color = 0x99000000.toInt(); stroke.strokeWidth = u * 0.003f
        c.drawLine(x, host.h * 0.0f, x, y - u * 0.02f, stroke)
        // Glanz
        val pulse = 0.5f + 0.5f * sin(t * 3f + hookSway[i])
        p.color = cLanternHi
        for (k in 3 downTo 1) {
            p.alpha = ((if (isTarget) 36 else 20) + 8 * pulse).toInt()
            c.drawCircle(x, y + u * 0.04f, u * (0.04f + k * 0.022f), p)
        }
        // Haken-Ring
        stroke.color = cGold; stroke.alpha = 255; stroke.strokeWidth = u * 0.005f
        c.drawCircle(x, y, u * 0.012f, stroke)
        // Laternenkörper
        val ly = y + u * 0.04f
        p.color = cLantern; p.alpha = 255
        rect.set(x - u * 0.032f, ly - u * 0.026f, x + u * 0.032f, ly + u * 0.028f)
        c.drawOval(rect, p)
        p.color = cLanternHi; p.alpha = 180
        rect.set(x - u * 0.016f, ly - u * 0.02f, x + u * 0.012f, ly + u * 0.02f)
        c.drawOval(rect, p)
        // Rippen
        stroke.color = 0x66500A08; stroke.strokeWidth = u * 0.002f
        c.drawLine(x - u * 0.03f, ly - u * 0.008f, x + u * 0.03f, ly - u * 0.008f, stroke)
        c.drawLine(x - u * 0.03f, ly + u * 0.01f, x + u * 0.03f, ly + u * 0.01f, stroke)
        // Kappen
        p.color = 0xFF1A1010.toInt(); p.alpha = 255
        c.drawRect(x - u * 0.016f, ly - u * 0.032f, x + u * 0.016f, ly - u * 0.024f, p)
        c.drawRect(x - u * 0.016f, ly + u * 0.026f, x + u * 0.016f, ly + u * 0.034f, p)
        // Quaste
        stroke.color = cGold; stroke.strokeWidth = u * 0.003f
        val sw = sin(t * 2f + hookSway[i]) * u * 0.006f
        c.drawLine(x, ly + u * 0.034f, x + sw, ly + u * 0.055f, stroke)
        if (isTarget) {
            stroke.color = cGold; stroke.alpha = (140 + 115 * pulse).toInt(); stroke.strokeWidth = u * 0.004f
            c.drawCircle(x, y, u * (0.03f + 0.008f * pulse), stroke)
        }
        if (isAttached) {
            stroke.color = cMoon; stroke.alpha = 200; stroke.strokeWidth = u * 0.003f
            c.drawCircle(x, y, u * 0.022f, stroke)
        }
        stroke.alpha = 255
    }

    private fun drawNinja(c: Canvas) {
        if (dead) return
        val u = host.u
        val sx = px - camX
        // Schal (Spur)
        stroke.color = cScarf; stroke.alpha = 255
        for (i in 1 until trailN) {
            stroke.strokeWidth = u * 0.012f * (1f - i / trailN.toFloat()) + u * 0.002f
            c.drawLine(trailX[i - 1] - camX, trailY[i - 1] - u * 0.02f, trailX[i] - camX, trailY[i] - u * 0.02f, stroke)
        }
        c.save()
        c.translate(sx, py)
        c.rotate(ang * 57.2958f)
        val r = u * NINJA_R
        val swing = attached >= 0
        // Körper (Kopf oben = Richtung Seil)
        stroke.color = cNinja; stroke.strokeWidth = u * 0.016f
        c.drawLine(0f, -r * 0.2f, 0f, r * 1.3f, stroke)                // Rumpf
        stroke.strokeWidth = u * 0.011f
        if (swing) {
            c.drawLine(0f, 0f, r * 0.3f, -r * 1.6f, stroke)                // Arm am Seil
            c.drawLine(0f, r * 0.2f, -r * 0.8f, r * 0.7f, stroke)
            c.drawLine(0f, r * 1.3f, r * 0.6f, r * 2.2f, stroke)           // Beine
            c.drawLine(0f, r * 1.3f, -r * 0.4f, r * 2.3f, stroke)
        } else {
            c.drawLine(0f, 0f, r * 1.0f, -r * 0.6f, stroke)                // Hocke/Salto
            c.drawLine(0f, 0f, -r * 0.9f, -r * 0.3f, stroke)
            c.drawLine(0f, r * 1.3f, r * 0.9f, r * 1.0f, stroke)
            c.drawLine(r * 0.9f, r * 1.0f, r * 0.5f, r * 1.9f, stroke)
            c.drawLine(0f, r * 1.3f, -r * 0.5f, r * 1.9f, stroke)
        }
        // Kopf
        p.color = cNinja; p.alpha = 255
        c.drawCircle(0f, -r * 0.9f, r * 0.75f, p)
        // Stirnband
        p.color = cScarf
        c.drawRect(-r * 0.75f, -r * 1.25f, r * 0.75f, -r * 1.0f, p)
        // Augenschlitz
        p.color = cMoon
        c.drawRect(r * 0.05f, -r * 0.95f, r * 0.62f, -r * 0.78f, p)
        p.color = cNinja
        c.drawCircle(r * 0.42f, -r * 0.865f, r * 0.07f, p)
        c.restore()
    }
}
