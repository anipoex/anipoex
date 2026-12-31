package com.anipoex.shared.downloads

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.extensions.Chapter
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.InstalledExtension
import com.anipoex.shared.extensions.OpenChapter
import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.Files
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.sources.SourcesState
import com.anipoex.shared.sources.allSources
import com.anipoex.shared.sources.listed
import kotlin.time.Clock
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** "All" asks first past this. */
private const val MANY = 50

/** The folders can change behind the app: they are read again when it comes back after this. */
private val FRESH = 5.minutes.inWholeMilliseconds

/** A folder that is slow to list doesn't keep a chapter from its source. */
private val FIRST_LOOK = 5.seconds

/** [confirm] is asked first, in [Downloads.asking]. */
enum class DownloadAction(val label: String, val destructive: Boolean = false, internal val confirm: Confirm? = null) {
  Download("Download"),
  Pause("Pause download"),
  Resume("Resume download"),
  Retry("Retry download"),
  Cancel("Cancel download"),
  Delete("Delete download", true, delete("Delete download?", "Removes this chapter from this device.")),
  CancelManga("Cancel this manga's downloads", true),
  CancelAll(
    "Cancel all downloads", true,
    Confirm(
      "Cancel all downloads?", "Every chapter leaves the download queue, from every manga.",
      confirm = "Cancel all", cancel = "Keep them", destructive = true,
    ),
  ),
  DeleteAll(
    "Delete all downloads", true,
    delete("Delete all of this manga's downloads?", "Removes its downloaded chapters from this source."),
  ),
  PauseAll("Pause downloads"),
  ResumeAll("Resume downloads"),
  RetryFailed("Retry failed downloads");

  /** Where the chapter is in sight. */
  val short
    get() = label.substringBefore(' ')
}

private fun delete(title: String, description: String) =
  Confirm(title, description, confirm = "Delete", cancel = "Cancel", destructive = true)

private fun counted(count: Int) = "$count manga"

/** [actions] are a chapter's own, and [more] its manga's or the queue's. */
enum class DownloadStatus(
  private val said: String,
  val actions: List<DownloadAction>,
  val more: List<DownloadAction> = emptyList(),
) {
  None("Download", listOf(DownloadAction.Download)),
  Queued("Download queued:", listOf(DownloadAction.Cancel), QUEUE),
  Running("Downloading", listOf(DownloadAction.Pause, DownloadAction.Cancel), QUEUE),
  Paused("Download paused:", listOf(DownloadAction.Resume, DownloadAction.Cancel), QUEUE),
  Failed("Download failed:", listOf(DownloadAction.Retry, DownloadAction.Cancel), QUEUE),
  Here("Downloaded:", listOf(DownloadAction.Delete), listOf(DownloadAction.DeleteAll)),
  Cloud("In the cloud:", listOf(DownloadAction.Delete), listOf(DownloadAction.DeleteAll));

  /** Where the chapter's title is already said. */
  val label
    get() = said.removeSuffix(":")

  /** For the button of a chapter called [title]. */
  fun spoken(title: String) = "$said $title"
}

private val QUEUE
  get() = listOf(DownloadAction.CancelManga, DownloadAction.CancelAll)

data class DownloadMark(
  val status: DownloadStatus = DownloadStatus.None,
  /** Of a paused one, 0 to 1; a running one's is in [Downloads.progress]. */
  val done: Double = 0.0,
  /** Why it failed. */
  val problem: String? = null,
)

/** Of the manga whose page is open. */
data class DownloadsState(
  /** By [ChapterRow.id], those of the chosen source that have something to show. */
  val marks: Map<String, DownloadMark> = emptyMap(),
  /** How many chapters each pick would take. */
  val picks: Map<DownloadPick, Int> = emptyMap(),
  /** Downloaded from each source. */
  val stored: Map<String, Int> = emptyMap(),
  /** What else its menu offers. */
  val actions: List<DownloadAction> = emptyList(),
) {
  fun mark(chapter: String): DownloadMark = marks[chapter] ?: DownloadMark()

  fun has(pick: DownloadPick) = (picks[pick] ?: 0) > 0
}

