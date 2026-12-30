package com.anipoex.shared.sources

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit

/** More would only raise the engine's peak of memory: a phone has little to spare. */
private const val AT_ONCE = 3

/** Of a scan of every source. */
data class ScanProgress(val done: Int, val total: Int)

/** What runs for a manga: a scan of them all has [progress], one of a single source doesn't. */
internal data class Scan(val sources: Set<String> = emptySet(), val progress: ScanProgress? = null)

/**
 * Reads many sources for a manga and judges each as it answers, on what is
 * known by then. It goes on when the manga's page closes.
 */
internal class Scanner(
  private val reader: SourceReader,
  private val store: SourceStore,
  private val scope: CoroutineScope,
  private val progressOf: (manga: Int) -> Int,
  private val online: suspend () -> Boolean,
  private val clock: () -> Long,
  private val onLanded: (manga: Int, source: String) -> Unit,
  private val onOffline: () -> Unit,
) {
  private val mutableState = MutableStateFlow<Map<Int, Scan>>(emptyMap())
  /** By manga; one with nothing running isn't here. */
  val state: StateFlow<Map<Int, Scan>> = mutableState

  private val running = mutableMapOf<Pair<Int, String>, Job>()
  private val turns = mutableMapOf<String, Mutex>()

  /** False when there was nothing to read, or no connection. */
  suspend fun scan(manga: Int, titles: Titles, sources: List<SourceItem>, only: String? = null): Boolean {
    store.loaded()
    val now = state.value[manga] ?: Scan()
    if (only == null && now.progress != null) return false
    val judged = store.state.value.judged(manga)
    val expired = judged.expired(clock())
    val targets =
      sources.filter {
        val wanted = if (only != null) it.id == only else !judged.excludes(it.id) || it.id in expired
        wanted && it.id !in now.sources
      }
    if (targets.isEmpty()) return false

    val before = store.state.value.probes(manga)
    change(manga) {
      Scan(it.sources + targets.map(SourceItem::id), if (only == null) ScanProgress(0, targets.size) else it.progress)
    }
    val places = Semaphore(AT_ONCE)
    var offline = false
    try {
      coroutineScope {
        val every = coroutineContext
        for (source in targets) {
          val job = launch {
            places.withPermit {
              val read = inTurn(source.id) { reader.read(manga, source.id, titles) }
              if (read is ProbeRead.Failed && !online()) {
                offline = true
                every.cancelChildren()
              } else {
                land(manga, source, read, before[source.id])
              }
            }
          }
          running[manga to source.id] = job
          // Not a `finally`: one stopped before it starts never gets there.
          job.invokeOnCompletion { ended(manga, source.id, counted = only == null) }
        }
      }
    } finally {
      if (only == null) change(manga) { it.copy(progress = null) }
    }
    if (offline) onOffline()
    return !offline
  }

  /** Its last probe stays; the engine's call runs out on its own. */
  fun stop(manga: Int, source: String) {
    running[manga to source]?.cancel()
  }

  private suspend fun land(manga: Int, source: SourceItem, read: ProbeRead, before: Probe?) {
    val probe = toProbe(source, read, clock())
    store.record(manga, source.id, probe)
    val chosen = store.state.value.match(manga)?.sourceId
    store.judge(manga) { it.judge(source.id, probe, before, progressOf(manga), chosen, clock()) }
    onLanded(manga, source.id)
  }

  private fun ended(manga: Int, source: String, counted: Boolean) {
    running -= manga to source
    change(manga) {
      Scan(it.sources - source, if (counted) it.progress?.run { copy(done = done + 1) } else it.progress)
    }
  }

  private fun change(manga: Int, change: (Scan) -> Scan) =
    mutableState.update {
      val next = change(it[manga] ?: Scan())
      if (next == Scan()) it - manga else it + (manga to next)
    }

  /**
   * One read at a time per source: a second one would wait inside the
   * extension's own rate limit, and that wait would count against its time.
   */
  private suspend fun inTurn(source: String, read: suspend () -> ProbeRead): ProbeRead {
    val turn = turns.getOrPut(source, ::Mutex)
    turn.lock()
    val reading =
      scope.async {
        try {
          read()
        } finally {
          turn.unlock()
        }
      }
    return reading.await()
  }
}

private fun bare(host: String) = host.lowercase().removePrefix("www.")

/** Whether they are equal, or one is under the other. */
internal fun sameSite(host: String, address: String): Boolean {
  val one = bare(host)
  val other = bare(address.substringAfter("://").substringBefore('/').substringBefore(':'))
  return one == other || one.endsWith(".$other") || other.endsWith(".$one")
}
