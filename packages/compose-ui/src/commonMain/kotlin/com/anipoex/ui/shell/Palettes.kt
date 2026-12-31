package com.anipoex.ui.shell

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import com.anipoex.shared.settings.Palette
import com.anipoex.shared.settings.ThemeMode

/** Whether the app is dark now, which can differ from the system. */
internal val LocalDark = staticCompositionLocalOf { false }

@Composable
internal fun ThemeMode.isDark() =
  when (this) {
    ThemeMode.System -> isSystemInDarkTheme()
    ThemeMode.Light -> false
    ThemeMode.Dark -> true
  }

internal fun Palette.colors(dark: Boolean): ColorScheme =
  when (this) {
    Palette.Default -> if (dark) DefaultDark else DefaultLight
    Palette.Ink -> if (dark) InkDark else InkLight
    Palette.Moon -> if (dark) MoonDark else MoonLight
    Palette.Grass -> if (dark) GrassDark else GrassLight
  }

/** [hex] has every color, in the order below. */
private fun scheme(hex: String): ColorScheme {
  val colors = hex.split(" ").map { Color(0xFF000000 or it.toLong(16)) }.iterator()
  return lightColorScheme(
    primary = colors.next(),
    onPrimary = colors.next(),
    primaryContainer = colors.next(),
    onPrimaryContainer = colors.next(),
    inversePrimary = colors.next(),
    secondary = colors.next(),
    onSecondary = colors.next(),
    secondaryContainer = colors.next(),
    onSecondaryContainer = colors.next(),
    tertiary = colors.next(),
    onTertiary = colors.next(),
    tertiaryContainer = colors.next(),
    onTertiaryContainer = colors.next(),
    background = colors.next(),
    onBackground = colors.next(),
    surface = colors.next(),
    onSurface = colors.next(),
    surfaceVariant = colors.next(),
    onSurfaceVariant = colors.next(),
    surfaceTint = colors.next(),
    inverseSurface = colors.next(),
    inverseOnSurface = colors.next(),
    error = colors.next(),
    onError = colors.next(),
    errorContainer = colors.next(),
    onErrorContainer = colors.next(),
    outline = colors.next(),
    outlineVariant = colors.next(),
    scrim = colors.next(),
    surfaceBright = colors.next(),
    surfaceDim = colors.next(),
    surfaceContainer = colors.next(),
    surfaceContainerHigh = colors.next(),
    surfaceContainerHighest = colors.next(),
    surfaceContainerLow = colors.next(),
    surfaceContainerLowest = colors.next(),
    primaryFixed = colors.next(),
    primaryFixedDim = colors.next(),
    onPrimaryFixed = colors.next(),
    onPrimaryFixedVariant = colors.next(),
    secondaryFixed = colors.next(),
    secondaryFixedDim = colors.next(),
    onSecondaryFixed = colors.next(),
    onSecondaryFixedVariant = colors.next(),
    tertiaryFixed = colors.next(),
    tertiaryFixedDim = colors.next(),
    onTertiaryFixed = colors.next(),
    onTertiaryFixedVariant = colors.next(),
  )
}

// Google's `SchemeTonalSpot` from the Expo app's primaries, light and dark, and
// `SchemeMonochrome` for `Ink`.
// https://github.com/material-foundation/material-color-utilities

private val DefaultLight =
  scheme(
    "6a538c ffffff eddcff 523c73 d6bbfb 645a70 ffffff ebddf7 4c4357 7f525b ffffff ffd9df 653b44 fef7ff " +
      "1d1a20 fef7ff 1d1a20 e8e0eb 4a454e 6a538c 322f35 f6eef7 ba1a1a ffffff ffdad6 93000a 7b757f cbc4cf " +
      "000000 fef7ff dfd8e0 f3ecf4 ede6ee e7e0e8 f9f1f9 ffffff eddcff d6bbfb 250e44 523c73 ebddf7 cec2da " +
      "20182a 4c4357 ffd9df f1b7c2 321019 653b44"
  )

private val DefaultDark =
  scheme(
    "d9bafa 3d2459 543b71 efdbff 6d538b d0c1da 362d40 4d4357 ecddf6 f2b7bf 4b252c 653b42 ffd9dd 151218 " +
      "e8e0e8 151218 e8e0e8 4a454e ccc4cf d9bafa e8e0e8 332f35 ffb4ab 690005 93000a ffdad6 958e98 4a454e " +
      "000000 3c383e 151218 221e24 2c292f 373339 1d1a20 100d12 efdbff d9bafa 270d43 543b71 ecddf6 d0c1da " +
      "20182a 4d4357 ffd9dd f2b7bf 321017 653b42"
  )

