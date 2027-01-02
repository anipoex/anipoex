package com.anipoex.ui.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.trackers.Tracker
import com.anipoex.shared.tracking.TrackingField
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.calendar_today
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.done_all
import com.anipoex.ui.resources.edit_note
import com.anipoex.ui.resources.list
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.star
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.trackers.AskLink
import com.anipoex.ui.trackers.LinkActions
import com.anipoex.ui.trackers.LinkRow
import com.anipoex.ui.trackers.SeriesPicker
import com.anipoex.ui.trackers.SignInForm
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** Swaps between the overview and the field being edited, which saves on its own. */
@Composable
internal fun TrackingSheet(
  library: Library,
  details: Details,
  tracker: Tracker,
  manga: MangaDetail,
  onDismiss: () -> Unit,
) {
  val state by library.state.collectAsState()
  val tracked = remember(manga.id, state.revision) { library.tracking(manga.id) }
  val form = tracked ?: TrackingForm()
  var editing by remember { mutableStateOf<TrackingField?>(null) }
  // The app's snackbar stays under the sheet.
  var problem by remember { mutableStateOf<String?>(null) }
  LaunchedEffect(library) { library.problems.collect { problem = it } }

  val site by tracker.state.collectAsState()
  val search by tracker.search.collectAsState()
  // A link of another manga can still be under way.
  val choice = tracker.choice.collectAsState().value?.takeIf { it.manga == manga.id }
  var signingIn by remember { mutableStateOf(false) }
  var said by remember { mutableStateOf<String?>(null) }
  LaunchedEffect(tracker, manga.id) {
    tracker.linked.collectLatest {
      said = it.text.takeIf { _ -> it.manga == manga.id }
      delay(4.seconds)
      said = null
    }
  }
  DisposableEffect(tracker) {
    onDispose {
      tracker.closeSearch()
      tracker.closeChoice()
    }
  }

  val back = {
    editing = null
    signingIn = false
    tracker.closeSearch()
    tracker.closeChoice()
  }
  fun save(next: TrackingForm) {
    problem = null
    library.save(manga.id, form, next)
    back()
  }

  choice?.question?.let { AskLink(it, tracker::closeChoice, tracker::keep) }
  AdaptiveSheet(onDismiss) { close ->
    NavigationBackHandler(
      rememberNavigationEventState(NavigationEventInfo.None),
      isBackEnabled = editing != null || signingIn || search != null,
      onBackCompleted = back,
    )
    val open = search
    if (signingIn) return@AdaptiveSheet SignInForm(tracker, back)
    if (open != null) return@AdaptiveSheet SeriesPicker(tracker, open, choice, back)
    when (editing) {
      null ->
        Overview(
          manga.title,
          form,
          state,
          problem,
          removable = tracked != null,
          note = tracker.removalNote(setOf(manga.id)),
          onEdit = { editing = it },
          onRemove = {
            library.remove(manga.id)
            close()
          },
        ) {
          val actions =
            LinkActions(
              signIn = { signingIn = true },
              choose = { tracker.choose(manga.id, manga.title) },
              send = { tracker.sendNow(manga.id) },
              change = { tracker.openSearch(manga.id, manga.title) },
              unlink = { tracker.unlink(manga.id, it) },
            )
          val top = Modifier.padding(top = 12.dp)
          LinkRow(site, manga.id, tracked != null, choice?.note ?: said, choice?.failed == true, actions, top)
        }
      TrackingField.Status -> StatusField(form, manga, details, back, ::save)
      TrackingField.Progress -> ProgressField(form, manga, details, back, ::save)
      TrackingField.Score -> state.scale?.let { ScoreField(form.score, it, back) { score -> save(form.copy(score = score)) } }
      TrackingField.StartedAt -> DateField("Start date", form.startedAt, back) { save(form.copy(startedAt = it)) }
      TrackingField.CompletedAt -> DateField("Finish date", form.completedAt, back) { save(form.copy(completedAt = it)) }
      TrackingField.Lists -> ListsField(form.lists, state.names, library::createList, back) { save(form.copy(lists = it)) }
    }
  }
}

