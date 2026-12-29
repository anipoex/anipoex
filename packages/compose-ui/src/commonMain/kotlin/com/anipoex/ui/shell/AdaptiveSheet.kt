package com.anipoex.ui.shell

import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialogDefaults
import androidx.compose.material3.BasicAlertDialog
import androidx.compose.material3.BottomSheetDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.SheetValue
import androidx.compose.material3.Surface
import androidx.compose.material3.rememberBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.movableContentOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.layout.isCompact
import kotlinx.coroutines.launch

/**
 * A bottom sheet on phones and a dialog on wider windows, as Material keeps
 * the first for phones. [content] gets what closes it, and [leaving] is asked
 * before anything does.
 *
 * @see <a href="https://m3.material.io/components/bottom-sheets/guidelines">Bottom sheets</a>
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun AdaptiveSheet(
  onDismiss: () -> Unit,
  leaving: Confirm? = null,
  content: @Composable ColumnScope.(close: () -> Unit) -> Unit,
) {
  val risk by rememberUpdatedState(leaving)
  var asking by remember { mutableStateOf<Confirm?>(null) }
  var sure by remember { mutableStateOf(false) }
  val mayClose = remember {
    {
      if (!sure) asking = risk
      sure || risk == null
    }
  }
  val latest by rememberUpdatedState(content)
  val kept = remember {
    movableContentOf<() -> Unit> { close ->
      Column(Modifier.animateContentSize(MaterialTheme.motionScheme.defaultSpatialSpec())) { latest(close) }
      asking?.let {
        Ask(it, { asking = null }) {
          asking = null
          sure = true
          close()
        }
      }
    }
  }
  if (isBottomSheet()) {
    // Always whole: half open, it hides its last rows.
    val sheet =
      rememberBottomSheetState(
        SheetValue.Hidden,
        setOf(SheetValue.Hidden, SheetValue.Expanded),
        remember { { it != SheetValue.Hidden || mayClose() } },
      )
    val scope = rememberCoroutineScope()
    val close: () -> Unit = {
      if (mayClose()) scope.launch { sheet.hide() }.invokeOnCompletion { onDismiss() }
    }
    ModalBottomSheet(onDismiss, sheetState = sheet, containerColor = sheetColor) {
      kept(close)
    }
  } else {
    val close = { if (mayClose()) onDismiss() }
    BasicAlertDialog(close) {
      Surface(shape = AlertDialogDefaults.shape, color = sheetColor) {
        Column(Modifier.padding(top = 24.dp)) { kept(close) }
      }
    }
  }
}

/** For what paints its own background inside the sheet. */
@OptIn(ExperimentalMaterial3Api::class)
internal val sheetColor
  @Composable get() = if (isBottomSheet()) BottomSheetDefaults.ContainerColor else AlertDialogDefaults.containerColor

@Composable
private fun isBottomSheet(): Boolean {
  val window = LocalWindowInfo.current.containerDpSize
  return isCompact(window.width.value.toInt(), window.height.value.toInt())
}
