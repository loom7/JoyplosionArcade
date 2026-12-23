package de.loom.shaperunner

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Typeface
import android.view.MotionEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import de.loom.shaperunner.arcade.GameHost
import de.loom.shaperunner.arcade.MiniGame
import de.loom.shaperunner.arcade.Theme
import java.time.Duration
import java.time.LocalDate
import java.time.LocalDateTime
import java.util.concurrent.ConcurrentLinkedQueue
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.random.Random

// =====================================================================
// Handflächenerkennung (Schicht vor Spiel und Menü; gleiche Logik und Namen wie im Web-Host)
// =====================================================================
private const val EDGE_MM = 9f               // Randzone: Abstand zum Bildschirmrand …
private const val EDGE_MIN_FRAC = 0.04f      // … mindestens dieser Anteil der kurzen Bildschirmseite
private const val B_MAJOR_MM = 13f           // B: große Auflage beim Aufsetzen
private const val B_OVAL_MAJOR_MM = 10f      // B: längliche Auflage ab dieser großen Achse …
private const val B_OVAL_RATIO = 1.8f        //    … und diesem Verhältnis groß/klein
private const val BOTTOM_MAJOR_MM = 19f      // Am unteren Rand tippen Daumen flach auf (z. B. Konsole in Sky Flip): dort gilt nur diese höhere Schwelle
private const val C_STAY_MM = 12f            // C: nie weiter als so weit vom Rand …
private const val C_MAJOR_MM = 15f           //    … und Auflage wächst auf diesen Wert
private const val D_REST_S = 0.6f            // D: ruht so lange …
private const val D_MOVE_MM = 2f             //    … mit weniger Bewegung als das
private const val D_MAJOR_MM = 9f            // D: Mindestauflage, falls Größen gemeldet werden
private const val D_NOSIZE_EDGE_MM = 3f      // D: sonst Startpunkt höchstens so weit vom Rand
private const val SIZE_EPS_MM = 0.01f        // Größen gelten erst als brauchbar, wenn sie sich unterscheiden

/** Zustand je Berührung. Koordinaten in Bildschirm-Pixeln, Größen in mm, Zeiten in Sekunden. */
private class PalmGuard {
    class P(var x: Float, var y: Float, var major: Float, val startEdge: Float, val inEdge: Boolean, var anchorT: Float) {
        var ax = x; var ay = y
        var stayed = true
        var ignored = false
        var slot = -1
    }

    private val ps = HashMap<Int, P>()
    private var w = 1f; private var h = 1f; private var ppm = 1f
    private var firstMajor = 0f
    private var sizesVary = false
    /** Ignorierte Berührungen, gesamt und je Regel A–D. */
    @Volatile var total = 0; private set
    val byRule = IntArray(4)

    fun screen(width: Float, height: Float, pxPerMm: Float) { w = width; h = height; ppm = pxPerMm }
    fun clear() = ps.clear()

    private fun edgeMm(x: Float, y: Float) = min(min(x, w - x), min(y, h - y)) / ppm
    private fun note(major: Float) {
        if (major <= 0f) return
        if (firstMajor <= 0f) firstMajor = major else if (abs(major - firstMajor) > SIZE_EPS_MM) sizesVary = true
    }
    private fun ignore(p: P, rule: Int) { p.ignored = true; p.slot = -1; byRule[rule]++; total++ }
    private fun freeSlot(): Int { var s = 0; while (ps.values.any { it.slot == s }) s++; return s }

    /**
     * Neue Berührung. Rückgabe: Eintrag (ignored = Handfläche). In [dropped] landen ältere Berührungen,
     * die dadurch nachträglich als Handfläche gelten (Regel D): Slot und letzte Position.
     */
    fun down(id: Int, x: Float, y: Float, major: Float, minor: Float, palm: Boolean, t: Float, dropped: MutableList<Triple<Int, Float, Float>>): P {
        ps.remove(id)
        note(major)
        val e = edgeMm(x, y)
        val inEdge = e <= max(EDGE_MM, EDGE_MIN_FRAC * min(w, h) / ppm)
        val p = P(x, y, major, e, inEdge, t)
        val bottom = (h - y) / ppm <= e + 0.01f
        val big = sizesVary && (if (bottom) major >= BOTTOM_MAJOR_MM else (major >= B_MAJOR_MM || (major >= B_OVAL_MAJOR_MM && minor > 0f && major / minor >= B_OVAL_RATIO)))
        if (palm) ignore(p, 0)
        else if (inEdge && big) ignore(p, 1)
        else {
            for (o in ps.values) {
                if (o.ignored || !o.inEdge || t - o.anchorT < D_REST_S) continue
                val rests = if (sizesVary && o.major > 0f) o.major >= D_MAJOR_MM else o.startEdge <= D_NOSIZE_EDGE_MM
                if (rests) { dropped.add(Triple(o.slot, o.x, o.y)); ignore(o, 3) }
            }
            p.slot = freeSlot()
        }
        ps[id] = p
        return p
    }

    /**
     * Bewegung. Rückgabe: Eintrag, null = unbekannt oder schon ignoriert. Wird die Berührung gerade
     * jetzt zur Handfläche, landet Slot und letzte Position in [dropped].
     */
    fun move(id: Int, x: Float, y: Float, major: Float, palm: Boolean, t: Float, dropped: MutableList<Triple<Int, Float, Float>>): P? {
        val p = ps[id] ?: return null
        if (p.ignored) return null
        note(major)
        p.major = max(p.major, major)
        if (edgeMm(x, y) > C_STAY_MM) p.stayed = false
        val rule = if (palm) 0 else if (p.inEdge && p.stayed && sizesVary && major >= (if ((h - y) / ppm <= edgeMm(x, y) + 0.01f) BOTTOM_MAJOR_MM + 2f else C_MAJOR_MM)) 2 else -1
        if (rule >= 0) { dropped.add(Triple(p.slot, p.x, p.y)); ignore(p, rule); return null }
        p.x = x; p.y = y
        val dx = (x - p.ax) / ppm; val dy = (y - p.ay) / ppm
        if (dx * dx + dy * dy >= D_MOVE_MM * D_MOVE_MM) { p.ax = x; p.ay = y; p.anchorT = t }
        return p
    }

    /** Ende der Berührung. null = nichts weitergeben. [palm] = System meldet Handfläche (FLAG_CANCELED). */
    fun end(id: Int, palm: Boolean): P? {
        val p = ps.remove(id) ?: return null
        if (p.ignored) return null
        if (palm) { byRule[0]++; total++ }
        return p
    }
}

/**
 * Joyplosion Arcade – Host für 30 tägliche Minispiele.
 * Festes 20:9-Spielfeld, Menü (Tagesspiel, Rangliste, Medaillenspiegel, Spieleübersicht),
 * Versuche pro Tag: 7 (Standard) bzw. 19 (Deutsch/English), Vorlesetest (Varianten DE/EN) ab dem 2. Versuch, Online-Bestenlisten.
 */
class GameView(context: Context) : SurfaceView(context), SurfaceHolder.Callback, Runnable, GameHost {

    // ---------- Varianten-Konfiguration ----------
    private val readLang: String = BuildConfig.READ_LANG          // "", "de", "en"
    private val readCount: Int = BuildConfig.READ_SENTENCES       // 0, 1, 2
    private val testButton: Boolean = BuildConfig.TEST_BUTTON

    // ---------- Threading ----------
    @Volatile private var surfaceReady = false
    @Volatile private var activityResumed = false
    @Volatile private var running = false
    @Volatile private var thread: Thread? = null
    private class Touch(val type: Int, val id: Int, val x: Float, val y: Float)
    private val touches = ConcurrentLinkedQueue<Touch>()
    private val palm = PalmGuard()                                  // nur im UI-Thread benutzt
    private val palmDropped = ArrayList<Triple<Int, Float, Float>>()

    private val sound = SoundEngine().apply {
        loadCheer(context.resources.openRawResource(R.raw.cheer_global))
    }
    private val prefs = context.getSharedPreferences("shaperunner", Context.MODE_PRIVATE)

    // ---------- Zustand ----------
    private enum class State { MENU, READING, PLAYING, PAUSED, OVER, ROTATE }
    private enum class Tab { TODAY, MEDALS, GAMES, BOARD }
    @Volatile private var state = State.MENU
    private var tab = Tab.TODAY
    private var boardGame = 0
    private var pickTest = false

    private var game: MiniGame? = null
    private var gameIdx = 0
    private var testRun = false
    private var roundTime = 0f
    private var globalTime = 0f
    private var overTimer = 0f
    private var readDoneTimer = -1f
    private var newLocal = false
    private var newGlobal = false
    private var shakeAmt = 0f
    private var lastToday = -1

    // ---------- GameHost ----------
    private var vw = 1f
    private var vh = 1f
    override val w: Float get() = vw
    override val h: Float get() = vh
    override val u: Float get() = min(vw, vh)
    /**
     * Taktposition für die Spiele. Die Tonausgabe meldet sie nur blockweise (alle paar Hundertstelsekunden);
     * hier läuft sie gleichmäßig mit der Bildzeit weiter und wird sanft an die Tonausgabe angeglichen.
     */
    private var smoothBeat = 0f
    private var smoothBeatOn = false
    private fun updateBeat(dt: Float) {
        val a = sound.audibleBeat()
        if (a < -0.5f) { smoothBeatOn = false; return }
        if (!smoothBeatOn || abs(a - smoothBeat) > 0.6f) { smoothBeat = a; smoothBeatOn = true; return }
        smoothBeat += dt * sound.chipBpm() / 60f
        smoothBeat += (a - smoothBeat) * min(1f, dt * 2.5f)
    }
    override val beat: Float get() = if (smoothBeatOn) smoothBeat else roundTime * 2f
    override val time: Float get() = roundTime
    override val rnd: Random = Random(System.nanoTime())
    override var score: Int = 0

    override fun addScore(n: Int) { if (state == State.PLAYING) score += n }
    override fun gameOver() { if (state == State.PLAYING) endRound() }
    override fun sfx(index: Int) {
        val g = game ?: return
        if (index in g.sfx.indices) sound.play(g.sfx[index])
    }
    override fun shake(amount: Float) { shakeAmt = max(shakeAmt, amount.coerceIn(0f, 1f)) }
    override fun burst(x: Float, y: Float, color: Int, count: Int) {
        val n = min(count, 80)
        for (i in 0 until n) {
            val k = pNext; pNext = (pNext + 1) % P_MAX
            val a = rnd.nextFloat() * 2f * PI.toFloat()
            val s = u * (0.2f + rnd.nextFloat() * 0.9f)
            pX[k] = x; pY[k] = y; pVX[k] = cos(a) * s; pVY[k] = sin(a) * s - u * 0.2f
            pLife[k] = 0.5f + rnd.nextFloat() * 0.6f; pCol[k] = color; pSize[k] = u * (0.006f + rnd.nextFloat() * 0.012f)
        }
    }
    override fun popup(x: Float, y: Float, text: String, color: Int) {
        val k = popNext; popNext = (popNext + 1) % POP_MAX
        popX[k] = x; popY[k] = y; popText[k] = text; popCol[k] = color; popLife[k] = 0.9f
    }

