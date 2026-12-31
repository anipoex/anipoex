package com.anipoex.shared.reader

import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.downloads.InTheCloud
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.OpenChapter
import com.anipoex.shared.library.Library
import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.Remedy
import com.anipoex.shared.sources.SeasonPart
import com.anipoex.shared.sources.SourcesState
import com.anipoex.shared.sources.numberText
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.Read
import com.anipoex.shared.tracking.today
import kotlin.coroutines.cancellation.CancellationException
import kotlin.math.round
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Deferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** How long a page stays put before it is kept. */
private val STILL = 800.milliseconds

private val FIND = 3.seconds

private const val WAITS = "Progress saved on this device. It'll be sent later."
private const val REFUSED = "AniList didn't take your progress. Retry it in Settings."

/** Where the top of the screen is: the page, from 1, and how far down it, 0 to 0.99 once kept. */
data class Spot(val page: Int = 1, val offset: Double = 0.0)

data class ReaderState(
  val chapter: ChapterRow,
  /** The manga's. */
  val title: String,
  /** "Chapter 12", or the source's title for one without a number. */
  val name: String,
  /** How many; 0 until the source answers. */
  val pages: Int = 0,
  val loading: Boolean = true,
  /** Why there are no pages. */
  val problem: String? = null,
  /** Another each time a chapter opens. */
  val visit: Int = 0,
  /** Another each time the source lists the pages: those that failed can be asked for again. */
  val list: Int = 0,
  /** "Load chapter 13"; null after the last one. */
  val next: String? = null,
  val ending: Ending? = null,
)

/** Reads a chapter of the manga whose page is open. Call it from the main thread. */
interface Reader {
  /** What the button of the manga's page opens; null with nothing to. */
  val resume: StateFlow<Resume?>

  /** Null while no chapter is open. */
  val state: StateFlow<ReaderState?>

  /** What to tell the user, on whichever page. */
  val said: Flow<String>

  /** Where the pages start, or go on when their view is made again. */
  val spot: Spot

  /** The [ChapterRow.id] of one in the chosen source. */
  fun open(chapter: String)

  /** Of any manga, whose page opens underneath. False when it isn't in the chosen source any more. */
  suspend fun open(manga: Int, chapter: String): Boolean

  fun next()

  fun close()

  /** The address of a page's file, from 0. The next ones come too. */
  @Throws(Exception::class)
  suspend fun image(index: Int): String

  /** Asks for the list again, once for all that ask. False when it fails, which keeps the pages. */
  suspend fun reload(): Boolean

  fun scrolled(spot: Spot)

  /** The app went to the background. */
  fun left()

  /** The end of the chapter is on screen. */
  fun ended()

  /** To the list, after [Ending.Step.Confirm]. */
  fun add()

  fun notNow()

  fun undo()

  /** Forgets the page kept for the open manga. */
  fun clearPage()
}

