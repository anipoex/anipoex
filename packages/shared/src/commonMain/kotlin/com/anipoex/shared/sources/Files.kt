package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.SourceManga
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.decodeFromJsonElement
import okio.FileSystem
import okio.IOException
import okio.Path
import okio.SYSTEM

/** A source's page for a manga and its own chapters there, as it lists them. */
@Serializable internal class StoredChapters(val manga: SourceManga, val chapters: List<Chapter>)

/** What is too large for `Saved`. */
internal class Files(
  private val folder: Path,
  private val disk: FileSystem = FileSystem.SYSTEM,
  val worker: CoroutineDispatcher = Dispatchers.Default,
) {
  private val json = Json { ignoreUnknownKeys = true }
  private val writing = Mutex()

  suspend fun chapters(manga: Int, source: String): StoredChapters? =
    chaptersPath(manga, source)?.let { read<StoredChapters>(it) }

  suspend fun keep(manga: Int, source: String, value: StoredChapters) {
    chaptersPath(manga, source)?.let { write(it) { json.encodeToString(value) } }
  }

  suspend fun drop(manga: Int, source: String) {
    val path = chaptersPath(manga, source) ?: return
    withContext(worker) {
      writing.withLock {
        try {
          disk.delete(path)
        } catch (_: IOException) {}
      }
    }
  }

  /** Without the entries this version can't read; null when the file is there and can't be opened. */
  suspend inline fun <reified T> table(name: String): Map<String, T>? =
    withContext(worker) {
      val path = folder / "$name.json"
      try {
        val entries = valid { json.decodeFromString<Map<String, JsonElement>>(disk.read(path) { readUtf8() }) }
        entries.orEmpty().mapNotNull { (key, value) ->
          valid { json.decodeFromJsonElement<T>(value) }?.let { key to it }
        }.toMap()
      } catch (_: IOException) {
        if (disk.exists(path)) null else emptyMap()
      }
    }

  suspend inline fun <reified T> keepTable(name: String, table: Map<String, T>) =
    write(folder / "$name.json") { json.encodeToString(table) }

  private inline fun <T> valid(decode: () -> T): T? =
    try {
      decode()
    } catch (_: IllegalArgumentException) {
      null
    }

  /** Null for an id that can't be a file's name. */
  private fun chaptersPath(manga: Int, source: String): Path? =
    if (NAME.matches(source)) folder / "chapters" / "$manga-$source.json" else null

  private suspend inline fun <reified T> read(path: Path): T? =
    withContext(worker) {
      try {
        valid { json.decodeFromString<T>(disk.read(path) { readUtf8() }) }
      } catch (_: IOException) {
        null
      }
    }

  /** Moved into place whole: a stop halfway leaves the last one. */
  private suspend fun write(path: Path, text: () -> String) =
    withContext(worker) {
      writing.withLock {
        try {
          val half = folder / "half.json"
          path.parent?.let { disk.createDirectories(it) }
          disk.write(half) { writeUtf8(text()) }
          disk.atomicMove(half, path)
        } catch (_: IOException) {}
      }
    }

  private companion object {
    val NAME = Regex("[A-Za-z0-9_-]{1,100}")
  }
}
