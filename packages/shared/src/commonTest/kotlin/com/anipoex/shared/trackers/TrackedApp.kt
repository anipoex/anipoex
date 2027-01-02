package com.anipoex.shared.trackers

import com.anipoex.shared.Memory
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.FakeAccount
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Notes
import com.anipoex.shared.tracking.TrackingForm
import kotlin.test.assertNotNull
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.testTimeSource

internal const val MANGA = 1

/** A device with both accounts, whose manga 1 is linked to series 9. */
internal class TrackedApp(scope: TestScope, aniList: FakeAccount, web: FakeMangaUpdates, token: String? = web.token) {
  private val memory = Memory()
  val store = MemoryStore(null)
  val account = SiteAccount(store, memory).apply { if (token != null) enter(SiteUser("Reader", 7), token) }
  val links = TrackerLinks(memory).apply { link(MANGA, "9") }
  val sends: Sends = Sends(memory, links, { account.state.value.user != null }) { scope.testScheduler.currentTime + 1 }
  private val client = AniList(Device(), aniList.aniList)
  val session = Session(MemoryStore("abc"), "5", client, scope.backgroundScope)
  val library =
    AniListLibrary(
      client,
      session,
      Notes(),
      scope.backgroundScope,
      landed = { work, before, after -> sends.landed(work.id, work.title, before, after) },
    )
  private val site = MangaUpdates(PoliteHttp(web, "1", scope.testTimeSource))
  val tracker = MangaUpdatesTracker(site, account, links, sends, library, session, scope.backgroundScope)
  val sender = tracker.sender

  val waiting
    get() = sends.waiting.value[MANGA]

  fun edit(manga: Int = MANGA, change: TrackingForm.() -> TrackingForm) =
    (library.tracking(manga) ?: TrackingForm()).let { library.save(manga, it, it.change()) }

  suspend fun save(manga: Int = MANGA, change: TrackingForm.() -> TrackingForm) =
    assertNotNull(edit(manga, change)).join()

  suspend fun read(chapter: Int) = save { copy(progress = chapter) }

  /** Until AniList has it: the lists it asks for next take longer than the pause before a send. */
  suspend fun remove() {
    library.remove(MANGA)
    sends.waiting.first { it[MANGA]?.remove == true }
  }

  suspend fun add(chapter: Int) {
    library.save(MANGA, TrackingForm(), TrackingForm(ListStatus.Reading, progress = chapter))
    sends.waiting.first { it[MANGA]?.remove == false }
  }

  suspend fun send() = sender.now().join()

  suspend fun opened() = library.state.first { !it.loading && !it.refreshing && it.lists.isNotEmpty() }
}
