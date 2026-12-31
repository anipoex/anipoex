package com.anipoex.shared.downloads

import com.anipoex.shared.Connection
import com.anipoex.shared.Settings
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.InstalledExtension
import com.anipoex.shared.extensions.Source
import com.anipoex.shared.extensions.SourceManga
import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.Files
import com.anipoex.shared.sources.SourceItem
import com.anipoex.shared.sources.SourceMatch
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.sources.SourcesState
import com.anipoex.shared.sources.StoredChapters
import com.anipoex.shared.sources.detail
import com.anipoex.shared.sources.toChapters
import com.anipoex.shared.sync.FakeFolder
import com.anipoex.shared.sync.Folders
import com.anipoex.shared.tracking.Notes
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import okio.FileSystem
import okio.SYSTEM

/** Manga 1, 2 and so on, each read up to chapter 2 of its own list in Source A. */
class DownloadsTest {
  private val base = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "downloads-${Random.nextLong()}"
  private val saved = Notes()
  private val device = FakeChapters()
  private val details = MutableStateFlow(DetailState())
  private val sources = MutableStateFlow(SourcesState())
  private val said = mutableListOf<String>()
  private var now = 0L
  private lateinit var engine: FakeArchive
  private lateinit var store: SourceStore
  private lateinit var files: Files
  private lateinit var shelf: Shelf

  private val folders =
    object : Folders {
      override fun open(location: String) = FakeFolder()

      override fun chapters(location: String) = cloud

      override fun name(location: String) = "Cloud"
    }
  private val cloud = FakeChapters()

  @AfterTest fun clean() = FileSystem.SYSTEM.deleteRecursively(base, mustExist = false)

  private fun chapter(number: Int) = Chapter("/c/$number", "Chapter $number", number.toDouble())

  private fun path(manga: Int, number: Int) = chapterPath(manga, "Title $manga", "a", "Source A", chapter(number))

  private suspend fun settle(scope: TestScope, until: () -> Boolean = { true }) {
    repeat(400) {
      scope.runCurrent()
      if (it > 5 && until()) return
      withContext(Dispatchers.Default) { delay(5) }
    }
  }

  /** The source lists chapters up to [last] for [manga]. */
  private suspend fun lists(manga: Int, last: Int): List<ChapterRow> {
    val page = SourceManga("/m/$manga", "Title $manga")
    store.keepMatch(manga, SourceMatch("a", page).toJson())
    val chapters = (last downTo 1).map(::chapter)
    files.keep(manga, "a", StoredChapters(page, chapters))
    return toChapters(chapters, page.title)
  }

  private suspend fun shows(manga: Int, last: Int) {
    val rows = lists(manga, last)
    details.value = DetailState(detail(manga, "Title $manga"))
    sources.value =
      SourcesState(chosen = SourceItem("a", "Source A", "Source A", "en", null, null), chapters = rows, progress = 2)
  }

  private fun test(
    started: Boolean = true,
    body: suspend TestScope.(EngineDownloads) -> Unit,
  ) = runTest(timeout = 20.seconds) {
    engine = FakeArchive(backgroundScope)
    val worker = StandardTestDispatcher(testScheduler)
    files = Files(base, worker = worker)
    store = SourceStore(saved, files, backgroundScope)
    val settings = Settings(saved)
    val places = Places(settings, folders, device, backgroundScope, worker, "file:/copy") { shelf.refresh() }
    shelf = Shelf(places::roots, worker)
    val extensions = Extensions(engine)
    val connection = Connection(MutableStateFlow(false), { 0 }, backgroundScope) { true }
    val downloads =
      EngineDownloads(
        extensions, shelf, DownloadQueue(extensions, shelf, files, saved, backgroundScope, connection), places,
        store, files,
        MutableStateFlow(
          listOf(InstalledExtension("pkg.a", "Source A", "1", "k", null, listOf(Source("a", "Source A", "en", null)))),
        ),
        sources, details, { "Title $it" }, { 2 }, backgroundScope,
      ) { now }
    backgroundScope.launch { downloads.said.collect(said::add) }
    if (started) settle(this)
    body(downloads)
  }

