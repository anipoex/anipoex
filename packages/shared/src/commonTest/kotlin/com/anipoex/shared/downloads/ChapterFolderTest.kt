package com.anipoex.shared.downloads

import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFails
import kotlin.test.assertTrue
import okio.FileSystem
import okio.ForwardingFileSystem
import okio.IOException
import okio.Path
import okio.SYSTEM

class ChapterFolderTest {
  private val disk = FileSystem.SYSTEM
  private val base = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "chapters ñ-${Random.nextLong()}"
  private val root = base / "Cloud"
  private val folder = PathChapters(root, disk)
  private val one = "downloads/Title [21]/Source A [1234]/Chapter 1 [00000001].cbz"
  private val two = "downloads/Title [21]/Source A [1234]/Chapter 2 [00000002].cbz"

  @BeforeTest fun start() = disk.createDirectories(root)

  @AfterTest fun clean() = disk.deleteRecursively(base, mustExist = false)

  private fun packed(text: String): String {
    val file = base / "packed 100%.cbz"
    disk.write(file) { writeUtf8(text) }
    return file.address()
  }

  private fun ChapterFolder.paths() = list().map { it.path }.sorted()

  private fun read(address: String) = disk.read(address.file()) { readUtf8() }

  @Test
  fun whatIsPutIsListedAndOpens() {
    assertEquals(emptyList(), folder.paths())
    folder.put(one, packed("1"))
    folder.put(two, packed("2"))
    assertEquals(listOf(one, two), folder.paths())
    assertEquals("1", read(folder.open(one)))
    folder.put(one, packed("again"))
    assertEquals("again", read(folder.open(one)))
  }

  @Test
  fun aNewChapterGoesIntoTheRenamedFolders() {
    folder.put(one, packed("1"))
    disk.atomicMove(root / "downloads" / "Title [21]", root / "downloads" / "Mine [21]")
    disk.atomicMove(root / "downloads" / "Mine [21]" / "Source A [1234]", root / "downloads" / "Mine [21]" / "S [1234]")
    folder.put(two, packed("2"))
    assertEquals(
      listOf("Chapter 1 [00000001].cbz", "Chapter 2 [00000002].cbz").map { "downloads/Mine [21]/S [1234]/$it" },
      folder.paths(),
    )
  }

  @Test
  fun theUsersOwnFilesAreNotOurs() {
    folder.put(one, packed("1"))
    val comics = root / "downloads" / "Comics"
    disk.createDirectories(comics / "deep" / "deeper")
    val beside = (root / one.toPathIn(root)).parent!!
    for (file in listOf(
      comics / "a.cbz",
      comics / "deep" / "b [00000001].cbz",
      root / "downloads" / "notes.txt",
      beside / "Vol [2].cbz",
      beside / "Chapter 1 [00000001].txt",
    ))
      disk.write(file) { writeUtf8("mine") }
    assertEquals(listOf(one), folder.paths())
    folder.remove(one)
    assertTrue(disk.exists(comics / "a.cbz") && disk.exists(beside / "Vol [2].cbz"))
  }

  @Test
  fun removingEmptiesTheFolders() {
    folder.put(one, packed("1"))
    folder.put(two, packed("2"))
    folder.remove(one)
    assertEquals(listOf(two), folder.paths())
    folder.remove(two)
    folder.remove(two)
    assertEquals(emptyList(), disk.list(root / "downloads"))
  }

  @Test
  fun aFailedCopyLeavesTheOldFile() {
    folder.put(one, packed("1"))
    val full =
      object : ForwardingFileSystem(disk) {
        override fun atomicMove(source: Path, target: Path) = throw IOException("No space")
      }
    assertFails { PathChapters(root, full).put(one, packed("2")) }
    assertFails { folder.put(one, (base / "gone.cbz").address()) }
    assertEquals("1", read(folder.open(one)))
    assertEquals(1, disk.list(root / one.toPathIn(root).parent!!).size)
  }

  @Test
  fun aFolderThatIsGoneIsNotAnEmptyOne() {
    disk.deleteRecursively(root)
    assertFails { folder.list() }
    assertFails { folder.put(one, packed("1")) }
  }

  private fun String.toPathIn(root: Path) = split("/").fold(root) { path, part -> path / part }
}