    // Partikel/Popups des Hosts (feste Arrays)
    private val P_MAX = 600
    private val pX = FloatArray(P_MAX); private val pY = FloatArray(P_MAX)
    private val pVX = FloatArray(P_MAX); private val pVY = FloatArray(P_MAX)
    private val pLife = FloatArray(P_MAX); private val pCol = IntArray(P_MAX); private val pSize = FloatArray(P_MAX)
    private var pNext = 0
    private val POP_MAX = 24
    private val popX = FloatArray(POP_MAX); private val popY = FloatArray(POP_MAX)
    private val popText = arrayOfNulls<String>(POP_MAX); private val popCol = IntArray(POP_MAX); private val popLife = FloatArray(POP_MAX)
    private var popNext = 0

    // ---------- Spieler, Bestwerte, Versuche ----------
    @Volatile private var playerName: String = prefs.getString("name", "") ?: ""
    /**
     * Gerätekennung: aus der ANDROID_ID abgeleitet. Sie ist für alle Apps mit demselben Signaturschlüssel auf
     * einem Gerät gleich – Standard, Deutsch und English teilen sich so einen Ranglisten-Eintrag.
     */
    private val playerTag: String = run {
        val id = try { android.provider.Settings.Secure.getString(context.contentResolver, android.provider.Settings.Secure.ANDROID_ID) } catch (e: Exception) { null }
        if (id.isNullOrEmpty()) prefs.getString("tag", null)
            ?: Integer.toHexString(Random(System.nanoTime()).nextInt(0x1000, 0xFFFF)).also { prefs.edit().putString("tag", it).apply() }
        else "d" + java.security.MessageDigest.getInstance("SHA-256").digest(id.toByteArray())
            .take(5).joinToString("") { "%02x".format(it) }
    }
    private fun bestKey(g: Int) = "best_s" + OnlineScores.storageId(g)
    private val bests = IntArray(OnlineScores.GAMES) {
        val sid = OnlineScores.storageId(it)
        prefs.getInt("best_s$sid", if (sid == it) prefs.getInt("best_g$it", 0) else 0)
    }

    init {
        de.loom.shaperunner.arcade.LoopStore.open = { name -> try { context.assets.open(name) } catch (e: Exception) { null } }
        OnlineScores.tag = playerTag
        OnlineScores.oldTag = (prefs.getString("tag", "") ?: "").let { if (it == playerTag) "" else it }
        OnlineScores.name = playerName
        OnlineScores.namePending = prefs.getBoolean("namePending", false)
        OnlineScores.bests = bests
    }
    private var seenGeneration = -1

    /** Online-Stand des Geräts übernehmen: Name und Bestwerte gelten für alle App-Varianten. */
    private fun syncOwn() {
        val gen = OnlineScores.generation
        if (gen == seenGeneration) return
        seenGeneration = gen
        val e = prefs.edit()
        val n = OnlineScores.name
        if (n != playerName) { playerName = n; e.putString("name", n) }
        e.putBoolean("namePending", OnlineScores.namePending)
        if (OnlineScores.oldTag.isEmpty() && prefs.getString("tag", "") != playerTag) e.putString("tag", playerTag)
        for (g in 0 until OnlineScores.GAMES) if (prefs.getInt(bestKey(g), 0) < bests[g]) e.putInt(bestKey(g), bests[g])
        e.apply()
    }

    private companion object { const val WAIT_MS = 180_000L }
    /** Versuche pro Tag: Standard-Variante 7, Lese-Varianten (Deutsch/English) 19. */
    /** Standard 7, Deutsch 19, Englisch 13 Versuche. */
    private val MAX_TRIES = when { BuildConfig.READ_SENTENCES <= 0 -> 7; BuildConfig.READ_LANG == "en" -> 13; else -> 19 }
    /** Nach so vielen Versuchen steigt die Zahl der Sätze: Deutsch alle 6, Englisch alle 4. */
    private val UNIT_STEP = if (BuildConfig.READ_LANG == "en") 4 else 6
    private fun today() = LocalDate.now().toString()
    private fun triesUsed(): Int = if (prefs.getString("triesDay", "") == today()) prefs.getInt("tries", 0) else 0
    private fun triesLeft() = (MAX_TRIES - triesUsed()).coerceAtLeast(0)
    private fun consumeTry(): Boolean {
        val used = triesUsed()
        if (used >= MAX_TRIES) return false
        prefs.edit().putString("triesDay", today()).putInt("tries", used + 1).apply()
        return true
    }
    /** Erstes Spiel des Tages frei, danach Vorlesetest (nur Varianten DE/EN). */
    private fun needsReading() = sentencesNow() > 0

    /** Lese-Einheiten vor dem nächsten Versuch, wenn schon [used] Runden gespielt sind (1. Runde frei, dann alle 6 Runden eine mehr). */
    private fun unitsAfter(used: Int) = if (used < 1) 0 else 1 + (used - 1) / UNIT_STEP

    /** Anzahl vorzulesender Sätze vor dem nächsten Versuch (Deutsch: Einheit = 1 Satz, Englisch: 2 Sätze). */
    private fun sentencesNow(): Int {
        if (readCount <= 0) return 0
        return readCount * unitsAfter(triesUsed())
    }

    /** Nach je 6 gelesenen Einheiten (Deutsch 6 Sätze, Englisch 12) folgt eine Pause: Deutsch nach Runde 7, 10, 13, 15 und 17; Englisch nach Runde 6, 9 und 11. */
    private fun waitNeeded(used: Int): Boolean {
        if (readCount <= 0 || used < 2 || used >= MAX_TRIES) return false
        var cum = 0
        for (k in 1 until used) cum += unitsAfter(k)
        return cum > 0 && cum % 6 == 0
    }

    /** Verbleibende Pause in Millisekunden (0 = keine). Startet die Pause, sobald sie fällig ist. */
    private fun waitLeftMs(): Long {
        val used = triesUsed()
        if (!waitNeeded(used)) return 0L
        val now = System.currentTimeMillis()
        if (prefs.getInt("waitFor", -1) != used || prefs.getString("waitDay", "") != today()) {
            prefs.edit().putInt("waitFor", used).putString("waitDay", today()).putLong("waitUntil", now + WAIT_MS).apply()
            return WAIT_MS
        }
        var until = prefs.getLong("waitUntil", 0L)
        if (until - now > WAIT_MS) { until = now + WAIT_MS; prefs.edit().putLong("waitUntil", until).apply() }   // Uhr wurde verstellt
        return max(0L, until - now)
    }

    // ---------- Spiele, Vorschaubilder ----------
    private val infos = Array(Games.COUNT) {
        val g = try { Games.factories[it]() } catch (e: Throwable) { de.loom.shaperunner.games.ShapeRunnerGame() }
        Triple(g.info.title, g.info.inspiredBy, g)
    }
    private fun themeOf(i: Int): Theme = infos[i].third.theme
    private val thumbs = arrayOfNulls<Bitmap>(Games.COUNT)
    private var thumbNext = 0

    // ---------- Vorlesetest ----------
    private val reading = ReadingTest(context, if (readLang == "en") "en-US" else "de-DE")