internal class EngineReader(
  private val engine: Extensions,
  /** A downloaded chapter; null for one that isn't. */
  private val stored: suspend (manga: Int, source: String, url: String) -> OpenChapter?,
  private val positions: Positions,
  private val details: StateFlow<DetailState>,
  private val sources: StateFlow<SourcesState>,
  private val library: Library,
  /** Saves what was read, which waits if AniList refuses it. */
  private val keepRead: (manga: Int, read: Read) -> Job?,
  private val openPage: (manga: Int) -> Unit,
  private val scope: CoroutineScope,
  private val today: () -> Day = ::today,
) : Reader {
  private class Visit(val manga: MangaDetail, val source: String, val chapter: ChapterRow, val number: Int) {
    var book: OpenChapter? = null
    var loading: Deferred<Boolean>? = null
    var spot = Spot()
    var still: Job? = null
    var save: ReadingSave? = null
    /** Taken away by reaching the end, for undo. */
    var dropped: Position? = null
  }

  private val mutableState = MutableStateFlow<ReaderState?>(null)
  override val state: StateFlow<ReaderState?> = mutableState
  private val mutableSaid = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val said: Flow<String> = mutableSaid

  private var visit: Visit? = null
  private var visits = 0
  private var openings = 0

  /** Chapters that reached their end since the reader opened. */
  private val done = mutableSetOf<String>()
  private var refusedToAdd = false
  private var toldWaits = false

  override val resume: StateFlow<Resume?> =
    combine(details, sources, positions.changes, library.state) { detail, now, _, _ -> resume(detail.manga, now) }
      .stateIn(scope, SharingStarted.Eagerly, null)

  override val spot
    get() = visit?.spot ?: Spot()

  init {
    scope.launch { combine(positions.changes, library.state) { _, _ -> }.collect { dropRead() } }
    scope.launch { sources.collect { visit?.let { from -> show { it.at(from) } } } }
    scope.launch { details.collect { if (it.manga?.id != visit?.manga?.id) close() } }
  }

  private fun resume(manga: MangaDetail?, now: SourcesState): Resume? {
    if (manga == null || now.chosen == null && now.notice?.remedy != Remedy.Choose) return null
    return resume(now.chosen?.id, now.chapters, now.progress, positions[manga.id])
  }

  /** Read here, on another device or on AniList's own site. */
  private fun dropRead() {
    if (library.state.value.lists.isEmpty()) return
    for ((key, position) in positions.changes.value) {
      // Another app's own key says nothing to AniList.
      val manga = key.toIntOrNull() ?: continue
      if (position.isOver(library.tracking(manga)?.progress)) positions.drop(manga)
    }
  }

  /** As the page lists them, every season's. */
  private fun SourcesState.all() = next + chapters + earlier

  /** As the list has it now: a season found later changes its number. */
  private fun Visit.row() =
    sources.value.takeIf { it.chosen?.id == source }?.all()?.find { it.id == chapter.id } ?: chapter

  private fun nextOf(from: Visit) = nextChapter(sources.value.all(), from.row())

  private fun ReaderState.at(from: Visit): ReaderState {
    val row = from.row()
    val name = if (row.number >= 0) "Chapter ${numberText(row.number)}" else row.title
    return copy(chapter = row, name = name, next = nextOf(from)?.let(::label))
  }

  private fun label(next: ChapterRow) =
    if (next.number >= 0) "Load chapter ${numberText(next.number)}" else "Load next chapter"

  private fun show(change: (ReaderState) -> ReaderState) = mutableState.update { it?.let(change) }

  override fun open(chapter: String) {
    val manga = details.value.manga ?: return
    val source = sources.value.chosen ?: return
    val row = sources.value.all().find { it.id == chapter } ?: return
    leave()
    val now = Visit(manga, source.id, row, ++visits)
    visit = now
    positions[manga.id]?.takeIf { it.sourceId == source.id && it.chapterId == row.id }?.let {
      now.spot = Spot(it.page, it.offset)
    }
    mutableState.value = ReaderState(row, manga.title, row.title, visit = now.number).at(now)
    load(now)
  }

  override suspend fun open(manga: Int, chapter: String): Boolean {
    val opening = ++openings
    openPage(manga)
    val listed =
      combine(details, sources) { detail, now ->
        detail.manga?.id == manga && now.chosen != null && now.all().any { it.id == chapter }
      }
    // Its list is on the device, so it is a moment away.
    val found = withTimeoutOrNull(FIND) { listed.first { it } } != null
    // Another one was asked for since: this one has nothing more to say.
    if (opening != openings) return true
    if (found) open(chapter)
    return found
  }

  override fun next() {
    visit?.let(::nextOf)?.let { open(it.id) }
  }

  override fun close() {
    leave()
    visit = null
    mutableState.value = null
    done.clear()
    refusedToAdd = false
  }

  private fun leave() {
    left()
    visit?.book?.close()
    visit?.loading?.cancel()
  }

  /** With one the device can't read, the source is the way. */
  private suspend fun book(from: Visit): OpenChapter {
    var cloud: InTheCloud? = null
    try {
      stored(from.manga.id, from.source, from.chapter.id)?.let { return it }
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (failure: Exception) {
      cloud = failure as? InTheCloud
    }
    return try {
      engine.open(from.source, from.chapter.id, from.chapter.memo)
    } catch (cancelled: CancellationException) {
      throw cancelled
    } catch (failure: Exception) {
      throw cloud ?: failure
    }
  }

  private fun load(from: Visit): Deferred<Boolean> =
    from.loading?.takeIf { it.isActive }
      ?: scope.async {
        show { it.copy(loading = true, problem = null) }
        try {
          val book = book(from)
          check(book.size > 0) { "The source has no pages for this chapter." }
          // What the last list was still fetching goes on: its pages may be on screen.
          from.book = book
          // A source can put a chapter up again with fewer pages.
          if (from.spot.page > book.size) from.spot = Spot(book.size)
          show { it.copy(pages = book.size, loading = false, list = it.list + 1) }
          true
        } catch (cancelled: CancellationException) {
          throw cancelled
        } catch (failure: Exception) {
          show { it.copy(loading = false, problem = failure.message ?: "Check your connection and try again.") }
          false
        }
      }.also { from.loading = it }

  override suspend fun reload(): Boolean {
    val loading = load(visit ?: return false)
    loading.join()
    return !loading.isCancelled && loading.await()
  }

  override suspend fun image(index: Int): String = checkNotNull(visit?.book) { "No chapter is open" }.image(index)

  override fun scrolled(spot: Spot) {
    val now = visit?.takeIf { it.book != null } ?: return
    now.spot = Spot(spot.page, round(spot.offset.coerceIn(0.0, 0.99) * 100) / 100)
    now.still?.cancel()
    now.still =
      scope.launch {
        delay(STILL)
        keep(now)
      }
  }

  override fun left() {
    visit?.let(::keep)
  }

  /** Not once its end was reached, which is what takes the page away; nor for another season's. */
  private fun keep(from: Visit) {
    from.still?.cancel()
    val pages = from.book?.size ?: return
    val chapter = from.row()
    if (chapter.id in done || chapter.part != SeasonPart.This) return
    val position =
      Position(from.source, chapter.id, chapter.number, chapter.scanlator, from.spot.page, pages, from.spot.offset)
    val read = library.state.value.lists.isNotEmpty() && position.isOver(library.tracking(from.manga.id)?.progress)
    if (!read) positions.keep(from.manga.id, position)
  }

  override fun ended() {
    val now = visit?.takeIf { it.book != null } ?: return
    // Whether it is on a list isn't known yet.
    if (library.state.value.lists.isEmpty() || !done.add(now.chapter.id)) return
    now.still?.cancel()
    now.dropped = positions.drop(now.manga.id, now.chapter.id)
    val today = today()
    val total = (details.value.manga?.takeIf { it.id == now.manga.id } ?: now.manga).total
    val save = readingSave(library.tracking(now.manga.id), now.row().number, total, today) ?: return
    now.save = save
    if (save.listed) save(now, save) { keepRead(now.manga.id, Read(save.after.progress, total, today)) }
    else if (!refusedToAdd) end(now, Ending(Ending.Step.Confirm, save.changes))
  }

  private fun end(from: Visit, ending: Ending?) {
    if (visit === from) show { it.copy(ending = ending) }
  }

  private fun save(from: Visit, save: ReadingSave, send: () -> Job?) {
    end(from, Ending(Ending.Step.Saving, save.changes))
    val sending = send() ?: return end(from, null)
    scope.launch {
      sending.join()
      val waiting = library.state.value.waiting.find { it.manga == from.manga.id }
      val kept = library.tracking(from.manga.id)?.progress == save.after.progress
      when {
        // The session ended, or AniList took no new entry: the library says so.
        !kept -> end(from, if (save.listed) null else Ending(Ending.Step.Confirm, save.changes))
        else -> {
          end(from, Ending(Ending.Step.Saved, save.changes, onDevice = waiting != null))
          tell(waiting?.refused)
        }
      }
    }
  }

  /** That it waits is said once, until one gets through. [refused] is null for one that did. */
  private fun tell(refused: Boolean?) {
    if (refused == true) mutableSaid.tryEmit(REFUSED)
    else if (refused == false && !toldWaits) mutableSaid.tryEmit(WAITS)
    toldWaits = refused == false || refused == true && toldWaits
  }

  private fun at(step: Ending.Step) = visit?.takeIf { state.value?.ending?.step == step }

  override fun add() {
    val now = at(Ending.Step.Confirm) ?: return
    val save = now.save ?: return
    save(now, save) { library.save(now.manga.id, save.before, save.after) }
  }

  override fun notNow() {
    val now = at(Ending.Step.Confirm) ?: return
    refusedToAdd = true
    end(now, null)
  }

  override fun undo() {
    val now = at(Ending.Step.Saved) ?: return
    val save = now.save ?: return
    val manga = now.manga.id
    // Read further since, or taken off the list: that isn't this save's to undo.
    if (library.tracking(manga)?.progress == save.after.progress) {
      if (save.listed) library.save(manga, save.after, save.before) else library.remove(manga)
    }
    now.dropped?.let { positions.restore(manga, it) }
    end(now, null)
  }

  override fun clearPage() {
    details.value.manga?.let { positions.drop(it.id) }
  }
}
