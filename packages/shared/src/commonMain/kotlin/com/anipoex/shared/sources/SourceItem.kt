package com.anipoex.shared.sources

import com.anipoex.shared.extensions.ALL_LANGUAGES
import com.anipoex.shared.extensions.InstalledExtension
import com.anipoex.shared.extensions.MULTI
import com.anipoex.shared.extensions.baseLanguage
import com.anipoex.shared.extensions.initials
import com.anipoex.shared.extensions.tint

/** A source to read from. */
data class SourceItem(
  val id: String,
  /** With its language when the extension has several: "Example (EN)". */
  val name: String,
  /** For where the language shows apart. */
  val baseName: String,
  /** Its own code: `en`, `es-419`, `all`. */
  val lang: String,
  val icon: String?,
  /** The site's address on the web, when it says one. */
  val home: String?,
  /** To ask for its covers with. */
  val headers: Map<String, String> = emptyMap(),
) {
  /** Its icon until it loads, or without one, on [tint]; an extension's too. */
  val initials
    get() = initials(baseName)

  fun tint(dark: Boolean) = tint(baseName, dark)
}

private fun isAll(code: String) = code == ALL_LANGUAGES || code == MULTI

private fun InstalledExtension.languages() = sources.map { baseLanguage(it.lang) }.distinct()

private fun InstalledExtension.isMulti() = languages().size > 1 || sources.any { isAll(it.lang) }

/** The languages of the extensions that have only one. */
internal fun singleLanguages(installed: List<InstalledExtension>): List<String> =
  installed.filter { !it.isMulti() }.flatMap { it.languages() }.distinct().sorted()

internal fun isWeb(address: String) = address.startsWith("https://") || address.startsWith("http://")

private fun InstalledExtension.items() =
  sources.map {
    SourceItem(
      id = it.id,
      name = if (sources.size > 1) "${it.name} (${it.lang.uppercase()})" else it.name,
      baseName = it.name,
      lang = it.lang,
      icon = icon,
      home = it.homeUrl?.takeIf(::isWeb),
      headers = it.headers,
    )
  }

/** Every installed source, those in hidden languages too. */
internal fun allSources(installed: List<InstalledExtension>): List<SourceItem> = installed.flatMap { it.items() }

/**
 * An extension in several languages offers only those the others have, unless
 * it is alone. [chosen] stays though its language is hidden.
 */
internal fun offered(installed: List<InstalledExtension>, chosen: String?): List<SourceItem> {
  val languages = singleLanguages(installed)
  val shown =
    installed.flatMap { extension ->
      extension.items().filter {
        !extension.isMulti() || isAll(it.lang) || languages.isEmpty() || baseLanguage(it.lang) in languages
      }
    }
  if (chosen == null || shown.any { it.id == chosen }) return shown
  return shown + listOfNotNull(allSources(installed).find { it.id == chosen })
}
