package com.anipoex.shared.downloads

import com.anipoex.shared.Connection
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.Engine
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.sources.Files
import com.anipoex.shared.tracking.Notes
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okio.FileSystem
import okio.SYSTEM

/** Stages pages as names, and packs them as a text. */
internal class FakeArchive(private val scope: CoroutineScope) : Engine {
  val asked = mutableListOf<String>()
  val stages = mutableMapOf<String, MutableList<String>>()
  private val unpacked = mutableMapOf<String, String>()
  /** Not deleted yet. */
  val packed = mutableListOf<String>()
  var pages = 3
  /** Runs before each page, which fails when it throws. */
  var onPage: suspend (chapter: String, page: Int) -> Unit = { _, _ -> }
  var onPack: suspend () -> Unit = {}
  /** Pages being fetched, by source, and the most there were at once. */
  private val busy = mutableMapOf<String, Int>()
  var most = 0
  var together = 0

  private fun JsonObject.text(name: String) = getValue(name).jsonPrimitive.content

  override fun call(method: String, args: String, reply: (String) -> Unit) {
    val said = Json.parseToJsonElement(args).jsonObject
    scope.launch {
      reply(
        try {
          """{"result":${answer(method, said)}}"""
        } catch (failed: IllegalStateException) {
          """{"error":"${failed.message}"}"""
        },
      )
    }
  }

  private suspend fun answer(method: String, args: JsonObject): String =
    when (method) {
      "pages" -> {
        val chapter = args.text("chapterUrl")
        asked += "pages $chapter"
        (0 until pages).joinToString(prefix = "[", postfix = "]") {
          """{"index":$it,"url":"$chapter","imageUrl":"$it"}"""
        }
      }
      "stagePage" -> {
        val source = args.text("sourceId")
        val at = "${args.text("url")} ${args.text("name")}"
        asked += at
        busy[source] = (busy[source] ?: 0) + 1
        most = maxOf(most, busy.getValue(source))
        together = maxOf(together, busy.values.count { it > 0 })
        try {
          onPage(args.text("url"), args.text("index").toInt())
        } finally {
          busy[source] = busy.getValue(source) - 1
        }
        stages.getOrPut(args.text("stage")) { mutableListOf() } += args.text("name")
        "null"
      }
      "pack" -> {
        onPack()
        packed += args.text("stage")
        """{"uri":"${stages.remove(args.text("stage")).orEmpty().joinToString("+")}"}"""
      }
      "dropStage" -> {
        stages -= args.text("stage")
        packed -= args.text("stage")
        "null"
      }
      "unpacked" -> unpacked[args.text("key")] ?: "null"
      "unpack" -> {
        asked += "unpack ${args.text("uri")}"
        """[{"index":0,"uri":"file:/${args.text("uri")}"}]""".also { unpacked[args.text("key")] = it }
      }
      else -> error("Not expected: $method")
    }
}

class QueueTest {
  private val base = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "queue-${Random.nextLong()}"
  private val folder = FakeChapters()
  private val saved = Notes()
  private var online = true
  private lateinit var engine: FakeArchive
  private lateinit var connection: Connection

  @AfterTest fun clean() = FileSystem.SYSTEM.deleteRecursively(base, mustExist = false)

  private fun test(body: suspend TestScope.() -> Unit) = runTest(timeout = 20.seconds) {
    engine = FakeArchive(backgroundScope)
    connection = Connection(MutableStateFlow(false), { 0 }, backgroundScope) { online }
    body()
  }

  private fun TestScope.queue(scope: CoroutineScope = backgroundScope): DownloadQueue {
    val worker = StandardTestDispatcher(testScheduler)
    return DownloadQueue(
      Extensions(engine), Shelf({ listOf(folder) }, worker), Files(base, worker = worker), saved, scope,
      connection,
    )
  }

  private fun chapter(number: Int, source: String = "a", manga: Int = 21) =
    QueuedChapter(manga, "Title", source, "Source A", Chapter("/$source/$number", "Chapter $number", number.toDouble()))

