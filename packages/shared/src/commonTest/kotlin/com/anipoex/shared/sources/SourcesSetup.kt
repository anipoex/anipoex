package com.anipoex.shared.sources

import com.anipoex.shared.Settings
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.extensions.Engine
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.InstalledExtension
import com.anipoex.shared.extensions.Source
import com.anipoex.shared.tracking.Notes
import kotlin.random.Random
import kotlin.test.AfterTest
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.plus
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import okio.FileSystem
import okio.ForwardingFileSystem
import okio.IOException
import okio.Path
import okio.SYSTEM

internal fun detail(id: Int, vararg titles: String) =
  MangaDetail(
    id, titles.first(), null, null, null, null, null, null, null, null,
    titles.map { TitleRow(if (it == titles.first()) "Romaji" else "Also known as", it) }, emptyList(), null, null,
  )

internal fun chapters(vararg numbers: Int) =
  numbers.joinToString(prefix = """{"chapters":[""", postfix = "]}") {
    """{"url":"/c/$it","name":"Chapter $it","number":$it.0,"scanlator":null,"dateUpload":0,"memo":null}"""
  }

internal fun found(vararg titles: String, more: Boolean = false) =
  titles.joinToString(prefix = """{"mangas":[""", postfix = """],"hasNextPage":$more}""") {
    """{"url":"/m/$it","title":"$it","thumbnailUrl":null,"memo":"{\"k\":1}"}"""
  }

/** Sources with an engine that answers what each test says. */
abstract class SourcesSetup {
  internal val notes = Notes()
  internal val folder: Path = FileSystem.SYSTEM_TEMPORARY_DIRECTORY / "sources-${Random.nextLong()}"

  /** Only one, as in the app: two would write over each other. */
  internal val files by lazy { Files(folder, disk) }

  /** By a file's name, what happens just before it is in place. */
  internal val onWrite = mutableMapOf<String, () -> Unit>()
  private val disk =
    object : ForwardingFileSystem(FileSystem.SYSTEM) {
      override fun atomicMove(source: Path, target: Path) {
        onWrite.remove(target.name)?.invoke()
        super.atomicMove(source, target)
      }
    }
  internal val opened = MutableStateFlow<MangaDetail?>(null)
  internal val progress = MutableStateFlow(0)
  internal val installed = MutableStateFlow(listOf(extension("a"), extension("b")))
  internal val asked = mutableListOf<String>()
  internal val said = mutableListOf<String>()

  /** What was searched, as "a One" or "a One p2", and whose chapters were asked for. */
  internal val queries = mutableListOf<String>()
  internal val pages = mutableListOf<String>()

  /** By "search a" or "chapters a"; one that throws is the source's failure. */
  internal val answers = mutableMapOf<String, suspend () -> String>()

  internal fun extension(id: String, home: String? = "https://$id.example.org") =
    InstalledExtension("pkg.$id", "Source $id", "1", "k", null, listOf(Source(id, "Source $id", "en", home)))

  /** A file can still be on its way when a test ends. */
  @AfterTest
  fun clean() = runTest {
    until {
      try {
        FileSystem.SYSTEM.deleteRecursively(folder)
        true
      } catch (_: IOException) {
        false
      }
    }
  }

  internal val settings by lazy {
    SourceSettings(Settings(notes), installed, CoroutineScope(Dispatchers.Unconfined), "en")
  }
  internal var online = true
  internal lateinit var kept: SourceStore
  internal var now = 1L

  internal fun TestScope.open(searchTime: Duration = 1.minutes, chaptersTime: Duration = 1.minutes): EngineSources {
    val scope = backgroundScope + Job(backgroundScope.coroutineContext[Job])
    val engine =
      object : Engine {
        override fun call(method: String, args: String, reply: (String) -> Unit) {
          val sent = Json.parseToJsonElement(args).jsonObject
          val name = listOfNotNull(method, sent["sourceId"]?.jsonPrimitive?.content).joinToString(" ")
          scope.async {
            // Calls come from many threads, and this is only one.
            asked += name
            val page = sent["page"]?.jsonPrimitive?.content?.takeIf { it != "1" }?.let { " p$it" }.orEmpty()
            sent["query"]?.jsonPrimitive?.content?.let { queries += "${name.substringAfter(' ')} $it$page" }
            if (method == "chapters") pages += sent.getValue("mangaUrl").jsonPrimitive.content
            val answer = answers[name] ?: { answer(method) }
            reply(
              try {
                """{"result":${answer()}}"""
              } catch (failure: IllegalStateException) {
                """{"error":"${failure.message}"}"""
              }
            )
          }
        }
      }
    kept = SourceStore(notes, files, scope)
    val sources =
      EngineSources(
        Extensions(engine), installed, kept, files, settings.state, opened,
        { progress.value }, progress, scope, { online }, {}, "en", { now }, searchTime, chaptersTime, told,
      )
    scope.async { sources.problems.collect(said::add) }
    return sources
  }

  private fun answer(method: String) =
    when (method) {
      "search" -> found("One")
      "challengedHosts" -> "[]"
      else -> chapters(3, 2, 1)
    }

  internal open val told: ScanNews? = null

  internal suspend fun Sources.wait(what: (SourcesState) -> Boolean) = state.first(what)

  internal suspend fun Sources.shows(vararg numbers: Int) =
    wait { now -> !now.loading && !now.refreshing && now.chapters.map { it.number.toInt() } == numbers.toList() }

  /** For what no state says; files are written on real threads. It looks from the test's own, which fills the lists. */
  internal suspend fun until(done: () -> Boolean) {
    while (!done()) withContext(Dispatchers.Default) { delay(5) }
  }

  internal fun SourcesState.rail(source: String) =
    sources.find { it.source.id == source }?.rail ?: excluded.find { it.source.id == source }?.rail

  /** Time for what shouldn't happen to happen. */
  internal suspend fun settle() = withContext(Dispatchers.Default) { delay(60) }

  internal fun stored() = notes.read("source-matches")
}
