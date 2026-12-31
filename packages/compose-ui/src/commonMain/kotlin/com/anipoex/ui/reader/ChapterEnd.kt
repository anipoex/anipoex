package com.anipoex.ui.reader

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.reader.Ending
import com.anipoex.shared.reader.Reader
import com.anipoex.shared.reader.ReaderState
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.check_circle
import org.jetbrains.compose.resources.painterResource

/** Under the last page: what reading it saves, and where to go on. */
@Composable
internal fun ChapterEnd(state: ReaderState, reader: Reader) {
  val ending = state.ending
  val confirming = ending?.step == Ending.Step.Confirm
  // Clear of the page count.
  Column(Modifier.animateContentSize().padding(GUTTER, 32.dp, GUTTER, 80.dp), Arrangement.spacedBy(24.dp)) {
    Column(Modifier.semantics(mergeDescendants = true) { heading() }, Arrangement.spacedBy(4.dp)) {
      Text("END OF", color = MaterialTheme.colorScheme.onSurfaceVariant, style = MaterialTheme.typography.labelMedium)
      Text(state.name, style = MaterialTheme.typography.titleMedium)
    }
    if (ending != null && confirming)
      Card(MaterialTheme.colorScheme.surfaceContainer) {
        Said(ending)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          Button(reader::add, Modifier.weight(1f)) { Text("Add to list") }
          OutlinedButton(reader::notNow, Modifier.weight(1f)) { Text("Not now") }
        }
      }
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
      state.next?.let {
        // One main button at a time: the card above asks first.
        if (confirming) OutlinedButton(reader::next, Modifier.fillMaxWidth()) { Text(it) }
        else Button(reader::next, Modifier.fillMaxWidth()) { Text(it) }
      }
      OutlinedButton(reader::close, Modifier.fillMaxWidth()) { Text("Back to chapters") }
    }
    if (ending != null && !confirming)
      Card(MaterialTheme.colorScheme.secondaryContainer) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
          if (ending.step == Ending.Step.Saving) CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
          else Icon(painterResource(Res.drawable.check_circle), null)
          Column(Modifier.weight(1f), Arrangement.spacedBy(4.dp)) { Said(ending) }
          if (ending.step == Ending.Step.Saved)
            TextButton(reader::undo, Modifier.semantics { contentDescription = ending.spokenUndo }) { Text("Undo") }
        }
      }
  }
}

@Composable
private fun Said(ending: Ending) {
  Text(
    ending.title,
    Modifier.semantics { liveRegion = LiveRegionMode.Polite },
    style = MaterialTheme.typography.titleMedium,
  )
  if (ending.step == Ending.Step.Confirm) Text("Add it to your list?", style = MaterialTheme.typography.bodyMedium)
  Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    ending.changes.forEach { Text(it, style = MaterialTheme.typography.bodySmall) }
  }
}

@Composable
private fun Card(color: Color, content: @Composable ColumnScope.() -> Unit) =
  Surface(Modifier.fillMaxWidth(), MaterialTheme.shapes.large, color) {
    Column(Modifier.padding(16.dp), Arrangement.spacedBy(12.dp), content = content)
  }
