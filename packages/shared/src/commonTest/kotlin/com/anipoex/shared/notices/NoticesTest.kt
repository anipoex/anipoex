package com.anipoex.shared.notices

import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.activity.Named
import com.anipoex.shared.activity.Work
import com.anipoex.shared.detail.SequelNews
import com.anipoex.shared.detail.SequelNotice
import com.anipoex.shared.sources.NewRange
import com.anipoex.shared.tracking.Notes
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest

private class FakeNotifier(override val perManga: Boolean = true) : Notifier {
  var allows = true
  var asked = 0
  val shown = mutableListOf<List<Notice>>()
  val cleared = mutableListOf<String>()
  val endings = mutableListOf<String>()

  override fun ask(then: (Boolean) -> Unit) {
    asked++
    then(allows)
  }

  override fun check(then: (Boolean) -> Unit) = then(allows)

  /** Says that they are out only when asked to. */
  var slow = false
  val waiting = mutableListOf<() -> Unit>()

  override fun show(notices: List<Notice>, then: () -> Unit) {
    shown += notices
    if (slow) waiting += then else then()
  }

  override fun clear(id: String) {
    cleared += id
  }

  override fun ended(work: Work, text: String) {
    endings += "${work.ended}: $text"
  }

  override fun openSettings() {}
}

@OptIn(ExperimentalCoroutinesApi::class)
class NoticesTest {
  private val notes = Notes()
  private var notifier = FakeNotifier()
  private val inFront = MutableStateFlow(true)
  private val ranges = mutableMapOf<Int, NewRange>()
  private var sequels = SequelNews(emptyList(), emptyMap())
  private val told = mutableListOf<Int>()
  private val looked = mutableListOf<Boolean>()

  private fun open() =
    Notices(
      notifier, notes, inFront,
      named = { if (it == 404) null else Named("Title $it", "$it.jpg") },
      newOf = { manga, _ -> ranges[manga] },
      sequelsOf = { _, ask -> looked += ask; sequels },
      told = { told += it },
    ) { 1_800_000_000_000 }

  private suspend fun Notices.reading(vararg manga: Int, text: String = "Done") =
    tell(manga.associateWith { 1 }, manga.toList(), text)

  private val last
    get() = notifier.shown.last()

  @Test
  fun eachMangaHasItsOwnAndOnlyTheNewestSounds() = runTest {
    ranges[1] = NewRange(5, 5, 300)
    ranges[2] = NewRange(114, 116, 100)
    ranges[3] = NewRange(2, 2, 0)
    open().reading(1, 2, 3)
    assertEquals(listOf("Title 3", "Title 2", "Title 1"), last.map { it.title })
    assertEquals(listOf("Chapter 2", "Chapters 114–116", "Chapter 5"), last.map { it.body })
    assertEquals(listOf(false, false, true), last.map { it.loud })
    assertEquals(listOf("chapters-3", "chapters-2", "chapters-1"), last.map { it.id })
    assertEquals("1.jpg", last.last().cover)
    // On top the newest, also beside those of an earlier scan.
    assertEquals(listOf("Title 1", "Title 2", "Title 3"), last.sortedBy { it.sortKey }.map { it.title })
  }

  @Test
  fun aScanEndsOnceItsNoticesAreOut() = runTest {
    notifier.slow = true
    ranges[1] = NewRange(5, 5, 300)
    val notices = open()
    val scan = launch { notices.reading(1) }
    runCurrent()
    assertTrue(scan.isActive)
    notifier.waiting.single()()
    runCurrent()
    assertTrue(scan.isCompleted)
    // A system that never answers doesn't hold it for good.
    notices.reading(1)
  }

  @Test
  fun atMostTheTwentyNewest() = runTest {
    for (id in 1..25) ranges[id] = NewRange(1, 1, id.toLong())
    open().reading(*(1..25).toList().toIntArray())
    assertEquals((6..25).map { "Title $it" }, last.map { it.title })
  }

  @Test
  fun withNothingNewNothingIsShown() = runTest {
    val notices = open()
    notices.reading(1)
    ranges[404] = NewRange(1, 1, 0)
    notices.reading(404)
    assertTrue(notifier.shown.isEmpty())
    assertTrue(notifier.endings.isEmpty())
  }

