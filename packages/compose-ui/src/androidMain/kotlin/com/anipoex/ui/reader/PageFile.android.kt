package com.anipoex.ui.reader

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapRegionDecoder
import android.graphics.Rect
import android.os.Build
import androidx.compose.ui.graphics.asImageBitmap
import java.io.File
import java.io.IOException
import java.net.URI

internal actual fun openPage(uri: String): PageFile {
  val path = File(URI(uri)).path
  val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
  BitmapFactory.decodeFile(path, size)
  if (size.outWidth <= 0) throw IOException("Can't read the image")
  return RegionFile(path, size.outWidth, size.outHeight)
}

/**
 * As Mihon's reader does with its tall pages.
 * @see https://github.com/mihonapp/mihon/blob/main/app/src/main/java/eu/kanade/tachiyomi/ui/reader/viewer/ReaderPageImageView.kt
 */
private class RegionFile(private val path: String, override val width: Int, override val height: Int) : PageFile {
  private var regions: BitmapRegionDecoder? = null
  private var whole: Bitmap? = null

  @Synchronized
  override fun band(top: Int, height: Int, target: Int) =
    (whole?.cut(top, height) ?: region(top, height, target)).asImageBitmap()

  private fun region(top: Int, height: Int, target: Int): Bitmap {
    var sample = 1
    while (width / (sample * 2) >= target) sample *= 2
    val options = BitmapFactory.Options().apply { inSampleSize = sample }
    val band =
      try {
        val decoder = regions ?: open().also { regions = it }
        decoder.decodeRegion(Rect(0, top, width, top + height), options)
      } catch (_: IOException) {
        null
      }
    if (band != null) return band
    // Some formats open only whole.
    val all = BitmapFactory.decodeFile(path) ?: throw IOException("Can't decode the image")
    whole = all
    return all.cut(top, height)
  }

  private fun open() =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) BitmapRegionDecoder.newInstance(path)
    else
      @Suppress("DEPRECATION")
      BitmapRegionDecoder.newInstance(path, false) ?: throw IOException("Can't open the image")

  private fun Bitmap.cut(top: Int, height: Int) = Bitmap.createBitmap(this, 0, top, width, height)

  @Synchronized
  override fun close() {
    regions?.recycle()
    regions = null
    whole = null
  }
}
