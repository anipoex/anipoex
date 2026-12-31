package com.anipoex.shared.sync

import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFails
import kotlin.test.assertNull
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
}
