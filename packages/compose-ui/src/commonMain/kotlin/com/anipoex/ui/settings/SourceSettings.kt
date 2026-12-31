package com.anipoex.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import com.anipoex.shared.extensions.DNS_NOTE
import com.anipoex.shared.extensions.Dns
import com.anipoex.shared.notices.NoticeOptions
import com.anipoex.shared.sources.SourceOptions
import com.anipoex.shared.sources.slowSkipLabel
import com.anipoex.shared.sources.slowSkips
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.dns
import com.anipoex.ui.resources.hourglass
import com.anipoex.ui.resources.manage_search
import com.anipoex.ui.resources.notifications
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.shell.MoveMenu
import org.jetbrains.compose.resources.painterResource

internal fun LazyListScope.noticeSettings(notices: NoticeOptions, onOn: (Boolean) -> Unit, onOpen: () -> Unit) {
  item("notices") {
    ListItem(
      headlineContent = { Text(notices.title) },
      Modifier.toggleable(notices.on, role = Role.Switch, onValueChange = onOn),
      supportingContent = { Text(notices.note) },
      leadingContent = { Icon(painterResource(Res.drawable.notifications), null) },
      trailingContent = { Switch(notices.on, null) },
    )
  }
  if (notices.on && notices.blocked) {
    item("notices-blocked") {
      ListItem(
        headlineContent = { Text("Open settings") },
        Modifier.clickable(role = Role.Button, onClick = onOpen),
        leadingContent = { Icon(painterResource(Res.drawable.open_in_new), null) },
      )
    }
  }
}

/** How a manga gets its source by itself. */
internal fun LazyListScope.sourceSettings(
  options: SourceOptions,
  dns: Dns?,
  onAutoPick: (Boolean) -> Unit,
  onSlowSkip: (seconds: Int) -> Unit,
  onDns: (Dns) -> Unit,
  onMove: (language: String, to: Int) -> Unit,
) {
  item("auto-pick") {
    ListItem(
      headlineContent = { Text("Auto-pick a source") },
      Modifier.toggleable(options.autoPick, role = Role.Switch, onValueChange = onAutoPick),
      supportingContent = { Text(options.autoPickNote) },
      leadingContent = { Icon(painterResource(Res.drawable.manage_search), null) },
      trailingContent = { Switch(options.autoPick, null) },
    )
  }
  item("slow-skip") {
    ChoiceRow(
      "Skip slow sources",
      options.slowSkipNote,
      Res.drawable.hourglass,
      slowSkips,
      options.slowSkip,
      ::slowSkipLabel,
      onSlowSkip,
    )
  }
  if (dns != null) {
    item("network") { Heading("Network") }
    item("dns") { ChoiceRow("DNS", DNS_NOTE, Res.drawable.dns, Dns.entries, dns, { it.label }, onDns) }
  }
  item("languages") { Heading("Languages") }
  itemsIndexed(options.languages, { _, it -> "language-${it.code}" }) { index, it ->
    ListItem(
      headlineContent = { Text(it.name) },
      Modifier.animateItem(),
      trailingContent =
        if (options.languages.size < 2) null else ({ MoveMenu(it.name, index, options.languages.lastIndex) { to -> onMove(it.code, to) } }),
    )
  }
  item("languages-note") { Note(options.languagesNote) }
}
