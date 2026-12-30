package com.anipoex.ui.extensions

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.anipoex.shared.extensions.Catalog
import com.anipoex.shared.extensions.Repo
import com.anipoex.shared.extensions.removing
import com.anipoex.shared.extensions.trusting
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.add
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.content_copy
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.language
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.open
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

/** Where extensions come from: add, trust and remove them. */
@Composable
internal fun ReposSheet(catalog: Catalog, onDismiss: () -> Unit) {
  val state by catalog.state.collectAsState()
  val repos = state.repos
  var leaving by remember { mutableStateOf<Repo?>(null) }

  AdaptiveSheet(onDismiss) { close ->
    SheetTitle("Repositories") { Action(Res.drawable.close, "Close", close) }
    AddressField(catalog, Modifier.padding(horizontal = GUTTER))
    LazyColumn(
      contentPadding = PaddingValues(GUTTER),
      verticalArrangement = Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
    ) {
      if (repos.isEmpty()) item { NoRepos() }
      itemsIndexed(repos, { _, it -> it.indexUrl }) { index, repo ->
        val offered = remember(state, repo) { state.offered(repo) }
        RepoRow(repo, offered, index, repos.size) { leaving = repo }
      }
    }
  }
  leaving?.let {
    Ask(removing(it), { leaving = null }) {
      leaving = null
      catalog.removeRepo(it)
    }
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun AddressField(catalog: Catalog, modifier: Modifier) {
  var address by rememberSaveable { mutableStateOf("") }
  var problem by remember { mutableStateOf<String?>(null) }
  var busy by remember { mutableStateOf(false) }
  var found by remember { mutableStateOf<Repo?>(null) }
  val scope = rememberCoroutineScope()
  // The snackbar is behind the sheet.
  LaunchedEffect(catalog) { catalog.problems.collect { problem = it } }
  fun add() {
    if (busy || address.isBlank()) return
    busy = true
    scope.launch {
      val answer = catalog.find(address)
      found = answer.repo
      problem = answer.problem
      busy = false
    }
  }
  OutlinedTextField(
    address,
    {
      address = it
      problem = null
    },
    modifier.fillMaxWidth(),
    readOnly = busy,
    label = { Text("Repository URL") },
    trailingIcon = {
      IconButton(::add, enabled = address.isNotBlank() && !busy) {
        if (busy) LoadingIndicator(Modifier.size(24.dp)) else Icon(painterResource(Res.drawable.add), "Add repository")
      }
    },
    supportingText =
      problem?.let { { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Assertive }) } },
    isError = problem != null,
    keyboardOptions =
      KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Uri, imeAction = ImeAction.Done),
    keyboardActions = KeyboardActions { add() },
    singleLine = true,
  )
  found?.let {
    Ask(trusting(it), { found = null }) {
      found = null
      address = ""
      catalog.trust(it)
    }
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun RepoRow(repo: Repo, offered: String?, index: Int, count: Int, onRemove: () -> Unit) {
  var menu by remember { mutableStateOf(false) }
  val links = LocalUriHandler.current
  @Suppress("DEPRECATION") val clipboard = LocalClipboardManager.current
  SegmentedListItem(
    onClick = { menu = true },
    shapes = ListItemDefaults.segmentedShapes(index, count),
    Modifier.semantics { role = Role.Button },
    supportingContent = offered?.let { { Text(it) } },
    trailingContent = {
      Icon(painterResource(Res.drawable.more_vert), null)
      ActionMenu(
        menu,
        { menu = false },
        listOfNotNull(
          repo.website?.let { Choice("Open website", Res.drawable.language) { links.open(it) } },
          Choice("Copy URL", Res.drawable.content_copy) { clipboard.setText(AnnotatedString(repo.indexUrl)) },
        ),
        listOf(Choice("Remove", Res.drawable.delete, pick = onRemove)),
      )
    },
  ) {
    Text(repo.name)
  }
}

@Composable
private fun NoRepos() {
  Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    Text("No repositories", style = MaterialTheme.typography.titleMedium)
    Text(
      "Add one by its URL to browse its extensions.",
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodyMedium,
    )
  }
}
