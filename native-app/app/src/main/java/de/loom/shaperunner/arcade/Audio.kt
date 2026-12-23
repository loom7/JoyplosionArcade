package de.loom.shaperunner.arcade

/**
 * ============================================================================
 *  Audio-Bausteine für Minispiele (8-Bit-Ära, alles synthetisch)
 * ============================================================================
 */

/** Wellenformen wie bei NES/C64/Game Boy. */
object Wave {
    const val PULSE12 = 0   // 12,5 % Pulsbreite – dünn, nasal (NES)
    const val PULSE25 = 1   // 25 % – klassischer NES-Lead
    const val PULSE50 = 2   // Rechteck – hohl, Game Boy
    const val TRI = 3       // Dreieck – weicher NES-Bass/Flöte
    const val SAW = 4       // Sägezahn – scharf, C64
    const val SINE = 5      // Sinus – rund, glockig
    const val NOISE = 6     // Rauschen (nur für SFX sinnvoll)
}

/** Schlagzeugmuster der Musik. */
object Drums {
    const val NONE = 0
    const val ROCK = 1      // Kick 1+3, Snare 2+4, Achtel-Hats
    const val DISCO = 2     // Four-on-the-floor, offene Offbeat-Hats
    const val MARCH = 3     // Marsch: Kick auf jedem Schlag, Snare-Wirbel
    const val SHUFFLE = 4   // geswingter Shuffle
    const val BREAK = 5     // Breakbeat, synkopiert
    const val HALF = 6      // Halftime, getragen
    const val WALTZ = 7     // 3/4-Gefühl (Kick 1, Hat 2+3) – im 4/4-Raster angenähert
}

/** Bassfiguren. */
object BassStyle {
    const val ROOT8 = 0     // Grundton in Achteln
    const val WALK = 1      // laufender Bass (Viertel)
    const val OOMPAH = 2    // Grundton/Quinte im Wechsel
    const val OCTAVE = 3    // Oktavsprünge in Achteln (Disco)
    const val ARP = 4       // gebrochener Akkord in Sechzehnteln
    const val PEDAL = 5     // lang gehaltener Grundton
}

/** Gängige Tonleitern (Halbtonschritte). */
object Scales {
    val MAJOR = intArrayOf(0, 2, 4, 5, 7, 9, 11)
    val MINOR = intArrayOf(0, 2, 3, 5, 7, 8, 10)
    val HARM_MINOR = intArrayOf(0, 2, 3, 5, 7, 8, 11)
    val DORIAN = intArrayOf(0, 2, 3, 5, 7, 9, 10)
    val MIXOLYDIAN = intArrayOf(0, 2, 4, 5, 7, 9, 10)
    val LYDIAN = intArrayOf(0, 2, 4, 6, 7, 9, 11)
    val PHRYGIAN = intArrayOf(0, 1, 3, 5, 7, 8, 10)
    /** Pentatonik wird intern auf 7 Stufen gestreckt (Wiederholung), damit Akkordbildung funktioniert. */
    val PENTA_MAJOR = intArrayOf(0, 2, 4, 7, 9, 12, 14)
    val PENTA_MINOR = intArrayOf(0, 3, 5, 7, 10, 12, 15)
    val WHOLE_TONE = intArrayOf(0, 2, 4, 6, 8, 10, 12)
}

/**
 * Soundtrack-Beschreibung. Die [ChipMusic]-Engine erzeugt daraus eine eingängige, sich wiederholende
 * Melodie (Motiv A A' B A'' über 8 Takte), Bass, Akkord-Arpeggio und Schlagzeug.
 *
 * @param bpm Tempo bei Intensität 0, [bpmMax] bei Intensität 1
 * @param root MIDI-Grundton (z. B. 60 = C4); Melodie liegt 1–2 Oktaven darüber
 * @param scale Tonleiter (7 Stufen, siehe [Scales])
 * @param progression Akkord-Stufen je Takt (0-basiert, 0 = I, 3 = IV, 4 = V, 5 = vi …), Länge 4 oder 8
 * @param leadWave/bassWave/arpWave siehe [Wave]
 * @param drums siehe [Drums]; [bassStyle] siehe [BassStyle]
 * @param swing 0 = gerade, 0.33 = Triolen-Swing
 * @param density Notendichte der Melodie 0.2 (ruhig) … 0.9 (quirlig)
 * @param leadOctave Oktavlage der Melodie relativ zu root (meist 1)
 * @param echo Echo-Anteil 0 … 0.5; [vibrato] 0 … 1
 * @param seed bestimmt die Melodie – gleicher Seed = gleiches Lied
 */
