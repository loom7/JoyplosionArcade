package de.loom.shaperunner.arcade

import android.graphics.Canvas
import android.graphics.Typeface
import kotlin.random.Random

/**
 * ============================================================================
 *  JOYPLOSION ARCADE – Minispiel-Schnittstelle
 * ============================================================================
 *  Jedes Tagesspiel ist eine Unterklasse von [MiniGame]. Der Host (GameView) übernimmt:
 *   - festes 20:9-Spielfeld (Koordinaten 0..w × 0..h, u = h als Basiseinheit),
 *   - Spielschleife (update/render mit ca. 60 fps), Pause, Menüs, Ranglisten, Versuche,
 *   - Punkteanzeige oben mittig (Spiel zeichnet KEINEN Punktestand),
 *   - Partikel-Explosionen ([GameHost.burst]), Text-Popups, Bildschirmwackeln,
 *   - Musik (aus [song]) und Soundeffekte (aus [sfx], abgespielt über [GameHost.sfx]).
 *
 *  Regeln:
 *   - Keine Allokationen pro Frame in update()/render() (Paints, Paths, Listen vorab anlegen).
 *   - Alle Größen relativ zu u (= Spielfeldhöhe) bzw. w, nie feste Pixel.
 *   - Das Spiel endet durch Aufruf von host.gameOver() (genau einmal). Danach kommen keine Updates mehr.
 *   - Punkte nur über host.addScore()/host.score.
 *   - Obere ~12 % des Spielfelds frei von wichtigen Spielelementen halten (Punkteanzeige).
 *   - Rechter Rand (~8 % von w) zeigt halbtransparent die Versuchsanzeige – dort nichts Wichtiges.
 */
abstract class MiniGame {
    /** Wird vom Host vor reset() gesetzt. */
    lateinit var host: GameHost

    abstract val info: GameInfo
    abstract val theme: Theme
    /** Soundtrack; null = Spezialmusik des Hosts (nur Shape Runner). */
    abstract val song: Song?
    /**
     * true = Hochkant-Spiel: Der Host dreht das Gerät ins Hochformat, das Spielfeld ist dann 9:20
     * (w < h, z. B. 720×1600). host.u ist immer die KÜRZERE Seite (hier also w).
     */
    open val portrait: Boolean = false
    /** Soundeffekte dieses Spiels; Index = Parameter von host.sfx(index). */
    open val sfx: Array<SfxDef> = emptyArray()

    /** Neue Runde: kompletten Spielzustand zurücksetzen. w/h/u sind gültig. */
    abstract fun reset()
    /** Spiellogik, dt in Sekunden (max. 1/30). */
    abstract fun update(dt: Float)
    /** Komplettes Spielfeld zeichnen (inkl. Hintergrund), Bereich 0..host.w × 0..host.h. */
    abstract fun render(c: Canvas)

    /** Touch-Eingaben in Spielfeld-Koordinaten. id = Pointer-ID (Multitouch). */
    open fun touchDown(id: Int, x: Float, y: Float) {}
    open fun touchMove(id: Int, x: Float, y: Float) {}
    open fun touchUp(id: Int, x: Float, y: Float) {}

    /** 0..1 – wie schnell/schwer es gerade ist. Steuert Musiktempo und -schichten. */
    open fun intensity(): Float = 0f
}

/** Dienste des Hosts für das Spiel. */
interface GameHost {
    /** Spielfeldbreite (20:9). */
    val w: Float
    /** Spielfeldhöhe. */
    val h: Float
    /** Basiseinheit = kürzere Seite (Querformat: h, Hochformat: w). */
    val u: Float
    /**
     * Hörbare Taktposition der Musik in Schlägen seit Rundenstart (0 = erster Schlag, 1 = zweiter …),
     * bereits um die Audio-Latenz korrigiert. Für Rhythmusspiele: Ereignisse auf ganze/halbe Schläge legen
     * und Eingaben gegen diesen Wert prüfen. Das Tempo folgt intensity() (Song.bpm → bpmMax).
     */
    val beat: Float get() = time * 2f
    /** Sekunden seit Rundenstart. */
    val time: Float
    val rnd: Random
    var score: Int

    fun addScore(n: Int = 1)
    /** Runde beenden (Tod / Zeit abgelaufen). */
    fun gameOver()
    /** Soundeffekt aus MiniGame.sfx abspielen. */
    fun sfx(index: Int)
    /** Bildschirm wackeln lassen, amount 0..1. */
    fun shake(amount: Float)
    /** Partikel-Explosion in Spielfeldkoordinaten. */
    fun burst(x: Float, y: Float, color: Int, count: Int = 24)
    /** Aufsteigender Text, z. B. "+1". */
    fun popup(x: Float, y: Float, text: String, color: Int)
}

/**
 * @param id 0..29 (Tagesreihenfolge), [key] kurzer Bezeichner (a-z0-9_), [title] Anzeigename (Englisch, kurz),
 * [inspiredBy] Vorbild-Klassiker mit Jahr, [howToDe]/[howToEn] Steuerung in einem kurzen Satz.
 */
class GameInfo(
    val id: Int,
    val key: String,
    val title: String,
    val inspiredBy: String,
    val howToDe: String,
    val howToEn: String
)

/**
 * Optik für Menü, Punkteanzeige und Vorlesetest im Stil des Spiels.
 * @param bg Hintergrundfarbe, [panel] Farbe für Kästen, [text] Hauptschrift, [accent]/[accent2] Hervorhebungen,
 * [font] Schriftart (z. B. Typeface.create("serif", Typeface.BOLD)).
 */
class Theme(
    val bg: Int,
    val panel: Int,
    val text: Int,
    val accent: Int,
    val accent2: Int,
    val font: Typeface
)
