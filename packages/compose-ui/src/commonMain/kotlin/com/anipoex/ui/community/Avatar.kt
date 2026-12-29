package com.anipoex.ui.community

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage

/** The first letter of the name until the picture loads, or without one. */
@Composable
internal fun Avatar(name: String, url: String?, modifier: Modifier = Modifier, size: Dp = 40.dp) {
  val colors = MaterialTheme.colorScheme
  Box(
    modifier.size(size).clip(CircleShape).background(colors.primaryContainer).clearAndSetSemantics {},
    Alignment.Center,
  ) {
    Text(name.take(1).uppercase(), color = colors.onPrimaryContainer, style = MaterialTheme.typography.labelLarge)
    AsyncImage(url, contentDescription = null, Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
  }
}
