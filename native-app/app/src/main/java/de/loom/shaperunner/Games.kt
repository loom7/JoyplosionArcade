package de.loom.shaperunner

import de.loom.shaperunner.arcade.MiniGame
import de.loom.shaperunner.games.*
import java.time.LocalDate

/** Alle 30 Minispiele in Tagesreihenfolge (Index = GameInfo.id). */
object Games {
    val factories: Array<() -> MiniGame> = arrayOf(
        { ShapeRunnerGame() }, { FlowerPower() }, { EarthLike() }, { HappyFuture() }, { DarkRomance() },
        { SpiritBreeze() }, { ElephantDay() }, { NoirIceCream() }, { SpaceRun() }, { PlanetHop() },
        { BlackHole() }, { MonsterTrucks() }, { LaserLabyrinth() }, { CakeWorld() }, { HitTheBalloon() },
        { JellySkyscraper() }, { RubberBallz() }, { DinoBalls() }, { ShakeTheBear() }, { EndlessSpirals() },
        { PixelOcean() }, { HauntedDisco() }, { CowsCantSwim() }, { RobotFactory() }, { PizzaRush() },
        { VolcanoJump() }, { PirateCannons() }, { SkyFlip() }, { ArcticPenguins() }, { BubbleGarden() }
    )
    val COUNT get() = factories.size

    /** Spiel des Tages – für alle Spieler gleich (lokales Datum). */
    fun todayIndex(): Int = Math.floorMod(LocalDate.now().toEpochDay(), COUNT.toLong()).toInt()
}
