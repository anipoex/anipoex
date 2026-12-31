package com.anipoex.ui.detail

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.detail.HiddenSequels
import com.anipoex.shared.detail.SequelCard
import com.anipoex.shared.detail.SequelRow
import com.anipoex.ui.library.Cover
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.close
import com.anipoex.ui.shell.Action

/** What the user's sources go on into after the last chapter. */
@Composable
internal fun SequelCard(
  card: SequelCard,
  onOpen: (Int) -> Unit,
  onAdd: (SequelRow) -> Unit,
  onHide: (SequelRow) -> Unit,
) {
  val target = card.target
  val large = card.rows.size == 1 && target != null
  Column(
    Modifier.fillMaxWidth()
      .clip(MaterialTheme.shapes.extraLarge)
      .background(MaterialTheme.colorScheme.surfaceContainerHigh)
      .padding(8.dp, 4.dp, 8.dp, 12.dp),
    Arrangement.spacedBy(4.dp),
  ) {
    Row(Modifier.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
      Text(
        card.heading,
        Modifier.weight(1f).padding(start = 8.dp).semantics { heading() },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.titleSmall,
      )
      if (target != null) Action(Res.drawable.close, "Hide ${target.title}") { onHide(target) }
    }
    card.rows.forEach { row ->
      Row(
        Modifier.fillMaxWidth()
          .clip(MaterialTheme.shapes.medium)
          .clickable(role = Role.Button) { onOpen(row.id) }
          .semantics { contentDescription = row.spoken }
          .padding(8.dp, 4.dp),
        Arrangement.spacedBy(12.dp),
        Alignment.CenterVertically,
      ) {
        val cover = if (large) Modifier.size(56.dp, 84.dp) else Modifier.size(32.dp, 48.dp)
        Cover(row.cover, null, cover.clip(MaterialTheme.shapes.small))
        Column(Modifier.weight(1f).clearAndSetSemantics {}) {
          Text(row.title, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleSmall)
          Text(
            row.line,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis,
            style = MaterialTheme.typography.bodySmall,
          )
        }
      }
    }
    if (target != null)
      FilledTonalButton(
        { onAdd(target) },
        Modifier.padding(start = 8.dp).semantics { contentDescription = "Add ${target.title} to Planning" },
      ) {
        Text("Add to Planning")
      }
  }
}

@Composable
internal fun HiddenSequels(hidden: HiddenSequels, onShow: () -> Unit) {
  Row(verticalAlignment = Alignment.CenterVertically) {
    Column(Modifier.weight(1f).clearAndSetSemantics { contentDescription = hidden.spoken }) {
      Text("Hidden: ${hidden.text}", style = MaterialTheme.typography.bodyMedium)
      hidden.titles?.let {
        Text(
          it,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          maxLines = 2,
          overflow = TextOverflow.Ellipsis,
          style = MaterialTheme.typography.bodySmall,
        )
      }
    }
    TextButton(onShow, Modifier.semantics { contentDescription = hidden.show }) { Text("Show") }
  }
}
