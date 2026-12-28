package com.anipoex.next

import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState
import com.anipoex.shared.APP_NAME
import com.anipoex.shared.Anipoex
import com.anipoex.shared.Env
import com.anipoex.shared.session.Session
import com.anipoex.ui.AnipoexApp
import java.awt.Desktop
import java.awt.Dimension
import java.io.File
import java.io.IOException
import java.net.BindException
import java.net.URI
import javax.swing.SwingUtilities

fun main() {
  val anipoex = Anipoex(tokenStore(), SavedFile(File(appData, "options.properties")), Env.ANILIST_CLIENT_ID_WEB, appData.path)
  val signIn = LoopbackSignIn()
  val engine = extensionEngine()

  application {
    val state = rememberWindowState(size = DpSize(1180.dp, 760.dp))
    Window(onCloseRequest = ::exitApplication, state = state, title = APP_NAME) {
      window.minimumSize = Dimension(360, 480)
      AnipoexApp(anipoex, openSignIn = { signIn.start(anipoex.session) }, engine = engine)
    }
  }
}

private fun LoopbackSignIn.start(session: Session) {
  try {
    listen { redirect -> SwingUtilities.invokeLater { session.answer(redirect) } }
    Desktop.getDesktop().browse(URI(session.signInUrl))
  } catch (_: BindException) {
    session.fail("Another program is using port 8081. Close it and try again.")
  } catch (_: IOException) {
    close()
    session.fail("Couldn't open your browser.")
  }
}
