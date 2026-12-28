package com.anipoex.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.expressiveLightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.anipoex.ui.shell.AdaptiveShell

@Composable
fun AnipoexApp() {
  MaterialExpressiveTheme(if (isSystemInDarkTheme()) darkColorScheme() else expressiveLightColorScheme()) {
    Surface(Modifier.fillMaxSize()) { AdaptiveShell() }
  }
}
