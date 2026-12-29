package com.anipoex.ui.extensions

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyGridState
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.anipoex.shared.extensions.ALL_LANGUAGES
import com.anipoex.shared.extensions.Catalog
import com.anipoex.shared.extensions.CatalogState
import com.anipoex.shared.extensions.Extension
import com.anipoex.shared.extensions.ExtensionFilter
import com.anipoex.shared.extensions.ExtensionSection
import com.anipoex.shared.extensions.uninstalling
import com.anipoex.ui.Shortcut
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_drop_down
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.package_2
import com.anipoex.ui.resources.update
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.ListEnd
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.PickChip
import com.anipoex.ui.shell.RefreshBox
import com.anipoex.ui.shell.SearchField
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

/** The narrowest a card reads well. */
private val CARD = 340.dp

/** The floating button and the gaps around it. */
private val UPDATE_ALL = 88.dp

internal class ExtensionsModel(val catalog: Catalog, val shortcuts: Flow<Shortcut>) {
  private var asked = false

  /** Loads the first time only: it starts the engine and reads every repository. */
  fun opened() {
    if (!asked) catalog.refresh()
    asked = true
  }
}

@Composable
internal fun ExtensionsPage(model: ExtensionsModel) {
  val catalog = model.catalog
  val state by catalog.state.collectAsState()
  var filter by rememberSaveable { mutableStateOf(ExtensionFilter.All) }
  var language by rememberSaveable { mutableStateOf<String?>(null) }
  var managing by rememberSaveable { mutableStateOf(false) }
  var leaving by remember { mutableStateOf<Extension?>(null) }
  val field = rememberTextFieldState()
  val search = field.text.toString()
  val sections = remember(state, filter, language, search) { state.sections(filter, language, search) }
  val grid = rememberLazyGridState()
  LaunchedEffect(model) { model.opened() }
  LaunchedEffect(grid) {
    snapshotFlow { Triple(filter, language, field.text.toString()) }.drop(1).collect { grid.requestScrollToItem(0) }
  }

  val scope = rememberCoroutineScope()
  var pulled by remember { mutableStateOf(false) }
  val refresh: () -> Unit = {
    scope.launch {
      pulled = true
      // An answer within a frame would leave the indicator hanging.
      joinAll(catalog.refresh(), launch { delay(500) })
      pulled = false
    }
  }
  val focus = remember { FocusRequester() }
  LaunchedEffect(model) {
    model.shortcuts.collect { if (it == Shortcut.Find) focus.requestFocus() else refresh() }
  }

  val scrolled by remember { derivedStateOf { grid.canScrollBackward } }
  val waiting = state.extensions.any { it.hasUpdate && it.operation == null }
  Box(Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))) {
    Column {
      val colors = MaterialTheme.colorScheme
      Column(
        Modifier.background(if (scrolled) colors.surfaceContainer else colors.surface)
          .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top))
      ) {
        Row(Modifier.padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
          SearchField(field, "Search extensions", scrolled, focus, Modifier.weight(1f))
          Action(Res.drawable.package_2, "Repositories") { managing = true }
        }
        Filters(state, filter, { filter = it }, language) { language = it }
      }
      RefreshBox(pulled, refresh, Modifier.weight(1f)) {
        if (sections.isNotEmpty())
          Sections(sections, state.loading && !pulled, if (waiting) UPDATE_ALL else 0.dp, grid, catalog) {
            leaving = it
          }
        else if (state.loading) Loading(Modifier.fillMaxSize())
        else if (state.repos.isEmpty() && state.extensions.isEmpty())
          Message(
            "No repositories",
            "Add an extension repository to browse extensions.",
            "Add a repository" to { managing = true },
          )
        else
          Message(
            "Nothing here",
            if (filter == ExtensionFilter.Updates && search.isBlank() && language == null)
              "Every extension is up to date."
            else "No extensions match this filter.",
            "Clear filters" to {
              filter = ExtensionFilter.All
              language = null
              field.clearText()
            },
          )
      }
    }
    if (waiting)
      ExtendedFloatingActionButton(
        text = { Text("Update all") },
        icon = { Icon(painterResource(Res.drawable.update), null) },
        onClick = { catalog.updateAll() },
        Modifier.align(Alignment.BottomEnd)
          .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Bottom))
          .padding(GUTTER)
          .semantics { contentDescription = "Update all" },
        expanded = !scrolled,
      )
  }

  if (managing) ReposSheet(catalog) { managing = false }
  leaving?.let {
    Ask(uninstalling(it), { leaving = null }) {
      leaving = null
      catalog.uninstall(it.pkg)
    }
  }
}

