package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.anipoex.shared.randomFace

/** What a page says when it has nothing to show, in its middle. */
@Composable
internal fun Message(
  title: String,
  text: String,
  vararg actions: Pair<String, () -> Unit>,
  modifier: Modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()),
) {
  val face = remember { randomFace() }
  val muted = MaterialTheme.colorScheme.onSurfaceVariant
  Column(
    modifier.padding(16.dp),
    Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
    Alignment.CenterHorizontally,
  ) {
    Text(
      face,
      Modifier.clearAndSetSemantics {},
      color = muted,
      maxLines = 1,
      softWrap = false,
      style = MaterialTheme.typography.displayMedium,
    )
    Text(title, color = muted, textAlign = TextAlign.Center, style = MaterialTheme.typography.titleMedium)
    Text(
      text,
      Modifier.semantics { liveRegion = LiveRegionMode.Polite },
      color = muted,
      textAlign = TextAlign.Center,
      style = MaterialTheme.typography.bodySmall,
    )
    actions.forEachIndexed { index, (label, onClick) ->
      if (index == 0) FilledTonalButton(onClick) { Text(label) } else TextButton(onClick) { Text(label) }
    }
  }
}
