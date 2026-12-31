package com.anipoex.shared.sync

import com.anipoex.shared.downloads.address
import com.anipoex.shared.downloads.file
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFails
import kotlin.test.assertFailsWith
import kotlin.test.assertNull
import okio.FileNotFoundException
import okio.FileSystem
import okio.SYSTEM
import platform.Foundation.NSURL

/** Only on the Mac: Gradle leaves the simulator off, and there no file is coordinated. */
class BookmarkedFoldersTest {
  private val name = "anipoex-pins.aaaa.json"
  private val disk = FileSystem.SYSTEM
  private val base = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "bookmarks-${Random.nextLong()}"
  private val path = base / "Cloud"

  @BeforeTest fun start() = disk.createDirectories(path)

  @AfterTest fun clean() = disk.deleteRecursively(base, mustExist = false)

  private fun location() = BookmarkedFolders.location(NSURL.fileURLWithPath("$path"))

  @Test
  fun aBookmarkOpensTheSameFolder() {
    val location = location()
    assertEquals("Cloud", BookmarkedFolders.name(location))
    val folder = BookmarkedFolders.open(location)
    assertEquals(emptyList(), folder.list())
    folder.write(name, "ñ")
    folder.write(name, "2")
    assertEquals("2", BookmarkedFolders.open(location).read(name))
    assertEquals(listOf(name), folder.list().map { it.name })
    assertEquals(listOf(name), disk.list(path / "sync").map { it.name })
    folder.remove(name)
    folder.remove(name)
    assertNull(folder.read(name))
    assertEquals(emptyList(), folder.list())
  }

  @Test
  fun aFolderMovedIsStillFound() {
    val location = location()
    disk.atomicMove(path, base / "Moved")
    BookmarkedFolders.open(location).write(name, "1")
    assertEquals(listOf(name), disk.list(base / "Moved" / "sync").map { it.name })
  }

  @Test
  fun aFolderMovedInUseIsStillFound() {
    val folder = BookmarkedFolders.open(location())
    folder.write(name, "1")
    disk.atomicMove(path, base / "Moved")
    assertEquals(listOf(name), folder.list().map { it.name })
    assertEquals("1", folder.read(name))
  }

  @Test
  fun aFolderThatIsGoneFailsOnlyWhenUsed() {
    val location = location()
    disk.deleteRecursively(path)
    val folder = BookmarkedFolders.open(location)
    assertFails { folder.list() }
    assertFails { BookmarkedFolders.open("Cloud\nnot a bookmark").list() }
  }

  @Test
  fun aFileNotDownloadedYetIsListedByItsName() {
    disk.createDirectory(path / "sync")
    disk.write(path / "sync" / ".$name.icloud") {}
    assertEquals(listOf(name), BookmarkedFolders.open(location()).list().map { it.name })
  }

  private val chapter = "downloads/Title [21]/Source A [1234]/Chapter 1 [00000001].cbz"

  private fun packed(): String {
    val file = base / "packed ñ.cbz"
    disk.write(file) { writeUtf8("pages") }
    return file.address()
  }

  @Test
  fun chaptersGoIntoTheSameFolder() {
    val chapters = BookmarkedFolders.chapters(location())
    assertEquals(emptyList(), chapters.list())
    chapters.put(chapter, packed())
    chapters.put(chapter, packed())
    assertEquals(listOf(chapter to true), chapters.list().map { it.path to it.local })
    assertEquals("pages", disk.read(chapters.open(chapter).file()) { readUtf8() })
    disk.atomicMove(path, base / "Moved")
    assertEquals(listOf(chapter), chapters.list().map { it.path })
    chapters.remove(chapter)
    assertEquals(emptyList(), disk.list(base / "Moved" / "downloads"))
  }

  @Test
  fun aChapterOnlyInTheCloudIsListedAndDeleted() {
    val chapters = BookmarkedFolders.chapters(location())
    val folder = path / "downloads" / "Title [21]" / "Source A [1234]"
    disk.createDirectories(folder)
    disk.write(folder / ".Chapter 1 [00000001].cbz.icloud") {}
    assertEquals(listOf(chapter to false), chapters.list().map { it.path to it.local })
    chapters.remove(chapter)
    assertEquals(emptyList(), disk.list(path / "downloads"))
  }

  @Test
  fun aChapterThatIsGoneDoesNotWaitForTheCloud() {
    assertFailsWith<FileNotFoundException> { BookmarkedFolders.chapters(location()).open(chapter) }
  }
}
