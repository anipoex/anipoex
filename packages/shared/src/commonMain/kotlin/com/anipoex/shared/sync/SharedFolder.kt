package com.anipoex.shared.sync

import com.anipoex.shared.downloads.ChapterFolder

/** In the folder the user picks: what else it holds isn't the sync's. */
const val SYNC_FOLDER = "sync"

/** [version] changes when the file is rewritten; null when it can't be known. */
class FolderFile(val name: String, val version: String?)

/**
 * The sync's part of a folder that another app keeps the same on every device.
 * It blocks, and fails with any exception.
 */
interface SharedFolder {
  /** Empty while nothing has synced through it; a folder that is gone fails. */
  fun list(): List<FolderFile>

  /** Null when it is gone. */
  fun read(name: String): String?

  /** Whole: another device never gets half a file. */
  fun write(name: String, text: String)

  fun remove(name: String)
}

/** How this system keeps and opens the folders the user picks, each by the text it was saved as. */
interface Folders {
  /** What to save of one the picker gave. It blocks, and fails when the app can't keep it. */
  fun keep(picked: String): String = picked

  /** Only what it reads later can fail. */
  fun open(location: String): SharedFolder

  /** The downloaded chapters in the same folder, or in another one. */
  fun chapters(location: String): ChapterFolder

  /** It isn't used anymore. [next] is instead, and can be the same one with a new name. */
  fun close(location: String, next: String? = null) = Unit

  fun name(location: String): String
}
