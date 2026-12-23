package de.loom.shaperunner

import android.app.Activity
import android.app.AlertDialog
import android.text.InputFilter
import android.widget.EditText
import android.widget.FrameLayout
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager

class MainActivity : Activity() {

    private lateinit var gameView: GameView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        // Auch den Bereich neben Kamera-Aussparungen nutzen, damit das Spielfeld exakt in der Bildschirmmitte liegt
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.attributes = window.attributes.apply {
                layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
            }
        }
        gameView = GameView(this)
        setContentView(gameView)
        hideSystemBars()
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        gameView.onActivityResume()
    }

    override fun onPause() {
        gameView.onActivityPause()
        super.onPause()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (!gameView.onBack()) super.onBackPressed()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    /** Dialog zur Eingabe des Spielernamens für die Online-Rangliste. */
    fun askName(current: String, onDone: (String) -> Unit) {
        if (isFinishing) return
        val input = EditText(this).apply {
            setText(current)
            setSingleLine()
            hint = "Dein Name"
            filters = arrayOf(InputFilter.LengthFilter(16))
            setSelection(text.length)
        }
        val pad = (20 * resources.displayMetrics.density).toInt()
        val box = FrameLayout(this).apply { setPadding(pad, pad / 2, pad, 0); addView(input) }
        AlertDialog.Builder(this)
            .setTitle("Spielername für die Online-Rangliste")
            .setMessage("Buchstaben, Zahlen, Leerzeichen, . _ - (max. 16 Zeichen)")
            .setView(box)
            .setPositiveButton("OK") { _, _ ->
                val n = OnlineScores.sanitize(input.text.toString())
                if (n.isNotEmpty()) onDone(n)
                hideSystemBars()
            }
            .setNegativeButton("Abbrechen") { _, _ -> hideSystemBars() }
            .setOnCancelListener { hideSystemBars() }
            .show()
    }

    /** Hochkant-Spiele: Bildschirm drehen. */
    fun setPortrait(portrait: Boolean) {
        requestedOrientation = if (portrait) android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT
        else android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
    }

    /** Mikrofon-Berechtigung für den Vorlesetest anfragen. */
    fun requestMic() {
        requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), 42)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 42) {
            gameView.onMicPermission(grantResults.isNotEmpty() && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED)
            hideSystemBars()
        }
    }

    @Suppress("DEPRECATION")
    private fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false)
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
        }
    }
}