/** For a small badge, which has no room for more. */
fun badge(count: Int): String? = "$count".takeIf { count < 100 }

/** The whole queue in a line. */
data class QueueLine(val text: String, val actions: List<DownloadAction>)

/** The chapters kept to read without a connection. Call it from the main thread. */
interface Downloads {
  val state: StateFlow<DownloadsState>

  /** Of the running ones of the open manga, 0 to 1, by [ChapterRow.id]. */
  val progress: StateFlow<Map<String, Double>>

  /** Null with nothing in it. */
  val queue: StateFlow<QueueLine?>

  val place: StateFlow<DownloadPlace>

  /** What to ask the user, on whichever page: then [answer]. */
  val asking: StateFlow<Confirm?>

  /** What to tell them. */
  val said: Flow<String>

  fun answer(yes: Boolean)

  /** [chapter] is a [ChapterRow.id] of the open manga, for those about one. */
  fun act(action: DownloadAction, chapter: String? = null)

  /** From the source each one is read from. */
  fun download(manga: Set<Int>, pick: DownloadPick): Job

  /** From every source, after asking. */
  fun delete(manga: Set<Int>)

  /** False when the user has to pick a folder, for [keepFolder]. */
  fun saveTo(place: SaveTo): Boolean

  /** One the system's picker gave. */
  fun keepFolder(picked: String): Job

  /** The app came to the front. */
  fun opened()
}