private val InkLight =
  scheme(
    "000000 e2e2e2 3b3b3b ffffff c6c6c6 5e5e5e ffffff d4d4d4 1b1b1b 3b3b3b e2e2e2 747474 ffffff f9f9f9 " +
      "1b1b1b f9f9f9 1b1b1b e2e2e2 474747 5e5e5e 303030 f1f1f1 ba1a1a ffffff ffdad6 410002 777777 c6c6c6 " +
      "000000 f9f9f9 dadada eeeeee e8e8e8 e2e2e2 f3f3f3 ffffff 5e5e5e 474747 ffffff e2e2e2 c6c6c6 ababab " +
      "1b1b1b 3b3b3b 5e5e5e 474747 ffffff e2e2e2"
  )

private val InkDark =
  scheme(
    "ffffff 1b1b1b d4d4d4 000000 5e5e5e c6c6c6 1b1b1b 474747 e2e2e2 e2e2e2 1b1b1b 919191 000000 131313 " +
      "e2e2e2 131313 e2e2e2 474747 c6c6c6 c6c6c6 e2e2e2 303030 ffb4ab 690005 93000a ffdad6 919191 474747 " +
      "000000 393939 131313 1f1f1f 2a2a2a 353535 1b1b1b 0e0e0e 5e5e5e 474747 ffffff e2e2e2 c6c6c6 ababab " +
      "1b1b1b 3b3b3b 5e5e5e 474747 ffffff e2e2e2"
  )

private val MoonLight =
  scheme(
    "545a92 ffffff dfe0ff 3c4279 bdc2ff 5b5d72 ffffff e0e0f9 444559 77536c ffffff ffd7ef 5e3c53 fbf8ff " +
      "1b1b21 fbf8ff 1b1b21 e3e1ec 46464f 545a92 303036 f2eff7 ba1a1a ffffff ffdad6 93000a 777680 c7c5d0 " +
      "000000 fbf8ff dbd9e0 efedf4 eae7ef e4e1e9 f5f2fa ffffff dfe0ff bdc2ff 0e154b 3c4279 e0e0f9 c4c5dd " +
      "181a2c 444559 ffd7ef e7b9d6 2e1127 5e3c53"
  )

private val MoonDark =
  scheme(
    "bdc2ff 252b61 3c4279 dfe0ff 545a92 c4c5dd 2d2f42 444559 e0e0f9 e7b9d6 45263c 5e3c53 ffd7ef 131318 " +
      "e4e1e9 131318 e4e1e9 46464f c7c5d0 bdc2ff e4e1e9 303036 ffb4ab 690005 93000a ffdad6 91909a 46464f " +
      "000000 39393f 131318 1f1f25 29292f 34343a 1b1b21 0d0e13 dfe0ff bdc2ff 0e154b 3c4279 e0e0f9 c4c5dd " +
      "181a2c 444559 ffd7ef e7b9d6 2e1127 5e3c53"
  )

private val GrassLight =
  scheme(
    "236a4c ffffff aaf2cb 005236 8fd5b0 4d6356 ffffff d0e8d8 364b3f 3d6472 ffffff c0e9fa 234c5a f5fbf4 " +
      "171d19 f5fbf4 171d19 dce5dd 404943 236a4c 2c322e edf2ec ba1a1a ffffff ffdad6 93000a 707973 c0c9c1 " +
      "000000 f5fbf4 d6dbd5 eaefe9 e4eae3 dee4de f0f5ef ffffff aaf2cb 8fd5b0 002113 005236 d0e8d8 b4ccbc " +
      "0a1f15 364b3f c0e9fa a4cdde 001f28 234c5a"
  )

private val GrassDark =
  scheme(
    "91d5ad 003822 035233 acf2c8 266a49 b5ccbb 203529 364b3e d0e8d7 a4cddc 043542 224c59 bfe9f9 0f1511 " +
      "dfe4dd 0f1511 dfe4dd 404943 c0c9c0 91d5ad dfe4dd 2c322d ffb4ab 690005 93000a ffdad6 8a938b 404943 " +
      "000000 353b36 0f1511 1b211d 262b27 303632 171d19 0a0f0c acf2c8 91d5ad 002112 035233 d0e8d7 b5ccbb " +
      "0b1f15 364b3e bfe9f9 a4cddc 001f28 224c59"
  )
