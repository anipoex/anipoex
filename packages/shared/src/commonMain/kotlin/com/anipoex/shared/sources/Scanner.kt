package com.anipoex.shared.sources

import kotlin.time.Duration
import kotlin.time.Duration.Companion.days
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/** More would only raise the engine's peak of memory: a phone has little to spare. */
internal const val AT_ONCE = 3

/** Of a scan of every source. */
data class ScanProgress(val done: Int, val total: Int)

enum class SourceStep { Waiting, Scanning, Found, NoMatch, Error, Skipped, Stopped }

internal data class SourceMark(val name: String, val step: SourceStep = SourceStep.Waiting, val unread: Int = 0)

/** What runs for a manga: a scan of them all has [progress], one of a single source doesn't. */
internal data class Scan(
  val sources: Set<String> = emptySet(),
  val progress: ScanProgress? = null,
  /** Those that ended too, until the last one does. */
  val marks: Map<String, SourceMark> = emptyMap(),
) {
  fun mark(source: String, change: (SourceMark) -> SourceMark) =
    marks[source]?.let { copy(marks = marks + (source to change(it))) } ?: this
}

/** How a scan of a manga went. */
internal enum class ScanEnd { Read, Recent, Nothing, Offline }

/** A scan of many manga, which spares what it can. */
internal class Run(
  val everything: Boolean,
  val slowAfter: Duration?,
  /** A manga a slow source was left out of. */
  val onMissed: (manga: Int, source: SourceItem) -> Unit = { _, _ -> },
) {
  /** The sources left out of the rest for reading too slowly, with their names. */
  val slow = mutableMapOf<String, String>()
}

private val RECENT = 1.hours.inWholeMilliseconds
private val STILL_WITHOUT = 7.days.inWholeMilliseconds

/** A timer this late slept with the app: whatever it timed wasn't slow. */
private val SUSPENDED = 5.seconds.inWholeMilliseconds