  /** The numbers on disk. */
  private fun stored() = folder.files.keys.map { it.substringAfter("Chapter ").substringBefore(" ").toInt() }.sorted()

  private fun DownloadQueue.steps() = state.value.items.map { it.chapter.number.toInt() to it.step }

  /** Until nothing more can happen at this moment. Reading and writing files is real work. */
  private suspend fun TestScope.settle(until: () -> Boolean = { true }) {
    repeat(400) {
      runCurrent()
      if (it > 3 && until()) return
      withContext(Dispatchers.Default) { delay(5) }
    }
  }

  @Test
  fun aChapterMovesPastTheOneOfItsSourceBefore() = test {
    val queue = queue()
    queue.pauseAll()
    queue.add(listOf(chapter(1), chapter(1, "b"), chapter(2), chapter(3)))
    fun order() = queue.state.value.items.map { it.source to it.chapter.number.toInt() }
    queue.moveUp(chapter(3).key)
    assertEquals(listOf("a" to 1, "b" to 1, "a" to 3, "a" to 2), order())
    queue.moveUp(chapter(3).key)
    val first = listOf("a" to 3, "b" to 1, "a" to 1, "a" to 2)
    assertEquals(first, order())
    queue.moveUp(chapter(3).key)
    queue.moveUp(chapter(1, "b").key)
    queue.moveUp("gone")
    assertEquals(first, order())
  }

  @Test
  fun chaptersDownloadInTheirOrder() = test {
    val queue = queue()
    queue.add(listOf(chapter(1), chapter(2)))
    settle { queue.state.value.items.isEmpty() && stored().size == 2 }
    assertEquals(listOf(1, 2), stored())
    assertEquals(
      listOf("pages /a/1", "/a/1 001", "/a/1 002", "/a/1 003", "pages /a/2", "/a/2 001", "/a/2 002", "/a/2 003"),
      engine.asked,
    )
    assertEquals("001+002+003", folder.files.values.first())
    assertEquals(emptyMap(), engine.stages.toMap())
    assertEquals(emptyList(), engine.packed)
    assertEquals(emptyMap(), queue.progress.value)
  }

  @Test
  fun oneAtATimeInEachSource() = test {
    val hold = CompletableDeferred<Unit>()
    engine.onPage = { _, _ -> hold.await() }
    val queue = queue()
    queue.add(listOf(chapter(1), chapter(3, "b")))
    settle { engine.together == 2 }
    assertEquals(1, queue.add(listOf(chapter(2), chapter(2))))
    assertEquals(
      listOf(1 to DownloadStep.Running, 3 to DownloadStep.Running, 2 to DownloadStep.Queued),
      queue.steps(),
    )
    hold.complete(Unit)
    settle { stored().size == 3 }
    assertEquals(1, engine.most)
    assertEquals(2, engine.together)
  }

  @Test
  fun nothingIsDownloadedTwice() = test {
    folder.files[chapterPath(21, "Title", "a", "Source A", chapter(1).chapter)] = "old"
    val queue = queue()
    queue.add(listOf(chapter(1), chapter(2), chapter(2)))
    queue.add(listOf(chapter(2)))
    settle { queue.state.value.items.isEmpty() && stored().size == 2 }
    assertEquals(listOf("pages /a/2"), engine.asked.filter { it.startsWith("pages") })
    assertEquals("old", folder.files.values.first())
  }

  @Test
  fun aPausedChapterGoesOnFromItsPage() = test {
    lateinit var queue: DownloadQueue
    val key = chapter(1).key
    engine.onPage = { url, page -> if (url == "/a/1" && page == 1) queue.pause(key) }
    queue = queue()
    queue.add(listOf(chapter(1), chapter(2)))
    settle { stored() == listOf(2) }
    assertEquals(listOf(1 to DownloadStep.Paused), queue.steps())
    assertTrue("/a/1 003" !in engine.asked)
    assertEquals(1 / 3.0, queue.state.value.items.single().done)
    queue.resume(key)
    settle { stored().size == 2 }
    assertEquals(listOf("/a/1 001", "/a/1 002", "/a/1 003"), engine.asked.filter { it.startsWith("/a/1") })
    assertTrue("001+002+003" in folder.files.values)
  }

