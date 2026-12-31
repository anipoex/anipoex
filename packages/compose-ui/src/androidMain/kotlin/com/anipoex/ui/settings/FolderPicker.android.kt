package com.anipoex.ui.settings

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts.OpenDocumentTree
import androidx.compose.runtime.Composable

/** The clouds' own apps keep no folder here. */
internal actual val FOLDER_NOTE = "A folder a sync app keeps in your cloud"

@Composable
internal actual fun rememberFolderPicker(onPicked: (String) -> Unit): () -> Unit {
  val picker = rememberLauncherForActivityResult(OpenDocumentTree()) { it?.let { onPicked("$it") } }
  return { picker.launch(null) }
}
