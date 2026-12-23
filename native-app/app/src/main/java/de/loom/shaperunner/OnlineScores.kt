package de.loom.shaperunner

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.Executors

/**
 * Online-Bestenlisten für 30 Minispiele über dreamlo.com (kostenlos, ohne Anmeldung).
 *
 * dreamlo erlaubt pro Anschluss nur 10 Listen mit je 25 Einträgen. Deshalb:
 *  - Spiel g liegt auf Liste g % 10 (3 Spiele je Liste),
 *  - pro Spieler EIN Eintrag je Liste: Name "Spielername~Gerätekennung" (die Kennung ist in allen drei
 *    App-Varianten desselben Geräts gleich; der Spieler wird nur über sie erkannt, der Name ist frei änderbar), Textfeld "g-Punkte.g-Punkte.g-Punkte",
 *  - das Punktefeld ist ein Zeitstempel (Sekunden seit 2026), damit dreamlo jede neue Meldung übernimmt
 *    (dreamlo behält sonst nur den höheren Wert). Ältester Spieler fliegt bei mehr als 25 Spielern raus.
 * Grenzen: max. 25 aktive Spieler je Liste, HTTP ohne Verschlüsselung, Zugangscodes stecken in der App.
 */
object OnlineScores {
    const val GAMES = 30
    private const val BASE = "http://dreamlo.com/lb/"
    private const val EPOCH_2026 = 1767225600L

    /** (privater Code, öffentlicher Code) je Liste. */
    private val BOARDS = arrayOf(
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE",
        "PRIVATER_CODE" to "OEFFENTLICHER_CODE"
    )

    fun boardOf(game: Int) = game % BOARDS.size

    /** Speicher-ID je Spiel. Neue oder grundlegend umgebaute Spiele bekommen eine neue ID → alte Punkte zählen nicht mehr. */
    private val STORAGE = IntArray(GAMES) { it }.also {
        it[17] = 30   // Dinos Love Balls (ersetzt Tower Defense Catz)
        it[22] = 31   // Cows Can Not Swim (ersetzt Dino Stomp)
        it[2] = 32    // Earth-like (umgebaut)
        it[15] = 33   // Jelly Skyscraper (umgebaut)
        it[21] = 34   // Haunted Disco (hochkant)
        it[24] = 35   // Pizza Rush (Top-down)
    }
    fun storageId(game: Int) = STORAGE[game]
    private fun gameOfStorage(sid: Int): Int = STORAGE.indexOf(sid)

    class Entry(val key: String, val name: String, val score: Int)
    class MedalRow(val key: String, val name: String, val gold: Int, val silver: Int, val bronze: Int) {
        val points get() = gold * 3 + silver * 2 + bronze
    }

    private val io = Executors.newSingleThreadExecutor()

    /** Rohdaten je Liste: Spielerschlüssel -> (Spiel -> Punkte). */
    private val boardData = Array(BOARDS.size) { HashMap<String, HashMap<Int, Int>>() }
    @Volatile private var boardLoaded = BooleanArray(BOARDS.size)

    /** Fertig aufbereitete Ranglisten je Spiel (null = noch nicht geladen). */
    @Volatile var perGame: Array<List<Entry>?> = arrayOfNulls(GAMES)
        private set
    @Volatile var medals: List<MedalRow>? = null
        private set
    @Volatile var loading = false
        private set
    @Volatile var status = ""
        private set

    fun keyFor(name: String, tag: String) = "$name~$tag"

    // ---------- Eigener Spieler (gerätebezogen, gleich in allen App-Varianten) ----------
    /** Gerätekennung (gleich für Standard, Deutsch und English auf demselben Gerät). */
    @Volatile var tag = ""
    /** Frühere, nur für eine App gültige Zufallskennung: ihre Einträge werden übernommen und gelöscht. */
    @Volatile var oldTag = ""
    @Volatile var name = ""
    /** Namensänderung ist noch nicht online angekommen → Online-Name darf den lokalen nicht überschreiben. */
    @Volatile var namePending = false
    /** Lokale Bestwerte aller Spiele (wird mit dem Online-Stand abgeglichen). */
    @Volatile var bests = IntArray(GAMES)
    /** Zählt hoch, sobald sich Name, Bestwerte oder Listen geändert haben. */
    @Volatile var generation = 0
        private set
    val ownKey get() = keyFor(name, tag)
    private fun tagOf(key: String) = key.substringAfterLast('~')
    fun isOwn(key: String): Boolean {
        val t = tagOf(key)
        return (tag.isNotEmpty() && t == tag) || (oldTag.isNotEmpty() && t == oldTag)
    }
    /** Zeitstempel je Eintrag und Liste (für „neuester Name gewinnt“). */
    private val stamps = Array(BOARDS.size) { HashMap<String, Int>() }

