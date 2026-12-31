package com.anipoex.ui.reader

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.withTransform
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import com.anipoex.shared.reader.Reader
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Width over height of a page not read yet. */
private const val PLACEHOLDER = 0.7f

/** In the image's own pixels. */
private const val BAND = 1024

/** Of the next band, under it: scaled, the edge between two would show. */
private const val OVERLAP = 2

private val decoding = Dispatchers.IO.limitedParallelism(2)

/** The page [index] of the strip, as tall as its image; [list] is another when it can be asked for again. */
@Composable
internal fun PageView(index: Int, list: Int, reader: Reader, strip: StripState) {
  val bands = remember { mutableStateMapOf<Int, ImageBitmap>() }
  val failed = index in strip.failed
  var loading by remember { mutableStateOf(true) }
  var attempt by remember { mutableIntStateOf(0) }
  DisposableEffect(index) { onDispose { strip.failed -= index } }
  LaunchedEffect(list) {
    if (failed) attempt++
  }
  LaunchedEffect(attempt) {
    loading = true
    try {
      val uri = reader.image(index)
      val file = withContext(decoding) { openPage(uri) }
      try {
        strip.sizes[index] = IntSize(file.width, file.height)
        strip.failed -= index
        loading = false
        draw(file, bands) { strip.near(index) }
      } finally {
        withContext(NonCancellable + decoding) { file.close() }
      }
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Exception) {
      bands.clear()
      strip.failed += index
      loading = false
    }
  }

  val number = index + 1
  val size = strip.sizes[index]
  val shape = Modifier.fillMaxWidth().aspectRatio(size?.run { width.toFloat() / height } ?: PLACEHOLDER)
  if (failed) return Failed(number, loading, reader, shape)
  val blank = MaterialTheme.colorScheme.surfaceContainerHighest
  Box(
    shape
      .background(blank)
      .drawBehind { if (size != null) bands.forEach { (at, band) -> band(at, band, size.height) } }
      .semantics {
        contentDescription = if (size != null) "Page $number" else "Loading page $number"
        onClick("Show or hide the controls") {
          strip.toggle()
          true
        }
      },
    Alignment.Center,
  ) {
    if (bands.isEmpty()) Waiting()
  }
}

@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
private fun Waiting() = LoadingIndicator()

/** Keeps the bands of [near] decoded, and only those, until it is cancelled. */
private suspend fun draw(file: PageFile, bands: MutableMap<Int, ImageBitmap>, near: () -> Near?) {
  val last = (file.height - 1) / BAND
  fun wanted(): IntRange {
    val (from, to) = near() ?: return IntRange.EMPTY
    val first = (from * file.height / BAND).toInt().coerceIn(0, last)
    return first..(to * file.height / BAND).toInt().coerceIn(first, last)
  }
  snapshotFlow { wanted() to near()?.width }
    .conflate()
    .collect { (range, width) ->
      bands.keys.filter { it !in range }.forEach(bands::remove)
      for (at in range) {
        if (width == null || at in bands || at !in wanted()) continue
        val top = at * BAND
        val height = minOf(BAND + OVERLAP, file.height - top)
        bands[at] = withContext(decoding) { file.band(top, height, width) }
      }
    }
}

/** At its exact place: on whole pixels a line would jump from one to the next. [height] is the whole image's. */
private fun DrawScope.band(at: Int, band: ImageBitmap, height: Int) {
  val top = at * BAND
  val rows = minOf(BAND + OVERLAP, height - top)
  withTransform({
    translate(top = size.height * top / height)
    scale(size.width / band.width, size.height * rows / height / band.height, Offset.Zero)
  }) {
    drawImage(band, dstSize = IntSize(band.width, band.height), filterQuality = FilterQuality.Medium)
  }
}

/** Asks for the whole list again: the addresses of its images expire. */
@Composable
private fun Failed(number: Int, loading: Boolean, reader: Reader, modifier: Modifier) {
  val scope = rememberCoroutineScope()
  var asking by remember { mutableStateOf(false) }
  val busy = asking || loading
  Box(modifier.background(MaterialTheme.colorScheme.surfaceContainerHighest), Alignment.Center) {
    Column(verticalArrangement = Arrangement.spacedBy(12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
      Text(
        if (busy) "Loading page $number…" else "Couldn't load page $number",
        Modifier.semantics { liveRegion = LiveRegionMode.Polite },
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyMedium,
      )
      FilledTonalButton(
        {
          scope.launch {
            asking = true
            reader.reload()
            asking = false
          }
        },
        enabled = !busy,
      ) {
        if (busy) CircularProgressIndicator(Modifier.size(ButtonDefaults.IconSize), strokeWidth = 2.dp)
        else Text("Retry")
      }
    }
  }
}
