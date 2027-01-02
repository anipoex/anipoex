package com.anipoex.shared.activity

import com.anipoex.shared.downloads.DownloadQueue
import com.anipoex.shared.downloads.DownloadStep
import com.anipoex.shared.downloads.QueueState
import com.anipoex.shared.downloads.QueuedChapter
import com.anipoex.shared.notices.Opening
import com.anipoex.shared.sources.EngineLibraryScan
import com.anipoex.shared.sources.Scan
import com.anipoex.shared.sources.SourceStep
import com.anipoex.shared.sync.plural
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

/** What the user started and goes on with the app off screen. */
enum class Work(val ended: String, internal val stops: ActivityAction, filter: ActivityFilter) {
  Scan("Scanned Reading", ActivityAction.StopAll, ActivityFilter.Scans),
  Downloads("Downloads", ActivityAction.PauseAll, ActivityFilter.Downloads);

  /** For `Notices.open`. */
  val link = Opening.Activity(filter).link
}

/** What the system shows of a [work] outside the app. */
data class Ongoing(
  val work: Work,
  val title: String,
  val text: String,
  val note: String? = null,
  /** 0 to 1; null when it can't be told. */
  val progress: Double?,
  val cover: String?,
  /** The button for `OngoingWork.stop`. */
  val action: String,
  val link: String = work.link,
  /** Of all the work, where the system has only a bar. */
  val whole: Double? = progress,
)

/** What the downloads did since they started. */
internal data class Tally(
  private val before: Int? = null,
  /** They failed before it, or were tried again since. */
  private val old: Set<String> = emptySet(),
  val done: Int = 0,
  val failed: Int = 0,
) {
  fun next(queue: QueueState): Tally {
    val failed = queue.items.filter { it.step == DownloadStep.Failed }.mapTo(HashSet()) { it.key }
    val start = before ?: queue.done
    val old = if (before == null) failed else old intersect failed
    return Tally(start, old, queue.done - start, failed.size - old.size)
  }

  /** Null when nothing came of them. */
  fun ended(): String? =
    listOfNotNull(
        "${plural(done, "chapter")} downloaded".takeIf { done > 0 },
        "$failed failed".takeIf { failed > 0 },
      )
      .joinToString(" · ")
      .ifEmpty { null }
}

/** Follows the downloads from the first in the queue until none is left to go on by itself. */
internal class Counting(private val ended: (String) -> Unit) {
  private var tally: Tally? = null

  fun take(queue: QueueState): Tally {
    val next = (tally ?: Tally()).next(queue)
    val left = queue.items.any { it.left }
    if (!left && tally != null) next.ended()?.let(ended)
    tally = next.takeIf { left }
    return next
  }
}

internal fun Underway.ongoing(tally: Tally, named: (manga: Int) -> Named?): List<Ongoing> =
  listOfNotNull(scanning(named), downloading(tally, named))

private fun Underway.scanning(named: (manga: Int) -> Named?): Ongoing? {
  if (!reading && scans.isEmpty()) return null
  // The last to start, with those before it still ending.
  val shown = if (reading) run?.queue?.findLast { it.running }?.manga else scans.keys.singleOrNull()
  val several = if (reading) "Reading" else "${scans.size} manga"
  val known = shown?.let(named)
  val of = if (shown == null && !reading) scans.values else listOfNotNull(scans[shown])
  val progress =
    if (reading) run?.progress?.run { done.toDouble() / total } ?: 0.0
    else if (of.any { it.progress == null }) null
    else of.done.toDouble() / of.total
  return Ongoing(
    Work.Scan,
    if (shown == null) several else known?.title ?: "Manga $shown",
    of.status(),
    run?.takeIf { it.queue.any { item -> item.running } }?.let { run ->
      val place = run.done + run.queue.count { it.running }
      "Reading · $place of ${run.progress.total} · ${run.withNew.size} with new chapters"
    },
    progress,
    known?.cover,
    "Stop",
    if (shown == null || reading) Work.Scan.link else Opening.Manga(shown).link,
  )
}

private val Collection<Scan>.done
  get() = sumOf { scan -> scan.marks.values.count { it.step > SourceStep.Scanning } }

private val Collection<Scan>.total
  get() = sumOf { it.marks.size }

private fun Collection<Scan>.status(): String {
  if (total == 0) return "Checking sources"
  if (any { it.progress != null }) return "Scanning $done of $total sources"
  return "Scanning " +
    flatMap { it.marks.values }.filter { it.step <= SourceStep.Scanning }.joinToString { it.name }
}

private val QueuedChapter.left
  get() = step == DownloadStep.Queued || step == DownloadStep.Running

private fun Underway.downloading(tally: Tally, named: (manga: Int) -> Named?): Ongoing? {
  if (queue.paused || queue.suspended) return null
  val left = queue.items.filter { it.left }
  val current = left.find { it.step == DownloadStep.Running } ?: left.firstOrNull() ?: return null
  val fraction = progress[current.key] ?: 0.0
  val total = tally.done + tally.failed + left.size
  return Ongoing(
    Work.Downloads,
    "${current.title} · ${current.called}",
    if (queue.offline) "Waiting for a connection"
    else "${tally.done} of $total downloaded",
    progress = fraction,
    cover = named(current.manga)?.cover ?: current.cover,
    action = "Pause",
    whole = (tally.done + fraction) / total,
  )
}

/** The work that asks the system for time off screen. Call it from the main thread. */
class OngoingWork
internal constructor(
  scans: StateFlow<Map<Int, Scan>>,
  scan: EngineLibraryScan,
  private val queue: DownloadQueue,
  named: (manga: Int) -> Named?,
  private val act: (ActivityAction) -> Unit,
  /** How the downloads went. */
  ended: (String) -> Unit,
  scope: CoroutineScope,
) {
  private val mutableState = MutableStateFlow(emptyList<Ongoing>())

  /** A scan goes first; empty when nothing goes on. */
  val state: StateFlow<List<Ongoing>> = mutableState

  init {
    scope.launch {
      val counting = Counting(ended)
      combine(
          scans, scan.run, scan.state.map { it != null }.distinctUntilChanged(), queue.state, queue.progress,
        ) { scans, run, reading, queue, progress -> Underway(scans, run, reading, queue, progress) }
        .collect { now -> mutableState.value = now.ongoing(counting.take(now.queue), named) }
    }
  }

  fun stop(work: Work) = act(work.stops)

  /** The system takes its time back: the downloads wait for the app, and a scan goes on while it can. */
  fun expired() = queue.suspend()
}
