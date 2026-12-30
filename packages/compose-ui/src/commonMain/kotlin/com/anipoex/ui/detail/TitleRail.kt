package com.anipoex.ui.detail

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.sources.Mark
import com.anipoex.shared.sources.Rail
import com.anipoex.shared.sources.RailCard
import com.anipoex.shared.sources.SourceItem
import com.anipoex.shared.sources.Sources
import com.anipoex.shared.sources.Tone
import com.anipoex.ui.library.Cover
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.cancel
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.check_circle
import com.anipoex.ui.resources.info
import com.anipoex.ui.resources.language
import com.anipoex.ui.resources.sell
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.Titled
import com.anipoex.ui.shell.open
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

private val COVER = Modifier.size(80.dp, 120.dp)
private val CORNER = RoundedCornerShape(12.dp)
private val SIDES = PaddingValues(horizontal = 16.dp)
private val GAP = Arrangement.spacedBy(10.dp)

/** What [source] found for the title, as the next piece of its row. [scanning] holds back the match. */
@Composable
internal fun TitleRail(
  source: SourceItem,
  rail: Rail,
  scanning: Boolean,
  sources: Sources,
  shape: Shape,
  color: Color,
  modifier: Modifier = Modifier,
) {
  Surface(modifier.fillMaxWidth(), shape, color) {
    Column(Modifier.padding(vertical = 12.dp)) {
      if (rail.loading) Placeholders()
      else if (rail.cards.isNotEmpty())
        LazyRow(horizontalArrangement = GAP, contentPadding = SIDES) {
          itemsIndexed(rail.cards, { _, it -> it.url }) { index, card ->
            Row(horizontalArrangement = GAP) {
              Result(card, source, scanning, sources)
              if (index == 0 && card.current && rail.cards.size > 1) VerticalDivider(Modifier.height(120.dp))
            }
          }
          if (rail.more) item("more") { More(rail) { sources.moreTitles(source.id) } }
        }
      if (rail.failed)
        Row(Modifier.padding(SIDES), verticalAlignment = Alignment.CenterVertically) {
          Text("Couldn't search", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodyMedium)
          TextButton({ sources.searchTitles(listOf(source.id)) }) { Text("Retry") }
        }
      if (rail.empty)
        Text(
          "No results",
          Modifier.padding(SIDES),
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          style = MaterialTheme.typography.bodyMedium,
        )
    }
  }
}

@Composable
private fun Placeholders() {
  val alpha by
    rememberInfiniteTransition()
      .animateFloat(1f, 0.45f, infiniteRepeatable(tween(700, easing = LinearEasing), RepeatMode.Reverse))
  Row(
    Modifier.padding(SIDES).graphicsLayer { this.alpha = alpha }.semantics { contentDescription = "Searching" },
    GAP,
  ) {
    repeat(4) { Box(COVER.background(MaterialTheme.colorScheme.surfaceContainerHighest, CORNER)) }
  }
}

/** A tap opens all that can be done with it. */
@Composable
private fun Result(card: RailCard, source: SourceItem, scanning: Boolean, sources: Sources) {
  var menu by remember { mutableStateOf(false) }
  val links = LocalUriHandler.current
  val scope = rememberCoroutineScope()
  Box {
    Column(
      Modifier.width(80.dp)
        .clip(CORNER)
        .clickable(role = Role.Button) { menu = true }
        .clearAndSetSemantics { contentDescription = card.spoken },
      Arrangement.spacedBy(6.dp),
    ) {
      Box(COVER.clip(CORNER)) {
        Cover(card.cover, null, Modifier.fillMaxSize(), source.headers)
        card.mark?.let { Marked(it, Modifier.align(Alignment.TopEnd).padding(6.dp)) }
      }
      Text(
        card.title,
        minLines = 2,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.bodySmall,
      )
    }
    ActionMenu(
      menu,
      { menu = false },
      Titled(
        card.title,
        listOfNotNull(
          if (!card.current)
            Choice("Use as match", Res.drawable.check_circle, !scanning) { sources.match(source.id, card.url) }
          else if (card.removable)
            Choice("Remove match", Res.drawable.cancel, !scanning) { sources.unmatch(source.id) }
          else null,
          Choice("Open website", Res.drawable.language) {
            scope.launch { sources.website(source.id, card.url)?.let(links::open) }
          },
        ),
      ),
    )
  }
}

/** Each has a shape of its own, not only a colour. */
@Composable
private fun Marked(mark: Mark, modifier: Modifier) {
  val colors = MaterialTheme.colorScheme
  val (icon, fill, ink) =
    when (mark) {
      Mark.Current -> Triple(Res.drawable.check, colors.primary, colors.onPrimary)
      Mark.ByTitle -> Triple(Res.drawable.sell, Tone.Good.fill, Tone.Good.ink)
      Mark.Similar -> Triple(Res.drawable.info, Tone.Warning.fill, Tone.Warning.ink)
    }
  Icon(painterResource(icon), null, modifier.size(24.dp).background(fill, CircleShape).padding(4.dp), ink)
}

/** Loads as it shows, and again while there is room left; a tap asks for a page that failed. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun More(rail: Rail, onMore: () -> Unit) {
  LaunchedEffect(rail.cards.size) { onMore() }
  Box(
    COVER.clip(CORNER)
      .background(MaterialTheme.colorScheme.surfaceContainerHighest)
      .clickable(onClick = onMore)
      .semantics { contentDescription = "More" },
    Alignment.Center,
  ) {
    if (rail.loadingMore) LoadingIndicator(Modifier.size(32.dp))
    else Text("More", Modifier.clearAndSetSemantics {}, style = MaterialTheme.typography.labelLarge)
  }
}
