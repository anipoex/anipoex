@file:OptIn(BetaInteropApi::class, ExperimentalForeignApi::class)

package com.anipoex.shared.sync

import kotlinx.cinterop.BetaInteropApi
import kotlinx.cinterop.CPointer
import kotlinx.cinterop.ExperimentalForeignApi
import kotlinx.cinterop.ObjCObjectVar
import kotlinx.cinterop.alloc
import kotlinx.cinterop.memScoped
import kotlinx.cinterop.ptr
import kotlinx.cinterop.value
import okio.FileSystem
import okio.IOException
import okio.Path.Companion.toPath
import okio.SYSTEM
import platform.Foundation.NSData
import platform.Foundation.NSError
import platform.Foundation.NSFileCoordinator
import platform.Foundation.NSFileCoordinatorWritingForDeleting
import platform.Foundation.NSFileCoordinatorWritingForReplacing
import platform.Foundation.NSFileManager
import platform.Foundation.NSURL
import platform.Foundation.base64EncodedStringWithOptions
import platform.Foundation.create

private typealias ErrorPointer = CPointer<ObjCObjectVar<NSError?>>

private fun <T : Any> attempt(call: (ErrorPointer) -> T?): T = memScoped {
  val error = alloc<ObjCObjectVar<NSError?>>()
  call(error.ptr) ?: throw IOException(error.value?.localizedDescription ?: "The folder can't be opened")
}

/**
 * Each saved as its name and, in the next line, a bookmark: a phone gives the
 * folder only to who picked it, and that brings it back after a relaunch.
 */
object BookmarkedFolders : Folders {
  /** Of the one the user just picked. */
  @Throws(IOException::class)
  fun location(url: NSURL): String {
    val opened = url.startAccessingSecurityScopedResource()
    try {
      val bookmark = attempt { url.bookmarkDataWithOptions(0u, null, null, it) }
      val name = NSFileManager.defaultManager.displayNameAtPath(url.path!!)
      return "$name\n${bookmark.base64EncodedStringWithOptions(0u)}"
    } finally {
      if (opened) url.stopAccessingSecurityScopedResource()
    }
  }

  override fun open(location: String): SharedFolder = BookmarkedFolder(location.substringAfterLast('\n'))

  override fun name(location: String) = location.substringBeforeLast('\n')
}

private class BookmarkedFolder(private val bookmark: String) : SharedFolder {
  /** Its access stays open as long as the app. */
  private var opened: NSURL? = null

  private val folder: PathFolder
    get() = PathFolder((opened ?: find()).path!!.toPath(), FileSystem.SYSTEM)

  private fun find(): NSURL {
    val data = NSData.create(bookmark, 0u) ?: throw IOException("Not a bookmark")
    val url = attempt { NSURL.URLByResolvingBookmarkData(data, 0u, null, null, it) }
    opened?.stopAccessingSecurityScopedResource()
    url.startAccessingSecurityScopedResource()
    return url.also { opened = it }
  }

  override fun list(): List<FolderFile> {
    val files =
      try {
        folder.list()
      } catch (_: IOException) {
        // Moved while in use: its bookmark knows where.
        find()
        folder.list()
      }
    return files.map { FolderFile(it.name.downloaded(), it.version) }
  }

  /** iCloud keeps one it hasn't downloaded as `.<name>.icloud`. */
  private fun String.downloaded() =
    if (startsWith(".") && endsWith(".icloud")) drop(1).removeSuffix(".icloud") else this

  /** Waits for iCloud to download it. */
  override fun read(name: String): String? =
    coordinated { error, work ->
      coordinateReadingItemAtURL(url(name), 0u, error) { work { folder.read(name) } }
    }

  override fun write(name: String, text: String) =
    coordinated { error, work ->
      coordinateWritingItemAtURL(url(name), NSFileCoordinatorWritingForReplacing, error) {
        work { folder.write(name, text) }
      }
    }

  override fun remove(name: String) =
    coordinated { error, work ->
      coordinateWritingItemAtURL(url(name), NSFileCoordinatorWritingForDeleting, error) {
        work { folder.remove(name) }
      }
    }

  private fun url(name: String) = NSURL.fileURLWithPath("${folder.files / name}")

  /** A Kotlin exception can't cross the system's own call. */
  private fun <T> coordinated(ask: NSFileCoordinator.(ErrorPointer, (() -> T) -> Unit) -> Unit): T {
    var done: Result<T>? = null
    return attempt { error ->
      NSFileCoordinator(null).ask(error) { work -> done = runCatching(work) }
      done
    }.getOrThrow()
  }
}
