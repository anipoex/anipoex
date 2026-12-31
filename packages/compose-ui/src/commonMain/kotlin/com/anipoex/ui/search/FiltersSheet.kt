package com.anipoex.ui.search

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RangeSlider
import androidx.compose.material3.RangeSliderState
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import com.anipoex.shared.library.Publication
import com.anipoex.shared.search.Country
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.search.SearchRange
import com.anipoex.shared.search.Span
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.shell.AdaptiveSheet
import com.anipoex.ui.shell.Choices
import kotlin.math.roundToInt

private const val ANY = "Any"

/** Applies them as it closes: one search, not one for each touch. */
@Composable
internal fun FiltersSheet(params: SearchParams, onChange: (SearchParams) -> Unit, onDismiss: () -> Unit) {
  var draft by remember { mutableStateOf(params) }
  AdaptiveSheet({
    onDismiss()
    if (draft != params) onChange(draft)
  }) { close ->
    Column(
      Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = GUTTER),
      Arrangement.spacedBy(24.dp),
    ) {
      Row(verticalAlignment = Alignment.CenterVertically) {
        Text("Filters", Modifier.weight(1f).semantics { heading() }, style = MaterialTheme.typography.titleLarge)
        TextButton({ draft = draft.unfiltered() }) { Text("Clear all") }
      }
      Group("Publishing status") {
        Column(Modifier.selectableGroup(), Arrangement.spacedBy(ListItemDefaults.SegmentedGap)) {
          val all = listOf(null) + Publication.entries
          all.forEachIndexed { index, status ->
            SegmentedListItem(
              selected = status == draft.status,
              onClick = { draft = draft.copy(status = status) },
              shapes = ListItemDefaults.segmentedShapes(index, all.size),
              Modifier.semantics { role = Role.RadioButton },
            ) {
              Text(status?.label ?: ANY)
            }
          }
        }
      }
      Group("Country of origin") {
        Choices(
          listOf(null) + Country.entries,
          draft.country,
          { it?.code ?: ANY },
          spoken = { it?.label ?: ANY },
        ) {
          draft = draft.copy(country = it)
        }
      }
      YearRow(draft.year) { draft = draft.copy(year = it) }
      Group("Ranges") {
        SearchRange.entries.forEach { range -> RangeRow(range, draft[range]) { draft = draft.with(range, it) } }
      }
    }
    Button(close, Modifier.fillMaxWidth().padding(GUTTER)) { Text("Show results") }
  }
}

@Composable
private fun Group(title: String, content: @Composable () -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
    Text(
      title,
      Modifier.semantics { heading() },
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.titleSmall,
    )
    content()
  }
}

@Composable
private fun YearRow(year: Int?, onChange: (Int?) -> Unit) {
  var open by remember { mutableStateOf(false) }
  Box {
    SegmentedListItem(
      onClick = { open = true },
      shapes = ListItemDefaults.segmentedShapes(0, 1),
      Modifier.semantics { role = Role.DropdownList },
      trailingContent = { Text("${year ?: ANY}") },
    ) {
      Text("Year")
    }
    val years = remember { listOf(null) + SearchRange.Years.run { max downTo min } }
    PickMenu(open, { open = false }, years, year, { "${it ?: ANY}" }, onChange)
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun RangeRow(range: SearchRange, span: Span?, onChange: (Span?) -> Unit) {
  val said = range.label(span)
  val (from, to) = remember { MutableInteractionSource() to MutableInteractionSource() }
  val start = (span?.min ?: range.min).toFloat()
  val end = (span?.max ?: range.max).toFloat()
  val state =
    remember(range) { RangeSliderState(start, end, trackRange = range.min.toFloat()..range.max.toFloat()) }
  // As the slider without a state of its own does.
  state.startValue = start
  state.endValue = end
  Column {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
      Text(range.label, Modifier.weight(1f).semantics { contentDescription = "${range.label}, $said" })
      Text(
        said,
        Modifier.clearAndSetSemantics {},
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
      )
    }
    RangeSlider(
      state,
      { onChange(range.span(it.start.roundToInt(), it.endInclusive.roundToInt())) },
      startThumbInteractionSource = from,
      endThumbInteractionSource = to,
      startThumb = { SliderDefaults.Thumb(from, Modifier.says("${range.label} from", start)) },
      endThumb = { SliderDefaults.Thumb(to, Modifier.says("${range.label} to", end)) },
    )
  }
}

/** Without a state of its own, a thumb is read as a percentage. */
private fun Modifier.says(name: String, value: Float) = semantics {
  contentDescription = name
  stateDescription = "${value.roundToInt()}"
}
