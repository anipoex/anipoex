package com.anipoex.ui.settings

import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.shell.Action
import com.anipoex.ui.shell.ListEnd

/** The widest a row of settings reads well. */
private val READABLE = 640.dp

/** A page of Settings: its bar, and a column in the middle of a wide window. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PageFrame(
  title: String,
  onBack: (() -> Unit)?,
  /** For rows that don't reach the edges. */
  sides: Dp = 0.dp,
  actions: @Composable RowScope.() -> Unit = {},
  list: LazyListState = rememberLazyListState(),
  /** Takes the place of the rows. */
  instead: (@Composable () -> Unit)? = null,
  rows: LazyListScope.() -> Unit,
) {
  val bar = TopAppBarDefaults.pinnedScrollBehavior()
  Column(Modifier.windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Horizontal))) {
    TopAppBar(
      { Text(title) },
      navigationIcon = { onBack?.let { Action(Res.drawable.arrow_back, "Back", it) } },
      actions = actions,
      scrollBehavior = bar,
    )
    if (instead != null) return@Column instead()
    BoxWithConstraints {
      // As padding, so that the wheel scrolls it from anywhere.
      val margin = maxOf(sides, (maxWidth - READABLE) / 2)
      LazyColumn(
        Modifier.fillMaxSize().nestedScroll(bar.nestedScrollConnection),
        list,
        PaddingValues(horizontal = margin),
      ) {
        rows()
        item("end") { ListEnd(0.dp) }
      }
    }
  }
}
