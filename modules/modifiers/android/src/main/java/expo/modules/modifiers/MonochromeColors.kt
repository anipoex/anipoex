package expo.modules.modifiers

import android.annotation.SuppressLint
import com.google.android.material.color.utilities.DynamicColor
import com.google.android.material.color.utilities.Hct
import com.google.android.material.color.utilities.MaterialDynamicColors
import com.google.android.material.color.utilities.SchemeMonochrome

/**
 * Material's monochrome scheme, keyed like @expo/ui's `MaterialColors`: its
 * `seedColor` builds TonalSpot only, which tints a near-neutral seed.
 */
@SuppressLint("RestrictedApi")
internal fun monochromeColors(isDark: Boolean): Map<String, String> {
  // Every palette but error has no chroma, so the source color is irrelevant.
  val scheme = SchemeMonochrome(Hct.fromInt(0xFF000000.toInt()), isDark, 0.0)
  val m = MaterialDynamicColors()
  fun hex(color: DynamicColor): String {
    val argb = color.getArgb(scheme)
    return "#%08X".format((argb shl 8) or ((argb ushr 24) and 0xFF))
  }
  return mapOf(
    "primary" to hex(m.primary()),
    "onPrimary" to hex(m.onPrimary()),
    "primaryContainer" to hex(m.primaryContainer()),
    "onPrimaryContainer" to hex(m.onPrimaryContainer()),
    "inversePrimary" to hex(m.inversePrimary()),
    "secondary" to hex(m.secondary()),
    "onSecondary" to hex(m.onSecondary()),
    "secondaryContainer" to hex(m.secondaryContainer()),
    "onSecondaryContainer" to hex(m.onSecondaryContainer()),
    "tertiary" to hex(m.tertiary()),
    "onTertiary" to hex(m.onTertiary()),
    "tertiaryContainer" to hex(m.tertiaryContainer()),
    "onTertiaryContainer" to hex(m.onTertiaryContainer()),
    "background" to hex(m.background()),
    "onBackground" to hex(m.onBackground()),
    "surface" to hex(m.surface()),
    "onSurface" to hex(m.onSurface()),
    "surfaceVariant" to hex(m.surfaceVariant()),
    "onSurfaceVariant" to hex(m.onSurfaceVariant()),
    "surfaceTint" to hex(m.surfaceTint()),
    "inverseSurface" to hex(m.inverseSurface()),
    "inverseOnSurface" to hex(m.inverseOnSurface()),
    "error" to hex(m.error()),
    "onError" to hex(m.onError()),
    "errorContainer" to hex(m.errorContainer()),
    "onErrorContainer" to hex(m.onErrorContainer()),
    "outline" to hex(m.outline()),
    "outlineVariant" to hex(m.outlineVariant()),
    "scrim" to hex(m.scrim()),
    "surfaceBright" to hex(m.surfaceBright()),
    "surfaceDim" to hex(m.surfaceDim()),
    "surfaceContainer" to hex(m.surfaceContainer()),
    "surfaceContainerHigh" to hex(m.surfaceContainerHigh()),
    "surfaceContainerHighest" to hex(m.surfaceContainerHighest()),
    "surfaceContainerLow" to hex(m.surfaceContainerLow()),
    "surfaceContainerLowest" to hex(m.surfaceContainerLowest()),
    "primaryFixed" to hex(m.primaryFixed()),
    "primaryFixedDim" to hex(m.primaryFixedDim()),
    "onPrimaryFixed" to hex(m.onPrimaryFixed()),
    "onPrimaryFixedVariant" to hex(m.onPrimaryFixedVariant()),
    "secondaryFixed" to hex(m.secondaryFixed()),
    "secondaryFixedDim" to hex(m.secondaryFixedDim()),
    "onSecondaryFixed" to hex(m.onSecondaryFixed()),
    "onSecondaryFixedVariant" to hex(m.onSecondaryFixedVariant()),
    "tertiaryFixed" to hex(m.tertiaryFixed()),
    "tertiaryFixedDim" to hex(m.tertiaryFixedDim()),
    "onTertiaryFixed" to hex(m.onTertiaryFixed()),
    "onTertiaryFixedVariant" to hex(m.onTertiaryFixedVariant())
  )
}
