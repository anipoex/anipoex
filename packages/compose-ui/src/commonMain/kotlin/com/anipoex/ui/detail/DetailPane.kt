package com.anipoex.ui.detail

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.community.Reviews
import com.anipoex.shared.community.Threads
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.layout.PanePreset
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.Library
import com.anipoex.ui.community.FiguresSheet
import com.anipoex.ui.community.NewThreadSheet
import com.anipoex.ui.community.ThreadSheet
import com.anipoex.ui.community.discussions
import com.anipoex.ui.community.reviews
import com.anipoex.ui.library.Cover
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.open_in_full
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.Choices
import com.anipoex.ui.shell.Message

/** All that the page of a manga reads and changes. */
internal class DetailModel(
  val library: Library,
  val details: Details,
  val reviews: Reviews,
  val threads: Threads,
  val openThread: OpenThread,
)

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun DetailPane(model: DetailModel, panes: Panes, manga: Int?, onChange: (Panes) -> Unit) {
  val lists by model.library.state.collectAsState()
  val detail by model.details.state.collectAsState()
  // Signed out, or still opening: whose manga it is isn't known.
  val open = manga.takeIf { lists.lists.isNotEmpty() }
  LaunchedEffect(open) { open?.let(model.details::open) }
  val page = detail.manga?.takeIf { it.id == open }

  Column {
    Bar(page?.title.orEmpty(), panes, manga != null, onChange)
    when {
      page != null -> key(page.id) { Page(model, detail, page, panes.detailIsWide) }
      open == null && !(manga != null && lists.loading) ->
        Message("Choose a manga", "Its details open here.")
      detail.failed -> Failed(model.details)
      else -> Box(Modifier.fillMaxSize(), Alignment.Center) { LoadingIndicator() }
    }
  }
}

@Composable
private fun Bar(title: String, panes: Panes, open: Boolean, onChange: (Panes) -> Unit) {
  val alone = panes.x == 0
  TopAppBar(
    title = { Text(title, maxLines = 1, overflow = TextOverflow.Ellipsis) },
    navigationIcon = { if (alone) Action(Res.drawable.arrow_back, "Back") { onChange(panes.back()) } },
    actions = {
      if (open && panes.fits && !alone) {
        Action(Res.drawable.open_in_full, "Full detail") { onChange(panes.preset(PanePreset.Detail)) }
        Action(Res.drawable.close, "Close detail") { onChange(panes.preset(PanePreset.Grid)) }
      }
    },
  )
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
  Discussions,
  Reviews,
}

@Composable
private fun Page(model: DetailModel, state: DetailState, manga: MangaDetail, wide: Boolean) {
  var tab by rememberSaveable { mutableStateOf(Tab.Reviews) }
  val reviews by model.reviews.state.collectAsState()
  val threads by model.threads.state.collectAsState()
  if (tab == Tab.Discussions) LaunchedEffect(manga.id) { model.threads.open(manga.id) }

  // Out of the layouts below: a rotation or a resize must not close them.
  var tracking by rememberSaveable { mutableStateOf(false) }
  var figures by rememberSaveable { mutableStateOf(false) }
  var starting by rememberSaveable { mutableStateOf(false) }
  if (starting)
    NewThreadSheet(model.threads, { starting = false }) {
      starting = false
      model.openThread.open(it)
    }
  ThreadSheet(model.openThread)
  if (tracking) TrackingSheet(model.library, model.details, manga) { tracking = false }
  if (figures) manga.community?.let { FiguresSheet(it) { figures = false } }

  val facts: @Composable () -> Unit = {
    Column(verticalArrangement = Arrangement.spacedBy(24.dp)) {
      Header(manga, manga.community?.let { { figures = true } })
      Tracking(model.library, manga) { tracking = true }
      if (state.failed) Failed(model.details, Modifier.fillMaxWidth())
      manga.synopsis?.let { Synopsis(it) }
      if (manga.genres.isNotEmpty()) Genres(manga.genres)
      if (manga.titles.size > 1) Titles(manga.titles)
    }
  }
  val switch: @Composable (Modifier) -> Unit = { modifier ->
    Box(modifier) { Choices(Tab.entries, tab, { it.name }) { tab = it } }
  }
  val list: LazyListScope.() -> Unit = {
    when (tab) {
      Tab.Discussions -> discussions(manga.id, threads, model.threads::sort, model.threads::more, { starting = true }, model.openThread::open)
      Tab.Reviews -> reviews(manga.id, reviews, model.reviews::more)
    }
  }
  val gap = Arrangement.spacedBy(ListItemDefaults.SegmentedGap)
  val whole = rememberLazyListState()
  val aside = Tab.entries.map { rememberLazyListState() }
  if (wide)
    Row(Modifier.fillMaxSize().padding(horizontal = GUTTER), Arrangement.spacedBy(24.dp)) {
      Box(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = GUTTER)) { facts() }
      Column(Modifier.weight(1f)) {
        switch(Modifier.padding(vertical = GUTTER))
        LazyColumn(Modifier.fillMaxSize(), aside[tab.ordinal], PaddingValues(bottom = GUTTER), verticalArrangement = gap, content = list)
      }
    }
  else
    LazyColumn(Modifier.fillMaxSize(), whole, PaddingValues(GUTTER), verticalArrangement = gap) {
      item("facts", "facts") { facts() }
      item("switch", "switch") { switch(Modifier.padding(top = 24.dp, bottom = GUTTER)) }
      list()
    }
}

/** Its cover shows the community figures, when AniList has any. */
@Composable
private fun Header(manga: MangaDetail, onFigures: (() -> Unit)?) {
  Row(horizontalArrangement = Arrangement.spacedBy(GUTTER)) {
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
    Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) {
      Text(manga.title, Modifier.semantics { heading() }, style = MaterialTheme.typography.titleLarge)
      listOfNotNull(manga.author, manga.publication, manga.origin).forEach {
        Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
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
private fun Titles(titles: List<TitleRow>) {
  Section("Titles") {
    SelectionContainer {
      Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        titles.forEach { (label, title) ->
          Column {
            Text(label, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
            Text(title)
          }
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
