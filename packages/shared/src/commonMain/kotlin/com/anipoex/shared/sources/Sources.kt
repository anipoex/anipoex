package com.anipoex.shared.sources

import com.anipoex.shared.Saved
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.InstalledExtension
import com.anipoex.shared.extensions.SourceManga
import com.anipoex.shared.extensions.deviceLanguage
import kotlin.time.Clock
import kotlin.time.Duration
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement

// The Expo app's name and shape, which it syncs.
private const val MATCHES = "source-matches"

/** What the button under a [Notice] does: open the sources, or `refresh`. */
enum class Remedy(val label: String) {
  Choose("Choose a source"),
  Another("Choose another source"),
  Retry("Try again"),
}

/** Said where the chapters would be. */
data class Notice(val title: String, val description: String, val remedy: Remedy?)

data class SourceRow(
  val source: SourceItem,
  val status: SourceStatus,
  val chosen: Boolean,
  /** What the last read said when it failed. */
  val error: String?,
  /** It has a page to open. */
  val website: Boolean,
) {
  val language
    get() = source.lang.uppercase()

  /** The whole row in words. */
  val spoken
    get() = "${source.baseName}, $language, ${status.spoken}"
}

data class SourcesState(
  /** The best to read from first. */
  val sources: List<SourceRow> = emptyList(),
  val chosen: SourceItem? = null,
  /** In the source's order. */
  val chapters: List<ChapterRow> = emptyList(),
  /** The last chapter read. */
  val progress: Int = 0,
  /** Nothing to show yet, and an answer on its way. */
  val loading: Boolean = false,
  /** Asked again, with the last answer on screen. */
  val refreshing: Boolean = false,
  val notice: Notice? = null,
  val switches: List<SourceSwitch> = emptyList(),
) {
  /** Chapters only another source has; 0 when none. */
  val ahead: Int
    get() = switches.maxOfOrNull { it.ahead } ?: 0

  /** What the menu that changes the source is called. */
  val switchLabel: String
    get() = "Switch source" + if (ahead == 0) "" else ", another source has $ahead more chapter${if (ahead == 1) "" else "s"}"

  /** Under the sources' title. */
  val reading: String
    get() = (chosen?.let { "Reading on ${it.baseName}" } ?: if (progress > 0) "Read" else "Not started") +
      if (progress > 0) " · c.$progress" else ""

  /** [total] is how many AniList says there are; empty when nobody knows. */
  fun counted(total: Int?): String =
    when (val count = total ?: chapters.size) {
      0 -> ""
      1 -> "1 chapter"
      else -> "$count chapters"
    }

  fun find(name: String): List<SourceRow> = sources.filter { it.source.name.contains(name.trim(), ignoreCase = true) }
}

/** The source and chapters of the manga whose page is open. Call it from the main thread. */
interface Sources {
  val state: StateFlow<SourcesState>

  /** What went wrong, to say once. */
  val problems: Flow<String>

  /** Kept at once, before the source is searched. */
  fun choose(source: String)

  /** [choose] without its list on screen: says it in [switched]. */
  fun switchTo(source: String)

  /** The source changed to, to say with a way to [undo]. */
  val switched: Flow<String>

  /** Back to what was chosen before the last [switchTo]. */
  fun undo()

  fun deselect()

  fun refresh(): Job

  /** For when the sources are about to show: it can start the engine. */
  fun loadIcons()

  /** The manga's page in the source, else its home; else [problems] says so. */
  suspend fun website(source: String): String?
}

/** The chapters on screen; [page] says whose they are. */
private data class Listed(
  val page: Page? = null,
  val rows: List<ChapterRow> = emptyList(),
  val loading: Boolean = true,
  val problem: String? = null,
)

/** Where chapters come from. [manga] is null while the source is being searched. */
private data class Page(val manga: Int, val source: SourceItem, val at: SourceManga?)

