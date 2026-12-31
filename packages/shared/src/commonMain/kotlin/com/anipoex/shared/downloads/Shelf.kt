package com.anipoex.shared.downloads

import com.anipoex.shared.extensions.Chapter
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext

/** A chapter's files: a cloud can leave a copy beside the first one. */
internal class Stored(val files: List<Pair<ChapterFolder, String>>, val local: Boolean)

/** By `manga/source`, and there by the chapter's hash. */
internal typealias Shelves = Map<String, Map<String, Stored>>

internal fun shelfKey(manga: Int, source: String) = "$manga/$source"

/**
 * What is downloaded, read whole from the folders: [roots] are where the new
 * ones go and then any other place to look, the same ones on every call.
 */
internal class Shelf(private val roots: () -> List<ChapterFolder>, private val worker: CoroutineDispatcher) {
  private val turn = Mutex()
  private var listed = emptyMap<ChapterFolder, List<StoredFile>>()
  private val mutableState = MutableStateFlow<Shelves>(emptyMap())
  val state: StateFlow<Shelves> = mutableState

  /** By manga, from every source. */
  private val mutableCounts = MutableStateFlow<Map<Int, Int>>(emptyMap())
  val counts: StateFlow<Map<Int, Int>> = mutableCounts

  /** A folder that can't be listed keeps what it showed. */
  suspend fun refresh() = turn.withLock { list() }

  private suspend fun list() {
    show(roots().associateWith { folder -> attempt { folder.list() } ?: listed[folder].orEmpty() })
  }

  private suspend fun <T : Any> attempt(work: () -> T): T? =
    try {
      withContext(worker) { work() }
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Exception) {
      null
    }

  /** Every file has its name read: too much for the main thread with thousands. */
  private suspend fun show(now: Map<ChapterFolder, List<StoredFile>>) = withContext(worker) {
    listed = now
    val files = now.flatMap { (folder, files) -> files.map { folder to it } }
    mutableState.update {
      files
        .groupBy { (_, file) -> file.path.split("/").let { "${idOf(it[1])}/${idOf(it[2])}" } }
        .mapValues { (_, files) ->
          files.groupBy { (_, file) -> idOf(file.path.substringAfterLast('/'))!! }.mapValues { (_, copies) ->
            // Those on the device first: the others wait for the cloud.
            val best = copies.sortedByDescending { (_, file) -> file.local }
            Stored(best.map { (folder, file) -> folder to file.path }, best.first().second.local)
          }
        }
    }
    mutableCounts.value = buildMap {
      for ((key, chapters) in state.value) {
        // Another app's own key is no manga of AniList.
        val manga = key.substringBefore('/').toIntOrNull() ?: continue
        put(manga, (get(manga) ?: 0) + chapters.size)
      }
    }
  }

  suspend fun put(manga: Int, title: String, source: String, sourceName: String, chapter: Chapter, packed: String) =
    turn.withLock {
      val folder = roots().first()
      val path = chapterPath(manga, title, source, sourceName, chapter)
      val kept = withContext(worker) { folder.put(path, packed) }
      show(listed + (folder to listed[folder].orEmpty().filter { it.path != kept } + StoredFile(kept, local = true)))
    }

  /** Its address for the engine; null when it isn't downloaded. */
  suspend fun open(manga: Int, source: String, url: String): String? {
    val stored = state.value[shelfKey(manga, source)]?.get(chapterHash(url)) ?: return null
    var problem: Exception? = null
    for ((folder, path) in stored.files) {
      try {
        return withContext(worker) { folder.open(path) }
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: Exception) {
        if (problem !is InTheCloud) problem = failed
      }
    }
    throw problem!!
  }

  /** From every folder; they go from the screen first. */
  suspend fun remove(key: String, hashes: Set<String>) = turn.withLock {
    val gone = state.value[key].orEmpty().filterKeys { it in hashes }.values.flatMap { it.files }
    show(listed.mapValues { (folder, files) -> files.filter { (folder to it.path) !in gone } })
    try {
      withContext(worker) { for ((folder, path) in gone) folder.remove(path) }
    } catch (failed: Exception) {
      list()
      throw failed
    }
  }
}
