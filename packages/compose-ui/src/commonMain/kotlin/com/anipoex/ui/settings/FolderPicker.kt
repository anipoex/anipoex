package com.anipoex.ui.settings

import androidx.compose.runtime.Composable

/** What keeps it the same on every device, before one is chosen. */
internal expect val FOLDER_NOTE: String

/** Opens the system's; [onPicked] isn't called when it is left. */
@Composable internal expect fun rememberFolderPicker(onPicked: (String) -> Unit): () -> Unit
