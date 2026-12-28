package com.anipoex.ui.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.SessionState

@Composable
internal fun SettingsPage(session: Session, openSignIn: () -> Unit) {
  val state by session.state.collectAsState()
  Column(
    Modifier.windowInsetsPadding(WindowInsets.safeDrawing)
      .verticalScroll(rememberScrollState())
      .widthIn(max = 640.dp)
      .fillMaxWidth()
  ) {
    Account(state, openSignIn, session::signOut)
  }
}

@Composable
private fun Account(state: SessionState, onSignIn: () -> Unit, onSignOut: () -> Unit) {
  when (state) {
    is SessionState.SignedIn ->
      ListItem(
        headlineContent = { Text(state.viewer?.name ?: "Signed in") },
        supportingContent = { Text("AniList") },
        trailingContent = { OutlinedButton(onSignOut) { Text("Sign out") } },
      )
    is SessionState.SignedOut ->
      ListItem(
        headlineContent = { Text("AniList") },
        supportingContent = {
          Text(
            state.problem ?: "Sign in to see your library",
            Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            color =
              if (state.problem == null) MaterialTheme.colorScheme.onSurfaceVariant
              else MaterialTheme.colorScheme.error,
          )
        },
        trailingContent = { Button(onSignIn) { Text("Sign in") } },
      )
  }
}
