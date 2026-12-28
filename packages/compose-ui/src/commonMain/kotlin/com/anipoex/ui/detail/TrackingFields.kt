package com.anipoex.ui.detail

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.LinearWavyProgressIndicator
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.min
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.library.listNameError
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.ReadDates
import com.anipoex.shared.tracking.ScoreScale
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.shared.tracking.changeProgress
import com.anipoex.shared.tracking.changeStatus
import com.anipoex.shared.tracking.today
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.add
import com.anipoex.ui.resources.bookmark
import com.anipoex.ui.resources.cancel
import com.anipoex.ui.resources.menu_book
import com.anipoex.ui.resources.pause
import com.anipoex.ui.resources.remove
import com.anipoex.ui.resources.replay
import com.anipoex.ui.resources.sports_score
import com.anipoex.ui.resources.star
import com.anipoex.ui.resources.star_filled
import kotlin.math.roundToInt
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

private val ListStatus.icon
  get() =
    when (this) {
      ListStatus.Reading -> Res.drawable.menu_book
      ListStatus.Planning -> Res.drawable.bookmark
      ListStatus.Completed -> Res.drawable.sports_score
      ListStatus.Paused -> Res.drawable.pause
      ListStatus.Dropped -> Res.drawable.cancel
      ListStatus.Rereading -> Res.drawable.replay
    }

/** One field's own page: nothing is saved until OK. */
@Composable
private fun ColumnScope.Field(
  title: String,
  ready: Boolean,
  onCancel: () -> Unit,
  onConfirm: () -> Unit,
  effects: List<String> = emptyList(),
  onRemove: (() -> Unit)? = null,
  removable: Boolean = false,
  content: @Composable ColumnScope.() -> Unit,
) {
  SheetTitle(title)
  Column(Modifier.weight(1f, fill = false).fillMaxWidth().verticalScroll(rememberScrollState()), content = content)
  Column(
    Modifier.padding(horizontal = GUTTER).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
    Arrangement.spacedBy(4.dp),
  ) {
    effects.forEachIndexed { index, line ->
      Text(
        line,
        if (index == 0) Modifier.padding(top = 16.dp) else Modifier,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodySmall,
      )
    }
  }
  Row(Modifier.padding(GUTTER), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    onRemove?.let {
      TextButton(it, enabled = removable, colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)) {
        Text("Remove")
      }
    }
    Spacer(Modifier.weight(1f))
    TextButton(onCancel) { Text("Cancel") }
    Button(onConfirm, enabled = ready) { Text("OK") }
  }
}

/** Null while they load. */
@Composable
private fun readDates(details: Details, manga: Int): State<ReadDates?> =
  produceState(null, manga) { value = details.readDates(manga) }

@Composable
internal fun ColumnScope.StatusField(
  form: TrackingForm,
  manga: MangaDetail,
  details: Details,
  onCancel: () -> Unit,
  onSave: (TrackingForm) -> Unit,
) {
  val read by readDates(details, manga.id)
  var status by remember { mutableStateOf(form.status) }
  val change = form.changeStatus(status, manga.total, today(), read)
  Field("Status", change.ready, onCancel, { onSave(change.form) }, change.effects) {
    Column(Modifier.padding(horizontal = GUTTER).selectableGroup(), Arrangement.spacedBy(ListItemDefaults.SegmentedGap)) {
      ListStatus.entries.forEachIndexed { index, it ->
        SegmentedListItem(
          selected = status == it,
          onClick = { status = it },
          shapes = ListItemDefaults.segmentedShapes(index, ListStatus.entries.size),
          modifier = Modifier.semantics { role = Role.RadioButton },
          leadingContent = { Icon(painterResource(it.icon), null) },
        ) {
          Text(it.label)
        }
      }
    }
  }
}

