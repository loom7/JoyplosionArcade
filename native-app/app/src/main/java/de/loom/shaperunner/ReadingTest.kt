package de.loom.shaperunner

import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.MediaRecorder
import android.os.ParcelFileDescriptor
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import java.text.Normalizer
import java.util.concurrent.LinkedBlockingQueue
import kotlin.math.sqrt

/**
 * Vorlesetest mit der eingebauten Spracherkennung.
 * Jedes Wort wird einzeln geprüft: Das aktuelle Wort ist hervorgehoben; erst wenn es erkannt wurde,
 * geht es zum nächsten. Man kann beliebig oft wiederholen. Geschafft, wenn alle Wörter erkannt sind.
 * Alle Methoden außer den @Volatile-Feldern laufen auf dem UI-Thread.
 *
 * Ab Android 13 nimmt die App das Mikrofon selbst auf ([BufferedMic]): Es bleibt während des ganzen Tests offen,
 * die letzten Zehntelsekunden liegen in einem Puffer. Sobald jemand spricht, bekommt die Spracherkennung den
 * Ton samt Vorlauf – das erste Wort geht nicht mehr verloren. Bei Stille endet der Abschnitt, bei erneutem
 * Sprechen beginnt ein neuer. Unterstützt das Gerät das nicht, läuft das bisherige Verfahren.
 */
class ReadingTest(private val ctx: Context, private val langTag: String) {

    /** Anzuzeigende Wörter (mit Satzzeichen) und ihre normalisierte Form. */
    @Volatile var words: Array<String> = emptyArray(); private set
    private var norm: Array<String> = emptyArray()
    /** Index des aktuellen Worts (== words.size → geschafft). */
    @Volatile var current = 0; private set
    /** Wortgrenzen zwischen den Sätzen (Index des ersten Worts jedes Satzes). */
    @Volatile var sentenceStarts: IntArray = IntArray(0); private set
    @Volatile var listening = false; private set
    @Volatile var level = 0f; private set           // Mikrofonpegel 0..1
    @Volatile var heard = ""; private set           // zuletzt Gehörtes
    @Volatile var error = ""; private set
    @Volatile var done = false; private set
    @Volatile var active = false; private set

    private var recognizer: SpeechRecognizer? = null
    private val main = Handler(Looper.getMainLooper())
    private var processed = 0
    /** Anzahl der Neustarts des Zuhörens in diesem Test (ab dem ersten werden die Signaltöne stumm geschaltet). */
    private var restarts = 0
    private var muted = false
    /** Durchgehende Sitzung versuchen; wird bei unerwarteten Fehlern für diesen Test abgeschaltet. */
    private var segmented = true
    private val audio = ctx.getSystemService(Context.AUDIO_SERVICE) as AudioManager
    /** Eigene Aufnahme mit Vorlaufpuffer (nur Android 13+); null = bisheriges Verfahren. */
    private var mic: BufferedMic? = null
    /** Für diesen Test auf das bisherige Verfahren zurückgefallen. */
    private var bufferedOff = false
    private var bufferedFails = 0
    private var gotResultThisSession = false
    /** Lese-Ende der Tonleitung des laufenden Abschnitts; bleibt offen, bis die Erkennung fertig ist. */
    private var sessionPfd: ParcelFileDescriptor? = null
    private fun closePfd() { try { sessionPfd?.close() } catch (_: Exception) { }; sessionPfd = null }

    /**
     * Die Spracherkennung spielt bei jedem Start und Ende einen Signalton. Muss sie mitten im Test neu
     * starten, werden diese Töne unterdrückt (Musik ist während des Tests ohnehin angehalten).
     */
    private fun muteBeeps(on: Boolean) {
        if (muted == on) return
        muted = on
        val dir = if (on) AudioManager.ADJUST_MUTE else AudioManager.ADJUST_UNMUTE
        for (st in intArrayOf(AudioManager.STREAM_MUSIC, AudioManager.STREAM_NOTIFICATION, AudioManager.STREAM_SYSTEM)) {
            try { audio.adjustStreamVolume(st, dir, 0) } catch (_: Exception) { }
        }
    }

