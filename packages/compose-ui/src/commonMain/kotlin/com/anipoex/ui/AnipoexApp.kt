package com.anipoex.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialExpressiveTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.expressiveLightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.anipoex.shared.Anipoex
import com.anipoex.shared.extensions.Engine
import com.anipoex.shared.extensions.Extensions
import com.anipoex.ui.extensions.ExtensionsPage
import com.anipoex.ui.library.ForgetPages
import com.anipoex.ui.library.LibraryModel
import com.anipoex.ui.library.LibraryPane
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.maple_mono_bold
import com.anipoex.ui.resources.maple_mono_medium
import com.anipoex.ui.resources.maple_mono_regular
import com.anipoex.ui.resources.maple_mono_semibold
import com.anipoex.ui.settings.SettingsPage
import com.anipoex.ui.shell.AdaptiveShell
import com.anipoex.ui.shell.DetailPane
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.emptyFlow
import org.jetbrains.compose.resources.Font

/** What a desktop's keyboard asks for, wherever the focus is. */
enum class Shortcut {
  Find,
  Refresh,
}

@Composable
fun AnipoexApp(
  anipoex: Anipoex,
  openSignIn: () -> Unit,
  engine: Engine?,
  shortcuts: Flow<Shortcut> = emptyFlow(),
) {
  val extensions = remember(engine) { engine?.let(::Extensions) }
  val library = remember(anipoex) { LibraryModel(anipoex.library, anipoex.listOptions, shortcuts, openSignIn) }
  ForgetPages(library)
  LifecycleResumeEffect(anipoex) {
    anipoex.library.opened()
    onPauseOrDispose {}
  }
  MaterialExpressiveTheme(
    if (isSystemInDarkTheme()) darkColorScheme() else expressiveLightColorScheme(),
    typography = Typography(mapleMono()),
  ) {
    Surface(Modifier.fillMaxSize()) {
      AdaptiveShell(
        anipoex.panes,
        library = { panes, onChange ->
          val session by anipoex.session.state.collectAsState()
          LibraryPane(library, session, panes, onChange)
        },
        detail = { panes, manga, onChange ->
          // Every answer can rename or drop the open manga.
          val state by anipoex.library.state.collectAsState()
          DetailPane(panes, remember(manga, state.revision) { manga?.let(anipoex.library::find) }, onChange)
        },
        extensions = { extensions?.let { ExtensionsPage(it) } },
        settings = { SettingsPage(anipoex.session, openSignIn) },
      )
    }
  }
}

@Composable
private fun mapleMono() =
  FontFamily(
    Font(Res.font.maple_mono_regular, FontWeight.Normal),
    Font(Res.font.maple_mono_medium, FontWeight.Medium),
    Font(Res.font.maple_mono_semibold, FontWeight.SemiBold),
    Font(Res.font.maple_mono_bold, FontWeight.Bold),
  )
