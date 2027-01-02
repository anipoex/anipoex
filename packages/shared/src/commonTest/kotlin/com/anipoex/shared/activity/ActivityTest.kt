package com.anipoex.shared.activity

import com.anipoex.shared.downloads.DownloadStep
import com.anipoex.shared.downloads.QueueState
import com.anipoex.shared.downloads.QueuedChapter
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.library.Waiting
import com.anipoex.shared.sources.QueuedManga
import com.anipoex.shared.sources.ReadingRun
import com.anipoex.shared.sources.Scan
import com.anipoex.shared.sources.ScanProgress
import com.anipoex.shared.sources.Skipped
import com.anipoex.shared.sources.SourceMark
import com.anipoex.shared.sources.SourceStep
import com.anipoex.shared.sync.SyncAccount
import com.anipoex.shared.sync.SyncFolder
import com.anipoex.shared.sync.SyncState
import com.anipoex.shared.trackers.DIFFERS
import com.anipoex.shared.trackers.Send
import com.anipoex.shared.trackers.SiteAccount
import com.anipoex.shared.trackers.SiteUser
import com.anipoex.shared.trackers.TrackerState
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.time.Clock

/** What the rows, the figures and the card say of what runs and waits. */
class ActivityTest {
  private val scan =
    Scan(
      sources = setOf("b", "c"),
      progress = ScanProgress(1, 3),
      marks =
        mapOf(
          "a" to SourceMark("Source A", SourceStep.Found, 2),
          "b" to SourceMark("Source B", SourceStep.Scanning),
          "c" to SourceMark("Source C"),
        ),
    )
  private val run =
    ReadingRun(
      startedAt = 5,
      queue = listOf(QueuedManga(1, 1, running = true), QueuedManga(2, 2), QueuedManga(3, 3, only = setOf("a", "b"))),
      done = 4,
      withNew = setOf(9),
      skipped = mapOf("d" to Skipped("Source D", setOf(7, 8))),
    )
  private val account = SyncAccount("user", null, null)

  private fun chapter(number: Int, step: DownloadStep = DownloadStep.Queued, manga: Int = 5, source: String = "a") =
    QueuedChapter(
      manga, "Title $manga", source, "Source ${source.uppercase()}",
      Chapter("/$source/$number", "Chapter $number", number.toDouble()), step,
    )

  private fun queued(vararg items: QueuedChapter, paused: Boolean = false) =
    Underway(queue = QueueState(items.toList(), paused = paused))

  private fun Underway.show(filter: ActivityFilter = ActivityFilter.All, open: Set<String> = emptySet()) =
    show(filter, open) { if (it == 6) null else Named("Manga $it", "cover $it") }

  private fun ActivityState.titles() = groups.map { it.title }

  private fun ActivityState.rows(section: ActivitySection) = groups.first { it.section == section }.rows

  @Test
  fun everySectionHasItsPlaceAndItsCount() {
    val all =
      Underway(
          scans = mapOf(1 to scan),
          run = run,
          reading = true,
          queue = QueueState(listOf(chapter(1), chapter(2), chapter(1, manga = 6))),
          waiting = listOf(Waiting(1, "One", false), Waiting(2, "Two", true)),
          sync = SyncState(account = account, waiting = "1 pin"),
        )
        .show()
    assertEquals(
      listOf("Running · 1", "Up next · 2", "Downloads · 2", "Skipped as slow", "To send · 1", "Not sent", "Sync"),
      all.titles(),
    )
    assertEquals(listOf(8, 3, 2, 2, 1), ActivityFilter.entries.map { all.counts[it] })
    assertNull(all.empty)
  }

