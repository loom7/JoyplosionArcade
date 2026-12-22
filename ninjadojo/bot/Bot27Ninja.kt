package de.loom.shaperunner.play.bots
import de.loom.shaperunner.arcade.MiniGame
import de.loom.shaperunner.play.Bot
import de.loom.shaperunner.play.Io
import kotlin.math.atan2
import kotlin.math.sqrt
class Bot27Ninja : Bot {
    private var want = true
    private var pendingT = -1f
    private var pendingV = true
    private var cur = true // Spiel startet mit autoHold
    private var started = false
    override fun step(g: MiniGame, t: Float, io: Io) {
        if (io.bool("dead")) return
        val u = io.h
        val px = io.fl("px"); val py = io.fl("py"); val vx = io.fl("vx"); val vy = io.fl("vy")
        val att = io.int("attached")
        val hx = io.f("hookX") as FloatArray; val hy = io.f("hookY") as FloatArray
        val sp = sqrt(vx * vx + vy * vy)
        if (!started) { io.down(0.5f, 0.5f); started = true; cur = true }
        if (att >= 0) {
            val a = atan2(-vy, vx)
            val rel = vx > 0f && vy < 0f && px > hx[att] && (a > 0.62f || (sp < u * 0.9f && px > hx[att] + u * 0.1f))
            want = !rel
        } else {
            val tg = io.int("target")
            want = if (tg >= 0) {
                val dx = hx[tg] - px
                (dx > u * 0.05f && (vy > u * 0.25f || py > hy[tg] + u * 0.38f)) || py > io.h * 0.62f
            } else py > io.h * 0.5f
        }
        if (want != cur && pendingT < 0f) { pendingT = t + 0.10f + io.rnd.nextFloat() * 0.06f; pendingV = want }
        if (pendingT >= 0f && t >= pendingT) {
            pendingT = -1f
            if (pendingV != cur) {
                cur = pendingV
                if (cur) io.down(0.5f, 0.5f) else io.up(0.5f, 0.5f)
            }
        }
    }
}
