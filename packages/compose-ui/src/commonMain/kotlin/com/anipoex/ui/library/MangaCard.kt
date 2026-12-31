package com.anipoex.ui.library

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.ContainedLoadingIndicator
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.WavyProgressIndicatorDefaults
import androidx.compose.material3.contentColorFor
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import coil3.compose.LocalPlatformContext
import coil3.network.NetworkHeaders
import coil3.network.httpHeaders
import coil3.request.ImageRequest
import com.anipoex.shared.community.Band
import com.anipoex.shared.library.CardStats
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.TitlePosition
import com.anipoex.shared.sources.Tone
import com.anipoex.ui.detail.fill
import com.anipoex.ui.detail.ink
import com.anipoex.ui.downloads.DownloadsBadge
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.group
import com.anipoex.ui.resources.hourglass
import com.anipoex.ui.resources.pause
import com.anipoex.ui.resources.play_arrow
import com.anipoex.ui.resources.sports_score
import com.anipoex.ui.resources.star_filled
import com.anipoex.ui.resources.trending_up
import com.anipoex.ui.resources.trophy
import org.jetbrains.compose.resources.painterResource

private val COVER = RoundedCornerShape(12.dp)
// The progress bar ends at the card's foot: a full corner would cut it.
private val CARD = RoundedCornerShape(12.dp, 12.dp, 2.dp, 2.dp)
private val INSET = 8.dp

/**
 * [marked] is the manga open beside the list; null when nothing opens beside it.
 * [picked] is null unless the user is selecting, and [onMenu] when it is.
 */
@Composable
internal fun MangaCard(
  manga: MangaItem,
  title: TitlePosition,
  marked: Boolean?,
  picked: Boolean? = null,
  onMenu: (() -> Unit)? = null,
  /** The score goes without its "%". */
  dense: Boolean = false,
  onClick: () -> Unit,
) {
  Column(
    Modifier.clip(CARD)
      .combinedClickable(onLongClickLabel = "Show actions", onLongClick = onMenu, onClick = onClick)
      .semantics { (picked ?: marked)?.let { selected = it } }
      .clearAndSetSemantics { contentDescription = manga.spoken },
    Arrangement.spacedBy(6.dp),
  ) {
    Box(Modifier.fillMaxWidth().aspectRatio(2f / 3f).clip(COVER)) {
      Cover(manga.cover, manga.color, Modifier.fillMaxSize())
      if (manga.stats == null) StatusBadge(manga.publication, Modifier.align(Alignment.TopStart).padding(INSET))
      when (title) {
        TitlePosition.Below -> {}
        TitlePosition.Split -> ProgressBadge(manga, Modifier.align(Alignment.BottomCenter).padding(INSET))
        TitlePosition.Over -> TitleOver(manga, Modifier.align(Alignment.BottomCenter))
      }
      if (picked ?: marked == true) Box(Modifier.fillMaxSize().border(3.dp, MaterialTheme.colorScheme.primary, COVER))
      val corner = Modifier.align(Alignment.TopEnd).padding(INSET)
      if (picked != null) PickMark(picked, corner)
      else
        Column(corner, Arrangement.spacedBy(4.dp), Alignment.End) {
          NewsBadge(manga)
          DownloadsBadge(manga.downloaded)
        }
      manga.stats?.let { Standing(it, dense, Modifier.align(Alignment.TopCenter).padding(INSET)) }
    }
    if (title != TitlePosition.Over) {
      Text(
        manga.title,
        style = MaterialTheme.typography.bodyMedium,
        fontWeight = FontWeight.SemiBold,
        minLines = 2,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
      )
      if (title == TitlePosition.Below) ProgressBadge(manga)
      manga.fraction?.let {
        WavyProgress(it, Modifier.height(6.dp))
      }
    }
  }
}

/** The bar jumps to a new progress on its own: this slides it there. */
@Composable
internal fun WavyProgress(progress: Float, modifier: Modifier = Modifier) {
  val shown by animateFloatAsState(progress, WavyProgressIndicatorDefaults.ProgressAnimationSpec)
  LinearWavyProgressIndicator(
    { shown },
    modifier.fillMaxWidth(),
    trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
  )
}

/** From "#eedbc4". */
internal fun shade(hex: String) = hex.removePrefix("#").toLongOrNull(16)?.let { Color(it or 0xFF000000) }

@Composable
internal fun Cover(url: String?, color: String?, modifier: Modifier, headers: Map<String, String> = emptyMap()) {
  val context = LocalPlatformContext.current
  val image =
    remember(url, headers) {
      if (headers.isEmpty()) return@remember url
      val sent = NetworkHeaders.Builder().apply { headers.forEach { (name, value) -> set(name, value) } }.build()
      ImageRequest.Builder(context).data(url).httpHeaders(sent).build()
    }
  AsyncImage(
    image,
    contentDescription = null,
    modifier.background(color?.let(::shade) ?: MaterialTheme.colorScheme.surfaceContainerHighest),
    contentScale = ContentScale.Crop,
  )
}

