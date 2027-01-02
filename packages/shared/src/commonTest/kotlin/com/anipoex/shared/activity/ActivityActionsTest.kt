package com.anipoex.shared.activity

import com.anipoex.shared.Connection
import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.downloads.DownloadAction
import com.anipoex.shared.downloads.DownloadQueue
import com.anipoex.shared.downloads.DownloadStep
import com.anipoex.shared.downloads.FakeArchive
import com.anipoex.shared.downloads.QueuedChapter
import com.anipoex.shared.downloads.Shelf
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.Waiting
import com.anipoex.shared.sources.EngineLibraryScan
import com.anipoex.shared.sources.EngineSources
import com.anipoex.shared.sources.SourcesSetup
import com.anipoex.shared.sources.found
import com.anipoex.shared.sync.SyncAccount
import com.anipoex.shared.sync.SyncState
import com.anipoex.shared.trackers.Send
import com.anipoex.shared.trackers.SiteAccount
import com.anipoex.shared.trackers.SiteUser
import com.anipoex.shared.trackers.TrackerState
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

/** What each action does to what it is about. */
class ActivityActionsTest : SourcesSetup() {
  private val gate = CompletableDeferred<Unit>()
  private val library = MutableStateFlow(LibraryState())
  private val sync = MutableStateFlow(SyncState())
  private val tracker = MutableStateFlow(TrackerState())
  private val seen = MutableStateFlow<Boolean?>(null)
  private val did = mutableListOf<String>()
  private var looks = 0
  private lateinit var sources: EngineSources
  private lateinit var scan: EngineLibraryScan
  private lateinit var queue: DownloadQueue
  private lateinit var activity: EngineActivity

  private fun TestScope.setUp(manga: Int = 6) {
    answers["search a"] = { gate.await(); found("One") }
    answers["search b"] = { gate.await(); found("One") }
    sources = open()
    val titles = listOf(TitleRow("Romaji", "One"))
    scan = EngineLibraryScan(sources, { (1..manga).toList() }, { titles }, { null }, backgroundScope)
    val shelf = Shelf({ emptyList() }, Dispatchers.Default)
    val connection = Connection(MutableStateFlow(false), { 0 }, backgroundScope) { looks++; true }
    queue = DownloadQueue(Extensions(FakeArchive(backgroundScope)), shelf, files, notes, backgroundScope, connection)
    queue.pauseAll()
    activity =
      EngineActivity(
        scan, sources, kept.scans, queue, library, tracker, sync, { Named("Manga $it", null) },
        retry = { manga, onSite -> did += "retry $manga" + if (onSite) " there" else "" },
        discard = { manga, onSite -> did += "discard $manga" + if (onSite) " there" else "" },
        downloads = { did += "$it" }, backgroundScope, connection.online, seen,
      )
  }

  private fun TestScope.look() = backgroundScope.launch { activity.state.collect {} }

  private suspend fun rows(section: ActivitySection, enough: (List<ActivityRow>) -> Boolean) =
    activity.state.first { now -> enough(now.groups.find { it.section == section }?.rows.orEmpty()) }
      .groups.find { it.section == section }?.rows.orEmpty()

  private fun chapter(number: Int, manga: Int = 5) =
    QueuedChapter(manga, "Title", "a", "Source A", Chapter("/$number", "Chapter $number", number.toDouble()))

  @Test
  fun theQueueOfAScanChanges() = runTest {
    setUp()
    look()
    scan.start()
    val next = rows(ActivitySection.Next) { it.size == 2 }
    assertEquals(listOf("Manga 5", "Manga 6"), next.map { it.title })
    activity.act(ActivityAction.ScanNext, next[1].id)
    rows(ActivitySection.Next) { it.first().id == next[1].id }
    activity.act(ActivityAction.Remove, next[1].id)
    // It already left.
    activity.act(ActivityAction.Remove, next[1].id)
    assertEquals(listOf("Manga 5"), rows(ActivitySection.Next) { it.size == 1 }.map { it.title })
    activity.act(ActivityAction.Clear)
    rows(ActivitySection.Next) { it.isEmpty() }
    activity.act(ActivityAction.StopAll)
    until { scan.state.value == null && kept.scans.value.isEmpty() }
  }

  @Test
  fun oneSourceOrOneMangaStops() = runTest {
    setUp(manga = 2)
    look()
    scan.start()
    rows(ActivitySection.Running) { it.size == 2 }
    activity.toggle("scan/1")
    val open = rows(ActivitySection.Running) { it.size == 4 }
    assertEquals(listOf("scan/1", "scan/1/a", "scan/1/b", "scan/2"), open.map { it.id })
    activity.act(ActivityAction.StopSource, "scan/1/a")
    rows(ActivitySection.Running) { now -> now.find { it.id == "scan/1/a" }?.line == "Stopped" }
    activity.act(ActivityAction.StopManga, "scan/1")
    rows(ActivitySection.Running) { it.size == 1 && it.single().id == "scan/2" }
    activity.act(ActivityAction.StopManga, "scan/1")
    assertTrue(2 in kept.scans.value)
  }