    companion object {
        /** Sätze eines Spiels aus assets/sentences/<lang>/<key>.txt. */
        fun loadSentences(ctx: Context, lang: String, key: String): List<String> = try {
            ctx.assets.open("sentences/$lang/$key.txt").bufferedReader(Charsets.UTF_8)
                .readLines().map { it.trim() }.filter { it.isNotEmpty() }
        } catch (e: Exception) { emptyList() }

        fun normalize(w: String): String {
            var s = w.lowercase().replace("ß", "ss").replace("’", "").replace("'", "")
            s = s.filter { it.isLetterOrDigit() }
            return s
        }

        /** Ohne Akzente (für tolerantes Vergleichen). */
        private fun plain(s: String) = Normalizer.normalize(s, Normalizer.Form.NFD).replace(Regex("\\p{M}"), "")

        private fun lev(a: String, b: String): Int {
            val d = IntArray(b.length + 1) { it }
            for (i in 1..a.length) {
                var prev = d[0]; d[0] = i
                for (j in 1..b.length) {
                    val t = d[j]
                    d[j] = minOf(d[j] + 1, d[j - 1] + 1, prev + if (a[i - 1] == b[j - 1]) 0 else 1)
                    prev = t
                }
            }
            return d[b.length]
        }

        /** Wort gilt als erkannt bei exakter Übereinstimmung; lange Wörter dürfen um einen Buchstaben abweichen. */
        fun matches(expected: String, got: String): Boolean {
            if (expected == got) return true
            val e = plain(expected); val g = plain(got)
            if (e == g) return true
            NUMBERS[g]?.let { if (e in it) return true }          // Erkennung schreibt Zahlen oft als Ziffern
            return e.length >= 6 && lev(e, g) <= 1
        }

        private val NUMBERS = mapOf(
            "0" to setOf("null", "zero"), "1" to setOf("eins", "ein", "eine", "einen", "einem", "einer", "one"),
            "2" to setOf("zwei", "two"), "3" to setOf("drei", "three"), "4" to setOf("vier", "four"),
            "5" to setOf("funf", "five"), "6" to setOf("sechs", "six"), "7" to setOf("sieben", "seven"),
            "8" to setOf("acht", "eight"), "9" to setOf("neun", "nine"), "10" to setOf("zehn", "ten"),
            "11" to setOf("elf", "eleven"), "12" to setOf("zwolf", "twelve"), "100" to setOf("hundert", "hundred"),
            "1000" to setOf("tausend", "thousand")
        )

        /**
         * Erkannte Wörter [toks] (bis Index [upto]) gegen die erwarteten Wörter [norm] ab Position [cur] abgleichen.
         * Berücksichtigt, dass die Erkennung zusammengesetzte Wörter trennt („Dinobaby“ → „Dino Baby“) oder
         * getrennte Wörter zusammenzieht („Dino Baby“ → „Dinobaby“). Ergebnis: neue Positionen (cur, processed).
         * Bei Zwischenergebnissen ([final] = false) bleibt ein erkannter Wortanfang stehen, bis der Rest da ist.
         */
        fun advance(norm: Array<String>, toks: List<String>, cur0: Int, processed0: Int, upto: Int, final: Boolean): IntArray {
            var cur = cur0; var p = processed0
            outer@ while (p < upto && cur < norm.size) {
                if (matches(norm[cur], toks[p])) { cur++; p++; continue }
                // ein erwartetes Wort = zwei oder drei erkannte Wörter
                for (k in 2..3) {
                    if (p + k <= upto && matches(norm[cur], toks.subList(p, p + k).joinToString(""))) { cur++; p += k; continue@outer }
                }
                // ein erkanntes Wort = zwei oder drei erwartete Wörter
                for (k in 2..3) {
                    if (cur + k <= norm.size && matches(norm.copyOfRange(cur, cur + k).joinToString(""), toks[p])) { cur += k; p++; continue@outer }
                }
                // Wortanfang erkannt, Rest kommt vielleicht noch: stehen bleiben statt das Wort zu verwerfen
                val e = plain(norm[cur])
                if (!final) {
                    var joined = ""; var wait = false
                    for (j in 1..3) {
                        if (p + j > toks.size) break
                        joined += plain(toks[p + j - 1])
                        // reicht bis in den noch nicht gewerteten Teil der Äußerung und passt bisher zum erwarteten Wort
                        if (p + j >= upto && joined.length >= 2 && e.startsWith(joined)) { wait = true; break }
                    }
                    if (wait) break
                }
                p++
            }
            return intArrayOf(cur, p)
        }
    }

