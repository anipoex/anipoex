package com.anipoex.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import com.anipoex.shared.RELEASE_NOTES
import com.anipoex.shared.SOURCE_CODE
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.article
import com.anipoex.ui.resources.code
import com.anipoex.ui.resources.info
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.shell.open
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

internal fun LazyListScope.about(version: String) {
  item("version") {
    ListItem(
      headlineContent = { Text("Version") },
      supportingContent = { Text(version) },
      leadingContent = { Icon(painterResource(Res.drawable.info), null) },
    )
  }
  item("notes") { LinkRow("Release notes", Res.drawable.article, RELEASE_NOTES) }
  item("code") { LinkRow("Source code", Res.drawable.code, SOURCE_CODE) }
}

@Composable
internal fun LinkRow(title: String, icon: DrawableResource, address: String) {
  val links = LocalUriHandler.current
  ListItem(
    headlineContent = { Text(title) },
    Modifier.clickable(onClickLabel = "Open in the browser") { links.open(address) },
    leadingContent = { Icon(painterResource(icon), null) },
    trailingContent = { Icon(painterResource(Res.drawable.open_in_new), null) },
  )
}