  private fun EngineDownloads.status(number: Int) = state.value.mark("/c/$number").status

  @Test
  fun aChapterGoesFromTheSourceToTheDeviceAndAway() = test { downloads ->
    val hold = CompletableDeferred<Unit>()
    engine.onPage = { _, page -> if (page == 1) hold.await() }
    shows(1, 3)
    settle(this)
    assertEquals(DownloadStatus.None, downloads.status(1))
    downloads.act(DownloadAction.Download, "/c/1")
    settle(this) { downloads.progress.value.values.any { it > 0 } }
    assertEquals(DownloadStatus.Running, downloads.status(1))
    assertEquals(mapOf("/c/1" to 1 / 3.0), downloads.progress.value)
    assertEquals(listOf(DownloadAction.CancelManga, DownloadAction.CancelAll), downloads.state.value.actions)
    hold.complete(Unit)
    settle(this) { downloads.status(1) == DownloadStatus.Here }
    assertEquals(setOf(path(1, 1)), device.files.keys.toSet())
    assertEquals(mapOf("a" to 1), downloads.state.value.stored)
    assertEquals(listOf(DownloadAction.DeleteAll), downloads.state.value.actions)
    assertEquals(mapOf(1 to 1), shelf.counts.value)
    downloads.act(DownloadAction.Delete, "/c/1")
    settle(this)
    assertEquals("Delete download?", downloads.asking.value?.title)
    assertEquals(1, device.files.size)
    downloads.answer(true)
    settle(this)
    assertEquals(DownloadStatus.None, downloads.status(1))
    assertEquals(0, device.files.size)
    assertNull(downloads.asking.value)
  }

  @Test
  fun sayingNoChangesNothing() = test { downloads ->
    device.files[path(1, 1)] = "1"
    shows(1, 3)
    now += 6.minutes.inWholeMilliseconds
    downloads.opened()
    settle(this) { downloads.status(1) == DownloadStatus.Here }
    downloads.act(DownloadAction.DeleteAll)
    settle(this)
    downloads.answer(false)
    settle(this)
    assertNull(downloads.asking.value)
    assertEquals(1, device.files.size)
  }

  /** It is asked about one manga, and answered with another on screen. */
  @Test
  fun theAnswerIsForTheMangaThatWasAsked() = test { downloads ->
    device.files[path(1, 1)] = "1"
    device.files[path(2, 1)] = "2"
    shows(1, 3)
    now += 6.minutes.inWholeMilliseconds
    downloads.opened()
    settle(this) { downloads.status(1) == DownloadStatus.Here }
    downloads.act(DownloadAction.DeleteAll)
    shows(2, 3)
    settle(this)
    downloads.answer(true)
    settle(this)
    assertEquals(setOf(path(2, 1)), device.files.keys.toSet())
  }

  @Test
  fun whatIsPausedOrFailedSaysSo() = test { downloads ->
    engine.onPage = { url, page ->
      if (page == 1 && url == "/c/1") downloads.act(DownloadAction.Pause, url)
      check(page == 0 || url == "/c/1") { "Gone" }
    }
    shows(1, 3)
    settle(this)
    downloads.act(DownloadAction.Download, "/c/1")
    downloads.act(DownloadAction.Download, "/c/2")
    settle(this) { downloads.status(2) == DownloadStatus.Failed }
    assertEquals(DownloadMark(DownloadStatus.Paused, done = 1 / 3.0), downloads.state.value.mark("/c/1"))
    assertEquals("Page 2 of 3: Gone", downloads.state.value.mark("/c/2").problem)
    assertEquals(
      QueueLine("1 paused · 1 failed", listOf(DownloadAction.RetryFailed, DownloadAction.CancelAll)),
      downloads.queue.value,
    )
    downloads.act(DownloadAction.CancelManga)
    settle(this)
    assertNull(downloads.queue.value)
  }

