package de.loom.shaperunner.games

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.Shader
import android.graphics.Typeface
import de.loom.shaperunner.arcade.*
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Sky Flip – Raumgleiter auf zwei schwebenden Neonstraßen (Boden und Decke), nach dem Prinzip von SkyRoads (1993),
 * erweitert um Schwerkraft-Umkehr.
 *
 * Koordinaten: Reihe r (Fahrtrichtung, 1 = eine Kachel), Spur 0..4 (Welt), Seite 0 = Boden, 1 = Decke.
 * [y] ist die Höhe über der jeweils eigenen Fahrbahn (zeigt immer von der Fahrbahn weg).
 * Das Grundtempo hängt nur von der Reihe ab ([vAt]); dadurch kennt der Generator beim Bauen das Tempo genau.
 * Sprünge sind über die Strecke (nicht die Zeit) definiert und damit unabhängig von Schub und Bremse.
 */
class SkyFlip : MiniGame() {
    override val info = GameInfo(
        27, "skyflip", "Sky Flip", "SkyRoads (1993)",
        "Tippe links/rechts für die Spur. Beide Seiten zugleich (oder die Konsole unten) springt, zweimal schnell dreht die Schwerkraft.",
        "Tap left/right to change lanes. Both sides at once (or the console below) jumps, twice quickly flips gravity."
    )
    override val theme = Theme(
        0xFF120B33.toInt(), 0xCC2A1C66.toInt(), Color.WHITE, 0xFFFFA3DC.toInt(), 0xFF7FE8FF.toInt(),
        Typeface.create("sans-serif-condensed", Typeface.BOLD)
    )

    /** „Pastell-Orbit“, G-Dur, 16 Takte A A' B A''. Hook: 3-3-2-Aufstieg mit fallender Antwort. */
    override val song = Song(
        bpm = 122f, bpmMax = 164f, root = 50, scale = Scales.MAJOR, progression = intArrayOf(0, 4, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 0, 3, 0, 0, 5, 0, 0, 0, 5, 0, 3, 0, 0, 0, 0, 4, 0, 0, 0, 4, 0, 0),
        leadWave = Wave.PULSE25, bassWave = Wave.PULSE50, arpWave = Wave.PULSE12, drums = Drums.ROCK, bassStyle = BassStyle.ROOT8,
        swing = 0f, echo = 0.25f, vibrato = 0.4f,
        tune = Tune(
            lead = """
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . e5 f#5 |
                d5 . . b5 . . a5 . . . . . . . e5 f#5 |
                g5 . . e6 . . d6 . . . . . . . b5 a5 |
                g5 . . e5 . . c6 . . . b5 . a5 . . . |
                f#5 . . e5 . . d5 . . . . . . . e5 f#5 |
                d5 . . b5 . . a5 . . . . . . . e5 f#5 |
                g5 . . e6 . . d6 . . . . . . . d6 e6 |
                f6 . . d6 . . bb5 . . . c6 . d6 . . . |
                e6 . . d6 . . c6 . . . . . . . e5 f#5 |
                d5 . . b5 . . a5 . . . . . . . e5 f#5 |
                g5 . . e6 . . d6 . . . . . . . b5 a5 |
                g5 . . e5 . . c6 . . . b5 . a5 . . . |
                f#5 . . e5 . . d5 . . . . . . . e5 f#5 |
                d5 . . b5 . . a5 . . . . . . . e5 f#5 |
                g5 . . e6 . . d6 . . . . . . . d6 e6 |
                f6 . . d6 . . bb5 . . . c6 . d6 . . . |
                e6 . . d6 . . c6 . . . . . . . e5 f#5 |
                d5 . . . . . . . b5 . . . . . . . |
                a5 . . . . . . . g#5 . . . . . . . |
                g5 . . . . . . . e6 . . . . . . . |
                d6 . . . . . . . . . . . a5 . - . |
                d5 . . . . . . . b5 . . . . . . . |
                e6 . . . . . . . c#6 . . . b5 . . . |
                d6 . . . . . . . b5 . . . g5 . b5 . |
                a#5 . . . . . c#6 . . . . . f#6 . . . |
                b4 . . g#5 . . f#5 . . . . . . . g#5 a#5 |
                b5 . . c#6 . . d#6 . . . . . - . f#5 g#5 |
                e5 . . c#6 . . b5 . . . . . . . f#5 g#5 |
                a5 . . f#6 . . e6 . . . . . . . c#6 b5 |
                a5 . . f#5 . . d6 . . . c#6 . b5 . . . |
                g#5 . . f#5 . . e5 . . . . . . . f#5 g#5 |
                e5 . . c#6 . . b5 . . . . . . . f#5 g#5 |
                a5 . . f#6 . . e6 . . . . . . . e6 f#6 |
                g6 . . e6 . . c6 . . . d6 . e6 . . . |
                f#6 . . e6 . . d6 . . . . . . . e5 f#5
            """,
            harmony = """
                - . . . . . . . . . . . . . . . |
                - . . . . . . . c#5 . . . a4 . - . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . g5 . . f#5 . . . . . . . - . |
                d5 . . c6 . . b5 . . . . . . . - . |
                bb4 . . d5 . . f5 . . . g5 . f5 . . . |
                g4 . . . . . e5 . . . . . . . - . |
                - . . g5 . . f#5 . . . . . . . - . |
                d5 . . c6 . . b5 . . . . . . . - . |
                e5 . . c5 . . e5 . . . g5 . e5 . . . |
                d5 . . a4 . . f#4 . . . . . . . - . |
                - . . g5 . . f#5 . . . . . . . - . |
                d5 . . c6 . . b5 . . . . . . . - . |
                bb4 . . d5 . . f5 . . . g5 . f5 . . . |
                g4 . . . . . e5 . . . . . . . - . |
                f#4 . . . . . . . d5 . . . b4 . . . |
                e5 . . . . . . . b4 . . . . . c#5 . |
                e5 . . . . . . . c5 . . . g4 . . . |
                f#4 . . . a4 . . . d5 . . . f#5 . - . |
                f#4 . . . . . . . d5 . . . b4 . . . |
                g#4 . . . b4 . . . e5 . . . g#5 . . . |
                b4 . . . . . . . g4 . . . b4 . d5 . |
                f#5 . . . . . e5 . . . . . c#5 . . . |
                - . . e5 . . d#5 . . . . . . . - . |
                d#5 . . e5 . . f#5 . . . . . - . . . |
                - . . a5 . . g#5 . . . . . . . - . |
                e5 . . d6 . . c#6 . . . . . . . - . |
                f#5 . . d5 . . f#5 . . . a5 . f#5 . . . |
                e5 . . b4 . . g#4 . . . . . . . - . |
                - . . a5 . . g#5 . . . . . . . - . |
                e5 . . d6 . . c#6 . . . . . . . - . |
                c5 . . e5 . . g5 . . . a5 . g5 . . . |
                a4 . . . . . f#5 . . . . . . . - .
            """,
            counter = """
                - . . . . . . . . . . . . . . . |
                e6 . . c#6 . . a5 . . . . . . . - . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . f#6 . d6 . - . |
                - . . . . . . . . . b5 . g5 . - . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . a5 . f#5 . - . |
                - . . . . . . . . . f#6 . d6 . - . |
                - . . . . . . . . . b5 . g5 . - . |
                - . . . . . . . . . . . . . . . |
                - . . . . . . . . . g5 . e5 . - . |
                - . . . f#6 . . . - . . . d6 . . . |
                - . . . e6 . . . - . . . b5 . . . |
                - . . . c6 . . . - . . . g5 . . . |
                - . . . f#6 . . . - . . . d6 . . . |
                - . . . f#6 . . . - . . . d6 . . . |
                - . . . b5 . . . - . . . e6 . . . |
                - . . . g6 . . . - . . . d6 . g6 . |
                c#6 . f#6 . c#6 . e6 . a#5 . e6 . c#6 . a#5 . |
                b5 . . . b5 . . . b5 . . . b5 . - . |
                - . . . . . . . f#6 . . . - . . . |
                - . . . . . b5 . e6 . b5 . g#5 . b5 . |
                - . . . . . c#6 . e6 . c#6 . a5 . c#6 . |
                d6 . a5 . f#5 . a5 . d6 . a5 . f#5 . a5 . |
                - . . . . . b5 . e6 . b5 . g#5 . b5 . |
                - . . . . . b5 . e6 . b5 . g#5 . b5 . |
                - . . . . . c#6 . e6 . c#6 . a5 . c#6 . |
                e6 . c6 . g5 . c6 . e6 . c6 . g5 . c6 . |
                - . . . . . a5 . d6 . a5 . f#5 . - .
            """,
            counterWave = Wave.PULSE12,
            counterGain = 0.8f,
            counterEcho = 0.5f,
            bassLine = """
                d3 . . d3 . . d3 . . . . . . . d3 d3 |
                a3 . . a3 . . a3 . . . a3 . a3 . a3 a3 |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                g3 . g3 g3 g3 . g3 g3 g3 . g3 g3 g3 . d4 . |
                c3 . c3 c3 c3 . c3 c3 c3 . c3 c3 c3 . c4 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . a3 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                g3 . g3 g3 g3 . g3 g3 g3 . g3 g3 g3 . d4 . |
                bb3 . bb3 bb3 bb3 . bb3 bb3 bb3 . bb3 bb3 bb3 . f3 . |
                c4 . c4 c4 c4 . c4 c4 c4 . c4 c4 c3 . c3 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                g3 . g3 g3 g3 . g3 g3 g3 . g3 g3 g3 . d4 . |
                c3 . c3 c3 c3 . c3 c3 c3 . c3 c3 c3 . c4 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . a3 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                g3 . g3 g3 g3 . g3 g3 g3 . g3 g3 g3 . d4 . |
                bb3 . bb3 bb3 bb3 . bb3 bb3 bb3 . bb3 bb3 bb3 . f3 . |
                c4 . c4 c4 c4 . c4 c4 c4 . c4 c4 c3 . c3 . |
                b3 . . . . . f#4 . b3 . . . . . - . |
                e3 . . . . . b3 . e3 . . . . . - . |
                c4 . . . . . g3 . c4 . . . . . - . |
                d3 . . . . . a3 . d3 . . . a3 . d3 . |
                b3 . . . . . f#4 . b3 . . . . . - . |
                e3 . . . . . b3 . e3 . . . . . - . |
                g3 . . . . . d4 . g3 . . . . . - . |
                f#3 . . . f#3 . . . f#3 . f#3 . f#3 . f#3 . |
                b3 . b3 . b3 . b3 . b3 . b3 . b3 . b3 . |
                b3 . b3 . b3 . b3 . b3 b3 b3 b3 - . . . |
                e3 . e3 e3 e3 . e3 e3 e3 . e3 e3 e3 . e4 . |
                a3 . a3 a3 a3 . a3 a3 a3 . a3 a3 a3 . e4 . |
                d3 . d3 d3 d3 . d3 d3 d3 . d3 d3 d3 . d4 . |
                e3 . e3 e3 e3 . e3 e3 e3 . e3 e3 e3 . b3 . |
                e3 . e3 e3 e3 . e3 e3 e3 . e3 e3 e3 . e4 . |
                a3 . a3 a3 a3 . a3 a3 a3 . a3 a3 a3 . e4 . |
                c4 . c4 c4 c4 . c4 c4 c4 . c4 c4 c4 . g3 . |
                d4 . d4 d4 d4 . d4 d4 d4 . d4 d4 d3 . d3 .
            """,
            chordShift = intArrayOf(0, 0, 0, 0, -2, 0, 0, 0, -4, -2, 0, 0, -2, 0, 0, 0, -4, -2, 0, 2, -2, 0, 0, 2, 0, 4, -3, -3, 2, 0, 0, 2, 2, 0, -2, 0),
            barLeadWave = intArrayOf(1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 2, 2, 3, 3, 3, 3, 3, 3, 3, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1),
            stabs = "x..x..x......... | x..x..x......... | ..........x.x... | ..........x.x... | " +
                "................ | ..........x.x... | x.........x.x... | x.........x.x... | " +
                "x.....x......... | x.........x.x... | x..x..x......... | x..x..x......... | " +
                "......x...x..... | x..x..x......... | x..x..x......... | x..x..x......... | " +
                "x.....x...x..... | x..x..x......... | ................ | ................ | " +
                "................ | ................ | ................ | ................ | " +
                "................ | x............... | x..x..x......... | x..x..x......... | " +
                "x..x..x......... | x..x..x......... | x.....x...x..... | x..x..x......... | " +
                "x..x..x......... | x..x..x......... | x..x..x...x.x... | x..x..x.........",
            kickBars = "................ | ..........x..... | x...x...x...x... | x...x...x...x... | " +
                "x...x...x...x... | x...x...x...x.x. | x...x...x...x... | x...x...x...x... | " +
                "x...x...x...x... | x...x...x....... | x..x..x.x...x... | x..x..x.x...x... | " +
                "x...x...x...x... | x..x..x.x...x.x. | x..x..x.x...x... | x..x..x.x...x... | " +
                "x...x...x...x... | x..x..x......... | x.........x..... | x.........x..... | " +
                "x.........x..... | x.........x..... | x.....x...x..... | x.....x...x..... | " +
                "x.....x...x..... | x.......x....... | x...x...x...x... | x...x...x.x..... | " +
                "x..x..x.x...x... | x..x..x.x...x... | x...x...x...x... | x..x..x.x...x... | " +
                "x..x..x.x...x... | x..x..x.x...x... | x...x...x...x... | x..x..x.........",
            snareBars = "................ | ....x.......x.xx | ....x.......x... | ....x.......x... | " +
                "....x.......x... | ....x.......x..x | ....x.......x... | ....x.......x... | " +
                "....x.......x... | ....x.....x.x.xx | ....x.......x... | ....x..x....x... | " +
                "....x.......x... | ....x.......x.xx | ....x.......x... | ....x..x....x... | " +
                "....x.......x... | ....x.......x... | ........x....... | ........x....... | " +
                "........x....... | ........x.....x. | ........x....... | ........x....... | " +
                "........x....... | ........x...x.x. | ....x.......x... | ....x...x....... | " +
                "....x.......x... | ....x..x....x... | ....x.......x... | ....x.......x.xx | " +
                "....x.......x... | ....x..x....x... | ....x.......x... | ....x.......x...",
            hatBars = "................ | x...x...x...x... | x.xxx.xxx.xxx.xx | x.xxx.xxx.xxx.xx | " +
                "x.xxx.xxx.xxx.xx | x.xxx.xxx.xxx.o. | x.xxx.xxx.xxx.xx | x.xxx.xxx.xxx.xx | " +
                "x.xxx.xxx.xxx.xx | x.xxx.xxx....... | x.xxo.xxx.xxo.xx | x.xxo.xxx.xxo.xx | " +
                "x.xxo.xxx.xxo.xx | x.xxo.xxx.xxo... | x.xxo.xxx.xxo.xx | x.xxo.xxx.xxo.xx | " +
                "x.xxo.xxx.xxo.xx | x.xxo.xxx....... | ..x...x...x...o. | ..x...x...x...o. | " +
                "..x...x...x...o. | ..x...x...x..... | x.x.x.x.x.x.x.o. | x.x.x.x.x.x.x.o. | " +
                "x.x.x.x.x.x.x.o. | x.x.x.x.x.x.x.x. | x.x.x.x.x.x.x.x. | x.x.x.x.xxxx.... | " +
                "xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxx.. | " +
                "xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxoxxxox | xxoxxxoxxxox....",
            percBars = "3..3..3.....21.. | 3..3..3.....21.. | c............... | ................ | " +
                "................ | ................ | ................ | ................ | " +
                "c............... | ..........1.2... | c............... | ................ | " +
                "................ | ................ | ................ | ................ | " +
                "c............... | ........1.1.23.. | c............... | ................ | " +
                "................ | ............3... | ................ | ................ | " +
                "................ | ..........3.3... | ..3...3...3..... | ..........1223.. | " +
                "c............... | ................ | ................ | ................ | " +
                "c............... | ................ | c............... | ........2.2.3...",
            harmonyWave = Wave.TRI,
            harmonyAlways = true,
            noArp = false,
            autoFill = false,
            bassGain = 0.42f,
            leadGain = 1.15f,
            sparkle = true,
            drumGain = 0.85f,
            kickHz = 115f,
            loopStart = 10
        )
    )

    override val sfx = arrayOf(
        SfxDef(Wave.TRI, 520f, 760f, 0.05f, 0.10f),                                              // 0 Spurwechsel
        SfxDef(Wave.PULSE25, 330f, 820f, 0.16f, 0.17f),                                          // 1 Sprung
        SfxDef(Wave.TRI, 240f, 110f, 0.08f, 0.20f, noise = 0.15f),                               // 2 Landung
        SfxDef(Wave.PULSE25, 1175f, 1175f, 0.12f, 0.14f, arp = intArrayOf(0, 7)),                // 3 Stern
        SfxDef(Wave.SAW, 220f, 1100f, 0.34f, 0.18f, noise = 0.2f),                               // 4 Boost
        SfxDef(Wave.SINE, 294f, 294f, 0.60f, 0.34f, noise = 0.22f,
            arp = intArrayOf(0, 3, 6, 9, 12, 15, 18, 21, 24, 22, 19, 16, 12, 9, 7), vibrato = 0.3f), // 5 Umkehr-Whoosh
        SfxDef(Wave.TRI, 587f, 587f, 0.40f, 0.26f, arp = intArrayOf(0, 5, 9, 12, 17)),           // 6 Schild
        SfxDef(Wave.PULSE50, 784f, 784f, 0.26f, 0.17f, arp = intArrayOf(0, 12, 0, 12)),          // 7 Warnung
        SfxDef(Wave.NOISE, 5200f, 260f, 0.65f, 0.42f, crush = 0.4f),                             // 8 Explosion
        SfxDef(Wave.TRI, 900f, 90f, 0.62f, 0.28f, vibrato = 0.5f),                               // 9 Absturz
        SfxDef(Wave.PULSE50, 190f, 120f, 0.11f, 0.17f, crush = 0.4f),                            // 10 Anstoßen / Bremse
        SfxDef(Wave.TRI, 784f, 784f, 0.22f, 0.13f, arp = intArrayOf(0, 7, 14)),                 // 11 neuer Abschnitt
        SfxDef(Wave.PULSE25, 1319f, 1319f, 0.12f, 0.14f, arp = intArrayOf(0, 7)),                // 12–17 Sternserie, steigende Tonfolge
        SfxDef(Wave.PULSE25, 1480f, 1480f, 0.12f, 0.14f, arp = intArrayOf(0, 7)),
        SfxDef(Wave.PULSE25, 1760f, 1760f, 0.12f, 0.13f, arp = intArrayOf(0, 7)),
        SfxDef(Wave.PULSE25, 1976f, 1976f, 0.12f, 0.13f, arp = intArrayOf(0, 7)),
        SfxDef(Wave.PULSE25, 2349f, 2349f, 0.12f, 0.12f, arp = intArrayOf(0, 7)),
        SfxDef(Wave.PULSE25, 2637f, 2637f, 0.14f, 0.12f, arp = intArrayOf(0, 7, 12)),
        SfxDef(Wave.PULSE25, 2637f, 2637f, 0.16f, 0.12f, arp = intArrayOf(0, 5, 12)),            // 18 Serie ab 25
        SfxDef(Wave.TRI, 988f, 1976f, 0.14f, 0.24f, noise = 0.12f),                              // 19 Knapp vorbei
        SfxDef(Wave.SAW, 294f, 294f, 0.42f, 0.17f, arp = intArrayOf(0, 7, 12, 16, 19, 24))       // 20 Tempostufe
    )

