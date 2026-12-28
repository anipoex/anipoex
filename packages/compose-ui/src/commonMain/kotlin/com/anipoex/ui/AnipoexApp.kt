package com.anipoex.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.expressiveLightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import com.anipoex.shared.Anipoex
import com.anipoex.shared.extensions.Engine
import com.anipoex.shared.extensions.Extensions
import com.anipoex.ui.extensions.ExtensionsPage
import com.anipoex.ui.settings.SettingsPage
import com.anipoex.ui.shell.AdaptiveShell

@Composable
fun AnipoexApp(anipoex: Anipoex, openSignIn: () -> Unit, engine: Engine?) {
  val extensions = remember(engine) { engine?.let(::Extensions) }
  MaterialExpressiveTheme(if (isSystemInDarkTheme()) darkColorScheme() else expressiveLightColorScheme()) {
    Surface(Modifier.fillMaxSize()) {
      AdaptiveShell(
        extensions = { extensions?.let { ExtensionsPage(it) } },
        settings = { SettingsPage(anipoex.session, openSignIn) },
      )
    }
  }
}
