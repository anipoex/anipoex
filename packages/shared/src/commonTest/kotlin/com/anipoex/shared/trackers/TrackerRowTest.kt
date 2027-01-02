package com.anipoex.shared.trackers

import com.anipoex.shared.library.Waiting
import com.anipoex.shared.trackers.TrackerAction.Change
import com.anipoex.shared.trackers.TrackerAction.Choose
import com.anipoex.shared.trackers.TrackerAction.Open
import com.anipoex.shared.trackers.TrackerAction.SendNow
import com.anipoex.shared.trackers.TrackerAction.SignIn
import com.anipoex.shared.trackers.TrackerAction.Unlink
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

private const val NOW = 1_000_000_000L

class TrackerRowTest {
  private val reader = SiteUser("Reader", 7)
  private val linked = TrackerState(SiteAccount.State(reader, "mu-1"), series = mapOf(1 to "9"))
  private val unlinked = linked.copy(series = emptyMap())
  private val expired = linked.copy(account = SiteAccount.State(reader))
  private val signedOut = linked.copy(account = SiteAccount.State())

  private fun TrackerState.waiting(error: String? = null) = copy(waiting = mapOf(1 to Send(1, "9", error = error)))

  private fun TrackerState.says(listed: Boolean = true) = row(1, listed, NOW)?.text

  @Test
  fun eachStateHasItsText() {
    assertEquals("Not linked", unlinked.says())
    assertEquals("Linked", linked.says())
    assertEquals("Waiting to send", linked.copy(sent = mapOf(1 to NOW)).waiting().says())
    assertEquals("Sending…", linked.copy(sending = setOf(1)).waiting().says())
    assertEquals("Sent 2m ago", linked.copy(sent = mapOf(1 to NOW - 120_000)).says())
    // Never compared with what the site has.
    assertEquals("Linked", linked.copy(sent = mapOf(1 to 0)).says())
    assertEquals("Not sent: MangaUpdates answered 400", linked.waiting("MangaUpdates answered 400").says())
    assertEquals(DIFFERS, linked.waiting(DIFFERS).says())
    assertEquals("Sign in again", expired.copy(sending = setOf(1)).waiting().says())
    assertEquals("Not signed in on this device", signedOut.says())
  }

  @Test
  fun aScreenReaderHearsTheTimeInWords() {
    assertEquals("sending", linked.copy(sending = setOf(1)).row(1, true, NOW)?.spoken)
    assertEquals("Sent 2 minutes ago", linked.copy(sent = mapOf(1 to NOW - 120_000)).row(1, true, NOW)?.spoken)
  }

  @Test
  fun withoutALinkItNeedsAListedMangaAndAnAccount() {
    assertNull(unlinked.row(1, listed = false, NOW))
    assertNull(unlinked.copy(account = SiteAccount.State()).row(1, listed = true, NOW))
    assertEquals("Linked", linked.says(listed = false))
  }

  @Test
  fun onlyWhatWaitsForTheUserIsColored() {
    fun TrackerState.tone() = row(1, true, NOW)?.kind?.tone
    assertEquals(TrackerTone.Warning, linked.waiting(DIFFERS).tone())
    assertEquals(TrackerTone.Error, linked.waiting("no").tone())
    assertEquals(TrackerTone.Error, expired.tone())
    for (quiet in listOf(linked, linked.waiting(), unlinked, signedOut)) assertEquals(TrackerTone.None, quiet.tone())
  }

  @Test
  fun itsMenuHasWhatItCanDo() {
    fun TrackerState.actions(listed: Boolean = true) = row(1, listed, NOW)?.actions
    assertEquals(listOf(SendNow, Open, Change, Unlink), linked.actions())
    assertEquals(listOf(Open, Change, Unlink), linked.actions(listed = false))
    assertEquals(listOf(Open, Change, Unlink), linked.copy(sending = setOf(1)).actions())
    assertEquals(listOf(Choose, Open, Change, Unlink), linked.waiting(DIFFERS).actions())
    assertEquals(listOf(SignIn, Open, Unlink), expired.waiting(DIFFERS).actions())
    assertEquals(listOf(SignIn, Open, Unlink), signedOut.actions())
    assertEquals("https://www.mangaupdates.com/series/9", linked.row(1, true, NOW)?.page)
  }

  @Test
  fun withNoLinkATapDoesTheOneThingThereIs() {
    assertEquals(Change, unlinked.row(1, true, NOW)?.tap)
    assertEquals(SignIn, unlinked.copy(account = SiteAccount.State(reader)).row(1, true, NOW)?.tap)
    assertEquals(emptyList(), unlinked.row(1, true, NOW)?.actions)
    assertNull(linked.row(1, true, NOW)?.tap)
  }

  @Test
  fun theLogosSayWhereItIsTracked() {
    val base = "Tracked on AniList and MangaUpdates"
    val waits = listOf(Waiting(1, "Example", refused = false))
    val refused = listOf(Waiting(1, "Example", refused = true))
    fun TrackerState.label(waiting: List<Waiting> = emptyList()) = logos(1, waiting).label
    assertEquals("Tracked on AniList", unlinked.label())
    assertEquals(base, linked.label())
    assertEquals("$base, MangaUpdates waiting to send", linked.waiting().label())
    assertEquals("$base, MangaUpdates waiting to send", linked.copy(sending = setOf(1)).waiting().label())
    assertEquals("$base, MangaUpdates has other values", linked.waiting(DIFFERS).label())
    assertEquals("$base, not sent to MangaUpdates", linked.waiting("no").label())
    assertEquals("$base, sign in to MangaUpdates again", expired.label())
    assertEquals("$base, not signed in to MangaUpdates on this device", signedOut.label())
    assertEquals("$base, both waiting to send", linked.waiting().label(waits))
    assertEquals("$base, not sent to AniList, MangaUpdates waiting to send", linked.waiting().label(refused))
    assertEquals("$base", linked.label(listOf(Waiting(2, "Another", refused = true))))
  }

  @Test
  fun aLogoIsMarkedOnlyWithSomethingToTell() {
    assertEquals(TrackerTone.None, linked.logos(1, emptyList()).site?.mark)
    assertEquals(TrackerTone.Warning, linked.waiting().logos(1, emptyList()).site?.mark)
    assertEquals(TrackerTone.Error, expired.logos(1, emptyList()).site?.mark)
    assertNull(unlinked.logos(1, emptyList()).site)
  }

  @Test
  fun signingOutAsksOnlyWhenSomethingIsLost() {
    assertNull(linked.leaving())
    assertEquals("Sign out with 1 unsent change?", linked.waiting().leaving()?.title)
    val two = linked.copy(waiting = mapOf(1 to Send(1, "9"), 2 to Send(1, "8", error = "no")))
    assertEquals("Sign out with 2 unsent changes?", two.leaving()?.title)
  }
}
