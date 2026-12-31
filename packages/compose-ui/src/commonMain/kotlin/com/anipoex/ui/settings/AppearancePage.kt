package com.anipoex.ui.settings

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.anipoex.shared.settings.Palette
import com.anipoex.shared.settings.Theme
import com.anipoex.shared.settings.ThemeMode
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.book_2
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.computer
import com.anipoex.ui.resources.dark_mode
import com.anipoex.ui.resources.light_mode
import com.anipoex.ui.shell.colors
import com.anipoex.ui.shell.isDark
import org.jetbrains.compose.resources.painterResource

private val ThemeMode.icon
  get() =
    when (this) {
      ThemeMode.System -> Res.drawable.computer
      ThemeMode.Light -> Res.drawable.light_mode
      ThemeMode.Dark -> Res.drawable.dark_mode
    }

internal fun LazyListScope.appearance(theme: Theme, onMode: (ThemeMode) -> Unit, onPalette: (Palette) -> Unit) {
  item("mode") {
    ChoiceRow("Theme", null, theme.mode.icon, ThemeMode.entries, theme.mode, { it.name }, onMode)
  }
  item("palette") {
    Heading("Palette")
    Row(
      Modifier.selectableGroup().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp),
      Arrangement.spacedBy(12.dp),
    ) {
      Palette.entries.forEach { PaletteCard(it, theme.mode.isDark(), it == theme.palette) { onPalette(it) } }
    }
  }
}

@Composable
private fun PaletteCard(palette: Palette, dark: Boolean, selected: Boolean, onPick: () -> Unit) {
  val app = MaterialTheme.colorScheme
  Column(
    Modifier.clip(RoundedCornerShape(16.dp))
      .selectable(selected, role = Role.RadioButton, onClick = onPick)
      .padding(4.dp),
    Arrangement.spacedBy(8.dp),
    Alignment.CenterHorizontally,
  ) {
    MaterialTheme(palette.colors(dark)) { Preview(selected) }
    Text(
      palette.name,
      color = if (selected) app.primary else app.onSurfaceVariant,
      style = MaterialTheme.typography.labelLarge,
    )
  }
}

/** A manga's page in miniature. */
@Composable
private fun Preview(selected: Boolean) {
  val colors = MaterialTheme.colorScheme
  @Composable
  fun Bar(width: Dp, color: Color, height: Dp = 5.dp) = Box(Modifier.size(width, height).background(color, CircleShape))

  Box {
    OutlinedCard(
      Modifier.width(120.dp),
      border = if (selected) BorderStroke(3.dp, colors.primary) else CardDefaults.outlinedCardBorder(),
    ) {
      Column(Modifier.padding(8.dp), Arrangement.spacedBy(7.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.Bottom) {
          Box(
            Modifier.size(44.dp, 66.dp).background(colors.primaryContainer, RoundedCornerShape(6.dp)),
            Alignment.Center,
          ) {
            Icon(painterResource(Res.drawable.book_2), null, Modifier.size(14.dp), colors.onPrimaryContainer)
          }
          Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Bar(54.dp, colors.onSurface)
            Bar(38.dp, colors.onSurfaceVariant)
            Bar(27.dp, colors.onSurfaceVariant)
          }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
          listOf(26.dp, 32.dp, 22.dp).forEach { Bar(it, colors.secondaryContainer, 11.dp) }
        }
        Column(
          Modifier.fillMaxWidth().background(colors.surfaceContainerHigh, RoundedCornerShape(12.dp)).padding(7.dp),
          Arrangement.spacedBy(5.dp),
        ) {
          Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
            Bar(34.dp, colors.onSurface)
            Bar(18.dp, colors.onSurfaceVariant)
          }
          Box(Modifier.fillMaxWidth().height(3.dp).background(colors.surfaceContainerHighest, CircleShape)) {
            Bar(56.dp, colors.primary, 3.dp)
          }
        }
      }
    }
    if (selected)
      Icon(
        painterResource(Res.drawable.check),
        null,
        Modifier.align(Alignment.TopEnd).padding(8.dp).size(22.dp)
          .background(colors.primary, CircleShape).padding(4.dp),
        colors.onPrimary,
      )
  }
}
