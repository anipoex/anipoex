package com.anipoex.shared.extensions

import java.util.Locale

internal actual fun languageName(code: String): String? =
  Locale.forLanguageTag(code.replace('_', '-')).getDisplayName(Locale.ENGLISH)

internal actual fun deviceLanguage(): String = baseLanguage(Locale.getDefault().toLanguageTag())