    /** Sofort (von jedem Thread aus) zurücksetzen, bevor ein neuer Test beginnt. */
    fun prepare() { done = false; current = 0; words = emptyArray(); heard = ""; error = ""; level = 0f }

    fun available() = SpeechRecognizer.isRecognitionAvailable(ctx)

    fun start(sentences: List<String>) {
        val w = ArrayList<String>(); val starts = ArrayList<Int>()
        for (s in sentences) { starts.add(w.size); w.addAll(s.split(Regex("\\s+")).filter { it.isNotBlank() }) }
        words = w.toTypedArray()
        norm = Array(words.size) { normalize(words[it]) }
        sentenceStarts = starts.toIntArray()
        current = 0; done = false; error = ""; heard = ""; active = true; restarts = 0; segmented = true
        bufferedOff = false; bufferedFails = 0
        if (!available()) { error = "Spracherkennung auf diesem Gerät nicht verfügbar"; return }
        if (Build.VERSION.SDK_INT >= 33 && startBuffered()) return
        listen()
    }

    fun cancel() {
        active = false
        main.removeCallbacksAndMessages(null)
        mic?.stop(); mic = null; closePfd()
        try { recognizer?.cancel(); recognizer?.destroy() } catch (_: Exception) { }
        recognizer = null
        listening = false
        muteBeeps(false)
    }

    // ---------- Eigene Aufnahme mit Vorlaufpuffer ----------

    private fun startBuffered(): Boolean {
        val m = BufferedMic(
            onLevel = { level = it },
            onSpeechStart = { pfd -> main.post { beginSession(pfd) } },
            onFail = { main.post { fallBack() } }
        )
        if (!m.start()) return false
        mic = m; listening = true; error = ""
        return true
    }

