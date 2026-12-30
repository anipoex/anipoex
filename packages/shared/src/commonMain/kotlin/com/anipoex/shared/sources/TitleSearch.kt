package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.SourceManga
import kotlin.time.Duration
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Semaphore
import kotlinx.coroutines.sync.withPermit

/** The title being searched in the sources, and those the manga goes by. */
data class TitleQuery(val text: String, val choices: List<String>)

/** Sources to search by title together; [label] says how many. */
data class TitlePreset(val label: String, val sources: List<String>)

enum class Mark(internal val spoken: String) {
  Current("current match"),
  /** It has the title of the page chosen by hand on another source. */
  ByTitle("current match, same title as another source"),
  /** The closest to the manga's titles: only a suggestion. */
  Similar("similar title"),
}

/** A page a source found. */
data class RailCard(
  val url: String,
  val title: String,
  val cover: String?,
  val mark: Mark? = null,
  /** The match was chosen, so it can be removed. */
  val removable: Boolean = false,
) {
  val current
    get() = mark == Mark.Current || mark == Mark.ByTitle

  val spoken
    get() = listOfNotNull(title, mark?.spoken).joinToString()
}

/** What a source found for the title, the current match first. */
data class Rail(
  val cards: List<RailCard> = emptyList(),
  val loading: Boolean = false,
  /** The first page didn't load. */
  val failed: Boolean = false,
  /** Nothing found, though [cards] can have the current match. */
  val empty: Boolean = false,
  val more: Boolean = false,
  val loadingMore: Boolean = false,
)

/** With results first; then those searching, those without any, and those that don't search. */
internal val Rail?.place
  get() =
    when {
      this == null -> 3
      loading -> 1
      failed || empty -> 2
      else -> 0
    }

/** A source's answer, page by page. */
internal data class Results(
  val mangas: List<SourceManga> = emptyList(),
  val page: Int = 0,
  val failed: Boolean = false,
  val more: Boolean = false,
  val loadingMore: Boolean = false,
  /** The url of the closest title. */
  val similar: String? = null,
) {
  val loading
    get() = page == 0 && !failed
}

internal data class Searching(
  val manga: Int,
  val title: String,
  /** By source: one that is here is searching. */
  val results: Map<String, Results> = emptyMap(),
  /** The page each source matched before. */
  val matched: Map<String, SourceManga> = emptyMap(),
) {
  fun rail(source: String, manual: ManualMatch?): Rail? {
    val now = results[source] ?: return null
    val current = manual?.page ?: matched[source]
    val first =
      current?.let {
        val cover = it.thumbnailUrl ?: now.mangas.find { found -> found.url == it.url }?.thumbnailUrl
        val mark = if (manual?.byTitle == true) Mark.ByTitle else Mark.Current
        RailCard(it.url, it.title, cover, mark, removable = manual != null)
      }
    val others =
      now.mangas
        .filter { it.url != current?.url }
        .map {
          val closest = first == null && it.url == now.similar
          RailCard(it.url, it.title, it.thumbnailUrl, if (closest) Mark.Similar else null)
        }
    val empty = now.mangas.isEmpty() && !now.loading && !now.failed
    return Rail(listOfNotNull(first) + others, now.loading, now.failed, empty, now.more, now.loadingMore)
  }
}

/** Searches one title in the sources of the open manga, for the user to choose a page. */
internal class TitleSearch(
  private val engine: Extensions,
  private val scope: CoroutineScope,
  private val searchTime: Duration,
  /** Every title of the manga. */
  private val titlesOf: (manga: Int) -> List<String>,
  private val matchOf: suspend (manga: Int, source: String) -> SourceManga?,
  /** A page of results arrived. */
  private val onFound: (manga: Int, source: String) -> Unit,
) {
  private val mutableState = MutableStateFlow<Searching?>(null)

  /** Null until a source searches. */
  val state: StateFlow<Searching?> = mutableState

  private val places = Semaphore(AT_ONCE)
  private val jobs = mutableMapOf<String, Job>()

  /** The other sources that search keep their results, unless the [title] changed. */
  fun start(manga: Int, sources: Collection<String>, title: String) {
    if (sources.isEmpty()) return
    mutableState.update {
      val now = it ?: Searching(manga, title)
      now.copy(title = title, results = now.results + sources.associateWith { Results() })
    }
    sources.forEach { load(manga, it, title, page = 1) }
  }

  fun more(source: String) {
    val now = state.value ?: return
    val results = now.results[source]?.takeIf { it.more && !it.loadingMore } ?: return
    change(source) { it.copy(loadingMore = true) }
    load(now.manga, source, now.title, results.page + 1)
  }

  /** Null ends them all, and forgets the title. */
  fun stop(source: String? = null) {
    for (ended in if (source == null) jobs.keys.toList() else listOf(source)) jobs.remove(ended)?.cancel()
    mutableState.update { if (source == null) null else it?.copy(results = it.results - source) }
  }

  /** The match of a source may have changed. */
  suspend fun reread(manga: Int, source: String) {
    if (state.value?.manga != manga) return
    val match = matchOf(manga, source)
    mutableState.update {
      if (it?.manga != manga) it
      else it.copy(matched = if (match == null) it.matched - source else it.matched + (source to match))
    }
  }

  private fun load(manga: Int, source: String, title: String, page: Int) {
    jobs[source]?.cancel()
    jobs[source] =
      scope.launch {
        if (page == 1) reread(manga, source)
        val answer = places.withPermit { attempt { inTime(searchTime) { engine.search(source, title, page) } } }
        val found = answer.getOrNull()
        change(source) {
          if (found == null) it.copy(failed = page == 1, loadingMore = false)
          else {
            val mangas = (it.mangas + found.mangas).distinctBy(SourceManga::url)
            // Some repeat their last page for ever.
            val more = found.hasNextPage && mangas.size > it.mangas.size
            Results(mangas, page, more = more, similar = bestSimilar(mangas, titlesOf(manga))?.url)
          }
        }
        if (found != null) onFound(manga, source)
      }
  }

  private fun change(source: String, change: (Results) -> Results) =
    mutableState.update { now ->
      val results = now?.results?.get(source) ?: return@update now
      now.copy(results = now.results + (source to change(results)))
    }
}
