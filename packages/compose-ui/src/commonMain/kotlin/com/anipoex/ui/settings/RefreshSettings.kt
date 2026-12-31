package com.anipoex.ui.settings

import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import com.anipoex.shared.settings.RefreshOptions
import com.anipoex.shared.settings.refreshLabel
import com.anipoex.shared.settings.refreshMinutes
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.hourglass
import com.anipoex.ui.resources.refresh
import org.jetbrains.compose.resources.painterResource

/** When the list is asked of AniList again. */
internal fun LazyListScope.refreshSettings(
  options: RefreshOptions,
  onOpen: (Boolean) -> Unit,
  onMinutes: (Int) -> Unit,
) {
  item("anilist") { Heading("AniList list") }
  item("refresh-on-open") {
    ListItem(
      headlineContent = { Text("Refresh when opening") },
      Modifier.toggleable(options.onOpen, role = Role.Switch, onValueChange = onOpen),
      supportingContent = { Text(options.onOpenNote) },
      leadingContent = { Icon(painterResource(Res.drawable.refresh), null) },
      trailingContent = { Switch(options.onOpen, null) },
    )
  }
  if (options.onOpen) item("refresh-minutes") {
    ChoiceRow(
      "Refresh after",
      options.minutesNote,
      Res.drawable.hourglass,
      refreshMinutes,
      options.minutes,
      ::refreshLabel,
      onMinutes,
    )
  }
}
