@file:OptIn(BetaInteropApi::class, ExperimentalForeignApi::class)

package com.anipoex.shared.sync

import com.anipoex.shared.downloads.ChapterFolder
import com.anipoex.shared.downloads.InTheCloud
import com.anipoex.shared.downloads.PathChapters
import com.anipoex.shared.downloads.StoredFile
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
import okio.Path
import okio.Path.Companion.toPath
import okio.SYSTEM
import platform.Foundation.NSData
import platform.Foundation.NSError
import platform.Foundation.NSFileCoordinator
import platform.Foundation.NSFileCoordinatorWritingForDeleting
import platform.Foundation.NSFileCoordinatorWritingForReplacing
import platform.Foundation.NSFileCoordinatorWritingOptions
import platform.Foundation.NSFileManager
import platform.Foundation.NSThread
import platform.Foundation.NSURL
import platform.Foundation.NSURLUbiquitousItemDownloadingStatusKey
import platform.Foundation.NSURLUbiquitousItemDownloadingStatusNotDownloaded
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

  override fun open(location: String): SharedFolder = BookmarkedFolder(Bookmark(location.substringAfterLast('\n')))

  override fun chapters(location: String): ChapterFolder =
    BookmarkedChapters(Bookmark(location.substringAfterLast('\n')))

  override fun name(location: String) = location.substringBeforeLast('\n')
}

private class Bookmark(private val text: String) {
  /** Its access stays open as long as the app. */
  private var opened: NSURL? = null

  val path: Path
    get() = (opened ?: find()).path!!.toPath()

  /** Moved while in use: its bookmark knows where. */
  fun <T> listed(list: () -> T): T =
    try {
      list()
    } catch (_: IOException) {
      find()
      list()
    }

  private fun find(): NSURL {
    val data = NSData.create(text, 0u) ?: throw IOException("Not a bookmark")
    val url = attempt { NSURL.URLByResolvingBookmarkData(data, 0u, null, null, it) }
    opened?.stopAccessingSecurityScopedResource()
    url.startAccessingSecurityScopedResource()
    return url.also { opened = it }
  }
}

/** iCloud keeps one it hasn't downloaded as `.<name>.icloud`. */
private fun String.downloaded() =
  if (startsWith(".") && endsWith(".icloud")) drop(1).removeSuffix(".icloud") else this

private fun Path.stub() = parent!! / ".$name.icloud"

/** A Kotlin exception can't cross the system's own call. */
private fun <T> coordinated(ask: NSFileCoordinator.(ErrorPointer, (() -> T) -> Unit) -> Unit): T {
  var done: Result<T>? = null
  return attempt { error ->
    NSFileCoordinator(null).ask(error) { work -> done = runCatching(work) }
    done
  }.getOrThrow()
}

private fun <T> writing(file: Path, how: NSFileCoordinatorWritingOptions, work: () -> T): T =
  coordinated { error, done ->
    coordinateWritingItemAtURL(NSURL.fileURLWithPath("$file"), how, error) { done(work) }
  }

private class BookmarkedFolder(private val bookmark: Bookmark) : SharedFolder {
  private val folder: PathFolder
    get() = PathFolder(bookmark.path, FileSystem.SYSTEM)

  override fun list(): List<FolderFile> =
    bookmark.listed { folder.list() }.map { FolderFile(it.name.downloaded(), it.version) }

  /** Waits for iCloud to download it. */
  override fun read(name: String): String? =
    coordinated { error, work ->
      coordinateReadingItemAtURL(NSURL.fileURLWithPath("${folder.files / name}"), 0u, error) { work { folder.read(name) } }
    }

  override fun write(name: String, text: String) =
    writing(folder.files / name, NSFileCoordinatorWritingForReplacing) { folder.write(name, text) }

  override fun remove(name: String) =
    writing(folder.files / name, NSFileCoordinatorWritingForDeleting) { folder.remove(name) }
}

/** How long one that only the cloud has can take to come. */
private const val WAIT = 60

private class BookmarkedChapters(private val bookmark: Bookmark) : ChapterFolder {
  private val folder: PathChapters
    get() = PathChapters(bookmark.path) { it.name.downloaded() to it.isHere() }

  override fun list(): List<StoredFile> = bookmark.listed { folder.list() }

  override fun put(path: String, from: String): String {
    val folder = folder
    val kept = folder.into(path)
    return writing(folder.at(kept), NSFileCoordinatorWritingForReplacing) { folder.put(kept, from) }
  }

  override fun open(path: String): String {
    val file = folder.at(path)
    if (!file.isHere()) {
      NSFileManager.defaultManager.startDownloadingUbiquitousItemAtURL(NSURL.fileURLWithPath("$file"), null)
      var tries = WAIT * 2
      while (!file.isHere()) {
        if (tries-- == 0) throw InTheCloud()
        NSThread.sleepForTimeInterval(0.5)
      }
    }
    return folder.open(path)
  }

  override fun remove(path: String) {
    val folder = folder
    writing(folder.at(path), NSFileCoordinatorWritingForDeleting) {
      FileSystem.SYSTEM.delete(folder.at(path).stub())
      folder.remove(path)
    }
  }

  /** One in no cloud has no status, and an old copy is still the chapter. */
  private fun Path.isHere(): Boolean = memScoped {
    if (name != name.downloaded() || !FileSystem.SYSTEM.exists(this@isHere)) {
      return !FileSystem.SYSTEM.exists(stub()) && name == name.downloaded()
    }
    val status = alloc<ObjCObjectVar<Any?>>()
    // A new address each time: one keeps the first answer.
    NSURL.fileURLWithPath("${this@isHere}")
      .getResourceValue(status.ptr, NSURLUbiquitousItemDownloadingStatusKey, null)
    status.value != NSURLUbiquitousItemDownloadingStatusNotDownloaded
  }
}