    companion object {
        const val N = 512; const val MSK = N - 1; const val LANES = 5
        // Kacheln
        const val VOID = 0; const val NORM = 1; const val BOOST = 2; const val STICK = 3
        const val FIRE = 4; const val SLIP = 5; const val PAD = 6; const val FLIP = 7; const val AUTO = 8
        // Objekte
        const val O_NONE = 0; const val O_STARMID = 1; const val O_STAR = 2; const val O_STARHI = 3; const val O_SHIELD = 4
        // Abschnittsarten
        const val S_SLALOM = 1; const val S_ISLAND = 2; const val S_ZEBRA = 3; const val S_NARROW = 4; const val S_BOOST = 5; const val S_FIRE = 6
        const val S_TUNNEL = 7; const val S_STAIRS = 8; const val S_SLIP = 9; const val S_STARS = 10; const val S_MIRROR = 11; const val S_AUTO = 12; const val NSEC = 12
        // Bewegungszustände
        const val GROUND = 0; const val AIR = 1; const val FLIPPING = 2; const val FALL = 3; const val DYING = 4

        const val V0 = 7f; const val V1 = 20f; const val RAMP = 80f; const val VMAX = 32f; const val ACC2 = 0.26f
        const val ROW1 = (V1 * V1 - V0 * V0) * RAMP / (2f * (V1 - V0))   // Reihe, an der V1 erreicht ist
        const val RH = 3.2f            // Abstand Boden–Decke
        const val BH = 0.42f           // Blockhöhe
        const val T_LANE = 0.10f       // Dauer Spurwechsel
        const val T_FLIP = 0.60f       // Höchstdauer der Umkehr (aus dem Sprung kürzer)
        const val T_BUMP = 0.24f       // so lange nach einem Spurwechsel prallt das Schiff von einer Wand ab statt zu zerschellen
        const val BAR_H = 0.20f        // Höhe der Sprungleiste (Anteil der Bildschirmhöhe)
        const val FLIP_TAP_T = 0.32f   // zweiter Tipp in der Leiste innerhalb dieser Zeit = Umkehr
        const val JUMP_PAIR_T = 0.09f  // linker und rechter Tipp innerhalb dieser Zeit = Sprung
        const val AIR_END_T = 0.15f    // so kurz vor der Landung ist ein Tipp der vorgemerkte nächste Sprung statt einer Umkehr
        const val SW_FLIP = 0.07f      // Wischweg entlang der Leiste für die Umkehr (Anteil der Bildschirmhöhe)
        const val V_LAND = 5f          // Aufsetzgeschwindigkeit nach der Umkehr
        const val VIEW_Y = 0.40f       // Fluchtpunkt: Mitte des sichtbaren Bereichs über der Konsole
        const val T_BOOST = 0.75f; const val T_STICK = 0.55f
        const val AHEAD = 30           // sichtbare Reihen voraus
        const val BEHIND = 3
        const val DIST = 5f            // Abstand Kamera–Schiff
        const val NEAR = 1.7f
        const val BANDS = 6
        const val PIF = PI.toFloat()
        const val NPAL = 5
        private val PAL = arrayOf(   // Boden 1/2, Decke 1/2, Sonne, Hintergrund
            intArrayOf(0xFF6FD3FF.toInt(), 0xFF8FF0E8.toInt(), 0xFFC79BFF.toInt(), 0xFFFFA3DC.toInt(), 0xFFFFC2A0.toInt(), 0xFF1B1150.toInt()),
            intArrayOf(0xFF79F2D8.toInt(), 0xFF8FD0FF.toInt(), 0xFFFFC49A.toInt(), 0xFFFFA0B8.toInt(), 0xFFFF9FCB.toInt(), 0xFF101F55.toInt()),
            intArrayOf(0xFFB7A1FF.toInt(), 0xFF8FB8FF.toInt(), 0xFF86F5DA.toInt(), 0xFFB8F0FF.toInt(), 0xFFFFE09A.toInt(), 0xFF2A1258.toInt()),
            intArrayOf(0xFFFFA6D9.toInt(), 0xFFD3A4FF.toInt(), 0xFF86CCFF.toInt(), 0xFF8CF2EA.toInt(), 0xFFA8C8FF.toInt(), 0xFF34104C.toInt()),
            intArrayOf(0xFFFFC8A0.toInt(), 0xFFFFA9C4.toInt(), 0xFFA3AEFF.toInt(), 0xFFD0A0FF.toInt(), 0xFF9FF0E0.toInt(), 0xFF181A4C.toInt())
        )
        private val TCOL = intArrayOf(0, 0, 0xFF8CFF5A.toInt(), 0xFF6A5AD0.toInt(), 0xFFFF3B52.toInt(), 0xFFB9C2D2.toInt(), 0xFFFFA23A.toInt(), 0xFFFFF05A.toInt(), 0xFFFF6BE8.toInt())
        /** Ab welchem Fortschritt eine Abschnittsart vorkommt. */
        private val SMIN = floatArrayOf(9f, 0f, 0f, 0.14f, 0f, 0f, 0.08f, 0f, 0.05f, 0.08f, 0f, 0.2f, 0.12f)
        private val SCOL = intArrayOf(-1, 0xFFFFFFFF.toInt(), 0xFF7FE8FF.toInt(), 0xFFFFF05A.toInt(), 0xFFC79BFF.toInt(), 0xFF8CFF5A.toInt(), 0xFFFF3B52.toInt(), 0xFFFFC2A0.toInt(), 0xFFFFA3DC.toInt(), 0xFFB9C2D2.toInt(), 0xFFFFE27A.toInt(), 0xFF8FF0E8.toInt(), 0xFFFF6BE8.toInt())
        /** Symbole der Abschnitte als Linien (x1, y1, x2, y2 in -1..1, y nach oben; punktsymmetrisch lesbar). */
        private val SYM = arrayOf(
            floatArrayOf(),
            floatArrayOf(-0.9f, -0.9f, -0.1f, -0.9f, -0.1f, -0.9f, -0.1f, -0.1f, -0.1f, -0.1f, -0.9f, -0.1f, -0.9f, -0.1f, -0.9f, -0.9f, 0.1f, 0.1f, 0.9f, 0.1f, 0.9f, 0.1f, 0.9f, 0.9f, 0.9f, 0.9f, 0.1f, 0.9f, 0.1f, 0.9f, 0.1f, 0.1f),
            floatArrayOf(-0.9f, 0f, -0.35f, 0f, 0.35f, 0f, 0.9f, 0f, -0.6f, 0.2f, -0.3f, 0.75f, -0.3f, 0.75f, 0.3f, 0.75f, 0.3f, 0.75f, 0.6f, 0.2f),
            floatArrayOf(-0.9f, 0.8f, -0.1f, 0.8f, 0.1f, 0.8f, 0.9f, -0.8f, -0.1f, 0.8f, 0.1f, 0.8f, -0.9f, -0.8f, -0.1f, -0.8f, -0.9f, 0.8f, -0.9f, -0.8f, 0.9f, 0.8f, 0.9f, -0.8f, -0.45f, -0.4f, -0.45f, 0.4f, 0.45f, -0.4f, 0.45f, 0.4f),
            floatArrayOf(-0.6f, -0.9f, -0.6f, 0f, -0.6f, 0f, 0.2f, 0f, 0.2f, 0f, 0.2f, 0.9f, -0.2f, -0.9f, -0.2f, -0.35f, -0.2f, -0.35f, 0.6f, -0.35f, 0.6f, -0.35f, 0.6f, 0.9f),
            floatArrayOf(-0.8f, -0.1f, 0f, 0.8f, 0f, 0.8f, 0.8f, -0.1f, -0.8f, -0.8f, 0f, 0.1f, 0f, 0.1f, 0.8f, -0.8f),
            floatArrayOf(-0.7f, -0.8f, -0.8f, 0.1f, -0.8f, 0.1f, -0.35f, -0.2f, -0.35f, -0.2f, 0f, 0.9f, 0f, 0.9f, 0.35f, -0.2f, 0.35f, -0.2f, 0.8f, 0.1f, 0.8f, 0.1f, 0.7f, -0.8f, 0.7f, -0.8f, -0.7f, -0.8f),
            floatArrayOf(-0.8f, -0.8f, -0.8f, 0.2f, -0.8f, 0.2f, -0.4f, 0.8f, -0.4f, 0.8f, 0.4f, 0.8f, 0.4f, 0.8f, 0.8f, 0.2f, 0.8f, 0.2f, 0.8f, -0.8f, -0.4f, -0.8f, -0.4f, 0f, -0.4f, 0f, 0.4f, 0f, 0.4f, 0f, 0.4f, -0.8f),
            floatArrayOf(-0.9f, -0.8f, -0.3f, -0.8f, -0.3f, -0.8f, -0.3f, -0.1f, -0.3f, -0.1f, 0.3f, -0.1f, 0.3f, -0.1f, 0.3f, 0.6f, 0.3f, 0.6f, 0.9f, 0.6f),
            floatArrayOf(-0.9f, -0.8f, -0.1f, 0.8f, -0.4f, -0.8f, 0.4f, 0.8f, 0.1f, -0.8f, 0.9f, 0.8f),
            floatArrayOf(0f, 0.9f, 0.25f, 0.25f, 0.25f, 0.25f, 0.9f, 0f, 0.9f, 0f, 0.25f, -0.25f, 0.25f, -0.25f, 0f, -0.9f, 0f, -0.9f, -0.25f, -0.25f, -0.25f, -0.25f, -0.9f, 0f, -0.9f, 0f, -0.25f, 0.25f, -0.25f, 0.25f, 0f, 0.9f),
            floatArrayOf(-0.9f, 0f, 0.9f, 0f, -0.6f, 0.25f, 0f, 0.85f, 0f, 0.85f, 0.6f, 0.25f, -0.6f, -0.25f, 0f, -0.85f, 0f, -0.85f, 0.6f, -0.25f),
            floatArrayOf(-0.45f, -0.8f, -0.45f, 0.8f, -0.8f, 0.4f, -0.45f, 0.8f, -0.1f, 0.4f, -0.45f, 0.8f, 0.45f, 0.8f, 0.45f, -0.8f, 0.1f, -0.4f, 0.45f, -0.8f, 0.8f, -0.4f, 0.45f, -0.8f)
        )
        private val TIERS = floatArrayOf(10f, 13f, 16f, 20f, 24f, 28f)
        private val PLUS_TXT = Array(16) { "+$it" }
        private val STREAK_TXT = Array(41) { "x$it" }

        // Schiff (Drahtgitter)
        private val SV = floatArrayOf(
            0f, 0.03f, 0.66f,  -0.42f, -0.02f, -0.36f,  0.42f, -0.02f, -0.36f,  -0.17f, 0.05f, -0.50f,  0.17f, 0.05f, -0.50f,
            0f, 0.25f, -0.10f,  -0.40f, 0.30f, -0.58f,  0.40f, 0.30f, -0.58f)
        private val SE = intArrayOf(0, 1, 0, 2, 0, 5, 1, 5, 2, 5, 1, 3, 2, 4, 3, 5, 4, 5, 3, 4, 1, 6, 3, 6, 2, 7, 4, 7)
        private val SF = intArrayOf(0, 1, 5, 0, 2, 5, 1, 3, 5, 2, 4, 5, 3, 4, 5, 1, 3, 6, 2, 4, 7)
        const val NV = 8
        const val NEDGE = 14

        // ----- Tempo und Zeiten, nur abhängig von der Reihe -----
        /** 7 → 20 Kacheln/s in 80 s, danach weiter steigend (0,26 je s) bis 32. */
        fun vAt(row: Float): Float {
            val v = sqrt(V0 * V0 + 2f * ((V1 - V0) / RAMP) * max(0f, row))
            return if (v <= V1) v else min(VMAX, sqrt(V1 * V1 + 2f * ACC2 * (row - ROW1)))
        }
        fun progAt(row: Float) = (vAt(row) - V0) / (V1 - V0)
        /** Sprungweite in Kacheln. */
        fun jumpLen(row: Float): Float { val v = vAt(row); return v * max(0.44f, 0.63f - 0.17f * (v - V0) / (V1 - V0)) }
        const val PADF = 1.7f
        /** Reaktionszeit, mit der der Generator plant (s). */
        fun react(row: Float) = max(0.31f, 0.60f - 0.29f * progAt(row))
    }

    // ------------------------------------------------------------------
    // Strecke (Ringspeicher)
    // ------------------------------------------------------------------
    val tile = Array(2) { ByteArray(N * LANES) }
    val obj = Array(2) { ByteArray(N * LANES) }
    val tun = Array(2) { ByteArray(N * LANES) }
    /** Blockstufen (Höhe in halben Einheiten). */
    val hgt = Array(2) { ByteArray(N * LANES) }
    /** Reihe eines Schwerkraft-Tors bzw. Abschnittsbeginns (Reihe * 16 + Art), sonst 0. */
    val aut = IntArray(N); val sec = IntArray(N)
    /** Garantierter Lösungsweg: Spur je Reihe und Seite, -1 = Seite unpassierbar. */
    val pth = Array(2) { ByteArray(N) }
    /** 1 = in dieser Reihe kann für die nächste Lücke/Wand abgesprungen werden. */
    val jmp = Array(2) { ByteArray(N) }
    /** Reihe, an der diese Seite endet (0 = keine Umkehr-Pflicht angekündigt). */
    val gate = Array(2) { IntArray(N) }
    val cr = IntArray(2)
    private val ln = IntArray(2)
    private var gateSide = 0
    private var rich = 1
    private var nextShieldRow = 0

    private fun ix(r: Int, l: Int) = (r and MSK) * LANES + l
    fun tileAt(s: Int, r: Int, l: Int) = if (l < 0 || l >= LANES || r < 0) VOID else tile[s][ix(r, l)].toInt()
    fun objAt(s: Int, r: Int, l: Int) = if (l < 0 || l >= LANES || r < 0) O_NONE else obj[s][ix(r, l)].toInt()
    fun hgtAt(s: Int, r: Int, l: Int) = if (l < 0 || l >= LANES || r < 0) 0 else hgt[s][ix(r, l)].toInt()
    fun autAt(r: Int) = r > 0 && aut[r and MSK] == r
    fun tunAt(s: Int, r: Int, l: Int) = l in 0 until LANES && r >= 0 && tun[s][ix(r, l)] > 0

    private fun rf() = host.rnd.nextFloat()
    private fun ri(a: Int, b: Int) = if (b <= a) a else host.rnd.nextInt(a, b + 1)
    private fun vr(r: Int) = vAt(r.toFloat())
    private fun reactRows(r: Int) = ceil(vr(r) * react(r.toFloat())).toInt()

    /** Eine Reihe an der Schreibposition anlegen: Spuren lo..hi fest, Rest Lücke. */
    private fun row(s: Int, lo: Int, hi: Int, path: Int) {
        val r = cr[s]
        for (l in 0 until LANES) {
            val i = ix(r, l)
            tile[s][i] = (if (l in lo..hi) NORM else VOID).toByte(); obj[s][i] = 0; tun[s][i] = 0; hgt[s][i] = 0
        }
        pth[s][r and MSK] = path.toByte(); jmp[s][r and MSK] = 0; gate[s][r and MSK] = 0
        cr[s] = r + 1
    }
    private fun rows(s: Int, n: Int, lo: Int, hi: Int, path: Int) { for (i in 0 until n) row(s, lo, hi, path) }
    private fun setT(s: Int, r: Int, l: Int, t: Int) { if (l in 0 until LANES) tile[s][ix(r, l)] = t.toByte() }
    private fun setO(s: Int, r: Int, l: Int, o: Int) { if (l in 0 until LANES) obj[s][ix(r, l)] = o.toByte() }
    private fun setH(s: Int, r: Int, l: Int, h: Int) { if (l in 0 until LANES) hgt[s][ix(r, l)] = h.toByte() }
    private fun step1(a: Int): Int = if (a <= 0) 1 else if (a >= LANES - 1) LANES - 2 else if (host.rnd.nextBoolean()) a + 1 else a - 1
    /** Die letzten n Reihen des Lösungswegs schon auf Spur b legen. */
    private fun rePath(s: Int, n: Int, b: Int) { for (q in 1..n) pth[s][(cr[s] - q) and MSK] = b.toByte() }
    /** Absprungfenster vor einer Lücke/Wand ab Reihe e, Länge g markieren. */
    private fun markJump(s: Int, e: Int, g: Int, wall: Boolean) {
        val j = jumpLen(e.toFloat())
        val from: Int; val to: Int
        if (wall) { from = ceil(e + g + 0.2f - 0.80f * j).toInt(); to = floor(e - 0.20f * j).toInt() - 1 }
        else { from = ceil(e + g - j + 0.4f).toInt(); to = e - 1 }
        for (r in max(0, from)..max(from, to)) jmp[s][r and MSK] = 1
    }

    // ----- Bausteine: bauen je eine Einheit, liefern false, wenn der Platz nicht reicht -----