@Composable
internal fun ColumnScope.ProgressField(
  form: TrackingForm,
  manga: MangaDetail,
  details: Details,
  onCancel: () -> Unit,
  onSave: (TrackingForm) -> Unit,
) {
  val read by readDates(details, manga.id)
  var progress by remember { mutableIntStateOf(form.progress) }
  // Emptied to type another number, which isn't a zero.
  var blank by remember { mutableStateOf(false) }
  val total = manga.total
  fun step(to: Int) {
    blank = false
    progress = to.coerceAtMost(total ?: to)
  }
  val change = form.changeProgress(progress, total, today(), read)
  Field("Progress", change.ready && !blank, onCancel, { onSave(change.form) }, change.effects.takeUnless { blank }.orEmpty()) {
    Column(Modifier.fillMaxWidth().padding(horizontal = GUTTER), horizontalAlignment = Alignment.CenterHorizontally) {
      BasicTextField(
        if (blank) "" else "$progress",
        { text ->
          val typed = text.filter { it in '0'..'9' }.take(5).toIntOrNull()
          blank = typed == null
          if (typed != null) progress = typed.coerceAtMost(total ?: typed)
        },
        Modifier.fillMaxWidth().semantics { contentDescription = "Chapters read" },
        textStyle =
          MaterialTheme.typography.displayLarge.copy(color = MaterialTheme.colorScheme.onSurface, textAlign = TextAlign.Center),
        cursorBrush = SolidColor(MaterialTheme.colorScheme.primary),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
        singleLine = true,
      )
      Caption(if (total == null) "chapters read" else "of $total chapters")
      Row(Modifier.padding(vertical = 16.dp), Arrangement.spacedBy(12.dp)) {
        FilledTonalIconButton(
          { step(progress - 1) },
          Modifier.size(IconButtonDefaults.mediumContainerSize()),
          enabled = progress > 0,
        ) {
          Icon(painterResource(Res.drawable.remove), "One chapter less")
        }
        FilledIconButton(
          { step(progress + 1) },
          Modifier.size(IconButtonDefaults.mediumContainerSize(IconButtonDefaults.IconButtonWidthOption.Wide)),
          enabled = total == null || progress < total,
        ) {
          Icon(painterResource(Res.drawable.add), "One chapter more")
        }
      }
      total?.let {
        LinearWavyProgressIndicator(
          { (progress.toFloat() / it).coerceAtMost(1f) },
          Modifier.fillMaxWidth(),
          trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
          waveSpeed = 0.dp,
        )
      }
    }
  }
}

@Composable
internal fun ColumnScope.ScoreField(before: Double, scale: ScoreScale, onCancel: () -> Unit, onSave: (Double) -> Unit) {
  var score by remember { mutableDoubleStateOf(before) }
  Field("Score", score != before, onCancel, { onSave(score) }, onRemove = { onSave(0.0) }, removable = before > 0) {
    Column(Modifier.fillMaxWidth().padding(horizontal = GUTTER), horizontalAlignment = Alignment.CenterHorizontally) {
      Text(scale.label(score), style = MaterialTheme.typography.displayLarge)
      Caption("out of ${scale.max}")
      ScoreSlider(score, scale) { score = it }
    }
  }
}

