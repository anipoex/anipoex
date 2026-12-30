package com.anipoex.ui.shell

import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier

/** The app's messages, shown over the page or, while one covers it, in a sheet. */
internal class Messages {
  val snackbars = SnackbarHostState()
  var inSheet by mutableStateOf(false)
    private set

  @Composable
  fun Sheet(modifier: Modifier) {
    DisposableEffect(this) {
      inSheet = true
      onDispose { inSheet = false }
    }
    SnackbarHost(snackbars, modifier)
  }
}