    /** Zeitfenster (s) für den Absprung vor Lücken; wird mit dem Fortschritt enger. */
    private fun gapMax(r: Int): Int { val f = r.toFloat(); return max(1, floor(jumpLen(f) - (0.31f - 0.11f * min(1.5f, progAt(f))) * vAt(f) - 0.6f).toInt()) }
    /** Zuschlag in Reihen auf jedes Handlungsfenster; oberhalb von 19 Kacheln/s mehr, weil ein Spurwechsel dann mehr Reihen braucht. */
    private fun slack(r: Int) = if (progAt(r.toFloat()) < 0.45f) 2 else 1 + ceil(max(0f, vr(r) - 19f) * 0.13f).toInt()

    /** Slalom: Blockwand mit einer Öffnung, später zwei Spuren Versatz oder direkt danach eine Sprungwand. */
    private fun patSlalom(s: Int, lim: Int): Boolean {
        val c = cr[s]; val rr = reactRows(c); val a = ln[s]; val q = progAt(c.toFloat())
        var b = step1(a); var d = 1
        if (q > 0.2f && rf() < 0.35f) { val b2 = b + (b - a); if (b2 in 0 until LANES) { b = b2; d = 2 } }
        val pre = rr * d + ceil(0.13f * vr(c)).toInt() + slack(c); val len = ri(1, 2)
        val j = jumpLen(c + rr * 2f); val wall = q > 0.12f && rf() < 0.15f + 0.2f * q
        val post = if (wall) rr + ceil(0.45f * j).toInt() + 1 + ceil(j).toInt() + 1 else 0
        if (c + pre + len + post + 1 > lim) return false
        rows(s, pre, 0, 4, a); rePath(s, pre / 2, b)
        val open2 = if (rf() < 0.3f - 0.2f * q) ri(0, 4) else -1
        for (z in 0 until len) { val r = cr[s]; row(s, 0, 4, b); for (l in 0 until LANES) if (l != b && l != open2) setH(s, r, l, 1) }
        ln[s] = b
        if (wall) {
            rows(s, rr + ceil(0.45f * j).toInt(), 0, 4, b)
            val e = cr[s]; row(s, 0, 4, b); for (l in 0 until LANES) setH(s, e, l, 1)
            markJump(s, e, 1, true); rows(s, ceil(j).toInt() + 1, 0, 4, b)
        }
        return true
    }

    /** Sprungserie: Insel mit seitlichem Versatz, dann Lücke. */
    private fun patIsland(s: Int, lim: Int): Boolean {
        val c = cr[s]; val rr = reactRows(c); val a = ln[s]; val q = progAt(c.toFloat())
        val b = if (q > 0.05f && rf() < 0.35f + 0.3f * q) step1(a) else a
        val shift = if (b != a) rr + slack(c) else 0
        val j = jumpLen(c + shift + rr.toFloat()); val gm = gapMax(c + rr); val g = if (q < 0.07f) 1 else ri(max(1, gm - (if (q < 0.6f) 2 else 1)), gm); val land = ceil(j).toInt() + (if (q > 0.9f) 2 else 1) - g
        if (c + shift + rr + slack(c) + g + land > lim) return false
        if (shift > 0) { rows(s, shift, min(a, b), max(a, b), a); rePath(s, shift / 2, b) }
        val w = if (q < 0.3f) 1 else ri(0, 1)
        rows(s, rr + slack(c), max(0, b - w), min(4, b + w), b)
        val e = cr[s]; rows(s, g, 5, 5, b); markJump(s, e, g, false)
        rows(s, land, max(0, b - 1), min(4, b + 1), b)
        ln[s] = b
        return true
    }

    /** Schmalspur: ein Versatz auf ein- bis zweispuriger Straße. */
    private fun patNarrow(s: Int, lim: Int): Boolean {
        val c = cr[s]; val rr = reactRows(c); val single = max(2, rr / 2); val a = ln[s]; val b = step1(a)
        if (c + rr + slack(c) + single > lim) return false
        rows(s, rr + slack(c), min(a, b), max(a, b), a); rePath(s, (rr + 1) / 2, b)
        rows(s, single, b, b, b); ln[s] = b
        return true
    }

    /** Boost-Rausch: Schubfelder und Sterne, breite Straße, Blöcke nur abseits. */
    private fun patBoost(s: Int, lim: Int): Boolean {
        val c = cr[s]; val v = vr(c); val n = ceil(1.15f * v).toInt(); if (c + n > lim) return false
        val a = ln[s]; val b = step1(a); val h = n / 2
        for (i in 0 until n) row(s, 0, 4, if (i < h) a else b)
        setT(s, c + 1, a, BOOST); setT(s, c + h + 1, b, BOOST)
        for (i in 2 until n) if (i != h + 1 && i % 2 == 0) setO(s, c + i, if (i < h) a else b, O_STAR)
        for (k in 0..1) { val l = ri(0, 4); if (l != a && l != b) setH(s, c + ri(n / 2, n - 1), l, 1) }
        ln[s] = b
        return true
    }

    /** Feuerfeld: sicherer Zickzack, manchmal ein Feuerriegel zum Überspringen. */
    private fun patFire(s: Int, lim: Int): Boolean {
        val c = cr[s]; val rr = reactRows(c); val a = ln[s]; val pre = rr + slack(c)
        if (rf() < 0.28f) {
            val j = jumpLen(c + rr * 2f); val q = progAt(c.toFloat()); val g = if (q > 0.9f) max(2, gapMax(c + rr) - ri(0, 1)) else if (q > 0.4f) ri(1, 2) else 1
            if (c + pre + ceil(j).toInt() + 1 > lim) return false
            rows(s, pre, 0, 4, a)
            val e = cr[s]; for (z in 0 until g) { row(s, 0, 4, a); for (l in 0 until LANES) setT(s, e + z, l, FIRE) }
            markJump(s, e, g, false)
            rows(s, ceil(j).toInt() + 1 - g, 0, 4, a)
            return true
        }
        val b = step1(a); val len = max(3, rr - 1)
        if (c + pre + len > lim) return false
        for (z in 0 until pre) { val r = cr[s]; row(s, 0, 4, a); for (l in 0 until LANES) if (l != a && l != b && z > 1) setT(s, r, l, FIRE) }
        rePath(s, pre / 2, b)
        for (z in 0 until len) { val r = cr[s]; row(s, 0, 4, b); for (l in 0 until LANES) if (l != b) setT(s, r, l, FIRE) }
        ln[s] = b
        return true
    }

    /** Drahtgitter-Röhre über der Spur, daneben eine zähe Ausweichspur. */
    private fun patTunnel(s: Int, lim: Int): Boolean {
        val c = cr[s]; val rr = reactRows(c); val n = 3 + (0.24f * vr(c)).toInt(); val pre = rr + slack(c)
        if (c + pre + n + 1 > lim) return false
        val a = ln[s]; val b = step1(a)
        rows(s, pre, min(a, b), max(a, b), a); rePath(s, pre / 2, b)
        for (z in 0 until n) {
            val r = cr[s]; row(s, min(a, b), max(a, b), b)
            tun[s][ix(r, b)] = 1
            if (z > 0) setT(s, r, a, if (z == n - 1) VOID else STICK)
            if (z % 2 == 0) setO(s, r, b, O_STAR)
        }
        ln[s] = b
        row(s, max(0, b - 1), min(4, b + 1), b)
        return true
    }

    /** Treppe: ein oder zwei Stufen aus Blöcken hinaufspringen, oben weiterfahren, hinuntergleiten. */
    private fun patStairs(s: Int, lim: Int): Boolean {
        val c = cr[s]; val rr = reactRows(c); val a = ln[s]; val j = jumpLen(c + rr * 2f); val q = progAt(c.toFloat())
        val steps = if (q > 0.15f && rf() < 0.65f) 2 else 1
        val pre = rr + ceil(0.25f * j).toInt(); val tread = ceil(0.89f * j).toInt() + rr + 1; val down = ceil(0.75f * j).toInt()
        if (c + pre + tread * steps + down > lim) return false
        rows(s, pre, 0, 4, a)
        for (k in 1..steps) {
            val e = cr[s]; markJump(s, e, 0, true)
            for (z in 0 until tread) {
                val r = cr[s]; row(s, 0, 4, a); for (l in 0 until LANES) setH(s, r, l, k)
                if (z > j * 0.65f && z % 2 == 0) setO(s, r, a, O_STAR)
            }
        }
        rows(s, down, 0, 4, a)
        return true
    }

    /** Rutschbahn: vorher die richtige Spur wählen, die falsche endet an einer Lücke. */
    private fun patSlip(s: Int, lim: Int): Boolean {
        val c = cr[s]; val rr = reactRows(c); val n = max(4, (0.36f * vr(c)).toInt()); val pre = rr + slack(c)
        if (c + pre + n + 2 > lim) return false
        val a = ln[s]; val b = step1(a)
        rows(s, pre, min(a, b), max(a, b), a); rePath(s, pre / 2, b)
        for (z in 0 until n) { val r = cr[s]; row(s, min(a, b), max(a, b), b); setT(s, r, a, SLIP); setT(s, r, b, SLIP) }
        rows(s, 2, b, b, b)
        ln[s] = b
        return true
    }

    /** Sternenbogen: Sterne im Sprungbogen über einer Lücke und in der Mitte zwischen den Straßen (nur im Umkehr-Flug). */
    private fun patStars(s: Int, lim: Int): Boolean {
        val c = cr[s]; val rr = reactRows(c); val a = ln[s]; val pad = rf() < 0.3f && progAt(c.toFloat()) > 0.05f
        val j = jumpLen(c + rr * 2f) * (if (pad) PADF else 1f); val pre = rr + 2
        val g = if (pad) floor(j * 0.62f).toInt() else max(1, gapMax(c + rr) - 1); val land = ceil(j).toInt() + 2 - g
        if (c + pre + 1 + g + land > lim) return false
        for (z in 0 until pre) { row(s, 0, 4, a); if (z in 1..3) setO(s, cr[s] - 1, a, O_STARMID) }
        if (pad) { row(s, 0, 4, a); for (l in 0 until LANES) setT(s, cr[s] - 1, l, PAD) }
        val e = cr[s]; for (z in 0 until g) { row(s, 5, 5, a); setO(s, e + z, a, O_STARHI) }
        if (!pad) { markJump(s, e, g, false); setO(s, e - 1, a, O_STARHI) }
        rows(s, land, 0, 4, a)
        return true
    }

    private fun sprinkle(s: Int, c0: Int, c1: Int) {
        if (rf() > (if (s == rich) 0.7f else 0.3f)) return
        for (r in c0 until c1) {
            if (r and 1 != 0) continue
            val l = pth[s][r and MSK].toInt(); if (l < 0) continue
            if (objAt(s, r, l) != O_NONE) continue
            val t = tileAt(s, r, l)
            if (t == VOID) setO(s, r, l, O_STARHI) else if (t == NORM || t == SLIP) setO(s, r, l, O_STAR)
        }
    }

    // ----- Abschnitte -----

    private fun secPat(t: Int, s: Int, lim: Int): Boolean {
        if (t == S_SLALOM) return patSlalom(s, lim)
        if (t == S_ISLAND) return patIsland(s, lim)
        if (t == S_NARROW) return patNarrow(s, lim)
        if (t == S_BOOST) return patBoost(s, lim)
        if (t == S_FIRE) return patFire(s, lim)
        if (t == S_TUNNEL) return patTunnel(s, lim)
        if (t == S_STAIRS) return patStairs(s, lim)
        if (t == S_SLIP) return patSlip(s, lim)
        if (t == S_STARS) return patStars(s, lim)
        // Spiegel und Schwerkraft-Tor: gemischt
        val m = ri(0, 4)
        return if (m == 0) patSlalom(s, lim) else if (m == 1) patIsland(s, lim) else if (m == 2) patNarrow(s, lim) else if (m == 3) patFire(s, lim) else patTunnel(s, lim)
    }

    /** Seite mit Einheiten der Abschnittsart füllen; endet spätestens bei [until]. */
    private fun fillSec(s: Int, t: Int, until: Int) {
        while (cr[s] < until) { val c0 = cr[s]; if (!secPat(t, s, until)) break; sprinkle(s, c0, cr[s]) }
    }
    private fun padTo(s: Int, r: Int) { while (cr[s] < r) row(s, 0, 4, ln[s]) }
    /** Beide Seiten glatt bis zur selben Reihe und auf dieselbe Spur führen; liefert die Reihe. */
    private fun alignSides(lane: Int): Int {
        val b = max(cr[0], cr[1]); val d = max(if (b - cr[0] < 4) abs(ln[0] - lane) else 0, if (b - cr[1] < 4) abs(ln[1] - lane) else 0)
        val e = b + max(2, d * (reactRows(b) + 1))
        ln[0] = lane; ln[1] = lane; padTo(0, e); padTo(1, e)
        return e
    }

    private fun warnSec(r: Int) = max(1.3f, 1.65f - 0.35f * progAt(r.toFloat()))

    /** Umkehr-Tor: Seite [g] endet nach der Vorwarnstrecke, die andere Seite bietet eine sichere Landebahn. */
    private fun makeGate(g: Int, ws: Int, warnSec: Float) {
        val t = 1 - g; val v = vr(ws); val e = ws + ceil(v * warnSec).toInt(); val lane = ln[g]; val rr = reactRows(e)
        while (cr[g] < e) {
            val r = cr[g]; row(g, 0, 4, lane); gate[g][r and MSK] = e
            val d = e - r
            if (d < v * 0.45f) { for (l in 0 until LANES) setT(g, r, l, FLIP) }
            else if (d % 3 != 0) for (l in max(0, lane - 1)..min(4, lane + 1)) setT(g, r, l, FLIP)
        }
        // Ende der Straße: Abgrund oder Feuerteppich
        val k = ceil(v * (0.9f + 0.6f * rf())).toInt(); val burning = rf() < 0.3f
        for (i in 0 until k) {
            val r = cr[g]; row(g, if (burning) 0 else 5, if (burning) 4 else 5, -1); gate[g][r and MSK] = e
            if (burning) for (l in 0 until LANES) setT(g, r, l, FIRE)
        }
        rows(g, 2, 0, 4, lane)
        // Landebahn, später auch nur schmal
        val slim = progAt(ws.toFloat()) > 0.35f && rf() < 0.5f
        val lo = min(if (slim) lane else max(0, lane - 1), ln[t]); val hi = max(if (slim) lane else min(4, lane + 1), ln[t])
        val end = e + ceil(v * (T_FLIP * 1.25f + FLIP_TAP_T)).toInt() + 1 + rr
        var lft = lo; var rgt = hi
        while (cr[t] < end) {
            val r = cr[t]
            if (r % 5 == 0 && !slim) { lft = if (rf() < 0.5f) 0 else lo; rgt = if (rf() < 0.5f) 4 else hi }
            row(t, lft, rgt, lane)
            if (r > e - 2 && r and 1 == 0) setO(t, r, lane, O_STAR)
        }
        ln[t] = lane
        gateSide = t
    }

    /** Zebra: Boden und Decke sind abwechselnd befahrbar, k Umkehrungen in festem Takt. */
    private fun makeZebra(k: Int) {
        val lane = ri(1, 3); val s0 = alignSides(lane); val v = vr(s0) * 1.03f; val g0 = gateSide
        val per = ceil(v * 1.95f).toInt(); val warn = ceil(v * 1.3f).toInt(); val e0 = s0 + warn + 1; val rest = ceil(v * 0.85f).toInt()
        val end = e0 + (k - 1) * per + ceil(v * 1.10f).toInt() + reactRows(s0)
        for (s in 0..1) while (cr[s] < end) {
            val r = cr[s]; var open = true; var g = 0
            for (i in 0 until k) if (((g0 + i) and 1) == s) {
                val e = e0 + i * per
                if (r >= e && r < (if (i == k - 1) e + ceil(v * 0.9f).toInt() else e + per - rest)) open = false
                if (r >= e - warn && r < e) g = e
            }
            row(s, if (open) max(0, lane - 1) else 5, if (open) min(4, lane + 1) else 5, if (open) lane else -1)
            if (g > 0) { gate[s][r and MSK] = g; if ((g - r) % 3 != 0) for (l in lane - 1..lane + 1) setT(s, r, l, FLIP) }
            else if (open && r and 1 == 0) setO(s, r, lane, O_STAR)
        }
        gateSide = (g0 + k) and 1
    }

    /** Schwerkraft-Tor: Wer hindurchfliegt, wird automatisch umgekehrt; beide Seiten sind dahinter sicher. */
    private fun makeAuto() {
        val lane = ri(1, 3); val s0 = alignSides(lane); val v = vr(s0) * 1.03f; val p = s0 + ceil(v * 1.4f).toInt()
        val end = p + ceil(v * T_FLIP * 1.25f).toInt() + 1 + reactRows(p)
        for (s in 0..1) while (cr[s] < end) {
            val r = cr[s]; row(s, 0, 4, lane)
            if (r < p && r > s0 && (p - r) % 3 != 0) for (l in 0 until LANES) setT(s, r, l, AUTO)
            if (r > p + 2 && r and 1 == 0) setO(s, r, lane, O_STAR)
        }
        aut[p and MSK] = p
    }

    private fun pickSec(q: Float): Int {
        var sum = 0f
        for (t in 1..NSEC) {
            wgt[t] = if (q < SMIN[t] || t == his0 || t == his1 || t == his2) 0f else if (t == S_MIRROR || t == S_AUTO) 0.6f else if (t == S_BOOST || t == S_STARS) 0.8f else 1f
            // spät: mehr Sprung- und Feuerabschnitte, weniger Erholung
            if (q > 0.95f) wgt[t] = wgt[t] * (if (t == S_ISLAND || t == S_FIRE || t == S_SLALOM) 2.2f else if (t == S_BOOST || t == S_AUTO || t == S_ZEBRA) 0.35f else 1f)
            sum += wgt[t]
        }
        var w = rf() * sum; var p = 1
        while (p < NSEC && (w >= wgt[p] || wgt[p] == 0f)) { w -= wgt[p]; p++ }
        if (wgt[p] == 0f) p = if (his0 == S_SLALOM) S_ISLAND else S_SLALOM
        his2 = his1; his1 = his0; his0 = p
        return p
    }