/** A slider, drawn as stars up to ten. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ScoreSlider(score: Double, scale: ScoreScale, onChange: (Double) -> Unit) {
  val perStep = (1 / scale.step).roundToInt()
  val modifier =
    Modifier.semantics {
      contentDescription = "Score"
      stateDescription = if (score > 0) "${scale.label(score)} of ${scale.max}" else "No score"
    }
  val change = { value: Float -> onChange((value * perStep).roundToInt() / perStep.toDouble()) }
  val range = 0f..scale.max.toFloat()
  if (scale.max > 10) return Slider(score.toFloat(), change, modifier, valueRange = range)
  BoxWithConstraints(Modifier.fillMaxWidth(), Alignment.Center) {
    // An empty place before the first star is no score; one after it keeps them centered.
    val star = min(maxWidth / (scale.max + 2), 48.dp)
    val state = remember(scale) { SliderState(score.toFloat(), scale.max * perStep - 1, range) }
    state.value = score.toFloat()
    Slider(
      state,
      change,
      modifier.offset(x = -star / 2).width(star * (scale.max + 1)),
      thumb = { Spacer(Modifier.size(star, 48.dp)) },
      track = {
        Row(Modifier.fillMaxWidth().offset(x = star / 2)) {
          repeat(scale.max) { Star((score - it).coerceIn(0.0, 1.0).toFloat(), Modifier.size(star)) }
        }
      },
    )
  }
}

@Composable
private fun Star(filled: Float, modifier: Modifier) {
  Box(modifier.padding(2.dp)) {
    Icon(painterResource(Res.drawable.star), null, Modifier.matchParentSize(), MaterialTheme.colorScheme.outline)
    Icon(
      painterResource(Res.drawable.star_filled),
      null,
      Modifier.matchParentSize().drawWithContent { clipRect(right = size.width * filled) { this@drawWithContent.drawContent() } },
      MaterialTheme.colorScheme.primary,
    )
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun ColumnScope.DateField(title: String, before: Day?, onCancel: () -> Unit, onSave: (Day?) -> Unit) {
  val state = rememberDatePickerState(before?.utcMillis)
  val day = state.selectedDateMillis?.let(::utcDay)
  Field(title, day != null && day != before, onCancel, { onSave(day) }, onRemove = { onSave(null) }, removable = before != null) {
    DatePicker(state, title = null, headline = null, showModeToggle = false)
  }
}

@Composable
internal fun ColumnScope.ListsField(
  before: List<String>,
  names: List<String>,
  onCreate: suspend (String) -> String?,
  onCancel: () -> Unit,
  onSave: (List<String>) -> Unit,
) {
  var chosen by remember { mutableStateOf(before.toSet()) }
  Field("Custom lists", chosen != before.toSet(), onCancel, { onSave(names.filter { it in chosen }) }) {
    Column(Modifier.padding(horizontal = GUTTER), Arrangement.spacedBy(ListItemDefaults.SegmentedGap)) {
      if (names.isEmpty()) Caption("No custom lists yet")
      names.forEachIndexed { index, name ->
        SegmentedListItem(
          checked = name in chosen,
          onCheckedChange = { chosen = if (it) chosen + name else chosen - name },
          shapes = ListItemDefaults.segmentedShapes(index, names.size),
          leadingContent = { Checkbox(name in chosen, null) },
        ) {
          Text(name)
        }
      }
      NewListField(names, onCreate) { chosen = chosen + it }
    }
  }
}

/** [onCreate] answers why it couldn't, or null. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun NewListField(names: List<String>, onCreate: suspend (String) -> String?, onCreated: (String) -> Unit) {
  var name by remember { mutableStateOf("") }
  var problem by remember { mutableStateOf<String?>(null) }
  var busy by remember { mutableStateOf(false) }
  val scope = rememberCoroutineScope()
  fun create() {
    if (busy) return
    problem = listNameError(name, names)
    if (problem != null) return
    busy = true
    scope.launch {
      problem = onCreate(name)
      if (problem == null) {
        onCreated(name.trim())
        name = ""
      }
      busy = false
    }
  }
  OutlinedTextField(
    name,
    {
      name = it
      problem = null
    },
    Modifier.fillMaxWidth().padding(top = 8.dp),
    readOnly = busy,
    label = { Text("New list") },
    trailingIcon = {
      IconButton(::create, enabled = name.isNotBlank() && !busy) {
        if (busy) LoadingIndicator(Modifier.size(24.dp)) else Icon(painterResource(Res.drawable.add), "Create list")
      }
    },
    supportingText = problem?.let { { Text(it) } },
    isError = problem != null,
    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
    keyboardActions = KeyboardActions { create() },
    singleLine = true,
  )
}

@Composable
private fun Caption(text: String) {
  Text(text, color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.bodyMedium)
}
