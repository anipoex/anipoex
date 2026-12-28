package com.anipoex.next

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.anipoex.ui.AnipoexApp

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    val app = application as App
    val signIn = SignIn(this, app.anipoex.session)
    setContent { AnipoexApp(app.anipoex, openSignIn = signIn::open, engine = app.engine) }
  }
}
