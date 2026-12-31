package com.anipoex.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialShapes
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.material3.toShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.detail.SeasonCard
import com.anipoex.shared.home.Activity
import com.anipoex.shared.home.ContinueCard
import com.anipoex.shared.home.ReadNextCard
import com.anipoex.shared.home.ReadingCard
import com.anipoex.shared.home.genreTint
import com.anipoex.shared.library.TitlePosition
import com.anipoex.ui.community.Avatar
import com.anipoex.ui.detail.fill
import com.anipoex.ui.detail.ink
import com.anipoex.ui.library.Cover
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.library.MangaCard
import com.anipoex.ui.library.WavyProgress
import com.anipoex.ui.library.mouse
import com.anipoex.ui.library.shade
import com.anipoex.ui.library.tone
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.add
import com.anipoex.ui.resources.info
import com.anipoex.ui.resources.local_fire_department
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.resources.play_arrow
import com.anipoex.ui.resources.star_filled
import com.anipoex.ui.resources.visibility_off
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.LocalDark
import org.jetbrains.compose.resources.painterResource

internal val COVER_WIDTH = 112.dp
private val CARD = RoundedCornerShape(24.dp)
private val THUMB = RoundedCornerShape(14.dp)

/** A long press or a right click opens the menu of [choices]. */
@Composable
private fun Menued(choices: List<Choice>, content: @Composable (onMenu: () -> Unit) -> Unit) {
  var open by remember { mutableStateOf(false) }
  Box(Modifier.mouse(onMenu = { open = true })) {
    content { open = true }
    ActionMenu(open, { open = false }, choices)
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun ContinueItem(card: ContinueCard, onRead: () -> Unit, onOpen: () -> Unit) {
  val colors = MaterialTheme.colorScheme
  val manga = card.manga
  val reads = card.chapter != null
  val details = Choice("Open details", Res.drawable.info, pick = onOpen)
  val read = Choice(card.action, Res.drawable.play_arrow, pick = onRead)
  Menued(if (reads) listOf(read, details) else listOf(details)) { onMenu ->
    Row(
      Modifier.width(250.dp)
        .clip(CARD)
        .background(colors.surfaceContainer)
        .combinedClickable(onLongClickLabel = "Show actions", onLongClick = onMenu, onClick = onRead)
        .clearAndSetSemantics {
          contentDescription = card.spoken
          role = Role.Button
        }
        .padding(12.dp),
      Arrangement.spacedBy(12.dp),
      Alignment.CenterVertically,
    ) {
      Box(Modifier.size(52.dp, 76.dp).clip(THUMB), Alignment.Center) {
        Cover(manga.cover, manga.color, Modifier.fillMaxSize())
        Icon(
          painterResource(if (reads) Res.drawable.play_arrow else Res.drawable.info),
          null,
          Modifier.size(30.dp).background(colors.primaryContainer, MaterialShapes.Cookie9Sided.toShape()).padding(6.dp),
          colors.onPrimaryContainer,
        )
      }
      Column(Modifier.weight(1f), Arrangement.spacedBy(6.dp)) {
        Text(manga.title, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleSmall)
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
          Badge(containerColor = colors.surfaceContainerHighest, contentColor = colors.onSurface) {
            Text(manga.progress, maxLines = 1)
          }
          manga.unread?.takeIf { it > 0 }?.let {
            Badge(containerColor = colors.primary, contentColor = colors.onPrimary) { Text("+$it", maxLines = 1) }
          }
        }
        manga.fraction?.let { WavyProgress(it, Modifier.height(6.dp)) }
      }
    }
  }
}

@Composable
internal fun ReadNextItem(card: ReadNextCard, onOpen: () -> Unit, onAdd: (() -> Unit)?) {
  val colors = MaterialTheme.colorScheme
  val manga = card.manga
  val stats = manga.stats
  // The button is its own stop for a screen reader; the rest is one.
  Column(Modifier.width(296.dp).clip(CARD).background(colors.surfaceContainer)) {
    Row(
      Modifier.fillMaxWidth()
        .clickable(onClick = onOpen)
        .clearAndSetSemantics {
          contentDescription = card.spoken
          role = Role.Button
        }
        .padding(12.dp, 12.dp, 12.dp, 4.dp),
      Arrangement.spacedBy(12.dp),
    ) {
      Cover(manga.cover, manga.color, Modifier.size(64.dp, 96.dp).clip(THUMB))
      Column(Modifier.weight(1f).heightIn(min = 96.dp), Arrangement.spacedBy(4.dp)) {
        Text(manga.title, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.titleSmall)
        Text(
          card.why,
          color = colors.onSurfaceVariant,
          maxLines = 2,
          overflow = TextOverflow.Ellipsis,
          style = MaterialTheme.typography.bodySmall,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
          stats?.score?.let {
            Badge(containerColor = stats.band.tone.fill, contentColor = stats.band.tone.ink) {
              Icon(painterResource(Res.drawable.star_filled), null, Modifier.padding(end = 2.dp).size(10.dp))
              Text(it)
            }
          }
          listOfNotNull(stats?.members, stats?.rank).forEach {
            Text(it, color = colors.onSurfaceVariant, maxLines = 1, style = MaterialTheme.typography.bodySmall)
          }
        }
      }
    }
    onAdd?.let {
      FilledTonalButton(
        it,
        Modifier.padding(start = 88.dp, bottom = 8.dp).semantics {
          contentDescription = "Add ${manga.title} to Planning"
        },
      ) {
        Text("Add to Planning")
      }
    }
  }
}

@Composable
internal fun SeasonItem(card: SeasonCard, onOpen: (Int) -> Unit, onAdd: () -> Unit, onHide: () -> Unit) {
  Menued(
    listOf(
      Choice("Add to Planning", Res.drawable.add, pick = onAdd),
      Choice("Open ${card.afterTitle}", Res.drawable.open_in_new) { onOpen(card.after) },
      Choice("Not interested", Res.drawable.visibility_off, pick = onHide),
    )
  ) { onMenu ->
    Column(Modifier.width(COVER_WIDTH), Arrangement.spacedBy(4.dp)) {
      MangaCard(card.manga, TitlePosition.Below, marked = null, onMenu = onMenu) { onOpen(card.manga.id) }
      Text(
        card.caption,
        Modifier.clearAndSetSemantics {},
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.bodySmall,
      )
    }
  }
}

internal val GENRE_TILE = 64.dp

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
private val shapes
  get() =
    with(MaterialShapes) { listOf(Cookie4Sided, Clover4Leaf, Sunny, Pill, Arch, Cookie6Sided, Slanted, Puffy) }

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun GenreTile(genre: String, index: Int, onClick: () -> Unit) {
  Column(
    // Room for a long name under the shape.
    Modifier.width(88.dp)
      .clip(MaterialTheme.shapes.medium)
      .clickable(role = Role.Button, onClick = onClick)
      .clearAndSetSemantics {
        contentDescription = genre
        role = Role.Button
      }
      .padding(vertical = 4.dp),
    Arrangement.spacedBy(6.dp),
    Alignment.CenterHorizontally,
  ) {
    val fill = shade(genreTint(genre, LocalDark.current)) ?: MaterialTheme.colorScheme.primaryContainer
    Box(Modifier.size(GENRE_TILE).background(fill, shapes[index % shapes.size].toShape()), Alignment.Center) {
      Text(genre.take(2), style = MaterialTheme.typography.titleMedium)
    }
    Text(genre, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.labelMedium)
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun Activities(items: List<Activity>, onOpen: (Int) -> Unit) {
  Column(Modifier.padding(horizontal = GUTTER), Arrangement.spacedBy(ListItemDefaults.SegmentedGap)) {
    items.forEachIndexed { index, it ->
      SegmentedListItem(
        onClick = { onOpen(it.manga) },
        shapes = ListItemDefaults.segmentedShapes(index, items.size),
        Modifier.clearAndSetSemantics {
          contentDescription = it.spoken
          role = Role.Button
          onClick {
            onOpen(it.manga)
            true
          }
        },
        leadingContent = { Avatar(it.user, it.avatar) },
        supportingContent = { Text(it.title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        trailingContent = { Cover(it.cover, it.color, Modifier.size(34.dp, 50.dp).clip(MaterialTheme.shapes.small)) },
        colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
      ) {
        Text("${it.user} ${it.action} · ${it.ago.short}", maxLines = 3, overflow = TextOverflow.Ellipsis)
      }
    }
  }
}

@Composable
internal fun Streak(card: ReadingCard, onOpen: () -> Unit) {
  val colors = MaterialTheme.colorScheme
  Column(
    Modifier.padding(horizontal = GUTTER)
      .fillMaxWidth()
      .clip(CARD)
      .background(colors.surfaceContainer)
      .clickable(onClickLabel = "Open Stats", onClick = onOpen)
      .clearAndSetSemantics {
        contentDescription = card.spoken
        role = Role.Button
      }
      .padding(16.dp),
    Arrangement.spacedBy(12.dp),
  ) {
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
      Icon(
        painterResource(Res.drawable.local_fire_department),
        null,
        Modifier.size(40.dp).background(colors.primaryContainer, RoundedCornerShape(12.dp)).padding(8.dp),
        colors.onPrimaryContainer,
      )
      Column {
        Text(card.streak, style = MaterialTheme.typography.headlineSmall)
        Text(card.week, color = colors.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
      }
    }
    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(4.dp)) {
      card.days.forEach {
        val fill = if (it) colors.primary else colors.surfaceContainerHighest
        Box(Modifier.weight(1f).height(6.dp).background(fill, CircleShape))
      }
    }
  }
}