  @Test
  fun anotherPageCountStartsOver() = test {
    lateinit var queue: DownloadQueue
    engine.onPage = { _, page -> if (page == 2 && engine.pages == 4) queue.pause(chapter(1).key) }
    engine.pages = 4
    queue = queue()
    queue.add(listOf(chapter(1)))
    settle { engine.stages.values.singleOrNull()?.size == 3 }
    engine.pages = 2
    queue.resume(chapter(1).key)
    settle { stored().size == 1 }
    assertEquals("001+002", folder.files.values.single())
  }

  @Test
  fun aFailedPageIsAskedForOnceMore() = test {
    var failures = 1
    engine.onPage = { _, page -> if (page == 1 && failures-- > 0) error("Expired") }
    val queue = queue()
    queue.add(listOf(chapter(1)))
    settle { stored().size == 1 }
    assertEquals(listOf("pages /a/1", "/a/1 001", "/a/1 002", "pages /a/1", "/a/1 002", "/a/1 003"), engine.asked)
  }

  @Test
  fun aChapterThatKeepsFailingSaysWhy() = test {
    var broken = true
    engine.onPage = { url, page -> if (broken && url == "/a/1" && page == 1) error("Gone") }
    val queue = queue()
    queue.add(listOf(chapter(1), chapter(2)))
    settle { stored() == listOf(2) }
    val failed = queue.state.value.items.single()
    assertEquals(DownloadStep.Failed to "Page 2 of 3: Gone", failed.step to failed.problem)
    broken = false
    assertEquals(1, queue.add(listOf(chapter(1), chapter(2))))
    settle { stored().size == 2 }
    assertEquals(emptyList(), queue.state.value.items)
  }

  @Test
  fun aPageThatIsNoLongerListedFails() = test {
    engine.onPage = { _, page ->
      if (page == 2) {
        engine.pages = 2
        error("Gone")
      }
    }
    val queue = queue()
    queue.add(listOf(chapter(1)))
    settle { queue.steps() == listOf(1 to DownloadStep.Failed) }
    assertEquals("Gone", queue.state.value.items.single().problem)
  }

  @Test
  fun withNothingLeftItDoesNotWait() = test {
    online = false
    engine.onPage = { _, _ -> error("No connection") }
    val queue = queue()
    queue.add(listOf(chapter(1)))
    settle { queue.state.value.offline }
    queue.cancel(setOf(chapter(1).key))
    advanceTimeBy(20.seconds)
    settle()
    assertEquals(QueueState(), queue.state.value)
  }

  @Test
  fun aSourceWithoutPagesFails() = test {
    engine.pages = 0
    val queue = queue()
    queue.add(listOf(chapter(1)))
    settle { queue.steps() == listOf(1 to DownloadStep.Failed) }
    assertEquals("The source has no pages for this chapter.", queue.state.value.items.single().problem)
  }

  @Test
  fun offlineItWaitsAndGoesOn() = test {
    engine.onPage = { _, page -> if (page == 1 && !online) error("No connection") }
    online = false
    val queue = queue()
    queue.add(listOf(chapter(1), chapter(2)))
    settle { queue.state.value.offline }
    assertEquals(listOf(1 to DownloadStep.Queued, 2 to DownloadStep.Queued), queue.steps())
    advanceTimeBy(60.seconds)
    settle()
    assertEquals(emptyList(), stored())
    online = true
    advanceTimeBy(60.seconds)
    settle { stored().size == 2 }
    assertEquals(listOf(1, 2), stored())
    assertEquals(1, engine.asked.count { it == "/a/1 001" })
    assertEquals(QueueState(done = 2), queue.state.value)
  }