  @Test
  fun chaptersPastTheTotalAreTheSequels() = runTest {
    ranges[1] = NewRange(80, 85, 9)
    ranges[2] = NewRange(82, 85, 9)
    val season = "New season of Title 1 · 4 chapters"
    sequels = SequelNews(listOf(SequelNotice(7, "Season 2", "7.jpg", season)), mapOf(1 to 81, 2 to 81))
    open().reading(1, 2)
    assertEquals(listOf("Title 1" to "Chapters 80–81", "Season 2" to season), last.map { it.title to it.body })
    assertEquals(listOf(false, true), last.map { it.loud })
    assertEquals(listOf(7), told)
    assertEquals(Opening.Manga(7), openingOf(last.last().link))
  }

  @Test
  fun blockedNothingIsShownNorCountsAsTold() = runTest {
    notifier.allows = false
    sequels = SequelNews(listOf(SequelNotice(7, "Season 2", null, "New")), mapOf(1 to 81))
    val notices = open()
    notices.reading(1)
    assertTrue(notifier.shown.isEmpty())
    assertTrue(told.isEmpty())
    assertEquals("Notifications are off in system settings", notices.state.value?.note)
    assertTrue(notices.state.value!!.blocked)
    notifier.allows = true
    notices.opened()
    assertEquals("One per manga when a scan finds new chapters", notices.state.value?.note)
  }

  @Test
  fun turnedOffNothingIsAskedNorShown() = runTest {
    ranges[1] = NewRange(1, 1, 0)
    val notices = open()
    notices.begins()
    assertEquals(1, notifier.asked)
    notices.setOn(false)
    notices.begins()
    notices.reading(1)
    assertEquals(1, notifier.asked)
    assertTrue(notifier.shown.isEmpty() && looked.isEmpty())
    assertEquals(false, open().state.value?.on)
    notices.setOn(true)
    assertEquals(2, notifier.asked)
  }

  @Test
  fun oneMangasScanTellsOnlyOffScreen() = runTest {
    ranges[1] = NewRange(1, 1, 0)
    val notices = open()
    notices.tell(mapOf(1 to 0), listOf(1), null)
    assertTrue(notifier.shown.isEmpty())
    inFront.value = false
    notices.tell(mapOf(1 to 0), listOf(1), null)
    assertEquals("Title 1", last.single().title)
  }

  @Test
  fun offScreenAScanWithNothingNewSaysHowItEnded() = runTest {
    val notices = open()
    inFront.value = false
    notices.reading(1, text = "No new chapters")
    assertEquals(listOf("Scanned Reading: No new chapters"), notifier.endings)
    ranges[1] = NewRange(1, 1, 0)
    notices.reading(1, text = "1 with new chapters")
    assertEquals(1, notifier.endings.size)
    notices.tell(emptyMap(), listOf(1), null)
    assertEquals(1, notifier.endings.size)
  }

  @Test
  fun downloadsSayHowTheyEndedOnlyOffScreen() = runTest {
    val notices = open()
    notices.ended(Work.Downloads, "2 chapters downloaded")
    inFront.value = false
    notices.ended(Work.Downloads, "1 failed")
    assertEquals(listOf("Downloads: 1 failed"), notifier.endings)
  }

  @Test
  fun whereItShowsNonePerMangaTheEndIsAllItSays() = runTest {
    notifier = FakeNotifier(perManga = false)
    ranges[1] = NewRange(1, 1, 0)
    val notices = open()
    notices.begins()
    inFront.value = false
    notices.reading(1, text = "1 with new chapters")
    assertEquals(listOf("Scanned Reading: 1 with new chapters"), notifier.endings)
    assertTrue(notifier.shown.isEmpty())
    assertEquals(0, notifier.asked)
    assertNull(notices.state.value)
  }

  @Test
  fun aMissingDetailIsAskedForOnlyOnScreen() = runTest {
    val notices = open()
    notices.reading(1)
    inFront.value = false
    notices.reading(1)
    assertEquals(listOf(true, false), looked)
  }

  @Test
  fun aNoticeOpensItsPageOnceAndOpeningTheMangaClearsIt() = runTest {
    val notices = open()
    notices.open(Opening.Activity(ActivityFilter.Scans).link)
    assertEquals(Opening.Activity(ActivityFilter.Scans), notices.opening.value)
    notices.taken()
    assertNull(notices.opening.value)
    for (other in listOf("", "manga/x", "activity/None", "manga")) notices.open(other)
    assertNull(notices.opening.value)
    notices.clear(5)
    assertEquals(listOf("chapters-5"), notifier.cleared)
  }

  @Test
  fun theGroupCountsAndNamesTheFirstThree() {
    val five = groupOf(listOf("A", "B", "C", "D", "E"))
    assertEquals("5 manga with new chapters" to "A, B, C and 2 more", five.title to five.body)
    assertEquals("A, B", groupOf(listOf("A", "B")).body)
  }
}
