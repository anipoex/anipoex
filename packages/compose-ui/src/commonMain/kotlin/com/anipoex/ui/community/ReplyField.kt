package com.anipoex.ui.community

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.InputTransformation
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.delete
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.LONGEST_COMMENT
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.community.SendStatus
import com.anipoex.shared.community.Target
import com.anipoex.shared.community.Writing
import com.anipoex.shared.community.wrapSpoiler
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.edit
import com.anipoex.ui.resources.lock
import com.anipoex.ui.resources.reply
import com.anipoex.ui.resources.send
import com.anipoex.ui.resources.visibility_off
import org.jetbrains.compose.resources.painterResource

internal val SENTENCES = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences)

/** Cuts what goes past AniList's limit; `maxLength` would refuse a whole paste. */
internal fun longest(length: Int) = InputTransformation { if (this.length > length) delete(length, this.length) }

@Composable
internal fun ReplyField(writing: Writing, locked: Boolean, thread: OpenThread) {
  if (locked) return Locked()
  val field = rememberTextFieldState()
  val focus = remember { FocusRequester() }
  LaunchedEffect(writing.fill.turn) { if (writing.fill.turn > 0) field.setTextAndPlaceCursorAtEnd(writing.fill.text) }
  LaunchedEffect(field) { snapshotFlow { field.text.toString() }.collect(thread::draft) }
  LaunchedEffect(writing.focus) { if (writing.focus > 0) focus.requestFocus() }

  val target = writing.target
  val editing = target is Target.Edit
  val hint =
    when (target) {
      Target.Thread -> "Add a comment"
      is Target.Reply -> "Reply to ${target.name}"
      is Target.Edit -> "Edit your comment"
    }
  Column(Modifier.fillMaxWidth().padding(vertical = 8.dp)) {
    if (target != Target.Thread) Aim(target, thread::cancel)
    Row(Modifier.padding(horizontal = 8.dp), Arrangement.spacedBy(4.dp), Alignment.Bottom) {
      // Centers the buttons on the field's last line.
      val lift = Modifier.padding(bottom = 4.dp)
      IconButton(
        {
          val marked = wrapSpoiler(field.text.toString(), field.selection.start, field.selection.end)
          field.edit {
            replace(0, length, marked.text)
            selection = TextRange(marked.cursor)
          }
          focus.requestFocus()
        },
        lift,
      ) {
        Icon(painterResource(Res.drawable.visibility_off), "Add a spoiler")
      }
      OutlinedTextField(
        field,
        Modifier.weight(1f).focusRequester(focus).semantics { contentDescription = hint },
        placeholder = { Text(hint, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        inputTransformation = remember { longest(LONGEST_COMMENT) },
        keyboardOptions = SENTENCES,
        lineLimits = TextFieldLineLimits.MultiLine(1, 6),
        shape = MaterialTheme.shapes.extraLarge,
      )
      FilledIconButton(thread::send, lift, enabled = writing.canSend) {
        when {
          writing.status == SendStatus.Sending ->
            CircularProgressIndicator(Modifier.size(20.dp).semantics { contentDescription = "Sending" }, strokeWidth = 2.dp)
          editing -> Icon(painterResource(Res.drawable.check), "Save")
          else -> Icon(painterResource(Res.drawable.send), "Send")
        }
      }
    }
    if (writing.status == SendStatus.Failed)
      Row(Modifier.padding(horizontal = GUTTER), verticalAlignment = Alignment.CenterVertically) {
        Text(
          "Not sent.",
          Modifier.semantics { liveRegion = LiveRegionMode.Polite },
          color = MaterialTheme.colorScheme.error,
          style = MaterialTheme.typography.bodySmall,
        )
        TextButton(thread::send, enabled = writing.canSend) { Text("Retry") }
      }
  }
}

/** Which comment the field is about, and the way back to the thread. */
@Composable
private fun Aim(target: Target, onCancel: () -> Unit) {
  val editing = target is Target.Edit
  val quiet = MaterialTheme.colorScheme.onSurfaceVariant
  Row(Modifier.padding(start = GUTTER, end = 8.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    Icon(painterResource(if (editing) Res.drawable.edit else Res.drawable.reply), null, Modifier.size(16.dp), quiet)
    Text(
      if (target is Target.Reply) "Replying to ${target.name}" else "Editing your comment",
      Modifier.weight(1f),
      color = quiet,
      maxLines = 1,
      overflow = TextOverflow.Ellipsis,
      style = MaterialTheme.typography.labelLarge,
    )
    IconButton(onCancel) { Icon(painterResource(Res.drawable.close), if (editing) "Cancel editing" else "Cancel reply") }
  }
}

@Composable
private fun Locked() {
  val quiet = MaterialTheme.colorScheme.onSurfaceVariant
  Row(Modifier.padding(horizontal = GUTTER, vertical = 12.dp), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    Icon(painterResource(Res.drawable.lock), null, Modifier.size(16.dp), quiet)
    Text(
      "This thread is locked. You can read it but not reply.",
      color = quiet,
      style = MaterialTheme.typography.bodyMedium,
    )
  }
}