  @Test
  fun theQueueIsPausedAndGoesOn() = test { downloads ->
    val hold = CompletableDeferred<Unit>()
    engine.onPage = { _, _ -> hold.await() }
    shows(1, 3)
    settle(this)
    downloads.download(setOf(1), DownloadPick.All)
    settle(this) { downloads.queue.value != null }
    assertEquals(
      QueueLine("Downloading · 3 chapters left", listOf(DownloadAction.PauseAll, DownloadAction.CancelAll)),
      downloads.queue.value,
    )
    downloads.act(DownloadAction.PauseAll)
    settle(this)
    assertEquals(
      QueueLine("Paused · 3 chapters left", listOf(DownloadAction.ResumeAll, DownloadAction.CancelAll)),
      downloads.queue.value,
    )
    hold.complete(Unit)
    downloads.act(DownloadAction.ResumeAll)
    settle(this) { device.files.size == 3 }
    assertEquals(3, device.files.size)
  }

  @Test
  fun thePicksCountWhatIsLeft() = test { downloads ->
    shows(1, 9)
    settle(this) { downloads.state.value.has(DownloadPick.All) }
    assertEquals(listOf(1, 5, 7, 7, 9), DownloadPick.entries.map { downloads.state.value.picks[it] })
    downloads.download(setOf(1), DownloadPick.Unread)
    settle(this) { device.files.size == 7 && !downloads.state.value.has(DownloadPick.Next) }
    assertEquals(listOf("Downloading 7 chapters"), said)
    assertEquals(listOf(0, 0, 0, 0, 2), DownloadPick.entries.map { downloads.state.value.picks[it] })
    downloads.download(setOf(1), DownloadPick.Next)
    settle(this) { said.size == 2 }
    assertEquals("Nothing to download", said.last())
  }

  @Test
  fun manyOfThemAskFirst() = test { downloads ->
    lists(1, 51)
    lists(2, 50)
    downloads.download(setOf(2), DownloadPick.Unread).join()
    settle(this) { said.size == 1 }
    downloads.download(setOf(1), DownloadPick.All).join()
    settle(this) { downloads.asking.value != null }
    assertEquals("Download 51 chapters?", downloads.asking.value?.title)
    assertEquals(listOf("Downloading 48 chapters"), said)
    downloads.answer(true)
    settle(this) { said.size == 2 }
    assertEquals("Downloading 51 chapters", said.last())
  }

  @Test
  fun aSelectionSaysWhatItLeavesOut() = test { downloads ->
    lists(1, 3)
    lists(2, 4)
    // Matched and never opened; no source; one that isn't installed.
    store.keepMatch(3, SourceMatch("a", SourceManga("/m/3", "Title 3")).toJson())
    store.keepMatch(5, SourceMatch("gone", SourceManga("/m/5", "Title 5")).toJson())
    downloads.download(setOf(1, 2, 3, 4, 5), DownloadPick.Unread)
    settle(this) { device.files.size == 3 }
    assertEquals(listOf("Downloading 3 chapters · 2 manga without a source · 1 manga to open first"), said)
    assertEquals(setOf(path(1, 3), path(2, 3), path(2, 4)), device.files.keys.toSet())
    downloads.download(setOf(3), DownloadPick.Next)
    settle(this) { said.size == 2 }
    assertEquals("Open this manga once to load its chapters", said.last())
  }

