package com.anipoex.ui.trackers

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.input.TextFieldLineLimits
import androidx.compose.foundation.text.input.TextFieldState
import androidx.compose.foundation.text.input.rememberTextFieldState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedSecureTextField
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.autofill.ContentType
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.contentType
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import com.anipoex.shared.trackers.SITE
import com.anipoex.shared.trackers.Tracker
import com.anipoex.ui.detail.SheetTitle
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.shell.AdaptiveSheet

@Composable
internal fun SignInSheet(tracker: Tracker, onDismiss: () -> Unit) =
  AdaptiveSheet(onDismiss) { close -> SignInForm(tracker, close) }

/** [onDone] once the account is in, or on Cancel; gone before that, it keeps nothing. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun ColumnScope.SignInForm(tracker: Tracker, onDone: () -> Unit) {
  val state by tracker.state.collectAsState()
  val name = rememberTextFieldState(state.name.orEmpty())
  // Never saved with the screen, as `rememberTextFieldState` would.
  val password = remember { TextFieldState() }
  val done by rememberUpdatedState(onDone)
  LaunchedEffect(state.name, state.expired) { if (state.name != null && !state.expired) done() }
  DisposableEffect(tracker) { onDispose(tracker::stopSignIn) }
  val ready = name.text.isNotBlank() && password.text.isNotEmpty() && !state.signingIn
  val send = { if (ready) tracker.signIn("${name.text}", "${password.text}") }
  SheetTitle("Sign in to $SITE")
  Column(
    Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = GUTTER),
    Arrangement.spacedBy(12.dp),
  ) {
    OutlinedTextField(
      name,
      Modifier.fillMaxWidth().semantics { contentType = ContentType.Username },
      enabled = !state.signingIn,
      label = { Text("Username") },
      keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, imeAction = ImeAction.Next),
      lineLimits = TextFieldLineLimits.SingleLine,
    )
    OutlinedSecureTextField(
      password,
      Modifier.fillMaxWidth().semantics { contentType = ContentType.Password },
      enabled = !state.signingIn,
      label = { Text("Password") },
      isError = state.problem != null,
      supportingText =
        state.problem?.let { { Text(it, Modifier.semantics { liveRegion = LiveRegionMode.Assertive }) } },
      keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
      onKeyboardAction = { send() },
    )
    Text(
      "Your password goes only to $SITE and isn't kept. The sign-in stays on this device.",
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      style = MaterialTheme.typography.bodySmall,
    )
  }
  Row(Modifier.padding(GUTTER), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
    Spacer(Modifier.weight(1f))
    if (state.signingIn) LoadingIndicator(Modifier.size(24.dp).semantics { contentDescription = "Signing in" })
    TextButton(onDone) { Text("Cancel") }
    Button(send, enabled = ready) { Text("Sign in") }
  }
}
