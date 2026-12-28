package com.anipoex.ui.detail

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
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
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.LibraryState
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
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** Swaps between the overview and the field being edited, which saves on its own. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TrackingSheet(
  library: Library,
  details: Details,
  manga: MangaDetail,
  tracked: TrackingForm?,
  state: LibraryState,
  onDismiss: () -> Unit,
) {
  val form = tracked ?: TrackingForm()
  var editing by remember { mutableStateOf<TrackingField?>(null) }
  // The app's snackbar stays under the sheet.
  var problem by remember { mutableStateOf<String?>(null) }
  LaunchedEffect(library) { library.problems.collect { problem = it } }
  val sheet = rememberBottomSheetState(SheetValue.Hidden, setOf(SheetValue.Hidden, SheetValue.Expanded))
  val scope = rememberCoroutineScope()

  val back = { editing = null }
  fun save(next: TrackingForm) {
    problem = null
    library.save(manga.id, form, next)
    back()
  }

  ModalBottomSheet(onDismiss, sheetState = sheet) {
    NavigationBackHandler(
      rememberNavigationEventState(NavigationEventInfo.None),
      isBackEnabled = editing != null,
      onBackCompleted = back,
    )
    Column(Modifier.animateContentSize(MaterialTheme.motionScheme.defaultSpatialSpec())) {
      when (editing) {
        null ->
          Overview(manga.title, form, state, problem, removable = tracked != null, onEdit = { editing = it }) {
            library.remove(manga.id)
            scope.launch { sheet.hide() }.invokeOnCompletion { onDismiss() }
          }
        TrackingField.Status -> StatusField(form, manga, details, back, ::save)
        TrackingField.Progress -> ProgressField(form, manga, details, back, ::save)
        TrackingField.Score -> state.scale?.let { ScoreField(form.score, it, back) { score -> save(form.copy(score = score)) } }
        TrackingField.StartedAt -> DateField("Start date", form.startedAt, back) { save(form.copy(startedAt = it)) }
        TrackingField.CompletedAt -> DateField("Finish date", form.completedAt, back) { save(form.copy(completedAt = it)) }
        TrackingField.Lists -> ListsField(form.lists, state.names, back) { save(form.copy(lists = it)) }
      }
    }
  }
}

/** The entry's fields as a connected group, under the title and its menu. */
@Composable
private fun Overview(
  title: String,
  form: TrackingForm,
  state: LibraryState,
  problem: String?,
  removable: Boolean,
  onEdit: (TrackingField) -> Unit,
  onRemove: () -> Unit,
) {
  val none = "–"
  SheetTitle(title) { MoreActions(removable, onRemove) }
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
private fun MoreActions(removable: Boolean, onRemove: () -> Unit) {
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
  if (asking)
    AlertDialog(
      onDismissRequest = { asking = false },
      title = { Text("Remove from list?") },
      text = { Text("This action cannot be undone.") },
      dismissButton = { TextButton({ asking = false }) { Text("Cancel") } },
      confirmButton = {
        TextButton({
          asking = false
          onRemove()
        }) {
          Text("Remove")
        }
      },
    )
}

@Composable
internal fun SheetTitle(title: String, actions: @Composable RowScope.() -> Unit = {}) {
  Row(Modifier.padding(start = GUTTER, end = GUTTER, bottom = GUTTER), verticalAlignment = Alignment.CenterVertically) {
    Text(
      title,
      Modifier.weight(1f).semantics { heading() },
      maxLines = 2,
      overflow = TextOverflow.Ellipsis,
      style = MaterialTheme.typography.titleLarge,
    )
    actions()
  }
}
