package com.anipoex.next

import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.isCtrlPressed
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.type
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Window
import androidx.compose.ui.window.application
import androidx.compose.ui.window.rememberWindowState
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.anipoex.shared.APP_NAME
import com.anipoex.shared.Anipoex
import com.anipoex.shared.Env
import com.anipoex.shared.session.Session
import com.anipoex.shared.sync.DeviceKind
import com.anipoex.shared.sync.PathFolders
import com.anipoex.ui.AnipoexApp
import com.anipoex.ui.Shortcut
import java.awt.Desktop
import java.awt.Dimension
import java.awt.Taskbar
import java.io.File
import java.io.IOException
import java.net.BindException
import java.net.URI
import java.security.Security
import javax.swing.SwingUtilities
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

fun main() {
  // Java keeps an address for 30 seconds: without a connection it would look like there is one.
  Security.setProperty("networkaddress.cache.ttl", "0")
  val saved = SavedFile(File(appData, "options.properties"))
  val pressed = MutableSharedFlow<String>(extraBufferCapacity = 1)
  val tray = TrayNotices(pressed::tryEmit)
  val anipoex =
    Anipoex(
      tokenStore("session"),
      tokenStore("github"),
      tokenStore("mangaupdates"),
      saved,
      Env.ANILIST_CLIENT_ID_WEB,
      appData.path,
      extensionEngine(),
      PathFolders,
      "Windows PC",
      DeviceKind.Computer,
      // Only the packaged app has one.
      System.getProperty("jpackage.app-version") ?: "dev",
      tray,
    )
  val signIn = LoopbackSignIn()
  val shortcuts = MutableSharedFlow<Shortcut>(extraBufferCapacity = 1)

  application {
    val state = rememberWindowState(size = DpSize(1180.dp, 760.dp))
    val scope = rememberCoroutineScope()
    var open by remember { mutableStateOf(true) }
    Window(
      onCloseRequest = {
        open = false
        // First, so that what it keeps is sent too.
        anipoex.reader.left()
        scope.launch {
          withTimeoutOrNull(5.seconds) { anipoex.sync.left().join() }
          exitApplication()
        }
      },
      state = state,
      visible = open,
      title = APP_NAME,
      onPreviewKeyEvent = { event -> event.shortcut?.let(shortcuts::tryEmit) ?: false },
    ) {
      window.minimumSize = Dimension(360, 480)
      LaunchedEffect(Unit) {
        pressed.collect {
          state.isMinimized = false
          window.toFront()
          anipoex.notices.open(it)
        }
      }
      LaunchedEffect(Unit) {
        anipoex.ongoing.state.map { now -> now.firstNotNullOfOrNull { it.whole } }.distinctUntilChanged()
          .collect(window::showInTaskbar)
      }
      LifecycleResumeEffect(Unit) {
        tray.gone()
        onPauseOrDispose {}
      }
      AnipoexApp(anipoex, openSignIn = { signIn.start(anipoex.session) }, shortcuts = shortcuts)
    }
  }
}

/** A bar on the app's icon; null takes it away. */
private fun java.awt.Window.showInTaskbar(progress: Double?) {
  if (!Taskbar.isTaskbarSupported()) return
  val taskbar = Taskbar.getTaskbar()
  if (!taskbar.isSupported(Taskbar.Feature.PROGRESS_STATE_WINDOW)) return
  taskbar.setWindowProgressState(this, if (progress == null) Taskbar.State.OFF else Taskbar.State.NORMAL)
  if (progress != null) taskbar.setWindowProgressValue(this, (progress * 100).toInt())
}

private val KeyEvent.shortcut
  get() =
    when {
      type != KeyEventType.KeyDown -> null
      key == Key.F && isCtrlPressed -> Shortcut.Find
      key == Key.F5 -> Shortcut.Refresh
      else -> null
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
