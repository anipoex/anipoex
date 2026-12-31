package com.anipoex.ui.reader

import androidx.compose.ui.graphics.ImageBitmap

/** An image on disk, decoded in bands: a tall page is never whole on the GPU. */
internal interface PageFile {
  val width: Int
  val height: Int

  /** For a page drawn [target] pixels wide; it may come larger. Never from the main thread. */
  fun band(top: Int, height: Int, target: Int): ImageBitmap

  fun close()
}

/** Reads only its size. Throws when it is no image. Never from the main thread. */
internal expect fun openPage(uri: String): PageFile
