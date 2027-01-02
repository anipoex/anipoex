package com.anipoex.shared.activity

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.downloads.DownloadAction
import com.anipoex.shared.downloads.DownloadQueue
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.sources.EngineLibraryScan
import com.anipoex.shared.sources.EngineSources
import com.anipoex.shared.sources.Scan
import com.anipoex.shared.sync.SyncState
import com.anipoex.shared.trackers.TrackerState
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update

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
  tracker: StateFlow<TrackerState>,
  sync: StateFlow<SyncState>,
  named: (manga: Int) -> Named?,
  /** A change for AniList, or the one for the other site. */
  private val retry: (manga: Int, onSite: Boolean) -> Unit,
  private val discard: (manga: Int, onSite: Boolean) -> Unit,
  /** For what asks first. */
  private val downloads: (DownloadAction) -> Unit,
  scope: CoroutineScope,
  online: Flow<Boolean>,
  /** The last answer of [online], which asks for none. */
  seen: StateFlow<Boolean?>,
) : ActivityMonitor {
  private val underway =
    combine(
      combine(scans, scan.run, scan.state.map { it != null }.distinctUntilChanged(), ::Triple),
      combine(queue.state, queue.progress, ::Pair),
      combine(library.map { it.waiting }.distinctUntilChanged(), tracker, ::Pair),
      sync,
      online.map { !it }.onStart { emit(false) }.distinctUntilChanged(),
    ) { (scans, run, reading), (queue, progress), (waiting, tracker), sync, offline ->
      Underway(scans, run, reading, queue, progress, waiting, tracker, sync, offline)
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
    combine(library, tracker, sync, seen) { library, tracker, sync, online ->
        // With a connection, one waits there only the few seconds after each save.
        val there = if (online == false) tracker.waiting else tracker.stuck
        library.waiting.size + there.size + if (sync.account != null && sync.waiting.isNotEmpty()) 1 else 0
      }
      .stateIn(scope, SharingStarted.Eagerly, 0)

  /** The manga whose change the user may give up on. */
  private var leaving = 0
  private var leavingSite = false
  private val mutableAsking = MutableStateFlow<Confirm?>(null)
  override val asking: StateFlow<Confirm?> = mutableAsking

  override fun filter(filter: ActivityFilter) {
    this.filter.value = filter
  }

  override fun toggle(row: String) = open.update { if (row in it) it - row else it + row }

  override fun act(action: ActivityAction, row: String?) {
    // Without its section; one that left finds nothing.
    val rowId = row.orEmpty().substringAfter('/')
    val onSite = rowId.startsWith(ON_SITE)
    val id = rowId.removePrefix(ON_SITE)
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
      ActivityAction.Send -> retry(manga, onSite)
      ActivityAction.SignIn,
      ActivityAction.Choose -> {}
      ActivityAction.Discard -> {
        leaving = manga
        leavingSite = onSite
        mutableAsking.value = DISCARDING
      }
    }
  }

  override fun answer(yes: Boolean) {
    if (mutableAsking.value == null) return
    mutableAsking.value = null
    if (yes) discard(leaving, leavingSite)
  }
}
