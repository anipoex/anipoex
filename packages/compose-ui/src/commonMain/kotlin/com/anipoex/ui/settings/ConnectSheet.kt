package com.anipoex.ui.settings

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.anipoex.shared.sync.Connecting
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.close
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.open

/** The code to type on GitHub; it closes by itself once that is done. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun ConnectSheet(connecting: Connecting, onRetry: () -> Unit, onDismiss: () -> Unit) {
  val links = LocalUriHandler.current
  @Suppress("DEPRECATION") val clipboard = LocalClipboardManager.current
  val code = connecting.code
  val problem = connecting.problem
  AdaptiveSheet(onDismiss) { close ->
    SheetTitle("Connect GitHub") { Action(Res.drawable.close, "Close", close) }
    Column(
      Modifier.fillMaxWidth().padding(start = GUTTER, end = GUTTER, bottom = GUTTER),
      verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
      Text(
        "Enter this code on GitHub. It connects here by itself.",
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
      )
      SelectionContainer(
        Modifier.fillMaxWidth()
          .clip(MaterialTheme.shapes.large)
          .background(MaterialTheme.colorScheme.primaryContainer)
          .padding(16.dp)
      ) {
        Text(
          code ?: "····-····",
          Modifier.fillMaxWidth().semantics { if (code == null) contentDescription = "Loading code" },
          color = MaterialTheme.colorScheme.onPrimaryContainer,
          textAlign = TextAlign.Center,
          style = MaterialTheme.typography.headlineMedium,
        )
      }
      if (problem == null)
        Button(
          {
            code?.let { clipboard.setText(AnnotatedString(it)) }
            connecting.address?.let(links::open)
          },
          Modifier.fillMaxWidth(),
          enabled = code != null,
        ) {
          Text("Copy code and open GitHub")
        }
      else Button(onRetry, Modifier.fillMaxWidth()) { Text("Try again") }
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        if (problem == null) LoadingIndicator(Modifier.size(24.dp))
        Text(
          problem ?: "Waiting for GitHub…",
          Modifier.semantics { liveRegion = LiveRegionMode.Polite },
          color =
            if (problem == null) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.error,
          style = MaterialTheme.typography.bodyMedium,
        )
      }
    }
  }
}
