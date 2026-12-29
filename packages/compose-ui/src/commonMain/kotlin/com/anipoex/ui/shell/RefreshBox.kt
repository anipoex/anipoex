package com.anipoex.ui.shell

import androidx.compose.foundation.layout.BoxScope
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.material3.pulltorefresh.PullToRefreshDefaults
import androidx.compose.material3.pulltorefresh.rememberPullToRefreshState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput

/** Pull down to refresh. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun RefreshBox(
  refreshing: Boolean,
  onRefresh: () -> Unit,
  modifier: Modifier,
  enabled: Boolean = true,
  content: @Composable BoxScope.() -> Unit,
) {
  val pull = rememberPullToRefreshState()
  // A wheel never lets go, which left the indicator hanging.
  var pressed by remember { mutableStateOf(false) }
  PullToRefreshBox(
    refreshing,
    onRefresh,
    modifier.pointerInput(Unit) {
      awaitPointerEventScope {
        while (true) pressed = awaitPointerEvent(PointerEventPass.Initial).changes.any { it.pressed }
      }
    },
    pull,
    enabled = enabled && pressed,
    indicator = { PullToRefreshDefaults.LoadingIndicator(pull, refreshing, Modifier.align(Alignment.TopCenter)) },
    content = content,
  )
}
