package com.anipoex.ui.settings

import androidx.compose.runtime.saveable.Saver
import com.anipoex.shared.settings.SettingsPage

/** What Settings has open over its index: [pages], the last one on top, and over them a [manga]. */
internal data class SettingsPlace(val pages: List<SettingsPage> = emptyList(), val manga: Int? = null) {
  val isIndex
    get() = pages.isEmpty() && manga == null

  fun back() = if (manga != null) copy(manga = null) else copy(pages = pages.dropLast(1))
}

internal val SettingsPlaceSaver =
  Saver<SettingsPlace, String>(
    { place -> (listOf(place.manga?.toString().orEmpty()) + place.pages.map { it.name }).joinToString(",") },
    { saved ->
      val parts = saved.split(',')
      SettingsPlace(parts.drop(1).map(SettingsPage::valueOf), parts.first().toIntOrNull())
    },
  )