  @Test
  fun backOnlineTheyGoOnAtOnce() = test {
    engine.onPage = { _, _ -> if (!online) error("No connection") }
    online = false
    val queue = queue()
    queue.add(listOf(chapter(1)))
    settle { queue.state.value.offline }
    advanceTimeBy(10.seconds)
    settle()
    online = true
    // Whoever looks at it, all know.
    connection.check()
    settle { stored().size == 1 }
    assertEquals(listOf(1), stored())
  }

  @Test
  fun letGoItComesBackWhereItWas() = test {
    lateinit var queue: DownloadQueue
    engine.onPage = { _, page -> if (page == 1 && !queue.state.value.suspended) queue.suspend() }
    queue = queue()
    queue.add(listOf(chapter(1), chapter(2)))
    settle { queue.state.value.suspended }
    settle()
    assertEquals(listOf(1 to DownloadStep.Queued, 2 to DownloadStep.Queued), queue.steps())
    assertEquals(false, queue.state.value.paused)
    assertNull(saved.read("downloads-paused"))
    engine.onPage = { _, _ -> }
    queue.unsuspend()
    settle { stored().size == 2 }
    assertEquals(1, engine.asked.count { it == "/a/1 001" })
    assertEquals(2, queue.state.value.done)
  }

  @Test
  fun aPauseByTheUserOutlastsBeingLetGo() = test {
    val queue = queue()
    queue.pauseAll()
    queue.add(listOf(chapter(1)))
    queue.suspend()
    queue.unsuspend()
    settle()
    assertEquals(listOf(1 to DownloadStep.Queued), queue.steps())
    assertTrue(queue.state.value.paused)
  }

  @Test
  fun aCancelledOneIsNotDone() = test {
    val queue = queue()
    queue.pauseAll()
    queue.add(listOf(chapter(1)))
    queue.cancel(setOf(chapter(1).key))
    assertEquals(0, queue.state.value.done)
  }

  @Test
  fun aFolderThatRefusesIsNoLackOfConnection() = test {
    online = false
    val queue = queue()
    engine.onPack = { folder.broken = true }
    queue.add(listOf(chapter(1)))
    settle { queue.steps() == listOf(1 to DownloadStep.Failed) }
    assertEquals("The folder is gone", queue.state.value.items.single().problem)
    assertEquals(false, queue.state.value.offline)
    settle()
    assertEquals(emptyList(), engine.packed)
  }

  @Test
  fun aCancelledOneLeavesNothing() = test {
    lateinit var queue: DownloadQueue
    engine.onPage = { _, page -> if (page == 1) queue.cancel(setOf(chapter(1).key)) }
    queue = queue()
    queue.add(listOf(chapter(1)))
    settle { engine.asked.size == 3 }
    settle()
    assertEquals(emptyList(), queue.state.value.items)
    assertEquals(emptyMap(), engine.stages.toMap())
    assertEquals(emptyList(), stored())
  }

  @Test
  fun aCancelledOneLeavesNothingWhileItIsPacked() = test {
    lateinit var queue: DownloadQueue
    engine.onPack = { queue.cancel(setOf(chapter(1).key)) }
    queue = queue()
    queue.add(listOf(chapter(1), chapter(2)))
    settle { stored() == listOf(2) }
    assertEquals(1, folder.puts)
  }

  @Test
  fun aCancelledOneLeavesNothingWhileItIsCopied() = test {
    val queue = queue()
    folder.onPut = { if (folder.puts == 1) queue.cancel(setOf(chapter(1).key)) }
    queue.add(listOf(chapter(1), chapter(2)))
    settle { stored() == listOf(2) }
    assertEquals(2 to listOf(2), folder.puts to stored())
  }

