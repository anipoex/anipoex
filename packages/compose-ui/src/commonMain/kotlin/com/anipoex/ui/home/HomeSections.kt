package com.anipoex.ui.home

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyHorizontalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.anipoex.shared.detail.Sequels
import com.anipoex.shared.home.ContinueCard
import com.anipoex.shared.home.Home
import com.anipoex.shared.home.HomeSection
import com.anipoex.shared.home.SavedHomeLayout
import com.anipoex.shared.home.SectionId
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Selection
import com.anipoex.shared.reader.Reader
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.stats.Stats
import com.anipoex.ui.library.Actionable
import com.anipoex.ui.library.CardActions
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.library.MangaCard
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.search.SearchModel
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.pulse
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

internal class HomeModel(
  val home: Home,
  val layout: SavedHomeLayout,
  val sequels: Sequels,
  val reader: Reader,
  val stats: Stats,
)

private const val HERO = 8
private val WIDEST = 1800.dp
private val SIDE = 320.dp

/** On a wide window they go in a column of their own. */
private val ASIDE = setOf(SectionId.Genres, SectionId.Following, SectionId.Global)

/** What Home shows under its search. */
@Composable
internal fun HomeSections(
  model: HomeModel,
  search: SearchModel,
  list: LazyListState,
  onStats: () -> Unit,
  onOpen: (Int) -> Unit,
) {
  LifecycleResumeEffect(model) {
    model.home.opened()
    onPauseOrDispose {}
  }
  val state by model.home.state.collectAsState()
  val layout by model.layout.state.collectAsState()
  var customizing by rememberSaveable { mutableStateOf(false) }
  if (customizing) HomeLayoutSheet(model.layout) { customizing = false }
  if (layout.visible.isEmpty())
    return Message("Nothing on Home", "Turn on some sections.", "Customize home" to { customizing = true })

  val scope = rememberCoroutineScope()
  val read = { card: ContinueCard ->
    val chapter = card.chapter
    if (chapter == null) onOpen(card.manga.id)
    else scope.launch { if (!model.reader.open(card.manga.id, chapter.id)) onOpen(card.manga.id) }.let {}
  }
  BoxWithConstraints(Modifier.fillMaxSize(), Alignment.TopCenter) {
    val (aside, main) = state.sections.partition { maxWidth >= 1024.dp && it.id in ASIDE }
    val arrows = maxWidth >= 600.dp
    val sections: LazyListScope.(List<HomeSection>) -> Unit = { shown ->
      items(shown, { it.id }) {
        Section(it, model, search, arrows, { card -> read(card) }, onStats, onOpen, Modifier.animateItem())
      }
    }
    Row(Modifier.widthIn(max = WIDEST)) {
      LazyColumn(Modifier.weight(1f), list, PaddingValues(bottom = GUTTER)) {
        sections(main)
        if (state.failed)
          item("failed") {
            Message(
              "Couldn't reach AniList",
              "Check your connection and try again.",
              (if (state.retrying) "Trying again…" else "Try again") to model.home::retry,
              modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
            )
          }
        item("customize") {
          Box(Modifier.fillMaxWidth().padding(top = 24.dp), Alignment.Center) {
            OutlinedButton({ customizing = true }) { Text("Customize home") }
          }
        }
      }
      if (aside.isNotEmpty())
        LazyColumn(Modifier.width(SIDE), contentPadding = PaddingValues(bottom = GUTTER)) { sections(aside) }
    }
  }
}

@Composable
private fun Section(
  section: HomeSection,
  model: HomeModel,
  search: SearchModel,
  arrows: Boolean,
  onRead: (ContinueCard) -> Unit,
  onStats: () -> Unit,
  onOpen: (Int) -> Unit,
  modifier: Modifier,
) {
  val rail = rememberLazyListState()
  val more =
    when (section) {
      is HomeSection.Mangas -> section.more
      is HomeSection.ReadNext -> section.more
      else -> null
    }
  val hero = section.id == SectionId.Trending
  val scrolls =
    when (section) {
      is HomeSection.Continue,
      is HomeSection.Seasons,
      is HomeSection.ReadNext -> true
      else -> section is HomeSection.Mangas && !hero
    }
  Column(modifier.fillMaxWidth()) {
    Heading(section.id, more?.let { { search.search.open(it) } }, rail.takeIf { arrows && scrolls })
    when (section) {
      is HomeSection.Waiting -> Placeholder(section.id)
      is HomeSection.Continue ->
        Rail(rail, section.items, { it.manga.id }) { card ->
          ContinueItem(card, { onRead(card) }) { onOpen(card.manga.id) }
        }
      is HomeSection.Seasons ->
        Rail(rail, section.items, { it.manga.id }) { card ->
          SeasonItem(card, onOpen, { search.add(card.manga.id) }) {
            model.sequels.hide(card.manga.id)
            search.tell("Won't suggest it again") { model.sequels.show(listOf(card.manga.id)) }
          }
        }
      is HomeSection.ReadNext -> {
        section.hint?.let {
          Text(
            it,
            Modifier.padding(GUTTER, 0.dp, GUTTER, 8.dp),
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            style = MaterialTheme.typography.bodyMedium,
          )
        }
        val library by search.library.state.collectAsState()
        // Until the lists load, nothing can be added.
        val adds = library.lists.isNotEmpty()
        Rail(rail, section.items, { it.manga.id }) { card ->
          ReadNextItem(card, { onOpen(card.manga.id) }, if (adds) ({ search.add(card.manga.id) }) else null)
        }
      }
      is HomeSection.Mangas ->
        if (hero) Hero(section.items.take(HERO), onOpen) else Mangas(section.items, search, rail, onOpen)
      is HomeSection.Genres -> Genres(section.names) { search.search.open(SearchParams(genre = it)) }
      is HomeSection.Activities -> Activities(section.items, onOpen)
      is HomeSection.Reading -> Streak(section.card, onStats)
    }
  }
}

