package com.anipoex.shared.anilist

import com.anipoex.shared.detail.page
import com.anipoex.shared.library.entry
import com.anipoex.shared.library.group
import com.anipoex.shared.library.library
import com.apollographql.apollo.api.http.HttpResponse
import com.apollographql.cache.normalized.api.ReadOnlyNormalizedCache
import com.apollographql.cache.normalized.apolloStore
import java.io.File
import kotlin.io.path.createTempDirectory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive

class CacheFileTest {
  private val folder: File = createTempDirectory("anilist").toFile()

  /** A run of the app: Apollo lets one client at a time open a file. */
  private suspend fun run(answer: () -> HttpResponse, block: suspend AniList.() -> Unit) =
    run(FakeAniList { answer() }, block)

  private suspend fun run(engine: FakeAniList, block: suspend AniList.() -> Unit) {
    val aniList = AniList(cacheFile(folder.path), engine)
    aniList.block()
    aniList.client.apolloStore.accessCache { first ->
      generateSequence<ReadOnlyNormalizedCache>(first) { it.nextCache }.toList().forEach { it.close() }
    }
  }

  @Test
  fun aLargeLibrarySurvivesARestart() = runBlocking {
    val answer = library(group("Reading", false, *Array(2_000) { entry(it + 1) }))
    run({ answer }) { library("abc", 7) }
    run({ offline() }) {
      assertEquals(2_000, knownLibrary(7)?.entries?.size)
      forget()
      assertNull(knownLibrary(7))
    }
    folder.deleteRecursively()
    Unit
  }

  /** Home asks for all its sections at once. */
  @Test
  fun answersThatArriveTogetherAreAllKept() = runBlocking {
    val engine = FakeAniList { error(it) }
    engine.instead = { _, asked -> page(asked.getValue("id").jsonPrimitive.int) }
    run(engine) {
      withContext(Dispatchers.IO) { (1..60).map { async { prequels("abc", it) } }.awaitAll() }
      assertEquals(emptyList(), (1..60).filter { knownPrequels(it) == null })
    }
    folder.deleteRecursively()
    Unit
  }
}
