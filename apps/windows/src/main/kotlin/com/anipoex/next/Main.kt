package com.anipoex.next

import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import com.anipoex.shared.APP_NAME
import com.anipoex.ui.AnipoexApp

fun main() = application {
  Window(onCloseRequest = ::exitApplication, title = APP_NAME) { AnipoexApp() }
}
