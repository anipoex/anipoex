package com.anipoex.ui.shell

import androidx.compose.runtime.Composable

/** Opens the system's sheet to share a text; null where there is none. */
@Composable internal expect fun rememberShare(): ((String) -> Unit)?