  @Test
  fun aFilterShowsItsOwnSections() {
    val now = Underway(scans = mapOf(1 to scan), run = run, reading = true, queue = QueueState(listOf(chapter(1))))
    assertEquals(listOf("Running · 1", "Up next · 2", "Skipped as slow"), now.show(ActivityFilter.Scans).titles())
    assertEquals(listOf("Downloads · 1"), now.show(ActivityFilter.Downloads).titles())
    val none = now.show(ActivityFilter.Sync)
    assertEquals(ActivityEmpty.Filter, none.empty)
    assertEquals(4, none.counts[ActivityFilter.All])
  }

  @Test
  fun nothingAtAllIsCaughtUpUnlessTheCardHasSomethingToSay() {
    assertEquals(ActivityEmpty.All, Underway().show().empty)
    assertEquals(ActivityEmpty.Filter, Underway(offline = true).show().empty)
  }

  @Test
  fun aRunningMangaOpensItsSources() {
    val now = Underway(scans = mapOf(1 to scan))
    val closed = now.show().rows(ActivitySection.Running).single()
    assertEquals("Manga 1", closed.title)
    assertEquals("1/3 sources · 1 found", closed.line)
    assertEquals(1 / 3.0, closed.progress)
    assertEquals(false, closed.open)
    assertEquals(listOf(SourceStep.Found, SourceStep.Scanning, SourceStep.Waiting), closed.marks)
    assertEquals(listOf(ActivityAction.StopManga), closed.actions)
    val rows = now.show(open = setOf(closed.id)).rows(ActivitySection.Running)
    assertEquals(true, rows.first().open)
    val sources = rows.drop(1)
    assertEquals(
      listOf("Source A" to "+2", "Source B" to "Scanning", "Source C" to "Waiting"),
      sources.map { it.title to it.line },
    )
    val stop = listOf(ActivityAction.StopSource)
    assertEquals(listOf(emptyList(), stop, stop), sources.map { it.actions })
  }

  @Test
  fun eachSourceSaysHowItEnded() {
    val said =
      SourceStep.entries.associateWith { step ->
        val one = Scan(setOf("a"), marks = mapOf("a" to SourceMark("Source A", step)))
        Underway(scans = mapOf(1 to one)).show(open = setOf("scan/1")).rows(ActivitySection.Running)[1].line
      }
    assertEquals(
      listOf("Waiting", "Scanning", "Found", "No match", "Error", "Slow · skipped", "Stopped"),
      said.values.toList(),
    )
  }

  @Test
  fun whatIsNextHasItsPlaceAndSaysWhatItReadsAgain() {
    val rows = Underway(run = run, reading = true).show().rows(ActivitySection.Next)
    assertEquals(listOf(1, 2), rows.map { it.place })
    assertEquals(listOf("", "Retry of 2 sources"), rows.map { it.line })
    assertEquals(listOf(ActivityAction.ScanNext, ActivityAction.Remove), rows.first().actions)
    val skipped = Underway(run = run, reading = true).show().rows(ActivitySection.Skipped).single()
    assertEquals("Source D" to "In 2 manga", skipped.title to skipped.line)
  }

  @Test
  fun downloadsGoByMangaAndSource() {
    val items =
      arrayOf(
        chapter(1, DownloadStep.Running), chapter(2, DownloadStep.Failed).copy(problem = "HTTP 404"),
        chapter(3), chapter(1, source = "b"), chapter(4),
      )
    val now = queued(*items).copy(progress = mapOf(items[0].key to 0.5))
    val closed = now.show().rows(ActivitySection.Downloads)
    assertEquals(listOf("Source A · 4 chapters · 1 failed", "Source B · 1 chapter"), closed.map { it.line })
    assertEquals(0.125, closed.first().progress)
    assertEquals("Title 5", closed.first().title)
    val open = now.show(open = setOf(closed.first().id)).rows(ActivitySection.Downloads)
    assertEquals(listOf("", "HTTP 404", "Queued", "Queued"), open.filter { it.child }.map { it.line })
    assertEquals(0.5, open[1].progress)
    assertEquals(
      listOf(
        listOf(ActivityAction.Pause, ActivityAction.Cancel),
        listOf(ActivityAction.Retry, ActivityAction.Cancel),
        listOf(ActivityAction.Cancel),
        listOf(ActivityAction.MoveUp, ActivityAction.Cancel),
      ),
      open.filter { it.child }.map { it.actions },
    )
  }