class Song(
    val bpm: Float,
    val bpmMax: Float,
    val root: Int,
    val scale: IntArray,
    val progression: IntArray,
    val leadWave: Int,
    val bassWave: Int,
    val arpWave: Int,
    val drums: Int,
    val bassStyle: Int,
    val swing: Float = 0f,
    val density: Float = 0.55f,
    val leadOctave: Int = 1,
    val echo: Float = 0.2f,
    val vibrato: Float = 0.3f,
    val seed: Int = 1,
    /** true = keine Musik, nur ein gleichbleibender, leiser Ambient-Klang (Grundton-Bordun + Wind). */
    val ambient: Boolean = false,
    /** Handgeschriebene Komposition; ersetzt die erzeugte Melodie (siehe [Tune]). */
    val tune: Tune? = null,
    /**
     * Fertig gemischte Musikschleife aus den App-Dateien (assets/music/<Name>.wav, Mono, 16 Bit). Ist sie
     * vorhanden, wird sie statt der erzeugten Musik gespielt; mit steigender Intensität läuft sie bis zu
     * 10 % schneller (und entsprechend höher). [loopBpm] ist ihr Grundtempo für den Takt der Spiele.
     */
    val loop: String? = null,
    val loopBpm: Float = 120f
)

/** Lädt Musikschleifen aus den App-Dateien. [open] wird von der App gesetzt; ohne sie (Tests) gibt es keine Schleifen. */
object LoopStore {
    class Loop(val data: FloatArray, val rate: Int)
    @Volatile var open: ((String) -> java.io.InputStream?)? = null
    private val cache = HashMap<String, Loop?>()

    @Synchronized fun get(name: String): Loop? {
        if (cache.containsKey(name)) return cache[name]
        var loop: Loop? = null
        try {
            val b = open?.invoke("music/$name.wav")?.use { it.readBytes() }
            if (b != null && b.size > 44) {
                fun u16(i: Int) = (b[i].toInt() and 0xFF) or ((b[i + 1].toInt() and 0xFF) shl 8)
                fun u32(i: Int) = u16(i) or (u16(i + 2) shl 16)
                var p = 12; var rate = 22050; var ch = 1; var start = -1; var len = 0
                while (p + 8 <= b.size) {
                    val id = String(b, p, 4, Charsets.US_ASCII); val sz = u32(p + 4)
                    if (id == "fmt ") { ch = u16(p + 10); rate = u32(p + 12) }
                    if (id == "data") { start = p + 8; len = minOf(sz, b.size - start); break }
                    p += 8 + sz + (sz and 1)
                }
                if (start > 0 && len > 0) {
                    val n = len / (2 * ch); val d = FloatArray(n)
                    for (i in 0 until n) d[i] = ((b[start + i * 2 * ch + 1].toInt() shl 8) or (b[start + i * 2 * ch].toInt() and 0xFF)) / 32768f
                    loop = Loop(d, rate)
                }
            }
        } catch (e: Exception) { loop = null }
        cache[name] = loop
        return loop
    }
}

/**
 * Handgeschriebenes Stück für die [ChipMusic]-Engine.
 *
 * Notenschrift je Stimme: Takte durch `|` getrennt, je Takt 16 Sechzehntel durch Leerzeichen getrennt.
 * `d5`, `f#5`, `bb4` = Ton anschlagen, `.` = aushalten, `-` = Pause.
 * [lead] = Hauptmelodie, [harmony] = zweite Stimme (setzt ab mittlerer Spielintensität ein).
 * Bassfiguren ([bassA] für die erste Hälfte, [bassB] für die zweite) beziehen sich auf den Akkord des Takts:
 * `x` = Grundton, `X` = Oktave darüber, `5` = Quinte, `.` = aushalten, `-` = Pause.
 * Schlagzeug als 16 Zeichen: `x` = Schlag, `o` = offene Hi-Hat, `.` = nichts.
 * [scoop] 0..1: Töne werden von unten angeschliffen (federnder „Gummi“-Ansatz).
 * [bassOctave], [bassGain], [leadGain] und [sparkle] regeln die Abmischung.
 */
