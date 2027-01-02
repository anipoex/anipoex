package com.anipoex.ui.detail

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MediumFlexibleTopAppBar
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.community.Reviews
import com.anipoex.shared.community.Threads
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.detail.Sequels
import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.layout.PanePreset
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.plan
import com.anipoex.shared.library.unplan
import com.anipoex.shared.reader.Reader
import com.anipoex.shared.reader.Resume
import com.anipoex.shared.sources.SeasonPart
import com.anipoex.shared.sources.Sources
import com.anipoex.shared.trackers.Tracker
import com.anipoex.ui.community.FiguresSheet
import com.anipoex.ui.community.NewThreadSheet
import com.anipoex.ui.community.ThreadSheet
import com.anipoex.ui.community.discussions
import com.anipoex.ui.community.reviews
import com.anipoex.ui.library.Cover
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.library.LibraryFailed
import com.anipoex.ui.library.color
import com.anipoex.ui.library.icon
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.resources.calendar_today
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.content_copy
import com.anipoex.ui.resources.extension
import com.anipoex.ui.resources.language
import com.anipoex.ui.resources.open_in_full
import com.anipoex.ui.resources.person
import com.anipoex.ui.resources.play_arrow
import com.anipoex.ui.resources.sell
import com.anipoex.ui.resources.translate
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.Choices
import com.anipoex.ui.shell.ListEnd
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.Messages
import com.anipoex.ui.shell.RefreshBox
import kotlinx.coroutines.delay
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** All that the page of a manga reads and changes. */
internal class DetailModel(
  val library: Library,
  val details: Details,
  val reviews: Reviews,
  val threads: Threads,
  val openThread: OpenThread,
  val sources: Sources,
  val reader: Reader,
  val downloads: Downloads,
  val sequels: Sequels,
  val tracker: Tracker,
  /** Tells what was done, with a way to undo it. */
  val tell: (what: String, undo: () -> Unit) -> Unit,
) {
  val messages = Messages()

  /** The manga whose tracking sheet opens with its page. */
  var editing by mutableStateOf<Int?>(null)
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun DetailPane(model: DetailModel, panes: Panes, manga: Int?, onChange: (Panes) -> Unit) {
  val lists by model.library.state.collectAsState()
  val detail by model.details.state.collectAsState()
  // Signed out, or still opening: whose manga it is isn't known.
  val open = manga.takeIf { lists.lists.isNotEmpty() }
  LaunchedEffect(open) { open?.let(model.details::open) }
  val page = detail.manga?.takeIf { it.id == open }

  if (page != null) return key(page.id) { Page(model, detail, page, panes, onChange) }
  Column {
    TopAppBar({}, navigationIcon = { Back(panes, onChange) }, actions = { if (manga != null) Sizes(panes, onChange) })
    when {
      manga != null && open == null && lists.failed -> LibraryFailed(model.library)
      open == null && !(manga != null && lists.loading) ->
        Message("Choose a manga", "Its details open here.")
      detail.failed -> Failed(model.details)
      else -> Box(Modifier.fillMaxSize(), Alignment.Center) { LoadingIndicator() }
    }
  }
}

@Composable
private fun Back(panes: Panes, onChange: (Panes) -> Unit) {
  if (panes.x == 0) Action(Res.drawable.arrow_back, "Back") { onChange(panes.back()) }
}

@Composable
private fun Sizes(panes: Panes, onChange: (Panes) -> Unit) {
  if (panes.fits && panes.x > 0) {
    Action(Res.drawable.open_in_full, "Full detail") { onChange(panes.preset(PanePreset.Detail)) }
    Action(Res.drawable.close, "Close detail") { onChange(panes.preset(PanePreset.Grid)) }
  }
}

@Composable
private fun Failed(details: Details, modifier: Modifier = Modifier.fillMaxSize()) {
  Message(
    "Couldn't load this manga",
    "Check your connection and try again.",
    "Retry" to { details.retry() },
    modifier = modifier,
  )
}

private enum class Tab {
  Chapters,
  Discussions,
  Reviews,
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Page(model: DetailModel, state: DetailState, manga: MangaDetail, panes: Panes, onChange: (Panes) -> Unit) {
  val wide = panes.detailIsWide
  var tab by rememberSaveable { mutableStateOf(Tab.Chapters) }
  val reviews by model.reviews.state.collectAsState()
  val threads by model.threads.state.collectAsState()
  val sources by model.sources.state.collectAsState()
  val resume by model.reader.resume.collectAsState()
  val sequels by model.sequels.state.collectAsState()
  val downloads by model.downloads.state.collectAsState()
  if (tab == Tab.Discussions) LaunchedEffect(manga.id) { model.threads.open(manga.id) }

  // Out of the layouts below: a rotation or a resize must not close them.
  var tracking by rememberSaveable { mutableStateOf(false) }
  var figures by rememberSaveable { mutableStateOf(false) }
  var starting by rememberSaveable { mutableStateOf(false) }
  var choosing by rememberSaveable { mutableStateOf(false) }
  var counting by rememberSaveable { mutableStateOf<String?>(null) }
  var seasons by rememberSaveable { mutableStateOf(emptySet<SeasonPart>()) }
  if (choosing)
    SourcesSheet(model.sources, downloads.stored, model.messages, { counting = it }) {
      choosing = false
      model.sources.stopTitles()
    }
  counting?.let { OffsetSheet(model.sources, it) { counting = null } }
  if (starting)
    NewThreadSheet(model.threads, { starting = false }) {
      starting = false
      model.openThread.open(it)
    }
  ThreadSheet(model.openThread)
  LaunchedEffect(model.editing) {
    if (model.editing != manga.id) return@LaunchedEffect
    tracking = true
    model.editing = null
  }
  if (tracking) TrackingSheet(model.library, model.details, model.tracker, manga) { tracking = false }
  if (figures) manga.community?.let { FiguresSheet(it) { figures = false } }

  val facts: @Composable () -> Unit = {
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
      Header(manga, manga.community?.let { { figures = true } })
      Tracking(model.library, model.tracker, manga) { tracking = true }
      if (sequels.manga == manga.id) {
        sequels.card?.let { card ->
          SequelCard(
            card,
            { onChange(panes.opened(it)) },
            {
              model.library.plan(it.id)?.let { _ ->
                model.tell("Added to Planning") { model.library.unplan(it.id) }
              }
            },
          ) {
            model.sequels.hide(it.id)
            model.tell("Hidden. ${it.title} stays under ${card.heading}.") { model.sequels.show(listOf(it.id)) }
          }
        }
        sequels.hidden?.let { HiddenSequels(it) { model.sequels.show(it.ids) } }
      }
      if (state.failed) Failed(model.details, Modifier.fillMaxWidth())
      manga.synopsis?.let { Synopsis(it) }
      if (manga.genres.isNotEmpty()) Genres(manga.genres)
    }
  }
  val switch: @Composable (Modifier) -> Unit = { modifier ->
    Box(modifier) { Choices(Tab.entries, tab, { it.name }) { tab = it } }
  }
  val list: LazyListScope.() -> Unit = {
    when (tab) {
      Tab.Chapters ->
        chapters(
          sources,
          manga.total,
          model.sources,
          model.reader,
          resume,
          DownloadList(manga.id, downloads, model.downloads),
          seasons,
          { seasons = if (it in seasons) seasons - it else seasons + it },
          { counting = it },
        ) {
          choosing = true
        }
      Tab.Discussions -> discussions(manga.id, threads, model.threads::sort, model.threads::more, { starting = true }, model.openThread::open)
      Tab.Reviews -> reviews(manga.id, reviews, model.reviews::more)
    }
  }
  val gap = Arrangement.spacedBy(ListItemDefaults.SegmentedGap)
  val whole = rememberLazyListState()
  val aside = Tab.entries.map { rememberLazyListState() }
  val left = rememberScrollState()
  // Their first row's own buttons are tall enough to keep the distance.
  val under = if (tab == Tab.Reviews) GUTTER else 0.dp
  val scope = rememberCoroutineScope()
  var pulled by remember(manga.id) { mutableStateOf(false) }
  val refresh: () -> Unit = {
    scope.launch {
      pulled = true
      // An answer within a frame would leave the indicator hanging.
      listOfNotNull(model.details.retry(), model.sources.refresh(), launch { delay(500) }).joinAll()
      pulled = false
    }
  }
  val refreshable: @Composable (@Composable () -> Unit) -> Unit = { content ->
    RefreshBox(pulled || tab == Tab.Chapters && sources.refreshing, refresh, Modifier.fillMaxSize()) { content() }
  }
  val bar = TopAppBarDefaults.exitUntilCollapsedScrollBehavior()
  Hero(manga) {
    val scrolled =
      if (wide) left.value
      else if (whole.firstVisibleItemIndex == 0) whole.firstVisibleItemScrollOffset
      else Int.MAX_VALUE
    scrolled - bar.state.heightOffset
  }
  // The last row can be scrolled clear of the button.
  val below = if (resume == null) GUTTER else FAB_ROOM
  Column(Modifier.nestedScroll(bar.nestedScrollConnection)) {
    MediumFlexibleTopAppBar(
      { BarTitle(manga.title) { bar.state.collapsedFraction } },
      navigationIcon = { Back(panes, onChange) },
      actions = { Sizes(panes, onChange) },
      // `Color.Transparent` is a clear black, and would turn grey on its way.
      colors = TopAppBarDefaults.topAppBarColors(containerColor = MaterialTheme.colorScheme.surfaceContainer.copy(alpha = 0f)),
      scrollBehavior = bar,
    )
    if (wide)
      Row(Modifier.fillMaxSize().padding(horizontal = GUTTER), Arrangement.spacedBy(24.dp)) {
        Box(Modifier.weight(1f).verticalScroll(left).padding(vertical = GUTTER)) { facts() }
        Column(Modifier.weight(1f)) {
          switch(Modifier.padding(top = GUTTER, bottom = under))
          refreshable {
            LazyColumn(Modifier.fillMaxSize(), aside[tab.ordinal], PaddingValues(bottom = below), verticalArrangement = gap) {
              list()
              item("end", "end") { ListEnd(0.dp) }
            }
          }
        }
      }
    else
      refreshable {
        LazyColumn(Modifier.fillMaxSize(), whole, PaddingValues(GUTTER, GUTTER, GUTTER, below), verticalArrangement = gap) {
          item("facts", "facts") { facts() }
          item("switch", "switch") { switch(Modifier.padding(top = 24.dp, bottom = under)) }
          list()
          item("end", "end") { ListEnd(0.dp) }
        }
      }
  }
  resume?.let {
    Box(Modifier.fillMaxSize(), Alignment.BottomEnd) {
      val list = if (wide) aside[tab.ordinal] else whole
      ResumeButton(it, !list.canScrollBackward) {
        it.chapter?.let { chapter -> model.reader.open(chapter.id) } ?: run { choosing = true }
      }
    }
  }
}

private val FAB_ROOM = 88.dp

/** Folds once the page moves, as Material's do. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun ResumeButton(resume: Resume, atTop: Boolean, onClick: () -> Unit) {
  val icon = if (resume.chapter == null) Res.drawable.extension else Res.drawable.play_arrow
  ExtendedFloatingActionButton(
    text = {
      Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(resume.label)
        resume.badge?.let { Pill(it) }
      }
    },
    icon = { Icon(painterResource(icon), null) },
    onClick = onClick,
    modifier = Modifier.padding(GUTTER).semantics { contentDescription = resume.spoken },
    expanded = atTop,
  )
}

private val HERO = 360.dp

/** The bar draws its title twice; only the large one has room for two lines. */
@Composable
private fun BarTitle(title: String, collapsed: () -> Float) {
  val small = LocalTextStyle.current.fontSize <= MaterialTheme.typography.titleLarge.fontSize
  // Gone before the buttons' row cuts it.
  val fade = if (small) Modifier else Modifier.graphicsLayer { alpha = (1 - 3 * collapsed()).coerceIn(0f, 1f) }
  Text(title, fade, maxLines = if (small) 1 else 2, overflow = TextOverflow.Ellipsis)
}

/** The manga's art behind the bar and the cover, fading into the page. */
@Composable
private fun Hero(manga: MangaDetail, scrolled: () -> Float) {
  val page = MaterialTheme.colorScheme.surface
  Box(Modifier.fillMaxWidth().height(HERO).graphicsLayer { translationY = -scrolled().coerceIn(0f, size.height) }) {
    Cover(manga.banner ?: manga.cover, manga.color, Modifier.fillMaxSize().blur(4.dp))
    val fade = Brush.verticalGradient(0f to page.copy(alpha = 0.65f), 0.5f to page.copy(alpha = 0.7f), 1f to page)
    Box(Modifier.fillMaxSize().background(fade))
  }
}

/** Its cover shows the community figures, when AniList has any. */
@Composable
private fun Header(manga: MangaDetail, onFigures: (() -> Unit)?) {
  Row(horizontalArrangement = Arrangement.spacedBy(GUTTER), verticalAlignment = Alignment.Bottom) {
    val cover = Modifier.size(120.dp, 180.dp).clip(MaterialTheme.shapes.large)
    Cover(
      manga.cover,
      manga.color,
      if (onFigures == null) cover
      else
        cover
          .clickable(onClickLabel = "Show community figures", role = Role.Button, onClick = onFigures)
          .semantics { contentDescription = "Cover" },
    )
    Column(Modifier.weight(1f), Arrangement.spacedBy(8.dp)) {
      manga.author?.let { Fact(Res.drawable.person, it) }
      manga.publication?.let { Fact(manga.status?.icon ?: Res.drawable.calendar_today, it, manga.status?.color) }
      manga.kind?.let { Fact(Res.drawable.sell, it) }
      manga.country?.let { Fact(Res.drawable.language, it) }
      if (manga.titles.size > 1) Titles(manga.titles)
    }
  }
}

@Composable
private fun Fact(icon: DrawableResource, text: String, tint: Color? = null, modifier: Modifier = Modifier, lines: Int = 2) {
  val quiet = MaterialTheme.colorScheme.onSurfaceVariant
  Row(modifier, Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    Icon(painterResource(icon), null, Modifier.size(16.dp), tint ?: quiet)
    Text(
      text,
      color = quiet,
      maxLines = lines,
      overflow = TextOverflow.Ellipsis,
      style = MaterialTheme.typography.bodyMedium,
    )
  }
}

/** The other names in a line; all of them in its menu, each to copy. */
@Composable
private fun Titles(titles: List<TitleRow>) {
  // Its replacement has no way to hold a text on every system.
  @Suppress("DEPRECATION") val clipboard = LocalClipboardManager.current
  var open by remember { mutableStateOf(false) }
  Box {
    Fact(
      Res.drawable.translate,
      titles.drop(1).joinToString(" · ") { it.title },
      modifier =
        Modifier.clip(MaterialTheme.shapes.extraSmall)
          .clickable(onClickLabel = "Show every title", role = Role.Button) { open = true },
      lines = 1,
    )
    DropdownMenuPopup(open, { open = false }) {
      DropdownMenuGroup(MenuDefaults.groupShapes()) {
        titles.forEachIndexed { at, (label, title) ->
          DropdownMenuItem(
            onClick = {
              open = false
              clipboard.setText(AnnotatedString(title))
            },
            text = { Text(title) },
            shape = MenuDefaults.itemShape(at, titles.size).shape,
            trailingContent = { Icon(painterResource(Res.drawable.content_copy), "Copy") },
            supportingText = { Text(label) },
          )
        }
      }
    }
  }
}

private const val FOLDED = 3

@Composable
private fun Synopsis(text: String) {
  var whole by rememberSaveable { mutableStateOf(false) }
  var cut by remember { mutableStateOf(false) }
  Section("Synopsis") {
    SelectionContainer {
      Text(
        text,
        maxLines = if (whole) Int.MAX_VALUE else FOLDED,
        overflow = TextOverflow.Ellipsis,
        onTextLayout = { if (!whole) cut = it.hasVisualOverflow },
      )
    }
    if (cut) TextButton({ whole = !whole }) { Text(if (whole) "Less" else "More") }
  }
}

@Composable
private fun Genres(genres: List<String>) {
  Section("Genres") {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      genres.forEach {
        Surface(shape = MaterialTheme.shapes.small, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
          Text(it, Modifier.padding(12.dp, 6.dp), style = MaterialTheme.typography.labelLarge)
        }
      }
    }
  }
}

@Composable
private fun Section(title: String, content: @Composable () -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
    Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleMedium)
    content()
  }
}