private fun Probe?.spared(now: Long): Boolean {
  val age = now - (this ?: return false).updatedAt
  return age < RECENT || !matched && !errored && age < STILL_WITHOUT
}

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
  private val onLanded: suspend (manga: Int, source: String) -> Unit,
) {
  private val running = mutableMapOf<Pair<Int, String>, Job>()
  private val turns = mutableMapOf<String, Mutex>()

  /** The reads with a limit that are behind another manga's: a skip frees them. */
  private val waiting = mutableSetOf<Pair<Int, String>>()

  /** [onLeft] hears how many sources are still to answer. */
  suspend fun scan(
    manga: Int,
    titles: Titles,
    sources: List<SourceItem>,
    only: Set<String>? = null,
    run: Run? = null,
    onLeft: (Int) -> Unit = {},
  ): ScanEnd {
    store.loaded()
    val now = store.scans.value[manga] ?: Scan()
    if (only == null && now.progress != null) return ScanEnd.Nothing
    val judged = store.state.value.judged(manga)
    val expired = judged.expired(clock())
    val wanted =
      sources.filter {
        val asked = if (only != null) it.id in only else !judged.excludes(it.id) || it.id in expired
        asked && it.id !in now.sources
      }
    val before = store.state.value.probes(manga)
    val sparing = run?.everything == false
    val due = wanted.filterNot { sparing && before[it.id].spared(clock()) }
    val (slow, targets) = due.partition { it.id in run?.slow.orEmpty() }
    slow.forEach { run?.onMissed?.invoke(manga, it) }
    if (targets.isEmpty()) return if (wanted.size == slow.size) ScanEnd.Nothing else ScanEnd.Recent

    var left = targets.size
    onLeft(left)
    change(manga) {
      Scan(
        it.sources + targets.map(SourceItem::id),
        if (only == null) ScanProgress(0, targets.size) else it.progress,
        it.marks + targets.associate { source -> source.id to SourceMark(source.name) },
      )
    }
    val places = Semaphore(AT_ONCE)
    var offline = false
    try {
      coroutineScope {
        val every = coroutineContext
        for (source in targets) {
          val job = launch {
            places.withPermit {
              val read = inTurn(manga, source, run) { reader.read(manga, source.id, titles) }
              if (read == null) {
                mark(manga, source.id, SourceStep.Skipped)
                run?.onMissed?.invoke(manga, source)
                return@withPermit
              }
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
          job.invokeOnCompletion {
            // Of one whose turn hadn't come when its source was found slow.
            if (it != null && source.id in run?.slow.orEmpty()) {
              mark(manga, source.id, SourceStep.Skipped)
              run?.onMissed?.invoke(manga, source)
            }
            ended(manga, source.id, counted = only == null)
            onLeft(--left)
          }
        }
      }
    } finally {
      if (only == null) change(manga) { it.copy(progress = null) }
    }
    return if (offline) ScanEnd.Offline else ScanEnd.Read
  }

  /** Its last probe stays; the engine's call runs out on its own. */
  fun stop(manga: Int, source: String) {
    running[manga to source]?.cancel()
  }

  fun stop(manga: Int) {
    running.filterKeys { it.first == manga }.values.toList().forEach(Job::cancel)
  }

  private suspend fun land(manga: Int, source: SourceItem, read: ProbeRead, before: Probe?) {
    val probe = toProbe(source, read, clock())
    store.record(manga, source.id, probe)
    val chosen = store.state.value.match(manga)?.sourceId
    store.judge(manga) { it.judge(source.id, probe, before, progressOf(manga), chosen, clock()) }
    val unread = store.state.value.counted(manga)[source.id]?.unread(progressOf(manga)) ?: 0
    val step = if (probe.errored) SourceStep.Error else if (probe.matched) SourceStep.Found else SourceStep.NoMatch
    change(manga) { it.mark(source.id) { mark -> mark.copy(step = step, unread = unread) } }
    onLanded(manga, source.id)
  }

  private fun mark(manga: Int, source: String, step: SourceStep) =
    change(manga) { it.mark(source) { mark -> mark.copy(step = step) } }

  private fun ended(manga: Int, source: String, counted: Boolean) {
    running -= manga to source
    change(manga) {
      it.mark(source) { mark -> if (mark.step <= SourceStep.Scanning) mark.copy(step = SourceStep.Stopped) else mark }
        .copy(
          sources = it.sources - source,
          progress = if (counted) it.progress?.run { copy(done = done + 1) } else it.progress,
        )
    }
  }

  private fun change(manga: Int, change: (Scan) -> Scan) =
    store.scans.update {
      val next = change(it[manga] ?: Scan())
      if (next.sources.isEmpty() && next.progress == null) it - manga else it + (manga to next)
    }

  /**
   * One read at a time per source: a second one would wait inside the
   * extension's own rate limit, and that wait would count against its time.
   * Null when the [run] leaves the source out as slow.
   */
  private suspend fun inTurn(manga: Int, source: SourceItem, run: Run?, read: suspend () -> ProbeRead): ProbeRead? {
    if (run != null && source.id in run.slow) return null
    val turn = turns.getOrPut(source.id, ::Mutex)
    val place = manga to source.id
    if (run?.slowAfter != null) waiting += place
    try {
      turn.lock()
    } finally {
      waiting -= place
    }
    mark(manga, source.id, SourceStep.Scanning)
    val reading =
      scope.async {
        try {
          read()
        } finally {
          turn.unlock()
        }
      }
    val limit = run?.slowAfter ?: return reading.await()
    do {
      val due = clock() + limit.inWholeMilliseconds
      withContext(Dispatchers.Default) { withTimeoutOrNull(limit) { reading.await() } }?.let { return it }
    } while (clock() - due > SUSPENDED)
    run.slow[source.id] = source.name
    waiting.filter { it.second == source.id }.forEach { running[it]?.cancel() }
    return null
  }
}

private fun bare(host: String) = host.lowercase().removePrefix("www.")

/** Whether they are equal, or one is under the other. */
internal fun sameSite(host: String, address: String): Boolean {
  val one = bare(host)
  val other = bare(address.substringAfter("://").substringBefore('/').substringBefore(':'))
  return one == other || one.endsWith(".$other") || other.endsWith(".$one")
}
