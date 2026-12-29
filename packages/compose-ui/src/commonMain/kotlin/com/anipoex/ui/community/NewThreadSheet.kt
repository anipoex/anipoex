package com.anipoex.ui.community

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.ForumThread
import com.anipoex.shared.community.LONGEST_POST
import com.anipoex.shared.community.LONGEST_TITLE
import com.anipoex.shared.community.Threads
import com.anipoex.shared.community.leavingNewThread
import com.anipoex.shared.community.threadProblem
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.close
import com.anipoex.ui.shell.AdaptiveSheet
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

@Composable
internal fun NewThreadSheet(threads: Threads, onDismiss: () -> Unit, onPosted: (ForumThread) -> Unit) {
  val titleField = rememberTextFieldState()
  val postField = rememberTextFieldState()
  var sending by remember { mutableStateOf(false) }
  var failed by remember { mutableStateOf(false) }
  val scope = rememberCoroutineScope()
  val title = titleField.text.toString()
  val post = postField.text.toString()
  val problem = threadProblem(title, post)
  fun send() {
    sending = true
    failed = false
    scope.launch {
      val thread = threads.start(title, post)
      sending = false
      if (thread == null) failed = true else onPosted(thread)
    }
  }

  AdaptiveSheet(onDismiss, leavingNewThread(title, post, sending)) { close ->
    SheetTitle("New thread") {
      Button(::send, enabled = problem == null && !sending) { Text(if (sending) "Posting…" else "Post") }
      IconButton(close) { Icon(painterResource(Res.drawable.close), "Close") }
    }
    Column(
      Modifier.verticalScroll(rememberScrollState()).padding(start = GUTTER, end = GUTTER, bottom = GUTTER),
      Arrangement.spacedBy(12.dp),
    ) {
      OutlinedTextField(
        titleField,
        Modifier.fillMaxWidth(),
        enabled = !sending,
        label = { Text("Title") },
        inputTransformation = remember { longest(LONGEST_TITLE) },
        keyboardOptions = SENTENCES.copy(imeAction = ImeAction.Next),
        lineLimits = TextFieldLineLimits.SingleLine,
      )
      OutlinedTextField(
        postField,
        Modifier.fillMaxWidth(),
        enabled = !sending,
        label = { Text("Post") },
        inputTransformation = remember { longest(LONGEST_POST) },
        keyboardOptions = SENTENCES,
        lineLimits = TextFieldLineLimits.MultiLine(6, 8),
      )
      // Keeps its line when empty, so the fields don't move.
      Text(
        if (failed) "Couldn't post the thread. Try again." else problem.takeIf { title.isNotEmpty() || post.isNotEmpty() }.orEmpty(),
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = if (failed) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodySmall,
      )
    }
  }
}
