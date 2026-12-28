package com.anipoex.ui.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.Waiting
import com.anipoex.shared.tracking.ScoreScale
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.ui.library.GUTTER

/** Sums the entry up, or invites one; the sheet edits it. */
@Composable
internal fun Tracking(library: Library, details: Details, manga: MangaDetail) {
  val state by library.state.collectAsState()
  val form = remember(manga.id, state.revision) { library.tracking(manga.id) }
  var editing by rememberSaveable { mutableStateOf(false) }

  Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    if (form == null) Button({ editing = true }, Modifier.fillMaxWidth()) { Text("Add to list") }
    else Card(form, manga.total, state.scale) { editing = true }
    state.waiting.find { it.manga == manga.id }?.let { WaitingNote(it, library) }
  }
  if (editing) TrackingSheet(library, details, manga, form, state) { editing = false }
}

@Composable
private fun Card(form: TrackingForm, total: Int?, scale: ScoreScale?, onClick: () -> Unit) {
  Surface(
    onClick,
    Modifier.fillMaxWidth().semantics { role = Role.Button },
    shape = MaterialTheme.shapes.extraLarge,
    color = MaterialTheme.colorScheme.surfaceContainerHigh,
  ) {
    Column(Modifier.padding(GUTTER), Arrangement.spacedBy(12.dp)) {
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(form.status?.label.orEmpty(), Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        Text(if (total == null) "${form.progress}" else "${form.progress}/$total", style = MaterialTheme.typography.titleMedium)
      }
      total?.let {
        LinearWavyProgressIndicator(
          { (form.progress.toFloat() / it).coerceAtMost(1f) },
          Modifier.fillMaxWidth(),
          trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
          waveSpeed = 0.dp,
        )
      }
      if (scale != null && form.score > 0)
        Text(
          "Score ${scale.label(form.score)}",
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          style = MaterialTheme.typography.bodyMedium,
        )
    }
  }
}

/** A change AniList doesn't have yet, here and in Settings. */
@Composable
internal fun WaitingNote(waiting: Waiting, library: Library, modifier: Modifier = Modifier) {
  Row(modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    Text(
      if (waiting.refused) "AniList didn't accept this change" else "Waiting to reach AniList",
      Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
      color = if (waiting.refused) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodyMedium,
    )
    if (waiting.refused) {
      TextButton({ library.discard(waiting.manga) }) { Text("Discard") }
      TextButton({ library.retry(waiting.manga) }) { Text("Retry") }
    }
  }
}
