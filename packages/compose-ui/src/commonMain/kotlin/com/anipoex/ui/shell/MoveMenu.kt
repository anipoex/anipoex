package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_downward
import com.anipoex.ui.resources.arrow_upward
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.vertical_align_top

/** Material has no drag to reorder a list. */
@Composable
internal fun MoveMenu(name: String, at: Int, last: Int, onMove: (to: Int) -> Unit) {
  var open by remember { mutableStateOf(false) }
  Box {
    Action(Res.drawable.more_vert, "Move $name") { open = true }
    ActionMenu(
      open,
      { open = false },
      listOf(
        Choice("Move up", Res.drawable.arrow_upward, at > 0) { onMove(at - 1) },
        Choice("Move down", Res.drawable.arrow_downward, at < last) { onMove(at + 1) },
        Choice("Move to top", Res.drawable.vertical_align_top, at > 0) { onMove(0) },
      ),
    )
  }
}