    /** Online-Name des eigenen Geräts: der zuletzt geschriebene Eintrag mit der Gerätekennung. */
    private fun serverName(): String? {
        var best: String? = null; var bestStamp = -1
        synchronized(boardData) {
            for (b in BOARDS.indices) for ((k, st) in stamps[b]) {
                if (tag.isNotEmpty() && tagOf(k) == tag && st > bestStamp) { bestStamp = st; best = k.substringBeforeLast('~') }
            }
        }
        return best
    }

    /** Online-Stand des eigenen Geräts in die lokalen Daten übernehmen (höhere Punkte, ggf. neuer Name). */
    private fun adoptOwn() {
        if (!namePending) serverName()?.let { if (it.isNotEmpty() && it != name) name = it }
        synchronized(boardData) {
            for (b in BOARDS.indices) for ((k, m) in boardData[b]) {
                if (!isOwn(k)) continue
                for ((g, sc) in m) if (sc > bests[g]) bests[g] = sc
            }
        }
    }

    /** Liste b enthält eigene Einträge unter anderem Schlüssel (alter Name, alte Kennung) oder niedrigere Punkte. */
    private fun needsFix(b: Int): Boolean = synchronized(boardData) {
        val key = ownKey
        if (boardData[b].keys.any { isOwn(it) && it != key }) return@synchronized true
        val mine = boardData[b][key]
        (0 until GAMES).any { boardOf(it) == b && bests[it] > (mine?.get(it) ?: 0) }
    }

    fun sanitize(raw: String): String =
        raw.filter { it.isLetterOrDigit() || it == ' ' || it == '_' || it == '-' || it == '.' }
            .trim().replace(Regex(" +"), " ").take(16)

    private fun seg(s: String) = URLEncoder.encode(s, "UTF-8").replace("+", "%20")
    private fun stamp() = (System.currentTimeMillis() / 1000 - EPOCH_2026).toInt().coerceAtLeast(1)

