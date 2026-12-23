package de.loom.shaperunner.games

import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Color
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
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.random.Random

/**
 * Spiel 0 – Shape Runner (Neon Metal): Endless Runner im Cyberpunk-Stil.
 * Vorbild: Canabalt (2009) / Geometry Dash (2013). Musik: Synth-Metal-Engine des Hosts (song = null).
 */
class ShapeRunnerGame : MiniGame() {
    override val info = GameInfo(0, "shaperunner", "Shape Runner", "Canabalt (2009) / Geometry Dash (2013)",
        "Tippen = springen, halten = höher, zweimal = Doppelsprung.",
        "Tap to jump, hold to jump higher, tap twice to double jump.")
    override val theme = Theme(0xFF0B0221.toInt(), 0xE00A0420.toInt(), Color.WHITE, 0xFF05D9E8.toInt(), 0xFFFF2A6D.toInt(),
        Typeface.create(Typeface.MONOSPACE, Typeface.BOLD))
    override val song: Song? = null
    override val sfx = arrayOf(
        SfxDef(Wave.PULSE50, 300f, 960f, 0.13f, 0.16f),                     // 0 Sprung
        SfxDef(Wave.PULSE50, 500f, 1600f, 0.16f, 0.16f),                    // 1 Doppelsprung
        SfxDef(Wave.NOISE, 3200f, 180f, 0.42f, 0.32f, crush = 0.5f),        // 2 Explosion (Rauschen)
        SfxDef(Wave.SAW, 420f, 35f, 0.9f, 0.32f, noise = 0.5f),             // 3 Tod
        SfxDef(Wave.PULSE50, 1300f, 160f, 0.25f, 0.1f, crush = 0.4f)        // 4 Explosion (Zap)
    )

    private val w: Float get() = host.w
    private val h: Float get() = host.h
    private val u: Float get() = host.u
    private var groundY = 0f
    private var rnd = Random(System.nanoTime())
    private var worldSeed = 0
    private var distance = 0f
    private var speed = 0f
    private var playTime = 0f
    private var globalTime = 0f
    private var touchHeld = false
    private val score: Int get() = host.score

    // Spieler (px = Mitte, py = Fußlinie)
    private var px = 0f
    private var py = 0f
    private var pvy = 0f
    private var pSize = 0f
    private var onGround = true
    private var jumpsLeft = 2
    private var runPhase = 0f
    private var squash = 0f
    private var playerAlive = true

    // Physik (in Bildschirmhöhen, wird mit u skaliert)
    private val gravityU = 3.4f
    private val jumpVelU = 1.40f
    private val doubleJumpVelU = 1.15f
    private val baseSpeedU = 0.75f
    private val maxSpeedFactor = 2.8f

    private val obstacles = ArrayList<Obstacle>()
    private val particles = ArrayList<Particle>()
    private val rings = ArrayList<Ring>()
    private val popups = ArrayList<Popup>()
    private val trail = ArrayList<TrailDot>()
    private var nextSpawnWorldX = 0f
    private var shake = 0f
    private var flash = 0f
    private var trailTimer = 0f

