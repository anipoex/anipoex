package com.anipoex.next

import com.anipoex.shared.Saved
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.util.Properties

class SavedFile(private val file: File) : Saved {
  private val values = Properties()

  init {
    try {
      if (file.exists()) file.reader().use(values::load)
    } catch (_: IOException) {
      values.clear()
    } catch (_: IllegalArgumentException) {
      values.clear()
    }
  }

  override fun read(key: String): String? = values.getProperty(key)

  /** A full disk loses the choice at the next launch, not the app. */
  override fun write(key: String, value: String) {
    values.setProperty(key, value)
    try {
      file.parentFile.mkdirs()
      // Whole or not at all: the app can close halfway.
      val next = File(file.path + ".next")
      next.writer().use { values.store(it, null) }
      Files.move(next.toPath(), file.toPath(), StandardCopyOption.REPLACE_EXISTING)
    } catch (_: IOException) {
    }
  }
}
