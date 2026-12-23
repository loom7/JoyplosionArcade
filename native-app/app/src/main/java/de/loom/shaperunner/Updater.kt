package de.loom.shaperunner

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.os.Build
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

/**
 * Selbst-Update aus dem Zweig "updates" von github.com/loom7/JoyplosionArcade.
 * version.txt = neueste Versionsnummer (versionCode), Dateien: ShapeArcade-<variante>.apk (standard, deutsch, english).
 * Ablauf beim Start: neueste Version abfragen → APK laden → über den PackageInstaller installieren.
 * Android verlangt beim ersten Mal eine Bestätigung; ab Android 12 können Folge-Updates ohne Nachfrage laufen.
 */
object Updater {
    private const val REPO = "loom7/JoyplosionArcade"
    private const val BASE = "https://raw.githubusercontent.com/$REPO/updates"

    enum class State { IDLE, CHECKING, UP_TO_DATE, OFFLINE, DOWNLOADING, INSTALLING, NEEDS_CONFIRM, FAILED }

    @Volatile var state = State.IDLE; private set
    @Volatile var progress = 0f; private set
    @Volatile var message = ""; private set
    @Volatile var newVersion = 0; private set
    private var lastCheck = 0L
    private val io = Executors.newSingleThreadExecutor()
    @Volatile private var confirmIntent: Intent? = null

    /** Gesperrt, solange die Version nicht erfolgreich geprüft und aktuell ist (auch ohne Internet). */
    val blocking get() = state != State.UP_TO_DATE

    fun check(ctx: Context, force: Boolean = false) {
        val now = System.currentTimeMillis()
        if (state == State.CHECKING || state == State.DOWNLOADING || state == State.INSTALLING) return
        if (!force && state != State.IDLE && state != State.OFFLINE && now - lastCheck < 10 * 60_000L) return
        lastCheck = now
        val app = ctx.applicationContext
        state = State.CHECKING
        io.execute { run(app) }
    }

    /** Vom Update-Bildschirm: Bestätigungsdialog erneut öffnen bzw. neu versuchen. */
    fun retry(ctx: Context) {
        val ci = confirmIntent
        if (state == State.NEEDS_CONFIRM && ci != null) {
            try { ctx.startActivity(Intent(ci).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { check(ctx, true) }
        } else check(ctx, true)
    }

    private fun open(url: String): HttpURLConnection {
        val c = URL(url).openConnection() as HttpURLConnection
        c.connectTimeout = 8000; c.readTimeout = 15000
        c.instanceFollowRedirects = true
        c.setRequestProperty("User-Agent", "ShapeArcade-Updater")
        return c
    }

    private fun run(ctx: Context) {
        val apkUrl: String
        try {
            // Zweig "updates": version.txt enthält die neueste Versionsnummer, daneben liegen die APKs.
            val c = open("$BASE/version.txt")
            c.useCaches = false
            if (c.responseCode != 200) { c.disconnect(); state = State.OFFLINE; return }
            val txt = c.inputStream.bufferedReader().use { it.readText() }
            val remote = txt.trim().lineSequence().firstOrNull()?.trim()?.toIntOrNull()
            if (remote == null) { state = State.OFFLINE; return }
            if (remote <= BuildConfig.VERSION_CODE) { state = State.UP_TO_DATE; return }
            apkUrl = "$BASE/ShapeArcade-${BuildConfig.FLAVOR}.apk"
            newVersion = remote
        } catch (e: Exception) { state = State.OFFLINE; return }

        // Laden
        val file = File(ctx.cacheDir, "update.apk")
        try {
            state = State.DOWNLOADING; progress = 0f
            val c = open(apkUrl)
            if (c.responseCode != 200) throw IllegalStateException("HTTP " + c.responseCode)
            val total = c.contentLengthLong
            c.inputStream.use { inp -> file.outputStream().use { out ->
                val buf = ByteArray(64 * 1024); var done = 0L
                while (true) {
                    val n = inp.read(buf); if (n < 0) break
                    out.write(buf, 0, n); done += n
                    if (total > 0) progress = done.toFloat() / total
                }
            } }
            if (file.length() < 100_000L) throw IllegalStateException("Datei unvollständig")
        } catch (e: Exception) { state = State.FAILED; message = "Download fehlgeschlagen"; return }

        // Installieren
        try {
            state = State.INSTALLING
            val pi = ctx.packageManager.packageInstaller
            val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
            params.setAppPackageName(ctx.packageName)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
            }
            val id = pi.createSession(params)
            pi.openSession(id).use { s ->
                s.openWrite("update", 0, file.length()).use { out ->
                    file.inputStream().use { it.copyTo(out) }
                    s.fsync(out)
                }
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) PendingIntent.FLAG_MUTABLE else 0)
                val cb = PendingIntent.getBroadcast(ctx, id, Intent(ctx, UpdateReceiver::class.java), flags)
                s.commit(cb.intentSender)
            }
        } catch (e: Exception) { state = State.FAILED; message = "Installation konnte nicht starten" }
    }

    internal fun onInstallStatus(ctx: Context, intent: Intent) {
        when (intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)) {
            PackageInstaller.STATUS_PENDING_USER_ACTION -> {
                @Suppress("DEPRECATION")
                val ci = intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)
                confirmIntent = ci
                state = State.NEEDS_CONFIRM
                if (ci != null) try { ctx.startActivity(Intent(ci).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) } catch (_: Exception) { }
            }
            PackageInstaller.STATUS_SUCCESS -> state = State.UP_TO_DATE   // App wird ohnehin neu gestartet
            else -> {
                state = State.FAILED
                message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "Installation abgebrochen"
            }
        }
    }
}

class UpdateReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) = Updater.onInstallStatus(context, intent)
}
