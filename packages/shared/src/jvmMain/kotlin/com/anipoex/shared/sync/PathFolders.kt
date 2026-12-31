package com.anipoex.shared.sync

import com.anipoex.shared.downloads.ChapterFolder
import com.anipoex.shared.downloads.PathChapters
import okio.FileSystem
import okio.Path.Companion.toPath
import okio.SYSTEM

/** Each saved as its path. */
object PathFolders : Folders {
  override fun open(location: String): SharedFolder = PathFolder(location.toPath(), FileSystem.SYSTEM)

  override fun chapters(location: String): ChapterFolder = PathChapters(location.toPath())

  /** A whole drive has no name. */
  override fun name(location: String) = location.toPath().name.ifEmpty { location }
}
