package com.anipoex.ui.library

import android.content.Context
import android.graphics.Bitmap
import coil3.SingletonImageLoader
import coil3.request.ImageRequest
import coil3.request.SuccessResult
import coil3.request.allowHardware
import coil3.toBitmap

/** For what the system draws, from the covers the app keeps; null when it can't be had. */
suspend fun Context.coverBitmap(url: String, pixels: Int): Bitmap? {
  val request = ImageRequest.Builder(this).data(url).size(pixels).allowHardware(false).build()
  return (SingletonImageLoader.get(this).execute(request) as? SuccessResult)?.image?.toBitmap()
}
