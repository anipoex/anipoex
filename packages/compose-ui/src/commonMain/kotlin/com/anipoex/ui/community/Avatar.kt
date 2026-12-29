package com.anipoex.ui.community

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage

/** The first [letters] of the name until the picture loads, or without one. */
@Composable
internal fun Avatar(
  name: String,
  url: String?,
  modifier: Modifier = Modifier,
  size: Dp = 40.dp,
  shape: Shape = CircleShape,
  letters: String = name.take(1).uppercase(),
  fill: Color = MaterialTheme.colorScheme.primaryContainer,
  ink: Color = MaterialTheme.colorScheme.onPrimaryContainer,
) {
  // Some pictures are partly clear, and the letters would show through.
  var loaded by remember(url) { mutableStateOf(false) }
  Box(
    modifier.size(size)
      .clip(shape)
      .background(if (loaded) Color.Transparent else fill)
      .clearAndSetSemantics {},
    Alignment.Center,
  ) {
    if (!loaded) Text(letters, color = ink, style = MaterialTheme.typography.labelLarge)
    AsyncImage(
      url,
      contentDescription = null,
      Modifier.fillMaxSize(),
      onSuccess = { loaded = true },
      contentScale = ContentScale.Crop,
    )
  }
}
