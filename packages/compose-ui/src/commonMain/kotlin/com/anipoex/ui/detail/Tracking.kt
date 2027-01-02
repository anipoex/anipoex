package com.anipoex.ui.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.Waiting
import com.anipoex.shared.trackers.Tracker
import com.anipoex.shared.trackers.TrackerLogos
import com.anipoex.shared.tracking.ScoreScale
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.library.WavyProgress
import com.anipoex.ui.trackers.Logos

/** Sums the entry up, or invites one. */
@Composable
internal fun Tracking(library: Library, tracker: Tracker, manga: MangaDetail, onEdit: () -> Unit) {
  val state by library.state.collectAsState()
  val site by tracker.state.collectAsState()
  val form = remember(manga.id, state.revision) { library.tracking(manga.id) }

  Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    if (form == null) Button(onEdit, Modifier.fillMaxWidth()) { Text("Add to list") }
    else Card(form, manga.total, state.scale, site.logos(manga.id, state.waiting), onEdit)
    state.waiting.find { it.manga == manga.id }?.let { WaitingNote(it, library) }
  }
}

@Composable
private fun Card(form: TrackingForm, total: Int?, scale: ScoreScale?, logos: TrackerLogos, onClick: () -> Unit) {
  val status = form.status?.label.orEmpty()
  val progress = if (total == null) "${form.progress}" else "${form.progress}/$total"
  val score = if (scale != null && form.score > 0) "Score ${scale.label(form.score)}" else null
  Surface(
    onClick,
    Modifier.fillMaxWidth().semantics {
      role = Role.Button
      contentDescription = listOfNotNull(status, progress, score, logos.label).joinToString()
    },
    shape = MaterialTheme.shapes.extraLarge,
    color = MaterialTheme.colorScheme.surfaceContainerHigh,
  ) {
    Column(Modifier.padding(GUTTER), Arrangement.spacedBy(12.dp)) {
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(status, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
        if (total == null) Logos(logos)
        Text(progress, style = MaterialTheme.typography.titleMedium)
      }
      total?.let {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
          Box(Modifier.weight(1f)) { WavyProgress((form.progress.toFloat() / it).coerceAtMost(1f)) }
          Logos(logos)
        }
      }
      if (score != null)
        Text(score, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
    }
  }
}

/** A change AniList doesn't have yet. */
@Composable
private fun WaitingNote(waiting: Waiting, library: Library) {
  Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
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
