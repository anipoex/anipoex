package com.anipoex.shared.sync

import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.BeforeTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import okio.FileNotFoundException
import okio.FileSystem
import okio.ForwardingFileSystem
import okio.IOException
import okio.Path
import okio.SYSTEM

/** In memory, with the troubles of a real one. */
internal class FakeFolder : SharedFolder {
  val files = mutableMapOf<String, String>()
  val versions = mutableMapOf<String, String?>()
  val asked = mutableListOf<String>()
  /** How many of the next calls fail. */
  var failures = 0
  var readOnly = false

  /** Another device's, or another app's. */
  fun put(name: String, text: String) {
    files[name] = text
    versions[name] = "${versions[name].orEmpty()}."
  }

  private fun ask(what: String) {
    asked += what
    if (failures > 0) throw IllegalStateException("No").also { failures-- }
  }

  override fun list(): List<FolderFile> {
    ask("list")
    return files.keys.map { FolderFile(it, versions[it]) }
  }

  override fun read(name: String): String? {
    ask("read $name")
    return files[name]
  }

  override fun write(name: String, text: String) {
    ask("write $name")
    check(!readOnly)
    put(name, text)
  }

  override fun remove(name: String) {
    ask("remove $name")
    files -= name
  }
}

class FolderTargetTest {
  private val a = "anipoex-pins.aaaa.json"
  private val b = "anipoex-pins.bbbb.json"
  private val folder = FakeFolder()
  private val path = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "folder-${Random.nextLong()}"

  private fun TestScope.target(folder: SharedFolder = this@FolderTargetTest.folder) =
    FolderTarget(folder, StandardTestDispatcher(testScheduler))

  private suspend fun FolderTarget.all() = list().associateWith { read(it) }

  @BeforeTest fun start() = FileSystem.SYSTEM.createDirectory(path)

  @AfterTest fun clean() = FileSystem.SYSTEM.deleteRecursively(path, mustExist = false)

  @Test
  fun onlyWhatChangedIsReadAgain() = runTest {
    folder.put(a, "1")
    folder.put(b, "1")
    val target = target()
    target.all()
    folder.put(b, "2")
    folder.asked.clear()
    assertEquals(mapOf(a to "1", b to "2"), target.all())
    assertEquals(listOf("list", "read $b"), folder.asked)
  }

  @Test
  fun aFileWithoutAVersionIsReadEveryTime() = runTest {
    folder.put(a, "1")
    folder.versions[a] = null
    val target = target()
    target.all()
    folder.files[a] = "2"
    assertEquals("2", target.all()[a])
  }

  @Test
  fun aConflictCopyIsNotRead() = runTest {
    for (name in listOf(a, "anipoex-pins.aaaa-Laptop.json", "anipoex-pins.aaaa (1).json", ".$a.tmp", "notes.txt"))
      folder.put(name, "1")
    assertEquals(listOf(a), target().list())
  }

  @Test
  fun aFileStillDownloadingIsTriedAgain() = runTest {
    folder.put(a, "1")
    val target = target()
    target.list()
    folder.failures = 2
    assertEquals("1", target.read(a))
    folder.put(a, "2")
    target.list()
    folder.failures = 3
    val problem = assertFailsWith<SyncProblem> { target.read(a) }
    assertEquals("A file in the folder is still downloading. It tries again later.", problem.message)
  }

  @Test
  fun aFolderThatFailsSaysWhatToDo() = runTest {
    folder.failures = 2
    val target = target()
    assertEquals("The folder can't be opened. Choose it again.", assertFailsWith<SyncProblem> { target.list() }.message)
    val problem = assertFailsWith<SyncProblem> { target.write(mapOf(a to "1")) }
    assertEquals("The folder can't be written to", problem.message)
  }

  @Test
  fun onlyOtherDevicesFilesAreNews() = runTest {
    folder.put(a, "1")
    folder.put(b, "1")
    val target = target()
    target.list()
    assertFalse(target.hasNews("aaaa"))
    folder.put(a, "2")
    assertFalse(target.hasNews("aaaa"))
    folder.put(b, "2")
    assertTrue(target.hasNews("aaaa"))
    target.list()
    folder.remove(b)
    assertTrue(target.hasNews("aaaa"))
  }

  @Test
  fun aFolderOnDiskKeepsItsFilesInTheirOwnSubfolder() = runTest {
    val target = target(PathFolder(path, FileSystem.SYSTEM))
    assertEquals(emptyList(), target.list())
    target.write(mapOf(a to "ñ", b to "1"))
    target.write(mapOf(a to "2"))
    assertEquals(mapOf(a to "2", b to "1"), target.all())
    assertEquals(listOf(a, b), FileSystem.SYSTEM.list(path / "sync").map { it.name }.sorted())
    target.remove(listOf(a, a))
    assertEquals(listOf(b), target.list())
    assertNull(target.read(a))
  }

  @Test
  fun aFolderThatIsGoneIsNotAnEmptyOne() = runTest {
    val target = target(PathFolder(path / "gone", FileSystem.SYSTEM))
    assertFailsWith<SyncProblem> { target.list() }
    assertFailsWith<SyncProblem> { target.write(mapOf(a to "1")) }
    assertEquals(false, FileSystem.SYSTEM.exists(path / "gone"))
  }

  /** As Windows says of a file another app holds. */
  @Test
  fun aFileThatCantBeOpenedIsNotAGoneOne() = runTest {
    val held =
      object : ForwardingFileSystem(FileSystem.SYSTEM) {
        override fun source(file: Path) = throw FileNotFoundException("In use")
      }
    target(PathFolder(path, FileSystem.SYSTEM)).write(mapOf(a to "1"))
    assertFailsWith<SyncProblem> { target(PathFolder(path, held)).read(a) }
    assertNull(target(PathFolder(path, held)).read(b))
  }

  @Test
  fun aSubfolderThatCantBeOpenedIsNotAnEmptyOne() = runTest {
    val held =
      object : ForwardingFileSystem(FileSystem.SYSTEM) {
        override fun list(dir: Path) = if (dir.name == "sync") throw IOException("Denied") else super.list(dir)

        override fun listOrNull(dir: Path) = if (dir.name == "sync") null else super.listOrNull(dir)
      }
    target(PathFolder(path, FileSystem.SYSTEM)).write(mapOf(a to "1"))
    assertFailsWith<SyncProblem> { target(PathFolder(path, held)).list() }
  }

  @Test
  fun aStopHalfwayLeavesTheLastFile() = runTest {
    val full =
      object : ForwardingFileSystem(FileSystem.SYSTEM) {
        override fun atomicMove(source: Path, target: Path) = throw IOException("Full")
      }
    target(PathFolder(path, FileSystem.SYSTEM)).write(mapOf(a to "1"))
    assertFailsWith<SyncProblem> { target(PathFolder(path, full)).write(mapOf(a to "2")) }
    assertEquals(mapOf(a to "1"), target(PathFolder(path, FileSystem.SYSTEM)).all())
    assertEquals(1, FileSystem.SYSTEM.list(path / "sync").size)
  }
}
