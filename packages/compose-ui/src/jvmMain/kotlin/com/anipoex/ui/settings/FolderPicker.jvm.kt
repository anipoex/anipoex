package com.anipoex.ui.settings

import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import io.github.vinceglb.filekit.FileKit
import io.github.vinceglb.filekit.dialogs.FileKitDialogParent
import io.github.vinceglb.filekit.dialogs.FileKitDialogSettings
import io.github.vinceglb.filekit.dialogs.openDirectoryPicker
import io.github.vinceglb.filekit.path
import java.awt.KeyboardFocusManager
import kotlinx.coroutines.launch

internal actual val FOLDER_NOTE = "OneDrive, iCloud Drive or any synced folder"

@Composable
internal actual fun rememberFolderPicker(onPicked: (String) -> Unit): () -> Unit {
  val scope = rememberCoroutineScope()
  return {
    val window = KeyboardFocusManager.getCurrentKeyboardFocusManager().activeWindow
    val settings = FileKitDialogSettings("Choose a folder", window?.let { FileKitDialogParent.awt(it) })
    scope.launch { FileKit.openDirectoryPicker(dialogSettings = settings)?.let { onPicked(it.path) } }
  }
}