    private fun planSegment() {
        val base = max(cr[0], cr[1]) + 1; val v = vr(base); val q = progAt(base.toFloat())
        padTo(0, base); padTo(1, base)
        val t = pickSec(q); sec[base and MSK] = base * 16 + t
        rich = if (rf() < 0.5f) 0 else 1
        padTo(0, base + 2); padTo(1, base + 2)
        if (base > nextShieldRow) { setO(gateSide, base + 1, ln[gateSide], O_SHIELD); nextShieldRow = base + (v * (70f + 20f * rf())).toInt() }
        val g = gateSide; val lim = base + ceil(v * (5.4f + 1.8f * rf() + 1.6f * max(0f, min(1f, q * 2f - 1.6f)))).toInt()
        if (t == S_ZEBRA) { makeZebra(if (q > 0.5f) 4 else 3); return }
        if (t == S_AUTO) { makeAuto(); fillSec(0, t, cr[0] + (2.6f * v).toInt()); fillSec(1, t, cr[0]); makeAuto(); return }
        if (t == S_MIRROR) {
            alignSides(ln[g]); val c0 = cr[g]; fillSec(g, t, lim); val c1 = cr[g]
            for (r in c0 until c1) {
                for (l in 0 until LANES) { val i = ix(r, l); tile[1 - g][i] = tile[g][i]; obj[1 - g][i] = obj[g][i]; tun[1 - g][i] = tun[g][i]; hgt[1 - g][i] = hgt[g][i] }
                pth[1 - g][r and MSK] = pth[g][r and MSK]; jmp[1 - g][r and MSK] = jmp[g][r and MSK]; gate[1 - g][r and MSK] = 0
            }
            cr[1 - g] = c1; ln[1 - g] = ln[g]
        } else fillSec(g, t, lim)
        val ws = cr[g]
        if (t != S_MIRROR) { fillSec(1 - g, t, ws + (0.3f * v).toInt()); padTo(1 - g, ws) }
        makeGate(g, ws, warnSec(ws))
    }
    private val wgt = FloatArray(NSEC + 1)
    private var his0 = 0; private var his1 = 0; private var his2 = 0

    private fun intro() {
        cr[0] = 0; cr[1] = 0; ln[0] = 2; ln[1] = 2
        // 1. Spurwechsel: Blockwand mit Öffnung links
        rows(0, 14, 0, 4, 2); rows(0, 7, 0, 4, 1)
        for (r in 4..10 step 2) setO(0, r, 2, O_STAR)
        for (r in 14..20 step 2) setO(0, r, 1, O_STAR)
        row(0, 0, 4, 1); for (l in 2..4) setH(0, 21, l, 1)
        rows(0, 12, 0, 4, 1); ln[0] = 1
        // 2. Sprung: eine Lücke
        val e = cr[0]; row(0, 5, 5, 1); markJump(0, e, 1, false); setO(0, e, 1, O_STARHI)
        rows(0, 11, 0, 4, 1)
        val ws = cr[0]
        // Decke: ruhig, wartet auf die erste Umkehr
        while (cr[1] < ws) { val r = cr[1]; row(1, if ((r / 6) % 3 == 1) 1 else 0, if ((r / 5) % 3 == 2) 3 else 4, 2) }
        // 3. erste Pflicht-Umkehr mit großer Vorwarnung
        makeGate(0, ws, 2.6f)
    }

    /** Strecke bis mindestens Reihe [row] erzeugen (auch für Tests). */
    fun generateTo(row: Int) { while (min(cr[0], cr[1]) < row) planSegment() }

    // ------------------------------------------------------------------
    // Spielzustand
    // ------------------------------------------------------------------
    var pos = 0f; private set
    var side = 0; private set
    var state = GROUND; private set
    var x = 2f; private set
    var y = 0f; private set
    var lane = 2; private set                       // Zielspur
    var flipP = 0f; private set                     // Fortschritt der Umkehr 0..1
    var flipDir = 1f; private set                   // +1 = im Uhrzeigersinn, -1 = dagegen (auf dem Bildschirm)
    var shield = false; private set
    var streak = 0; private set
    var deathCause = 0; private set                 // 1 Absturz, 2 Feuer, 3 Aufprall
    private var clock = 0f
    private var lcFrom = 2f; private var lcT = 1f
    private var curLane = 2; private var curRow = 0
    private var jZ = 0f; private var jL = 1f; private var jH = 1f; private var jB = 0f
    private var flY0 = 0f; private var flV0 = 0f; private var flDur = 0.6f; private var flTd = 0f; private var flYd = 0f; private var flSl = 0f; private var flAir = 0f
    private var fac = 1f; private var boostT = 0f; private var stickT = 0f
    private var coyote = 0f; private var fallT = 0f; private var burn = false
    private var jumpBuf = 0f; private var flipBuf = 0f
    private var ghost = 0f
    private var dieT = 0f; private var over = false; private var exploded = false
    private var starT = 0f
    private var warnGate = 0; private var warnStep = 0
    private var camX = 0f; private var camA = 0f; private var bank = 0f; private var squash = 0f; private var flash = 0f
    // Eingabe je Finger: aufgesetzt, wartet auf Wisch in der Leiste, Bezugspunkt, letzter Punkt, letzte Bewegung
    private val NP = 12
    private val pOn = BooleanArray(NP); private val pBar = BooleanArray(NP)
    private val pX = FloatArray(NP); private val pY = FloatArray(NP); private val pLX = FloatArray(NP); private val pLY = FloatArray(NP); private val pMX = FloatArray(NP); private val pMY = FloatArray(NP); private val pMT = FloatArray(NP)
    private var tpSide = -1; private var tpT = -9f; private var tpFrom = 2; private var tpTo = 2; private var tpPend = 0; private var tpRow = 0; private var tpStick = 0f      // letzter Spurtipp
    private var barT = -9f; private var barAir = false      // letzter Tipp in der Leiste; aktueller Flug ist ein getippter Sprung
    private var litT = 9f; private var litX = 0.5f; private val sideT = FloatArray(2)      // Lichtband und Seitenstreben
    private var pend = 0; private var pendT = 0f      // gesammelte Spurwechsel
    private var lcD = 0.10f
    private var laneT = -9f; private var laneSrc = 2

    override fun reset() {
        val u = host.u
        cx = host.w * 0.5f; cy = host.h * VIEW_Y; foc0 = u * 0.187f * DIST; foc = foc0; dist = DIST
        pos = 0f; side = 0; state = GROUND; x = 2f; y = 0f; lane = 2; flipP = 0f; flipDir = 1f; shield = true; streak = 0; deathCause = 0
        clock = 0f; lcFrom = 2f; lcT = 1f; curLane = 2; curRow = 0; fac = 1f; boostT = 0f; stickT = 0f; coyote = 0f; fallT = 0f; burn = false
        jumpBuf = 0f; flipBuf = 0f; pend = 0; pendT = 0f; ghost = 0f; dieT = 0f; over = false; exploded = false; starT = 0f; warnGate = 0; warnStep = 0
        camX = 0f; camA = 0f; bank = 0f; squash = 0f; flash = 0f
        pOn.fill(false); pBar.fill(false); barT = -9f; barAir = false; tpSide = -1; tpT = -9f; litT = 9f; sideT.fill(0f); lcD = T_LANE; laneT = -9f; laneSrc = 2
        gateSide = 0; rich = 1; his0 = 0; his1 = 0; his2 = 0; aut.fill(0); sec.fill(0); nextShieldRow = 380; palI = 0; palT = 1f; secN = 0; camLift = 0f; resetFx()
        intro(); generateTo(AHEAD + 60)
        for (i in 0 until NST) {
            val a = host.rnd.nextFloat() * 2f * PIF; stP[i] = host.rnd.nextFloat()
            stX[i] = cos(a); stY[i] = sin(a)
        }
        for (i in 0 until NSL) {
            val a = if (i < 18) host.rnd.nextFloat() else crnd(); val b = if (i < 18) host.rnd.nextFloat() else crnd(); val d = if (i < 18) host.rnd.nextFloat() else crnd()
            slX[i] = (if ((i shr 1) and 1 == 0) -1f else 1f) * (3.7f + a * 5f); slY[i] = b * (RH + 2.4f) - 1.2f; slZ[i] = d * 40f
        }
        for (i in 0 until NPAL) halos[i] = RadialGradient(cx, cy, u * 0.40f, intArrayOf(al(PAL[i][4], 0.42f), al(PAL[i][4], 0.16f), al(PAL[i][4], 0f)), floatArrayOf(0f, 0.40f, 1f), Shader.TileMode.CLAMP)
    }

    override fun intensity() = progAt(pos).coerceIn(0f, 1f)

    // ----- Eingabe -----
    // Zonen in Bildschirmkoordinaten (drehen nicht mit): untere Leiste (Konsole) = Sprung, zweiter Tipp oder Wisch dort = Umkehr;
    // darüber linke/rechte Hälfte = Spurwechsel, beide Seiten binnen JUMP_PAIR_T = wie ein Konsolentipp. Alles löst beim Aufsetzen aus, jeder Finger zählt für sich, ruhende Finger stören nicht.

    /** Links auf dem Bildschirm ist bei gedrehter Ansicht rechts in der Welt. */
    private fun screenDir(d: Int) = if (cos(camA) >= 0f) d else -d

    private fun setLane(l: Int) { if (l != lane || lcT < lcD) { lane = l; lcFrom = x; lcT = 0f; lcD = T_LANE * (1f + 0.25f * max(0f, abs(l - x) - 1f)) } }

    /** Auf Rutschkacheln und in Röhren geht es nicht zur Seite: Tipps werden gesammelt und beim Verlassen ausgeführt. */
    private fun laneLocked() = state == GROUND && ghost <= 0f && (y < 0.1f && tileAt(side, curRow, curLane) == SLIP || y < 0.6f && tunAt(side, curRow, curLane))

    private fun laneStep(d: Int) {
        if (state == DYING) return
        if (pend != 0 || laneLocked()) { pend = (pend + d).coerceIn(-4, 4); pendT = 0.6f; return }
        val t = lane + d
        if (t < 0 || t >= LANES) { bank += d * 0.3f; return }
        laneSrc = lane; laneT = clock
        setLane(t); host.sfx(0)
    }

    override fun touchDown(id: Int, x: Float, y: Float) {
        val i = id.coerceIn(0, NP - 1)
        pBar[i] = false; pX[i] = x; pY[i] = y; pLX[i] = x; pLY[i] = y; pMX[i] = x; pMY[i] = y; pMT[i] = clock; pOn[i] = true
        if (state == DYING) return
        val right = x >= host.w * 0.5f
        if (y >= host.h * (1f - BAR_H)) barTap(i, x, right)
        else {
            val sd = if (right) 1 else 0; sideT[sd] = 0.35f
            if (tpSide == 1 - sd && clock - tpT <= JUMP_PAIR_T) { pairTap(); return }
            // Merken, wovon der Tipp ausging, falls gleich die Gegenseite folgt
            tpSide = sd; tpT = clock; tpFrom = lane; tpPend = pend; tpRow = curRow; tpStick = stickT
            laneStep(screenDir(if (right) 1 else -1)); tpTo = lane
        }
    }

    /** Links und rechts zugleich wirkt wie ein Konsolentipp; was der erste der beiden Spurtipps bewirkt hat, wird aufgehoben. */
    private fun pairTap() {
        // Richtung: Seite des zuerst aufgesetzten Fingers; im selben Bild aufgesetzt = Uhrzeigersinn
        val dir = if (tpSide == 1 || clock == tpT) 1f else -1f; val t0 = tpT
        tpSide = -1; pend = tpPend; stickT = min(stickT, tpStick)
        if (tpTo != tpFrom && lane == tpTo) setLane(tpFrom)
        if (state != FLIPPING && y < 0.8f) for (r in tpRow..curRow) takeStar(side, r, tpFrom, 0f)      // Sterne der Ausgangsspur nicht verlieren
        litT = 0f; litX = 0.5f
        press(-1, dir, t0)
    }

    private fun barTap(i: Int, x: Float, right: Boolean) { litT = 0f; litX = x / host.w; press(i, if (right) 1f else -1f, clock) }

    /** Konsolentipp oder Zwei-Finger-Tipp: der erste springt, der zweite dreht aus dem laufenden Sprung heraus. i = Finger auf der Konsole oder -1. */
    private fun press(i: Int, dir: Float, t0: Float) {
        val dbl = t0 - barT <= FLIP_TAP_T
        if (state == FLIPPING) {
            if (flipP < 0.25f) return                                   // Nachtippen der eben ausgelösten Umkehr
            if (dbl) { jumpBuf = 0f; barT = -9f; requestFlip(dir) } else { barT = clock; if (i >= 0) pBar[i] = true; jumpBuf = 0.30f }
            return
        }
        // Im Sprung zählt auch ein späterer zweiter Tipp; kurz vor der Landung ist er dagegen der vorgemerkte nächste Sprung
        val air = state == AIR && barAir && (jZ + jL - pos) > AIR_END_T * vAt(pos) * fac
        if (dbl || air) { jumpBuf = 0f; barT = -9f; requestFlip(dir); return }
        barT = clock; if (i >= 0) pBar[i] = true
        jumpBuf = 0.22f; tryJump()
    }

    override fun touchMove(id: Int, x: Float, y: Float) {
        val i = id.coerceIn(0, NP - 1)
        if (!pOn[i] || !pBar[i]) return
        val u = host.u
        // Nach einer Ruhepause beginnt ein neuer Wisch dort, wo der Finger lag
        if (abs(x - pMX[i]) + abs(y - pMY[i]) >= u * 0.006f) {
            if (clock - pMT[i] > 0.12f) { pX[i] = pLX[i]; pY[i] = pLY[i] }
            pMX[i] = x; pMY[i] = y; pMT[i] = clock
        }
        pLX[i] = x; pLY[i] = y
        val dx = x - pX[i]
        if (abs(dx) >= u * SW_FLIP && abs(dx) > 1.2f * abs(y - pY[i])) {
            pBar[i] = false; barT = -9f; jumpBuf = 0f                   // höchstens eine Umkehr je Aufsetzen
            requestFlip(if (dx > 0f) 1f else -1f)
        }
    }

    override fun touchUp(id: Int, x: Float, y: Float) {
        val i = id.coerceIn(0, NP - 1)
        touchMove(id, x, y)
        pOn[i] = false; pBar[i] = false
    }

    /** Gesammelte Spurwechsel nachholen. */
    private fun updateInput(dt: Float) {
        if (pend != 0) {
            pendT -= dt
            if (pendT <= 0f) pend = 0
            else if (!laneLocked()) { val p = pend; pend = 0; for (k in 0 until abs(p)) laneStep(if (p > 0) 1 else -1) }
        }
    }

    private fun requestFlip(dir: Float) {
        if (state == FLIPPING) { if (flipP > 0.5f) { flipBuf = 0.35f; bufDir = dir } } else startFlip(dir)
    }
    private var bufDir = 1f

    private fun startAir(len: Float, hgt: Float, base: Float) { jZ = pos; jL = len; jH = hgt; jB = base; state = AIR; coyote = 0f; fallT = 0f; burn = false; barAir = false }

    private fun tryJump() {
        if (jumpBuf <= 0f) return
        val late = state == FALL && y > -0.3f && clock - laneT < T_BUMP + 0.05f
        if (state != GROUND && !late) return
        if (y < BH - 0.05f && tunAt(side, curRow, curLane)) { jumpBuf = 0f; host.sfx(10); return }
        jumpBuf = 0f; if (state == GROUND && dangerAhead(curLane, 0.09f)) closeCall()
        startAir(jumpLen(pos), 1.0f, max(0f, y)); barAir = true; host.sfx(1)
    }

    private fun startFlip(dir: Float): Boolean {
        if (state == FLIPPING || state == DYING) return false
        beginFlipCurve(); flAir = min(1f, y); flipP = 0f; flipDir = dir; state = FLIPPING; coyote = 0f; fallT = 0f; jumpBuf = 0f; flipBuf = 0f; flash = 1f; burn = false
        host.sfx(5); host.shake(0.12f); colorFlash(pal[(1 - side) * 2], 0.13f)
        val g = gate[side][curRow and MSK]
        if (g > curRow) {
            if ((g - pos) / vAt(pos) < 0.35f) { host.addScore(25); popup("CLOSE! +25", 0xFFFFF05A.toInt()) } else host.addScore(10)
        }
        return true
    }

    /**
     * Umkehr aus dem aktuellen Bewegungszustand: Höhe und Steiggeschwindigkeit laufen stetig weiter (kubische Hermite-Kurve bis zur
     * anderen Fahrbahn). Der Sprung ist damit die erste Phase der Umkehr; im Sinkflug zieht das Schiff in einem Bogen wieder hoch.
     */
    private fun beginFlipCurve() {
        val sp = vAt(pos) * fac
        flY0 = y; flTd = 0f; flYd = y; flSl = 0f; var low = surf(side, curRow, curLane) + 0.02f
        flV0 = 0f
        if (state == AIR) { val s = (pos - jZ) / jL; flV0 = 4f * jH * (1f - 2f * s) / jL * sp; flSl = (1f - 2f * s).coerceIn(-1f, 1f) * 0.32f }
        else if (state == FALL) { flV0 = -(1.2f + 14f * fallT); low = -9f }
        flDur = (0.36f + 0.24f * (RH - y) / RH - 0.008f * flV0).coerceIn(0.40f, T_FLIP)
        if (flV0 < 0f) {
            var mn = y; for (k in 1..12) mn = min(mn, flipY(flDur * k / 24f))
            if (mn < low) {      // knapp über der Fahrbahn: erst gleichmäßig abfangen, dann aufsteigen
                if (y - low < 0.01f) flV0 = 0f else { flTd = min(0.12f, 2f * (y - low) / -flV0); flYd = y + flV0 * flTd * 0.5f }
            }
        }
    }
    private fun flipY(t: Float): Float {
        if (t < flTd) return flY0 + flV0 * t - flV0 * t * t / (2f * flTd)
        val d = flDur - flTd; val s = min(1f, (t - flTd) / d); val s2 = s * s; val s3 = s2 * s
        val m0 = if (flTd > 0f) 0f else flV0 * d; val m1 = V_LAND * d
        return (2f * s3 - 3f * s2 + 1f) * flYd + (s3 - 2f * s2 + s) * m0 + (3f * s2 - 2f * s3) * RH + (s3 - s2) * m1
    }
    private fun smooth(a: Float, b: Float, v: Float): Float { val t = ((v - a) / (b - a)).coerceIn(0f, 1f); return t * t * t * (t * (t * 6f - 15f) + 10f) }

    // ----- Logik -----

    private fun surf(s: Int, r: Int, l: Int) = hgtAt(s, r, l) * BH
    private fun supported(): Boolean {
        if (ghost > 0f) return true
        for (a in 0..1) for (b in 0..1) {
            val r = floor(pos - 0.28f + 0.56f * a).toInt(); val l = (x - 0.3f + 0.6f * b).roundToInt()
            if (tileAt(side, r, l) != VOID) return true
        }
        return false
    }