/** The entry's fields as a connected group, under the title and its menu. */
@Composable
private fun ColumnScope.Overview(
  title: String,
  form: TrackingForm,
  state: LibraryState,
  problem: String?,
  removable: Boolean,
  note: String?,
  onEdit: (TrackingField) -> Unit,
  onRemove: () -> Unit,
  below: @Composable () -> Unit,
) {
  val none = "–"
  SheetTitle(title) { MoreActions(removable, note, onRemove) }
  Column(
    Modifier.verticalScroll(rememberScrollState()).padding(start = GUTTER, end = GUTTER, bottom = GUTTER),
    Arrangement.spacedBy(ListItemDefaults.SegmentedGap),
  ) {
    val inner = MaterialTheme.shapes.extraSmall
    val outer = MaterialTheme.shapes.large.topStart
    Cells {
      Cell("Status", Res.drawable.list, form.status?.label ?: none, inner.copy(topStart = outer), accent = true) {
        onEdit(TrackingField.Status)
      }
      Cell("Progress", Res.drawable.done_all, "${form.progress}", inner) { onEdit(TrackingField.Progress) }
      // Off until the account's scale is known: the same number means other things in each.
      Cell("Score", Res.drawable.star, state.scale?.label(form.score) ?: none, inner.copy(topEnd = outer), enabled = state.scale != null) {
        onEdit(TrackingField.Score)
      }
    }
    Cells {
      Cell("Started", Res.drawable.calendar_today, form.startedAt?.label ?: none, inner) { onEdit(TrackingField.StartedAt) }
      Cell("Finished", Res.drawable.calendar_today, form.completedAt?.label ?: none, inner) { onEdit(TrackingField.CompletedAt) }
    }
    Cells {
      val lists = form.lists.joinToString().ifEmpty { none }
      Cell("Custom lists", Res.drawable.edit_note, lists, inner.copy(bottomStart = outer, bottomEnd = outer)) {
        onEdit(TrackingField.Lists)
      }
    }
    below()
    problem?.let {
      Text(
        it,
        Modifier.padding(top = 12.dp).semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodyMedium,
      )
    }
  }
}

@Composable
private fun Cells(content: @Composable RowScope.() -> Unit) {
  Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(ListItemDefaults.SegmentedGap), content = content)
}

/** Its name always shown, the value under it. */
@Composable
private fun RowScope.Cell(
  label: String,
  icon: DrawableResource,
  value: String,
  shape: Shape,
  enabled: Boolean = true,
  accent: Boolean = false,
  onClick: () -> Unit,
) {
  val colors = MaterialTheme.colorScheme
  Surface(
    onClick,
    Modifier.weight(1f).semantics { role = Role.Button },
    enabled = enabled,
    shape = shape,
    color = if (accent) colors.secondaryContainer else colors.surfaceContainerHighest,
  ) {
    Column(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), Arrangement.spacedBy(2.dp)) {
      Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(painterResource(icon), null, Modifier.size(14.dp), colors.onSurfaceVariant)
        Text(label, color = colors.onSurfaceVariant, maxLines = 1, style = MaterialTheme.typography.labelMedium)
      }
      Text(
        value,
        color = if (enabled) colors.onSurface else colors.onSurfaceVariant,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.titleMedium,
      )
    }
  }
}

@Composable
private fun MoreActions(removable: Boolean, note: String?, onRemove: () -> Unit) {
  var open by remember { mutableStateOf(false) }
  var asking by remember { mutableStateOf(false) }
  IconButton({ open = true }) {
    Icon(painterResource(Res.drawable.more_vert), "More actions")
    DropdownMenuPopup(open, { open = false }) {
      DropdownMenuGroup(MenuDefaults.groupShapes()) {
        DropdownMenuItem(
          onClick = {
            open = false
            asking = true
          },
          text = { Text("Remove from list") },
          shape = MenuDefaults.standaloneItemShape,
          leadingIcon = { Icon(painterResource(Res.drawable.delete), null) },
          enabled = removable,
        )
      }
    }
  }
  if (asking) {
    val text = listOfNotNull("This action cannot be undone.", note).joinToString(" ")
    Ask(Confirm("Remove from list?", text, "Remove", "Cancel"), { asking = false }) {
      asking = false
      onRemove()
    }
  }
}

@Composable
internal fun SheetTitle(title: String, subtitle: String? = null, actions: @Composable RowScope.() -> Unit = {}) {
  Row(Modifier.padding(start = GUTTER, end = GUTTER, bottom = GUTTER), verticalAlignment = Alignment.CenterVertically) {
    Column(Modifier.weight(1f)) {
      Text(
        title,
        Modifier.semantics { heading() },
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
        style = MaterialTheme.typography.titleLarge,
      )
      subtitle?.let {
        Text(it, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
      }
    }
    actions()
  }
}