@Composable
private fun <T> Rail(state: LazyListState, all: List<T>, key: (T) -> Any, card: @Composable (T) -> Unit) =
  LazyRow(
    state = state,
    contentPadding = PaddingValues(horizontal = GUTTER),
    horizontalArrangement = Arrangement.spacedBy(8.dp),
  ) {
    items(all, key) { Box(Modifier.animateItem()) { card(it) } }
  }

@Composable
private fun Mangas(all: List<MangaItem>, search: SearchModel, rail: LazyListState, onOpen: (Int) -> Unit) {
  val options by search.options.state.collectAsState()
  val actions = CardActions(Selection(), emptyList(), scan = null, onSelect = {}, search::adding, onOpen = onOpen)
  Rail(rail, all, { it.id }) { manga ->
    Actionable(manga, actions, Modifier.width(COVER_WIDTH)) { onMenu ->
      MangaCard(manga, options.title, marked = null, onMenu = onMenu, dense = true) { onOpen(manga.id) }
    }
  }
}

/** Two rows, taller with a larger font. */
@Composable
private fun Genres(all: List<String>, onOpen: (String) -> Unit) {
  val label = with(LocalDensity.current) { MaterialTheme.typography.labelMedium.lineHeight.toDp() }
  val tile = GENRE_TILE + label + 14.dp
  LazyHorizontalGrid(
    GridCells.Fixed(2),
    Modifier.height(tile * 2 + 12.dp),
    contentPadding = PaddingValues(horizontal = GUTTER - 4.dp),
    horizontalArrangement = Arrangement.spacedBy(4.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    itemsIndexed(all, { _, it -> it }) { index, it -> GenreTile(it, index) { onOpen(it) } }
  }
}

/** [rail] gets arrows where a mouse has no way to scroll it sideways. */
@Composable
private fun Heading(id: SectionId, onMore: (() -> Unit)?, rail: LazyListState?) {
  Row(
    Modifier.fillMaxWidth().padding(start = GUTTER, top = 12.dp, end = 4.dp).heightIn(min = 48.dp),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    Text(id.title, Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge)
    if (onMore != null)
      TextButton(onMore, Modifier.semantics { contentDescription = "See all: ${id.title}" }) { Text("See all") }
    if (rail != null && (rail.canScrollForward || rail.canScrollBackward)) {
      Arrow("Previous in ${id.title}", rail, forward = false)
      Arrow("Next in ${id.title}", rail, forward = true)
    }
  }
}

@Composable
private fun Arrow(label: String, rail: LazyListState, forward: Boolean) {
  val scope = rememberCoroutineScope()
  IconButton(
    { scope.launch { rail.animateScrollBy(rail.layoutInfo.viewportSize.width * if (forward) 0.8f else -0.8f) } },
    enabled = if (forward) rail.canScrollForward else rail.canScrollBackward,
  ) {
    Icon(painterResource(Res.drawable.arrow_back), label, if (forward) Modifier.scale(-1f, 1f) else Modifier)
  }
}

@Composable
private fun Placeholder(id: SectionId) {
  val (width, height) = room(id)
  Row(
    Modifier.padding(horizontal = GUTTER).fillMaxWidth().pulse().semantics {
      contentDescription = "Loading ${id.title}"
    },
    Arrangement.spacedBy(8.dp),
  ) {
    val fill = MaterialTheme.colorScheme.surfaceContainerHighest
    val shape = RoundedCornerShape(16.dp)
    if (width == null) Box(Modifier.fillMaxWidth().height(height).background(fill, shape))
    else repeat(3) { Box(Modifier.width(width).height(height).background(fill, shape)) }
  }
}

/** What a section takes, so the ones below don't jump when it comes. Without a width, all of it. */
private fun room(id: SectionId): Pair<Dp?, Dp> =
  when (id) {
    SectionId.Continue -> 250.dp to 100.dp
    SectionId.Reading -> null to 110.dp
    SectionId.Trending -> null to 224.dp
    SectionId.Because -> 296.dp to 184.dp
    SectionId.Genres -> 88.dp to 200.dp
    SectionId.Following,
    SectionId.Global -> null to 400.dp
    else -> COVER_WIDTH to 230.dp
  }