  @Test
  fun stopAllReachesAScanStartedFromItsManga() = runTest {
    setUp()
    scan.scan(1, everything = false)
    until { 1 in kept.scans.value }
    activity.act(ActivityAction.StopAll)
    until { kept.scans.value.isEmpty() }
  }

  @Test
  fun downloadsMoveStopAndLeave() = runTest {
    setUp()
    look()
    val all = listOf(chapter(1), chapter(2), chapter(1, manga = 6))
    queue.add(all)
    fun left() = queue.state.value.items.map { it.key }
    activity.act(ActivityAction.MoveUp, "chapter/${all[1].key}")
    assertEquals(listOf(all[1].key, all[0].key, all[2].key), left())
    activity.act(ActivityAction.Cancel, "chapter/${all[1].key}")
    assertEquals(listOf(all[0].key, all[2].key), left())
    activity.act(ActivityAction.CancelManga, "downloads/${all[0].shelf}")
    assertEquals(listOf(all[2].key), left())
    activity.act(ActivityAction.ResumeAll)
    assertEquals(false, queue.state.value.paused)
    activity.act(ActivityAction.PauseAll)
    assertEquals(DownloadStep.Queued to true, queue.state.value.run { items.single().step to paused })
    activity.act(ActivityAction.CancelAll)
    assertEquals(listOf("${DownloadAction.CancelAll}"), did)
  }

  @Test
  fun aChangeIsGivenUpOnlyAfterAsking() = runTest {
    setUp()
    activity.act(ActivityAction.Send, "send/7")
    assertEquals(listOf("retry 7"), did)
    activity.act(ActivityAction.Discard, "send/7")
    assertEquals("Discard this progress?", activity.asking.value?.title)
    activity.answer(false)
    assertNull(activity.asking.value)
    activity.act(ActivityAction.Discard, "send/7")
    activity.answer(true)
    assertNull(activity.asking.value)
    assertEquals(listOf("retry 7", "discard 7"), did)
    activity.answer(true)
    assertEquals(2, did.size)
  }

  @Test
  fun theBadgeCountsTheGistOnce() = runTest {
    setUp()
    assertEquals(0, activity.badge.value)
    library.value = LibraryState(waiting = listOf(Waiting(1, "One", false), Waiting(2, "Two", true)))
    activity.badge.first { it == 2 }
    // Left from an account that is gone.
    sync.value = SyncState(waiting = "1 pin")
    settle()
    assertEquals(2, activity.badge.value)
    sync.value = SyncState(account = SyncAccount("user", null, null), waiting = "2 pins · 1 setting")
    activity.badge.first { it == 3 }
  }

  @Test
  fun aChangeForTheOtherSiteIsOnlyItsOwn() = runTest {
    setUp()
    activity.act(ActivityAction.Send, "send/mangaupdates/7")
    activity.act(ActivityAction.Discard, "send/mangaupdates/7")
    activity.answer(true)
    assertEquals(listOf("retry 7 there", "discard 7 there"), did)
    activity.act(ActivityAction.Discard, "send/7")
    activity.answer(true)
    assertEquals("discard 7", did.last())
  }

  @Test
  fun theOtherSitesWaitCountsOnlyWhenItCantGoOut() = runTest {
    setUp()
    val account = SiteAccount.State(SiteUser("Reader", 7), "mu-1")
    tracker.value = TrackerState(account, waiting = mapOf(1 to Send(1, "9"), 2 to Send(2, "8", error = "no")))
    activity.badge.first { it == 1 }
    seen.value = false
    activity.badge.first { it == 2 }
    seen.value = true
    activity.badge.first { it == 1 }
    tracker.value = tracker.value.copy(account = account.copy(token = null))
    activity.badge.first { it == 2 }
  }

  @Test
  fun nothingIsAskedWhileNobodyLooks() = runTest {
    setUp()
    settle()
    assertEquals(0, looks)
    val looking = look()
    until { looks > 2 }
    looking.cancel()
    settle()
    val before = looks
    settle()
    assertEquals(before, looks)
  }

  @Test
  fun theFilterChanges() = runTest {
    setUp()
    look()
    queue.add(listOf(chapter(1)))
    activity.state.first { it.groups.size == 1 }
    activity.filter(ActivityFilter.Sync)
    assertEquals(ActivityEmpty.Filter, activity.state.first { it.filter == ActivityFilter.Sync }.empty)
  }
}
