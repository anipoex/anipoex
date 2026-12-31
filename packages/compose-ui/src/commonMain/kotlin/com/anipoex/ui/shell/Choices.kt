package com.anipoex.ui.shell

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.ButtonGroupDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.ToggleButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** A connected button group with one choice, by name or, with [icon], by picture. */
@Composable
internal fun <T> Choices(
  all: List<T>,
  chosen: T?,
  label: (T) -> String,
  icon: ((T) -> DrawableResource)? = null,
  enabled: (T) -> Boolean = { true },
  /** For a [label] too short to be read out. */
  spoken: ((T) -> String)? = null,
  onChange: (T) -> Unit,
) {
  Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(ButtonGroupDefaults.ConnectedSpaceBetween)) {
    all.forEachIndexed { index, it ->
      ToggleButton(
        checked = it == chosen,
        onCheckedChange = { _ -> onChange(it) },
        Modifier.weight(1f).semantics {
          role = Role.RadioButton
          spoken?.let { say -> contentDescription = say(it) }
        },
        enabled = enabled(it),
        // The width is shared out, so the usual sides only cut long names.
        contentPadding = PaddingValues(horizontal = 4.dp),
        shapes =
          when (index) {
            0 -> ButtonGroupDefaults.connectedLeadingButtonShapes()
            all.lastIndex -> ButtonGroupDefaults.connectedTrailingButtonShapes()
            else -> ButtonGroupDefaults.connectedMiddleButtonShapes()
          },
      ) {
        if (icon == null) Text(label(it), maxLines = 1, overflow = TextOverflow.Ellipsis) else Icon(painterResource(icon(it)), label(it))
      }
    }
  }
}