/** Drawn over a cover of any colour. */
@Composable
internal fun PickMark(picked: Boolean, modifier: Modifier = Modifier) {
  val colors = MaterialTheme.colorScheme
  val base = modifier.size(24.dp).clip(CircleShape)
  if (picked)
    Icon(painterResource(Res.drawable.check), null, base.background(colors.primary).padding(4.dp), colors.onPrimary)
  else Box(base.background(Color.Black.copy(alpha = 0.4f)).border(2.dp, Color.White, CircleShape))
}

/** The rank and the score, in the cover's top corners. Short of room, the rank loses its icon, then goes. */
@Composable
private fun Standing(stats: CardStats, dense: Boolean, modifier: Modifier) {
  val tone = stats.band.tone
  Layout(
    {
      Badge(Modifier.border(1.dp, tone.ink, CircleShape), tone.fill, tone.ink) {
        Icon(painterResource(Res.drawable.star_filled), null, Modifier.padding(end = 2.dp).size(10.dp))
        Text(stats.score?.let { if (dense) it.removeSuffix("%") else it } ?: "–")
      }
      val icon = if (stats.rated) Res.drawable.trophy else Res.drawable.trending_up
      stats.rank?.let { rank ->
        listOf(icon, null).forEach { shown ->
          Badge(containerColor = Tone.Neutral.fill, contentColor = Tone.Neutral.ink) {
            if (shown != null) Icon(painterResource(shown), null, Modifier.padding(end = 2.dp).size(10.dp))
            Text(rank)
          }
        }
      }
    },
    modifier.fillMaxWidth(),
  ) { measurables, constraints ->
    val badges = measurables.map { it.measure(Constraints()) }
    val score = badges.first()
    val room = constraints.maxWidth - score.width - INSET.roundToPx() / 2
    layout(constraints.maxWidth, badges.maxOf { it.height }) {
      score.place(constraints.maxWidth - score.width, 0)
      badges.drop(1).find { it.width <= room }?.place(0, 0)
    }
  }
}

internal val Band?.tone
  get() =
    when (this) {
      Band.Good -> Tone.Good
      Band.Fair -> Tone.Warning
      Band.Poor -> Tone.Bad
      null -> Tone.Neutral
    }

/** How far the user read or, in the catalog, how many readers have it. */
@Composable
private fun ProgressBadge(manga: MangaItem, modifier: Modifier = Modifier) {
  val stats = manga.stats
  if (if (stats == null) manga.progress.isEmpty() else stats.members == null) return
  Badge(
    modifier,
    containerColor = MaterialTheme.colorScheme.surfaceContainerHighest,
    contentColor = MaterialTheme.colorScheme.onSurface,
  ) {
    if (stats != null) Icon(painterResource(Res.drawable.group), null, Modifier.padding(end = 2.dp).size(10.dp))
    Text(stats?.members ?: manga.progress, maxLines = 1, overflow = TextOverflow.Ellipsis)
  }
}

/** The chapters to read, with a dot when only another source has more. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun NewsBadge(manga: MangaItem, modifier: Modifier = Modifier) {
  val unread = manga.unread
  if (manga.scanning) return ContainedLoadingIndicator(modifier.size(24.dp))
  if (unread == null) return
  val tone = if (unread > 0) Tone.Good else Tone.Neutral
  // The ring holds it on a cover of any colour.
  Badge(modifier.border(1.dp, tone.ink, CircleShape), tone.fill, tone.ink) {
    Text("$unread")
    if (manga.ahead) Box(Modifier.padding(start = 3.dp).size(6.dp).background(Tone.Good.fill, CircleShape))
  }
}

@Composable
private fun TitleOver(manga: MangaItem, modifier: Modifier) {
  Column(
    modifier
      .fillMaxWidth()
      .background(Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.8f))))
      .padding(INSET, 48.dp, INSET, INSET),
    Arrangement.spacedBy(4.dp),
    Alignment.CenterHorizontally,
  ) {
    ProgressBadge(manga)
    Text(
      manga.title,
      Modifier.fillMaxWidth(),
      color = Color.White,
      textAlign = TextAlign.Center,
      maxLines = 2,
      overflow = TextOverflow.Ellipsis,
      style = MaterialTheme.typography.bodyMedium.copy(shadow = Shadow(Color.Black, Offset(0f, 1f), 3f)),
    )
  }
}

/** Most of a list is still releasing: only the exceptions get a badge. */
@Composable
private fun StatusBadge(status: Publication?, modifier: Modifier) {
  if (status == null || status == Publication.Releasing) return
  val fill = status.color
  Badge(modifier, fill, contentColorFor(fill)) { Icon(painterResource(status.icon), null, Modifier.size(12.dp)) }
}

internal val Publication.icon
  get() =
    when (this) {
      Publication.Releasing -> Res.drawable.play_arrow
      Publication.Finished -> Res.drawable.sports_score
      Publication.Hiatus -> Res.drawable.pause
      Publication.NotYetReleased -> Res.drawable.hourglass
      Publication.Cancelled -> Res.drawable.close
    }

internal val Publication.color
  @Composable
  get() =
    when (this) {
      Publication.Releasing,
      Publication.Finished -> MaterialTheme.colorScheme.primary
      Publication.Hiatus -> MaterialTheme.colorScheme.tertiary
      Publication.NotYetReleased -> MaterialTheme.colorScheme.secondary
      Publication.Cancelled -> MaterialTheme.colorScheme.error
    }
