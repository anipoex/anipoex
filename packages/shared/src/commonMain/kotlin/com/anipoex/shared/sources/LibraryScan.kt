package com.anipoex.shared.sources

import com.anipoex.shared.detail.TitleRow
import kotlin.time.Clock
import kotlin.time.Duration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.joinAll
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore

/** The next manga starts when the last one has this many sources left. */
private const val TAIL = 2

/** The one starting and those that finish behind it. */
private const val MANGA_AT_ONCE = 4

/** Looks for new chapters of many manga. It goes on whichever page is open. Call it from the main thread. */
interface LibraryScan {
  /** In manga; null while none runs. */
  val state: StateFlow<ScanProgress?>

  /** What a scan did, with a way back when it chose sources. */
  val said: Flow<Said>

  /** Why one didn't start, or was cut short. */
  val problems: Flow<String>

  /** Reading, or only [manga]. What was read a moment ago is left alone unless [everything]. */
  fun start(everything: Boolean = false, manga: Set<Int>? = null)

  /** One manga, beside whatever runs. */
  fun scan(manga: Int, everything: Boolean = false)

  /** What was already read stays. */
  fun stop()

  /** Takes back the sources the last [said] chose, but those changed since. */
  fun undo()
}

/** One of the queue: [only] some sources, with no time limit, when they are read again. */
internal data class QueuedManga(
  val id: Int,
  val manga: Int,
  val only: Set<String>? = null,
  val running: Boolean = false,
)

/** A slow source and the manga it was left out of. */
internal data class Skipped(val name: String, val manga: Set<Int>)

internal data class ReadingRun(
  val startedAt: Long,
  /** Those that run and those that wait, which go in this order. */
  val queue: List<QueuedManga>,
  val done: Int = 0,
  val withNew: Set<Int> = emptySet(),
  /** By source. */
  val skipped: Map<String, Skipped> = emptyMap(),
) {
  val progress
    get() = ScanProgress(done, done + queue.size)

  /** The manga these [sources] were left out of: last, but those that already wait. */
  fun again(sources: Set<String>, id: () -> Int): ReadingRun {
    val left = LinkedHashMap<Int, Set<String>>()
    for (source in sources) for (manga in skipped[source]?.manga.orEmpty()) left[manga] = left[manga].orEmpty() + source
    val waiting = queue.map { item ->
      val more = (if (item.running) null else left.remove(item.manga)) ?: return@map item
      if (item.only == null) item else item.copy(only = item.only + more)
    }
    val last = left.map { (manga, only) -> QueuedManga(id(), manga, only) }
    return copy(queue = waiting + last, skipped = skipped - sources)
  }
}

