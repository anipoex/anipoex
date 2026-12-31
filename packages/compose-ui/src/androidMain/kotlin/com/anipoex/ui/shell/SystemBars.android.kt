package com.anipoex.ui.shell

import androidx.activity.compose.LocalActivity
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

@Composable
internal actual fun SystemBars(dark: Boolean) {
  val window = LocalActivity.current?.window ?: return
  val view = LocalView.current
  // The system sets them again as it turns dark or light.
  LaunchedEffect(dark, LocalConfiguration.current.uiMode) {
    WindowCompat.getInsetsController(window, view).run {
      isAppearanceLightStatusBars = !dark
      isAppearanceLightNavigationBars = !dark
    }
  }
}