    override fun update(dt: Float) {
        if (over) return
        clock += dt; updateFx(dt); palT = min(1f, palT + dt / 1.5f)
        generateTo(pos.toInt() + AHEAD + 40)
        flash = max(0f, flash - dt * 1.6f); squash = max(0f, squash - dt * 5f)
        if (boostT > 0f) boostT -= dt
        if (stickT > 0f) stickT -= dt
        if (starT > 0f) { starT -= dt; if (starT <= 0f) streak = 0 }
        updateInput(dt); litT += dt; for (k in 0..1) sideT[k] = max(0f, sideT[k] - dt)
        if (jumpBuf > 0f && state != FLIPPING) jumpBuf -= dt
        if (state == DYING) { updateDying(dt); updateCamera(dt); return }
        if (flipBuf > 0f) { flipBuf -= dt; if (state != FLIPPING) startFlip(bufDir) }

        val want = if (boostT > 0f) 1.25f else if (stickT > 0f) 0.72f else 1f
        fac += (want - fac) * min(1f, dt * 9f)
        pos += vAt(pos) * fac * dt

        // Seitwärts
        val ox = x
        if (lcT < lcD) { lcT += dt; val t = min(1f, lcT / lcD); x = lcFrom + (lane - lcFrom) * t * (2f - t) } else x = lane.toFloat()
        bank += ((x - ox) / max(dt, 0.001f) * 0.115f - bank) * min(1f, dt * 16f); bank = bank.coerceIn(-0.7f, 0.7f)
        val nl = x.roundToInt().coerceIn(0, LANES - 1); val nr = floor(pos).toInt()

        // Seitliches Anstoßen an Blöcken und Röhren: zurück in die alte Spur
        if (nl != curLane && state != FLIPPING && ghost <= 0f) {
            if ((hgtAt(side, curRow, nl) > 0 && y < surf(side, curRow, nl) - 0.12f) || (y < 0.6f && (tunAt(side, curRow, nl) || tunAt(side, curRow, curLane)))) {
                x = curLane + (if (nl > curLane) 0.45f else -0.45f); setLane(curLane); host.sfx(10)
            } else { if (dangerAhead(curLane, 0.13f) && !dangerAhead(nl, 0.13f) && clock - laneT < 0.2f && state == GROUND) closeCall(); curLane = nl }
        } else curLane = nl

        if (nr != curRow) {
            if (state == GROUND) { flR[flI] = curRow; flL[flI] = curLane; flS[flI] = side; flT[flI] = if (tileAt(side, curRow, curLane) == VOID || y > 0.1f) -9f else clock; flI = (flI + 1) % NFL }
            curRow = nr
            host.addScore(1)
            if (autAt(nr) && state != FLIPPING && state != DYING) startFlip(if (nr and 1 == 0) 1f else -1f)
            val sc = sec[nr and MSK]
            if (sc shr 4 == nr && nr > 0) { host.sfx(11); wave(SCOL[sc and 15]); secN++; if (secN % 2 == 0) { palI++; palT = 0f } }
            // Frontalaufprall
            if (state != FLIPPING && ghost <= 0f && hgtAt(side, nr, curLane) > 0 && y < surf(side, nr, curLane) - 0.16f) {
                val src = laneSrc
                if (clock - laneT < T_BUMP && src != curLane && abs(src - x) < 1.2f && y > surf(side, nr, src) - 0.16f && tileAt(side, nr, src) != VOID) {
                    // eben erst hineingetippt: abprallen statt zerschellen
                    x = src + (if (curLane > src) 0.45f else -0.45f); curLane = src; setLane(src); host.sfx(10); laneT = -9f
                } else { die(3); if (state == DYING) return }
            }
        }

        // Senkrecht
        when (state) {
            FLIPPING -> updateFlip(dt)
            AIR -> {
                val s = (pos - jZ) / jL
                y = jB + 4f * jH * s * (1f - s)
                if (s <= 0.5f) y = max(y, surf(side, curRow, curLane))
                if (tunAt(side, curRow, curLane) && y < 1.1f) y = min(y, 0.12f)
                if (s > 0.5f) {
                    val h = surf(side, curRow, curLane)
                    if (y <= h) { if (supported()) land(h) else { state = FALL; fallT = 0f; y = min(y, 0f) } }
                }
            }
            GROUND -> {
                val h = surf(side, curRow, curLane)
                if (h < y - 0.1f) { startAir(0.7f * jumpLen(pos) * sqrt((y - h) / BH), y - h, h); jZ = pos - 0.5f * jL }   // von der Blockkante gleiten
                else { y = h; if (supported()) coyote = 0f else { coyote += dt; if (coyote > 0.06f) { state = FALL; fallT = 0f; coyote = 0f } } }
            }
            FALL -> {
                fallT += dt; y -= dt * (1.2f + 14f * fallT)
                if (fallT > 0.20f) die(1)
            }
        }
        if (state == GROUND) onGround()
        if (state == DYING) return
        if (jumpBuf > 0f) tryJump()
        pickups()
        updateGhost(dt)
        warnings()
        updateCamera(dt)
    }

    private fun updateFlip(dt: Float) {
        flipP += dt / flDur
        if (flipP >= 1f) {
            side = 1 - side; flipP = 0f; burn = false
            y = surf(side, curRow, curLane)
            if (supported()) { land(y); ringT = 0f; ringS = side; ringX = x; ringZ = pos; host.shake(0.10f); sparks(0, 8, 4f, 0.05f) } else { state = FALL; fallT = 0f; y = 0f }
            return
        }
        val top = RH - surf(1 - side, curRow, curLane)
        y = min(top, flipY(flipP * flDur))
    }

    private fun land(h: Float) { y = h; state = GROUND; coyote = 0f; squash = 1f; host.sfx(2); sparks(0, 7, 2.6f, 0.03f) }

    private fun onGround() {
        if (ghost > 0f || y > 0.1f) { burn = false; return }
        val t = tileAt(side, curRow, curLane); val fr = pos - curRow      // Feuer zählt nur in der Zielspur, nicht beim Durchqueren
        when (t) {
            FIRE -> if (lane == curLane && fr > 0.12f && fr < 0.92f) burn = true
            BOOST -> if (boostT < T_BOOST - 0.25f) {
                boostT = T_BOOST; stickT = 0f; host.sfx(4); host.addScore(10); popup("+10", TCOL[BOOST]); kick = 1f; host.shake(0.10f); colorFlash(TCOL[BOOST], 0.13f)
            }
            STICK -> { if (stickT <= 0f) host.sfx(10); stickT = T_STICK; boostT = 0f }
            PAD -> { startAir(jumpLen(pos) * PADF, 1.45f, 0f); burn = false; host.sfx(1); return }
        }
        // Feuer zählt, sobald das Schiff in der Zielspur angekommen ist (nach 0,09 der 0,10 s), nicht schon beim Hinübergleiten
        if (burn && lcT < min(lcD, JUMP_PAIR_T)) burn = false
        if (burn) { burn = false; die(2) }
    }

    private fun starSound() { host.sfx(if (streak < 3) 3 else if (streak >= 25) 18 else min(17, 12 + (streak - 3) / 4)) }
    private fun pickups() {
        val s: Int; val h: Float
        if (state == FLIPPING && y > RH * 0.5f) { s = 1 - side; h = RH - y } else { s = side; h = y - surf(side, curRow, curLane) }
        val i = ix(curRow, curLane)
        var o = obj[s][i].toInt()
        // Sterne in der Mitte zwischen den Straßen: nur im Umkehr-Flug
        if (state == FLIPPING && y > 0.9f && y < RH - 0.9f) {
            val m0 = ix(curRow, curLane); val ms = if (obj[side][m0].toInt() == O_STARMID) side else 1 - side
            if (obj[ms][m0].toInt() == O_STARMID) { obj[ms][m0] = 0; host.addScore(15); streak++; starT = 3.2f; starSound(); sparks(1, 8, 3.2f, 0.2f) }
            return
        }
        if (o == O_STARMID) o = O_NONE
        if (takeStar(s, curRow, curLane, h)) return
        if (o == O_SHIELD && h < 1.2f) {
            obj[s][i] = 0; shield = true; host.sfx(6); popup("SHIELD", 0xFF9FF6FF.toInt())
        }
    }

    private fun takeStar(s: Int, r: Int, l: Int, h: Float): Boolean {
        val i = ix(r, l); val o = obj[s][i].toInt()
        if (o == O_STAR && h < 0.8f || o == O_STARHI && h > 0.2f && h < 1.7f) {
            obj[s][i] = 0
            streak++; starT = 3.2f
            host.addScore(5 + min(streak / 5, 10)); starSound(); sparks(1, 6, 3f, 0.25f)
            if (streak % 10 == 0 && (streak <= 50 || streak % 50 == 0)) { host.addScore(50); popup("STAR x$streak  +50", 0xFFFFE9A0.toInt()) }
            return true
        }
        return false
    }

    /** Nach einer Rettung: in der Blase zur nächsten sicheren Kachel gleiten. */
    private fun updateGhost(dt: Float) {
        if (ghost <= 0f) return
        ghost -= dt
        if (state == FLIPPING) { ghost = max(ghost, 0.05f); return }
        val la = curRow + (vAt(pos) * 0.35f).toInt()
        val p = pth[side][la and MSK].toInt()
        if (p >= 0 && clock - laneT > 0.4f && lane != p) setLane(p)
        if (ghost <= 0.1f) {
            if (pth[side][la and MSK] < 0 || pth[side][curRow and MSK] < 0) { ghost = 0.3f; startFlip(1f); return }
            var ok = true
            for (r in curRow..la) { val t = tileAt(side, r, lane); if (t == VOID || t == FIRE || hgtAt(side, r, lane) > 0) ok = false }
            ghost = if (ok) 0f else 0.12f
        }
    }

    private fun warnings() {
        val v = vAt(pos)
        val g = gate[side][(curRow + (v * 0.1f).toInt()) and MSK]
        if (state != FLIPPING && g > curRow) {
            if (g != warnGate) { warnGate = g; warnStep = 0; host.sfx(7) }
            else if (warnStep == 0 && (g - pos) / v < 0.75f) { warnStep = 1; host.sfx(7) }
        }
    }

    private fun die(cause: Int) {
        if (shield && ghost <= 0f) {
            shield = false; ghost = 1.1f; y = 0f; state = GROUND; burn = false; coyote = 0f; laneT = -9f
            host.sfx(6); popup("SAVED!", 0xFF9FF6FF.toInt()); host.shake(0.25f); colorFlash(0xFF9FF6FF.toInt(), 0.28f); sparks(2, 14, 4.5f, 0.2f); wave(0xFF9FF6FF.toInt())
            return
        }
        deathCause = cause; state = DYING; dieT = 0f
        if (cause == 1) host.sfx(9) else explode()
    }

    private fun explode() {
        exploded = true
        shipScreen()
        host.sfx(8); host.shake(0.8f)
        host.burst(outX, outY, 0xFFFFA3DC.toInt(), 30); host.burst(outX, outY, 0xFF9FF6FF.toInt(), 22)
        for (i in 0 until NEDGE) { dbX[i] = (host.rnd.nextFloat() - 0.5f) * 5f; dbY[i] = host.rnd.nextFloat() * 3.4f; dbR[i] = (host.rnd.nextFloat() - 0.5f) * 14f }
    }

    private fun updateDying(dt: Float) {
        dieT += dt
        if (deathCause == 1) {
            pos += vAt(pos) * 0.75f * dt; fallT += dt; y -= dt * (1.2f + 14f * fallT); x += (lane - x) * min(1f, dt * 8f)
            if (dieT > 0.42f && !exploded) {
                shipScreen(); exploded = true
                host.burst(outX, outY.coerceIn(0f, host.h), 0xFF9FF6FF.toInt(), 26); host.shake(0.5f)
            }
        } else pos += vAt(pos) * 0.35f * max(0f, 1f - dieT * 3f) * dt * (if (deathCause == 3) -0.4f else 1f)
        if (dieT > 0.72f) { over = true; host.gameOver() }
    }

    private fun updateCamera(dt: Float) {
        camX += ((x - 2f) * 0.42f - camX) * min(1f, dt * 7f)
        val lift = if (state == FLIPPING) 0f else surf(side, curRow, curLane) * (if (side == 0) 0.6f else -0.6f)
        camLift += (lift - camLift) * min(1f, dt * 6f)
        val base = if (side == 0) 0f else PIF
        camA = base + if (state == FLIPPING) flipDir * PIF * smooth(0.42f - 0.06f * flAir, 0.98f, flipP) else 0f
    }

    // ------------------------------------------------------------------
    // Effekte (rein optisch; eigener Zufall, damit die Strecke davon unberührt bleibt)
    // ------------------------------------------------------------------
    private var fxSeed = 0.37f
    private fun crnd(): Float { fxSeed = (fxSeed * 97.31f + 0.1234f) % 1f; return fxSeed }
    private val NSP = 48
    private val spX = FloatArray(NSP); private val spY = FloatArray(NSP); private val spZ = FloatArray(NSP)
    private val spVX = FloatArray(NSP); private val spVY = FloatArray(NSP); private val spVZ = FloatArray(NSP); private val spL = FloatArray(NSP); private val spK = IntArray(NSP)
    private var spI = 0
    private val NTR = 26; private val trX = FloatArray(NTR); private val trY = FloatArray(NTR); private var trI = 0; private var trT = 0f
    private val NFL = 6; private val flR = IntArray(NFL); private val flL = IntArray(NFL); private val flS = IntArray(NFL); private val flT = FloatArray(NFL); private var flI = 0
    private var ringT = 9f; private var ringS = 0; private var ringX = 0f; private var ringZ = 0f
    private var waveZ = 99f; private var waveCol = -1
    private var tier = 0; private var tierT = 0f; private var fov = 0f; private var kick = 0f; private var dust = 0f
    private var tint = 0f; private var tintCol = -1; private var closeT = 0f

    private fun resetFx() {
        fxSeed = 0.37f; spL.fill(0f); spI = 0; trI = 0; trT = 0f; flT.fill(-9f); flI = 0; ringT = 9f; waveZ = 99f; tier = 0; tierT = 0f; fov = 0f; kick = 0f; dust = 0f; tint = 0f; closeT = 0f
        for (i in 0 until NTR) { trX[i] = 2f; trY[i] = 0.14f }
    }
    /** n Funken an der Schiffsposition. */
    private fun sparks(k: Int, n: Int, spd: Float, hgt0: Float) {
        for (i in 0 until n) {
            val j = spI; spI = (spI + 1) % NSP; val an = crnd() * 2f * PIF; val v = spd * (0.5f + 0.5f * crnd()); val upw = if (side == 0) 1f else -1f
            spX[j] = x - 2f; spY[j] = wy(side, y + hgt0); spZ[j] = 0f; spK[j] = k
            spVX[j] = cos(an) * v; spVY[j] = if (k == 0) abs(sin(an)) * v * 0.7f * upw else sin(an) * v; spVZ[j] = -1f - 2f * crnd(); spL[j] = 0.22f + 0.2f * crnd()
        }
    }
    private fun wave(col: Int) { waveZ = 0f; waveCol = col }
    private fun colorFlash(col: Int, a: Float) { tint = a; tintCol = col }

    /** Haarscharf vorbei: kleiner Bonus, höchstens alle 0,8 s. */
    private fun closeCall() {
        if (closeT > 0f || state == DYING) return
        closeT = 0.8f; host.addScore(15); popup("CLOSE! +15", 0xFFFFFFFF.toInt()); host.sfx(19); sparks(2, 12, 4.5f, 0.2f)
    }
    /** Gefahr (Lücke, Feuer, Blockwand) auf Spur l innerhalb von t Sekunden? */
    private fun dangerAhead(l: Int, t: Float): Boolean {
        val h = hgtAt(side, curRow, l)
        val r2 = floor(pos + vAt(pos) * t).toInt()
        for (r in curRow + 1..r2) {
            val k = tileAt(side, r, l)
            if (hgtAt(side, r, l) > h || h == 0 && (k == FIRE || k == VOID)) return true
        }
        return false
    }

    private fun updateFx(dt: Float) {
        val q = progAt(pos)
        if (tierT > 0f) tierT -= dt
        if (closeT > 0f) closeT -= dt
        if (tint > 0f) tint = max(0f, tint - dt * 0.9f)
        kick = max(0f, kick - dt * 2.2f)
        fov += (0.13f * min(1.2f, q) + 0.05f * kick - fov) * min(1f, dt * 8f)
        foc = foc0 * (1f - fov); dist = DIST * (1f - fov)
        dust += dt * (0.02f + 0.16f * q + (if (boostT > 0f || tierT > 0f) 0.22f else 0f))
        ringT += dt; waveZ += dt * 48f
        // Tempostufe: Lichtlauf kurz bevor sie erreicht ist
        if (tier < 6 && state != DYING && vAt(pos + vAt(pos) * 0.6f) >= TIERS[tier]) { tier++; tierT = 0.7f; wave(0xFFFFF05A.toInt()); host.sfx(20); kick = 0.6f }
        trT += dt
        while (trT >= 1f / 60f) { trT -= 1f / 60f; trX[trI] = x; trY[trI] = wy(side, y + 0.14f); trI = (trI + 1) % NTR }
        for (i in 0 until NSP) if (spL[i] > 0f) { spL[i] -= dt; spX[i] += spVX[i] * dt; spY[i] += spVY[i] * dt; spZ[i] += spVZ[i] * dt }
    }