internal class EngineLibraryScan(
  private val sources: EngineSources,
  private val reading: () -> List<Int>,
  /** Empty for a manga no longer in the library, as after signing out. */
  private val titles: (manga: Int) -> List<TitleRow>,
  /** Null never leaves a source out. */
  private val slowAfter: () -> Duration?,
  private val scope: CoroutineScope,
  private val news: ScanNews? = null,
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) : LibraryScan {
  private val mutableState = MutableStateFlow<ScanProgress?>(null)
  override val state: StateFlow<ScanProgress?> = mutableState

  private val mutableSaid = MutableSharedFlow<Said>(extraBufferCapacity = 4)
  override val said: Flow<Said> = mutableSaid

  private val mutableProblems = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val problems: Flow<String> = mutableProblems

  /** Null while none runs, and until its manga are in order. */
  private val mutableRun = MutableStateFlow<ReadingRun?>(null)
  val run: StateFlow<ReadingRun?> = mutableRun

  private var limits: Run? = null
  private var lastId = 0
  private var stopped = false

  private var picks = emptyList<Before>()

  override fun start(everything: Boolean, manga: Set<Int>?) {
    if (state.value != null) return tell("A scan is already running")
    if (sources.noSources) return tell("No sources installed")
    val all = manga ?: reading()
    if (all.isEmpty()) return tell("No manga in Reading")
    stopped = false
    mutableState.value = ScanProgress(0, all.size)
    news?.begins()
    scope.launch {
      try {
        run(all.associateWith { sources.lastRead(it) }.toList().sortedBy { it.second }.map { it.first }, everything)
      } finally {
        limits = null
        mutableRun.value = null
        mutableState.value = null
      }
    }
  }

  private fun change(change: (ReadingRun) -> ReadingRun) {
    val next = change(mutableRun.value ?: return)
    mutableRun.value = next
    mutableState.value = next.progress
  }

  private fun next(): QueuedManga? {
    val next = mutableRun.value?.queue?.find { !it.running } ?: return null
    change { run -> run.copy(queue = run.queue.map { if (it.id == next.id) it.copy(running = true) else it }) }
    return next
  }

  private suspend fun run(manga: List<Int>, everything: Boolean) {
    val run = Run(everything, slowAfter(), ::missed)
    limits = run
    mutableRun.value = ReadingRun(clock(), manga.map { QueuedManga(++lastId, it) })
    val tally = Tally()
    val places = Semaphore(MANGA_AT_ONCE)
    coroutineScope {
      val running = mutableListOf<Job>()
      while (true) {
        places.acquire()
        if (stopped) break
        var next = next()
        if (next == null) {
          places.release()
          // A slow source can be asked for again while the last ones end.
          running.joinAll()
          places.acquire()
          next = if (stopped) null else next()
        }
        val item = next ?: break
        tally.started++
        val tail = Job()
        running += launch {
          try {
            val called = titles(item.manga).ifEmpty { return@launch }
            val limits = if (item.only == null) run else Run(everything = true, slowAfter = null)
            val scan = sources.scan(item.manga, called, item.only, limits) { if (it <= TAIL) tail.complete() }
            tally.add(item.manga, scan)
          } finally {
            tail.complete()
            places.release()
            change { now -> now.copy(done = now.done + 1, queue = now.queue.filter { it.id != item.id }) }
          }
        }
        tail.join()
      }
    }
    picks = tally.picks
    val text = tally.text(run.slow.values)
    mutableSaid.tryEmit(Said(text, "Undo picks".takeIf { picks.isNotEmpty() }))
    news?.tell(tally.grown, manga, text)
  }

  private fun missed(manga: Int, source: SourceItem) = change {
    val before = it.skipped[source.id]?.manga.orEmpty()
    it.copy(skipped = it.skipped + (source.id to Skipped(source.name, before + manga)))
  }

  fun scanNext(id: Int) = change { run ->
    val next = run.queue.find { it.id == id && !it.running }
    if (next == null) run else run.copy(queue = listOf(next) + (run.queue - next))
  }

  fun removeFromQueue(id: Int) = change { run -> run.copy(queue = run.queue.filterNot { it.id == id && !it.running }) }

  /** Those that run go on. */
  fun clearQueue() = change { run -> run.copy(queue = run.queue.filter { it.running }) }

  /** Reads it again, or all of them, with no time limit, for the manga it was left out of. */
  fun retrySkipped(source: String? = null) {
    if (stopped) return
    val again = mutableRun.value?.skipped.orEmpty().keys.filterTo(HashSet()) { source == null || it == source }
    again.forEach { limits?.slow?.remove(it) }
    change { it.again(again) { ++lastId } }
  }

  private fun Tally.add(manga: Int, scan: EngineSources.Scanned) {
    if (scan.end == ScanEnd.Recent) recent++
    if (scan.end == ScanEnd.Offline && !stopped) {
      tell(OFFLINE)
      stop()
    }
    scan.pick?.let { picks += it }
    // Read again for a slow source, its news still starts where it did.
    scan.grew?.let { grown[manga] = minOf(it, grown[manga] ?: it) }
    change { it.copy(withNew = if (sources.hasNew(manga)) it.withNew + manga else it.withNew - manga) }
  }

  private inner class Tally {
    var started = 0
    var recent = 0
    val picks = mutableListOf<Before>()
    val grown = mutableMapOf<Int, Int>()

    fun text(slow: Collection<String>): String {
      val withNew = run.value?.withNew.orEmpty().size
      val total = started + run.value?.queue.orEmpty().size
      return listOfNotNull(
          "Stopped at $started of $total".takeIf { stopped },
          if (withNew > 0) "$withNew with new chapters" else "No new chapters",
          "${picks.size} source${if (picks.size == 1) "" else "s"} picked".takeIf { picks.isNotEmpty() },
          "$recent checked recently".takeIf { recent > 0 },
          "Skipped slow: ${slow.joinToString()}".takeIf { slow.isNotEmpty() },
        )
        .joinToString(" · ")
    }
  }

  override fun scan(manga: Int, everything: Boolean) {
    if (sources.noSources) return tell("No sources installed")
    val called = titles(manga).ifEmpty { return }
    scope.launch {
      val scan = sources.scanAll(manga, called, Run(everything, slowAfter = null))
      when (scan.end) {
        ScanEnd.Recent -> tell("Checked recently")
        ScanEnd.Offline -> tell(OFFLINE)
        else -> scan.said?.let {
          picks = listOfNotNull(scan.pick)
          mutableSaid.tryEmit(it)
        }
      }
    }
  }

  override fun stop() {
    stopped = true
    mutableRun.value?.queue.orEmpty().filter { it.running }.forEach { sources.stop(it.manga) }
  }

  override fun undo() {
    // A manga read again can have two.
    picks.asReversed().forEach(sources::undo)
    picks = emptyList()
  }

  private fun tell(problem: String) {
    mutableProblems.tryEmit(problem)
  }
}
