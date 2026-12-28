package com.anipoex.ui.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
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
import androidx.compose.runtime.movableContentOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.layout.PanePreset
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.library.Library
import com.anipoex.ui.library.Cover
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.library.Message
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.open_in_full
import com.anipoex.ui.shell.Action

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun DetailPane(library: Library, details: Details, panes: Panes, manga: Int?, onChange: (Panes) -> Unit) {
  val lists by library.state.collectAsState()
  val detail by details.state.collectAsState()
  // Signed out, or still opening: whose manga it is isn't known.
  val open = manga.takeIf { lists.lists.isNotEmpty() }
  LaunchedEffect(open) { open?.let(details::open) }
  val page = detail.manga?.takeIf { it.id == open }

  Column {
    Bar(page?.title.orEmpty(), panes, manga != null, onChange)
    when {
      page != null -> key(page.id) { Page(library, details, detail, page, panes.detailIsWide) }
      open == null && !(manga != null && lists.loading) ->
        Box(Modifier.fillMaxSize(), Alignment.Center) { Text("Choose a manga") }
      detail.failed -> Failed(details)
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
  Message("Couldn't load this manga", "Check your connection and try again.", modifier) {
    Button({ details.retry() }) { Text("Retry") }
  }
}

@Composable
private fun Page(library: Library, details: Details, state: DetailState, manga: MangaDetail, wide: Boolean) {
  // Moved, not made again: a rotation or a resize must not close its sheet.
  val tracking = remember(library, details) { movableContentOf<MangaDetail> { Tracking(library, details, it) } }
  val about: @Composable () -> Unit = {
    if (state.failed) Failed(details, Modifier.fillMaxWidth())
    manga.synopsis?.let { Synopsis(it) }
    if (manga.genres.isNotEmpty()) Genres(manga.genres)
    if (manga.titles.size > 1) Titles(manga.titles)
  }
  Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
    if (wide)
      Row(Modifier.padding(GUTTER), Arrangement.spacedBy(24.dp)) {
        Column(Modifier.weight(1f), Arrangement.spacedBy(GUTTER)) {
          Header(manga)
          tracking(manga)
        }
        Column(Modifier.weight(1f), Arrangement.spacedBy(24.dp)) { about() }
      }
    else
      Column(Modifier.padding(GUTTER), Arrangement.spacedBy(24.dp)) {
        Header(manga)
        tracking(manga)
        about()
      }
  }
}

@Composable
private fun Header(manga: MangaDetail) {
  Row(horizontalArrangement = Arrangement.spacedBy(GUTTER)) {
    Cover(manga.cover, manga.color, Modifier.size(120.dp, 180.dp).clip(MaterialTheme.shapes.large))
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