private data class Known(
  val manga: MangaDetail? = null,
  /** As stored, so what this version can't read is left alone. */
  val matches: Map<String, JsonElement>,
  val probes: Probes = emptyMap(),
  /** The search that counts for each manga. */
  val searching: Map<Int, Int> = emptyMap(),
  val listed: Listed = Listed(),
) {
  fun match(manga: Int) = readMatch(matches["$manga"])

  fun with(manga: Int, match: JsonElement?) =
    copy(matches = if (match == null) matches - "$manga" else matches + ("$manga" to match))
}

internal class EngineSources(
  private val engine: Extensions,
  private val installed: StateFlow<List<InstalledExtension>>,
  private val files: Files,
  private val saved: Saved,
  opened: Flow<MangaDetail?>,
  progress: Flow<Int>,
  private val scope: CoroutineScope,
  private val readIcons: () -> Unit = {},
  private val language: String = deviceLanguage(),
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
  private val searchTime: Duration = 30.seconds,
  // Some sources build the list slowly, for up to two minutes.
  private val chaptersTime: Duration = 3.minutes,
) : Sources {
  private val known = MutableStateFlow(Known(matches = readMatches()))
  override val state: StateFlow<SourcesState> =
    combine(known, installed, progress, ::shown).stateIn(scope, SharingStarted.Eagerly, SourcesState())

  private val mutableProblems = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val problems: Flow<String> = mutableProblems

  private val probesRead = scope.launch { files.probes().let { read -> known.update { it.copy(probes = read) } } }
  private val reading = mutableMapOf<String, Deferred<Result<List<Chapter>>>>()
  private var searches = 0
  private var before: Pair<Int, JsonElement?>? = null

  init {
    scope.launch { opened.collect { manga -> known.update { it.copy(manga = manga) } } }
    scope.launch {
      combine(known, installed) { now, _ -> page(now) }
        .distinctUntilChanged()
        .collect { page ->
          if (page?.at != null) load(page, again = false)
          else if (page != null && page.manga !in known.value.searching && known.value.match(page.manga)?.pending == true) {
            search(page.manga, page.source)
          }
        }
    }
  }

  /** Null with nothing chosen, or a source no longer installed. */
  private fun page(now: Known): Page? {
    val manga = now.manga?.id ?: return null
    val match = now.match(manga) ?: return null
    return source(match.sourceId)?.let { Page(manga, it.copy(icon = null), match.manga) }
  }

  private fun source(id: String) = allSources(installed.value).find { it.id == id }

  private fun shown(now: Known, installed: List<InstalledExtension>, read: Int): SourcesState {
    val manga = now.manga?.id ?: return SourcesState()
    val match = now.match(manga)
    val everySource = allSources(installed)
    val chosen = everySource.find { it.id == match?.sourceId }
    val probes = now.probes["$manga"].orEmpty()
    val languages = listOf(language) + singleLanguages(installed)
    val rows =
      offered(installed, chosen?.id).sortedWith(bestFirst(probes, Ranking(read, emptySet(), languages))).map {
        val probe = probes[it.id]
        val website = it.home != null || probe?.matched == true || it.id == match?.sourceId && match.manga != null
        SourceRow(it, sourceStatus(probe, read, clock()), it.id == chosen?.id, probe?.error, website)
      }
    val switches = match?.let { switches(everySource, it.sourceId, reached(now, it, probes, read), probes, read) }.orEmpty()
    val base = SourcesState(rows, chosen, progress = read, switches = switches)
    if (chosen == null || match == null) return base.copy(notice = pick(rows.isEmpty()))
    if (manga in now.searching) return base.copy(loading = true)
    if (match.pending) {
      val problem = probes[chosen.id]?.error ?: "Check your connection and try again."
      return base.copy(notice = Notice("Couldn't search ${chosen.name}", problem, Remedy.Retry))
    }
    if (match.manga == null) {
      return base.copy(notice = Notice("No match", "This title wasn't found in ${chosen.name}.", Remedy.Another))
    }
    // Until its load starts, the list is still another page's.
    val list = now.listed.takeIf { it.page == page(now) } ?: Listed()
    val problem = list.problem
    return base.copy(
      chapters = list.rows,
      loading = list.loading && list.rows.isEmpty(),
      refreshing = list.loading && list.rows.isNotEmpty(),
      notice =
        when {
          list.loading || list.rows.isNotEmpty() -> null
          problem != null -> Notice("Couldn't load chapters", problem, Remedy.Retry)
          else -> Notice("No chapters available", "${chosen.name} has none for this manga yet.", Remedy.Retry)
        },
    )
  }

  /** The chosen source's; its list answers after a read that failed. Null when unknown. */
  private fun reached(now: Known, match: SourceMatch, probes: Map<String, Probe>, read: Int): Int? {
    if (match.manga == null) return null
    probes[match.sourceId]?.takeIf { it.matched }?.let { return it.reach(read) }
    val rows = now.listed.takeIf { it.page == page(now) }?.rows.orEmpty()
    return if (rows.isEmpty()) null else reach(rows.map { it.number }, read)
  }

  private fun pick(noSources: Boolean) =
    if (noSources) Notice("No sources installed", "Install an extension from the Extensions tab.", null)
    else Notice("Pick a source", "Choose where to read this manga.", Remedy.Choose)

  override fun choose(source: String) {
    val manga = known.value.manga?.id ?: return
    val item = source(source) ?: return
    val current = known.value.match(manga)
    // One with no match, or a search that failed, is tried again.
    if (current?.sourceId == source && current.manga != null) return
    keep(manga, SourceMatch(source).toJson())
    search(manga, item)
  }

  private val mutableSwitched = MutableSharedFlow<String>(extraBufferCapacity = 1)
  override val switched: Flow<String> = mutableSwitched

  override fun switchTo(source: String) {
    val manga = known.value.manga?.id ?: return
    val item = source(source) ?: return
    before = manga to known.value.matches["$manga"]
    choose(source)
    mutableSwitched.tryEmit("Switched to ${item.name}")
  }

  override fun undo() {
    val (manga, match) = before ?: return
    before = null
    keep(manga, match)
  }

  override fun deselect() {
    known.value.manga?.let { keep(it.id, DESELECTED) }
  }

  /** Whatever the manga was being searched for no longer counts. */
  private fun keep(manga: Int, match: JsonElement?) {
    known.update { it.with(manga, match).copy(searching = it.searching - manga) }
    saved.write(MATCHES, json.encodeToString(known.value.matches))
  }

  override fun refresh(): Job {
    val page = page(known.value) ?: return Job().apply { complete() }
    if (page.at != null) return load(page, again = true)
    return search(page.manga, page.source)
  }

  override fun loadIcons() = readIcons()

  /** Answers the choice as it stands, unless a later one comes first. */
  private fun search(manga: Int, source: SourceItem): Job {
    val search = ++searches
    val titles = searchTitles(known.value.manga?.takeIf { it.id == manga }?.titles.orEmpty())
    known.update { it.copy(searching = it.searching + (manga to search)) }
    return scope.launch {
      // A source whose chapters are kept has the page it matched then.
      val found = attempt { files.chapters(manga, source.id)?.manga ?: find(source.id, titles) }
      if (known.value.searching[manga] != search) return@launch
      val match = SourceMatch(source.id, auto = known.value.match(manga)?.auto == true)
      found
        .onSuccess { page -> keep(manga, match.copy(manga = page?.copy(thumbnailUrl = null), pending = false).toJson()) }
        .onFailure { keep(manga, match.toJson()) }
      if (found.getOrNull() == null) record(manga, source, found.exceptionOrNull()?.let(::failed) ?: ProbeRead.NoMatch)
    }
  }

  private suspend fun find(source: String, titles: Titles): SourceManga? {
    for (query in titles.search) {
      val results = inTime(searchTime) { engine.search(source, query) }
      pickMatch(results, titles.all)?.let { return it }
    }
    return null
  }

  /** The kept list, unless it is asked for [again] or the source is known to have more. */
  private fun load(page: Page, again: Boolean): Job {
    val (manga, source) = page
    val at = page.at ?: return Job().apply { complete() }
    known.update { it.copy(listed = if (it.listed.page == page) it.listed.copy(loading = true) else Listed(page)) }
    return scope.launch {
      probesRead.join()
      val kept = files.chapters(manga, source.id)?.takeIf { it.manga.url == at.url }
      if (!again && kept != null) {
        val rows = rows(kept)
        val probe = known.value.probes["$manga"]?.get(source.id)
        val behind = probe?.matched == true && probe.latest > latestOf(rows.map { it.number })
        list(page) { Listed(page, rows, loading = behind) }
        if (!behind) return@launch
      }
      chapters(source.id, at)
        .onSuccess { chapters ->
          val answer = StoredChapters(at.copy(thumbnailUrl = kept?.manga?.thumbnailUrl), chapters)
          val rows = rows(answer)
          // Kept before it shows, so changing source and back never asks again.
          files.keep(manga, source.id, answer)
          record(manga, source, ProbeRead.Chapters(rows))
          list(page) { Listed(page, rows, loading = false) }
        }
        .onFailure { problem ->
          if (again && known.value.listed.run { this.page == page && rows.isNotEmpty() }) mutableProblems.tryEmit("Couldn't refresh chapters")
          record(manga, source, failed(problem))
          list(page) { it.copy(loading = false, problem = failed(problem).message) }
        }
    }
  }

  private suspend fun rows(stored: StoredChapters) =
    withContext(Dispatchers.Default) { toChapters(stored.chapters, stored.manga.title) }

  /** Unless another page took its place. */
  private fun list(page: Page, change: (Listed) -> Listed) =
    known.update { if (it.listed.page == page) it.copy(listed = change(it.listed)) else it }

  /** Loads of one page share the call: some sources refuse a second one. */
  private suspend fun chapters(source: String, at: SourceManga): Result<List<Chapter>> {
    val key = "$source\n${at.url}"
    return reading
      .getOrPut(key) {
        scope.async {
          try {
            attempt { inTime(chaptersTime) { engine.chapters(source, at) } }
          } finally {
            reading -= key
          }
        }
      }
      .await()
  }

  // shortcut: writes every probe each time; a scan of the library has to group them.
  private suspend fun record(manga: Int, source: SourceItem, read: ProbeRead) {
    probesRead.join()
    val probe = toProbe(source, read, clock())
    known.update { it.copy(probes = it.probes + ("$manga" to it.probes["$manga"].orEmpty() + (source.id to probe))) }
    scope.launch { files.keepProbes { known.value.probes } }
  }

  override suspend fun website(source: String): String? {
    val manga = known.value.manga?.id ?: return null
    val chosen = known.value.match(manga)?.takeIf { it.sourceId == source }?.manga
    val at = chosen ?: files.chapters(manga, source)?.manga
    val page = at?.let { attempt { inTime(searchTime) { engine.webUrl(source, it.url) } }.getOrNull() }
    val address = page?.takeIf(::isWeb) ?: source(source)?.home
    if (address == null) mutableProblems.tryEmit("Couldn't open this manga's page")
    return address
  }

  private fun readMatches(): Map<String, JsonElement> =
    try {
      saved.read(MATCHES)?.let { json.decodeFromString<Map<String, JsonElement>>(it) }.orEmpty()
    } catch (_: IllegalArgumentException) {
      emptyMap()
    }
}

private val json = Json

private fun failed(problem: Throwable) = ProbeRead.Failed(problem.message ?: problem.toString())

private suspend fun <T> attempt(work: suspend () -> T): Result<T> =
  try {
    Result.success(work())
  } catch (cancelled: CancellationException) {
    throw cancelled
  } catch (problem: Exception) {
    Result.failure(problem)
  }

/** Off the main thread, so a busy screen doesn't count against the source. */
private suspend fun <T> inTime(limit: Duration, work: suspend () -> T): T {
  val answer = withContext(Dispatchers.Default) { withTimeoutOrNull(limit) { Result.success(work()) } }
  return (answer ?: error("Source timed out")).getOrThrow()
}
