package com.anipoex.ui.library

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.anipoex.shared.sources.LibraryScan
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.browse_activity
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.refresh
import com.anipoex.ui.resources.select_check_box
import com.anipoex.ui.resources.stop
import com.anipoex.ui.resources.travel_explore
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.Titled
import org.jetbrains.compose.resources.painterResource

internal fun scanChoices(enabled: Boolean = true, scan: (everything: Boolean) -> Unit) =
  listOf(
    Choice("Scan for new chapters", Res.drawable.travel_explore, enabled) { scan(false) },
    Choice("Rescan everything", Res.drawable.refresh, enabled) { scan(true) },
  )

/** [onManage] is null where another menu has it. */
@Composable
internal fun MoreMenu(
  scan: LibraryScan,
  onActivity: () -> Unit,
  reading: Boolean,
  onSelect: () -> Unit,
  onManage: (() -> Unit)?,
) {
  val running by scan.state.collectAsState()
  var open by remember { mutableStateOf(false) }
  Box {
    IconButton({ open = true }) {
      Icon(
        painterResource(Res.drawable.more_vert),
        if (running == null) "More" else "More, scanning",
        tint = MaterialTheme.colorScheme.run { if (running == null) onSurfaceVariant else primary },
      )
    }
    ActionMenu(
      open,
      { open = false },
      listOfNotNull(
        Choice("Select", Res.drawable.select_check_box, pick = onSelect),
        onManage?.let(::manageLists),
      ),
      running?.let {
        Titled("Scanning ${it.done} of ${it.total}", listOf(
            Choice("Show activity", Res.drawable.browse_activity, pick = onActivity),
            Choice("Stop scan", Res.drawable.stop, pick = scan::stop),
          ))
      } ?: if (reading) Titled("Reading", scanChoices { scan.start(everything = it) }) else emptyList(),
    )
  }
}
