package com.anipoex.ui.reader

import androidx.compose.ui.graphics.asComposeImageBitmap
import java.io.File
import java.net.URI
import org.jetbrains.skia.Bitmap
import org.jetbrains.skia.Codec
import org.jetbrains.skia.Data
import org.jetbrains.skia.IRect

internal actual fun openPage(uri: String): PageFile =
  CodecFile(Codec.makeFromData(Data.makeFromBytes(File(URI(uri)).readBytes())))

/** Skia reads no part of an image, so it is whole in memory while its page is near. */
private class CodecFile(codec: Codec) : PageFile {
  override val width = codec.width
  override val height = codec.height
  private val whole by lazy { codec.readPixels().setImmutable() }

  override fun band(top: Int, height: Int, target: Int) =
    Bitmap()
      .also { check(whole.extractSubset(it, IRect.makeXYWH(0, top, width, height))) }
      .setImmutable()
      .asComposeImageBitmap()

  // Its bands share the memory, which goes with the last of them.
  override fun close() = Unit
}
