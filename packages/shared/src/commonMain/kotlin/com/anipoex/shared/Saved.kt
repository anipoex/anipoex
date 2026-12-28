package com.anipoex.shared

/** Small choices the app keeps on this device. */
interface Saved {
  fun read(key: String): String?

  fun write(key: String, value: String)
}
