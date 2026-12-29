package com.anipoex.ui.library

import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.unit.dp
import com.anipoex.shared.library.listNameError
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.add
import com.anipoex.ui.resources.check
import com.anipoex.ui.resources.close
import com.anipoex.ui.shell.Action
import kotlinx.coroutines.launch
import org.jetbrains.compose.resources.painterResource

/** Names a new list, or [renaming]; [onSave] answers why it couldn't, or null. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun ListNameField(
  names: List<String>,
  onSave: suspend (String) -> String?,
  renaming: String? = null,
  onCancel: () -> Unit = {},
  onSaved: (String) -> Unit = {},
) {
  var field by remember { mutableStateOf(renaming.orEmpty().let { TextFieldValue(it, TextRange(0, it.length)) }) }
  val name = field.text
  var problem by remember { mutableStateOf<String?>(null) }
  var busy by remember { mutableStateOf(false) }
  val scope = rememberCoroutineScope()
  val focus = remember { FocusRequester() }
  if (renaming != null) LaunchedEffect(Unit) { focus.requestFocus() }
  fun save() {
    if (busy) return
    problem = listNameError(name, names - setOfNotNull(renaming))
    if (problem != null) return
    busy = true
    scope.launch {
      problem = onSave(name)
      if (problem == null) {
        onSaved(name.trim())
        field = TextFieldValue()
      }
      busy = false
    }
  }
  OutlinedTextField(
    field,
    {
      field = it
      problem = null
    },
    Modifier.fillMaxWidth().padding(top = 8.dp).focusRequester(focus),
    readOnly = busy,
    label = { Text(if (renaming == null) "New list" else "Rename “$renaming”") },
    trailingIcon = {
      Row {
        if (renaming != null && !busy) Action(Res.drawable.close, "Cancel rename", onCancel)
        IconButton(::save, enabled = name.isNotBlank() && !busy) {
          if (busy) LoadingIndicator(Modifier.size(24.dp))
          else if (renaming == null) Icon(painterResource(Res.drawable.add), "Create list")
          else Icon(painterResource(Res.drawable.check), "Save name")
        }
      }
    },
    supportingText = problem?.let { { Text(it) } },
    isError = problem != null,
    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
    keyboardActions = KeyboardActions { save() },
    singleLine = true,
  )
}
