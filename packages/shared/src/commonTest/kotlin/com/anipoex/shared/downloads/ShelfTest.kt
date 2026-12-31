package com.anipoex.shared.downloads

import com.anipoex.shared.extensions.Chapter
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFails
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest

/** In memory: what each path holds, null for one still in the cloud. */
internal class FakeChapters : ChapterFolder {
  val files = mutableMapOf<String, String?>()
  var broken = false
  /** Paths that can't be removed. */
  val stuck = mutableSetOf<String>()
  /** Runs when a file is put, which is counted. */
  var onPut: () -> Unit = {}
  var puts = 0

  private fun ask() = check(!broken) { "The folder is gone" }

  override fun list(): List<StoredFile> {
    ask()
    return files.map { (path, text) -> StoredFile(path, text != null) }
  }

  override fun put(path: String, from: String): String {
    ask()
    puts++
    onPut()
    files[path] = from
    return path
  }

  override fun open(path: String): String {
    ask()
    return files.getValue(path) ?: throw InTheCloud()
  }

  override fun remove(path: String) {
    ask()
    check(path !in stuck) { "Can't delete it" }
    files -= path
  }
}

class ShelfTest {
  private val cloud = FakeChapters()
  private val device = FakeChapters()
  private var roots = listOf<ChapterFolder>(cloud, device)
  private val chapter = Chapter("/c/1", "Chapter 1", 1.0)
  private val hash = chapterHash(chapter.url)
  private val dir = "downloads/Title [21]/Source A [1234]"
  private val path = "$dir/Chapter 1 [$hash].cbz"

  private fun TestScope.shelf(worker: CoroutineDispatcher = StandardTestDispatcher(testScheduler)) = Shelf({ roots }, worker)

  private fun Shelf.local(manga: String = "21") =
    state.value["$manga/1234"].orEmpty().mapValues { (_, stored) -> stored.local }

  @Test
  fun aStoredChapterIsThere() = runTest {
    val shelf = shelf()
    shelf.put(21, "Title", "1234", "Source A", chapter, "packed")
    shelf.put(21, "Title", "1234", "Source A", chapter, "packed")
    assertEquals(mapOf(path to "packed"), cloud.files.toMap())
    assertEquals(1, shelf.state.value.getValue("21/1234").getValue(hash).files.size)
    assertEquals(mapOf(hash to true), shelf.local())
    assertEquals("packed", shelf.open(21, "1234", chapter.url))
    assertNull(shelf.open(21, "1234", "/c/2"))
    assertNull(shelf.open(22, "1234", chapter.url))
  }

  @Test
  fun itIsFoundByItsIds() = runTest {
    cloud.files["downloads/Renamed [21]/Mine [1234]/x [$hash].cbz"] = "a"
    cloud.files["downloads/Other [local_ab]/Mine [1234]/x [$hash].cbz"] = "b"
    val shelf = shelf()
    shelf.refresh()
    assertEquals("a", shelf.open(21, "1234", chapter.url))
    assertEquals(setOf("21/1234", "local_ab/1234"), shelf.state.value.keys)
  }

  @Test
  fun theDevicesOwnIsTheSecondPlace() = runTest {
    cloud.files[path] = null
    device.files[path] = "here"
    val shelf = shelf()
    shelf.refresh()
    assertEquals(mapOf(hash to true), shelf.local())
    assertEquals("here", shelf.open(21, "1234", chapter.url))
    device.files -= path
    shelf.refresh()
    assertEquals(mapOf(hash to false), shelf.local())
    device.files[path] = null
    shelf.refresh()
    device.broken = true
    assertFailsWith<InTheCloud> { shelf.open(21, "1234", chapter.url) }
  }

  @Test
  fun conflictCopiesAreOneChapter() = runTest {
    cloud.files[path] = "1"
    cloud.files["$dir/Chapter 1 [$hash] (1).cbz"] = "2"
    device.files[path] = "3"
    val shelf = shelf()
    shelf.refresh()
    assertEquals(mapOf(hash to true), shelf.local())
    shelf.remove("21/1234", setOf(hash))
    assertEquals(emptyMap(), cloud.files.toMap() + device.files)
    assertEquals(emptyMap(), shelf.state.value)
  }

  @Test
  fun whatCouldNotBeRemovedShowsAgain() = runTest {
    cloud.files[path] = "1"
    val shelf = shelf()
    shelf.refresh()
    cloud.stuck += path
    assertFails { shelf.remove("21/1234", setOf(hash)) }
    assertEquals(mapOf(hash to true), shelf.local())
  }

  @Test
  fun aFolderThatCannotBeListedKeepsWhatItShowed() = runTest {
    cloud.files[path] = "1"
    val shelf = shelf()
    shelf.refresh()
    cloud.broken = true
    device.files["$dir/Chapter 2 [00000002].cbz"] = "2"
    shelf.refresh()
    assertEquals(mapOf(hash to true, "00000002" to true), shelf.local())
  }

  @Test
  fun anotherRootShowsItsOwn() = runTest {
    cloud.files[path] = "1"
    val shelf = shelf()
    shelf.refresh()
    roots = listOf(device)
    shelf.refresh()
    assertEquals(emptyMap(), shelf.state.value)
  }
}