internal class EngineDownloads(
  private val engine: Extensions,
  private val shelf: Shelf,
  private val line: DownloadQueue,
  private val places: Places,
  private val store: SourceStore,
  private val files: Files,
  private val installed: StateFlow<List<InstalledExtension>>,
  private val sources: StateFlow<SourcesState>,
  private val details: StateFlow<DetailState>,
  private val titleOf: (manga: Int) -> String?,
  private val progressOf: (manga: Int) -> Int,
  private val scope: CoroutineScope,
  private val clock: () -> Long = { Clock.System.now().toEpochMilliseconds() },
) : Downloads {
  private class Question(val confirm: Confirm, val yes: () -> Unit)

  /** What is on the open page. */
  private data class Listed(
    val manga: Int?,
    val source: String?,
    val all: List<ChapterRow>,
    val chapters: List<ChapterRow>,
    val read: Int,
  )

  private val listed =
    combine(details.map { it.manga?.id }, sources) { manga, now ->
        Listed(manga, now.chosen?.id, now.next + now.chapters + now.earlier, now.chapters, now.progress)
      }
      .distinctUntilChanged()

  override val state: StateFlow<DownloadsState> =
    combine(listed, shelf.state, line.state.map { it.items }.distinctUntilChanged(), ::show)
      .flowOn(files.worker)
      .stateIn(scope, SharingStarted.Eagerly, DownloadsState())

  override val progress: StateFlow<Map<String, Double>> =
    combine(listed, line.state, line.progress) { now, queue, progress ->
        queue.items
          .filter { it.step == DownloadStep.Running && it.manga == now.manga && it.source == now.source }
          .associate { it.chapter.url to (progress[it.key] ?: 0.0) }
      }
      .stateIn(scope, SharingStarted.Eagerly, emptyMap())

  override val queue: StateFlow<QueueLine?> =
    line.state.map(::line).stateIn(scope, SharingStarted.Eagerly, null)

  override val place = places.state

  private val question = MutableStateFlow<Question?>(null)
  override val asking: StateFlow<Confirm?> =
    combine(question, places.state) { asked, place -> asked?.confirm ?: place.offer }
      .stateIn(scope, SharingStarted.Eagerly, null)

  private val mutableSaid = MutableSharedFlow<String>(extraBufferCapacity = 4)
  override val said: Flow<String> = merge(mutableSaid, places.said)

  private var refreshed = clock()

  private fun show(now: Listed, shelves: Shelves, items: List<QueuedChapter>): DownloadsState {
    val manga = now.manga ?: return DownloadsState()
    val stored = shelves.filterKeys { it.substringBefore('/') == "$manga" }.entries.associate { (key, chapters) ->
      key.substringAfter('/') to chapters.size
    }
    val source = now.source ?: return DownloadsState(stored = stored)
    val shelf = shelves[shelfKey(manga, source)].orEmpty()
    val queued = items.filter { it.manga == manga && it.source == source }.associateBy { it.chapter.url }
    val marks = buildMap {
      for (row in now.all) {
        val mark = queued[row.id]?.mark() ?: shelf[chapterHash(row.id)]?.mark()
        if (mark != null) put(row.id, mark)
      }
    }
    val all = pick(now.chapters, DownloadPick.All, now.read, shelf.keys).size
    val unread = pick(now.chapters, DownloadPick.Unread, now.read, shelf.keys).size
    return DownloadsState(
      marks,
      DownloadPick.entries.associateWith { minOf(it.most, if (it == DownloadPick.All) all else unread) },
      stored,
      (if (queued.isEmpty()) emptyList() else QUEUE) +
        (if (shelf.isEmpty()) emptyList() else listOf(DownloadAction.DeleteAll)),
    )
  }

  private fun Stored.mark() = DownloadMark(if (local) DownloadStatus.Here else DownloadStatus.Cloud)

  private fun QueuedChapter.mark() =
    when (step) {
      DownloadStep.Queued -> DownloadMark(DownloadStatus.Queued)
      DownloadStep.Running -> DownloadMark(DownloadStatus.Running)
      DownloadStep.Paused -> DownloadMark(DownloadStatus.Paused, done)
      DownloadStep.Failed -> DownloadMark(DownloadStatus.Failed, problem = problem)
    }

  private fun line(now: QueueState): QueueLine? {
    if (now.items.isEmpty()) return null
    val failed = now.items.count { it.step == DownloadStep.Failed }
    val paused = now.items.count { it.step == DownloadStep.Paused }
    val left = now.items.size - failed - paused
    val doing =
      when {
        now.paused -> "Paused"
        now.offline -> "Waiting for a connection"
        else -> "Downloading"
      }
    return QueueLine(
      listOfNotNull(
        "$doing · ${chapters(left)} left".takeIf { left > 0 },
        "$paused paused".takeIf { paused > 0 },
        "$failed failed".takeIf { failed > 0 },
      ).joinToString(" · "),
      listOfNotNull(
        (if (now.paused) DownloadAction.ResumeAll else DownloadAction.PauseAll).takeIf { left > 0 },
        DownloadAction.RetryFailed.takeIf { failed > 0 },
        DownloadAction.CancelAll,
      ),
    )
  }

  override fun answer(yes: Boolean) {
    val asked = question.value
    question.value = null
    when {
      asked == null -> if (yes) places.move() else places.stay()
      yes -> asked.yes()
    }
  }

  override fun act(action: DownloadAction, chapter: String?) {
    // The page can change before the answer.
    val manga = details.value.manga
    val source = sources.value.chosen
    val key = manga?.let { source?.let { shelfKey(manga.id, source.id) } }
    val hash = chapter?.let(::chapterHash)
    val run = {
      when (action) {
        DownloadAction.Download -> if (manga != null && source != null) {
          val row = sources.value.run { next + chapters + earlier }.find { it.id == chapter }
          if (row != null) scope.launch { line.add(listOf(row.queued(manga.id, manga.title, source.id, source.name))) }
        }
        DownloadAction.Pause -> line.pause("$key/$hash")
        DownloadAction.Resume, DownloadAction.Retry -> line.resume("$key/$hash")
        DownloadAction.Cancel -> line.cancel(setOf("$key/$hash"))
        DownloadAction.Delete -> if (key != null && hash != null) delete(mapOf(key to setOf(hash)))
        DownloadAction.CancelManga -> cancel { it.shelf == key }
        DownloadAction.CancelAll -> cancel { true }
        DownloadAction.DeleteAll -> if (key != null) delete(mapOf(key to shelf.state.value[key].orEmpty().keys))
        DownloadAction.PauseAll -> line.pauseAll()
        DownloadAction.ResumeAll -> line.resumeAll()
        DownloadAction.RetryFailed -> line.retryFailed()
      }
      Unit
    }
    if (action.confirm == null) run() else question.value = Question(action.confirm, run)
  }

  private fun cancel(which: (QueuedChapter) -> Boolean) =
    line.cancel(line.state.value.items.filter(which).mapTo(HashSet()) { it.key })

  private fun delete(shelves: Map<String, Set<String>>) {
    scope.launch {
      try {
        for ((key, hashes) in shelves) shelf.remove(key, hashes)
      } catch (cancelled: CancellationException) {
        throw cancelled
      } catch (_: Exception) {
        mutableSaid.tryEmit("Couldn't delete the downloads")
      }
    }
  }

  private fun ChapterRow.queued(manga: Int, title: String, source: String, name: String) =
    QueuedChapter(
      manga, title, source, name, Chapter(id, this.title, number, scanlator, memo = memo),
      cover = details.value.manga?.takeIf { it.id == manga }?.cover,
    )

  override fun download(manga: Set<Int>, pick: DownloadPick): Job =
    scope.launch {
      store.loaded()
      line.loaded()
      val kept = store.state.value
      val names = allSources(installed.value).associate { it.id to it.name }
      val picked = mutableListOf<QueuedChapter>()
      var unmatched = 0
      var unopened = 0
      for (id in manga) {
        val match = kept.match(id)
        val name = match?.let { names[it.sourceId] }
        val title = titleOf(id)
        if (match == null || name == null || title == null) {
          unmatched++
          continue
        }
        val rows = match.manga?.let { files.listed(kept, id, match.sourceId, it.url, clock()) }
        if (rows.isNullOrEmpty()) {
          unopened++
          continue
        }
        val stored = shelf.state.value[shelfKey(id, match.sourceId)].orEmpty().keys
        picked += pick(rows, pick, progressOf(id), stored).map { it.queued(id, title, match.sourceId, name) }
      }
      val start: () -> Unit = {
        scope.launch {
          val count = line.add(picked)
          mutableSaid.tryEmit(
            if (manga.size == 1 && unopened == 1) "Open this manga once to load its chapters"
            else
              listOfNotNull(
                if (count > 0) "Downloading ${chapters(count)}" else "Nothing to download",
                "${counted(unmatched)} without a source".takeIf { unmatched > 0 },
                "${counted(unopened)} to open first".takeIf { unopened > 0 },
              ).joinToString(" · ")
          )
        }
      }
      if (pick != DownloadPick.All || picked.size <= MANY) start()
      else
        question.value =
          Question(
            Confirm(
              "Download ${chapters(picked.size)}?", "They take space on this device until you delete them.",
              confirm = "Download", cancel = "Cancel",
            ),
            start,
          )
    }

  override fun delete(manga: Set<Int>) {
    val ids = manga.mapTo(HashSet()) { "$it" }
    val gone = shelf.state.value.filterKeys { it.substringBefore('/') in ids }.mapValues { it.value.keys }
    if (gone.isEmpty()) {
      mutableSaid.tryEmit("No downloads here")
      return
    }
    val from = gone.keys.mapTo(HashSet()) { it.substringBefore('/') }.size
    val title = "Delete ${chapters(gone.values.sumOf { it.size })} from ${counted(from)}?"
    question.value = Question(delete(title, "Removes them from this device.")) { delete(gone) }
  }

  override fun saveTo(place: SaveTo) = places.saveTo(place)

  override fun keepFolder(picked: String) = places.keep(picked)

  override fun opened() {
    val now = clock()
    if (now - refreshed in 0..FRESH) return
    refreshed = now
    scope.launch { shelf.refresh() }
  }

  /** A downloaded chapter, to read; null for one that isn't. */
  suspend fun book(manga: Int, source: String, url: String): OpenChapter? {
    withTimeoutOrNull(FIRST_LOOK) { line.loaded() }
    val hash = chapterHash(url)
    if (shelf.state.value[shelfKey(manga, source)]?.containsKey(hash) != true) return null
    return engine.openPacked("$manga-$source-$hash") { checkNotNull(shelf.open(manga, source, url)) }
  }
}
