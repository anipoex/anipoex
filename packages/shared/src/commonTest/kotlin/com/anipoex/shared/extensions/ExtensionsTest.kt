package com.anipoex.shared.extensions

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFailsWith
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout

private const val CHAPTERS = """{"result":{"chapters":[{"url":"/1","name":"One","number":1.0,"memo":"{\"a\":1}"}]}}"""
private const val PAGES =
  """{"result":[{"index":0,"url":"","imageUrl":"a","headers":{}},{"index":1,"url":"","imageUrl":"b","headers":{}}]}"""

class ExtensionsTest {
  private val source = Source("7", "Test", "en")
  private val asked = mutableListOf<String>()

  private fun engine(answer: (method: String, args: String) -> String) = Extensions(object : Engine {
    override fun call(method: String, args: String, reply: (String) -> Unit) {
      asked += "$method $args"
      reply(answer(method, args))
    }
  })

  @Test
  fun aChaptersMemoGoesBackAsItCame() = runBlocking {
    val extensions = engine { method, _ -> if (method == "chapters") CHAPTERS else PAGES }
    val chapter = extensions.chapters(source, SourceManga("/m", "M")).single()
    assertEquals(2, extensions.open(source.id, chapter.url, chapter.memo).size)
    assertEquals("""pages {"sourceId":"7","chapterUrl":"/1","memo":"{\"a\":1}"}""", asked.last())
  }

  @Test
  fun theExtensionsOwnMessageIsTheError() = runBlocking {
    val extensions = engine { _, _ -> """{"error":"Login first"}""" }
    assertEquals("Login first", assertFailsWith<IllegalStateException> { extensions.sources() }.message)
  }

  @Test
  fun installingSendsTheAddressAndTheKey() = runBlocking {
    engine { _, _ -> """{"result":{"pkg":"p","name":"P","version":"1.6.1","signingKey":"abc"}}""" }
      .install("https://example.com/a.apk", "abc")
    assertEquals("""install {"apkUrl":"https://example.com/a.apk","signingKey":"abc"}""", asked.single())
  }

  @Test
  fun closingAChapterStopsFetching() = runBlocking {
    val started = CompletableDeferred<Unit>()
    val stopped = CompletableDeferred<Unit>()
    val chapter = OpenChapter(
      listOf(
        { "file:0" },
        {
          started.complete(Unit)
          try {
            awaitCancellation()
          } finally {
            stopped.complete(Unit)
          }
        },
      ),
    )
    chapter.image(0)
    withTimeout(5_000) {
      started.await()
      chapter.close()
      stopped.await()
    }
  }

  @Test
  fun aPageBringsTheNextOnesOnceAndAFailedOneIsTriedAgain() = runBlocking {
    val calls = IntArray(9)
    val chapter = OpenChapter(List(9) { page ->
      {
        calls[page]++
        check(page != 0 || calls[page] > 1) { "Offline" }
        "file:$page"
      }
    })
    assertFailsWith<IllegalStateException> { chapter.image(0) }
    assertEquals("file:0", chapter.image(0))
    (1..5).forEach { assertEquals("file:$it", chapter.image(it)) }
    assertEquals(2, calls[0])
    assertTrue(calls.drop(1).all { it <= 1 }, calls.joinToString())
  }
}
