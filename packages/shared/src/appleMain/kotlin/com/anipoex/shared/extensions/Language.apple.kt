package com.anipoex.shared.extensions

import platform.Foundation.NSLocale
import platform.Foundation.localizedStringForLocaleIdentifier
import platform.Foundation.preferredLanguages

private val english = NSLocale("en")

internal actual fun languageName(code: String): String? = english.localizedStringForLocaleIdentifier(code)

internal actual fun deviceLanguage(): String =
  baseLanguage(NSLocale.preferredLanguages.firstOrNull() as? String ?: "en")
