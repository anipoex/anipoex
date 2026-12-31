package com.anipoex.ui.stats

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.anipoex.shared.sources.Tone
import com.anipoex.shared.stats.GenreShare
import com.anipoex.shared.stats.Period
import com.anipoex.shared.stats.PeriodStats
import com.anipoex.shared.stats.RecentRow
import com.anipoex.shared.stats.Stats
import com.anipoex.shared.stats.StatsState
import com.anipoex.ui.detail.fill
import com.anipoex.ui.library.Cover
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.settings.PageFrame
import com.anipoex.ui.shell.Choices
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.open
import org.jetbrains.compose.resources.painterResource

/** How much is read, against the days before. */
@Composable
internal fun StatsPage(stats: Stats, onOpen: (manga: Int) -> Unit, onBack: () -> Unit) {
  val state by stats.state.collectAsState()
  LifecycleResumeEffect(stats) {
    stats.opened()
    onPauseOrDispose {}
  }
  PageFrame("Stats", onBack, GUTTER) { stats(state, stats, onOpen) }
}

/** Large letters or a very narrow window: one figure a row, and short names. */
@Composable
internal fun isCompact() =
  LocalDensity.current.run { fontScale >= 1.3f || LocalWindowInfo.current.containerSize.width.toDp() < 340.dp }

private fun LazyListScope.stats(state: StatsState, stats: Stats, onOpen: (manga: Int) -> Unit) {
  val figures = state.stats
  item("period") {
    Text(
      figures?.range.orEmpty(),
      Modifier.padding(4.dp, 0.dp, 4.dp, 8.dp),
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodyMedium,
    )
    Choices(Period.entries, state.period, { it.name }, onChange = stats::show)
  }
  state.notice?.let { item("notice") { Notice(it, stats::retry) } }
  if (figures == null) item("reading") { Missing(state.failed, "Couldn't load your reading", stats::retry) }
  else {
    item("figures") { Figures(figures.kpis, Modifier.padding(top = 16.dp)) }
    item("chapters") { Chapters(state.period, figures) }
  }
  item("genres") { Genres(state.genres, state.failed, stats::retry) }
  val recent = state.recent.orEmpty()
  if (recent.isNotEmpty() || state.listFailed) item("recent") {
    Text(
      "Recently updated",
      Modifier.padding(4.dp, 24.dp, 4.dp, 8.dp).semantics { heading() },
      style = MaterialTheme.typography.titleMedium,
    )
  }
  if (state.listFailed) item("list") { Missing(true, "Couldn't load your list", stats::retry) }
  itemsIndexed(recent, { _, it -> "manga-${it.manga}" }) { index, it -> Recent(it, index, recent.size) { onOpen(it.manga) } }
  state.page?.let { item("anilist") { FullStats(it) } }
}

@Composable
private fun Notice(text: String, onRetry: () -> Unit) =
  Row(Modifier.padding(start = 4.dp, top = 8.dp), verticalAlignment = Alignment.CenterVertically) {
    Text(
      text,
      Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodyMedium,
    )
    TextButton(onRetry) { Text("Try again") }
  }

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Missing(failed: Boolean, title: String, onRetry: () -> Unit) =
  Box(Modifier.fillMaxWidth().heightIn(min = 160.dp), Alignment.Center) {
    if (failed) Message(title, "Check your connection.", "Try again" to onRetry, modifier = Modifier)
    else LoadingIndicator()
  }

@Composable
internal fun StatsCard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) =
  Column(
    modifier.fillMaxWidth()
      .background(MaterialTheme.colorScheme.surfaceContainer, RoundedCornerShape(24.dp))
      .padding(16.dp),
    Arrangement.spacedBy(12.dp),
    content = content,
  )

/** [spoken] is the title with what [beside] says. */
@Composable
private fun CardHeader(title: String, spoken: String, beside: @Composable () -> Unit) =
  Row(verticalAlignment = Alignment.CenterVertically) {
    Text(
      title,
      Modifier.weight(1f).semantics {
        heading()
        contentDescription = spoken
      },
      maxLines = 1,
      overflow = TextOverflow.Ellipsis,
      style = MaterialTheme.typography.titleMedium,
    )
    Box(Modifier.clearAndSetSemantics {}) { beside() }
  }

