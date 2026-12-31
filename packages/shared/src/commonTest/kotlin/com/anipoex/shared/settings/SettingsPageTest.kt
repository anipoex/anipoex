package com.anipoex.shared.settings

import com.anipoex.shared.downloads.DownloadPlace
import com.anipoex.shared.downloads.SaveTo
import com.anipoex.shared.extensions.languageOf
import com.anipoex.shared.home.HomeLayout
import com.anipoex.shared.home.Preset
import com.anipoex.shared.sources.SourceOptions
import com.anipoex.shared.sync.SyncAccount
import com.anipoex.shared.sync.SyncFolder
import com.anipoex.shared.sync.SyncState
import kotlin.test.Test
import kotlin.test.assertEquals

class SettingsPageTest {
  private val languages = SourceOptions(languages = listOf("en", "es").map { languageOf(listOf(it)) })

  private fun said(
    sync: SyncState = SyncState(),
    place: DownloadPlace = DownloadPlace(),
    layout: HomeLayout = Preset.Discover.layout,
  ) = values("2 running", layout, sync, languages, place)

  @Test
  fun eachPageSaysWhatItIsSetTo() {
    val said = said()
    assertEquals("2 running", said[SettingsPage.Activity])
    assertEquals("Discover", said[SettingsPage.Home])
    assertEquals("Off", said[SettingsPage.Sync])
    assertEquals("English, Spanish", said[SettingsPage.Sources])
    assertEquals("Sync folder", said[SettingsPage.Downloads])
  }

  @Test
  fun theUsersOwnChoicesAreNamed() {
    val account = SyncAccount("user", null, null)
    assertEquals("GitHub · Folder", said(SyncState(account, folder = SyncFolder("Drive")))[SettingsPage.Sync])
    assertEquals("Manga", said(place = DownloadPlace(SaveTo.Folder, "Manga"))[SettingsPage.Downloads])
    assertEquals("This device", said(place = DownloadPlace(SaveTo.Device))[SettingsPage.Downloads])
    val own = Preset.Discover.layout.run { copy(on = on - on.first()) }
    assertEquals("Custom", said(layout = own)[SettingsPage.Home])
  }

  @Test
  fun thePagesAreInTheirGroups() {
    assertEquals(
      listOf("Status: Activity", "General: Home, Sync", "Sources: Sources, Downloads"),
      SettingsGroup.entries.map { group -> "${group.title}: ${group.pages.joinToString { it.title }}" },
    )
  }
}
