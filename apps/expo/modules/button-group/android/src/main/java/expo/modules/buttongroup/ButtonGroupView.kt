package expo.modules.buttongroup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.ButtonGroupDefaults
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.ToggleButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.views.ComposeProps
import expo.modules.kotlin.views.FunctionalComposableScope
import expo.modules.ui.ModifierList
import expo.modules.ui.ModifierRegistry
import expo.modules.ui.resolveFontFamily

data class ButtonGroupChangeEvent(
  @Field val index: Int = 0,
  @Field val checked: Boolean = false
) : Record

data class ButtonGroupProps(
  val options: List<String> = emptyList(),
  val descriptions: List<String> = emptyList(),
  val selected: List<Int> = emptyList(),
  val multiple: Boolean = false,
  val fontFamily: String? = null,
  val modifiers: ModifierList = emptyList()
) : ComposeProps

/**
 * M3 Expressive connected button group. Selection stays in JS: a press only
 * reports which button and its new state.
 */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
fun FunctionalComposableScope.ButtonGroupContent(
  props: ButtonGroupProps,
  onChange: (ButtonGroupChangeEvent) -> Unit
) {
  val font = appContext.reactContext?.let { resolveFontFamily(props.fontFamily, it) }
  val last = props.options.lastIndex
  val role = if (props.multiple) Role.Checkbox else Role.RadioButton
  val density = LocalDensity.current
  val measurer = rememberTextMeasurer()
  val style = MaterialTheme.typography.labelLarge.let { if (font != null) it.copy(fontFamily = font) else it }

  BoxWithConstraints(
    ModifierRegistry.applyModifiers(props.modifiers, appContext, composableScope, globalEventDispatcher)
  ) {
    val gap = ButtonGroupDefaults.ConnectedSpaceBetween
    val count = props.options.size.coerceAtLeast(1)
    val share = with(density) { ((maxWidth - gap * (count - 1)) / count - 24.dp).toPx() }
    // One size for every label: the largest all of them fit their equal share at,
    // stepping down to 10dp (in dp, so large text can still shrink).
    val labelSize = remember(props.options, share, style) {
      val min = with(density) { 10.dp.toSp() }.value
      var size = style.fontSize.value
      while (size > min && props.options.any { label ->
          measurer.measure(label, style.copy(fontSize = size.sp)).size.width > share
        }) size -= 0.5f
      size.coerceAtLeast(min).sp
    }

    Row(
      Modifier.fillMaxWidth(),
      horizontalArrangement = Arrangement.spacedBy(gap)
    ) {
      props.options.forEachIndexed { index, label ->
        ToggleButton(
          checked = index in props.selected,
          onCheckedChange = { onChange(ButtonGroupChangeEvent(index, it)) },
          modifier = Modifier.weight(1f).semantics {
            this.role = role
            props.descriptions.getOrNull(index)?.let { contentDescription = it }
          },
          shapes = when (index) {
            0 -> ButtonGroupDefaults.connectedLeadingButtonShapes()
            last -> ButtonGroupDefaults.connectedTrailingButtonShapes()
            else -> ButtonGroupDefaults.connectedMiddleButtonShapes()
          },
          contentPadding = PaddingValues(horizontal = 12.dp)
        ) {
          // With a description, TalkBack read it and then the label ("Japan, JP").
          val hidden = if (index < props.descriptions.size) Modifier.clearAndSetSemantics {} else Modifier
          Text(
            label,
            hidden,
            fontFamily = font,
            fontSize = labelSize,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
          )
        }
      }
    }
  }
}