class Tune(
    val lead: String,
    val harmony: String? = null,
    val bassA: String? = null,
    val bassB: String? = null,
    val kick: String? = null,
    val snare: String? = null,
    val hat: String? = null,
    val scoop: Float = 0f,
    val harmonyWave: Int = Wave.TRI,
    /** Bass um so viele Oktaven versetzen (1 = eine Oktave höher, auf Handylautsprechern besser hörbar). */
    val bassOctave: Int = 0,
    val bassGain: Float = 1f,
    val leadGain: Float = 1f,
    /** Bei hoher Spielintensität die Melodie eine Oktave höher leise mitspielen (dritte Stimme). */
    val sparkle: Boolean = false,
    /** Lautstärke von Snare und Hi-Hat (1 = wie bei erzeugten Liedern). */
    val drumGain: Float = 1f,
    /** Tiefster Ton der Bassdrum in Hz (45 = tief; 80–100 ist auf Handylautsprechern besser hörbar). */
    val kickHz: Float = 45f,
    // ----- Angaben je Takt (alle optional; Takte durch `|` getrennt, kürzere Listen wiederholen sich) -----
    /** Tempofaktor je Takt (1 = Liedtempo), z. B. für einen langsameren Mittelteil. */
    val barTempo: FloatArray? = null,
    /** Wellenform der Hauptstimme je Takt (Klangwechsel). */
    val barLeadWave: IntArray? = null,
    /** Bassfigur je Takt (Zeichen wie bei [bassA]); ersetzt [bassA]/[bassB]. */
    val bassBars: String? = null,
    /** Kurze Akkordtupfer je Takt, 16 Zeichen: `x` = Akkord des Takts anschlagen (z. B. auf den Offbeats). */
    val stabs: String? = null,
    /** Schlagzeug je Takt, je 16 Zeichen; ersetzt [kick]/[snare]/[hat]. */
    val kickBars: String? = null,
    val snareBars: String? = null,
    val hatBars: String? = null,
    /** Zweite Stimme immer spielen (sonst erst ab mittlerer Intensität). */
    val harmonyAlways: Boolean = false,
    /** Kein automatisches Arpeggio bei höherer Intensität. */
    val noArp: Boolean = false,
    /** Automatischer Wirbel am Ende jedes achten Takts. */
    val autoFill: Boolean = true,
    // ----- Erweiterungen für „bunte“ Stücke (alle optional; ohne Angabe klingt alles wie bisher) -----
    /** Halbton-Versatz des Taktakkords je Takt (für geliehene Akkorde wie bVI/bVII und Rückungen); wirkt auf Bass, Tupfer und Arpeggio. */
    val chordShift: IntArray? = null,
    /** Ausgeschriebene Basslinie in Notenschrift wie [lead] (absolute Töne); ersetzt [bassBars]/[bassA]/[bassB]. */
    val bassLine: String? = null,
    /** Dritte ausgeschriebene Stimme (Gegenmelodie, Arpeggien) in Notenschrift wie [lead]; kürzere Stimmen wiederholen sich. */
    val counter: String? = null,
    val counterWave: Int = Wave.PULSE12,
    val counterGain: Float = 1f,
    /** Anteil der dritten Stimme, der ins Echo geht (0 = trocken). */
    val counterEcho: Float = 0f,
    /** Zusätzliches Schlagwerk je Takt, je 16 Zeichen: `1`/`2`/`3` = hohe/mittlere/tiefe Tom (Pauke), `c` = Becken, `.` = nichts. */
    val percBars: String? = null,
    /** Wiedereinstieg: Nach dem ersten vollen Durchlauf wird ab diesem Takt (0-basiert) wiederholt – so erklingt ein Intro nur einmal. 0 = alles wiederholen. */
    val loopStart: Int = 0
)

/**
 * Soundeffekt-Definition. Tonhöhe gleitet in [dur] Sekunden von [f0] nach [f1] Hz
 * (exponentiell). Optional [arp]: Halbtonschritte, die nacheinander gleichmäßig über die Dauer
 * gespielt werden (z. B. Münz-/Power-up-Jingles: intArrayOf(0, 4, 7, 12)).
 * [noise] mischt Rauschen bei (0..1), [vol] Lautstärke (0.1 leise … 0.5 laut),
 * [crush] Bitreduktion 0 (aus) … 1 (stark), [vibrato] Tiefe 0..1.
 */
class SfxDef(
    val wave: Int,
    val f0: Float,
    val f1: Float,
    val dur: Float,
    val vol: Float = 0.3f,
    val noise: Float = 0f,
    val arp: IntArray? = null,
    val crush: Float = 0f,
    val vibrato: Float = 0f
)
