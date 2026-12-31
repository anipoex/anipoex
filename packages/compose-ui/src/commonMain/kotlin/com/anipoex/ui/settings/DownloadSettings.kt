package com.anipoex.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.anipoex.shared.downloads.DOWNLOADS_NOTE
import com.anipoex.shared.downloads.DownloadPlace
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.downloads.QueueLine
import com.anipoex.shared.downloads.SaveTo
import com.anipoex.ui.downloads.choices
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.browse_activity
import com.anipoex.ui.resources.download
import com.anipoex.ui.resources.folder
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import org.jetbrains.compose.resources.painterResource

internal fun LazyListScope.downloadSettings(
  place: DownloadPlace,
  queue: QueueLine?,
  downloads: Downloads,
  onActivity: () -> Unit,
  pickFolder: () -> Unit,
) {
  queue?.let {
    item("downloads-queue") {
      var menu by remember { mutableStateOf(false) }
      ListItem(
        headlineContent = { Text("Queue") },
        Modifier.clickable(onClickLabel = "Actions", role = Role.Button) { menu = true },
        supportingContent = { Text(it.text) },
        leadingContent = { Icon(painterResource(Res.drawable.download), null) },
        trailingContent = {
          ActionMenu(
            menu,
            { menu = false },
            listOf(Choice("Show activity", Res.drawable.browse_activity, pick = onActivity)),
            downloads.choices(it.actions),
          )
        },
      )
    }
  }
  item("downloads-place") {
    ChoiceRow(
      "Save to",
      place.detail,
      Res.drawable.folder,
      SaveTo.entries,
      place.saveTo,
      { it.label },
    ) {
      if (!downloads.saveTo(it)) pickFolder()
    }
  }
  if (place.saveTo == SaveTo.Folder)
    item("downloads-folder") {
      ListItem(
        headlineContent = { Text("Folder") },
        trailingContent = { FilledTonalButton(pickFolder) { Text("Change") } },
      )
    }
  place.moving?.let {
    item("downloads-moving") {
      ListItem(headlineContent = { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Polite }) })
    }
  }
  item("downloads-note") { Note(DOWNLOADS_NOTE) }
}
