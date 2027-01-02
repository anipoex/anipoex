package com.anipoex.shared.downloads

import com.anipoex.shared.Connection
import com.anipoex.shared.Saved
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.sources.Files
import com.anipoex.shared.sources.numberText
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.serialization.Serializable

private const val QUEUE = "download-queue"
private const val PAUSED = "downloads-paused"

enum class DownloadStep { Queued, Running, Paused, Failed }

@Serializable
internal data class QueuedChapter(
  val manga: Int,
  val title: String,
  val source: String,
  val sourceName: String,
  val chapter: Chapter,
  val step: DownloadStep = DownloadStep.Queued,
  /** Of a paused one, 0 to 1: the others' is in [DownloadQueue.progress]. */
  val done: Double = 0.0,
  /** Why it failed. */
  val problem: String? = null,
  /** Of a manga that can be on no list. */
  val cover: String? = null,
) {
  val shelf
    get() = shelfKey(manga, source)

  val hash
    get() = chapterHash(chapter.url)

  val key
    get() = "$shelf/$hash"

  val called
    get() = chapter.name.ifEmpty { if (chapter.number < 0) "Chapter" else "Chapter ${numberText(chapter.number)}" }

  /** As the engine takes its folders' names. */
  val stage
    get() = key.replace('/', '-')
}

internal data class QueueState(
  val items: List<QueuedChapter> = emptyList(),
  /** By the user. */
  val paused: Boolean = false,
  /** Until the connection is back. */
  val offline: Boolean = false,
  /** Until the app is back: the system gives it no more time. */
  val suspended: Boolean = false,
  /** Since the app started. */
  val done: Int = 0,
)

/** The keys of the next chapter of each source: none is before them. */
internal fun firstOfItsSource(items: List<QueuedChapter>): Set<String> =
  items.filter { it.step == DownloadStep.Queued }.distinctBy { it.source }.mapTo(HashSet()) { it.key }

/**
 * One chapter at a time from each source, and the sources together. Call it
 * from the main thread: a stopped chapter ends the page it is fetching.
 */
