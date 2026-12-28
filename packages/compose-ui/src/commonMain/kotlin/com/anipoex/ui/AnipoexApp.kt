package com.anipoex.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.expressiveLightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import com.anipoex.shared.APP_NAME

@Composable
fun AnipoexApp() {
  MaterialExpressiveTheme(if (isSystemInDarkTheme()) darkColorScheme() else expressiveLightColorScheme()) {
    Surface(Modifier.fillMaxSize()) {
      Box(contentAlignment = Alignment.Center) {
        Text(APP_NAME, style = MaterialTheme.typography.headlineMediumEmphasized)
      }
    }
  }
}
