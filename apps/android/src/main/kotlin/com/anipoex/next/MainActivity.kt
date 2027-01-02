package com.anipoex.next

import android.Manifest
import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import com.anipoex.ui.AnipoexApp

class MainActivity : ComponentActivity() {
  private val app
    get() = application as App

  private val permission = registerForActivityResult(RequestPermission()) { app.notifications.answered() }
  private val askPermission = { permission.launch(Manifest.permission.POST_NOTIFICATIONS) }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    val signIn = SignIn(this, app.anipoex.session)
    app.notifications.permission = askPermission
    // Made again, it already opened it.
    if (savedInstanceState == null) open(intent)
    setContent { AnipoexApp(app.anipoex, openSignIn = signIn::open) }
  }

  override fun onStart() {
    super.onStart()
    app.work.inFront()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    open(intent)
  }

  private fun open(intent: Intent) {
    intent.link?.let(app.anipoex.notices::open)
  }

  override fun onDestroy() {
    // The next one can already be there.
    if (app.notifications.permission === askPermission) {
      app.notifications.permission = null
      app.notifications.answered()
    }
    super.onDestroy()
  }
}
