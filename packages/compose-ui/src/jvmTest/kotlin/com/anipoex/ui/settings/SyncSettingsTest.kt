package com.anipoex.ui.settings

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.UriHandler
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.runComposeUiTest
import com.anipoex.shared.sync.Connecting
import com.anipoex.shared.sync.DeviceKind
import com.anipoex.shared.sync.Sync
import com.anipoex.shared.sync.SyncAccount
import com.anipoex.shared.sync.SyncFolder
import com.anipoex.shared.sync.SyncState
import com.anipoex.shared.sync.SyncedDevice
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.emptyFlow

@OptIn(ExperimentalTestApi::class)
class SyncSettingsTest {
  private val asked = mutableListOf<String>()
  private val state = MutableStateFlow(SyncState())
  private val connected =
    SyncState(
      SyncAccount("reader", null, "https://gist.example.org/1"),
      devices =
        listOf(device("1", "Phone", DeviceKind.Phone, current = true), device("2", "Mac", DeviceKind.Computer)),
    )

  private fun device(id: String, title: String, kind: DeviceKind, current: Boolean = false) =
    SyncedDevice(id, title, kind, current)

  private val sync =
    object : Sync {
      override val state = this@SyncSettingsTest.state
      override val said = emptyFlow<String>()

      private fun ask(what: String): Job = CompletableDeferred(Unit).also { asked += what }

      override fun connect() = ask("connect")

      override fun cancelConnect() {
        ask("cancel")
      }

      override fun disconnect() = ask("disconnect")

      override fun useFolder(picked: String) = ask("use $picked")

      override fun stopFolder() = ask("stop folder")

      override fun now() = ask("now")

      override fun every(minutes: Int) {
        ask("every $minutes")
      }

      override fun cameBack() {}

      override fun left() = Job()

      override fun forget(device: SyncedDevice) = ask("forget ${device.title}")
    }

  private fun page(start: SyncState, check: ComposeUiTest.() -> Unit) = runComposeUiTest {
    state.value = start
    val links = object : UriHandler {
      override fun openUri(uri: String) {
        asked += "open $uri"
      }
    }
    setContent {
      val now by state.collectAsState()
      CompositionLocalProvider(LocalUriHandler provides links) {
        Column {
          WhenItSyncs(now)
          LazyColumn { syncSettings(now, sync) { asked += "pick" } }
        }
        now.connecting?.let { ConnectSheet(it, onRetry = { sync.connect() }, onDismiss = sync::cancelConnect) }
      }
    }
    check()
  }

  @Test
  fun withoutAnAccountItOnlyOffersToConnect() = page(SyncState()) {
    onNodeWithText("Not connected").assertExists()
    onNodeWithText("Check for changes").assertDoesNotExist()
    onNodeWithText("Devices").assertDoesNotExist()
    onNodeWithText("Connect").performClick()
    assertEquals(listOf("connect"), asked)
  }

  @Test
  fun theCodeIsCopiedAndGitHubOpens() = page(SyncState(connecting = Connecting())) {
    onNodeWithText("Copy code and open GitHub").assertIsNotEnabled()
    state.value = SyncState(connecting = Connecting("ABCD-1234", "https://github.example.org/device"))
    onNodeWithText("ABCD-1234").assertExists()
    onNodeWithText("Copy code and open GitHub").performClick()
    onNodeWithContentDescription("Close").performClick()
    waitForIdle()
    assertEquals(listOf("open https://github.example.org/device", "cancel"), asked)
  }

  @Test
  fun aFailedCodeSaysWhyAndIsAskedAgain() = page(SyncState(connecting = Connecting("A", "b", "The code expired"))) {
    onNodeWithText("The code expired").assertExists()
    onNodeWithText("Waiting for GitHub…").assertDoesNotExist()
    onNodeWithText("Try again").performClick()
    assertEquals(listOf("connect"), asked)
  }

  @Test
  fun theAccountSyncsOpensItsGistAndLeavesWhenSure() = page(connected) {
    onNodeWithText("Not synced yet").assertExists()
    onNodeWithContentDescription("Sync now").performClick()
    onNodeWithText("reader").performClick()
    onNodeWithText("Open gist on GitHub").performClick()
    onNodeWithText("reader").performClick()
    onNodeWithText("Disconnect").performClick()
    onNodeWithText("Cancel").performClick()
    onNodeWithText("reader").performClick()
    onNodeWithText("Disconnect").performClick()
    onNodeWithText("Disconnect").performClick()
    waitForIdle()
    assertEquals(listOf("now", "open https://gist.example.org/1", "disconnect"), asked)
  }

  @Test
  fun aRevokedAccessOffersToReconnect() =
    page(connected.copy(revoked = true, problem = "GitHub access was revoked")) {
      onNodeWithText("GitHub access was revoked").assertExists()
      onNodeWithContentDescription("Sync now").assertDoesNotExist()
      onNodeWithText("Reconnect").performClick()
      assertEquals(listOf("connect"), asked)
      state.value = connected.copy(busy = true)
      onNodeWithText("Syncing…").assertExists()
      onNodeWithContentDescription("Syncing").assertExists()
    }

  @Test
  fun howOftenItLooksIsAChoice() = page(connected) {
    onNodeWithText("5 min").performClick()
    onNodeWithText("Off").performClick()
    waitForIdle()
    assertEquals(listOf("every 0"), asked)
  }

  @Test
  fun anotherDeviceIsForgottenWhenSure() = page(connected) {
    onNodeWithText("This device", useUnmergedTree = true).assertExists()
    onNodeWithContentDescription("Actions for Phone").assertDoesNotExist()
    onNodeWithContentDescription("Actions for Mac").performClick()
    onNodeWithText("Forget").performClick()
    onNodeWithText("Forget Mac?").assertExists()
    onNodeWithText("Forget").performClick()
    waitForIdle()
    assertEquals(listOf("forget Mac"), asked)
  }

  @Test
  fun aFolderIsChosen() = page(SyncState()) {
    onNodeWithText("Folder").assertExists()
    onNodeWithText("Choose").performClick()
    assertEquals(listOf("pick"), asked)
  }

  @Test
  fun aFolderAloneSyncsChangesAndStopsWhenSure() = page(SyncState(folder = SyncFolder("Cloud"))) {
    onNodeWithText("Not connected").assertExists()
    onNodeWithText("Not synced yet").assertExists()
    onNodeWithText("Check for changes").assertExists()
    onNodeWithContentDescription("Sync now").performClick()
    onNodeWithText("Cloud").performClick()
    onNodeWithText("Change folder").performClick()
    onNodeWithText("Cloud").performClick()
    onNodeWithText("Stop syncing").performClick()
    onNodeWithText("Stop syncing through this folder?").assertExists()
    onNodeWithText("Stop").performClick()
    waitForIdle()
    assertEquals(listOf("now", "pick", "stop folder"), asked)
    state.value = SyncState(folder = SyncFolder("Cloud", problem = "The folder can't be opened. Choose it again."))
    onNodeWithText("The folder can't be opened. Choose it again.").assertExists()
  }

  @Test
  fun itSaysWhenItSyncs() = page(connected) {
    onNodeWithContentDescription("When it syncs").performClick()
    onNodeWithText("Every 5 min while it's open", substring = true).assertExists()
  }
}
