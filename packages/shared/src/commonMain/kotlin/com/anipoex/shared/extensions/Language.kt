package com.anipoex.shared.extensions

/** What the filter says for every language. */
const val ALL_LANGUAGES = "all"

/** One that covers several languages. */
const val MULTI = "mul"

/** [code] is a source's own: `es`, `es-419`, or [MULTI]. */
data class Language(val code: String, val name: String)

/** In English, like the rest of the app; null or [code] itself for one it doesn't know. */
internal expect fun languageName(code: String): String?

/** The device's, as `es`. */
internal expect fun deviceLanguage(): String

internal fun baseLanguage(code: String) = code.lowercase().split('-', '_').first()

internal fun languageOf(codes: List<String>): Language {
  val code = codes.distinct().singleOrNull()
  if (code == null || code == ALL_LANGUAGES || code == MULTI) return Language(MULTI, "Multi")
  val name = languageName(code)
  return Language(code, if (name.isNullOrBlank() || name.equals(code, ignoreCase = true)) code.uppercase() else name)
}

/** The device's language and those of the installed extensions with only one. */
internal fun yours(installed: List<InstalledExtension>, device: String): Set<String> =
  installed.mapNotNull { one -> one.sources.map { baseLanguage(it.lang) }.distinct().singleOrNull() }.toSet() + device
