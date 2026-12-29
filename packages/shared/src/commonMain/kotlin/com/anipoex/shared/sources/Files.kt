package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.SourceManga
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import okio.FileSystem
import okio.IOException
import okio.Path
import okio.SYSTEM

/** A source's page for a manga and its own chapters there, as it lists them. */
@Serializable internal class StoredChapters(val manga: SourceManga, val chapters: List<Chapter>)

internal typealias Probes = Map<String, Map<String, Probe>>

/**
 * What is too large for `Saved`. All of it can be read again from the sources,
 * so a file that can't be read or written is only a slower next time.
 */
internal class Files(private val folder: Path) {
  private val json = Json { ignoreUnknownKeys = true }
  private val writing = Mutex()

  suspend fun chapters(manga: Int, source: String): StoredChapters? =
    chaptersPath(manga, source)?.let { read<StoredChapters>(it) }

  suspend fun keep(manga: Int, source: String, value: StoredChapters) {
    chaptersPath(manga, source)?.let { write(it) { json.encodeToString(value) } }
  }

  suspend fun probes(): Probes = read<Probes>(folder / PROBES).orEmpty()

  /** [now] is asked for last, so the newest is what stays. */
  suspend fun keepProbes(now: () -> Probes) = write(folder / PROBES) { json.encodeToString(now()) }

  /** Null for an id that can't be a file's name. */
  private fun chaptersPath(manga: Int, source: String): Path? =
    if (NAME.matches(source)) folder / "chapters" / "$manga-$source.json" else null

  private suspend inline fun <reified T> read(path: Path): T? =
    withContext(Dispatchers.Default) {
      try {
        json.decodeFromString<T>(FileSystem.SYSTEM.read(path) { readUtf8() })
      } catch (_: IOException) {
        null
      } catch (_: IllegalArgumentException) {
        null
      }
    }

  /** Moved into place whole: a stop halfway leaves the last one. */
  private suspend fun write(path: Path, text: () -> String) =
    withContext(Dispatchers.Default) {
      writing.withLock {
        try {
          val half = folder / "half.json"
          path.parent?.let { FileSystem.SYSTEM.createDirectories(it) }
          FileSystem.SYSTEM.write(half) { writeUtf8(text()) }
          FileSystem.SYSTEM.atomicMove(half, path)
        } catch (_: IOException) {}
      }
    }

  private companion object {
    const val PROBES = "source-probes.json"
    val NAME = Regex("[A-Za-z0-9_-]{1,100}")
  }
}
