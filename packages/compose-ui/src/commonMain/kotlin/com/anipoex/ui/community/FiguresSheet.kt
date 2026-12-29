package com.anipoex.ui.community

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.Band
import com.anipoex.shared.community.Community
import com.anipoex.shared.community.Figure
import com.anipoex.shared.community.FigureKind
import com.anipoex.shared.community.Share
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.favorite
import com.anipoex.ui.resources.group
import com.anipoex.ui.resources.star
import com.anipoex.ui.resources.trending_up
import com.anipoex.ui.resources.trophy
import com.anipoex.ui.shell.AdaptiveSheet
import org.jetbrains.compose.resources.painterResource

private val FigureKind.icon
  get() =
    when (this) {
      FigureKind.Score -> Res.drawable.star
      FigureKind.Members -> Res.drawable.group
      FigureKind.TopRated -> Res.drawable.trophy
      FigureKind.MostPopular -> Res.drawable.trending_up
      FigureKind.Favourites -> Res.drawable.favorite
    }

internal val Band.color
  @Composable
  get() =
    when (this) {
      Band.Good -> MaterialTheme.colorScheme.primary
      Band.Fair -> MaterialTheme.colorScheme.tertiary
      Band.Poor -> MaterialTheme.colorScheme.error
    }

/** Tertiary and error are the same pink in the dark. */
private val ListStatus.color
  @Composable
  get() =
    when (this) {
      ListStatus.Completed -> MaterialTheme.colorScheme.inversePrimary
      ListStatus.Planning -> MaterialTheme.colorScheme.tertiary
      ListStatus.Paused -> MaterialTheme.colorScheme.outline
      ListStatus.Dropped -> MaterialTheme.colorScheme.outlineVariant
      ListStatus.Reading,
      ListStatus.Rereading -> MaterialTheme.colorScheme.primary
    }

/** What AniList's readers make of a manga. */
@Composable
internal fun FiguresSheet(community: Community, onDismiss: () -> Unit) {
  AdaptiveSheet(onDismiss) {
    SheetTitle("Community")
    Column(
      Modifier.verticalScroll(rememberScrollState()).padding(start = GUTTER, end = GUTTER, bottom = 24.dp),
      Arrangement.spacedBy(20.dp),
    ) {
      community.figures.forEach { Figure(it) }
      if (community.shares.isNotEmpty()) Shares(community)
    }
  }
}

@Composable
private fun Figure(figure: Figure) {
  val colors = MaterialTheme.colorScheme
  Row(
    Modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = figure.spoken },
    Arrangement.spacedBy(GUTTER),
    Alignment.CenterVertically,
  ) {
    Icon(painterResource(figure.kind.icon), null, tint = figure.band?.color ?: colors.onSurfaceVariant)
    Column(Modifier.weight(1f)) {
      Text(figure.label, style = MaterialTheme.typography.titleSmall)
      Text(figure.note, color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodySmall)
    }
    Text(figure.value, color = figure.band?.color ?: colors.onSurface, style = MaterialTheme.typography.titleLarge)
  }
}

@Composable
private fun Shares(community: Community) {
  Column(
    Modifier.clearAndSetSemantics { contentDescription = "Readers: ${community.sharesSpoken}" },
    Arrangement.spacedBy(12.dp),
  ) {
    Row(Modifier.fillMaxWidth().height(12.dp).clip(CircleShape), Arrangement.spacedBy(2.dp)) {
      community.shares.forEach {
        Box(Modifier.weight(it.part.toFloat()).fillMaxHeight().background(it.status.color))
      }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
      community.shares.forEach { Legend(it) }
    }
  }
}

@Composable
private fun Legend(share: Share) {
  Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
    Box(Modifier.size(8.dp).background(share.status.color, CircleShape))
    Text(
      "${share.status.label} ${share.percent}",
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodySmall,
    )
  }
}