  @Test
  fun aPausedQueueSaysItOnEachChapterAndOnTheCard() {
    val now = queued(chapter(1), paused = true).show(open = setOf("downloads/5/a"))
    assertEquals("Paused", now.rows(ActivitySection.Downloads)[1].line)
    val half = queued(chapter(1, DownloadStep.Paused).copy(done = 0.5), chapter(2)).show()
    assertEquals(0.25, half.rows(ActivitySection.Downloads).single().progress)
    assertEquals("Downloads paused" to ActivityAction.ResumeAll, now.status?.run { title to action })
    assertEquals(listOf(ActivityAction.ResumeAll, ActivityAction.CancelAll), now.groups.single().actions)
    val failed = queued(chapter(1, DownloadStep.Failed)).show().groups.single()
    assertEquals(listOf(ActivityAction.RetryFailed, ActivityAction.CancelAll), failed.actions)
    assertNull(queued(chapter(1, DownloadStep.Failed), paused = true).show().status)
  }

  @Test
  fun changesSayWhatTheyDoAndWhatCanBeDone() {
    val now =
      Underway(waiting = listOf(Waiting(1, "One", false, "Chapter 1 → 2"), Waiting(6, "", true, "Chapter 3"))).show()
    val waits = now.rows(ActivitySection.Entries).single()
    assertEquals("Chapter 1 → 2" to listOf(ActivityAction.Discard), waits.line to waits.actions)
    val refused = now.rows(ActivitySection.Unsent).single()
    assertEquals("Manga 6", refused.title)
    assertEquals("AniList didn't accept this change", refused.line)
    assertEquals(listOf(ActivityAction.Send, ActivityAction.Discard), refused.actions)
  }

  private fun site(vararg waiting: Pair<Int, Send>, token: String? = "mu-1") =
    TrackerState(SiteAccount.State(SiteUser("Reader", 7), token), waiting = mapOf(*waiting))

  @Test
  fun whatWaitsForTheOtherSiteHasItsOwnRows() {
    val tracker = site(1 to Send(1, "9"), 6 to Send(2, "8", remove = true, title = "Gone"))
    val now = Underway(waiting = listOf(Waiting(1, "One", false, "Chapter 1 → 2")), tracker = tracker).show()
    assertEquals(
      listOf(
        Triple("send/1", "One", "Chapter 1 → 2"),
        Triple("send/mangaupdates/1", "Manga 1", "Send to MangaUpdates"),
        Triple("send/mangaupdates/6", "Gone", "Remove from your MangaUpdates list"),
      ),
      now.rows(ActivitySection.Entries).map { Triple(it.id, it.title, it.line) },
    )
    assertEquals(listOf(ActivityAction.Discard), now.rows(ActivitySection.Entries).last().actions)
    assertEquals(3, now.counts[ActivityFilter.Send])
    assertEquals("Sending 3 changes", now.status?.title)
    assertEquals("With no answer, they are tried again.", now.status?.line)
  }

  @Test
  fun whatCantGoThereSaysWhatSendsIt() {
    fun rows(tracker: TrackerState) =
      Underway(tracker = tracker).show().rows(ActivitySection.Unsent).map { it.line to it.actions }
    assertEquals(
      listOf(
        DIFFERS to listOf(ActivityAction.Choose, ActivityAction.Discard),
        "MangaUpdates: No such series" to listOf(ActivityAction.Send, ActivityAction.Discard),
        "MangaUpdates answered 400" to listOf(ActivityAction.Send, ActivityAction.Discard),
      ),
      rows(
        site(
          1 to Send(1, "9", error = DIFFERS),
          2 to Send(2, "8", error = "No such series"),
          3 to Send(3, "7", error = "MangaUpdates answered 400"),
        )
      ),
    )
    val signIn = "Sign in to MangaUpdates again" to listOf(ActivityAction.SignIn, ActivityAction.Discard)
    val expired = site(1 to Send(1, "9"), 2 to Send(2, "8", error = DIFFERS), token = null)
    assertEquals(listOf(signIn, signIn), rows(expired))
    assertNull(Underway(tracker = expired).show().status)
  }

