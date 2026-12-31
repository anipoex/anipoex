package com.anipoex.ui.settings

import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Badge
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.activity.unsent
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.settings.SettingsGroup
import com.anipoex.shared.settings.SettingsPage
import com.anipoex.ui.community.Avatar
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.browse_activity
import com.anipoex.ui.resources.download
import com.anipoex.ui.resources.home
import com.anipoex.ui.resources.info
import com.anipoex.ui.resources.manage_search
import com.anipoex.ui.resources.palette
import com.anipoex.ui.resources.person
import com.anipoex.ui.resources.sync
import com.anipoex.ui.resources.trending_up
import org.jetbrains.compose.resources.painterResource

private val SettingsPage.icon
  get() =
    when (this) {
      SettingsPage.Account -> Res.drawable.person
      SettingsPage.Activity -> Res.drawable.browse_activity
      SettingsPage.Stats -> Res.drawable.trending_up
      SettingsPage.Appearance -> Res.drawable.palette
      SettingsPage.Home -> Res.drawable.home
      SettingsPage.Sync -> Res.drawable.sync
      SettingsPage.Sources -> Res.drawable.manage_search
      SettingsPage.Downloads -> Res.drawable.download
      SettingsPage.About -> Res.drawable.info
    }

/** Every page of Settings with what it is set to; [badge] is of Activity. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun SettingsIndexPage(
  session: SessionState,
  values: Map<SettingsPage, String>,
  badge: Int,
  list: LazyListState,
  onOpen: (SettingsPage) -> Unit,
) {
  @Composable
  fun Row(
    page: SettingsPage,
    at: Int,
    of: Int,
    title: String,
    line: String?,
    problem: Boolean = false,
    icon: @Composable () -> Unit = { Icon(painterResource(page.icon), null) },
  ) =
    SegmentedListItem(
      onClick = { onOpen(page) },
      shapes = ListItemDefaults.segmentedShapes(at, of),
      Modifier.padding(bottom = ListItemDefaults.SegmentedGap).semantics { role = Role.Button },
      colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh),
      leadingContent = icon,
      supportingContent =
        line?.takeIf { it.isNotEmpty() }?.let {
          {
            val color = MaterialTheme.colorScheme.run { if (problem) error else onSurfaceVariant }
            Text(it, color = color, maxLines = 2, overflow = TextOverflow.Ellipsis)
          }
        },
      trailingContent =
        if (page != SettingsPage.Activity || badge == 0) null
        else ({ Badge(Modifier.semantics { contentDescription = unsent(badge) }) { Text("$badge") } }),
    ) {
      Text(title)
    }

  PageFrame("Settings", null, GUTTER, list = list) {
    item("account") {
      when (session) {
        is SessionState.SignedIn -> {
          val viewer = session.viewer
          Row(SettingsPage.Account, 0, 1, viewer?.name ?: "Signed in", "AniList") {
            if (viewer != null) Avatar(viewer.name, viewer.avatarUrl)
            else Icon(painterResource(SettingsPage.Account.icon), null)
          }
        }
        is SessionState.SignedOut -> {
          val problem = session.problem
          Row(SettingsPage.Account, 0, 1, "AniList", problem ?: "Sign in to see your library", problem != null)
        }
      }
    }
    SettingsGroup.entries.forEach { group ->
      item(group) {
        Text(
          group.title,
          Modifier.padding(start = 4.dp, top = 16.dp, bottom = 8.dp).semantics { heading() },
          color = MaterialTheme.colorScheme.primary,
          style = MaterialTheme.typography.titleSmall,
        )
      }
      val pages = group.pages(session is SessionState.SignedIn)
      itemsIndexed(pages, { _, it -> it }) { index, it ->
        Row(it, index, pages.size, it.title, values[it]?.ifEmpty { null } ?: it.note)
      }
    }
  }
}
