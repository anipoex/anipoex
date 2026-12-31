package com.anipoex.shared.sources

import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.SourceManga
import kotlin.time.Duration
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeoutOrNull

/** Asks the sources, each question within its time. */
internal class SourceReader(
  private val engine: Extensions,
  private val files: Files,
  private val store: SourceStore,
  private val scope: CoroutineScope,
  private val searchTime: Duration,
  private val chaptersTime: Duration,
  private val clock: () -> Long,
) {
  private val reading = mutableMapOf<String, Deferred<Result<List<Chapter>>>>()

  private fun manualOf(manga: Int, source: String) = store.state.value.manual(manga)[source]

  /** Its page in [source] without searching: the one chosen by hand, else the one whose chapters are kept. */
  suspend fun known(manga: Int, source: String): SourceManga? =
    manualOf(manga, source)?.page ?: files.chapters(manga, source)?.manga

  /** Null when no result is called like the manga. */
  suspend fun find(source: String, titles: Titles): SourceManga? {
    for (titles in listOfNotNull(titles, titles.prequel)) {
      for (query in titles.search) {
        val results = inTime(searchTime) { engine.search(source, query) }.mangas
        pickMatch(results, titles.all)?.let { return it }
      }
    }
    return null
  }

  /** Two asks for one page share the call: some sources refuse a second one. */
  suspend fun chapters(source: String, at: SourceManga): Result<List<Chapter>> {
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

  suspend fun webUrl(source: String, page: String): String? =
    attempt { inTime(searchTime) { engine.webUrl(source, page) } }.getOrNull()

  /** Finds the manga and keeps its chapters. The page it was on last time skips the search. */
  suspend fun read(manga: Int, source: String, titles: Titles): ProbeRead {
    val manual = manualOf(manga, source)
    if (manual != null) {
      val chapters = chapters(source, manual.page).getOrElse { return failed(it) }
      return if (manualOf(manga, source) == manual) keep(manga, source, manual.page, chapters) else ProbeRead.NoMatch
    }
    val kept = files.chapters(manga, source)?.manga
    val again = kept?.let { chapters(source, it) }
    // Searching would only double the wait.
    again?.exceptionOrNull()?.let { if (TIMED_OUT.containsMatchIn(it.message.orEmpty())) return failed(it) }
    val listed = again?.getOrNull()
    if (kept != null && !listed.isNullOrEmpty()) return keep(manga, source, kept, listed)
    val at = attempt { find(source, titles) }.getOrElse { return failed(it) } ?: return ProbeRead.NoMatch
    // The page just read again: its empty list stands.
    if (listed != null && at.url == kept.url) return keep(manga, source, at, listed)
    return keep(manga, source, at, chapters(source, at).getOrElse { return failed(it) })
  }

  private suspend fun keep(manga: Int, source: String, at: SourceManga, chapters: List<Chapter>): ProbeRead {
    val answer = StoredChapters(at, chapters)
    val listed = rows(answer)
    fun count() = store.state.value.count(manga, source, at.title, listed, clock())
    if (letsGo(manga, source, at.url, listed.inSeason(count()))) return ProbeRead.NoMatch
    files.keep(manga, source, answer)
    // Again: a change of offset during the write recounts only what was read before.
    val count = count()
    return ProbeRead.Chapters(listed.inSeason(count), count)
  }

  /**
   * True for a page with only the prequel's chapters, which is forgotten: kept,
   * it would stay the source's match for good.
   */
  suspend fun letsGo(manga: Int, source: String, url: String, rows: List<ChapterRow>): Boolean {
    val kept = store.state.value
    val manual = kept.manual(manga)[source]?.takeIf { it.url == url }
    // What the user decided stays: gone, there would be no menu to change it.
    if (!rows.onlyPrequel() || manual?.byTitle == false || source in kept.offsets(manga)) return false
    if (files.chapters(manga, source)?.manga?.url == url) files.drop(manga, source)
    if (manual != null) store.keepManual(manga, source, null)
    return true
  }
}

/** The engine has shorter limits of its own, known only by what they say. */
private val TIMED_OUT = Regex("""\btimed? ?out\b""", RegexOption.IGNORE_CASE)

internal class SourceTimeout : Exception("Source timed out")

internal fun failed(problem: Throwable) = ProbeRead.Failed(problem.message ?: problem.toString())

/** As the source numbers them. */
internal suspend fun rows(stored: StoredChapters) =
  withContext(Dispatchers.Default) { toChapters(stored.chapters, stored.manga.title) }

/** What [source] listed on the manga's page at [url], as kept, with the manga's own numbers. */
internal suspend fun Files.listed(kept: Kept, manga: Int, source: String, url: String, now: Long): List<ChapterRow>? {
  val stored = chapters(manga, source)?.takeIf { it.manga.url == url } ?: return null
  val listed = rows(stored)
  return listed.inSeason(kept.count(manga, source, stored.manga.title, listed, now))
}

internal suspend fun <T> attempt(work: suspend () -> T): Result<T> =
  try {
    Result.success(work())
  } catch (cancelled: CancellationException) {
    throw cancelled
  } catch (problem: Exception) {
    Result.failure(problem)
  }

/** Off the main thread, so a busy screen doesn't count against the source. */
internal suspend fun <T> inTime(limit: Duration, work: suspend () -> T): T {
  val answer = withContext(Dispatchers.Default) { withTimeoutOrNull(limit) { Result.success(work()) } }
  return (answer ?: throw SourceTimeout()).getOrThrow()
}