    /** Jemand spricht: Erkennung mit dem gepufferten Ton (samt Vorlauf) starten. */
    private fun beginSession(pfd: ParcelFileDescriptor) {
        if (!active || done || mic == null) { try { pfd.close() } catch (_: Exception) { }; return }
        closePfd(); sessionPfd = pfd
        try {
            if (recognizer == null) recognizer = SpeechRecognizer.createSpeechRecognizer(ctx).also { it.setRecognitionListener(listener) }
            val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, langTag)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, langTag)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, ctx.packageName)
                putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, pfd)
                putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
                putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
                putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, BufferedMic.RATE)
            }
            processed = 0; gotResultThisSession = false
            if (restarts > 0) muteBeeps(true)             // Signaltöne der Erkennung ab dem zweiten Abschnitt unterdrücken
            restarts++
            recognizer?.startListening(i)
        } catch (e: Exception) { fallBack() }
    }

    /** Gerät kommt mit der eigenen Aufnahme nicht zurecht: für diesen Test das bisherige Verfahren nehmen. */
    private fun fallBack() {
        if (bufferedOff) return
        bufferedOff = true
        mic?.stop(); mic = null; closePfd()
        try { recognizer?.cancel() } catch (_: Exception) { }
        if (active && !done) restartLater(200)
    }

    /** Ende eines Abschnitts im Puffer-Verfahren: Erfolg zurücksetzen bzw. Fehlschläge zählen. */
    private fun sessionEnded(ok: Boolean) {
        closePfd()
        if (ok || gotResultThisSession) bufferedFails = 0 else if (++bufferedFails >= 4) fallBack()
        mic?.sessionDone()
    }

    private fun listen() {
        if (!active || done) return
        if (mic != null) return                      // Puffer-Verfahren startet Abschnitte selbst
        try {
            if (recognizer == null) {
                recognizer = SpeechRecognizer.createSpeechRecognizer(ctx).also { it.setRecognitionListener(listener) }
            }
            val i = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, langTag)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, langTag)
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
                putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 10000L)
                putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 10000L)
                putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_MINIMUM_LENGTH_MILLIS, 60000L)
                // Ab Android 13: eine durchgehende Sitzung, das Mikrofon bleibt zwischen den Sätzen offen
                if (segmented && Build.VERSION.SDK_INT >= 33) putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, true)
            }
            processed = 0
            if (restarts > 0) muteBeeps(true)
            restarts++
            recognizer?.startListening(i)
            listening = true
        } catch (e: Exception) {
            error = "Spracherkennung konnte nicht starten"
            restartLater(1200)
        }
    }

    private fun restartLater(ms: Long) {
        listening = false
        if (!active || done) return
        main.postDelayed({ listen() }, ms)
    }

    /** Neue erkannte Wörter einer Äußerung abarbeiten; nur noch nicht verarbeitete Wörter zählen. */
    /** Zwischenergebnis, das sich 0,6 s nicht mehr geändert hat, wird wie ein fertiges gewertet. */
    private var settleText = ""
    private val settle = Runnable {
        if (active && !done && settleText.isNotEmpty()) consume(arrayListOf(settleText), false, true)
    }

    private fun consume(texts: ArrayList<String>?, final: Boolean, settled: Boolean = false) {
        if (texts.isNullOrEmpty() || done) return
        main.removeCallbacks(settle)
        if (texts[0].isNotBlank()) gotResultThisSession = true
        val first = texts[0]
        heard = first
        val toks = first.split(Regex("\\s+")).map { normalize(it) }.filter { it.isNotEmpty() }
        // Bei Zwischenergebnissen das letzte (evtl. unfertige) Wort noch nicht werten
        val whole = final || settled
        val upto = if (whole) toks.size else toks.size - 1
        val r = advance(norm, toks, current, processed, upto, whole)
        current = r[0]; processed = r[1]
        if (!whole && toks.isNotEmpty()) {
            // Das letzte Wort sofort werten, wenn es genau das erwartete ist – nicht erst auf das Endergebnis warten
            if (processed == toks.size - 1 && current < norm.size && plain(norm[current]) == plain(toks.last())) { current++; processed++ }
            // Sonst: bleibt das Zwischenergebnis kurz unverändert, gilt es als fertig
            else if (current < norm.size) { settleText = first; main.postDelayed(settle, 600) }
        }
        // Am Ende einer Äußerung: Alternativen für das aktuelle Wort prüfen (auch getrennt/zusammen geschrieben)
        if (final && current < norm.size) {
            for (alt in texts.drop(1)) {
                val at = alt.split(Regex("\\s+")).map { normalize(it) }.filter { it.isNotEmpty() }
                var hit = false
                for (i in at.indices) {
                    if (matches(norm[current], at[i])) { hit = true; break }
                    if (i + 1 < at.size && matches(norm[current], at[i] + at[i + 1])) { hit = true; break }
                }
                if (hit) { current++; break }
            }
        }
        if (current >= norm.size) {
            done = true; listening = false
            mic?.stop(); mic = null
            try { recognizer?.cancel() } catch (_: Exception) { }
            muteBeeps(false)
        }
    }

    private val listener = object : RecognitionListener {
        override fun onReadyForSpeech(params: Bundle?) { error = ""; listening = true }
        override fun onBeginningOfSpeech() {}
        override fun onRmsChanged(rmsdB: Float) { if (mic == null) level = ((rmsdB + 2f) / 12f).coerceIn(0f, 1f) }
        override fun onBufferReceived(buffer: ByteArray?) {}
        override fun onEndOfSpeech() { if (mic == null) level = 0f }
        override fun onError(code: Int) {
            if (mic != null) {
                // Puffer-Verfahren: „nichts erkannt“ ist normal; andere Fehler zählen als Fehlschlag
                when (code) {
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { error = "Mikrofon-Berechtigung fehlt"; listening = false; mic?.stop(); mic = null }
                    SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> { error = "Keine Verbindung zur Spracherkennung"; sessionEnded(true) }
                    SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> sessionEnded(false)
                    SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> { try { recognizer?.destroy() } catch (_: Exception) { }; recognizer = null; sessionEnded(true) }
                    else -> { bufferedFails++; sessionEnded(false) }
                }
                return
            }
            level = 0f
            when (code) {
                SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { error = "Mikrofon-Berechtigung fehlt"; listening = false }
                SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> { error = "Keine Verbindung zur Spracherkennung"; restartLater(1500) }
                SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> {
                    try { recognizer?.destroy() } catch (_: Exception) { }
                    recognizer = null; restartLater(600)
                }
                SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> restartLater(250)
                else -> { segmented = false; restartLater(250) }   // keine Sprache erkannt, Zeitüberschreitung … → einfach weiter zuhören
            }
        }
        override fun onResults(results: Bundle?) {
            consume(results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION), true)
            if (mic != null) { error = ""; sessionEnded(true); return }
            restartLater(150)
        }
        override fun onPartialResults(partialResults: Bundle?) {
            consume(partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION), false)
        }
        /** Durchgehende Sitzung (Android 13+): ein Abschnitt ist fertig, das Mikrofon bleibt offen. */
        override fun onSegmentResults(segmentResults: Bundle) {
            consume(segmentResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION), true)
            processed = 0
        }
        override fun onEndOfSegmentedSession() { restartLater(150) }
        override fun onEvent(eventType: Int, params: Bundle?) {}
    }
}

