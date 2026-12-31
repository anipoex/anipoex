package com.anipoex.shared.downloads

import com.anipoex.shared.Settings
import com.anipoex.shared.sync.FakeFolder
import com.anipoex.shared.sync.Folders
import com.anipoex.shared.tracking.Notes
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNotNull
import kotlin.test.assertNull
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

class PlacesTest {
  private val saved = Notes()
  private val settings = Settings(saved)
  private val device = FakeChapters()
  private val said = mutableListOf<String>()
  private var refreshed = 0

  private val folders =
    object : Folders {
      val all = mutableMapOf<String, FakeChapters>()
      val closed = mutableListOf<Pair<String, String?>>()

      override fun keep(picked: String) = picked.also { check(it != "Locked") { "It can't be kept" } }

      override fun open(location: String) = FakeFolder()

      override fun chapters(location: String) = all.getOrPut(location) { FakeChapters() }

      override fun name(location: String) = "The $location"

      override fun close(location: String, next: String?) {
        closed += location to next
      }
    }

  private fun path(number: Int, manga: String = "Title [21]") =
    "downloads/$manga/Source A [a]/Chapter $number [0000000$number].cbz"

  private fun TestScope.places(): Places {
    val worker = StandardTestDispatcher(testScheduler)
    val places = Places(settings, folders, device, backgroundScope, worker, "file:/copy") { refreshed++ }
    backgroundScope.launch { places.said.collect(said::add) }
    runCurrent()
    return places
  }

  /** As the sync's page does. */
  private fun Places.syncFolder(location: String?, before: String? = null) {
    settings.patch("device", JsonObject(mapOf("folder" to JsonPrimitive(location))))
    if (before != null) forSync.close(before, location)
  }

  private val Places.now
    get() = state.value

  @Test
  fun withoutAFolderTheyStayHere() = runTest {
    val places = places()
    assertEquals(DownloadPlace(SaveTo.Sync, note = "No sync folder: they stay on this device"), places.now)
    assertEquals(listOf<ChapterFolder>(device), places.roots())
  }

  @Test
  fun theyGoToTheSyncFolderAndThenTheDevicesOwn() = runTest {
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    assertEquals(DownloadPlace(SaveTo.Sync, folder = "The Cloud"), places.now)
    assertEquals(listOf<ChapterFolder>(folders.chapters("Cloud"), device), places.roots())
    assertEquals(places.roots(), places.roots())
    assertEquals(1, refreshed)
    assertEquals(SaveTo.Sync, places().now.saveTo)
  }

  @Test
  fun anotherFolderIsPicked() = runTest {
    val places = places()
    assertEquals(false, places.saveTo(SaveTo.Folder))
    assertEquals(SaveTo.Sync, places.now.saveTo)
    places.keep("Comics").join()
    runCurrent()
    assertEquals(DownloadPlace(SaveTo.Folder, folder = "The Comics"), places.now)
    places.saveTo(SaveTo.Device)
    runCurrent()
    assertEquals(DownloadPlace(SaveTo.Device), places.now)
    assertEquals(true, places.saveTo(SaveTo.Folder))
    runCurrent()
    assertEquals<ChapterFolder>(folders.chapters("Comics"), places.roots().first())
    assertEquals(DownloadPlace(SaveTo.Folder, folder = "The Comics"), places().now)
  }

  @Test
  fun aFolderThatCannotBeKeptChangesNothing() = runTest {
    val places = places()
    places.keep("Locked").join()
    runCurrent()
    assertEquals(SaveTo.Sync, places.now.saveTo)
    assertEquals(listOf("Couldn't use the folder: It can't be kept"), said)
  }

  @Test
  fun changingItOffersToMove() = runTest {
    device.files[path(1)] = "1"
    device.files[path(2)] = "2"
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    val offer = assertNotNull(places.now.offer)
    assertEquals("Move 2 downloaded chapters to The Cloud?", offer.title)
    places.move().join()
    runCurrent()
    assertEquals(mapOf(path(1) to "1", path(2) to "2"), folders.all["Cloud"]!!.files.toMap())
    assertEquals(emptyMap(), device.files.toMap())
    assertEquals(listOf("Moved 2 chapters"), said)
    assertNull(places.now.offer)
    assertNull(places.now.moving)
    assertEquals(2, refreshed)
  }

  @Test
  fun nothingToMoveOffersNothing() = runTest {
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    assertNull(places.now.offer)
  }

  @Test
  fun theOfferCanBeTurnedDown() = runTest {
    device.files[path(1)] = "1"
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    places.stay()
    assertNull(places.now.offer)
    places.move().join()
    assertEquals(1, device.files.size)
  }