    // ---------- Zeichnen ----------
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeJoin = Paint.Join.ROUND }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        textAlign = Paint.Align.CENTER
        typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    }
    private val shapePath = Path()
    private val hillPath = Path()
    private val rect = RectF()
    private var skyShader: LinearGradient? = null
    private var skyHue = -999f
    private val hsv = FloatArray(3)

    private val palette = intArrayOf(
        0xFFFF2A6D.toInt(), 0xFF05D9E8.toInt(), 0xFFF9F002.toInt(), 0xFFB026FF.toInt(),
        0xFF39FF14.toInt(), 0xFFFF6C11.toInt(), 0xFFFF00E4.toInt()
    )

    private enum class Kind(val sides: Int) {
        CIRCLE(0), TRIANGLE(3), SQUARE(4), DIAMOND(4), PENTAGON(5), HEXAGON(6), STAR(5)
    }

    private enum class Motion { GROUND, HIGH, BOB, BOUNCE }

    private class Obstacle(
        var worldX: Float,
        var y: Float,
        val r: Float,
        val kind: Kind,
        val color: Int,
        var rot: Float,
        val rotSpeed: Float,
        val motion: Motion,
        val baseY: Float,
        val amp: Float,
        val freq: Float,
        val phase: Float,
        var vy: Float = 0f,
        var alive: Boolean = true
    )

    private class Particle(
        var x: Float, var y: Float, var vx: Float, var vy: Float,
        var size: Float, var rot: Float, val rotSpeed: Float,
        var life: Float, val maxLife: Float, val color: Int, val kind: Int
    )

    private class Ring(var x: Float, val y: Float, var r: Float, val maxR: Float, var life: Float, val color: Int)
    private class Popup(var x: Float, var y: Float, var life: Float, val text: String, val color: Int)
    private class TrailDot(var x: Float, val y: Float, var life: Float)

    override fun reset() {
        groundY = h * 0.80f; pSize = h * 0.11f; px = w * 0.22f
        obstacles.clear(); particles.clear(); rings.clear(); popups.clear(); trail.clear()
        rnd = Random(System.nanoTime())
        worldSeed = rnd.nextInt()
        distance = 0f
        speed = baseSpeedU * u
        playTime = 0f
        py = groundY; pvy = 0f; onGround = true; jumpsLeft = 2
        playerAlive = true
        shake = 0f; flash = 0f; squash = 0f; glitch = 0f
        nextSpawnWorldX = w * 1.1f
        skyShader = null
    }

    override fun update(dt: Float) {
        globalTime += dt
        if (playerAlive) stepWorld(dt) else stepEffects(dt, speed * 0.15f)
        shake = max(0f, shake - dt * 3f)
        flash = max(0f, flash - dt * 2.5f)
        glitch = max(0f, glitch - dt * 2.2f)
    }

    override fun touchDown(id: Int, x: Float, y: Float) { touchHeld = true; jump() }
    override fun touchUp(id: Int, x: Float, y: Float) { touchHeld = false }
    override fun intensity() = ((speed / (baseSpeedU * u) - 1f) / 1.8f).coerceIn(0f, 1f)

    override fun render(c: Canvas) {
        c.save()
        if (shake > 0f) {
            val m = shake * shake * u * 0.03f
            c.translate((rnd.nextFloat() - 0.5f) * m, (rnd.nextFloat() - 0.5f) * m)
        }
        drawBackground(c)
        drawGround(c)
        drawTrail(c)
        for (o in obstacles) drawObstacle(c, o)
        if (playerAlive) drawPlayer(c)
        drawEffects(c)
        drawRain(c)
        c.restore()
        if (flash > 0f) {
            paint.shader = null
            paint.style = Paint.Style.FILL
            paint.color = Color.argb((flash * 140).toInt(), 255, 42, 109)
            c.drawRect(0f, 0f, w, h, paint)
        }
        if (glitch > 0f) drawGlitch(c)
        drawScanlines(c)
    }

    private fun jump() {
        if (!playerAlive) return
        if (onGround) {
            pvy = -jumpVelU * u
            onGround = false
            jumpsLeft = 1
            squash = -0.25f
            host.sfx(0)
            spawnDust(px, groundY, 6)
        } else if (jumpsLeft > 0) {
            pvy = -doubleJumpVelU * u
            jumpsLeft--
            squash = -0.2f
            host.sfx(1)
            rings.add(Ring(px, py - pSize * 0.5f, pSize * 0.3f, pSize * 1.1f, 0.35f, Color.WHITE))
        }
    }

    private fun stepWorld(dt: Float) {
        playTime += dt

        // Langsame Beschleunigung: mit Zeit und mit jeder ausgewichenen Form
        val factor = min(maxSpeedFactor, 1f + playTime * 0.010f + score * 0.018f)
        speed = baseSpeedU * u * factor
        distance += speed * dt
        runPhase += dt * (6f + factor * 4f)

        // Spielerphysik – kurzer Tipp = niedriger Sprung, Halten = hoher Sprung
        if (!onGround) {
            val g = if (pvy < 0f && !touchHeld) gravityU * 2.1f else gravityU
            pvy += g * u * dt
            py += pvy * dt
            if (py >= groundY) {
                py = groundY; pvy = 0f; onGround = true; jumpsLeft = 2
                squash = 0.3f
                spawnDust(px, groundY, 5)
            }
        }
        squash *= (1f - min(1f, dt * 10f))

        // Leuchtspur
        trailTimer += dt
        if (trailTimer > 0.03f) {
            trailTimer = 0f
            trail.add(TrailDot(px - pSize * 0.3f, py - pSize * 0.5f, 0.35f))
        }

        // Prozedurale Hindernis-Erzeugung
        while (nextSpawnWorldX < distance + w + u * 0.3f) {
            spawnPattern(nextSpawnWorldX)
        }

        // Hindernisse bewegen
        val pTop = py - pSize
        for (o in obstacles) {
            if (!o.alive) continue
            o.rot += o.rotSpeed * dt
            when (o.motion) {
                Motion.GROUND -> {
                    // Rollende Formen drehen sich passend zur Geschwindigkeit
                    o.rot -= (speed / o.r) * dt * 0.6f
                }
                Motion.HIGH -> o.y = o.baseY + sin(globalTime * o.freq + o.phase) * o.amp
                Motion.BOB -> o.y = o.baseY + sin(globalTime * o.freq + o.phase) * o.amp
                Motion.BOUNCE -> {
                    o.vy += gravityU * u * 0.9f * dt
                    o.y += o.vy * dt
                    val floor = groundY - o.r
                    if (o.y > floor) { o.y = floor; o.vy = -o.amp }
                }
            }
            val sx = o.worldX - distance

            // Kollision: Kreis (Form) gegen Rechteck (Spieler), etwas nachsichtig
            if (playerAlive) {
                val hitR = o.r * hitFactor(o.kind)
                val cx = clamp(sx, px - pSize * 0.42f, px + pSize * 0.42f)
                val cy = clamp(o.y, pTop + pSize * 0.08f, py)
                val dx = sx - cx; val dy = o.y - cy
                if (dx * dx + dy * dy < hitR * hitR) {
                    die(o)
                    return
                }
            }

            // Ausgewichen -> Explosion
            if (sx + o.r < px - pSize * 0.5f) {
                explode(o, sx)
            }
        }
        obstacles.removeAll { !it.alive || it.worldX - distance < -u }

        stepEffects(dt, speed)
    }

    private fun stepEffects(dt: Float, scroll: Float) {
        val g = gravityU * u
        val pit = particles.iterator()
        while (pit.hasNext()) {
            val p = pit.next()
            p.life -= dt
            if (p.life <= 0f) { pit.remove(); continue }
            p.vy += g * 0.6f * dt
            p.vx *= (1f - dt * 0.8f)
            p.x += (p.vx - scroll * 0.35f) * dt
            p.y += p.vy * dt
            p.rot += p.rotSpeed * dt
            if (p.y > groundY && p.vy > 0f) { p.y = groundY; p.vy *= -0.35f; p.vx *= 0.6f }
        }
        val rit = rings.iterator()
        while (rit.hasNext()) {
            val r = rit.next()
            r.life -= dt
            if (r.life <= 0f) { rit.remove(); continue }
            r.r += (r.maxR - r.r) * min(1f, dt * 9f)
            r.x -= scroll * 0.35f * dt
        }
        val pop = popups.iterator()
        while (pop.hasNext()) {
            val p = pop.next()
            p.life -= dt
            if (p.life <= 0f) { pop.remove(); continue }
            p.y -= u * 0.15f * dt
        }
        val tit = trail.iterator()
        while (tit.hasNext()) {
            val t = tit.next()
            t.life -= dt
            t.x -= scroll * dt
            if (t.life <= 0f) tit.remove()
        }
    }

    // =====================================================================
    // Prozedurale Generierung
    // =====================================================================

    private fun spawnPattern(atX: Float) {
        val factor = speed / (baseSpeedU * u)
        val roll = rnd.nextFloat()

        // Neue Hindernisarten werden mit steigendem Punktestand freigeschaltet
        val canHigh = score >= 4
        val canBob = score >= 10
        val canBounce = score >= 16
        val canDouble = score >= 22

        val baseGapTime = (1.05f + rnd.nextFloat() * 0.85f) * max(0.82f, 1.08f - factor * 0.06f)
        var gap = baseGapTime * speed

        when {
            canDouble && roll < 0.14f -> {
                // Zwei Bodenformen dicht hintereinander -> weiter Sprung nötig
                val r = u * 0.05f
                addObstacle(atX, Motion.GROUND, r)
                addObstacle(atX + r * 2.6f, Motion.GROUND, r)
                gap += r * 2.6f
            }
            canBounce && roll < 0.30f -> addObstacle(atX, Motion.BOUNCE, u * (0.045f + rnd.nextFloat() * 0.02f))
            canBob && roll < 0.48f -> addObstacle(atX, Motion.BOB, u * (0.05f + rnd.nextFloat() * 0.02f))
            canHigh && roll < 0.68f -> addObstacle(atX, Motion.HIGH, u * (0.05f + rnd.nextFloat() * 0.03f))
            else -> addObstacle(atX, Motion.GROUND, u * (0.04f + rnd.nextFloat() * 0.035f))
        }
        nextSpawnWorldX = atX + gap
    }

    private fun addObstacle(x: Float, motion: Motion, r: Float) {
        val kind = Kind.values()[rnd.nextInt(Kind.values().size)]
        val color = palette[rnd.nextInt(palette.size)]
        val rotSpeed = (rnd.nextFloat() - 0.5f) * 4f
        var y = groundY - r
        var baseY = y
        var amp = 0f
        var freq = 0f
        when (motion) {
            Motion.GROUND -> { }
            Motion.HIGH -> {
                // Schwebt über Kopfhöhe – nicht springen!
                baseY = groundY - pSize * 1.55f - r
                amp = u * 0.012f; freq = 3f
                y = baseY
            }
            Motion.BOB -> {
                // Pendelt zwischen Boden und Kopfhöhe – Timing gefragt
                val low = groundY - r
                val high = groundY - pSize * 1.7f - r
                baseY = (low + high) / 2f
                amp = (low - high) / 2f
                freq = 2.2f + rnd.nextFloat() * 1.2f
                y = baseY
            }
            Motion.BOUNCE -> {
                amp = u * (1.0f + rnd.nextFloat() * 0.25f)   // Absprunggeschwindigkeit
                y = groundY - r - u * 0.2f
            }
        }
        obstacles.add(
            Obstacle(
                worldX = x, y = y, r = r, kind = kind, color = color,
                rot = rnd.nextFloat() * 6.28f, rotSpeed = if (motion == Motion.GROUND) 0f else rotSpeed,
                motion = motion, baseY = baseY, amp = amp, freq = freq,
                phase = rnd.nextFloat() * 6.28f
            )
        )
    }

    private fun hitFactor(k: Kind) = when (k) {
        Kind.CIRCLE -> 0.92f
        Kind.TRIANGLE -> 0.62f
        Kind.STAR -> 0.65f
        Kind.DIAMOND -> 0.72f
        else -> 0.85f
    }

    // =====================================================================
    // Explosionen & Tod
    // =====================================================================

    private fun explode(o: Obstacle, sx: Float) {
        o.alive = false
        host.addScore()
        host.sfx(2); host.sfx(4)
        val n = 26 + (o.r / u * 120).toInt()
        for (i in 0 until n) {
            val a = rnd.nextFloat() * 2f * PI.toFloat()
            val s = u * (0.35f + rnd.nextFloat() * 1.1f)
            particles.add(
                Particle(
                    x = sx + cos(a) * o.r * 0.4f, y = o.y + sin(a) * o.r * 0.4f,
                    vx = cos(a) * s, vy = sin(a) * s - u * 0.3f,
                    size = o.r * (0.12f + rnd.nextFloat() * 0.25f),
                    rot = rnd.nextFloat() * 6f, rotSpeed = (rnd.nextFloat() - 0.5f) * 20f,
                    life = 0.6f + rnd.nextFloat() * 0.6f, maxLife = 1.2f,
                    color = if (rnd.nextFloat() < 0.2f) Color.WHITE else o.color,
                    kind = rnd.nextInt(3)
                )
            )
        }
        rings.add(Ring(sx, o.y, o.r * 0.5f, o.r * 3f, 0.45f, o.color))
        popups.add(Popup(sx, o.y - o.r, 0.8f, "+1", o.color))
        shake = max(shake, 0.25f)
        glitch = max(glitch, 0.25f)
        if (particles.size > 900) particles.subList(0, particles.size - 900).clear()
    }

    private fun die(o: Obstacle) {
        playerAlive = false
        host.sfx(3)
        shake = 1f
        flash = 1f
        glitch = 1f
        val cx = px; val cy = py - pSize * 0.5f
        for (i in 0 until 60) {
            val a = rnd.nextFloat() * 2f * PI.toFloat()
            val s = u * (0.4f + rnd.nextFloat() * 1.4f)
            particles.add(
                Particle(
                    cx, cy, cos(a) * s, sin(a) * s - u * 0.4f,
                    pSize * (0.08f + rnd.nextFloat() * 0.18f), 0f, (rnd.nextFloat() - 0.5f) * 20f,
                    0.8f + rnd.nextFloat() * 0.8f, 1.6f,
                    if (i % 3 == 0) o.color else Color.WHITE, 1
                )
            )
        }
        rings.add(Ring(cx, cy, pSize * 0.3f, pSize * 3f, 0.6f, Color.WHITE))
        host.gameOver()
    }

    private fun spawnDust(x: Float, y: Float, n: Int) {
        for (i in 0 until n) {
            particles.add(
                Particle(
                    x, y - 2f, -u * (0.1f + rnd.nextFloat() * 0.3f), -u * rnd.nextFloat() * 0.3f,
                    pSize * 0.07f, 0f, 0f, 0.3f + rnd.nextFloat() * 0.2f, 0.5f, 0x88FFFFFF.toInt(), 2
                )
            )
        }
    }

    // ---------- Cyberpunk-Farben ----------
    private val neonPink = 0xFFFF2A6D.toInt()
    private val neonCyan = 0xFF05D9E8.toInt()
    private val neonViolet = 0xFFB026FF.toInt()
    private val neonYellow = 0xFFF9F002.toInt()
    private var scanPaint: Paint? = null
    private var glitch = 0f

    private fun withAlpha(color: Int, a: Int) = (color and 0x00FFFFFF) or (a.coerceIn(0, 255) shl 24)

    private fun drawBackground(c: Canvas) {
        skyHue = 300f + 25f * sin(distance / u * 0.01f)
        if (skyShader == null) {
            skyShader = LinearGradient(
                0f, 0f, 0f, groundY,
                intArrayOf(0xFF04010C.toInt(), 0xFF140A33.toInt(), 0xFF3A0D4F.toInt(), 0xFF7A1A5E.toInt()),
                floatArrayOf(0f, 0.45f, 0.8f, 1f), Shader.TileMode.CLAMP
            )
        }
        paint.style = Paint.Style.FILL
        paint.shader = skyShader
        c.drawRect(0f, 0f, w, groundY + 2f, paint)
        paint.shader = null

        // Großer Smog-Mond
        paint.color = 0x22FF2A6D
        c.drawCircle(w * 0.78f, groundY * 0.32f, u * 0.2f, paint)
        paint.color = 0x33FF6FA0
        c.drawCircle(w * 0.78f, groundY * 0.32f, u * 0.13f, paint)

        // Sterne (deterministisch aus Seed, kaum Parallaxe)
        val starScroll = distance * 0.02f
        val cell = u * 0.12f
        val firstCell = floor(starScroll / cell).toInt()
        val cells = (w / cell).toInt() + 2
        for (i in 0..cells) {
            val ci = firstCell + i
            val hsh = hash(ci, worldSeed)
            if (hsh % 4 != 0) continue
            val sx = ci * cell - starScroll + (hsh ushr 8 and 0xFF) / 255f * cell
            val sy = (hsh ushr 16 and 0xFF) / 255f * groundY * 0.4f
            val tw = 0.5f + 0.5f * sin(globalTime * 2f + (hsh and 0xFF))
            paint.color = Color.argb((50 + 90 * tw).toInt(), 200, 220, 255)
            c.drawCircle(sx, sy, u * 0.003f * (1f + tw), paint)
        }

        // Prozedurale Skyline in drei Parallax-Ebenen
        drawCity(c, 0.12f, 1, u * 0.11f, 0.30f, 0.55f, 0xFF1C0F3A.toInt(), false, false)
        drawCity(c, 0.30f, 2, u * 0.15f, 0.20f, 0.45f, 0xFF120828.toInt(), true, true)
        drawCity(c, 0.55f, 3, u * 0.20f, 0.12f, 0.32f, 0xFF08041A.toInt(), true, true)
    }

    private fun rnd01(a: Int, b: Int, salt: Int) = (hash(a * 31 + salt, b) and 0xFFFF) / 65535f

    private fun drawCity(
        c: Canvas, parallax: Float, layer: Int, cellW: Float, minH: Float, maxH: Float,
        color: Int, windows: Boolean, signs: Boolean
    ) {
        val seed = worldSeed + layer * 7919
        val scroll = distance * parallax
        val first = floor(scroll / cellW).toInt() - 1
        val count = (w / cellW).toInt() + 3
        paint.style = Paint.Style.FILL
        for (k in 0..count) {
            val i = first + k
            val bw = cellW * (0.6f + 0.4f * rnd01(i, seed, 1))
            val bh = u * (minH + (maxH - minH) * rnd01(i, seed, 2))
            val x0 = i * cellW - scroll + (cellW - bw) * rnd01(i, seed, 3)
            val top = groundY - bh
            paint.color = color
            c.drawRect(x0, top, x0 + bw, groundY + 2f, paint)

            // Antenne mit Blinklicht
            if (rnd01(i, seed, 4) < 0.3f) {
                strokePaint.color = color
                strokePaint.strokeWidth = u * 0.004f
                val ax = x0 + bw * 0.5f
                c.drawLine(ax, top, ax, top - u * 0.05f, strokePaint)
                if (sin(globalTime * 3f + i) > 0.3f) {
                    paint.color = 0xCCFF2A2A.toInt()
                    c.drawCircle(ax, top - u * 0.05f, u * 0.005f, paint)
                }
            }

            // Fenster
            if (windows) {
                val gx = u * 0.022f; val gy = u * 0.03f
                val cols = ((bw - gx * 0.5f) / gx).toInt()
                val rows = ((bh - gy) / gy).toInt()
                for (r in 0 until rows) for (col in 0 until cols) {
                    val hh = hash(i * 977 + r * 31 + col, seed)
                    if (hh % 6 != 0) continue
                    paint.color = when ((hh ushr 4) % 3) {
                        0 -> 0x66F9F002
                        1 -> 0x5505D9E8
                        else -> 0x55FF2A6D
                    }
                    val wx = x0 + gx * 0.5f + col * gx
                    val wy = top + gy * 0.7f + r * gy
                    c.drawRect(wx, wy, wx + gx * 0.45f, wy + gy * 0.4f, paint)
                }
            }

            // Leuchtreklame (flackert gelegentlich)
            if (signs && rnd01(i, seed, 5) < 0.35f) {
                val col = when ((rnd01(i, seed, 6) * 4).toInt()) { 0 -> neonPink; 1 -> neonCyan; 2 -> neonViolet; else -> neonYellow }
                val flicker = sin(globalTime * 23f + i * 1.7f) > -0.92f
                if (flicker) {
                    val vertical = rnd01(i, seed, 7) < 0.5f
                    if (vertical) rect.set(x0 + bw * 0.1f, top + bh * 0.15f, x0 + bw * 0.22f, top + bh * 0.6f)
                    else rect.set(x0 + bw * 0.12f, top + bh * 0.08f, x0 + bw * 0.88f, top + bh * 0.16f)
                    paint.color = withAlpha(col, 50)
                    c.drawRect(rect.left - u * 0.008f, rect.top - u * 0.008f, rect.right + u * 0.008f, rect.bottom + u * 0.008f, paint)
                    paint.color = withAlpha(col, 230)
                    c.drawRect(rect, paint)
                }
            }
        }
    }

    private fun drawGround(c: Canvas) {
        paint.style = Paint.Style.FILL
        paint.color = 0xFF090214.toInt()
        c.drawRect(0f, groundY, w, h, paint)

        // Perspektivisches Neon-Raster, das mit voller Geschwindigkeit heranläuft
        val vpX = w * 0.5f
        val floorH = h - groundY
        strokePaint.strokeWidth = u * 0.003f
        strokePaint.color = withAlpha(neonViolet, 150)
        val phase = (distance / (u * 0.3f)) % 1f
        for (j in 0 until 9) {
            val t = ((j + 1f - phase) / 9f)
            val y = groundY + floorH * t * t
            c.drawLine(0f, y, w, y, strokePaint)
        }
        val cell = u * 0.3f
        val off = distance % cell
        var xb = -off - w
        while (xb < w * 2f) {
            val xTop = vpX + (xb - vpX) * 0.3f
            c.drawLine(xTop, groundY, xb, h, strokePaint)
            xb += cell
        }

        // Neon-Horizontlinie mit Glow
        paint.color = withAlpha(neonPink, 60)
        c.drawRect(0f, groundY - u * 0.012f, w, groundY + u * 0.014f, paint)
        paint.color = neonPink
        c.drawRect(0f, groundY - u * 0.003f, w, groundY + u * 0.004f, paint)
    }

    private fun drawRain(c: Canvas) {
        strokePaint.strokeWidth = u * 0.0025f
        strokePaint.color = 0x3305D9E8
        val n = 70
        val len = u * 0.05f
        for (k in 0 until n) {
            val hx = (hash(k, 77) and 0xFFFF) / 65535f
            val hy = (hash(k, 91) and 0xFFFF) / 65535f
            val sp = 1.6f + hy
            val x = ((hx * (w + u) - globalTime * u * 0.25f - distance * 0.15f) % (w + u) + (w + u)) % (w + u)
            val y = ((hy * h + globalTime * u * sp) % h)
            c.drawLine(x, y, x - len * 0.25f, y + len, strokePaint)
        }
    }

    private fun drawTrail(c: Canvas) {
        paint.style = Paint.Style.FILL
        for (t in trail) {
            val a = (t.life / 0.35f).coerceIn(0f, 1f)
            paint.color = withAlpha(neonCyan, (a * 110).toInt())
            c.drawRect(t.x - pSize * 0.16f * a, t.y - pSize * 0.06f, t.x + pSize * 0.16f * a, t.y + pSize * 0.06f, paint)
        }
    }

    private fun drawPlayer(c: Canvas) {
        val s = pSize
        val sq = squash
        val bw = s * 0.8f * (1f + sq * 0.5f)
        val bh = s * 0.78f * (1f - sq * 0.5f)
        val legH = s * 0.22f
        val bottom = py - legH * (if (onGround) 1f else 0.6f)
        val bob = if (onGround) abs(sin(runPhase)) * s * 0.05f else 0f

        // Beine (Neon)
        strokePaint.strokeCap = Paint.Cap.ROUND
        val legSwing = if (onGround) sin(runPhase) * s * 0.18f else s * 0.12f
        for (pass in 0..1) {
            strokePaint.color = if (pass == 0) withAlpha(neonCyan, 70) else neonCyan
            strokePaint.strokeWidth = if (pass == 0) s * 0.2f else s * 0.08f
            c.drawLine(px - s * 0.15f, bottom - bob, px - s * 0.15f + legSwing, py - s * 0.02f, strokePaint)
            c.drawLine(px + s * 0.15f, bottom - bob, px + s * 0.15f - legSwing, py - s * 0.02f, strokePaint)
        }
        strokePaint.strokeCap = Paint.Cap.BUTT

        // Körper: dunkel mit Neon-Kontur
        rect.set(px - bw / 2f, bottom - bh - bob, px + bw / 2f, bottom - bob)
        paint.style = Paint.Style.FILL
        paint.color = 0xFF140A2E.toInt()
        c.drawRoundRect(rect, s * 0.18f, s * 0.18f, paint)
        strokePaint.color = withAlpha(neonCyan, 70)
        strokePaint.strokeWidth = s * 0.16f
        c.drawRoundRect(rect, s * 0.18f, s * 0.18f, strokePaint)
        strokePaint.color = neonCyan
        strokePaint.strokeWidth = s * 0.05f
        c.drawRoundRect(rect, s * 0.18f, s * 0.18f, strokePaint)

        // Brustlinie
        paint.color = withAlpha(neonYellow, 200)
        c.drawRect(rect.left + bw * 0.15f, rect.top + bh * 0.66f, rect.right - bw * 0.15f, rect.top + bh * 0.7f, paint)

        // Visier
        val vt = rect.top + bh * 0.22f; val vb = rect.top + bh * 0.46f
        paint.color = withAlpha(neonPink, 80)
        rect.set(px - bw * 0.05f, vt - s * 0.04f, px + bw * 0.55f, vb + s * 0.04f)
        c.drawRoundRect(rect, s * 0.06f, s * 0.06f, paint)
        paint.color = neonPink
        rect.set(px + bw * 0.02f, vt, px + bw * 0.48f, vb)
        c.drawRoundRect(rect, s * 0.05f, s * 0.05f, paint)
        paint.color = Color.WHITE
        c.drawRect(px + bw * 0.3f, vt + (vb - vt) * 0.3f, px + bw * 0.42f, vt + (vb - vt) * 0.55f, paint)
    }

    private fun drawObstacle(c: Canvas, o: Obstacle) {
        if (!o.alive) return
        val sx = o.worldX - distance
        if (sx < -o.r * 2 || sx > w + o.r * 2) return

        // Hologramm-Flackern
        val fl = if ((hash((globalTime * 20f).toInt(), o.worldX.toInt()) and 31) == 0) 0.4f else 1f

        buildShape(o.kind, sx, o.y, o.r, o.rot)
        paint.style = Paint.Style.FILL
        paint.color = withAlpha(o.color, (40 * fl).toInt())
        c.drawPath(shapePath, paint)
        strokePaint.strokeJoin = Paint.Join.ROUND
        strokePaint.color = withAlpha(o.color, (60 * fl).toInt())
        strokePaint.strokeWidth = o.r * 0.38f
        c.drawPath(shapePath, strokePaint)
        strokePaint.color = withAlpha(o.color, (255 * fl).toInt())
        strokePaint.strokeWidth = o.r * 0.1f
        c.drawPath(shapePath, strokePaint)
        strokePaint.color = withAlpha(Color.WHITE, (160 * fl).toInt())
        strokePaint.strokeWidth = o.r * 0.03f
        c.drawPath(shapePath, strokePaint)

        // Neon-Spiegelung auf dem Boden
        val dist = (groundY - (o.y + o.r)).coerceAtLeast(0f)
        val sh = (1f - dist / (u * 0.5f)).coerceIn(0.15f, 1f)
        paint.color = withAlpha(o.color, (70 * sh).toInt())
        rect.set(sx - o.r * sh, groundY + o.r * 0.02f, sx + o.r * sh, groundY + o.r * 0.22f)
        c.drawOval(rect, paint)
    }

    private fun drawGlitch(c: Canvas) {
        paint.style = Paint.Style.FILL
        val n = (glitch * 10).toInt() + 1
        for (k in 0 until n) {
            val y = rnd.nextFloat() * h
            val hh = u * (0.004f + rnd.nextFloat() * 0.03f)
            val x = (rnd.nextFloat() - 0.5f) * w * 0.3f
            paint.color = withAlpha(if (rnd.nextBoolean()) neonCyan else neonPink, (glitch * 120).toInt())
            c.drawRect(x, y, x + w * (0.3f + rnd.nextFloat() * 0.7f), y + hh, paint)
        }
    }

    private fun drawScanlines(c: Canvas) {
        var sp = scanPaint
        if (sp == null) {
            val bmp = Bitmap.createBitmap(1, 4, Bitmap.Config.ARGB_8888)
            bmp.setPixel(0, 0, 0x00000000); bmp.setPixel(0, 1, 0x00000000)
            bmp.setPixel(0, 2, 0x28000000); bmp.setPixel(0, 3, 0x28000000)
            sp = Paint().apply { shader = BitmapShader(bmp, Shader.TileMode.REPEAT, Shader.TileMode.REPEAT) }
            scanPaint = sp
        }
        c.drawRect(0f, 0f, w, h, sp)
    }

    /** Text mit RGB-Versatz (Glitch-Optik). */
    private fun glitchText(c: Canvas, text: String, x: Float, y: Float, size: Float, color: Int = Color.WHITE) {
        textPaint.textSize = size
        val d = size * 0.04f * (1f + if (sin(globalTime * 13f) > 0.93f) 3f else 0f)
        textPaint.color = withAlpha(neonCyan, 200)
        c.drawText(text, x - d, y, textPaint)
        textPaint.color = withAlpha(neonPink, 200)
        c.drawText(text, x + d, y, textPaint)
        textPaint.color = color
        c.drawText(text, x, y, textPaint)
    }

    private fun drawEffects(c: Canvas) {
        paint.style = Paint.Style.FILL
        for (p in particles) {
            val a = (p.life / p.maxLife * 1.6f).coerceIn(0f, 1f)
            paint.color = (p.color and 0x00FFFFFF) or ((a * ((p.color ushr 24) and 0xFF)).toInt() shl 24)
            when (p.kind) {
                0 -> { buildShape(Kind.TRIANGLE, p.x, p.y, p.size, p.rot); c.drawPath(shapePath, paint) }
                1 -> { buildShape(Kind.SQUARE, p.x, p.y, p.size, p.rot); c.drawPath(shapePath, paint) }
                else -> c.drawCircle(p.x, p.y, p.size * 0.7f, paint)
            }
        }
        for (r in rings) {
            val a = (r.life / 0.45f).coerceIn(0f, 1f)
            strokePaint.color = (r.color and 0x00FFFFFF) or ((a * 220).toInt() shl 24)
            strokePaint.strokeWidth = u * 0.008f * (0.5f + a)
            c.drawCircle(r.x, r.y, r.r, strokePaint)
        }
        textPaint.textSize = u * 0.05f
        for (p in popups) {
            val a = (p.life / 0.8f).coerceIn(0f, 1f)
            textPaint.color = (p.color and 0x00FFFFFF) or ((a * 255).toInt() shl 24)
            c.drawText(p.text, p.x, p.y, textPaint)
        }
        textPaint.color = Color.WHITE
    }


    // =====================================================================
    // Hilfsfunktionen
    // =====================================================================

    private fun buildShape(kind: Kind, cx: Float, cy: Float, r: Float, rot: Float) {
        shapePath.reset()
        when (kind) {
            Kind.CIRCLE -> shapePath.addCircle(cx, cy, r, Path.Direction.CW)
            Kind.STAR -> {
                for (i in 0 until 10) {
                    val rr = if (i % 2 == 0) r else r * 0.45f
                    val a = rot + i * PI.toFloat() / 5f - PI.toFloat() / 2f
                    val x = cx + cos(a) * rr; val y = cy + sin(a) * rr
                    if (i == 0) shapePath.moveTo(x, y) else shapePath.lineTo(x, y)
                }
                shapePath.close()
            }
            Kind.DIAMOND -> {
                for (i in 0 until 4) {
                    val a = rot + i * PI.toFloat() / 2f
                    val rr = if (i % 2 == 0) r else r * 0.65f
                    val x = cx + cos(a) * rr; val y = cy + sin(a) * rr
                    if (i == 0) shapePath.moveTo(x, y) else shapePath.lineTo(x, y)
                }
                shapePath.close()
            }
            else -> {
                val n = kind.sides
                val start = rot - PI.toFloat() / 2f + if (kind == Kind.SQUARE) PI.toFloat() / 4f else 0f
                for (i in 0 until n) {
                    val a = start + i * 2f * PI.toFloat() / n
                    val x = cx + cos(a) * r; val y = cy + sin(a) * r
                    if (i == 0) shapePath.moveTo(x, y) else shapePath.lineTo(x, y)
                }
                shapePath.close()
            }
        }
    }

    private fun hsvColor(hue: Float, s: Float, v: Float): Int {
        hsv[0] = ((hue % 360f) + 360f) % 360f; hsv[1] = s; hsv[2] = v
        return Color.HSVToColor(hsv)
    }

    private fun lighten(color: Int): Int {
        val r = min(255, Color.red(color) + 70)
        val g = min(255, Color.green(color) + 70)
        val b = min(255, Color.blue(color) + 70)
        return Color.rgb(r, g, b)
    }

    private fun clamp(v: Float, lo: Float, hi: Float) = if (v < lo) lo else if (v > hi) hi else v

    private fun hash(x: Int, seed: Int): Int {
        var hh = x * 374761393 + seed * 668265263
        hh = (hh xor (hh ushr 13)) * 1274126177
        return (hh xor (hh ushr 16)) and 0x7FFFFFFF
    }

    /** Wertrauschen 0..1 mit weicher Interpolation. */
    private fun noise(x: Float, seed: Int): Float {
        val i = floor(x).toInt()
        val f = x - i
        val t = f * f * (3f - 2f * f)
        val a = (hash(i, seed) and 0xFFFF) / 65535f
        val b = (hash(i + 1, seed) and 0xFFFF) / 65535f
        return a + (b - a) * t
    }

    /** Fraktales Rauschen aus drei Oktaven, Ergebnis ca. 0..1. */
    private fun fbm(x: Float, seed: Int): Float {
        var sum = 0f; var amp = 0.6f; var freq = 1f; var norm = 0f
        for (o in 0 until 3) {
            sum += noise(x * freq, seed + o * 31) * amp
            norm += amp
            amp *= 0.5f; freq *= 2.1f
        }
        return sqrt(sum / norm)
    }
}
