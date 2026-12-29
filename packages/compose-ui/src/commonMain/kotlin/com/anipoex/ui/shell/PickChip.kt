package com.anipoex.ui.shell

import androidx.compose.foundation.layout.size
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.check
import org.jetbrains.compose.resources.painterResource

/** One of a row of filters, checked while [chosen]. */
@Composable
internal fun PickChip(
  label: String,
  chosen: Boolean,
  trailingIcon: (@Composable () -> Unit)? = null,
  onClick: () -> Unit,
) {
  FilterChip(
    selected = chosen,
    onClick = onClick,
    label = { Text(label) },
    // With no fill, the shadow of the hover shows inside the chip.
    elevation = FilterChipDefaults.filterChipElevation(hoveredElevation = 0.dp),
    leadingIcon =
      if (!chosen) null
      else {
        { Icon(painterResource(Res.drawable.check), null, Modifier.size(FilterChipDefaults.IconSize)) }
      },
    trailingIcon = trailingIcon,
  )
}
