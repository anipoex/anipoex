package com.anipoex.ui.extensions

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Badge
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.text
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.extensions.Catalog
import com.anipoex.shared.extensions.Extension
import com.anipoex.ui.community.Avatar
import com.anipoex.ui.library.shade
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.download
import com.anipoex.ui.resources.language
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.update
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.open
import org.jetbrains.compose.resources.painterResource

/** Its main action at the end; a tap opens a menu with all of them. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun ExtensionRow(
  extension: Extension,
  catalog: Catalog,
  index: Int,
  count: Int,
  modifier: Modifier,
  onUninstall: () -> Unit,
) {
  var menu by remember { mutableStateOf(false) }
  val links = LocalUriHandler.current
  val colors = MaterialTheme.colorScheme
  val busy = extension.operation != null
  val install = { catalog.install(extension.pkg).let {} }
  val update = { catalog.update(extension.pkg).let {} }
  SegmentedListItem(
    onClick = { menu = true },
    shapes = ListItemDefaults.segmentedShapes(index, count),
    modifier.semantics { role = Role.Button },
    leadingContent = {
      Avatar(
        extension.name,
        extension.icon,
        shape = RoundedCornerShape(12.dp),
        letters = extension.initials,
        fill = shade(extension.tint(isSystemInDarkTheme())) ?: colors.primaryContainer,
        ink = colors.onSurface,
      )
    },
    supportingContent = { if (busy) Text(extension.details) else Badges(extension) },
    // The default is the page's own colour.
    colors = ListItemDefaults.segmentedColors(containerColor = colors.surfaceContainer),
    trailingContent = {
      when {
        busy -> LoadingIndicator(Modifier.size(24.dp))
        !extension.installed ->
          FilledTonalIconButton(install) {
            Icon(painterResource(Res.drawable.download), "Install ${extension.name}")
          }
        extension.hasUpdate ->
          Button(update, Modifier.semantics { contentDescription = "Update ${extension.name}" }) { Text("Update") }
        else -> Icon(painterResource(Res.drawable.more_vert), null)
      }
      val main =
        when {
          busy -> null
          !extension.installed -> Choice("Install", Res.drawable.download, pick = install)
          extension.hasUpdate -> Choice("Update", Res.drawable.update, pick = update)
          else -> null
        }
      val website = extension.website?.let { Choice("Open website", Res.drawable.language) { links.open(it) } }
      val remove = Choice("Uninstall", Res.drawable.delete, pick = onUninstall).takeIf { extension.installed && !busy }
      ActionMenu(menu, { menu = false }, listOfNotNull(main, website), listOfNotNull(remove))
    },
  ) {
    Text(extension.name, maxLines = 1, overflow = TextOverflow.Ellipsis)
  }
}

/** Its language, whether it is for adults and its version, read as one line. */
@Composable
private fun Badges(extension: Extension) {
  val colors = MaterialTheme.colorScheme
  Row(
    Modifier.clearAndSetSemantics { text = AnnotatedString(extension.details) },
    Arrangement.spacedBy(6.dp),
    Alignment.CenterVertically,
  ) {
    Badge(containerColor = colors.surfaceContainerHighest, contentColor = colors.onSurface) {
      Text(extension.language.code.uppercase())
    }
    if (extension.nsfw) Badge(containerColor = colors.error, contentColor = colors.onError) { Text("18+") }
    Badge(containerColor = colors.surfaceContainerHighest, contentColor = colors.onSurface) {
      Text(extension.versions, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
  }
}
