package com.anipoex.shared.home

import com.anipoex.shared.library.Entry
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.reader.Position
import com.anipoex.shared.reader.Positions
import com.anipoex.shared.reader.continueChapter
import com.anipoex.shared.reader.place
import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.Files
import com.anipoex.shared.sources.Kept
import com.anipoex.shared.sources.News
import com.anipoex.shared.sources.Probe
import com.anipoex.shared.sources.Season
import com.anipoex.shared.sources.SeasonPart
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.sources.inSeason
import com.anipoex.shared.sources.numberText
import com.anipoex.shared.sources.rows
import kotlin.time.Clock
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map

/** A manga being read that has something to read. */
data class ContinueCard(
  val manga: MangaItem,
  /** Null while this device lacks its chapters: only its page can open. */
  val chapter: ChapterRow?,
) {
  val action: String
    get() =
      when {
        chapter == null -> "Open details"
        chapter.number < 0 -> "Continue reading"
        else -> "Continue chapter ${numberText(chapter.number)}"
      }

  val spoken: String
    get() = "${manga.spoken}, ${action.replaceFirstChar { it.lowercase() }}"
}

/** Finds the chapter each manga goes on at, from what the device keeps of its chosen source. */
internal class ContinueReading(
  /** Those with the status Reading or Rereading. */
  private val reading: () -> List<Entry>,
  private val news: (manga: Int, read: Int) -> News,
  private val store: SourceStore,
  private val files: Files,
  private val positions: Positions,
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) {
  private data class From(
    val source: String,
    val url: String,
    val probe: Probe?,
    val season: Season?,
    val own: Int?,
    val read: Int,
    val at: Position?,
  )

  /** What a kept list says, and what it came [from]: the lists themselves would fill the memory. */
  private class Found(val from: From, val chapter: ChapterRow?, val inProgress: Boolean, val uploaded: Long)

  private var found = emptyMap<Int, Found>()

  /** Null until the lists load. */
  fun cards(lists: Flow<LibraryState>): Flow<List<ContinueCard>?> =
    combine(lists, positions.changes) { state, _ -> state }
      .conflate()
      .map { if (it.loading) null else cards() }
      .flowOn(Dispatchers.Default)

  /** The one with the newest chapter first. */
  suspend fun cards(): List<ContinueCard> {
    store.loaded()
    val kept = store.state.value
    val next = mutableMapOf<Int, Found>()
    val cards =
      reading().mapNotNull { entry ->
        val read = entry.form.progress
        val news = news(entry.id, read)
        val unread = news.unread ?: 0
        val at = positions[entry.id]?.takeIf { !it.isOver(read) }
        if (at == null && (read == 0 || unread == 0)) return@mapNotNull null
        val now = find(entry.id, read, at, kept) ?: return@mapNotNull null
        next[entry.id] = now
        if (!now.inProgress && (read == 0 || unread == 0)) return@mapNotNull null
        now.uploaded to ContinueCard(entry.item.with(news), now.chapter)
      }
    found = next
    return cards.sortedByDescending { it.first }.map { it.second }
  }

  private suspend fun find(manga: Int, read: Int, at: Position?, kept: Kept): Found? {
    val match = kept.match(manga) ?: return null
    val source = match.sourceId
    val url = match.manga?.url ?: return null
    val from = From(source, url, kept.probes(manga)[source], kept.season(manga), kept.offsets(manga)[source], read, at)
    found[manga]?.takeIf { it.from == from }?.let { return it }
    val stored = files.chapters(manga, source)?.takeIf { it.manga.url == url } ?: return Found(from, null, false, 0)
    val listed = rows(stored)
    val chapters = listed.inSeason(kept.count(manga, source, stored.manga.title, listed, clock()))
    // Another season's upload doesn't bring this one forward.
    val own = chapters.filter { it.part == SeasonPart.This }.mapTo(HashSet()) { it.id }
    val reading = at?.place(source, chapters)?.chapter
    return Found(
      from,
      reading ?: continueChapter(chapters, read),
      inProgress = reading != null,
      uploaded = stored.chapters.filter { it.url in own }.maxOfOrNull { it.dateUpload } ?: 0,
    )
  }
}