    // ---------- Zeichnen ----------
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER }
    private val bmpPaint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()
    private val srcR = Rect()
    private val monoFont: Typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
    private val triesFonts: Array<Typeface> = arrayOf(
        Typeface.create("serif", Typeface.BOLD_ITALIC), Typeface.create("serif", Typeface.BOLD_ITALIC),
        Typeface.create("serif", Typeface.BOLD), Typeface.create("sans-serif-condensed", Typeface.BOLD),
        Typeface.create("sans-serif-condensed", Typeface.NORMAL), Typeface.create("sans-serif-medium", Typeface.NORMAL),
        Typeface.create("sans-serif", Typeface.NORMAL), Typeface.create("sans-serif-light", Typeface.NORMAL)
    )

    // ---------- 20:9-Ansicht ----------
    private val targetAspect = 20f / 9f
    @Volatile private var screenW = 1f
    @Volatile private var screenH = 1f
    @Volatile private var offX = 0f
    @Volatile private var offY = 0f

    // ---------- Scrollen / Tippen im Menü ----------
    private var scroll = 0f
    private var scrollMax = 0f
    private var scrollVel = 0f
    private var downX = 0f; private var downY = 0f; private var lastY = 0f
    private var dragging = false
    private var touchDownMenu = false

    init {
        holder.addCallback(this)
        isFocusable = true
        // Übernahme des alten Shape-Runner-Rekords
        if (prefs.getInt("season", 1) < 3) {
            val old = prefs.getInt("best", 0)
            if (old > bests[0]) { bests[0] = old; prefs.edit().putInt(bestKey(0), old).apply() }
            prefs.edit().putInt("season", 3).apply()
        }
        OnlineScores.refreshAll()
        if (playerName.isEmpty()) post { openNameDialog() }
        setMenuSong()
    }

    // =====================================================================
    // Lebenszyklus
    // =====================================================================

    fun onActivityResume() {
        activityResumed = true
        sound.start()
        startLoopIfPossible()
        OnlineScores.refreshAll()
        if (state == State.MENU) Updater.check(context)
    }

    fun onActivityPause() {
        activityResumed = false
        stopLoop()
        sound.stop()
        if (state == State.READING) { reading.cancel(); state = State.MENU; sound.mode = SoundEngine.MODE_MENU }
    }

    override fun surfaceCreated(holder: SurfaceHolder) { surfaceReady = true; startLoopIfPossible() }
    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        synchronized(this) { setupSize(width.toFloat(), height.toFloat()) }
    }
    override fun surfaceDestroyed(holder: SurfaceHolder) { surfaceReady = false; stopLoop() }

    private fun startLoopIfPossible() {
        if (!surfaceReady || !activityResumed || running) return
        synchronized(this) { if (state == State.PLAYING) state = State.PAUSED }
        running = true
        val t = Thread(this, "GameLoop"); thread = t; t.start()
    }

    private fun stopLoop() {
        running = false
        val t = thread ?: return
        thread = null
        // Nur kurz warten (ein Bild genügt): langes Warten hält die Oberfläche beim Falten oder Drehen auf
        if (Thread.currentThread() != t) try { t.join(120) } catch (_: InterruptedException) { }
    }

    /** Spielfeld hochkant (9:20) statt quer (20:9). */
    private var logicalPortrait = false
    /** Während einer Runde bleibt die Feldgröße fest; ändert sich der Bildschirm (Falten, Drehen), wird nur skaliert. */
    private var sizeLocked = false
    @Volatile private var fieldScale = 1f
    /** Feld um 90° gedreht zeichnen (wenn das Gerät die Drehung nicht übernimmt: Spieler dreht das Gerät). */
    @Volatile private var fieldRot = false
    @Volatile private var fieldW = 1f      // Größe des Felds auf dem Bildschirm
    @Volatile private var fieldH = 1f

    private fun setupSize(nw: Float, nh: Float) {
        if (nw <= 0f || nh <= 0f) return
        screenW = nw; screenH = nh
        val a = if (logicalPortrait) 1f / targetAspect else targetAspect      // Breite : Höhe des Felds
        val upH = min(nh, nw / a)                 // Feldhöhe, wenn es aufrecht eingepasst wird
        val roH = min(nw, nh / a)                 // Feldhöhe, wenn es um 90° gedreht eingepasst wird
        fieldRot = roH > upH * 1.3f
        val fitH = if (fieldRot) roH else upH
        if (!sizeLocked) { vh = fitH; vw = fitH * a }
        fieldScale = fitH / vh
        fieldW = if (fieldRot) vh * fieldScale else vw * fieldScale
        fieldH = if (fieldRot) vw * fieldScale else vh * fieldScale
        offX = (nw - fieldW) / 2f; offY = (nh - fieldH) / 2f
    }
    private fun fx(sx: Float, sy: Float) = if (fieldRot) (sy - offY) / fieldScale else (sx - offX) / fieldScale
    private fun fy(sx: Float, sy: Float) = if (fieldRot) (offX + fieldW - sx) / fieldScale else (sy - offY) / fieldScale

    // =====================================================================

    private fun pxPerMm(): Float {
        val dm = resources.displayMetrics
        fun ok(d: Float) = if (d < 100f || d > 900f) dm.densityDpi.toFloat() else d
        return (ok(dm.xdpi) + ok(dm.ydpi)) / 2f / 25.4f
    }

    /** Typ: 0 = aufsetzen, 1 = bewegen, 2 = abheben, 3 = abgebrochen (loslassen, aber kein Tipp). */
    private fun queue(type: Int, id: Int, sx: Float, sy: Float) { touches.add(Touch(type, id, fx(sx, sy), fy(sx, sy))) }
    private fun flushDropped() {
        for ((slot, sx, sy) in palmDropped) queue(3, slot, sx, sy)
        palmDropped.clear()
    }

    override fun onTouchEvent(e: MotionEvent): Boolean {
        val a = e.actionMasked
        val ppm = pxPerMm()
        palm.screen(width.toFloat(), height.toFloat(), ppm)
        val t = (e.eventTime % 100_000_000L) / 1000f
        val canceled = e.flags and 0x20 != 0                        // FLAG_CANCELED
        fun isPalm(i: Int) = e.getToolType(i) == 5                  // TOOL_TYPE_PALM
        fun major(i: Int) = max(0f, e.getTouchMajor(i)) / ppm
        when (a) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                if (a == MotionEvent.ACTION_DOWN) palm.clear()
                val i = e.actionIndex
                val p = palm.down(e.getPointerId(i), e.getX(i), e.getY(i), major(i), max(0f, e.getTouchMinor(i)) / ppm,
                    isPalm(i) || canceled, t, palmDropped)
                flushDropped()
                if (!p.ignored) queue(0, p.slot, p.x, p.y)
            }
            MotionEvent.ACTION_MOVE -> for (i in 0 until e.pointerCount) {
                val p = palm.move(e.getPointerId(i), e.getX(i), e.getY(i), major(i), isPalm(i), t, palmDropped)
                flushDropped()
                if (p != null) queue(1, p.slot, p.x, p.y)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> {
                val i = e.actionIndex
                val bad = canceled || isPalm(i)
                val p = palm.end(e.getPointerId(i), bad)
                if (p != null) {
                    if (bad) queue(3, p.slot, p.x, p.y) else queue(2, p.slot, e.getX(i), e.getY(i))
                }
            }
            MotionEvent.ACTION_CANCEL -> {
                for (i in 0 until e.pointerCount) {
                    val p = palm.end(e.getPointerId(i), isPalm(i))
                    if (p != null) queue(3, p.slot, p.x, p.y)
                }
                palm.clear()
            }
        }
        return true
    }

    private fun handleTouches() {
        while (true) {
            val t = touches.poll() ?: break
            when (state) {
                State.PLAYING -> {
                    val g = game ?: continue
                    if (awaitStart) { if (t.type == 0) reallyStart(); continue }
                    try {
                        when (t.type) { 0 -> g.touchDown(t.id, t.x, t.y); 1 -> g.touchMove(t.id, t.x, t.y); else -> g.touchUp(t.id, t.x, t.y) }
                    } catch (ex: Exception) { crash(ex) }
                }
                State.PAUSED -> if (t.type == 0) { state = State.PLAYING; sound.mode = if (awaitStart) SoundEngine.MODE_PAUSE else SoundEngine.MODE_PLAY }
                State.OVER -> if (t.type == 0 && overTimer > 0.8f) toMenu()
                State.READING -> if (t.type == 0) readingTap(t.x, t.y)
                State.MENU -> menuTouch(t)
                State.ROTATE -> { }
            }
        }
    }

    private fun menuTouch(t: Touch) {
        if (Updater.blocking) {
            // Pflicht-Update: nur „erneut versuchen“ ist möglich
            if (t.type == 0) post { Updater.retry(context) }
            return
        }
        val slop = u * 0.02f
        when (t.type) {
            0 -> { touchDownMenu = true; dragging = false; downX = t.x; downY = t.y; lastY = t.y; scrollVel = 0f }
            1 -> if (touchDownMenu) {
                if (!dragging && abs(t.y - downY) > slop && inPanel(downX, downY)) dragging = true
                if (dragging) {
                    val dy = t.y - lastY
                    scroll = (scroll - dy).coerceIn(0f, scrollMax)
                    scrollVel = -dy * 60f
                }
                lastY = t.y
            }
            2 -> {
                if (touchDownMenu && !dragging) menuTap(downX, downY)
                touchDownMenu = false
            }
            3 -> touchDownMenu = false      // abgebrochen oder Handfläche: kein Tipp
        }
    }

    // ---------- Layout (Spielfeld-Koordinaten) ----------
    private fun cardL() = w * 0.02f
    private fun cardR() = w * 0.33f
    /** Die Spieleübersicht wird im Vollbild gezeigt (Schließen: X, Zurück-Taste). */
    private fun fullGrid() = tab == Tab.GAMES
    private fun panelL() = if (fullGrid()) w * 0.015f else w * 0.35f
    private fun panelR() = if (fullGrid()) w * 0.985f else w * 0.82f
    private fun panelT() = if (fullGrid()) h * 0.03f else h * 0.24f
    private fun panelB() = if (fullGrid()) h * 0.98f else h * 0.97f
    private fun closeBtn() = RectF(panelR() - u * 0.10f, panelT() + u * 0.004f, panelR() - u * 0.012f, panelT() + u * 0.056f)

    @Volatile private var backRequested = false

    /**
     * Zurück-Taste: schließt die Spieleübersicht, führt aus der Einzelrangliste zurück und beendet einen
     * Testlauf. true = wird verarbeitet (die eigentliche Arbeit erledigt der Spiel-Thread).
     */
    fun onBack(): Boolean {
        val handles = (state == State.MENU && (tab == Tab.GAMES || tab == Tab.BOARD)) ||
            (testRun && (state == State.PLAYING || state == State.PAUSED || state == State.OVER))
        if (handles) backRequested = true
        return handles
    }

    private fun handleBack() {
        backRequested = false
        if (state == State.MENU) {
            when (tab) {
                Tab.GAMES -> { tab = Tab.TODAY; pickTest = false; scroll = 0f; sfxUi() }
                Tab.BOARD -> { tab = Tab.GAMES; scroll = 0f; sfxUi() }
                else -> { }
            }
        } else if (testRun) {
            toMenu()
            tab = Tab.GAMES; pickTest = true; scroll = 0f          // zurück in die Vollbild-Übersicht
        }
    }
    private fun tabsT() = h * 0.15f
    private fun inPanel(x: Float, y: Float) = x in panelL()..panelR() && y in panelT()..panelB()

    private fun startBtn() = RectF(cardL() + u * 0.02f, h * 0.70f, cardR() - u * 0.02f, h * 0.84f)
    private fun nameBtn() = RectF(cardL(), h * 0.87f, if (testButton) w * 0.17f else cardR(), h * 0.97f)
    private fun testBtn() = RectF(w * 0.18f, h * 0.87f, cardR(), h * 0.97f)

    private fun menuTap(x: Float, y: Float) {
        val today = Games.todayIndex()
        if (fullGrid()) {
            // Vollbild-Übersicht: nur Schließen und Spielauswahl
            if (closeBtn().contains(x, y)) { tab = Tab.TODAY; pickTest = false; scroll = 0f; sfxUi(); return }
            val g = gridHit(x, y)
            if (g >= 0) {
                if (pickTest) startRound(g, test = true) else { boardGame = g; tab = Tab.BOARD; scroll = 0f }
                sfxUi()
            }
            return
        }
        // Tabs
        if (y in tabsT()..panelT() - u * 0.01f && x in panelL()..panelR()) {
            val tw = (panelR() - panelL()) / 3f
            val i = ((x - panelL()) / tw).toInt().coerceIn(0, 2)
            tab = arrayOf(Tab.TODAY, Tab.MEDALS, Tab.GAMES)[i]
            pickTest = false; scroll = 0f; scrollVel = 0f
            sfxUi()
            return
        }
        if (startBtn().contains(x, y)) { tryStart(today); return }
        if (nameBtn().contains(x, y)) { post { openNameDialog() }; return }
        if (testButton && testBtn().contains(x, y)) {
            tab = Tab.GAMES; pickTest = true; scroll = 0f; sfxUi(); return
        }
        if (inPanel(x, y)) {
            when (tab) {
                Tab.GAMES -> {
                    val g = gridHit(x, y)
                    if (g >= 0) {
                        if (pickTest) startRound(g, test = true)
                        else { boardGame = g; tab = Tab.BOARD; scroll = 0f }
                        sfxUi()
                    }
                }
                Tab.BOARD -> {
                    // Kopfzeile: links zurück, rechts (Standard) testen
                    if (y < panelT() + u * 0.08f) {
                        if (x < panelL() + (panelR() - panelL()) * 0.3f) { tab = Tab.GAMES; scroll = 0f; sfxUi() }
                        else if (testButton && x > panelR() - (panelR() - panelL()) * 0.3f) startRound(boardGame, test = true)
                    }
                }
                else -> { }
            }
        }
    }

    private fun sfxUi() = sound.play(UI_CLICK)
    private val UI_CLICK = de.loom.shaperunner.arcade.SfxDef(de.loom.shaperunner.arcade.Wave.PULSE25, 900f, 1300f, 0.05f, 0.12f)
    private val UI_DENY = de.loom.shaperunner.arcade.SfxDef(de.loom.shaperunner.arcade.Wave.PULSE50, 220f, 140f, 0.25f, 0.2f)
    private val UI_OK = de.loom.shaperunner.arcade.SfxDef(de.loom.shaperunner.arcade.Wave.PULSE25, 523f, 523f, 0.45f, 0.22f, arp = intArrayOf(0, 4, 7, 12))
    private val UI_WORD = de.loom.shaperunner.arcade.SfxDef(de.loom.shaperunner.arcade.Wave.SINE, 880f, 1320f, 0.08f, 0.15f)

    private var denyFlash = 0f
    private var waitFlash = 0f

    private fun tryStart(g: Int) {
        if (triesLeft() <= 0) { denyFlash = 1.5f; sound.play(UI_DENY); return }
        if (waitLeftMs() > 0L) { waitFlash = 1f; sound.play(UI_DENY); return }
        if (needsReading()) startReading(g) else if (consumeTry()) startRound(g, test = false)
    }

    // =====================================================================
    // Vorlesetest
    // =====================================================================

    private var readGame = 0
    private var lastWordIdx = 0
    @Volatile private var micMissing = false

    private fun startReading(g: Int) {
        readGame = g
        reading.prepare()
        state = State.READING
        readDoneTimer = -1f
        lastWordIdx = 0
        sound.mode = SoundEngine.MODE_TEST       // Musik wie ein Tonband herunterdrehen
        val sentences = pickSentences(g)
        post {
            val act = context as? MainActivity
            if (context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                micMissing = true
                act?.requestMic()
            } else {
                micMissing = false
            }
            reading.start(sentences)
        }
    }

    /** Wird von MainActivity nach der Berechtigungsabfrage aufgerufen (UI-Thread). */
    fun onMicPermission(granted: Boolean) {
        micMissing = !granted
        if (granted && state == State.READING) { reading.cancel(); reading.start(pickSentences(readGame)) }
    }

    private val sentenceCache = HashMap<String, List<String>>()

    private fun pickSentences(g: Int): List<String> {
        val key = infos[g].third.info.key
        val lang = readLang.ifEmpty { "de" }
        var list = sentenceCache.getOrPut("$lang/$key") { ReadingTest.loadSentences(context, lang, key) }
        if (list.isEmpty()) {
            // Ersatz: Sätze eines anderen Spiels
            for (i in 0 until Games.COUNT) {
                val k = infos[(g + i) % Games.COUNT].third.info.key
                list = sentenceCache.getOrPut("$lang/$k") { ReadingTest.loadSentences(context, lang, k) }
                if (list.isNotEmpty()) break
            }
        }
        if (list.isEmpty()) return listOf(if (lang == "en") "Let us play a game together today." else "Heute spielen wir zusammen ein Spiel.")
        val pk = "sent_${lang}_$key"
        val start = prefs.getInt(pk, 0)
        val n = max(1, sentencesNow())
        prefs.edit().putInt(pk, start + n).apply()
        return List(n) { list[(start + it) % list.size] }
    }

    private fun readingCancelRect() = RectF(w * 0.05f, h * 0.84f, w * 0.27f, h * 0.95f)

    private fun readingTap(x: Float, y: Float) {
        if (readingCancelRect().contains(x, y)) {
            post { reading.cancel() }
            state = State.MENU
            sound.mode = SoundEngine.MODE_MENU   // Tonband läuft wieder an
            sfxUi()
        }
    }

    private fun updateReading(dt: Float) {
        val cur = reading.current
        if (cur > lastWordIdx) { sound.play(UI_WORD); lastWordIdx = cur }
        if (reading.done && reading.active && reading.words.isNotEmpty() && readDoneTimer < 0f) { readDoneTimer = 0f; sound.play(UI_OK) }
        if (readDoneTimer >= 0f) {
            readDoneTimer += dt
            if (readDoneTimer > 1.3f) {
                post { reading.cancel() }
                if (consumeTry()) startRound(readGame, test = false) else toMenu()
            }
        }
    }

    // =====================================================================
    // Runden
    // =====================================================================

    // Hochkant-Spiele: erst drehen, dann starten
    private var pendingInst: MiniGame? = null
    private var pendingIdx = 0
    private var pendingTest = false
    private var rotateTimer = 0f
    private fun isPortraitNow() = screenH > screenW

    /** Bildschirm ist ein langes Querformat (Handy quer) bzw. langes Hochformat – bei fast quadratischen Schirmen (aufgeklapptes Fold) beides nicht. */
    private fun wideLandscape() = screenW > screenH * 1.4f
    private fun tallPortrait() = screenH > screenW * 1.4f
    /** Runde wartet auf den ersten Tipp („Tippen zum Starten“), damit man das Gerät in Ruhe greifen kann. */
    private var awaitStart = false

    private fun startRound(g: Int, test: Boolean) {
        val inst = try { Games.factories[g]() } catch (ex: Throwable) { null } ?: return
        // Hochkant-Spiel auf einem quer gehaltenen Handy: Bildschirm drehen. Auf fast quadratischen
        // Bildschirmen passt das Feld ohne Drehung; dreht das Gerät nicht mit, wird das Feld selbst gedreht.
        val needTurn = (inst.portrait && wideLandscape()) || (!inst.portrait && tallPortrait())
        if (needTurn) {
            pendingInst = inst; pendingIdx = g; pendingTest = test; rotateTimer = 0f
            state = State.ROTATE
            val p = inst.portrait
            post { (context as? MainActivity)?.setPortrait(p) }
            return
        }
        beginRound(inst, g, test)
    }

    private fun beginRound(inst: MiniGame, g: Int, test: Boolean) {
        // Feldgröße für diese Runde festlegen (bleibt bis zum Ende der Runde gleich)
        sizeLocked = false; logicalPortrait = inst.portrait
        setupSize(screenW, screenH)
        sizeLocked = true
        inst.host = this
        game = inst; gameIdx = g; testRun = test
        score = 0; roundTime = 0f; shakeAmt = 0f
        for (i in 0 until P_MAX) pLife[i] = 0f
        for (i in 0 until POP_MAX) popLife[i] = 0f
        touches.clear()
        try { inst.reset() } catch (ex: Exception) { crash(ex); return }
        // Erst nach einem Tipp geht es los; bis dahin steht das Spiel, die Menümusik läuft gedämpft weiter
        awaitStart = true
        state = State.PLAYING
        sound.mode = SoundEngine.MODE_PAUSE
    }

    /** Der erste Tipp startet die Runde wirklich: Spiel frisch aufsetzen, Musik des Spiels von vorn. */
    private fun reallyStart() {
        val inst = game ?: return
        awaitStart = false
        score = 0; roundTime = 0f; shakeAmt = 0f
        touches.clear()
        try { inst.reset() } catch (ex: Exception) { crash(ex); return }
        sound.setSong(inst.song)
        smoothBeatOn = false
        sound.intensity = 0f; sound.speedFactor = 1f; sound.score = 0
        sound.mode = SoundEngine.MODE_PLAY
    }

    private fun endRound() {
        state = State.OVER
        overTimer = 0f
        sound.mode = SoundEngine.MODE_OVER
        newLocal = false; newGlobal = false
        if (testRun) return
        waitLeftMs()                              // fällige Pause beginnt mit dem Ende der Runde
        val g = gameIdx
        newGlobal = OnlineScores.isLoaded(g) && score > 0 && score > OnlineScores.topScore(g)
        newLocal = score > bests[g]
        when {
            newGlobal -> sound.trigger(SoundEngine.SFX_RECORD_GLOBAL)
            newLocal -> sound.trigger(SoundEngine.SFX_RECORD_LOCAL)
        }
        if (score > bests[g]) { bests[g] = score; prefs.edit().putInt(bestKey(g), score).apply() }
        if (playerName.isNotEmpty() && bests[g] > 0) OnlineScores.submit(g)
    }

    private var crashMsg = ""
    private fun crash(ex: Exception) {
        crashMsg = "Fehler im Spiel: " + (ex.javaClass.simpleName)
        if (state == State.PLAYING) endRound()
    }

    private fun toMenu() {
        game = null; awaitStart = false
        val wasPortrait = logicalPortrait
        sizeLocked = false; logicalPortrait = false
        setupSize(screenW, screenH)
        if (wasPortrait || tallPortrait()) post { (context as? MainActivity)?.setPortrait(false) }
        if (tallPortrait()) {
            pendingInst = null; rotateTimer = 0f
            state = State.ROTATE
        } else state = State.MENU
        tab = if (testRun) Tab.BOARD else Tab.TODAY
        if (testRun) boardGame = gameIdx
        scroll = 0f; centerOwn = true
        setMenuSong()
        sound.mode = SoundEngine.MODE_MENU
        OnlineScores.refreshAll()
        Updater.check(context)                    // nach jeder Runde (höchstens alle 10 Minuten) auf Updates prüfen
    }

    private fun setMenuSong() {
        val t = Games.todayIndex()
        lastToday = t
        sound.setSong(infos[t].third.song)
        sound.intensity = 0.15f; sound.speedFactor = 1f
    }

    private fun openNameDialog() {
        val act = context as? MainActivity ?: return
        act.askName(playerName) { newName ->
            playerName = newName
            prefs.edit().putString("name", newName).putBoolean("namePending", true).apply()
            OnlineScores.rename(newName)
        }
    }

    // =====================================================================
    // Schleife
    // =====================================================================

    override fun run() {
        var last = System.nanoTime()
        val me = Thread.currentThread()
        while (running && thread === me) {
            val now = System.nanoTime()
            val dt = min((now - last) / 1_000_000_000f, 1f / 30f)
            last = now
            val canvas: Canvas? = try { holder.lockHardwareCanvas() } catch (_: Exception) { null }
            if (canvas == null) { try { Thread.sleep(16) } catch (_: InterruptedException) { }; continue }
            try {
                synchronized(this) {
                    update(dt)
                    render(canvas)
                }
            } finally {
                try { holder.unlockCanvasAndPost(canvas) } catch (_: Exception) { }
            }
        }
    }

    private fun update(dt: Float) {
        globalTime += dt
        syncOwn()
        if (backRequested) handleBack()
        handleTouches()
        updateBeat(dt)
        when (state) {
            State.PLAYING -> if (!awaitStart) {
                roundTime += dt
                val g = game
                if (g != null) {
                    try { g.update(dt) } catch (ex: Exception) { crash(ex) }
                    val inten = try { g.intensity().coerceIn(0f, 1f) } catch (_: Exception) { 0f }
                    sound.intensity = inten
                    sound.speedFactor = 1f + inten * 1.8f
                    sound.score = score
                }
            }
            State.OVER -> { overTimer += dt; if (overTimer > 4f) toMenu() }
            State.READING -> updateReading(dt)
            State.MENU -> {
                if (!dragging && abs(scrollVel) > 1f) {
                    scroll = (scroll + scrollVel * dt).coerceIn(0f, scrollMax)
                    scrollVel *= kotlin.math.exp(-dt * 4f)
                }
                if (Games.todayIndex() != lastToday) setMenuSong()
                makeNextThumb()
            }
            State.PAUSED -> { }
            State.ROTATE -> {
                rotateTimer += dt
                val inst = pendingInst
                if (inst != null) {
                    val turned = if (inst.portrait) !wideLandscape() else !tallPortrait()
                    if ((turned && rotateTimer > 0.25f) || rotateTimer > 1.5f) { pendingInst = null; beginRound(inst, pendingIdx, pendingTest) }
                } else if (!tallPortrait() || rotateTimer > 1.5f) state = State.MENU
            }
        }
        // Partikel & Popups
        for (i in 0 until P_MAX) if (pLife[i] > 0f) {
            pLife[i] -= dt; pVY[i] += u * 1.6f * dt
            pX[i] += pVX[i] * dt; pY[i] += pVY[i] * dt
        }
        for (i in 0 until POP_MAX) if (popLife[i] > 0f) { popLife[i] -= dt; popY[i] -= u * 0.12f * dt }
        shakeAmt = max(0f, shakeAmt - dt * 2.5f)
        denyFlash = max(0f, denyFlash - dt)
        waitFlash = max(0f, waitFlash - dt)
    }

    // ---------- Vorschaubilder (ein Bild pro Frame) ----------
    private inner class PreviewHost(override val w: Float, override val h: Float) : GameHost {
        override val u: Float get() = min(w, h)
        override var time = 0f
        override val rnd = Random(7)
        override var score = 0
        override fun addScore(n: Int) {}
        override fun gameOver() {}
        override fun sfx(index: Int) {}
        override fun shake(amount: Float) {}
        override fun burst(x: Float, y: Float, color: Int, count: Int) {}
        override fun popup(x: Float, y: Float, text: String, color: Int) {}
    }

    private fun makeNextThumb() {
        if (thumbNext >= Games.COUNT || vw < 10f) return
        val i = thumbNext++
        try {
            val g = Games.factories[i]()
            val tw = if (g.portrait) 198 else 440; val th = if (g.portrait) 440 else 198
            val bmp = Bitmap.createBitmap(tw, th, Bitmap.Config.ARGB_8888)
            val ph = PreviewHost(tw.toFloat(), th.toFloat())
            g.host = ph
            g.reset()
            for (k in 0 until 45) { ph.time += 1f / 30f; g.update(1f / 30f) }
            g.render(Canvas(bmp))
            thumbs[i] = bmp
        } catch (_: Throwable) {
            thumbs[i] = null
        }
    }

    // =====================================================================
    // Zeichnen
    // =====================================================================

    private fun withAlpha(c: Int, a: Int) = (c and 0x00FFFFFF) or (a.coerceIn(0, 255) shl 24)

    private fun render(c: Canvas) {
        c.save()
        if (fieldRot) { c.translate(offX + fieldW, offY); c.rotate(90f) } else c.translate(offX, offY)
        c.scale(fieldScale, fieldScale)
        c.clipRect(0f, 0f, w, h)
        when (state) {
            State.MENU -> drawMenu(c)
            State.READING -> drawReading(c)
            State.ROTATE -> c.drawColor(Color.BLACK)
            else -> drawGameScreen(c)
        }
        c.restore()
        drawBars(c)
    }

    private fun drawGameScreen(c: Canvas) {
        val g = game
        c.save()
        if (shakeAmt > 0f) {
            val m = shakeAmt * shakeAmt * u * 0.03f
            c.translate((rnd.nextFloat() - 0.5f) * m, (rnd.nextFloat() - 0.5f) * m)
        }
        if (g != null) {
            try { g.render(c) } catch (ex: Exception) { c.drawColor(Color.BLACK); crash(ex) }
        } else c.drawColor(Color.BLACK)
        // Partikel & Popups
        paint.style = Paint.Style.FILL
        for (i in 0 until P_MAX) if (pLife[i] > 0f) {
            paint.color = withAlpha(pCol[i], (min(1f, pLife[i] * 2f) * 255).toInt())
            c.drawCircle(pX[i], pY[i], pSize[i], paint)
        }
        val th = g?.theme
        text.typeface = th?.font ?: monoFont
        text.textAlign = Paint.Align.CENTER
        text.textSize = u * 0.045f
        for (i in 0 until POP_MAX) if (popLife[i] > 0f) {
            text.color = withAlpha(popCol[i], (min(1f, popLife[i] * 2f) * 255).toInt())
            c.drawText(popText[i] ?: "", popX[i], popY[i], text)
        }
        c.restore()

        // Punkteanzeige
        if (th != null) {
            text.typeface = th.font
            text.textSize = u * 0.085f
            text.color = withAlpha(Color.BLACK, 110)
            c.drawText(score.toString(), w / 2f + u * 0.005f, u * 0.105f, text)
            text.color = th.accent
            c.drawText(score.toString(), w / 2f, u * 0.1f, text)
        }
        if (testRun) {
            text.textSize = u * 0.03f; text.textAlign = Paint.Align.LEFT; text.color = Color.WHITE; text.typeface = monoFont
            c.drawText("TESTMODUS – zählt nicht", u * 0.04f, u * 0.06f, text)
            text.textAlign = Paint.Align.CENTER
        } else drawTries(c, false)

        when (state) {
            State.PAUSED -> {
                dim(c, 140)
                text.typeface = th?.font ?: monoFont; text.color = Color.WHITE
                text.textSize = u * 0.1f; c.drawText("PAUSE", w / 2f, h * 0.48f, text)
                text.textSize = u * 0.04f; c.drawText("Tippen zum Weiterspielen", w / 2f, h * 0.6f, text)
            }
            State.OVER -> drawOver(c, th)
            else -> if (awaitStart && g != null) {
                // Startbildschirm der Runde: erst nach einem Tipp geht es los
                dim(c, 150)
                text.typeface = th?.font ?: monoFont; text.textAlign = Paint.Align.CENTER
                text.color = th?.accent ?: Color.WHITE
                text.textSize = min(u * 0.085f, w * 0.085f); c.drawText(g.info.title.uppercase(), w / 2f, h * 0.36f, text)
                text.color = Color.WHITE; text.typeface = monoFont
                val how = if (readLang == "en") g.info.howToEn else g.info.howToDe
                text.textSize = min(u * 0.034f, w * 0.9f / max(1, how.length) * 1.75f)
                c.drawText(how, w / 2f, h * 0.47f, text)
                val pulse = 0.75f + 0.25f * sin(globalTime * 5f)
                text.typeface = th?.font ?: monoFont
                text.color = withAlpha(0xFFF9F002.toInt(), (255 * pulse).toInt())
                text.textSize = min(u * 0.07f, w * 0.07f)
                c.drawText(if (readLang == "en") "TAP TO START" else "TIPPEN ZUM STARTEN", w / 2f, h * 0.64f, text)
            }
        }
    }

    private fun drawOver(c: Canvas, th: Theme?) {
        dim(c, (min(1f, overTimer * 2f) * 150).toInt())
        val font = th?.font ?: monoFont
        text.typeface = font
        text.color = th?.accent2 ?: Color.WHITE
        text.textSize = u * 0.11f
        c.drawText("GAME OVER", w / 2f, h * 0.34f, text)
        text.color = Color.WHITE
        text.textSize = u * 0.055f
        c.drawText("Punkte: $score", w / 2f, h * 0.46f, text)
        if (newGlobal || newLocal) {
            val pulse = 0.6f + 0.4f * sin(globalTime * 10f)
            text.textSize = u * (if (newGlobal) 0.075f else 0.06f)
            text.color = withAlpha(th?.accent ?: Color.YELLOW, (255 * pulse).toInt())
            c.drawText(if (newGlobal) "NEUER WELTREKORD!" else "NEUER PERSÖNLICHER REKORD!", w / 2f, h * 0.58f, text)
        }
        text.textSize = u * 0.035f
        text.color = Color.WHITE
        val line = when {
            testRun -> "Testlauf – wird nicht gewertet"
            crashMsg.isNotEmpty() -> crashMsg
            playerName.isEmpty() -> "Namen festlegen, um online mitzuspielen"
            OnlineScores.loading -> "Rangliste wird aktualisiert …"
            OnlineScores.rankOfOwn(gameIdx) > 0 -> "Online-Platz ${OnlineScores.rankOfOwn(gameIdx)} · Dein Rekord ${bests[gameIdx]}"
            else -> "Dein Rekord: ${bests[gameIdx]}"
        }
        c.drawText(line, w / 2f, h * 0.68f, text)
        if (overTimer > 0.8f) {
            text.textSize = u * 0.03f; text.color = withAlpha(Color.WHITE, 180)
            c.drawText("Tippen für das Menü", w / 2f, h * 0.78f, text)
        }
    }

    // ---------- Menü ----------
    private var centerOwn = true

    private fun drawMenu(c: Canvas) {
        val ti = Games.todayIndex()
        val th = themeOf(ti)
        c.drawColor(th.bg)
        // dezente Diagonalstreifen
        stroke.color = withAlpha(th.accent, 18); stroke.strokeWidth = u * 0.03f
        val off = (globalTime * u * 0.03f) % (u * 0.12f)
        var x = -h + off
        while (x < w) { c.drawLine(x, h, x + h, 0f, stroke); x += u * 0.12f }

        if (fullGrid()) {
            drawGrid(c, th, ti)
            // Schließen-Knopf
            val cb = closeBtn()
            paint.style = Paint.Style.FILL; paint.color = withAlpha(Color.BLACK, 160)
            c.drawRoundRect(cb, u * 0.015f, u * 0.015f, paint)
            stroke.color = th.accent; stroke.strokeWidth = u * 0.006f
            c.drawRoundRect(cb, u * 0.015f, u * 0.015f, stroke)
            val m = u * 0.012f; val cxm = cb.centerX(); val cym = cb.centerY(); val k = cb.height() / 2f - m
            c.drawLine(cxm - k, cym - k, cxm + k, cym + k, stroke); c.drawLine(cxm - k, cym + k, cxm + k, cym - k, stroke)
            if (Updater.blocking) drawUpdate(c, th)
            return
        }
        // Kopfzeile
        text.typeface = th.font; text.textAlign = Paint.Align.LEFT
        text.textSize = u * 0.06f; text.color = th.accent
        c.drawText("JOYPLOSION ARCADE", cardL(), h * 0.09f, text)
        text.textSize = u * 0.028f; text.color = th.text
        val variant = when (readLang) { "de" -> "Deutsch"; "en" -> "English"; else -> "Standard" }
        c.drawText("Spiel des Tages · Tag ${ti + 1} von ${Games.COUNT} · $variant", cardL(), h * 0.135f, text)

        drawTodayCard(c, ti, th)
        drawTabs(c, th)
        when (tab) {
            Tab.TODAY -> drawScoreList(c, th, ti, "HEUTE: " + infos[ti].first.uppercase())
            Tab.MEDALS -> drawMedals(c, th)
            Tab.GAMES -> drawGrid(c, th, ti)
            Tab.BOARD -> drawScoreList(c, th, boardGame, infos[boardGame].first.uppercase(), header = true)
        }
        drawTries(c, true)
        if (denyFlash > 0f) {
            text.textAlign = Paint.Align.CENTER; text.typeface = th.font
            text.textSize = u * 0.04f; text.color = withAlpha(0xFFFF3030.toInt(), (min(1f, denyFlash) * 255).toInt())
            c.drawText("KEINE VERSUCHE MEHR FÜR HEUTE", (cardL() + cardR()) / 2f, h * 0.66f, text)
        } else if (triesLeft() > 0) {
            val wl = waitLeftMs()
            if (wl > 0L) {
                // Pausenzeit groß oben rechts, direkt über der Anzahl der Versuche
                val sec = ((wl + 999L) / 1000L).toInt()
                val px = w * 0.91f
                val col = if (waitFlash > 0f) 0xFFFF3030.toInt() else 0xFFF9F002.toInt()
                paint.style = Paint.Style.FILL; paint.color = withAlpha(Color.BLACK, 170)
                c.drawRoundRect(px - u * 0.14f, h * 0.12f, px + u * 0.14f, h * 0.31f, u * 0.02f, u * 0.02f, paint)
                paint.style = Paint.Style.STROKE; paint.strokeWidth = u * 0.005f; paint.color = col
                c.drawRoundRect(px - u * 0.14f, h * 0.12f, px + u * 0.14f, h * 0.31f, u * 0.02f, u * 0.02f, paint)
                paint.style = Paint.Style.FILL
                text.textAlign = Paint.Align.CENTER; text.typeface = monoFont; text.color = col
                text.textSize = u * 0.032f
                c.drawText("PAUSE", px, h * 0.175f, text)
                text.textSize = u * (0.085f + 0.012f * waitFlash)
                c.drawText("${sec / 60}:${(sec % 60).toString().padStart(2, '0')}", px, h * 0.275f, text)
            }
        }
        // Versionsanzeige
        text.textAlign = Paint.Align.RIGHT; text.typeface = monoFont; text.textSize = u * 0.02f; text.color = withAlpha(th.text, 130)
        c.drawText("v" + BuildConfig.VERSION_NAME + (if (palm.total > 0) " · H ${palm.total}" else ""), w - u * 0.02f, h * 0.99f, text)
        if (Updater.blocking) drawUpdate(c, th)
    }

    private fun drawUpdate(c: Canvas, th: Theme) {
        dim(c, 225)
        text.textAlign = Paint.Align.CENTER; text.typeface = th.font
        text.color = th.accent; text.textSize = u * 0.09f
        val checking = Updater.state == Updater.State.IDLE || Updater.state == Updater.State.CHECKING || Updater.state == Updater.State.OFFLINE
        c.drawText(if (checking) "VERSIONSPRÜFUNG" else "UPDATE", w / 2f, h * 0.36f, text)
        text.color = Color.WHITE; text.textSize = u * 0.04f
        val line = when (Updater.state) {
            Updater.State.IDLE, Updater.State.CHECKING -> "Version wird geprüft …"
            Updater.State.OFFLINE -> "Keine Verbindung – ohne Versionsprüfung kein Spiel. Tippen für neuen Versuch"
            Updater.State.DOWNLOADING -> "Neue Version wird geladen … ${(Updater.progress * 100).toInt()} %"
            Updater.State.INSTALLING -> "Wird installiert …"
            Updater.State.NEEDS_CONFIRM -> "Bitte die Installation bestätigen – tippen, um den Dialog zu öffnen"
            else -> Updater.message + " – tippen für neuen Versuch"
        }
        c.drawText(line, w / 2f, h * 0.5f, text)
        if (Updater.state == Updater.State.DOWNLOADING) {
            paint.style = Paint.Style.FILL; paint.color = withAlpha(Color.WHITE, 60)
            c.drawRect(w * 0.25f, h * 0.58f, w * 0.75f, h * 0.61f, paint)
            paint.color = th.accent
            c.drawRect(w * 0.25f, h * 0.58f, w * 0.25f + w * 0.5f * Updater.progress, h * 0.61f, paint)
        }
        text.textSize = u * 0.026f; text.color = withAlpha(Color.WHITE, 170)
        if (!checking) c.drawText("Nach dem Update startet die App neu. Beim ersten Mal fragt Android, ob diese App Apps installieren darf.", w / 2f, h * 0.72f, text)
    }

    private fun panelBox(c: Canvas, th: Theme, l: Float, t: Float, r: Float, b: Float) {
        paint.style = Paint.Style.FILL; paint.color = th.panel
        rect.set(l, t, r, b); c.drawRoundRect(rect, u * 0.02f, u * 0.02f, paint)
        stroke.color = withAlpha(th.accent, 170); stroke.strokeWidth = u * 0.004f
        c.drawRoundRect(rect, u * 0.02f, u * 0.02f, stroke)
    }

    private fun drawThumb(c: Canvas, i: Int, l: Float, t: Float, r: Float, b: Float) {
        val bmp = thumbs[i]
        if (bmp != null) {
            srcR.set(0, 0, bmp.width, bmp.height)
            if (bmp.height > bmp.width) {
                // Hochkant-Vorschau: mittig einpassen
                paint.style = Paint.Style.FILL; paint.color = themeOf(i).bg
                c.drawRect(l, t, r, b, paint)
                val bw = (b - t) * bmp.width / bmp.height
                rect.set((l + r) / 2f - bw / 2f, t, (l + r) / 2f + bw / 2f, b)
            } else rect.set(l, t, r, b)
            c.drawBitmap(bmp, srcR, rect, bmpPaint)
        } else {
            paint.style = Paint.Style.FILL; paint.color = themeOf(i).bg
            c.drawRect(l, t, r, b, paint)
            text.textAlign = Paint.Align.CENTER; text.textSize = (b - t) * 0.18f; text.color = themeOf(i).accent
            text.typeface = themeOf(i).font
            c.drawText("…", (l + r) / 2f, (t + b) / 2f, text)
        }
    }

    private fun drawTodayCard(c: Canvas, ti: Int, th: Theme) {
        panelBox(c, th, cardL(), tabsT(), cardR(), h * 0.85f)
        val l = cardL() + u * 0.02f; val r = cardR() - u * 0.02f
        val tt = tabsT() + u * 0.02f
        val tb = tt + (r - l) * 9f / 20f
        drawThumb(c, ti, l, tt, r, tb)
        val g = infos[ti].third
        text.typeface = th.font; text.textAlign = Paint.Align.LEFT
        text.color = th.accent; text.textSize = u * 0.05f
        c.drawText(g.info.title, l, tb + u * 0.06f, text)
        text.color = th.text; text.textSize = u * 0.024f
        c.drawText("nach " + g.info.inspiredBy, l, tb + u * 0.095f, text)
        val how = if (readLang == "en") g.info.howToEn else g.info.howToDe
        var y = tb + u * 0.135f
        for (line in wrap(how, r - l, u * 0.026f, th.font).take(3)) { c.drawText(line, l, y, text); y += u * 0.032f }
        text.color = th.accent2; text.textSize = u * 0.028f
        c.drawText("Dein Rekord: ${bests[ti]}", l, h * 0.68f, text)

        // Start-Knopf
        val sb = startBtn()
        val left = triesLeft()
        val pulse = 0.85f + 0.15f * sin(globalTime * 4f)
        paint.style = Paint.Style.FILL
        paint.color = if (left > 0) withAlpha(th.accent, (255 * pulse).toInt()) else withAlpha(Color.GRAY, 160)
        c.drawRoundRect(sb, u * 0.025f, u * 0.025f, paint)
        text.textAlign = Paint.Align.CENTER; text.color = th.bg; text.textSize = u * 0.045f
        val label = when {
            left <= 0 -> "MORGEN WIEDER"
            needsReading() -> if (readLang == "en") "▶ VORLESEN & START" else "▶ VORLESEN & START"
            else -> "▶ START"
        }
        c.drawText(label, sb.centerX(), sb.centerY() + u * 0.016f, text)
        if (left <= 0) {
            val now = LocalDateTime.now()
            val secs = Duration.between(now, now.toLocalDate().plusDays(1).atStartOfDay()).seconds
            text.textSize = u * 0.022f; text.color = th.text
            c.drawText(String.format("neue Versuche in %02d:%02d:%02d", secs / 3600, (secs % 3600) / 60, secs % 60), sb.centerX(), sb.bottom - u * 0.012f, text)
        }

        // Name & Test
        val nb = nameBtn()
        panelBox(c, th, nb.left, nb.top, nb.right, nb.bottom)
        text.textSize = u * 0.026f; text.color = th.text
        c.drawText(if (playerName.isEmpty()) "NAME FESTLEGEN" else "NAME: $playerName", nb.centerX(), nb.centerY() + u * 0.01f, text)
        if (testButton) {
            val tb2 = testBtn()
            panelBox(c, th, tb2.left, tb2.top, tb2.right, tb2.bottom)
            text.color = if (pickTest) th.accent else th.text
            c.drawText("ALLE SPIELE TESTEN", tb2.centerX(), tb2.centerY() + u * 0.01f, text)
        }
    }

    private fun drawTabs(c: Canvas, th: Theme) {
        val tw = (panelR() - panelL()) / 3f
        val names = arrayOf("HEUTE", "MEDAILLEN", "SPIELE")
        val active = when (tab) { Tab.TODAY -> 0; Tab.MEDALS -> 1; else -> 2 }
        for (i in 0..2) {
            val l = panelL() + i * tw
            paint.style = Paint.Style.FILL
            paint.color = if (i == active) th.accent else th.panel
            rect.set(l + u * 0.005f, tabsT(), l + tw - u * 0.005f, panelT() - u * 0.012f)
            c.drawRoundRect(rect, u * 0.015f, u * 0.015f, paint)
            text.typeface = th.font; text.textAlign = Paint.Align.CENTER; text.textSize = u * 0.032f
            text.color = if (i == active) th.bg else th.text
            c.drawText(names[i], rect.centerX(), rect.centerY() + u * 0.012f, text)
        }
    }

    /** Scrollbare Rangliste eines Spiels; eigener Bestwert immer sichtbar (angeheftet). */
    private fun drawScoreList(c: Canvas, th: Theme, g: Int, title: String, header: Boolean = false) {
        val l = panelL(); val r = panelR(); val t = panelT(); val b = panelB()
        panelBox(c, th, l, t, r, b)
        text.typeface = th.font; text.textAlign = Paint.Align.CENTER; text.textSize = u * 0.03f; text.color = th.accent
        c.drawText(title, (l + r) / 2f, t + u * 0.045f, text)
        if (header) {
            text.textAlign = Paint.Align.LEFT; text.color = th.text
            c.drawText("‹ ZURÜCK", l + u * 0.02f, t + u * 0.045f, text)
            if (testButton) { text.textAlign = Paint.Align.RIGHT; text.color = th.accent2; c.drawText("TESTEN ▶", r - u * 0.02f, t + u * 0.045f, text) }
        }
        val rowH = u * 0.05f
        val listTop = t + u * 0.07f; val listBottom = b - u * 0.01f
        val viewH = listBottom - listTop
        val list = OnlineScores.perGame[g]
        val n = list?.size ?: 0
        val own = if (playerName.isEmpty()) -1 else (list?.indexOfFirst { OnlineScores.isOwn(it.key) } ?: -1)
        scrollMax = max(0f, n * rowH - viewH + rowH)
        if (centerOwn && list != null) { scroll = if (own >= 0) (own * rowH - viewH / 2f).coerceIn(0f, scrollMax) else 0f; centerOwn = false }
        scroll = scroll.coerceIn(0f, scrollMax)
        val ownTop = listTop + own * rowH - scroll
        val ownVisible = own >= 0 && ownTop >= listTop - 1f && ownTop + rowH <= listBottom + 1f
        val pinTop = !ownVisible && own >= 0 && ownTop < listTop
        val pinBottom = !ownVisible && !pinTop && (bests[g] > 0 || own >= 0)
        val clipTop = if (pinTop) listTop + rowH else listTop
        val clipBottom = if (pinBottom) listBottom - rowH else listBottom
        if (list == null || list.isEmpty()) {
            text.textAlign = Paint.Align.CENTER; text.color = th.text; text.textSize = u * 0.03f
            val msg = when {
                list == null && OnlineScores.loading -> "Lade Rangliste …"
                list == null -> OnlineScores.status.ifEmpty { "Keine Verbindung" }
                else -> "Noch keine Einträge – sei der Erste!"
            }
            c.drawText(msg, (l + r) / 2f, (listTop + clipBottom) / 2f, text)
        } else {
            c.save(); c.clipRect(l, clipTop, r, clipBottom)
            val first = max(0, (scroll / rowH).toInt() - 1)
            val last = min(n - 1, ((scroll + viewH) / rowH).toInt() + 1)
            for (i in first..last) {
                val e = list[i]
                drawRow(c, th, l, r, listTop + i * rowH - scroll, rowH, i, e.name, e.score, OnlineScores.isOwn(e.key))
            }
            c.restore()
        }
        if (pinTop || pinBottom) {
            val y = if (pinTop) listTop else listBottom - rowH
            paint.style = Paint.Style.FILL; paint.color = th.panel
            c.drawRect(l + u * 0.004f, y, r - u * 0.004f, y + rowH, paint)
            val shown = max(bests[g], if (own >= 0) list!![own].score else 0)
            drawRow(c, th, l, r, y, rowH, own, if (playerName.isEmpty()) "DU (ohne Namen)" else playerName, shown, true)
        }
    }

    private fun drawRow(c: Canvas, th: Theme, l: Float, r: Float, y: Float, rowH: Float, idx: Int, name: String, sc: Int, own: Boolean) {
        if (own) {
            paint.style = Paint.Style.FILL; paint.color = withAlpha(th.accent, 70)
            c.drawRect(l + u * 0.008f, y + rowH * 0.08f, r - u * 0.008f, y + rowH * 0.92f, paint)
        }
        // Medaille für Platz 1–3
        if (idx in 0..2) {
            paint.color = MEDAL[idx]
            c.drawCircle(l + u * 0.032f, y + rowH * 0.5f, rowH * 0.28f, paint)
        }
        text.typeface = th.font; text.textSize = rowH * 0.55f
        val ty = y + rowH * 0.7f
        text.textAlign = Paint.Align.CENTER; text.color = if (idx in 0..2) Color.BLACK else th.text
        c.drawText(if (idx >= 0) "${idx + 1}" else "–", l + u * 0.032f, ty, text)
        text.textAlign = Paint.Align.LEFT; text.color = th.text
        c.drawText(name, l + u * 0.075f, ty, text)
        text.textAlign = Paint.Align.RIGHT; text.color = if (own) th.accent else th.accent2
        c.drawText(sc.toString(), r - u * 0.03f, ty, text)
    }

    private val MEDAL = intArrayOf(0xFFFFD23F.toInt(), 0xFFC9D1D9.toInt(), 0xFFD08A4B.toInt())

    private fun drawMedals(c: Canvas, th: Theme) {
        val l = panelL(); val r = panelR(); val t = panelT(); val b = panelB()
        panelBox(c, th, l, t, r, b)
        val rowH = u * 0.05f
        val colG = l + (r - l) * 0.55f; val colS = l + (r - l) * 0.66f; val colB = l + (r - l) * 0.77f; val colP = r - u * 0.03f
        text.typeface = th.font; text.textSize = u * 0.026f; text.color = th.accent
        text.textAlign = Paint.Align.LEFT; c.drawText("MEDAILLENSPIEGEL", l + u * 0.02f, t + u * 0.045f, text)
        paint.style = Paint.Style.FILL
        for ((k, cx) in floatArrayOf(colG, colS, colB).withIndex()) { paint.color = MEDAL[k]; c.drawCircle(cx, t + u * 0.036f, u * 0.013f, paint) }
        text.textAlign = Paint.Align.RIGHT; text.color = th.accent; c.drawText("PUNKTE", colP, t + u * 0.045f, text)
        val rows = OnlineScores.medals
        val listTop = t + u * 0.07f; val listBottom = b - u * 0.01f
        if (rows == null || rows.isEmpty()) {
            text.textAlign = Paint.Align.CENTER; text.color = th.text; text.textSize = u * 0.03f
            c.drawText(if (rows == null) "Lade …" else "Noch keine Medaillen vergeben", (l + r) / 2f, (listTop + listBottom) / 2f, text)
            scrollMax = 0f
            return
        }
        scrollMax = max(0f, rows.size * rowH - (listBottom - listTop))
        scroll = scroll.coerceIn(0f, scrollMax)
        c.save(); c.clipRect(l, listTop, r, listBottom)
        for ((i, m) in rows.withIndex()) {
            val y = listTop + i * rowH - scroll
            if (y < listTop - rowH || y > listBottom) continue
            if (OnlineScores.isOwn(m.key)) { paint.color = withAlpha(th.accent, 70); c.drawRect(l + u * 0.008f, y + rowH * 0.08f, r - u * 0.008f, y + rowH * 0.92f, paint) }
            val ty = y + rowH * 0.7f
            text.textSize = rowH * 0.55f
            text.textAlign = Paint.Align.LEFT; text.color = th.text
            c.drawText("${i + 1}. ${m.name}", l + u * 0.02f, ty, text)
            text.textAlign = Paint.Align.CENTER
            text.color = th.text
            c.drawText(m.gold.toString(), colG, ty, text); c.drawText(m.silver.toString(), colS, ty, text); c.drawText(m.bronze.toString(), colB, ty, text)
            text.textAlign = Paint.Align.RIGHT; text.color = th.accent2
            c.drawText(m.points.toString(), colP, ty, text)
        }
        c.restore()
        text.textAlign = Paint.Align.CENTER; text.textSize = u * 0.02f; text.color = withAlpha(th.text, 150)
        c.drawText("Gold 3 · Silber 2 · Bronze 1 Punkt – je Minispiel Platz 1 bis 3", (l + r) / 2f, b + u * 0.0f - u * 0.012f, text)
    }

    // ---------- Spieleübersicht ----------
    private val COLS = 5
    private fun cellW() = (panelR() - panelL() - u * 0.04f) / COLS
    private fun cellH() = cellW() * 9f / 20f + u * 0.045f
    private fun gridTop() = panelT() + u * 0.06f

    private fun gridHit(x: Float, y: Float): Int {
        val cx = ((x - panelL() - u * 0.02f) / cellW()).toInt()
        val cy = ((y - gridTop() + scroll) / cellH()).toInt()
        if (cx !in 0 until COLS || y < gridTop()) return -1
        val i = cy * COLS + cx
        return if (i in 0 until Games.COUNT) i else -1
    }

    private fun drawGrid(c: Canvas, th: Theme, today: Int) {
        val l = panelL(); val r = panelR(); val t = panelT(); val b = panelB()
        panelBox(c, th, l, t, r, b)
        text.typeface = th.font; text.textAlign = Paint.Align.CENTER; text.textSize = u * 0.028f; text.color = th.accent
        c.drawText(if (pickTest) "TESTMODUS – Spiel antippen (zählt nicht)" else "ALLE 30 SPIELE – antippen für Punkte", (l + r) / 2f, t + u * 0.042f, text)
        val cw = cellW(); val ch = cellH()
        val rows = (Games.COUNT + COLS - 1) / COLS
        scrollMax = max(0f, rows * ch - (b - gridTop() - u * 0.01f))
        scroll = scroll.coerceIn(0f, scrollMax)
        c.save(); c.clipRect(l, gridTop(), r, b - u * 0.01f)
        for (i in 0 until Games.COUNT) {
            val cx = l + u * 0.02f + (i % COLS) * cw
            val cy = gridTop() + (i / COLS) * ch - scroll
            if (cy > b || cy + ch < gridTop()) continue
            val tl = cx + u * 0.006f; val tr = cx + cw - u * 0.006f
            val tb = cy + (tr - tl) * 9f / 20f
            drawThumb(c, i, tl, cy + u * 0.004f, tr, tb)
            if (i == today) { stroke.color = th.accent; stroke.strokeWidth = u * 0.006f; c.drawRect(tl, cy + u * 0.004f, tr, tb, stroke) }
            text.typeface = themeOf(i).font; text.textSize = u * 0.021f
            text.color = if (i == today) th.accent else th.text
            val name = infos[i].first
            c.drawText(if (name.length > 16) name.take(15) + "…" else name, (tl + tr) / 2f, tb + u * 0.028f, text)
        }
        c.restore()
    }

    // ---------- Versuchsanzeige ----------
    private fun lerpColor(a: Int, b: Int, t: Float): Int {
        val k = t.coerceIn(0f, 1f)
        return Color.rgb(
            (Color.red(a) + (Color.red(b) - Color.red(a)) * k).toInt(),
            (Color.green(a) + (Color.green(b) - Color.green(a)) * k).toInt(),
            (Color.blue(a) + (Color.blue(b) - Color.blue(a)) * k).toInt()
        )
    }

    /** Verbleibende Versuche: Grün → Gelb → Rot, von sachlicher zu dramatischer Schrift. */
    private fun drawTries(c: Canvas, menu: Boolean) {
        val left = triesLeft()
        val frac = left / MAX_TRIES.toFloat()
        val green = 0xFF39FF14.toInt(); val yellow = 0xFFF9F002.toInt(); val red = 0xFFFF1A1A.toInt()
        val col = if (frac >= 0.5f) lerpColor(yellow, green, (frac - 0.5f) / 0.5f) else lerpColor(red, yellow, frac / 0.5f)
        // Im Spiel klein oben rechts, damit das Spielfeld mittig bleiben kann
        val cx = if (menu) w * 0.91f else w - u * 0.075f
        val cy = if (menu) h * 0.55f else u * 0.075f
        val drama = (MAX_TRIES - left) / MAX_TRIES.toFloat()
        val size = u * (if (menu) 0.15f else 0.05f) * (1f + drama * 0.5f)
        val alphaMul = if (menu) 1f else 0.6f
        var ox = 0f; var oy = 0f; var pulse = 1f
        if (left <= 2) {
            val m = u * 0.004f * (3 - left)
            ox = (rnd.nextFloat() - 0.5f) * m; oy = (rnd.nextFloat() - 0.5f) * m
            pulse = 0.75f + 0.25f * sin(globalTime * (6f + (3 - left) * 3f))
        }
        text.textAlign = Paint.Align.CENTER
        text.typeface = triesFonts[((left * 7 + MAX_TRIES - 1) / MAX_TRIES).coerceIn(0, 7)]
        text.textSize = u * (if (menu) 0.03f else 0.016f)
        text.color = withAlpha(col, (220 * alphaMul).toInt())
        c.drawText(if (left == 1 && menu) "LETZTER VERSUCH" else "VERSUCHE", cx, cy - size * 0.75f, text)
        text.textSkewX = if (left <= 2) -0.25f else 0f
        text.textSize = size
        text.style = Paint.Style.STROKE; text.strokeWidth = size * 0.08f * (0.4f + drama)
        text.color = withAlpha(col, (90 * pulse * alphaMul).toInt())
        c.drawText(left.toString(), cx + ox, cy + size * 0.35f + oy, text)
        text.style = Paint.Style.FILL
        text.color = withAlpha(col, (255 * pulse * alphaMul).toInt())
        c.drawText(left.toString(), cx + ox, cy + size * 0.35f + oy, text)
        text.textSkewX = 0f
        text.textSize = u * (if (menu) 0.026f else 0.018f)
        text.color = withAlpha(col, (200 * alphaMul).toInt())
        if (menu) c.drawText(if (left == 0) "MORGEN WIEDER" else "VON $MAX_TRIES", cx, cy + size * 0.35f + u * 0.055f, text)
        if (menu && readCount > 0) {
            text.typeface = monoFont; text.textSize = u * 0.018f; text.color = withAlpha(col, 170)
            val ns = sentencesNow()
            c.drawText(if (ns == 0) "1. Spiel frei" else if (ns == 1) "1 Satz vorlesen" else "$ns Sätze vorlesen", cx, cy + size * 0.35f + u * 0.09f, text)
        }
    }

    // ---------- Vorlesetest ----------
    private fun drawReading(c: Canvas) {
        val th = themeOf(readGame)
        c.drawColor(th.bg)
        // Hintergrund: Vorschaubild des Spiels abgedunkelt
        thumbs[readGame]?.let { bmp ->
            srcR.set(0, 0, bmp.width, bmp.height); rect.set(0f, 0f, w, h)
            bmpPaint.alpha = 90; c.drawBitmap(bmp, srcR, rect, bmpPaint); bmpPaint.alpha = 255
        }
        panelBox(c, th, w * 0.04f, h * 0.06f, w * 0.96f, h * 0.97f)
        text.typeface = th.font; text.textAlign = Paint.Align.CENTER
        text.color = th.accent; text.textSize = u * 0.055f
        c.drawText(if (readLang == "en") "Read aloud – in English!" else "Lies laut vor!", w / 2f, h * 0.15f, text)
        text.color = th.text; text.textSize = u * 0.026f
        c.drawText("Jedes Wort einzeln – das leuchtende Wort ist dran. Du kannst es so oft wiederholen, wie du willst.", w / 2f, h * 0.2f, text)

        // Wörter
        val words = reading.words
        val cur = reading.current
        val starts = reading.sentenceStarts
        val ts = u * (if (words.size <= 14) 0.07f else if (words.size <= 28) 0.055f else if (words.size <= 42) 0.046f else 0.038f)
        text.textSize = ts; text.textAlign = Paint.Align.LEFT; text.typeface = th.font
        val left = w * 0.08f; val right = w * 0.92f
        var x = left; var y = h * 0.33f
        val space = text.measureText(" ")
        for (i in words.indices) {
            if (i > 0 && starts.contains(i)) { x = left; y += ts * 1.5f }
            val ww = text.measureText(words[i])
            if (x + ww > right) { x = left; y += ts * 1.25f }
            when {
                i < cur -> { text.color = th.accent2 }
                i == cur -> {
                    val p = 0.75f + 0.25f * sin(globalTime * 6f)
                    paint.style = Paint.Style.FILL; paint.color = withAlpha(th.accent, (255 * p).toInt())
                    rect.set(x - u * 0.01f, y - ts * 0.85f, x + ww + u * 0.01f, y + ts * 0.25f)
                    c.drawRoundRect(rect, u * 0.012f, u * 0.012f, paint)
                    text.color = th.bg
                }
                else -> text.color = withAlpha(th.text, 150)
            }
            c.drawText(words[i], x, y, text)
            x += ww + space
        }

        // Mikrofon & Status
        val mx = w * 0.5f; val my = h * 0.86f
        val lvl = reading.level
        paint.style = Paint.Style.FILL
        paint.color = withAlpha(th.accent, (60 + 120 * lvl).toInt())
        c.drawCircle(mx, my, u * (0.045f + 0.03f * lvl), paint)
        paint.color = if (reading.listening) th.accent else Color.GRAY
        c.drawCircle(mx, my, u * 0.035f, paint)
        paint.color = th.bg
        rect.set(mx - u * 0.01f, my - u * 0.022f, mx + u * 0.01f, my + u * 0.008f); c.drawRoundRect(rect, u * 0.01f, u * 0.01f, paint)
        text.textAlign = Paint.Align.CENTER; text.textSize = u * 0.024f; text.color = th.text
        val status = when {
            micMissing -> "Bitte Mikrofon erlauben, um vorzulesen."
            reading.error.isNotEmpty() -> reading.error
            reading.heard.isNotEmpty() -> "Gehört: „" + reading.heard.take(60) + "“"
            else -> "Ich höre zu …"
        }
        c.drawText(status, mx, h * 0.94f, text)
        text.textAlign = Paint.Align.RIGHT
        c.drawText("${min(cur, words.size)} / ${words.size} Wörter", w * 0.94f, h * 0.9f, text)

        // Abbrechen
        val cr = readingCancelRect()
        stroke.color = th.text; stroke.strokeWidth = u * 0.004f
        c.drawRoundRect(cr, u * 0.015f, u * 0.015f, stroke)
        text.textAlign = Paint.Align.CENTER; text.textSize = u * 0.03f
        c.drawText("ABBRECHEN", cr.centerX(), cr.centerY() + u * 0.011f, text)

        if (readDoneTimer >= 0f) {
            dim(c, 120)
            text.textSize = u * 0.12f; text.color = th.accent
            c.drawText(if (readLang == "en") "WELL DONE!" else "GESCHAFFT!", w / 2f, h * 0.55f, text)
        }
    }

    private val wrapCache = HashMap<String, List<String>>()
    private fun wrap(s: String, maxW: Float, size: Float, font: Typeface): List<String> =
        wrapCache.getOrPut("$s|${maxW.toInt()}|${size.toInt()}") {
            text.textSize = size; text.typeface = font
            val out = ArrayList<String>(); var line = ""
            for (word in s.split(' ')) {
                val cand = if (line.isEmpty()) word else "$line $word"
                if (text.measureText(cand) > maxW && line.isNotEmpty()) { out.add(line); line = word } else line = cand
            }
            if (line.isNotEmpty()) out.add(line)
            out
        }

    private fun dim(c: Canvas, alpha: Int) {
        paint.style = Paint.Style.FILL; paint.color = Color.argb(alpha.coerceIn(0, 255), 0, 0, 0)
        c.drawRect(0f, 0f, w, h, paint)
    }

    /** Balken außerhalb des Spielfelds im Stil des Tagesspiels. */
    private fun drawBars(c: Canvas) {
        if (offX < 1f && offY < 1f) return
        val th = game?.theme ?: themeOf(if (state == State.READING) readGame else Games.todayIndex())
        val x0 = offX; val y0 = offY; val x1 = offX + fieldW; val y1 = offY + fieldH
        paint.style = Paint.Style.FILL
        paint.color = lerpColor(th.bg, Color.BLACK, 0.6f)
        if (x0 >= 1f) { c.drawRect(0f, 0f, x0, screenH, paint); c.drawRect(x1, 0f, screenW, screenH, paint) }
        if (y0 >= 1f) { c.drawRect(x0, 0f, x1, y0, paint); c.drawRect(x0, y1, x1, screenH, paint) }
        paint.color = withAlpha(th.accent, 40)
        val unit = min(screenW, screenH)
        val step = unit * 0.045f
        var yy = step / 2f
        while (yy < screenH) {
            var xx = step / 2f
            while (xx < screenW) {
                val inside = xx > x0 && xx < x1 && yy > y0 && yy < y1
                if (!inside) c.drawCircle(xx, yy, unit * 0.0025f, paint)
                xx += step
            }
            yy += step
        }
        stroke.color = th.accent; stroke.strokeWidth = unit * 0.004f
        if (x0 >= 1f) { c.drawLine(x0, y0, x0, y1, stroke); c.drawLine(x1, y0, x1, y1, stroke) }
        if (y0 >= 1f) { c.drawLine(x0, y0, x1, y0, stroke); c.drawLine(x0, y1, x1, y1, stroke) }
    }
}