  @Test
  fun aSelectionIsDeletedFromEverySource() = test { downloads ->
    device.files[path(1, 1)] = "1"
    device.files[chapterPath(1, "Title 1", "b", "Source B", chapter(1))] = "1"
    device.files[path(2, 1)] = "2"
    device.files[path(3, 1)] = "3"
    now += 6.minutes.inWholeMilliseconds
    downloads.opened()
    settle(this) { shelf.counts.value.size == 3 }
    assertEquals(mapOf(1 to 2, 2 to 1, 3 to 1), shelf.counts.value)
    downloads.delete(setOf(1, 2, 4))
    settle(this)
    assertEquals("Delete 3 chapters from 2 manga?", downloads.asking.value?.title)
    downloads.answer(true)
    settle(this)
    assertEquals(setOf(path(3, 1)), device.files.keys.toSet())
    downloads.delete(setOf(4))
    settle(this)
    assertEquals(listOf("No downloads here"), said)
  }

  @Test
  fun aDownloadedChapterOpensFromItsFile() = test { downloads ->
    device.files[path(1, 1)] = "one.cbz"
    now += 6.minutes.inWholeMilliseconds
    downloads.opened()
    settle(this) { shelf.counts.value.isNotEmpty() }
    assertNull(downloads.book(1, "a", "/c/2"))
    assertEquals("file:/one.cbz", downloads.book(1, "a", "/c/1")?.image(0))
    // The second time it is unpacked already, though its folder is gone.
    device.broken = true
    assertEquals("file:/one.cbz", downloads.book(1, "a", "/c/1")?.image(0))
    assertEquals(listOf("unpack one.cbz"), engine.asked)
  }

  /** The app opened a moment ago, and its folders aren't read yet. */
  @Test
  fun aChapterWaitsForTheFirstLook() {
    device.files[path(1, 1)] = "one.cbz"
    test(started = false) { downloads -> assertEquals("file:/one.cbz", downloads.book(1, "a", "/c/1")?.image(0)) }
  }

  @Test
  fun oneMangasQueueIsNotAnothers() = test { downloads ->
    val hold = CompletableDeferred<Unit>()
    engine.onPage = { _, _ -> hold.await() }
    lists(1, 3)
    downloads.download(setOf(1), DownloadPick.All)
    shows(2, 3)
    settle(this) { downloads.queue.value != null }
    assertEquals(DownloadStatus.None, downloads.status(1))
    assertEquals(emptyList(), downloads.state.value.actions)
    downloads.act(DownloadAction.Download, "/c/3")
    settle(this) { downloads.status(3) != DownloadStatus.None }
    downloads.act(DownloadAction.CancelManga)
    settle(this)
    assertEquals("Downloading · 3 chapters left", downloads.queue.value?.text)
    downloads.act(DownloadAction.CancelAll)
    downloads.answer(true)
    settle(this)
    assertNull(downloads.queue.value)
  }

  @Test
  fun oneStillInTheCloudSaysSo() = test { downloads ->
    device.files[path(1, 1)] = null
    shows(1, 3)
    now += 6.minutes.inWholeMilliseconds
    downloads.opened()
    settle(this) { downloads.status(1) == DownloadStatus.Cloud }
    assertFailsWith<InTheCloud> { downloads.book(1, "a", "/c/1") }
  }

  @Test
  fun movingIsAskedAsTheRest() = test { downloads ->
    device.files[path(1, 1)] = "1"
    assertEquals(false, downloads.saveTo(SaveTo.Folder))
    downloads.keepFolder("Cloud")
    settle(this) { downloads.asking.value != null }
    assertEquals("Move 1 downloaded chapter to Cloud?", downloads.asking.value?.title)
    downloads.answer(true)
    settle(this) { said.isNotEmpty() }
    assertEquals(listOf("Moved 1 chapter"), said)
    assertTrue(device.files.isEmpty())
    assertEquals(setOf(path(1, 1)), cloud.files.keys.toSet())
  }

  @Test
  fun theFoldersAreReadAgainAfterAWhile() = test { downloads ->
    device.files[path(1, 1)] = "1"
    downloads.opened()
    settle(this)
    assertEquals(emptyMap(), shelf.counts.value)
    now += 6.minutes.inWholeMilliseconds
    downloads.opened()
    settle(this)
    assertEquals(mapOf(1 to 1), shelf.counts.value)
  }
}