/**
 * Eigene Mikrofonaufnahme mit Vorlaufpuffer und einfacher Sprach-Erkennung über die Lautstärke.
 * Das Mikrofon bleibt offen. Überschreitet der Pegel die Schwelle, ruft [onSpeechStart] mit einer Leitung auf,
 * durch die erst der Vorlauf (die letzten 0,6 s) und dann der laufende Ton fließt. Nach 1,1 s Stille wird die
 * Leitung geschlossen (Abschnitt zu Ende); beim nächsten Sprechen beginnt ein neuer Abschnitt.
 */
class BufferedMic(
    private val onLevel: (Float) -> Unit,
    private val onSpeechStart: (ParcelFileDescriptor) -> Unit,
    private val onFail: () -> Unit
) {
    companion object { const val RATE = 16000; private const val FRAME = 320 }      // 20 ms je Block

    @Volatile private var running = false
    private var thread: Thread? = null
    /** Die Erkennung arbeitet den letzten Abschnitt noch ab: solange keinen neuen beginnen. */
    @Volatile private var busy = false
    fun sessionDone() { busy = false }

    @android.annotation.SuppressLint("MissingPermission")
    fun start(): Boolean {
        val min = AudioRecord.getMinBufferSize(RATE, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
        if (min <= 0) return false
        val rec = try {
            AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, RATE, AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT, maxOf(min, FRAME * 2 * 16))
        } catch (e: Exception) { return false }
        if (rec.state != AudioRecord.STATE_INITIALIZED) { try { rec.release() } catch (_: Exception) { }; return false }
        try { rec.startRecording() } catch (e: Exception) { try { rec.release() } catch (_: Exception) { }; return false }
        running = true
        thread = Thread({ loop(rec) }, "BufferedMic").also { it.start() }
        return true
    }

    fun stop() { running = false; thread = null }

    private fun loop(rec: AudioRecord) {
        val frame = ShortArray(FRAME)
        val ringN = 30                                   // 30 Blöcke = 0,6 s Vorlauf
        val ring = Array(ringN) { ByteArray(FRAME * 2) }
        var ringPos = 0; var ringFill = 0
        var noise = 150f                                 // gleitende Schätzung des Grundgeräuschs
        var waiting = 0                                  // Blöcke, die auf das Ergebnis der Erkennung gewartet wird
        var loud = 0; var quiet = 0
        var queue: LinkedBlockingQueue<ByteArray>? = null
        var writer: Thread? = null
        var sessionFrames = 0
        val end = ByteArray(0)
        try {
            while (running) {
                val n = rec.read(frame, 0, FRAME)
                if (n <= 0) { if (n < 0) { onFail(); break }; continue }
                var sum = 0.0
                for (i in 0 until n) { val v = frame[i].toInt(); sum += (v * v).toDouble() }
                val rms = sqrt(sum / n).toFloat()
                val bytes = ByteArray(n * 2)
                for (i in 0 until n) { val v = frame[i].toInt(); bytes[i * 2] = (v and 0xFF).toByte(); bytes[i * 2 + 1] = ((v shr 8) and 0xFF).toByte() }
                val thr = maxOf(260f, noise * 3f)
                val speech = rms > thr
                if (!speech) noise += (rms - noise) * 0.05f else noise += (rms - noise) * 0.002f
                onLevel(((rms - thr * 0.4f) / (thr * 4f)).coerceIn(0f, 1f))
                val q = queue
                if (q == null) {
                    // Ruhe: Block in den Ringpuffer; auf Sprache warten
                    System.arraycopy(bytes, 0, ring[ringPos], 0, minOf(bytes.size, FRAME * 2))
                    ringPos = (ringPos + 1) % ringN; if (ringFill < ringN) ringFill++
                    loud = if (speech) loud + 1 else 0
                    // Meldet sich die Erkennung 8 s lang nicht zurück, kommt das Gerät mit dem Verfahren nicht zurecht
                    if (busy) { if (++waiting > 400) { onFail(); break } } else waiting = 0
                    if (loud >= 2 && !busy) {
                        // Sprache beginnt: Leitung öffnen, Vorlauf hineinlegen, Erkennung starten
                        val pipe = try { ParcelFileDescriptor.createPipe() } catch (e: Exception) { onFail(); break }
                        val nq = LinkedBlockingQueue<ByteArray>()
                        for (k in 0 until ringFill) nq.add(ring[(ringPos - ringFill + k + ringN * 2) % ringN].copyOf())
                        val out = ParcelFileDescriptor.AutoCloseOutputStream(pipe[1])
                        writer = Thread({
                            try { while (true) { val b = nq.take(); if (b.isEmpty()) break; out.write(b) } } catch (_: Exception) { }
                            try { out.close() } catch (_: Exception) { }
                        }, "BufferedMicOut").also { it.start() }
                        queue = nq; busy = true; quiet = 0; loud = 0; sessionFrames = 0; ringFill = 0
                        onSpeechStart(pipe[0])
                    }
                } else {
                    q.add(bytes); sessionFrames++
                    quiet = if (speech) 0 else quiet + 1
                    // Liest die Erkennung nicht mit (Stau über 6 s), kommt das Gerät mit dem Verfahren nicht zurecht
                    if (q.size > 300) { q.clear(); q.add(end); queue = null; onFail(); break }
                    // 1,1 s Stille (oder 25 s am Stück): Abschnitt beenden, die Erkennung liefert ihr Ergebnis
                    if (quiet >= 55 || sessionFrames > 1250) { q.add(end); queue = null; quiet = 0 }
                }
            }
        } catch (e: Exception) {
            onFail()
        } finally {
            queue?.add(end)
            try { rec.stop() } catch (_: Exception) { }
            try { rec.release() } catch (_: Exception) { }
            onLevel(0f)
        }
    }
}

