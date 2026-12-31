package com.anipoex.ui.shell

import androidx.compose.runtime.Composable

/** Keeps the system's icons readable over the app when its theme isn't the system's. */
@Composable
internal expect fun SystemBars(dark: Boolean)
