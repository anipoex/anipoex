package com.anipoex.shared.settings

import com.anipoex.shared.activity.ActivityMonitor
import com.anipoex.shared.downloads.DownloadPlace
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.downloads.SaveTo
import com.anipoex.shared.home.HomeLayout
import com.anipoex.shared.home.SavedHomeLayout
import com.anipoex.shared.sources.SourceOptions
import com.anipoex.shared.sources.SourceSettings
import com.anipoex.shared.stats.Stats
import com.anipoex.shared.sync.Sync
import com.anipoex.shared.sync.SyncState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

enum class SettingsGroup(val title: String) {
  Status("Status"),
  General("General"),
  Sources("Sources");

  fun pages(signedIn: Boolean) =
    SettingsPage.entries.filter { it.group == this && (signedIn || it != SettingsPage.Stats) }
}

/** The account's is opened by the index's first row, in no group. */
enum class SettingsPage(val title: String, val group: SettingsGroup? = null, val note: String? = null) {
  Account("Account"),
  Activity("Activity", SettingsGroup.Status, "Scans, downloads and changes waiting to be sent"),
  Stats("Stats", SettingsGroup.Status, "Your streak, chapters per week and top genres"),
  Appearance("Appearance", SettingsGroup.General),
  Home("Home", SettingsGroup.General),
  Sync("Sync", SettingsGroup.General),
  About("About", SettingsGroup.General),
  Sources("Sources", SettingsGroup.Sources),
  Downloads("Downloads", SettingsGroup.Sources),
}

/** What each page is set to, for its row in the index. */
class SettingsIndex
internal constructor(
  activity: ActivityMonitor,
  stats: Stats,
  theme: SavedTheme,
  layout: SavedHomeLayout,
  sync: Sync,
  version: String,
  sources: SourceSettings,
  downloads: Downloads,
  scope: CoroutineScope,
) {
  val values: StateFlow<Map<SettingsPage, String>> =
    combine(
        // `combine` takes five at most.
        combine(activity.label, stats.label, theme.state, ::Triple), layout.state, sync.state, sources.state,
        downloads.place,
      ) { (activity, streak, theme), layout, sync, sources, place ->
        values(activity, streak, theme, layout, sync, version, sources, place)
      }
      .stateIn(scope, SharingStarted.WhileSubscribed(), emptyMap())
}

internal fun values(
  activity: String,
  streak: String,
  theme: Theme,
  layout: HomeLayout,
  sync: SyncState,
  version: String,
  sources: SourceOptions,
  place: DownloadPlace,
): Map<SettingsPage, String> =
  mapOf(
    SettingsPage.Activity to activity,
    SettingsPage.Stats to streak,
    SettingsPage.Appearance to theme.label,
    SettingsPage.Home to (layout.preset?.label ?: "Custom"),
    SettingsPage.Sync to
      listOfNotNull("GitHub".takeIf { sync.account != null }, "Folder".takeIf { sync.folder != null })
        .joinToString(" · ")
        .ifEmpty { "Off" },
    SettingsPage.About to "Version $version",
    SettingsPage.Sources to sources.languages.joinToString { it.name },
    SettingsPage.Downloads to (place.folder?.takeIf { place.saveTo == SaveTo.Folder } ?: place.saveTo.label),
  )