  @Test
  fun syncIsThereOnlyWhileItWaitsOrRuns() {
    fun rows(sync: SyncState) =
      Underway(sync = sync).show().groups.flatMap { it.rows }.map { it.title to it.line }
    assertEquals(emptyList(), rows(SyncState(account = account, folder = SyncFolder("Sync"))))
    assertEquals(listOf("GitHub gist" to "Syncing…"), rows(SyncState(account = account, busy = true)))
    assertEquals(
      listOf("GitHub gist" to "Waiting for connection · 1 pin", "Sync folder" to "Syncing…"),
      rows(SyncState(account = account, waiting = "1 pin", folder = SyncFolder("Sync", busy = true))),
    )
  }

  @Test
  fun theCardSaysTheMostPressing() {
    val everything =
      queued(chapter(1), paused = true)
        .copy(scans = mapOf(1 to scan), run = run, reading = true, waiting = listOf(Waiting(1, "One", false)), offline = true)
    assertEquals(StatusKind.Offline, everything.show().status?.kind)
    val online = everything.copy(offline = false)
    assertEquals("Sending 1 change", online.show().status?.title)
    val sent = online.copy(waiting = listOf(Waiting(1, "One", true)))
    assertEquals(StatusKind.Paused, sent.show().status?.kind)
    val reading = sent.copy(queue = QueueState()).show().status!!
    assertEquals("4 of 7 manga", reading.line)
    assertEquals(4 / 7.0, reading.progress)
    assertEquals(5, reading.since)
    assertEquals("Started just now", reading.copy(since = Clock.System.now().toEpochMilliseconds()).started)
    assertEquals(listOf("With new chapters" to 1, "Sources skipped" to 1, "Left" to 3), reading.figures.map { it.label to it.count })
    assertEquals("1 scan running", Underway(scans = mapOf(1 to scan)).show().status?.title)
  }

  @Test
  fun aDownloadOfAMangaOnNoListKeepsItsCover() {
    val downloads = queued(chapter(1, manga = 6).copy(cover = "own"), chapter(1).copy(cover = "old")).show()
    assertEquals(listOf("own", "cover 5"), downloads.rows(ActivitySection.Downloads).map { it.cover })
  }

  @Test
  fun onlyTheSyncsOpenTheirPage() {
    val now = Underway(run = run, sync = SyncState(account = account, busy = true)).show()
    assertEquals(listOf(false, false, false, true), now.groups.flatMap { it.rows }.map { it.isSync })
  }

  @Test
  fun scansCanBeStoppedAllAtOnce() {
    assertEquals(false, queued(chapter(1)).show().scanning)
    assertEquals(true, Underway(reading = true).show().scanning)
    assertEquals(true, Underway(scans = mapOf(1 to scan)).show().scanning)
  }

  @Test
  fun theLineOfSettingsSaysTheMostPressingToo() {
    val busy = queued(chapter(1), chapter(2)).copy(scans = mapOf(1 to scan))
    assertEquals("", Underway().label())
    assertEquals("Offline", busy.copy(offline = true).label())
    assertEquals("Sending 1", busy.copy(waiting = listOf(Waiting(1, "One", false))).label())
    assertEquals("1 running", busy.label())
    assertEquals("2 downloading", busy.copy(scans = emptyMap()).label())
    assertEquals("Paused", queued(chapter(1), paused = true).copy(scans = mapOf(1 to scan)).label())
    assertEquals("", queued(chapter(1, DownloadStep.Failed), paused = true).label())
  }
}
