package com.anipoex.shared.trackers

import com.anipoex.shared.Memory
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNotEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonPrimitive

private const val MANGA = 7
private const val OTHER = 8
private val FORM = TrackingForm(ListStatus.Reading, progress = 5, score = 8.0)

class SendsTest {
  private val memory = Memory()
  private val store = MemoryStore("mu-1")
  private val links = TrackerLinks(memory).apply { link(MANGA, "9") }
  private val account = SiteAccount(store, memory).apply { enter(SiteUser("Reader", 1), "mu-1") }
  private val sends = open()

  private fun open() = Sends(memory, links, { account.state.value.user != null }) { 1_000 }

  private val waiting
    get() = sends.waiting.value[MANGA]

  private fun save(change: TrackingForm.() -> TrackingForm) = sends.landed(MANGA, "Example", FORM, FORM.change())

  @Test
  fun aLinkTravelsAndAnUnlinkToo() = runTest {
    assertEquals(mapOf("7/mangaupdates" to "9"), links.read())
    assertEquals(JsonPrimitive("9"), links.encode("9"))
    // Another site's, from a newer app, stays as it is.
    links.write(links.read(), mapOf("7/mangaupdates" to null, "8/mangaupdates" to "4", "8/another" to "5"))
    assertNull(links[MANGA])
    assertEquals("4", TrackerLinks(memory)[OTHER])
    links.unlink(OTHER)
    assertEquals(mapOf("8/another" to "5"), TrackerLinks(memory).read())
  }

  @Test
  fun aSaveOfALinkedMangaWaits() {
    save { copy(progress = 6) }
    assertEquals(Send(1_000, "9"), waiting)
    sends.landed(OTHER, "Another", FORM, FORM.copy(progress = 6))
    assertEquals(setOf(MANGA), sends.waiting.value.keys)
  }

  @Test
  fun withNoAccountNothingIsQueued() {
    account.leave()
    save { copy(progress = 6) }
    assertNull(waiting)
  }

  @Test
  fun aRefusedSessionStillQueues() {
    account.expire("mu-1")
    save { copy(progress = 6) }
    assertEquals("9", waiting?.series)
  }

  @Test
  fun onlyStatusProgressAndScoreCount() {
    save { copy(startedAt = Day(2026, 1, 1), lists = listOf("Best")) }
    assertNull(waiting)
    sends.landed(MANGA, "Example", null, null)
    assertNull(waiting)
    save { copy(status = ListStatus.Paused) }
    assertEquals(Send(1_000, "9"), waiting)
  }

  @Test
  fun aProgressLoweredByHandMayLowerIt() {
    save { copy(progress = 3) }
    assertEquals(true, waiting?.lower)
    // Until it goes out, whatever comes next.
    sends.landed(MANGA, "Example", FORM.copy(progress = 3), FORM.copy(progress = 4))
    assertEquals(true, waiting?.lower)
  }

  @Test
  fun aScoreGoesOnlyWhenItChanged() {
    save { copy(score = 0.0) }
    assertEquals(Send(1_000, "9", score = true), waiting)
  }

  @Test
  fun eachSaveIsALaterOne() {
    save { copy(progress = 6) }
    val first = waiting!!
    save { copy(progress = 7) }
    assertTrue(waiting!!.at > first.at)
    // The first one got there: the second still has to.
    sends.done(MANGA, first)
    assertNotEquals(null, waiting)
    sends.done(MANGA, waiting!!)
    assertNull(waiting)
    assertEquals(1_000, sends.sent.value[MANGA])
  }

  @Test
  fun aNewOneIsComparedFirst() {
    sends.landed(MANGA, "Example", null, FORM)
    assertEquals(true, waiting?.added)
    assertFalse(sends.leaves(setOf(MANGA)))
    sends.settle(MANGA)
    assertEquals(false, waiting?.added)
    assertTrue(sends.leaves(setOf(MANGA, OTHER)))
    assertFalse(sends.leaves(setOf(OTHER)))
  }

  @Test
  fun aRemovalOfAnUnsettledOneIsForgotten() {
    sends.landed(MANGA, "Example", null, FORM)
    sends.landed(MANGA, "Example", FORM, null)
    assertNull(waiting)
    // And the next save is still new there.
    save { copy(progress = 6) }
    assertEquals(true, waiting?.added)
  }

  @Test
  fun aDiscardedNewOneIsNewAgain() {
    sends.landed(MANGA, "Example", null, FORM)
    sends.discard(MANGA)
    assertFalse(sends.leaves(setOf(MANGA)))
    save { copy(progress = 6) }
    assertEquals(true, waiting?.added)
  }

  @Test
  fun aRemovalKeepsItsNameAndAddingItBackReplacesIt() {
    sends.landed(MANGA, "Example", FORM, null)
    assertEquals(Send(1_000, "9", remove = true, title = "Example"), waiting)
    sends.landed(MANGA, "Example", null, FORM)
    assertEquals(Send(1_001, "9", lower = true, score = true), waiting)
  }

  @Test
  fun anotherMangaWithTheSeriesCallsOffItsRemoval() {
    sends.landed(MANGA, "Example", FORM, null)
    links.link(OTHER, "9")
    sends.landed(OTHER, "Another", null, FORM)
    assertEquals(mapOf(OTHER to Send(1_000, "9", lower = true, score = true)), sends.waiting.value)
    // What the site holds was the first one's.
    assertTrue(sends.leaves(setOf(OTHER)))
  }

  @Test
  fun takingOverASeriesLeavesNothingToCompare() {
    links.link(OTHER, "9")
    sends.landed(OTHER, "Another", null, FORM)
    sends.discard(OTHER)
    sends.landed(MANGA, "Example", FORM, null)
    sends.landed(OTHER, "Another", FORM, FORM.copy(progress = 6))
    assertTrue(sends.leaves(setOf(OTHER)))
  }

  @Test
  fun aRefusedOneSaysWhyUntilItIsTriedAgain() {
    save { copy(progress = 6) }
    val old = waiting!!
    sends.fail(MANGA, old, "MangaUpdates answered 400")
    assertEquals("MangaUpdates answered 400", waiting?.error)
    sends.retry(MANGA)
    assertEquals(old, waiting)
    save { copy(progress = 7) }
    // It was of the save before.
    sends.fail(MANGA, old, "MangaUpdates answered 400")
    assertNull(waiting?.error)
  }

  @Test
  fun itIsThereAfterARestart() {
    save { copy(progress = 3) }
    sends.landed(OTHER, "Another", null, FORM)
    assertEquals(sends.waiting.value, open().waiting.value)
    sends.done(MANGA, waiting!!)
    assertEquals(sends.sent.value, open().sent.value)
    sends.forget(MANGA)
    assertEquals(emptyMap(), open().sent.value)
    save { copy(progress = 3) }
    sends.forget()
    assertEquals(emptyMap(), open().waiting.value)
  }

  @Test
  fun theAccountIsThereAfterARestart() {
    assertEquals(SiteAccount.State(SiteUser("Reader", 1), "mu-1"), SiteAccount(store, memory).state.value)
    account.expire("another")
    assertEquals("mu-1", store.token)
    account.expire("mu-1")
    assertEquals(SiteAccount.State(SiteUser("Reader", 1)), SiteAccount(store, memory).state.value)
    account.leave()
    assertEquals(SiteAccount.State(), SiteAccount(store, memory).state.value)
  }

  @Test
  fun aTokenWithNobodyIsNotASession() {
    // The Keychain outlives the app on Apple's systems.
    assertEquals(SiteAccount.State(), SiteAccount(MemoryStore("old"), Memory()).state.value)
  }
}
