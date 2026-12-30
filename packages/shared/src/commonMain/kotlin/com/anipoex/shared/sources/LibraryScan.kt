package com.anipoex.shared.sources

import com.anipoex.shared.detail.TitleRow
import kotlin.time.Duration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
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

internal class EngineLibraryScan(
  private val sources: EngineSources,
  private val reading: () -> List<Int>,
  /** Empty for a manga no longer in the library, as after signing out. */
  private val titles: (manga: Int) -> List<TitleRow>,
  /** Null never leaves a source out. */
  private val slowAfter: () -> Duration?,
  private val scope: CoroutineScope,
) : LibraryScan {
  private val mutableState = MutableStateFlow<ScanProgress?>(null)
  override val state: StateFlow<ScanProgress?> = mutableState

  private val mutableSaid = MutableSharedFlow<Said>(extraBufferCapacity = 4)
  override val said: Flow<Said> = mutableSaid

  private val mutableProblems = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val problems: Flow<String> = mutableProblems

  /** Of the scan that runs. */
  private val now = mutableSetOf<Int>()
  private var stopped = false

  private var picks = emptyList<Before>()

  override fun start(everything: Boolean, manga: Set<Int>?) {
    if (state.value != null) return tell("A scan is already running")
    if (sources.noSources) return tell("No sources installed")
    val all = manga ?: reading()
    if (all.isEmpty()) return tell("No manga in Reading")
    stopped = false
    mutableState.value = ScanProgress(0, all.size)
    scope.launch {
      try {
        run(all.associateWith { sources.lastRead(it) }.toList().sortedBy { it.second }.map { it.first }, everything)
      } finally {
        mutableState.value = null
      }
    }
  }

  private suspend fun run(manga: List<Int>, everything: Boolean) {
    val run = Run(everything, slowAfter())
    val tally = Tally(manga.size)
    val places = Semaphore(MANGA_AT_ONCE)
    coroutineScope {
      for (id in manga) {
        places.acquire()
        if (stopped) break
        tally.started++
        now += id
        val tail = Job()
        launch {
          try {
            val called = titles(id).ifEmpty { return@launch }
            tally.add(id, sources.scan(id, searchTitles(called), run = run) { if (it <= TAIL) tail.complete() })
          } finally {
            tail.complete()
            now -= id
            places.release()
            mutableState.value = ScanProgress(++tally.done, manga.size)
          }
        }
        tail.join()
      }
    }
    picks = tally.picks
    mutableSaid.tryEmit(Said(tally.text(run.slow.values), "Undo picks".takeIf { picks.isNotEmpty() }))
  }

  private fun Tally.add(manga: Int, scan: EngineSources.Scanned) {
    if (scan.end == ScanEnd.Recent) recent++
    if (scan.end == ScanEnd.Offline && !stopped) {
      tell(OFFLINE)
      stop()
    }
    scan.pick?.let { picks += it }
    if (sources.hasNew(manga)) withNew++
  }

  private inner class Tally(val total: Int) {
    var started = 0
    var done = 0
    var recent = 0
    var withNew = 0
    val picks = mutableListOf<Before>()

    fun text(slow: Collection<String>) =
      listOfNotNull(
          "Stopped at $started of $total".takeIf { stopped },
          if (withNew > 0) "$withNew with new chapters" else "No new chapters",
          "${picks.size} source${if (picks.size == 1) "" else "s"} picked".takeIf { picks.isNotEmpty() },
          "$recent checked recently".takeIf { recent > 0 },
          "Skipped slow: ${slow.joinToString()}".takeIf { slow.isNotEmpty() },
        )
        .joinToString(" · ")
  }

  override fun scan(manga: Int, everything: Boolean) {
    if (sources.noSources) return tell("No sources installed")
    val called = titles(manga).ifEmpty { return }
    scope.launch {
      val scan = sources.scan(manga, searchTitles(called), run = Run(everything, slowAfter = null))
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
    now.forEach(sources::stop)
  }

  override fun undo() {
    picks.forEach(sources::undo)
    picks = emptyList()
  }

  private fun tell(problem: String) {
    mutableProblems.tryEmit(problem)
  }
}
