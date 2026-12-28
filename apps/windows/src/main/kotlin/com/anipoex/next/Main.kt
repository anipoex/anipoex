package com.anipoex.next

import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState
import com.anipoex.shared.APP_NAME
import com.anipoex.ui.AnipoexApp
import java.awt.Dimension

fun main() = application {
  val state = rememberWindowState(size = DpSize(1180.dp, 760.dp))
  Window(onCloseRequest = ::exitApplication, state = state, title = APP_NAME) {
    window.minimumSize = Dimension(360, 480)
    AnipoexApp()
  }
}
