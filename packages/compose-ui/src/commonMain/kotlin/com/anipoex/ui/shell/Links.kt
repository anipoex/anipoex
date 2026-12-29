package com.anipoex.ui.shell

import androidx.compose.ui.platform.UriHandler

/** A device without a browser has nowhere to open it, and Android throws. */
internal fun UriHandler.open(url: String) {
  runCatching { openUri(url) }
}