  @Test
  fun whatIsAlreadyThereStays() = runTest {
    device.files[path(1)] = "mine"
    device.files[path(2)] = "2"
    // The same chapter, in a folder the user renamed.
    folders.chapters("Cloud").files[path(1, "Renamed [21]")] = "theirs"
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    assertEquals("Move 1 downloaded chapter to The Cloud?", places.now.offer?.title)
    places.move().join()
    runCurrent()
    assertEquals(mapOf<String, String?>(path(1) to "mine"), device.files.toMap())
    val there = mapOf<String, String?>(path(1, "Renamed [21]") to "theirs", path(2) to "2")
    assertEquals(there, folders.chapters("Cloud").files.toMap())
    assertEquals(listOf("Moved 1 chapter"), said)
  }

  /** The system can call one folder in two ways. */
  @Test
  fun theSameFolderByAnotherNameLosesNothing() = runTest {
    folders.chapters("Cloud").files[path(1)] = "1"
    folders.all["Cloud again"] = folders.chapters("Cloud")
    settings.patch("device", JsonObject(mapOf("folder" to JsonPrimitive("Cloud"))))
    val places = places()
    places.syncFolder("Cloud again")
    runCurrent()
    assertNull(places.now.offer)
    places.move().join()
    assertEquals(mapOf<String, String?>(path(1) to "1"), folders.chapters("Cloud").files.toMap())
  }

  @Test
  fun oneThatFailsStaysWhereItWas() = runTest {
    device.files[path(1)] = null
    device.files[path(2)] = "2"
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    places.move().join()
    runCurrent()
    assertEquals(setOf(path(1)), device.files.keys.toSet())
    assertEquals(listOf("Moved 1 chapter, 1 failed"), said)
  }

  @Test
  fun aFolderIsLetGoOnceNobodyUsesIt() = runTest {
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    folders.chapters("Cloud").files[path(1)] = "1"
    // The offer to move needs it.
    places.syncFolder(null, before = "Cloud")
    runCurrent()
    assertNotNull(places.now.offer)
    assertEquals(emptyList(), folders.closed.toList())
    places.move().join()
    runCurrent()
    assertEquals(listOf<Pair<String, String?>>("Cloud" to null), folders.closed.toList())
    assertEquals(mapOf<String, String?>(path(1) to "1"), device.files.toMap())
  }

  @Test
  fun theDownloadsKeepAFolderTheSyncLeaves() = runTest {
    val places = places()
    places.syncFolder("Cloud")
    places.keep("Cloud").join()
    runCurrent()
    places.syncFolder(null, before = "Cloud")
    runCurrent()
    assertEquals(emptyList(), folders.closed.toList())
    places.saveTo(SaveTo.Device)
    runCurrent()
    // Still the one to go back to.
    assertEquals(emptyList(), folders.closed.toList())
    places.keep("Comics").join()
    runCurrent()
    assertEquals(listOf<Pair<String, String?>>("Cloud" to "Comics"), folders.closed.toList())
  }

  @Test
  fun aFolderNobodyUsedGoesAtOnce() = runTest {
    val places = places()
    places.saveTo(SaveTo.Device)
    places.syncFolder("Cloud")
    runCurrent()
    places.syncFolder("Other", before = "Cloud")
    assertEquals(listOf<Pair<String, String?>>("Cloud" to "Other"), folders.closed.toList())
  }

  @Test
  fun oneMoveAtATime() = runTest {
    device.files[path(1)] = "1"
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    val first = places.move()
    assertEquals("Moving downloads…", places.now.moving)
    // Back while it moves: the other way round could remove the only copy.
    places.syncFolder(null, before = "Cloud")
    assertEquals(emptyList(), folders.closed.toList())
    first.join()
    runCurrent()
    assertEquals(mapOf<String, String?>(path(1) to "1"), folders.all["Cloud"]!!.files.toMap())
    // They are where nobody looks now, so it asks again.
    assertEquals("Move 1 downloaded chapter to this device?", places.now.offer?.title)
    assertEquals(emptyList(), folders.closed.toList())
    places.move().join()
    runCurrent()
    assertEquals(mapOf<String, String?>(path(1) to "1"), device.files.toMap())
    assertNull(places.now.offer)
    assertEquals(listOf<Pair<String, String?>>("Cloud" to null), folders.closed.toList())
  }

  @Test
  fun aFolderThatCannotBeReadIsSaid() = runTest {
    device.files[path(1)] = "1"
    folders.chapters("Cloud").broken = true
    val places = places()
    places.syncFolder("Cloud")
    runCurrent()
    assertNull(places.now.offer)
    assertEquals(listOf("Couldn't look for downloads to move: The folder is gone"), said)
  }
}
