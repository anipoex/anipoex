package com.anipoex.shared.activity

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.downloads.DownloadAction
import com.anipoex.shared.downloads.DownloadQueue
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.online
import com.anipoex.shared.sources.EngineLibraryScan
import com.anipoex.shared.sources.EngineSources
import com.anipoex.shared.sources.Scan
import com.anipoex.shared.sync.SyncState
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

/** No system says when the connection goes without a permission or a library. */
private val BETWEEN_LOOKS = 15.seconds

/** All that runs or waits: scans, downloads, changes and syncs. Call it from the main thread. */
interface ActivityMonitor {
  /** Kept up only while somebody looks. */
  val state: StateFlow<ActivityState>

  /** The most pressing, in a word or two; empty with nothing going on. Like [state]. */
  val label: StateFlow<String>

  /** The changes that haven't gone out. */
  val badge: StateFlow<Int>

  /** What to ask the user: then [answer]. */
  val asking: StateFlow<Confirm?>

  fun filter(filter: ActivityFilter)

  /** Shows or hides a row's own. */
  fun toggle(row: String)

  /** [row] is an [ActivityRow.id], for those of a row. */
  fun act(action: ActivityAction, row: String? = null)

  fun answer(yes: Boolean)
}

internal class EngineActivity(
  private val scan: EngineLibraryScan,
  private val sources: EngineSources,
  private val scans: StateFlow<Map<Int, Scan>>,
  private val queue: DownloadQueue,
  library: StateFlow<LibraryState>,
  sync: StateFlow<SyncState>,
  named: (manga: Int) -> Named?,
  private val retry: (manga: Int) -> Unit,
  private val discard: (manga: Int) -> Unit,
  /** For what asks first. */
  private val downloads: (DownloadAction) -> Unit,
  scope: CoroutineScope,
  online: suspend () -> Boolean = ::online,
) : ActivityMonitor {
  private val offline =
    flow {
        while (true) {
          emit(!online())
          delay(BETWEEN_LOOKS)
        }
      }
      .stateIn(scope, SharingStarted.WhileSubscribed(replayExpirationMillis = 0), false)

  private val underway =
    combine(
      combine(scans, scan.run, scan.state.map { it != null }.distinctUntilChanged(), ::Triple),
      combine(queue.state, queue.progress, ::Pair),
      library.map { it.waiting }.distinctUntilChanged(),
      sync,
      offline,
    ) { (scans, run, reading), (queue, progress), waiting, sync, offline ->
      Underway(scans, run, reading, queue, progress, waiting, sync, offline)
    }

  private val filter = MutableStateFlow(ActivityFilter.All)
  private val open = MutableStateFlow(emptySet<String>())

  override val state: StateFlow<ActivityState> =
    combine(underway, filter, open) { now, filter, open -> now.show(filter, open, named) }
      .flowOn(Dispatchers.Default)
      .stateIn(scope, SharingStarted.WhileSubscribed(), ActivityState())

  override val label: StateFlow<String> =
    underway.map { it.label() }.stateIn(scope, SharingStarted.WhileSubscribed(), "")

  override val badge: StateFlow<Int> =
    combine(library, sync) { library, sync ->
        library.waiting.size + if (sync.account != null && sync.waiting.isNotEmpty()) 1 else 0
      }
      .stateIn(scope, SharingStarted.Eagerly, 0)

  /** The manga whose change the user may give up on. */
  private var leaving = 0
  private val mutableAsking = MutableStateFlow<Confirm?>(null)
  override val asking: StateFlow<Confirm?> = mutableAsking

  override fun filter(filter: ActivityFilter) {
    this.filter.value = filter
  }

  override fun toggle(row: String) = open.update { if (row in it) it - row else it + row }

  override fun act(action: ActivityAction, row: String?) {
    // Without its section; one that left finds nothing.
    val id = row.orEmpty().substringAfter('/')
    val manga = id.substringBefore('/').toIntOrNull() ?: 0
    when (action) {
      ActivityAction.StopManga -> sources.stop(manga)
      ActivityAction.StopSource -> sources.stop(manga, id.substringAfter('/'))
      ActivityAction.StopAll -> {
        scan.stop()
        scans.value.keys.forEach(sources::stop)
      }
      ActivityAction.ScanNext -> scan.scanNext(manga)
      ActivityAction.Remove -> scan.removeFromQueue(manga)
      ActivityAction.Clear -> scan.clearQueue()
      ActivityAction.RetrySource -> scan.retrySkipped(id)
      ActivityAction.RetrySources -> scan.retrySkipped()
      ActivityAction.MoveUp -> queue.moveUp(id)
      ActivityAction.Pause -> queue.pause(id)
      ActivityAction.Resume, ActivityAction.Retry -> queue.resume(id)
      ActivityAction.Cancel -> queue.cancel(setOf(id))
      ActivityAction.CancelManga ->
        queue.cancel(queue.state.value.items.filter { it.shelf == id }.mapTo(HashSet()) { it.key })
      ActivityAction.CancelAll -> downloads(DownloadAction.CancelAll)
      ActivityAction.PauseAll -> queue.pauseAll()
      ActivityAction.ResumeAll -> queue.resumeAll()
      ActivityAction.RetryFailed -> queue.retryFailed()
      ActivityAction.Send -> retry(manga)
      ActivityAction.Discard -> {
        leaving = manga
        mutableAsking.value = DISCARDING
      }
    }
  }

  override fun answer(yes: Boolean) {
    if (mutableAsking.value == null) return
    mutableAsking.value = null
    if (yes) discard(leaving)
  }
}