    // ------------------------------------------------------------------
    // Darstellung
    // ------------------------------------------------------------------
    private var cx = 0f; private var cy = 0f; private var foc = 1f; private var foc0 = 1f; private var dist = DIST; private var camY = RH * 0.5f
    private var outX = 0f; private var outY = 0f
    private val NST = 96; private val stX = FloatArray(NST); private val stY = FloatArray(NST); private val stP = FloatArray(NST)
    private val NSL = 40; private val slX = FloatArray(NSL); private val slY = FloatArray(NSL); private val slZ = FloatArray(NSL)
    private val dbX = FloatArray(NEDGE); private val dbY = FloatArray(NEDGE); private val dbR = FloatArray(NEDGE)
    private val halo = Paint(Paint.ANTI_ALIAS_FLAG)
    private val halos = arrayOfNulls<Shader>(NPAL)
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val line = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeCap = Paint.Cap.ROUND; strokeJoin = Paint.Join.ROUND }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER; typeface = theme.font }
    private val path = Path()
    private val lb = FloatArray(16384); private var lbN = 0
    private val pal = IntArray(6)
    private val vx = FloatArray(NV); private val vy = FloatArray(NV)
    private var pulse = 0f
    private var camLift = 0f       // Kamera steigt auf Blöcken etwas mit
    private var palI = 0; private var palT = 1f; private var secN = 0

    private fun mix(a: Int, b: Int, t: Float): Int {
        val r = Color.red(a) + ((Color.red(b) - Color.red(a)) * t).toInt(); val g = Color.green(a) + ((Color.green(b) - Color.green(a)) * t).toInt()
        val bl = Color.blue(a) + ((Color.blue(b) - Color.blue(a)) * t).toInt()
        return Color.rgb(r, g, bl)
    }
    private fun al(c: Int, a: Float) = (c and 0xFFFFFF) or ((a.coerceIn(0f, 1f) * 255f).toInt() shl 24)

    private fun px(xw: Float, z: Float) = cx + (xw - camX) * foc / z
    private fun py(yw: Float, z: Float) = cy - (yw - camY) * foc / z
    private fun wy(s: Int, h: Float) = if (s == 0) h else RH - h

    private fun addL(x1: Float, y1: Float, x2: Float, y2: Float) {
        if (lbN + 4 > lb.size) return
        lb[lbN] = x1; lb[lbN + 1] = y1; lb[lbN + 2] = x2; lb[lbN + 3] = y2; lbN += 4
    }
    /** Leuchtlinien: breit und zart, darüber schmal und hell. */
    private fun flushLines(c: Canvas, col: Int, a: Float, wd: Float, glowA: Float) {
        if (lbN == 0) return
        if (glowA > 0.01f) { line.color = al(col, a * glowA); line.strokeWidth = wd * 3.6f; c.drawLines(lb, 0, lbN, line) }
        line.color = al(col, a); line.strokeWidth = wd; c.drawLines(lb, 0, lbN, line)
        lbN = 0
    }
    private fun popup(t: String, col: Int) { shipScreen(); host.popup(outX, outY - host.u * 0.14f, t, col) }
    /** Schiffsposition auf dem Bildschirm inklusive Ansichtsdrehung nach outX/outY. */
    private fun shipScreen() {
        val sx = px(x - 2f, dist) - cx; val sy = py(wy(side, y + 0.12f), dist) - cy
        val c = cos(camA); val s = sin(camA)
        outX = cx + sx * c - sy * s; outY = cy + sx * s + sy * c
    }

    override fun render(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h
        val fb = host.beat; val bf = fb - floor(fb); pulse = (1f - bf) * (1f - bf)
        val pi = palI + NPAL - 1; val pt = min(1f, palT)      // Farbwelt wechselt an Abschnittsgrenzen
        for (i in 0..5) pal[i] = mix(PAL[pi % NPAL][i], PAL[(pi + 1) % NPAL][i], pt)
        camY = RH * 0.5f + 0.12f * cos(camA) + camLift

        // Hintergrund (rotationssymmetrisch, dreht nicht mit): Farbton und dezente Horizontglut
        c.drawColor(mix(0xFF090518.toInt(), pal[5], 0.62f))
        val ha = if (pt < 0.5f) 1f - 2f * pt else 2f * pt - 1f
        halo.shader = halos[(if (pt < 0.5f) pi else pi + 1) % NPAL]; halo.alpha = ((170 + 85 * pulse) * ha).toInt(); if (ha > 0.02f) c.drawCircle(cx, cy, u * 0.40f, halo)

        c.save(); c.rotate(camA * 180f / PIF, cx, cy)
        drawSky(c, u)
        drawTiles(c, u)
        drawObjects(c, u)
        c.restore()

        if (flash > 0f && state == FLIPPING) c.drawColor(al(0xFFFFFF, 0.05f * flash))
        if (tint > 0f) c.drawColor(al(tintCol, tint))
        drawHud(c, u, w, h)
    }

    private fun drawSky(c: Canvas, u: Float) {
        val q = min(1.4f, progAt(pos)); val rush = if (boostT > 0f || tierT > 0f) 1f else 0f
        // Orientierungsobjekte in den Ecken: drehen bei der Umkehr mit
        val sx = cx + u * 0.90f; val sy = cy - u * 0.235f; val r = u * (0.125f + 0.004f * pulse)
        fill.color = al(pal[4], 0.13f); c.drawCircle(sx, sy, r * 1.32f, fill)
        fill.color = al(pal[4], 0.72f); c.drawCircle(sx, sy, r, fill)
        for (k in 0..3) { val dy = r * (-0.10f + 0.27f * k); val hw = sqrt(max(0f, r * r - dy * dy)) - u * 0.004f; addL(sx - hw, sy + dy, sx + hw, sy + dy) }
        flushLines(c, mix(0xFF090518.toInt(), pal[5], 0.9f), 1f, u * 0.0095f, 0f)
        // Ringplanet (unten links) und Nebelstreif (oben links)
        val gx = cx - u * 0.90f; val gy = cy + u * 0.235f; val gr = u * 0.052f; val pc = pal[3]
        fill.color = al(mix(0xFF120A30.toInt(), pc, 0.45f), 1f); c.drawCircle(gx, gy, gr, fill)
        for (k in 0 until 16) {
            val a1 = k * PIF / 8f; val a2 = a1 + PIF / 8f; if (k in 9..14) continue      // hinterer Ringteil verdeckt
            val e1 = cos(a1) * gr * 1.95f; val f1 = sin(a1) * gr * 0.42f; val e2 = cos(a2) * gr * 1.95f; val f2 = sin(a2) * gr * 0.42f
            addL(gx + e1 + f1 * 0.4f, gy + f1 - e1 * 0.3f, gx + e2 + f2 * 0.4f, gy + f2 - e2 * 0.3f)
        }
        flushLines(c, pc, 0.75f, u * 0.0032f, 0f)
        for (k in 0..2) for (i in 0..6) {
            val t1 = i / 7f; val t2 = (i + 1) / 7f; val o = k * 0.022f
            addL(cx - u * (1.05f - 0.42f * t1), cy - u * (0.15f + o + 0.17f * t1 + 0.035f * sin(t1 * 6f + k)), cx - u * (1.05f - 0.42f * t2), cy - u * (0.15f + o + 0.17f * t2 + 0.035f * sin(t2 * 6f + k)))
        }
        flushLines(c, pal[2], 0.20f, u * 0.006f, 0f)
        // Sternenstaub: strömt vom Fluchtpunkt nach außen, mit dem Tempo werden aus Punkten Striche
        val len = 0.004f + 0.050f * q * q + 0.07f * rush
        for (k in 0..1) {
            for (i in k until NST step 2) {
                var p = stP[i] + dust * (0.7f + 0.3f * k); p -= floor(p)
                val d1 = 0.17f + 1.05f * p * p; val p2 = p + len * (0.4f + p); val d2 = 0.17f + 1.05f * p2 * p2
                addL(cx + stX[i] * d1 * u, cy + stY[i] * d1 * u, cx + stX[i] * d2 * u, cy + stY[i] * d2 * u)
            }
            flushLines(c, 0xFFFFFF, 0.34f + 0.22f * k + 0.12f * rush, u * (0.0026f + 0.0013f * k), 0f)
        }
        // Warp-Streifen neben, über und unter der Strecke
        val ln0 = 0.6f + 4.5f * q + 4f * rush
        for (k in 0..1) {
            for (i in k until NSL step 2) {
                var z = (slZ[i] - pos * 1.35f) % 40f; if (z < 0f) z += 40f
                val z1 = z + 1.5f; val z2 = z1 + ln0
                addL(px(slX[i], z1), py(slY[i], z1), px(slX[i], z2), py(slY[i], z2))
            }
            flushLines(c, if (k == 0) 0xFFFFFF else pal[1], min(0.75f, 0.14f + 0.36f * q + 0.22f * rush), u * (0.0022f + 0.0022f * q), 0f)
        }
        // Leitpfosten alle 8 Reihen, jeder vierte als Lichtbogen; das Licht läuft im Takt
        val r0 = floor(pos).toInt() - 2; val bt = floor(host.beat).toInt()
        for (lit in 0..1) {
            var n = (r0 shr 3) + 1
            while (n * 8 < r0 + AHEAD) {
                val z = dist + n * 8 - pos
                if (z > NEAR && ((n + bt) and 1) == lit) {
                    val yb = py(-0.1f, z); val yt = py(RH + 0.1f, z); val ym1 = py(0.55f, z); val ym2 = py(RH - 0.55f, z)
                    for (e in 0..1) {
                        val g = if (e == 0) -1f else 1f; val x1 = px(3.05f * g, z); val x2 = px(3.45f * g, z)
                        addL(x1, yb, x2, ym1); addL(x1, yt, x2, ym2); addL(x2, ym1, x2, ym2)
                    }
                    if (n and 3 == 0) { val xa = px(-3.05f, z); val xb = px(3.05f, z); val y1 = py(-0.42f, z); val y2 = py(RH + 0.42f, z); addL(xa, yb, xa, y1); addL(xa, y1, xb, y1); addL(xb, y1, xb, yb); addL(xa, yt, xa, y2); addL(xa, y2, xb, y2); addL(xb, y2, xb, yt) }
                }
                n++
            }
            flushLines(c, if (lit == 1) mix(pal[4], Color.WHITE, 0.3f * pulse) else pal[2], if (lit == 1) 0.45f + 0.55f * pulse else 0.30f, u * 0.0042f, if (lit == 1) 0.25f * pulse else 0f)
        }
    }

    // ----- Kacheln: gleiche Reihen werden zu Flächen und durchgehenden Linien zusammengefasst -----
    private var tS = 0; private var tX = 0f; private var tZ = 0f; private var tY = 0f
    private fun zr(r: Int) = max(NEAR, dist + r - pos)
    private fun mask(s: Int, r: Int, cat: Int): Int {
        if (r < 0) return 0
        var m = 0; val i = (r and MSK) * LANES; val t = tile[s]
        if (t[i].toInt() == cat) m += 1
        if (t[i + 1].toInt() == cat) m += 2
        if (t[i + 2].toInt() == cat) m += 4
        if (t[i + 3].toInt() == cat) m += 8
        if (t[i + 4].toInt() == cat) m += 16
        return m
    }
    private fun quad(x1: Float, y1: Float, x2: Float, y2: Float, x3: Float, y3: Float, x4: Float, y4: Float) {
        path.moveTo(x1, y1); path.lineTo(x2, y2); path.lineTo(x3, y3); path.lineTo(x4, y4); path.close()
    }
    /** Alle Kacheln einer Art in den Reihen ra..rb: Flächen nach [path], Linien in den Puffer. */
    private fun addBlock(s: Int, ra: Int, rb: Int, cat: Int, far: Boolean) {
        val yw = wy(s, 0f); var a = ra
        while (a <= rb) {
            val m = mask(s, a, cat); var b = a
            while (b < rb && mask(s, b + 1, cat) == m) b++
            val z1 = zr(a); val z2 = zr(b + 1)
            if (m != 0 && z2 > z1) {
                val y1 = py(yw, z1); val y2 = py(yw, z2); var l = 0
                while (l < LANES) {
                    if ((m shr l) and 1 == 0) { l++; continue }
                    var e = l; while (e < LANES && (m shr e) and 1 == 1) e++
                    quad(px(l - 2.5f, z1), y1, px(e - 2.5f, z1), y1, px(e - 2.5f, z2), y2, px(l - 2.5f, z2), y2)
                    for (j in l..e) addL(px(j - 2.5f, z1), y1, px(j - 2.5f, z2), y2)
                    l = e
                }
            }
            a = b + 1
        }
        for (r in ra..rb + 1) {
            val m0 = mask(s, r - 1, cat); val m1 = mask(s, r, cat); val mm = if (r > rb) (if (m1 == 0) m0 else 0) else (m0 or m1)
            val z = dist + r - pos; if (mm == 0 || z <= NEAR || (far && r and 1 == 1 && m0 == m1)) continue
            val y1 = py(yw, z); val yb = py(wy(s, -0.14f), z); var l = 0
            while (l < LANES) {
                if ((mm shr l) and 1 == 0) { l++; continue }
                var e = l; while (e < LANES && (mm shr e) and 1 == 1) e++
                addL(px(l - 2.5f, z), y1, px(e - 2.5f, z), y1); l = e
            }
            if (far || r > rb) continue
            l = 0       // sichtbare Stirnkanten
            while (l < LANES) {
                if ((m1 shr l) and 1 == 0 || tileAt(s, r - 1, l) != VOID) { l++; continue }
                var e = l; while (e < LANES && (m1 shr e) and 1 == 1 && tileAt(s, r - 1, e) == VOID) e++
                val xa = px(l - 2.5f, z); val xb = px(e - 2.5f, z)
                quad(xa, y1, xb, y1, xb, yb, xa, yb); addL(xa, y1, xa, yb); addL(xa, yb, xb, yb); addL(xb, yb, xb, y1); l = e
            }
        }
    }

    private fun sl(u1: Float, v1: Float, u2: Float, v2: Float) {
        val z1 = max(NEAR, tZ + v1); val z2 = max(NEAR, tZ + v2)
        addL(px(tX + u1, z1), py(tY, z1), px(tX + u2, z2), py(tY, z2))
    }
    /** Senkrechte Figur in Kachelmitte: Linie mit Höhe über der Fahrbahn. */
    private fun up(u1: Float, h1: Float, u2: Float, h2: Float) {
        val z = max(NEAR, tZ + 0.5f)
        addL(px(tX + u1, z), py(wy(tS, h1), z), px(tX + u2, z), py(wy(tS, h2), z))
    }

    private fun addSymbol(s: Int, r: Int, l: Int, t: Int, far: Boolean) {
        tS = s; tX = l - 2.5f; tZ = dist + r - pos; tY = wy(s, 0f); if (tZ + 0.5f <= NEAR) return
        when (t) {
            BOOST -> {   // Lauflicht: Pfeile wandern in Fahrtrichtung
                var v = (clock * 2.6f) % 0.5f
                for (k in 0..1) { sl(0.22f, v, 0.5f, v + 0.32f); sl(0.5f, v + 0.32f, 0.78f, v); v += 0.5f }
            }
            STICK -> if (!far) { sl(0.18f, 0.3f, 0.34f, 0.7f); sl(0.34f, 0.7f, 0.5f, 0.3f); sl(0.5f, 0.3f, 0.66f, 0.7f); sl(0.66f, 0.7f, 0.82f, 0.3f) }
            SLIP -> { sl(0.1f, 0.05f, 0.5f, 0.95f); sl(0.5f, 0.05f, 0.9f, 0.95f); if (!far) { sl(0.05f, 0.5f, 0.25f, 0.95f); sl(0.75f, 0.05f, 0.95f, 0.5f) } }
            FIRE -> {
                val f = 0.32f + 0.13f * sin(clock * 17f + r * 1.9f + l * 2.7f)
                if (far) { if ((r + l) and 1 == 0) { up(0.2f, 0f, 0.5f, f * 1.4f); up(0.5f, f * 1.4f, 0.8f, 0f) } }
                else {
                    val f2 = 0.32f + 0.13f * sin(clock * 21f + r + l * 1.3f)
                    up(0.14f, 0f, 0.28f, f2 * 0.8f); up(0.28f, f2 * 0.8f, 0.38f, 0.08f); up(0.38f, 0.08f, 0.52f, f * 1.35f)
                    up(0.52f, f * 1.35f, 0.64f, 0.08f); up(0.64f, 0.08f, 0.75f, f2); up(0.75f, f2, 0.86f, 0f)
                    val sp = (clock * 1.7f + r * 0.37f + l * 0.61f) % 1f; val uu = 0.25f + 0.5f * ((r * 0.31f + l * 0.77f) % 1f)
                    up(uu, 0.45f + sp * 0.45f, uu + 0.04f, 0.53f + sp * 0.45f)      // aufsteigender Funke
                }
            }
            PAD -> {
                for (k in 0..2) { val hh = 0.07f + 0.12f * k; up(0.3f, hh, 0.7f, hh + 0.06f); if (k < 2) up(0.7f, hh + 0.06f, 0.3f, hh + 0.12f) }
                up(0.5f, 0.42f, 0.5f, 0.78f); up(0.32f, 0.6f, 0.5f, 0.78f); up(0.68f, 0.6f, 0.5f, 0.78f)
            }
            AUTO -> { sl(0.3f, 0.15f, 0.3f, 0.85f); sl(0.7f, 0.85f, 0.7f, 0.15f); if (!far) { sl(0.15f, 0.6f, 0.3f, 0.85f); sl(0.45f, 0.6f, 0.3f, 0.85f); sl(0.55f, 0.4f, 0.7f, 0.15f); sl(0.85f, 0.4f, 0.7f, 0.15f) } }
            FLIP -> {
                if (!far) { sl(0.5f, 0.05f, 0.85f, 0.5f); sl(0.85f, 0.5f, 0.5f, 0.95f); sl(0.5f, 0.95f, 0.15f, 0.5f); sl(0.15f, 0.5f, 0.5f, 0.05f) }
                if (r % 4 == 0 && (l and 1) == 0) {   // aufrechter Pfeil zur anderen Seite, steigt im Lauflicht
                    val m = 0.12f * ((clock * 2.2f + r * 0.11f) % 1f)
                    up(0.5f, 0.12f + m, 0.5f, 0.72f + m); up(0.26f, 0.46f + m, 0.5f, 0.72f + m); up(0.74f, 0.46f + m, 0.5f, 0.72f + m)
                }
            }
        }
    }

    private fun drawTiles(c: Canvas, u: Float) {
        val r0 = max(0, floor(pos).toInt() - BEHIND); val r1 = floor(pos).toInt() + AHEAD - 1
        var k = r1 shr 2
        while (k >= (r0 shr 2)) {       // Pakete zu je vier Reihen, von fern nach nah
            val ra = max(r0, k * 4); val rb = min(r1, k * 4 + 3); val dz = max(0f, ra - pos)
            val fog = 0.15f + 0.85f * max(0f, 1f - dz / AHEAD); val far = dz > 13f
            val wd = u * min(0.0052f, 0.028f / max(3.2f, dist + (ra + rb) * 0.5f - pos) + 0.0006f)
            for (s in 0..1) {
                val mine = if (state == FLIPPING || s == side) 1f else 0.74f
                for (cat in 1..8) {
                    var any = 0; for (r in ra..rb) any = any or mask(s, r, cat)
                    if (any == 0) continue
                    path.rewind(); addBlock(s, ra, rb, cat, far)
                    if (cat > 1) for (r in ra..rb) { val m = mask(s, r, cat); if (m != 0) for (l in 0 until LANES) if ((m shr l) and 1 == 1) addSymbol(s, r, l, cat, far) }
                    val col = if (cat == NORM) pal[s * 2 + (k and 1)] else TCOL[cat]
                    val fa = when (cat) { NORM -> 0.12f + 0.12f * pulse; FIRE -> 0.36f + 0.18f * sin(clock * 9f + k); STICK -> 0.55f; FLIP -> 0.16f + 0.18f * pulse; SLIP -> 0.24f; else -> 0.40f }
                    fill.color = al(col, fa * fog * mine); c.drawPath(path, fill)
                    flushLines(c, if (cat == STICK) 0xFF9D8CFF.toInt() else col, fog * mine * (if (cat == NORM) 0.90f else 1f), if (cat == NORM || cat == FLIP) wd else wd * 1.2f, if (dz > 5f) 0f else 0.18f + 0.24f * pulse)
                }
            }
            k--
        }
        // Überfahrene Kacheln blitzen kurz auf
        for (i in 0 until NFL) {
            val a = 1f - (clock - flT[i]) / 0.17f; if (a <= 0f || flT[i] < 0f) continue
            val z1 = zr(flR[i]); val z2 = zr(flR[i] + 1); if (z2 <= z1) continue
            val yy = wy(flS[i], 0f); val xa = flL[i] - 2.5f
            path.rewind(); quad(px(xa, z1), py(yy, z1), px(xa + 1f, z1), py(yy, z1), px(xa + 1f, z2), py(yy, z2), px(xa, z2), py(yy, z2))
            fill.color = al(0xFFFFFF, 0.38f * a); c.drawPath(path, fill)
        }
        // Lichtwelle über die Strecke (Abschnittswechsel, Tempostufe)
        if (waveZ < AHEAD) {
            for (q in 0..2) { val r = floor(pos + waveZ).toInt() - q; val z = dist + r - pos; if (r < 0 || z <= NEAR) continue
                for (s in 0..1) for (l in 0 until LANES) if (tileAt(s, r, l) != VOID) addL(px(l - 2.5f, z), py(wy(s, 0f), z), px(l - 1.5f, z), py(wy(s, 0f), z)) }
            flushLines(c, waveCol, 1f - 0.6f * waveZ / AHEAD, u * 0.0065f, 0.35f)
        }
    }

    // ----- Objekte und Schiff -----
    private fun drawObjects(c: Canvas, u: Float) {
        val pr = floor(pos).toInt()
        for (r in pr + AHEAD - 1 downTo pr - BEHIND) {
            if (r == pr - 1) { drawStars(c, u, pr); drawShip(c, u) }
            if (r < 0) continue
            val z = dist + r - pos
            val fog = 0.22f + 0.78f * (1f - (r - pr) / AHEAD.toFloat()).coerceIn(0f, 1f)
            if (z > NEAR) { if (sec[r and MSK] shr 4 == r && r > 0) drawPortal(c, u, z, fog, sec[r and MSK] and 15, false); if (autAt(r)) drawPortal(c, u, z, fog, S_AUTO, true) }
            val wd = u * min(0.0048f, 0.026f / max(z, 3f) + 0.0006f)
            for (s in 0..1) {
                val a = fog * (if (s == side || state == FLIPPING) 1f else 0.8f); val i = (r and MSK) * LANES; val hs = hgt[s]
                if (hs[i] + hs[i + 1] + hs[i + 2] + hs[i + 3] + hs[i + 4] > 0) drawBlocks(c, s, r, z, a, wd)
                if (z > NEAR) for (l in 0 until LANES) if (tun[s][i + l] > 0) drawTunnel(c, s, r, l, z, a, wd)
            }
        }
    }

    /** Sterne gesammelt in einem Zug (fern/nah), Schilde einzeln. */
    private fun drawStars(c: Canvas, u: Float, pr: Int) {
        for (k in 1 downTo 0) {
            path.rewind(); var n = 0
            for (r in max(0, pr + (if (k == 1) 11 else -1)) until pr + (if (k == 1) AHEAD else 11)) for (s in 0..1) for (l in 0 until LANES) {
                val o = obj[s][ix(r, l)].toInt(); if (o == O_NONE) continue
                val zc = dist + r - pos + 0.5f; val kk = foc / zc
                val hi = if (o == O_STARMID) RH * 0.5f else surf(s, r, l) + (if (o == O_STARHI) 0.95f else 0.38f)
                val sx = px(l - 2f, zc); val sy = py(wy(s, hi + 0.04f * sin(clock * 4f + r)), zc)
                if (o == O_SHIELD) {
                    val rr = 0.27f * kk
                    for (q in 0..5) { val a1 = q * PIF / 3f + clock; val a2 = a1 + PIF / 3f; addL(sx + cos(a1) * rr, sy + sin(a1) * rr, sx + cos(a2) * rr, sy + sin(a2) * rr) }
                    addL(sx - rr * 0.45f, sy, sx + rr * 0.45f, sy); addL(sx, sy - rr * 0.45f, sx, sy + rr * 0.45f)
                    flushLines(c, 0xFFB8F8FF.toInt(), if (k == 1) 0.6f else 1f, u * 0.0045f, 0.4f)
                    continue
                }
                val rr = 0.19f * kk; val sq = rr * (0.35f + 0.65f * abs(cos(clock * 3f + r * 0.4f))); val ri = rr * 0.26f; val qi = sq * 0.26f; n++
                path.moveTo(sx + sq, sy); path.lineTo(sx + qi, sy + ri); path.lineTo(sx, sy + rr); path.lineTo(sx - qi, sy + ri)
                path.lineTo(sx - sq, sy); path.lineTo(sx - qi, sy - ri); path.lineTo(sx, sy - rr); path.lineTo(sx + qi, sy - ri); path.close()
            }
            if (n == 0) continue
            fill.color = al(0xFFFFE27A.toInt(), if (k == 1) 0.55f else 0.95f); c.drawPath(path, fill)
        }
    }

    /** Blöcke einer Reihe: benachbarte gleich hohe Blöcke als ein Körper mit Trennlinien. */
    private fun drawBlocks(c: Canvas, s: Int, r: Int, z: Float, a: Float, wd: Float) {
        val z1 = max(NEAR, z); val z2 = max(NEAR, z + 1f); if (z2 <= z1) return
        val base = pal[s * 2 + 1]; val y0 = py(wy(s, 0f), z1); val yb2 = py(wy(s, 0f), z2); var l = 0
        while (l < LANES) {
            val hh = hgtAt(s, r, l); if (hh == 0) { l++; continue }
            var e = l + 1; while (e < LANES && hgtAt(s, r, e) == hh) e++
            val bh = hh * BH; val xa = l - 2.5f; val xb = e - 2.5f
            val yt1 = py(wy(s, bh), z1); val yt2 = py(wy(s, bh), z2); val a1 = px(xa, z1); val b1 = px(xb, z1); val a2 = px(xa, z2); val b2 = px(xb, z2)
            path.rewind(); quad(a1, yt1, b1, yt1, b2, yt2, a2, yt2)
            fill.color = al(mix(0xFF1A1040.toInt(), base, 0.55f), 0.92f * a); c.drawPath(path, fill)
            for (j in l..e) addL(px(j - 2.5f, z1), yt1, px(j - 2.5f, z2), yt2)
            addL(a1, yt1, b1, yt1); if (hgtAt(s, r + 1, l) != hh) addL(a2, yt2, b2, yt2)
            if (xa > camX && hgtAt(s, r, l - 1) < hh) {
                path.rewind(); quad(a1, y0, a1, yt1, a2, yt2, a2, yb2); fill.color = al(mix(0xFF120A30.toInt(), base, 0.28f), 0.92f * a); c.drawPath(path, fill)
                addL(a1, y0, a2, yb2); addL(a2, yb2, a2, yt2)
            }
            if (xb < camX && hgtAt(s, r, e) < hh) {
                path.rewind(); quad(b1, y0, b1, yt1, b2, yt2, b2, yb2); fill.color = al(mix(0xFF120A30.toInt(), base, 0.28f), 0.92f * a); c.drawPath(path, fill)
                addL(b1, y0, b2, yb2); addL(b2, yb2, b2, yt2)
            }
            // Stirnseiten: von der Höhe der davorliegenden Reihe aufwärts
            var f = l
            while (f < e) {
                val hp = hgtAt(s, r - 1, f); if (hp >= hh || z <= NEAR) { f++; continue }
                var g = f + 1; while (g < e && hgtAt(s, r - 1, g) == hp) g++
                val yp = py(wy(s, hp * BH), z1); val xf = px(f - 2.5f, z1); val xg = px(g - 2.5f, z1)
                path.rewind(); quad(xf, yp, xg, yp, xg, yt1, xf, yt1); fill.color = al(mix(0xFF150C38.toInt(), base, 0.38f), 0.94f * a); c.drawPath(path, fill)
                addL(xf, yp, xg, yp)
                for (j in f..g) { val xj = px(j - 2.5f, z1); addL(xj, yp, xj, yt1); if (j < g && z < 20f) { val xk = px(j - 1.5f, z1); addL(xj, yp, xk, yt1); addL(xk, yp, xj, yt1) } }
                f = g
            }
            l = e
        }
        flushLines(c, 0xFFFFFFFF.toInt(), a, wd * 1.15f, if (z < 9f) 0.22f else 0f)
    }

    /** Rahmen quer über beide Straßen: Auftakt eines Abschnitts (mit Symbol an beiden Pfosten) bzw. Schwerkraft-Tor. */
    private fun drawPortal(c: Canvas, u: Float, z: Float, fog: Float, t: Int, auto: Boolean) {
        val col = SCOL[t]; val wd = u * min(0.0075f, 0.040f / z + 0.0006f); val k = foc / z
        for (q in 0..(if (auto) 2 else 0)) {
            val g = q * 0.16f; val x1 = px(-2.75f + g, z); val x2 = px(2.75f - g, z); val y1 = py(g, z); val y2 = py(RH - g, z)
            addL(x1, y1, x2, y1); addL(x2, y1, x2, y2); addL(x2, y2, x1, y2); addL(x1, y2, x1, y1)
        }
        val sy = SYM[t]; val r = 0.42f * k * (if (cos(camA) >= 0f) 1f else -1f)      // Symbole immer aufrecht
        val my = py(RH * 0.5f, z)
        for (e in 0..1) {
            val mx = px(if (e == 0) -3.35f else 3.35f, z); var i = 0
            while (i < sy.size) { addL(mx + sy[i] * r, my - sy[i + 1] * r, mx + sy[i + 2] * r, my - sy[i + 3] * r); i += 4 }
        }
        flushLines(c, col, fog, wd, 0.30f)
    }

    // Eckpunkte des Röhrenprofils (halbes Achteck)
    private fun ax(l: Int, z: Float, k: Int) = px(l - 2f + (when (k) { 0, 1 -> -0.47f; 2 -> -0.26f; 3 -> 0.26f; else -> 0.47f }), z)
    private fun ay(s: Int, z: Float, k: Int) = py(wy(s, when (k) { 0, 5 -> 0f; 1, 4 -> 0.55f; else -> 0.88f }), z)

    private fun drawTunnel(c: Canvas, s: Int, r: Int, l: Int, z: Float, a: Float, wd: Float) {
        val z2 = z + 1f; val first = !tunAt(s, r - 1, l); val last = !tunAt(s, r + 1, l)
        path.rewind()
        for (k in 0..4) quad(ax(l, z, k), ay(s, z, k), ax(l, z, k + 1), ay(s, z, k + 1), ax(l, z2, k + 1), ay(s, z2, k + 1), ax(l, z2, k), ay(s, z2, k))
        val col = mix(pal[4], Color.WHITE, 0.55f)
        fill.color = al(col, 0.10f * a); c.drawPath(path, fill)
        for (k in 0..4) addL(ax(l, z, k), ay(s, z, k), ax(l, z, k + 1), ay(s, z, k + 1))
        if (last) for (k in 0..4) addL(ax(l, z2, k), ay(s, z2, k), ax(l, z2, k + 1), ay(s, z2, k + 1))
        for (k in 1..4) addL(ax(l, z, k), ay(s, z, k), ax(l, z2, k), ay(s, z2, k))
        flushLines(c, col, a * (if (first) 1f else 0.7f), wd * (if (first) 1.9f else 1f), if (first) 0.35f else 0.12f)
    }

    private fun shipVerts(roll: Float, pitch: Float, sy: Float, yy: Float) {
        val co = cos(roll); val si = sin(roll); val yc = wy(side, yy + 0.14f)
        for (i in 0 until NV) {
            val lx = SV[i * 3]; val lz = SV[i * 3 + 2]; val ly = SV[i * 3 + 1] * sy + lz * pitch
            val z = dist + lz
            vx[i] = px(x - 2f + lx * co - ly * si, z); vy[i] = py(yc + lx * si + ly * co, z)
        }
    }
    private fun addShipLines() { for (e in 0 until NEDGE) { val i = SE[e * 2]; val j = SE[e * 2 + 1]; addL(vx[i], vy[i], vx[j], vy[j]) } }
    private fun rollAt(p: Float) = (if (side == 0) 0f else PIF) - flipDir * PIF * smooth(0.24f - 0.14f * flAir, 0.70f, p)

    private fun drawShip(c: Canvas, u: Float) {
        val up = if (side == 0) 1f else -1f
        // Rolle in Weltkoordinaten (gegen den Uhrzeiger positiv), daher Vorzeichen umgekehrt zu flipDir
        val roll = (if (state == FLIPPING) rollAt(flipP) else if (side == 0) 0f else PIF) - bank * up
        val wd = u * 0.0042f
        // Bodenlicht unter dem Schiff (auf beiden Fahrbahnen während der Umkehr)
        if (state != DYING && state != FALL) for (s in 0..1) {
            val hs = surf(s, curRow, curLane)
            val k = 1f - ((if (s == side) y else RH - y) - hs) / 2.2f
            if (k <= 0f || tileAt(s, curRow, curLane) == VOID) continue
            val g = 0.30f + 0.24f * (1f - k); val yy = wy(s, hs + 0.01f)
            path.rewind(); quad(px(x - 2f - g, dist - 0.25f), py(yy, dist - 0.25f), px(x - 2f, dist - 0.6f), py(yy, dist - 0.6f), px(x - 2f + g, dist - 0.25f), py(yy, dist - 0.25f), px(x - 2f, dist + 0.6f), py(yy, dist + 0.6f))
            fill.color = al(0xFFFFFF, 0.38f * k); c.drawPath(path, fill)
        }
        // Stoßwelle nach dem Aufsetzen
        if (ringT < 0.38f) {
            val t = ringT / 0.38f; val rr = 0.35f + 2.3f * t * (2f - t); val yy = wy(ringS, 0.02f); val rz = dist + ringZ - pos
            for (k in 0 until 18) {
                val a1 = k * PIF / 9f; val a2 = a1 + PIF / 9f; val z1 = rz + sin(a1) * rr; val z2 = rz + sin(a2) * rr
                if (z1 > NEAR && z2 > NEAR) addL(px(ringX - 2f + cos(a1) * rr, z1), py(yy, z1), px(ringX - 2f + cos(a2) * rr, z2), py(yy, z2))
            }
            flushLines(c, 0xFFE8F8FF.toInt(), (1f - t) * 0.9f, wd * 1.6f, 0.3f)
        }
        drawSparks(c, u)
        if (state == DYING && exploded) {
            if (deathCause != 1) {
                shipVerts(roll, 0f, 1f, y); val t = dieT; val k = foc / dist
                for (e in 0 until NEDGE) {
                    val i = SE[e * 2]; val j = SE[e * 2 + 1]
                    val mx = (vx[i] + vx[j]) * 0.5f + dbX[e] * t * k; val my = (vy[i] + vy[j]) * 0.5f - up * (dbY[e] * t - 3f * t * t) * k
                    val hx = (vx[j] - vx[i]) * 0.5f; val hy = (vy[j] - vy[i]) * 0.5f; val co = cos(dbR[e] * t); val si = sin(dbR[e] * t)
                    addL(mx - hx * co + hy * si, my - hx * si - hy * co, mx + hx * co - hy * si, my + hx * si + hy * co)
                }
                flushLines(c, 0xFFFFD0F0.toInt(), max(0f, 1f - t / 0.72f), wd, 0.3f)
            }
            return
        }
        // Nachbilder während der Umkehr
        if (state == FLIPPING) for (k in 3 downTo 1) {
            val p = flipP - 0.075f * k; if (p <= 0f) continue
            shipVerts(rollAt(p), 0f, 1f, flipY(p * flDur)); addShipLines()
            flushLines(c, if (k == 2) 0xFF7FE8FF.toInt() else 0xFFFF7ACB.toInt(), 0.62f - 0.15f * k, wd, 0f)
        }
        // Triebwerksschweif: Band entlang der letzten Schiffspositionen, bleibt bei Spurwechseln als Kurve stehen
        val q = min(1.3f, progAt(pos)); val co = cos(roll); val si = sin(roll); val yc = wy(side, y + 0.14f); val boost = boostT > 0f
        val n = min(NTR - 1, 6 + (8f * q).toInt() + (if (boost) 5 else 0)); val zs = min(0.30f, (dist - 0.5f - NEAR - 0.15f) / n)
        for (part in 1 downTo 0) {
            for (e in 0..1) {
                val lx = if (e == 0) -0.17f else 0.17f; var ox = px(x - 2f + lx * co - 0.05f * si, dist - 0.5f); var oy = py(yc + lx * si + 0.05f * co, dist - 0.5f)
                for (i in 1..n) {
                    val h = (trI - i + NTR) % NTR; val z = dist - 0.5f - i * zs; val nx = px(trX[h] - 2f + lx * co - 0.05f * si, z); val ny = py(trY[h] + lx * si + 0.05f * co, z)
                    if ((if (i * 2 > n) 1 else 0) == part) addL(ox, oy, nx, ny)
                    ox = nx; oy = ny
                }
            }
            val tc = if (boost) TCOL[BOOST] else if (part == 1) pal[0] else 0xFFFF8AD8.toInt()
            flushLines(c, tc, if (part == 1) 0.38f else 0.85f, wd * (if (part == 1) 2.6f else 2.2f), if (part == 0) 0.32f else 0f)
        }
        val slope = if (state == AIR) (1f - 2f * (pos - jZ) / jL).coerceIn(-1f, 1f) * 0.32f else if (state == FLIPPING) flSl * (1f - smooth(0f, 0.45f, flipP)) else 0f
        shipVerts(roll, slope, 1f - 0.45f * squash, y)
        for (f in 0 until SF.size / 3) {
            path.rewind(); path.moveTo(vx[SF[f * 3]], vy[SF[f * 3]]); path.lineTo(vx[SF[f * 3 + 1]], vy[SF[f * 3 + 1]]); path.lineTo(vx[SF[f * 3 + 2]], vy[SF[f * 3 + 2]]); path.close()
            fill.color = SHC[f]; c.drawPath(path, fill)
        }
        addShipLines()
        line.color = al(0xFFFF5FC8.toInt(), 0.45f); line.strokeWidth = wd * 4f; c.drawLines(lb, 0, lbN, line)
        line.color = Color.WHITE; line.strokeWidth = wd * 1.25f; c.drawLines(lb, 0, lbN, line); lbN = 0
        if (shield || ghost > 0f) {
            val rr = foc / dist * 0.56f; val sx = px(x - 2f, dist); val sy = py(wy(side, y + 0.2f), dist)
            val aa = if (ghost > 0f) 0.55f + 0.45f * sin(clock * 26f) else 0.32f
            line.color = al(0xFFD8FBFF.toInt(), aa); line.strokeWidth = wd * (if (ghost > 0f) 2f else 1f); c.drawCircle(sx, sy, rr, line)
        }
    }

    /** Funken: 0 = Landung/Anstoßen, 1 = Stern, 2 = „Knapp!“/Schild. */
    private fun drawSparks(c: Canvas, u: Float) {
        for (k in 0..2) {
            for (i in 0 until NSP) if (spL[i] > 0f && spK[i] == k) {
                val z = dist + spZ[i]; if (z <= NEAR) continue
                val z2 = max(NEAR, z - spVZ[i] * 0.045f)
                addL(px(spX[i], z), py(spY[i], z), px(spX[i] - spVX[i] * 0.045f, z2), py(spY[i] - spVY[i] * 0.045f, z2))
            }
            flushLines(c, if (k == 0) 0xFFFFC2A0.toInt() else if (k == 1) 0xFFFFE98A.toInt() else 0xFFFFFFFF.toInt(), 0.95f, u * 0.0042f, 0f)
        }
    }
    private val SHC = intArrayOf(0xF04A2A86.toInt(), 0xF05A3498.toInt(), 0xF0381E6C.toInt(), 0xF0442678.toInt(), 0xF02A1458.toInt(), 0xF0FF7ACB.toInt(), 0xF0FF7ACB.toInt())

    // ----- Anzeigen (drehen nicht mit) -----
    /** Senkrechter Pfeil; negatives s zeigt nach unten. */
    private fun arrow(x: Float, y: Float, s: Float) { addL(x, y + s, x, y - s); addL(x - s * 0.7f, y - s * 0.3f, x, y - s); addL(x + s * 0.7f, y - s * 0.3f, x, y - s) }

    private fun tapDot(c: Canvas, u: Float, x: Float, y: Float, a: Float, pul: Float) {
        fill.color = al(0xFFFFFFFF.toInt(), a * 0.8f); c.drawCircle(x, y, u * 0.028f, fill)
        line.color = al(0xFFFFFFFF.toInt(), a); line.strokeWidth = u * 0.006f; c.drawCircle(x, y, u * (0.05f + 0.03f * pul), line)
    }

    // ----- Cockpit (steht fest, die Welt dreht dahinter) -----
    /** Oberkante der Konsole an der Stelle t = 0..1 (leicht geschwungen). */
    private fun conY(t: Float): Float { val e = 2f * t - 1f; return host.h * (0.826f - 0.034f * e * e) }
    private fun conLine(off: Float, t1: Float, t2: Float) {
        for (k in 0 until 24) { val a = t1 + (t2 - t1) * k / 24f; val b = t1 + (t2 - t1) * (k + 1) / 24f; addL(a * host.w, conY(a) + off, b * host.w, conY(b) + off) }
    }

    /** Unveränderliche Teile der Konsole; werden nur einmal gezeichnet. */
    private fun drawConsoleStatic(c: Canvas) {
        val u = host.u; val w = host.w; val h = host.h
        path.rewind(); path.moveTo(0f, h); for (k in 0..24) path.lineTo(w * k / 24f, conY(k / 24f)); path.lineTo(w, h); path.close()
        fill.color = 0xFF150D3A.toInt(); c.drawPath(path, fill)
        path.rewind(); path.moveTo(0f, h); for (k in 0..24) path.lineTo(w * k / 24f, conY(k / 24f) + u * 0.040f); path.lineTo(w, h); path.close()
        fill.color = 0xFF1F1450.toInt(); c.drawPath(path, fill)
        // Felder zwischen den Trennstegen
        for (k in 0..3) {
            val t = if (k == 0) 0.175f else if (k == 1) 0.405f else if (k == 2) 0.595f else 0.825f; val sl0 = (t - 0.5f) * 0.10f
            addL(w * t, conY(t) + u * 0.040f, w * (t + sl0), h); addL(w * (t + 0.006f), conY(t) + u * 0.040f, w * (t + 0.006f + sl0), h)
        }
        conLine(u * 0.040f, 0f, 1f)
        for (k in 0..6) { val t = 0.865f + 0.017f * k; addL(w * t, h * 0.885f, w * (t + 0.010f), h * 0.955f) }      // Lüftungsschlitze rechts
        addL(w * 0.852f, h * 0.875f, w * 0.985f, h * 0.875f); addL(w * 0.868f, h * 0.965f, w * 1.0f, h * 0.965f)
        for (k in 0..4) { val a = k * 0.024f; addL(w * (0.030f + a), h * 0.955f, w * (0.030f + a), h * 0.965f) }      // Skala links
        flushLines(c, 0xFF7C68C8.toInt(), 0.75f, u * 0.0030f, 0.18f)
        conLine(0f, 0f, 1f); flushLines(c, 0xFFC9B4FF.toInt(), 0.95f, u * 0.0048f, 0.28f)
        // Tempo-Band (dunkel), Schildfassung, Rahmen des Horizonts
        for (k in 0 until 12) { val x = w * (0.668f + 0.0115f * k); addL(x, h * 0.960f, x, h * (0.940f - 0.0058f * k)) }
        flushLines(c, 0xFF5A4A9C.toInt(), 0.8f, u * 0.0095f, 0f)
        addHex(w * 0.628f, h * 0.925f, u * 0.034f); flushLines(c, 0xFF7C68C8.toInt(), 0.8f, u * 0.0035f, 0f)
        fill.color = 0xFF0C0726.toInt(); c.drawCircle(cx, h * 0.922f, u * 0.060f, fill)
        line.color = 0xFFC9B4FF.toInt(); line.strokeWidth = u * 0.0045f; c.drawCircle(cx, h * 0.922f, u * 0.060f, line)
    }
    private fun addHex(x: Float, y: Float, r: Float) { for (q in 0..5) { val a = q * PIF / 3f; val b = a + PIF / 3f; addL(x + r * cos(a), y + r * sin(a), x + r * cos(b), y + r * sin(b)) } }

    private var conBmp: Bitmap? = null
    private fun blitConsole(c: Canvas) {
        val bw = ceil(host.w).toInt(); val bh = ceil(host.h * 0.22f).toInt(); var b = conBmp
        if (b == null || b.width != bw || b.height != bh) {
            b = Bitmap.createBitmap(bw, bh, Bitmap.Config.ARGB_8888); val cc = Canvas(b); cc.translate(0f, -host.h * 0.78f); drawConsoleStatic(cc); conBmp = b
        }
        c.drawBitmap(b!!, 0f, host.h * 0.78f, null)
    }

    /** Helligkeit des Lichtbands an der Stelle t: Lauflicht vom Tipp aus (Sprung) bzw. in Drehrichtung (Umkehr). */
    private fun stripAt(t: Float): Float {
        var b = 0f
        if (litT < 0.55f) { val d = abs(t - litX) - litT * 2.4f; if (d < 0.03f) b = max(0f, 1f + d * 3.2f) * (1f - litT / 0.55f) + (if (d > -0.05f) 0.35f else 0f) }
        if (state == FLIPPING) { val f = (if (flipDir > 0f) t else 1f - t) - flipP * 1.35f; if (f < 0f) b = max(b, 1f + f * 2.6f) }
        return b
    }

    private fun drawCockpit(c: Canvas, u: Float, w: Float, h: Float) {
        // Seitenstreben mit Triebwerksanzeigen: glimmen beim Spurwechsel auf ihrer Seite auf
        for (s in 0..1) {
            val g = if (s == 0) 1f else -1f; val x0 = if (s == 0) 0f else w; val lit = sideT[s] / 0.35f
            path.rewind(); path.moveTo(x0, h * 0.30f); path.lineTo(x0 + g * w * 0.012f, h * 0.36f); path.lineTo(x0 + g * w * 0.040f, h * 0.80f); path.lineTo(x0, h * 0.80f); path.close()
            fill.color = mix(0xFF150D3A.toInt(), pal[4], 0.30f * lit); c.drawPath(path, fill)
            addL(x0, h * 0.30f, x0 + g * w * 0.012f, h * 0.36f); addL(x0 + g * w * 0.012f, h * 0.36f, x0 + g * w * 0.040f, h * 0.80f)
            flushLines(c, mix(0xFFC9B4FF.toInt(), Color.WHITE, lit), 0.75f + 0.25f * lit, u * 0.0042f, 0.15f + 0.5f * lit)
            for (k in 0..5) { val yy = h * (0.75f - 0.055f * k); val bw = w * (0.024f - 0.0032f * k); addL(x0 + g * w * 0.004f, yy, x0 + g * (w * 0.004f + bw), yy - h * 0.012f) }
            flushLines(c, if (lit > 0f) mix(pal[1], Color.WHITE, 0.5f * lit) else pal[1], 0.28f + 0.72f * lit, u * 0.0070f, 0.45f * lit)
        }
        blitConsole(c)
        // Durchgehendes Lichtband
        for (q in 0..2) {
            for (k in 0 until 40) {
                val t = (k + 0.5f) / 40f; val b = stripAt(t); val lv = if (b > 0.66f) 2 else if (b > 0.22f) 1 else 0
                if (lv == q) { val a = (k + 0.12f) / 40f; val e = (k + 0.88f) / 40f; addL(a * w, conY(a) + u * 0.020f, e * w, conY(e) + u * 0.020f) }
            }
            flushLines(c, if (q == 2) mix(pal[4], Color.WHITE, 0.6f) else pal[if (q == 1) 4 else 2], if (q == 0) 0.30f + 0.25f * pulse else if (q == 1) 0.75f else 1f, u * 0.0095f, if (q == 2) 0.45f else 0f)
        }
        // Spuranzeige links
        for (q in 0..1) {
            for (k in 0 until LANES) { val on = k == (if (side == 0) lane else LANES - 1 - lane); if (on == (q == 1)) { val x = w * (0.030f + 0.024f * k); addL(x, h * 0.945f, x, h * (if (on) 0.885f else 0.920f)) } }
            flushLines(c, if (q == 1) 0xFFFFFFFF.toInt() else pal[side * 2], if (q == 1) 1f else 0.55f, u * 0.011f, if (q == 1) 0.3f else 0f)
        }
        // Künstlicher Horizont: rollt mit der Ansicht
        val hy = h * 0.922f; val hr = u * 0.056f; val ro = camA + bank * (if (side == 0) 0.5f else -0.5f)
        for (q in 0..1) {
            path.rewind()
            for (k in 0..10) { val a = ro + q * PIF + k * PIF / 10f; val x = cx + hr * cos(a); val y0 = hy + hr * sin(a); if (k == 0) path.moveTo(x, y0) else path.lineTo(x, y0) }
            path.close(); fill.color = al(pal[q * 2], 0.62f); c.drawPath(path, fill)
        }
        addL(cx - hr * cos(ro), hy - hr * sin(ro), cx + hr * cos(ro), hy + hr * sin(ro)); flushLines(c, 0xFFFFFFFF.toInt(), 0.9f, u * 0.0035f, 0f)
        addL(cx - u * 0.030f, hy, cx - u * 0.010f, hy); addL(cx + u * 0.010f, hy, cx + u * 0.030f, hy); addL(cx - u * 0.010f, hy, cx, hy + u * 0.010f); addL(cx, hy + u * 0.010f, cx + u * 0.010f, hy)
        flushLines(c, 0xFFFF5FC8.toInt(), 1f, u * 0.0055f, 0f)
        // Tempo-Band
        val nb = (12f * min(1f, vAt(pos) * fac / VMAX) + 0.5f).toInt()
        for (k in 0 until nb) { val x = w * (0.668f + 0.0115f * k); addL(x, h * 0.960f, x, h * (0.940f - 0.0058f * k)) }
        flushLines(c, if (boostT > 0f) TCOL[BOOST] else if (tierT > 0f) 0xFFFFF05A.toInt() else pal[1], 0.95f, u * 0.0095f, 0f)
        if (shield) {
            path.rewind(); for (q in 0..5) { val an = q * PIF / 3f; val x = w * 0.628f + u * 0.027f * cos(an); val y0 = h * 0.925f + u * 0.027f * sin(an); if (q == 0) path.moveTo(x, y0) else path.lineTo(x, y0) }
            path.close(); fill.color = al(0xFF9FF6FF.toInt(), 0.75f); c.drawPath(path, fill)
        }
        // Sternserie: Anzahl, Wert des nächsten Sterns, Restzeit
        val sx = w * 0.222f; val sy = h * 0.915f; val r = u * (0.028f + (if (streak >= 2) 0.010f * max(0f, starT - 2.9f) * 3f else 0f)); path.rewind()
        for (q in 0..7) { val an = q * PIF / 4f; val d = if (q and 1 == 0) r else r * 0.4f; if (q == 0) path.moveTo(sx + d * cos(an), sy + d * sin(an)) else path.lineTo(sx + d * cos(an), sy + d * sin(an)) }
        path.close(); fill.color = al(0xFFFFE27A.toInt(), if (streak >= 2) 1f else 0.25f); c.drawPath(path, fill)
        if (streak >= 2) {
            text.textAlign = Paint.Align.LEFT; text.textSize = u * 0.052f; text.color = al(0xFFFFF3C0.toInt(), min(1f, 0.35f + starT))
            c.drawText(STREAK_TXT[min(40, streak)], sx + u * 0.042f, sy + u * 0.018f, text)
            text.textSize = u * 0.034f; text.color = 0xFFFFA3DC.toInt(); c.drawText(PLUS_TXT[5 + min(streak / 5, 10)], sx + u * (if (streak > 9) 0.146f else 0.114f), sy + u * 0.014f, text)
            addL(sx - u * 0.028f, sy + u * 0.044f, sx + u * (-0.028f + 0.24f * min(1f, starT / 3.2f)), sy + u * 0.044f); flushLines(c, 0xFFFFE27A.toInt(), 0.8f, u * 0.005f, 0f)
        }
    }

    private fun drawHud(c: Canvas, u: Float, w: Float, h: Float) {
        drawCockpit(c, u, w, h)
        if (state == DYING) return
        val g = gate[side][(curRow + (vAt(pos) * 0.1f).toInt()) and MSK]
        val pul = 0.5f + 0.5f * sin(clock * 14f)
        if (state != FLIPPING && g > curRow) {
            val ty = h * 0.225f; text.textAlign = Paint.Align.CENTER; text.textSize = u * 0.080f
            text.color = al(0xFFFFF05A.toInt(), 0.65f + 0.35f * pul); c.drawText("FLIP!", cx, ty, text)
            val ya = ty - u * 0.03f - u * 0.012f * pul
            arrow(cx - u * 0.17f, ya, u * 0.034f); arrow(cx + u * 0.17f, ya, u * 0.034f)
            flushLines(c, 0xFFFFF05A.toInt(), 0.65f + 0.35f * pul, u * 0.007f, 0.25f)
        }
        // Bedienhinweise in der Einführung: Fingerpunkte an der richtigen Stelle
        if (pos < 70f && state != FLIPPING && side == 0) {
            val a = 0.55f + 0.4f * pul; val hy = h * 0.50f; val by = h * 0.915f
            if (pos in 7f..20.5f && lane > 1) {
                tapDot(c, u, w * 0.15f, hy, a, pul)
                val r = u * 0.035f; val hx = w * 0.15f - u * 0.13f
                addL(hx + r, hy - r, hx, hy); addL(hx, hy, hx + r, hy + r); flushLines(c, 0xFFFFFFFF.toInt(), a, u * 0.008f, 0.25f)
            } else if (pos in 22f..34f && state == GROUND) {      // abwechselnd: beide Seiten zugleich oder ein Tipp auf die Konsole
                if (clock % 1.1f < 0.55f) { tapDot(c, u, w * 0.15f, hy, a, pul); tapDot(c, u, w * 0.85f, hy, a, pul) } else tapDot(c, u, w * 0.90f, by, a, pul)
            }
            else if (g > curRow) {
                // zweimal kurz aufblinken = Doppeltipp: abwechselnd beide Seiten und Konsole; dazu Punkt mit Pfeil = Wisch auf der Konsole
                val cyc = clock % 2.2f; val ph = cyc % 1.1f; val on = ph < 0.14f || ph >= 0.26f && ph < 0.40f; val ba = if (on) 1f else 0.22f; val bp = if (on) 1f else 0f
                if (cyc < 1.1f) { tapDot(c, u, w * 0.15f, hy, ba, bp); tapDot(c, u, w * 0.85f, hy, ba, bp) }
                else {
                    tapDot(c, u, w * 0.90f, by, ba, bp)
                    val sx = w * 0.336f + u * 0.10f * ph; val r = u * 0.030f
                    fill.color = al(0xFFFFF05A.toInt(), a); c.drawCircle(sx, by, u * 0.024f, fill)
                    addL(sx + u * 0.04f, by, sx + u * 0.12f, by); addL(sx + u * 0.12f - r, by - r, sx + u * 0.12f, by); addL(sx + u * 0.12f - r, by + r, sx + u * 0.12f, by); flushLines(c, 0xFFFFF05A.toInt(), a, u * 0.008f, 0.25f)
                }
            }
        }
    }
}
