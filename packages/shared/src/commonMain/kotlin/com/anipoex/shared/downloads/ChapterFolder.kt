package com.anipoex.shared.downloads

import okio.FileNotFoundException
import okio.FileSystem
import okio.Path

/** `downloads/<manga> [id]/<source> [id]/<chapter> [hash].cbz`; not [local] while only the cloud has it. */
class StoredFile(val path: String, val local: Boolean)

/** The cloud couldn't bring the file. */
class InTheCloud : Exception("This chapter is still in the cloud. Connect to download it.")

/** The chapters in a folder. It blocks, and fails with any exception. */
interface ChapterFolder {
  /** Only the app's own; a folder that is gone fails. */
  fun list(): List<StoredFile>

  /** Whole, from an address of the engine's. Returns its path: a renamed folder keeps its name. */
  fun put(path: String, from: String): String

  /** An address the engine opens, once the file is on the device. */
  fun open(path: String): String

  /** An address another folder's [put] takes: [copy], filled, when only this one can read the file. */
  fun take(path: String, copy: String): String = open(path)

  /** With the folders it leaves empty. */
  fun remove(path: String)
}

/** `file:` as the engine writes and reads them. */
internal expect fun Path.address(): String

internal expect fun String.file(): Path

/** A backup would grow by gigabytes that can be downloaded again. */
internal expect fun Path.outOfBackups()

/** One this system opens by its path. */
internal class PathChapters(
  private val root: Path,
  private val disk: FileSystem = FileSystem.SYSTEM,
  /** The app's: made when it isn't there yet. */
  private val own: Boolean = false,
  /** A file's real name, and whether it is on the device. */
  private val look: (Path) -> Pair<String, Boolean> = { it.name to true },
) : ChapterFolder {
  /** Without its drive or its cloud app it isn't there: that is no empty folder. */
  private fun ready() {
    if (own) disk.createDirectories(root) else disk.list(root)
  }

  override fun list(): List<StoredFile> {
    ready()
    fun folders(path: Path) = disk.listOrNull(path).orEmpty().filter { !idOf(it.name).isNullOrEmpty() }
    return folders(root / DOWNLOADS).flatMap(::folders).flatMap { source ->
      disk.listOrNull(source).orEmpty().mapNotNull { file ->
        val (name, local) = look(file)
        StoredFile("$DOWNLOADS/${source.parent!!.name}/${source.name}/$name", local).takeIf { isDownload(it.path) }
      }
    }
  }

  fun at(path: String) = path.split("/").fold(root) { folder, part -> folder / part }

  /** [path] in the folders that have its ids. */
  fun into(path: String): String {
    val parts = path.split("/")
    return parts.drop(1).dropLast(1).fold(parts.first()) { folder, part ->
      val same = disk.listOrNull(at(folder)).orEmpty().map { it.name }.filter { idOf(it) == idOf(part) }
      "$folder/${if (part in same) part else same.firstOrNull() ?: part}"
    } + "/${parts.last()}"
  }

  override fun put(path: String, from: String): String {
    ready()
    val kept = into(path)
    val file = at(kept)
    disk.createDirectories(file.parent!!)
    if (own) at(DOWNLOADS).outOfBackups()
    // Beside it and moved in, so that a cloud never takes half a file.
    val half = file.parent!! / ".${file.name}.tmp"
    try {
      disk.copy(from.file(), half)
      disk.atomicMove(half, file)
    } catch (failed: Exception) {
      disk.delete(half)
      throw failed
    }
    return kept
  }

  override fun open(path: String): String {
    val file = at(path)
    if (!disk.exists(file)) throw FileNotFoundException("$file")
    return file.address()
  }

  override fun remove(path: String) {
    disk.delete(at(path))
    var folder = path.substringBeforeLast('/')
    while (folder != DOWNLOADS && disk.listOrNull(at(folder))?.isEmpty() == true) {
      disk.delete(at(folder))
      folder = folder.substringBeforeLast('/')
    }
  }
}
