package com.anipoex.ui.detail

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.anipoex.shared.sources.OffsetForm
import com.anipoex.shared.sources.Sources
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.shell.AdaptiveSheet

/** How many chapters [source] counts before this season's: nothing changes until OK. */
@Composable
internal fun OffsetSheet(sources: Sources, source: String, onDismiss: () -> Unit) {
  val form by
    produceState<OffsetForm?>(null, source) {
      value = sources.offset(source)
      if (value == null) onDismiss()
    }
  // Without its height, a bottom sheet would open empty.
  val loaded = form ?: return
  AdaptiveSheet(onDismiss) { close ->
    OffsetField(loaded, close) {
      sources.keepOffset(source, it)
      close()
    }
  }
}

@Composable
private fun ColumnScope.OffsetField(form: OffsetForm, onCancel: () -> Unit, onSave: (Int?) -> Unit) {
  var typed by remember { mutableStateOf<Int?>(form.value) }
  var custom by remember { mutableStateOf(form.own != null) }
  val value = typed
  val ready = value != null && form.isChanged(value, custom)
  Field(form.title, ready, onCancel, { onSave(value.takeIf { custom }) }, subtitle = form.source.name) {
    Column(Modifier.fillMaxWidth().padding(horizontal = GUTTER), horizontalAlignment = Alignment.CenterHorizontally) {
      ChapterCount(typed, form.label, form.label) {
        typed = it
        if (it != null) custom = form.isCustom(it)
      }
      if (value != null)
        Text(
          form.note(value, custom),
          Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
          style = MaterialTheme.typography.bodyMedium,
        )
      if (custom)
        TextButton({
          typed = form.automatic
          custom = false
        }) {
          Text(form.automaticLabel)
        }
    }
  }
}
