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
    theme: Theme = Theme(),
  ) = values("2 running", "3 days", theme, layout, sync, "0.1.0", languages, place)

  @Test
  fun eachPageSaysWhatItIsSetTo() {
    val said = said()
    assertEquals("2 running", said[SettingsPage.Activity])
    assertEquals("3 days", said[SettingsPage.Stats])
    assertEquals("System · Default", said[SettingsPage.Appearance])
    assertEquals("Discover", said[SettingsPage.Home])
    assertEquals("Version 0.1.0", said[SettingsPage.About])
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
    assertEquals("Dark · Moon", said(theme = Theme(ThemeMode.Dark, Palette.Moon))[SettingsPage.Appearance])
    val own = Preset.Discover.layout.run { copy(on = on - on.first()) }
    assertEquals("Custom", said(layout = own)[SettingsPage.Home])
  }

  @Test
  fun thePagesAreInTheirGroups() {
    fun groups(signedIn: Boolean) =
      SettingsGroup.entries.map { group -> "${group.title}: ${group.pages(signedIn).joinToString { it.title }}" }
    assertEquals(
      listOf("Status: Activity, Stats", "General: Appearance, Home, Sync, About", "Sources: Sources, Downloads"),
      groups(signedIn = true),
    )
    assertEquals("Status: Activity", groups(signedIn = false).first())
  }
}
