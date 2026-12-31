package com.anipoex.shared.sync

import okio.FileNotFoundException
import okio.FileSystem
import okio.Path

/** One this system opens by its path. */
internal class PathFolder(private val folder: Path, private val disk: FileSystem) : SharedFolder {
  val files = folder / SYNC_FOLDER

  override fun list(): List<FolderFile> {
    // Without its drive or its cloud app it isn't there: that is no empty folder.
    disk.list(folder)
    return (if (disk.exists(files)) disk.list(files) else emptyList()).map { path ->
      val about = disk.metadataOrNull(path)
      FolderFile(path.name, about?.lastModifiedAtMillis?.let { "$it:${about.size}" })
    }
  }

  override fun read(name: String): String? =
    try {
      disk.read(files / name) { readUtf8() }
    } catch (failed: FileNotFoundException) {
      // Windows also says it of one another app holds.
      if (disk.exists(files / name)) throw failed
      null
    }

  override fun write(name: String, text: String) {
    if (!disk.exists(files)) disk.createDirectory(files)
    val half = files / ".$name.tmp"
    try {
      disk.write(half) { writeUtf8(text) }
      disk.atomicMove(half, files / name)
    } catch (failed: Exception) {
      disk.delete(half)
      throw failed
    }
  }

  override fun remove(name: String) = disk.delete(files / name)
}