    private fun get(url: String): String {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 7000; c.readTimeout = 7000; c.useCaches = false
        try {
            if (c.responseCode != 200) throw IllegalStateException("HTTP " + c.responseCode)
            return c.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally { c.disconnect() }
    }

    /** Format: name|score|seconds|text|date|index – text = "g-s.g-s". */
    private fun parseBoard(b: Int, body: String) {
        val map = HashMap<String, HashMap<Int, Int>>()
        val st = HashMap<String, Int>()
        for (line in body.lineSequence()) {
            val p = line.split('|')
            if (p.size < 4 || !p[0].contains('~')) continue
            val scores = HashMap<Int, Int>()
            for (part in p[3].split('.')) {
                val kv = part.split('-')
                if (kv.size != 2) continue
                val g = gameOfStorage(kv[0].toIntOrNull() ?: continue)
                val s = kv[1].toIntOrNull() ?: continue
                if (g in 0 until GAMES && boardOf(g) == b && s > 0) scores[g] = s
            }
            if (scores.isNotEmpty()) { map[p[0]] = scores; st[p[0]] = p[1].toIntOrNull() ?: 0 }
        }
        synchronized(boardData) {
            boardData[b].clear(); boardData[b].putAll(map)
            stamps[b].clear(); stamps[b].putAll(st)
            boardLoaded[b] = true
        }
    }

    private fun rebuild() {
        val lists = arrayOfNulls<List<Entry>>(GAMES)
        synchronized(boardData) {
            for (g in 0 until GAMES) {
                val b = boardOf(g)
                if (!boardLoaded[b]) continue
                lists[g] = boardData[b].mapNotNull { (k, m) -> m[g]?.let { Entry(k, k.substringBefore('~'), it) } }
                    .sortedWith(compareByDescending<Entry> { it.score }.thenBy { it.name })
            }
        }
        perGame = lists
        // Medaillenspiegel: Platz 1–3 jedes Spiels
        val acc = HashMap<String, IntArray>()
        val names = HashMap<String, String>()
        for (l in lists) {
            if (l == null) continue
            for (i in 0 until minOf(3, l.size)) {
                val e = l[i]
                acc.getOrPut(e.key) { IntArray(3) }[i]++
                names[e.key] = e.name
            }
        }
        medals = acc.map { (k, v) -> MedalRow(k, names[k] ?: k, v[0], v[1], v[2]) }
            .sortedWith(compareByDescending<MedalRow> { it.points }.thenByDescending { it.gold }
                .thenByDescending { it.silver }.thenBy { it.name })
        generation++
    }

    /** Alle 10 Listen neu laden, eigenen Online-Stand übernehmen und eigene Einträge bereinigen. */
    fun refreshAll() {
        loading = true
        io.execute {
            var fails = 0
            for (b in BOARDS.indices) {
                try { parseBoard(b, get(BASE + BOARDS[b].second + "/pipe")) } catch (e: Exception) { fails++ }
            }
            adoptOwn()
            if (name.isNotEmpty() && tag.isNotEmpty() && fails < BOARDS.size) {
                var ok = true
                for (b in BOARDS.indices) {
                    if (!boardLoaded[b] || !needsFix(b)) continue
                    try { pushBoard(b, fetch = false) } catch (e: Exception) { ok = false }
                }
                if (ok && fails == 0) { namePending = false; oldTag = "" }   // alte Kennung ist übernommen und gelöscht
            }
            rebuild()
            status = if (fails == BOARDS.size) "Keine Verbindung zur Rangliste" else ""
            loading = false
        }
    }

    /** Eigene Bestwerte der Liste des Spiels melden (mit dem Online-Stand zusammengeführt). */
    fun submit(game: Int) {
        if (name.isEmpty() || tag.isEmpty()) return
        loading = true
        io.execute {
            try {
                pushBoard(boardOf(game), fetch = true)
                rebuild()
                status = ""
            } catch (e: Exception) {
                status = "Offline – Punkte werden beim nächsten Mal gesendet"
            } finally { loading = false }
        }
    }

    /**
     * Eigenen Eintrag der Liste b schreiben: Punkte aller eigenen Einträge (auch alter Name / alte Kennung)
     * zusammenführen, unter dem aktuellen Namen speichern und die übrigen eigenen Einträge löschen.
     */
    private fun pushBoard(b: Int, fetch: Boolean) {
        if (fetch) { parseBoard(b, get(BASE + BOARDS[b].second + "/pipe")); adoptOwn() }
        val key = ownKey
        val others = synchronized(boardData) { boardData[b].keys.filter { isOwn(it) && it != key } }
        val parts = ArrayList<String>()
        for (g in 0 until GAMES) {
            if (boardOf(g) != b) continue
            if (bests[g] > 0) parts.add("${STORAGE[g]}-${bests[g]}")
        }
        if (parts.isNotEmpty()) {
            val body = get(BASE + BOARDS[b].first + "/add-pipe/" + seg(key) + "/" + stamp() + "/0/" + parts.joinToString("."))
            parseBoard(b, body)
        }
        for (o in others) {
            get(BASE + BOARDS[b].first + "/delete/" + seg(o))
            synchronized(boardData) { boardData[b].remove(o); stamps[b].remove(o) }
        }
    }

    /** Namenswechsel: gilt für das Gerät, also für alle App-Varianten. Alle eigenen Einträge werden umgeschrieben. */
    fun rename(newName: String) {
        name = newName
        namePending = true
        generation++
        refreshAll()
    }

    /** Online-Höchstwert eines Spiels (0, wenn unbekannt). */
    fun topScore(game: Int): Int = perGame[game]?.firstOrNull()?.score ?: 0
    fun isLoaded(game: Int): Boolean = perGame[game] != null
    fun rankOfOwn(game: Int): Int {
        val l = perGame[game] ?: return 0
        val i = l.indexOfFirst { isOwn(it.key) }
        return if (i < 0) 0 else i + 1
    }
}