internal class DownloadQueue(
  private val engine: Extensions,
  private val shelf: Shelf,
  private val files: Files,
  private val saved: Saved,
  private val scope: CoroutineScope,
  private val connection: Connection,
) {
  private class Staged(val done: Int, val count: Int)

  private val mutableState = MutableStateFlow(QueueState(paused = saved.read(PAUSED) == "true"))
  val state: StateFlow<QueueState> = mutableState

  /** Of the running ones, 0 to 1. Apart: it changes with each page. */
  private val mutableProgress = MutableStateFlow<Map<String, Double>>(emptyMap())
  val progress: StateFlow<Map<String, Double>> = mutableProgress

  /** The pages of the stopped ones, only while the app runs: they are in a cache. */
  private val staged = mutableMapOf<String, Staged>()

  /** Sources with a chapter in hand. */
  private val busy = mutableSetOf<String>()
  private var waiting: Job? = null

  private val loading =
    scope.async {
      val read = files.table<QueuedChapter>(QUEUE)
      val items = read.orEmpty().values.map { if (it.step == DownloadStep.Running) it.copy(step = DownloadStep.Queued) else it }
      for (item in items) drop(item)
      shelf.refresh()
      mutableState.update { it.copy(items = items) }
      // One that can't be read is left alone.
      if (read != null) scope.launch { write(items) }
      start()
    }

  private suspend fun write(first: List<QueuedChapter>) {
    var last = first
    state.map { it.items }.distinctUntilChanged().conflate().collect { items ->
      if (items !== last) files.keepTable(QUEUE, items.associateBy { it.key })
      last = items
    }
  }

  /** What was stored is known, and so is the queue. */
  suspend fun loaded() = loading.await()

  /**
   * Those already in the queue or downloaded stay as they are; a failed one is
   * tried again. Returns how many will download now.
   */
  suspend fun add(chapters: List<QueuedChapter>): Int {
    loaded()
    val items = state.value.items
    val failed = items.filter { it.step == DownloadStep.Failed }.mapTo(HashSet()) { it.key }
    val known = items.mapTo(HashSet()) { it.key }
    val new = chapters.filter { !isStored(it) && known.add(it.key) }
    val again = chapters.mapTo(HashSet()) { it.key }.apply { retainAll(failed) }
    mutableState.update { it.copy(items = it.items + new) }
    retry { it.key in again }
    return new.size + again.size
  }

  fun pause(key: String) {
    val done = progress.value[key] ?: 0.0
    change({ it.key == key && it.step == DownloadStep.Running }) { it.copy(step = DownloadStep.Paused, done = done) }
    mutableProgress.update { it - key }
  }

  /** One that was paused or failed. */
  fun resume(key: String) = retry { it.key == key && it.step != DownloadStep.Running }

  /** Before the one of its source that was just before it: the sources don't wait for each other. */
  fun moveUp(key: String) = mutableState.update { now ->
    val at = now.items.indexOfFirst { it.key == key && it.step == DownloadStep.Queued }
    val to =
      now.items.take(maxOf(at, 0)).indexOfLast { it.source == now.items[at].source && it.step == DownloadStep.Queued }
    if (to < 0) now
    else now.copy(items = now.items.toMutableList().apply { this[at] = now.items[to]; this[to] = now.items[at] })
  }

  fun retryFailed() = retry { it.step == DownloadStep.Failed }

  fun cancel(keys: Set<String>) {
    val gone = state.value.items.filter { it.key in keys }
    mutableState.update { now -> now.copy(items = now.items.filter { it.key !in keys }) }
    mutableProgress.update { it - keys }
    // One in hand drops its own when its page ends.
    val stopped = gone.filter { staged.remove(it.key) != null }
    scope.launch { for (item in stopped) drop(item) }
  }

  fun pauseAll() {
    pauses(true)
    letGo()
  }

  private fun letGo() {
    change({ it.step == DownloadStep.Running }) { it.copy(step = DownloadStep.Queued) }
    mutableProgress.value = emptyMap()
  }

  /** Unlike the user's pause, it isn't stored. */
  fun suspend() {
    mutableState.update { it.copy(suspended = true) }
    letGo()
  }

  fun unsuspend() {
    if (!state.value.suspended) return
    mutableState.update { it.copy(suspended = false) }
    start()
  }

  fun resumeAll() {
    pauses(false)
    mutableState.update { it.copy(offline = false) }
    start()
  }

  private fun pauses(paused: Boolean) {
    saved.write(PAUSED, "$paused")
    mutableState.update { it.copy(paused = paused) }
  }

  private fun retry(which: (QueuedChapter) -> Boolean) {
    change(which) { it.copy(step = DownloadStep.Queued, problem = null) }
    start()
  }

  private fun change(which: (QueuedChapter) -> Boolean, to: (QueuedChapter) -> QueuedChapter) =
    mutableState.update { now -> now.copy(items = now.items.map { if (which(it)) to(it) else it }) }

  private fun find(key: String) = state.value.items.find { it.key == key }

  private fun isRunning(key: String) = find(key)?.step == DownloadStep.Running

  private fun isStored(item: QueuedChapter) = shelf.state.value[item.shelf]?.containsKey(item.hash) == true

  private suspend fun drop(item: QueuedChapter) {
    try {
      engine.dropStage(item.stage)
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (_: Exception) {}
  }

  private fun start() {
    for (source in state.value.items.filter { it.step == DownloadStep.Queued }.map { it.source }.distinct()) {
      if (busy.add(source)) scope.launch {
        try {
          while (true) download(next(source) ?: break)
        } finally {
          busy -= source
        }
      }
    }
  }

  private fun next(source: String) =
    state.value.takeIf { !it.paused && !it.offline && !it.suspended }?.items?.find { it.source == source && it.step == DownloadStep.Queued }

  private suspend fun download(item: QueuedChapter) {
    val key = item.key
    if (!isStored(item)) {
      change({ it.key == key }) { it.copy(step = DownloadStep.Running) }
      try {
        if (!stage(item)) return
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: Exception) {
        if (connection.check()) fail(key, failed) else if (isRunning(key)) wait(key)
        return
      }
      try {
        val packed = engine.pack(item.stage, comicInfo(item.title, item.chapter))
        if (find(key) != null) {
          shelf.put(item.manga, item.title, item.source, item.sourceName, item.chapter, packed)
          // Cancelled while it was copied.
          if (find(key) == null) shelf.remove(item.shelf, setOf(item.hash))
        }
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (failed: Exception) {
        fail(key, failed)
        return
      } finally {
        drop(item)
      }
    }
    mutableState.update { now ->
      val left = now.items.filter { it.key != key }
      now.copy(items = left, done = now.done + now.items.size - left.size)
    }
    mutableProgress.update { it - key }
  }

  private fun fail(key: String, why: Exception) {
    change({ it.key == key && it.step == DownloadStep.Running }) {
      it.copy(step = DownloadStep.Failed, problem = why.message ?: "The download failed")
    }
    mutableProgress.update { it - key }
  }

  /** Every page, from where it stopped. False when it was stopped again. */
  private suspend fun stage(item: QueuedChapter): Boolean {
    val key = item.key
    val before = staged.remove(key)
    mutableProgress.update { it + (key to (before?.let { it.done.toDouble() / it.count } ?: 0.0)) }
    var kept = before
    try {
      var pages = engine.pages(item.source, item.chapter.url, item.chapter.memo)
      check(pages.isNotEmpty()) { "The source has no pages for this chapter." }
      val count = pages.size
      var at = before?.takeIf { it.count == count }?.done ?: 0
      if (at == 0) engine.dropStage(item.stage)
      var again = true
      while (at < count && isRunning(key)) {
        try {
          engine.stagePage(item.source, pages[at], item.stage, pageName(at, count))
          kept = Staged(++at, count)
          if (isRunning(key)) mutableProgress.update { it + (key to at.toDouble() / count) }
        } catch (cancelled: CancellationException) {
          throw cancelled
        } catch (failed: Exception) {
          if (!isRunning(key)) break
          if (!again) throw IllegalStateException("Page ${at + 1} of $count: ${failed.message}", failed)
          again = false
          // The addresses of the pages can expire.
          pages = engine.pages(item.source, item.chapter.url, item.chapter.memo)
          if (at >= pages.size) throw failed
        }
      }
    } finally {
      if (find(key) == null) drop(item) else kept?.let { staged[key] = it }
    }
    return isRunning(key).also { if (it) staged -= key }
  }

  private fun wait(key: String) {
    change({ it.key == key }) { it.copy(step = DownloadStep.Queued) }
    mutableProgress.update { it - key }
    mutableState.update { it.copy(offline = true) }
    if (waiting?.isActive == true) return
    waiting =
      scope.launch {
        combine(connection.online, state) { up, now -> up || !now.offline || now.items.isEmpty() }.first { it }
        mutableState.update { it.copy(offline = false) }
        start()
      }
  }
}