@Composable
private fun Chapters(period: Period, stats: PeriodStats) {
  val compact = isCompact()
  val colors = MaterialTheme.colorScheme
  StatsCard(Modifier.padding(top = 16.dp)) {
    CardHeader("Chapters", stats.summary) {
      Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        listOf(
            colors.primary to if (compact) "Now" else period.now,
            colors.primary.copy(alpha = BEFORE) to if (compact) "Before" else period.before,
          )
          .forEach { (color, name) ->
            Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
              Box(Modifier.size(8.dp).background(color, CircleShape))
              Text(name, color = colors.onSurfaceVariant, softWrap = false, style = MaterialTheme.typography.labelSmall)
            }
          }
      }
    }
    ChaptersChart(stats, compact)
  }
}

@Composable
private fun Genres(genres: List<GenreShare>?, failed: Boolean, onRetry: () -> Unit) {
  val muted = MaterialTheme.colorScheme.onSurfaceVariant
  StatsCard(Modifier.padding(top = 16.dp)) {
    CardHeader("Top genres", "Top genres, all time") {
      Text(if (isCompact()) "All" else "All time", color = muted, style = MaterialTheme.typography.labelLarge)
    }
    if (genres == null) Missing(failed, "Couldn't load your genres", onRetry)
    else if (genres.isEmpty()) Text("No chapters read yet", color = muted)
    else genres.forEach { genre ->
      Column(
        Modifier.clearAndSetSemantics { contentDescription = genre.spoken },
        Arrangement.spacedBy(6.dp),
      ) {
        Row {
          Text(genre.name, Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
          Text(genre.chapters, color = muted, style = MaterialTheme.typography.labelLarge)
        }
        LinearProgressIndicator({ genre.part.toFloat() }, Modifier.fillMaxWidth(), drawStopIndicator = {})
        genre.share?.let { Text(it, color = muted, style = MaterialTheme.typography.bodySmall) }
      }
    }
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Recent(row: RecentRow, at: Int, of: Int, onOpen: () -> Unit) {
  val compact = isCompact()
  val status = @Composable { Tinted(row.status.label, row.tone?.ofPill ?: MaterialTheme.colorScheme.primary) }
  SegmentedListItem(
    onClick = onOpen,
    shapes = ListItemDefaults.segmentedShapes(at, of),
    Modifier.padding(bottom = ListItemDefaults.SegmentedGap).clearAndSetSemantics {
      contentDescription = row.spoken
      role = Role.Button
      onClick {
        onOpen()
        true
      }
    },
    colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
    leadingContent = { Cover(row.cover, null, Modifier.size(38.dp, 54.dp).clip(RoundedCornerShape(8.dp))) },
    supportingContent = {
      Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(row.detail, maxLines = 1, overflow = TextOverflow.Ellipsis)
        if (compact) status()
      }
    },
    trailingContent = if (compact) null else status,
  ) {
    Text(row.title, maxLines = 1, overflow = TextOverflow.Ellipsis)
  }
}

private val Tone.ofPill
  @Composable get() = if (this == Tone.Neutral) MaterialTheme.colorScheme.onSurfaceVariant else fill

@Composable
internal fun Tinted(text: String, color: Color) =
  Text(
    text,
    Modifier.background(color.copy(alpha = 0.16f), RoundedCornerShape(8.dp)).padding(8.dp, 2.dp),
    color = color,
    softWrap = false,
    style = MaterialTheme.typography.labelMedium,
  )

@Composable
private fun FullStats(page: String) {
  val links = LocalUriHandler.current
  Box(Modifier.fillMaxWidth().padding(vertical = 16.dp), Alignment.Center) {
    TextButton({ links.open(page) }) {
      Text("Full stats on AniList")
      Spacer(Modifier.size(8.dp))
      Icon(painterResource(Res.drawable.open_in_new), null, Modifier.size(18.dp))
    }
  }
}
