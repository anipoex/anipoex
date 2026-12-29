package com.anipoex.ui.community

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconToggleButton
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleResumeEffect
import com.anipoex.shared.community.ForumThread
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.community.OpenThreadState
import com.anipoex.shared.community.ThreadRow
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.notifications
import com.anipoex.ui.resources.notifications_active
import com.anipoex.ui.shell.AdaptiveSheet
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

/** Shows while a thread is open: its post, then its comments as a tree. */
@Composable
internal fun ThreadSheet(model: OpenThread) {
  val state by model.state.collectAsState()
  val thread = state.thread ?: return
  LifecycleResumeEffect(model) {
    model.front(true)
    onPauseOrDispose { model.front(false) }
  }
  AdaptiveSheet(model::close, state.writing.leaving) { close ->
    SheetTitle(thread.title, thread.commentsLabel) {
      Subscribe(thread, model::subscribe)
      IconButton(close) { Icon(painterResource(Res.drawable.close), "Close") }
    }
    Comments(state, model)
    ReplyField(state.writing, thread.locked, model)
  }
}

@Composable
private fun Subscribe(thread: ForumThread, onChange: (Boolean) -> Unit) {
  IconToggleButton(thread.subscribed, onChange) {
    Icon(
      painterResource(if (thread.subscribed) Res.drawable.notifications_active else Res.drawable.notifications),
      "Subscribe",
    )
  }
}

@Composable
private fun ColumnScope.Comments(state: OpenThreadState, model: OpenThread) {
  val list = rememberLazyListState()
  val scope = rememberCoroutineScope()
  val snackbars = remember { SnackbarHostState() }
  LaunchedEffect(model) { model.problems.collect { snackbars.showSnackbar(it) } }
  Box(Modifier.weight(1f)) {
    LazyColumn(Modifier.fillMaxSize(), list, PaddingValues(bottom = GUTTER)) {
      state.post?.let { item(it.key, "comment") { CommentRow(it, model) } }
      if (state.canJump || state.jumped)
        item("jump", "jump") {
          TextButton(if (state.canJump) model::jumpToLatest else model::fromStart, Modifier.padding(start = 4.dp)) {
            Text(if (state.canJump) "Jump to latest" else "Back to the start")
          }
        }
      items(state.comments.items, { it.key }, { if (it is ThreadRow.Fold) "fold" else "comment" }) {
        when (it) {
          is ThreadRow.Reply -> CommentRow(it, model)
          is ThreadRow.Fold -> FoldRow(it, model)
        }
      }
      item("end", "end") {
        ListEnd(
          state.comments,
          "comments",
          "No comments yet",
          "Nobody has commented on this thread.",
          onMore = model::more,
        )
      }
    }
    state.fresh?.let {
      FilledTonalButton(
        {
          model.seeFresh()
          scope.launch { list.animateScrollToItem(list.layoutInfo.totalItemsCount - 1) }
        },
        Modifier.align(Alignment.BottomCenter).padding(bottom = GUTTER).semantics { liveRegion = LiveRegionMode.Polite },
        elevation = ButtonDefaults.filledTonalButtonElevation(defaultElevation = 3.dp),
      ) {
        Text(it)
      }
    }
    SnackbarHost(snackbars, Modifier.align(Alignment.BottomCenter))
  }
}
