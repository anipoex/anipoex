package com.anipoex.ui.shell

import androidx.compose.runtime.Composable

/** Whether a screen reader is driving by touch: what slides away is out of its reach. */
@Composable internal expect fun rememberTouchExploration(): Boolean
