package com.anipoex.ui.shell

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.clearText
import androidx.compose.foundation.text.input.setTextAndPlaceCursorAtEnd
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SearchBarDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.rememberSearchBarState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.unit.dp
import androidx.navigationevent.NavigationEventInfo
import androidx.navigationevent.compose.NavigationBackHandler
import androidx.navigationevent.compose.rememberNavigationEventState
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.arrow_back
import com.anipoex.ui.resources.close
import com.anipoex.ui.resources.search
import org.jetbrains.compose.resources.painterResource

/**
 * A page's search, with its [actions] beside it until something is typed there.
 * Leaving it puts [rest] back; [onBack] leaves what it found.
 */
@Composable
internal fun SearchField(
  field: TextFieldState,
  placeholder: String,
  tinted: Boolean,
  request: FocusRequester,
  onSearch: (String) -> Unit = {},
  rest: String = "",
  onBack: (() -> Unit)? = null,
  actions: @Composable RowScope.() -> Unit = {},
) {
  val interaction = remember { MutableInteractionSource() }
  val focused by interaction.collectIsFocusedAsState()
  Row(Modifier.padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
    Field(field, placeholder, tinted, request, interaction, focused, onSearch, rest, onBack, Modifier.weight(1f))
    AnimatedVisibility(!focused) { Row(content = actions) }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Field(
  field: TextFieldState,
  placeholder: String,
  tinted: Boolean,
  request: FocusRequester,
  interaction: MutableInteractionSource,
  focused: Boolean,
  onSearch: (String) -> Unit,
  rest: String,
  onBack: (() -> Unit)?,
  modifier: Modifier,
) {
  val focus = LocalFocusManager.current
  fun close() {
    field.setTextAndPlaceCursorAtEnd(rest)
    focus.clearFocus()
  }
  NavigationBackHandler(
    rememberNavigationEventState(NavigationEventInfo.None),
    isBackEnabled = focused,
    onBackCompleted = ::close,
  )
  Surface(
    modifier.padding(4.dp),
    shape = SearchBarDefaults.inputFieldShape,
    // Lighter than a tinted bar, or the field blends in.
    color =
      if (tinted) MaterialTheme.colorScheme.surfaceBright
      else MaterialTheme.colorScheme.surfaceContainerHigh,
  ) {
    SearchBarDefaults.InputField(
      field,
      rememberSearchBarState(),
      onSearch = {
        focus.clearFocus()
        onSearch(it)
      },
      Modifier.focusRequester(request).onPreviewKeyEvent {
        val escape = it.key == Key.Escape
        if (escape) close()
        escape
      },
      placeholder = { Text(placeholder, maxLines = 1) },
      leadingIcon = {
        if (focused) {
          // A mouse's press would focus it, and gone with the field's focus it misses the click.
          IconButton(::close, Modifier.focusProperties { canFocus = false }) {
            Icon(painterResource(Res.drawable.arrow_back), "Close search")
          }
        } else if (onBack != null) {
          IconButton(onBack) { Icon(painterResource(Res.drawable.arrow_back), "Back") }
        } else {
          Icon(painterResource(Res.drawable.search), null)
        }
      },
      trailingIcon = {
        if (field.text.isNotEmpty()) {
          IconButton({ field.clearText() }) { Icon(painterResource(Res.drawable.close), "Clear search") }
        }
      },
      interactionSource = interaction,
    )
  }
}