@Composable
private fun Sections(
  sections: List<ExtensionSection>,
  loading: Boolean,
  above: Dp,
  grid: LazyGridState,
  catalog: Catalog,
  onUninstall: (Extension) -> Unit,
) {
  BoxWithConstraints {
    val columns = (maxWidth / CARD).toInt().coerceAtLeast(1)
    val single = columns == 1
    LazyVerticalGrid(
      GridCells.Fixed(columns),
      Modifier.fillMaxSize(),
      grid,
      PaddingValues(horizontal = GUTTER),
      horizontalArrangement = Arrangement.spacedBy(8.dp),
      verticalArrangement = Arrangement.spacedBy(if (single) ListItemDefaults.SegmentedGap else 8.dp),
    ) {
      sections.forEach { section ->
        val all = section.extensions
        item(section.title, { GridItemSpan(maxLineSpan) }, "title") {
          Text(
            "${section.title} · ${all.size}",
            Modifier.padding(top = 16.dp, bottom = 8.dp).semantics { heading() },
            color = MaterialTheme.colorScheme.primary,
            style = MaterialTheme.typography.titleSmall,
          )
        }
        itemsIndexed(all, { _, it -> "pkg:${it.pkg}" }, contentType = { _, _ -> "extension" }) { index, it ->
          val (at, of) = if (single) index to all.size else 0 to 1
          ExtensionRow(it, catalog, at, of, Modifier.animateItem()) { onUninstall(it) }
        }
      }
      if (loading) item("loading", { GridItemSpan(maxLineSpan) }) { Loading(Modifier.fillMaxWidth().padding(GUTTER)) }
      item("end", { GridItemSpan(maxLineSpan) }) { ListEnd(above) }
    }
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Loading(modifier: Modifier) {
  Box(modifier, Alignment.Center) {
    LoadingIndicator(Modifier.semantics { contentDescription = "Loading extensions" })
  }
}

@Composable
private fun Filters(
  state: CatalogState,
  filter: ExtensionFilter,
  onFilter: (ExtensionFilter) -> Unit,
  language: String?,
  onLanguage: (String?) -> Unit,
) {
  Row(
    Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = GUTTER),
    Arrangement.spacedBy(8.dp),
  ) {
    Languages(state, language, onLanguage)
    ExtensionFilter.entries.forEach { PickChip(it.name, it == filter) { onFilter(it) } }
  }
}

@Composable
private fun Languages(state: CatalogState, chosen: String?, onChoose: (String?) -> Unit) {
  var open by remember { mutableStateOf(false) }
  val all =
    remember(state) {
      listOf(null to "Your languages", ALL_LANGUAGES to "All languages") + state.choices.map { it.code to it.name }
    }
  Box {
    PickChip(
      all.find { (code) -> code == chosen }?.second ?: chosen.orEmpty().uppercase(),
      chosen != null,
      { Icon(painterResource(Res.drawable.arrow_drop_down), "Change language") },
    ) {
      open = true
    }
    // There can be dozens, and only this menu scrolls.
    DropdownMenu(open, { open = false }) {
      all.forEach { (code, name) ->
        DropdownMenuItem(
          text = { Text(name) },
          onClick = {
            open = false
            onChoose(code)
          },
          Modifier.semantics { selected = code == chosen },
          trailingIcon = { if (code == chosen) Icon(painterResource(Res.drawable.check), null) },
        )
      }
    }
  }
}