  @Test
  fun aPageThatFailsAfterThePauseSaysNothing() = test {
    lateinit var queue: DownloadQueue
    engine.onPage = { _, page ->
      if (page == 1) {
        queue.pause(chapter(1).key)
        error("Closed")
      }
    }
    queue = queue()
    queue.add(listOf(chapter(1)))
    settle { queue.steps() == listOf(1 to DownloadStep.Paused) }
    settle()
    assertEquals(listOf("pages /a/1", "/a/1 001", "/a/1 002"), engine.asked)
    assertNull(queue.state.value.items.single().problem)
  }

  @Test
  fun aPausedOneThatIsCancelledDropsItsPages() = test {
    lateinit var queue: DownloadQueue
    engine.onPage = { _, page -> if (page == 1) queue.pause(chapter(1).key) }
    queue = queue()
    queue.add(listOf(chapter(1)))
    settle { engine.stages.values.singleOrNull()?.size == 2 }
    queue.cancel(setOf(chapter(1).key))
    settle { engine.stages.isEmpty() }
    assertEquals(emptyMap(), engine.stages.toMap())
  }

  @Test
  fun aPauseWhilePackingStillKeepsTheChapter() = test {
    lateinit var queue: DownloadQueue
    engine.onPack = { queue.pauseAll() }
    queue = queue()
    queue.add(listOf(chapter(1), chapter(2)))
    settle { stored().size == 1 }
    assertEquals(listOf(2 to DownloadStep.Queued), queue.steps())
  }

  @Test
  fun theUsersPauseSurvivesARestart() = test {
    val first = Job()
    lateinit var queue: DownloadQueue
    engine.onPage = { _, page -> if (page == 1 && !queue.state.value.paused && stored().isEmpty()) queue.pauseAll() }
    queue = queue(CoroutineScope(backgroundScope.coroutineContext + first))
    queue.add(listOf(chapter(1), chapter(2)))
    settle { queue.state.value.paused }
    assertEquals(listOf(1 to DownloadStep.Queued, 2 to DownloadStep.Queued), queue.steps())
    settle { FileSystem.SYSTEM.exists(base / "download-queue.json") }
    first.cancel()
    engine.onPage = { _, _ -> }
    // The app ended after the copy and before the queue was written.
    folder.files[chapterPath(21, "Title", "a", "Source A", chapter(2).chapter)] = "old"
    queue = queue()
    settle { queue.state.value.items.size == 2 }
    assertTrue(queue.state.value.paused)
    assertEquals(emptyMap(), engine.stages.toMap())
    engine.asked.clear()
    queue.resumeAll()
    settle { stored().size == 2 && queue.state.value.items.isEmpty() }
    assertEquals(listOf("pages /a/1", "/a/1 001", "/a/1 002", "/a/1 003"), engine.asked)
  }

  @Test
  fun oneCutByTheEndOfTheAppStartsOver() = test {
    val first = Job()
    val hold = CompletableDeferred<Unit>()
    engine.onPage = { _, page -> if (page == 1) hold.await() }
    val before = queue(CoroutineScope(backgroundScope.coroutineContext + first))
    before.add(listOf(chapter(1)))
    settle { engine.asked.size == 3 && FileSystem.SYSTEM.exists(base / "download-queue.json") }
    settle()
    first.cancel()
    engine.onPage = { _, _ -> }
    engine.stages.values.single() += "old"
    queue()
    settle { stored().size == 1 }
    assertEquals("001+002+003", folder.files.values.single())
  }

  @Test
  fun retryFailedLeavesThePausedOnes() = test {
    lateinit var queue: DownloadQueue
    var broken = true
    engine.onPage = { url, _ -> if (url == "/b/2") queue.pause(chapter(2, "b").key) else if (broken) error("Gone") }
    queue = queue()
    queue.add(listOf(chapter(1), chapter(2, "b")))
    settle { queue.steps() == listOf(1 to DownloadStep.Failed, 2 to DownloadStep.Paused) }
    broken = false
    queue.retryFailed()
    settle { stored() == listOf(1) }
    assertEquals(listOf(2 to DownloadStep.Paused), queue.steps())
    assertNull(queue.progress.value[chapter(1).key])
  }
}
