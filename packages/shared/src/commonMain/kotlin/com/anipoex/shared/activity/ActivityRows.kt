package com.anipoex.shared.activity

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.downloads.DownloadStep
import com.anipoex.shared.downloads.QueueState
import com.anipoex.shared.downloads.QueuedChapter
import com.anipoex.shared.downloads.chapters
import com.anipoex.shared.downloads.firstOfItsSource
import com.anipoex.shared.library.Waiting
import com.anipoex.shared.sources.ReadingRun
import com.anipoex.shared.sources.Scan
import com.anipoex.shared.sources.SourceMark
import com.anipoex.shared.sources.SourceStep
import com.anipoex.shared.sync.SyncState
import com.anipoex.shared.timeAgo
import com.anipoex.shared.trackers.DIFFERS
import com.anipoex.shared.trackers.SITE
import com.anipoex.shared.trackers.Send
import com.anipoex.shared.trackers.TrackerState

enum class ActivityFilter(val title: String) {
  All("All"),
  Scans("Scans"),
  Downloads("Downloads"),
  Send("To send"),
  Sync("Sync"),
}

/** In the order they are shown. */
enum class ActivitySection(internal val filter: ActivityFilter, val note: String? = null) {
  Running(ActivityFilter.Scans),
  Next(ActivityFilter.Scans, "Each starts when the one before has 2 sources left"),
  Downloads(ActivityFilter.Downloads),
  Skipped(ActivityFilter.Scans, "Left out of the rest of this scan"),
  Entries(ActivityFilter.Send),
  Unsent(ActivityFilter.Send),
  Sync(ActivityFilter.Sync),
}

/** [short] is for a button beside what it acts on. */
enum class ActivityAction(val label: String, val destructive: Boolean = false, val short: String = label) {
  StopManga("Stop this manga", true, "Stop"),
  StopSource("Stop this source", true, "Stop"),
  StopAll("Stop all scans", true, "Stop all"),
  ScanNext("Scan next"),
  Remove("Remove from queue", true, "Remove"),
  Clear("Clear"),
  RetrySource("Retry"),
  RetrySources("Retry all"),
  MoveUp("Move up"),
  Pause("Pause"),
  Resume("Resume"),
  Retry("Retry"),
  Cancel("Cancel", true),
  CancelManga("Cancel this manga's downloads", true, "Cancel"),
  CancelAll("Cancel all downloads", true, "Cancel all"),
  PauseAll("Pause"),
  ResumeAll("Resume"),
  RetryFailed("Retry all"),
  Send("Retry"),
  /** Opens the account's page. */
  SignIn("Sign in"),
  /** Opens the tracking sheet, which asks which values to keep. */
  Choose("Choose"),
  Discard("Discard", true),
}

internal val DISCARDING =
  Confirm("Discard this progress?", null, confirm = "Discard", cancel = "Keep it", destructive = true)

data class ActivityRow(
  val id: String,
  val title: String,
  val line: String = "",
  /** Whose page it opens. */
  val manga: Int? = null,
  val cover: String? = null,
  /** 0 to 1. */
  val progress: Double? = null,
  /** Whether its own rows follow it; null for one that has none. */
  val open: Boolean? = null,
  /** Of the row above that is open. */
  val child: Boolean = false,
  /** In the queue, from 1. */
  val place: Int? = null,
  /** Of a manga's sources, or of the one it is. */
  val marks: List<SourceStep> = emptyList(),
  val problem: Boolean = false,
  val actions: List<ActivityAction> = emptyList(),
) {
  /** A tap opens the Sync page. */
  val isSync
    get() = id.startsWith(SYNC)
}

private const val SYNC = "sync/"

/** Before the manga, in the id of a change for the other site. */
internal const val ON_SITE = "mangaupdates/"

data class ActivityGroup(
  val section: ActivitySection,
  val title: String,
  val rows: List<ActivityRow>,
  val actions: List<ActivityAction> = emptyList(),
)

enum class StatusKind { Offline, Sending, Paused, Reading, Scans }

data class ActivityFigure(val label: String, val count: Int)

/** The most pressing of all that runs or waits, whatever the filter. */
data class ActivityStatus(
  val kind: StatusKind,
  val title: String,
  val line: String,
  val action: ActivityAction? = null,
  val progress: Double? = null,
  /** When it started, in ms. */
  val since: Long? = null,
  val figures: List<ActivityFigure> = emptyList(),
) {
  val started: String?
    get() = since?.let { "Started ${timeAgo(it / 1000).short}" }
}

/** Nothing anywhere, or nothing under the filter. */
enum class ActivityEmpty { All, Filter }

data class ActivityState(
  val filter: ActivityFilter = ActivityFilter.All,
  val counts: Map<ActivityFilter, Int> = emptyMap(),
  val status: ActivityStatus? = null,
  val groups: List<ActivityGroup> = emptyList(),
  /** Null until something is known, too. */
  val empty: ActivityEmpty? = null,
  /** There is something for [ActivityAction.StopAll]. */
  val scanning: Boolean = false,
)

/** What the number on Settings is. */
fun unsent(count: Int) = if (count == 1) "1 change not sent" else "$count changes not sent"

internal class Named(val title: String?, val cover: String?)

/** All that runs or waits. */
internal data class Underway(
  val scans: Map<Int, Scan> = emptyMap(),
  val run: ReadingRun? = null,
  /** From before its [run] is in order. */
  val reading: Boolean = false,
  val queue: QueueState = QueueState(),
  val progress: Map<String, Double> = emptyMap(),
  val waiting: List<Waiting> = emptyList(),
  val tracker: TrackerState = TrackerState(),
  val sync: SyncState = SyncState(),
  val offline: Boolean = false,
) {
  private val sending = waiting.count { !it.refused } + tracker.toSend.size
  private val downloading =
    queue.items.count { it.step == DownloadStep.Queued || it.step == DownloadStep.Running }

  fun label(): String =
    when {
      offline -> "Offline"
      sending > 0 -> "Sending $sending"
      queue.paused && downloading > 0 -> "Paused"
      scans.isNotEmpty() -> "${scans.size} running"
      downloading > 0 -> "$downloading downloading"
      else -> ""
    }

  /** [open] are the ids of the rows whose own are shown. */
  fun show(filter: ActivityFilter, open: Set<String>, named: (manga: Int) -> Named?): ActivityState {
    fun title(manga: Int) = named(manga)?.title ?: "Manga $manga"
    fun cover(manga: Int) = named(manga)?.cover

    fun ActivityRow.with(children: () -> List<ActivityRow>): List<ActivityRow> =
      if (id in open) listOf(copy(open = true)) + children() else listOf(copy(open = false))

    val running = scans.entries.flatMap { (manga, scan) ->
      val marks = scan.marks.values.toList()
      val done = marks.count { it.step > SourceStep.Scanning }
      val found = marks.count { it.step == SourceStep.Found }
      ActivityRow(
          "scan/$manga", title(manga), "$done/${marks.size} sources" + if (found > 0) " · $found found" else "",
          manga, cover(manga), if (marks.isEmpty()) 0.0 else done.toDouble() / marks.size,
          marks = marks.map { it.step }, actions = listOf(ActivityAction.StopManga),
        )
        .with { scan.marks.map { (source, mark) -> mark.row("scan/$manga/$source") } }
    }
    val next = run?.queue.orEmpty().filterNot { it.running }.mapIndexed { index, item ->
      val again = item.only?.size?.let { "Retry of $it source${if (it == 1) "" else "s"}" }
      ActivityRow(
        "next/${item.id}", title(item.manga), again.orEmpty(), item.manga, cover(item.manga), place = index + 1,
        actions = listOf(ActivityAction.ScanNext, ActivityAction.Remove),
      )
    }
    val shelves = queue.items.groupBy { it.shelf }
    val firsts = firstOfItsSource(queue.items)
    val downloads = shelves.flatMap { (shelf, items) ->
      val failed = items.count { it.step == DownloadStep.Failed }
      val first = items.first()
      ActivityRow(
          "downloads/$shelf", first.title,
          "${first.sourceName} · ${chapters(items.size)}" + if (failed > 0) " · $failed failed" else "",
          first.manga, cover(first.manga) ?: first.cover, items.sumOf { progress[it.key] ?: it.done } / items.size,
          actions = listOf(ActivityAction.CancelManga, ActivityAction.CancelAll),
        )
        .with { items.map { it.row(movable = it.step == DownloadStep.Queued && it.key !in firsts) } }
    }
    val skipped = run?.skipped.orEmpty().map { (source, missed) ->
      ActivityRow(
        "skipped/$source", missed.name, "In ${missed.manga.size} manga", actions = listOf(ActivityAction.RetrySource)
      )
    }
    val (refused, sends) = waiting.partition { it.refused }
    fun Waiting.row(line: String, vararg actions: ActivityAction) =
      ActivityRow(
        "send/$manga", title.ifEmpty { title(manga) }, line, manga, cover(manga), problem = this.refused,
        actions = actions.toList(),
      )
    fun Send.row(manga: Int, line: String, vararg actions: ActivityAction) =
      ActivityRow(
        "send/$ON_SITE$manga", title ?: title(manga), line, manga, cover(manga), problem = manga in tracker.stuck,
        actions = actions.toList() + ActivityAction.Discard,
      )
    val sendsThere = tracker.toSend.map { (manga, send) ->
      send.row(manga, if (send.remove) "Remove from your $SITE list" else "Send to $SITE")
    }
    val stuckThere = tracker.stuck.map { (manga, send) ->
      val error = send.error.orEmpty()
      when {
        tracker.expired -> send.row(manga, "Sign in to $SITE again", ActivityAction.SignIn)
        error == DIFFERS -> send.row(manga, error, ActivityAction.Choose)
        else -> send.row(manga, if (SITE in error) error else "$SITE: $error", ActivityAction.Send)
      }
    }
    val groups =
      listOf(
          group(ActivitySection.Running, "Running · ${scans.size}", running),
          group(ActivitySection.Next, "Up next · ${next.size}", next, ActivityAction.Clear),
          ActivityGroup(ActivitySection.Downloads, "Downloads · ${shelves.size}", downloads, queueActions()),
          group(ActivitySection.Skipped, "Skipped as slow", skipped, ActivityAction.RetrySources),
          group(
            ActivitySection.Entries, "To send · ${sends.size + sendsThere.size}",
            sends.map { it.row(it.change, ActivityAction.Discard) } + sendsThere,
          ),
          group(
            ActivitySection.Unsent, "Not sent",
            refused.map { it.row("AniList didn't accept this change", ActivityAction.Send, ActivityAction.Discard) } +
              stuckThere,
          ),
          group(ActivitySection.Sync, "Sync", syncs()),
        )
        .filter { it.rows.isNotEmpty() }
    val counts =
      mapOf(
        ActivityFilter.Scans to scans.size + next.size,
        ActivityFilter.Downloads to shelves.size,
        ActivityFilter.Send to waiting.size + tracker.waiting.size,
        ActivityFilter.Sync to syncs().size,
      )
    val status = status()
    val shown = groups.filter { filter == ActivityFilter.All || it.section.filter == filter }
    return ActivityState(
      filter,
      mapOf(ActivityFilter.All to counts.values.sum()) + counts,
      status,
      shown,
      when {
        groups.isEmpty() && status == null -> ActivityEmpty.All
        shown.isEmpty() -> ActivityEmpty.Filter
        else -> null
      },
      reading || scans.isNotEmpty(),
    )
  }

  private fun group(section: ActivitySection, title: String, rows: List<ActivityRow>, vararg actions: ActivityAction) =
    ActivityGroup(section, title, rows, actions.toList())

  private fun SourceMark.row(id: String) =
    ActivityRow(
      id, name, label(), child = true, marks = listOf(step), problem = step == SourceStep.Error,
      actions = listOf(ActivityAction.StopSource).takeIf { step <= SourceStep.Scanning }.orEmpty(),
    )

  private fun SourceMark.label() =
    when (step) {
      SourceStep.Waiting -> "Waiting"
      SourceStep.Scanning -> "Scanning"
      SourceStep.Found -> if (unread > 0) "+$unread" else "Found"
      SourceStep.NoMatch -> "No match"
      SourceStep.Error -> "Error"
      SourceStep.Skipped -> "Slow · skipped"
      SourceStep.Stopped -> "Stopped"
    }

  private fun QueuedChapter.row(movable: Boolean): ActivityRow {
    val line =
      when {
        step == DownloadStep.Running -> ""
        step == DownloadStep.Failed -> problem ?: "Failed"
        step == DownloadStep.Paused || queue.paused -> "Paused"
        else -> "Queued"
      }
    val own =
      when (step) {
        DownloadStep.Queued -> ActivityAction.MoveUp.takeIf { movable }
        DownloadStep.Running -> ActivityAction.Pause
        DownloadStep.Paused -> ActivityAction.Resume
        DownloadStep.Failed -> ActivityAction.Retry
      }
    return ActivityRow(
      "chapter/$key", called, line, progress = if (step == DownloadStep.Running) progress[key] ?: 0.0 else null,
      child = true, problem = step == DownloadStep.Failed, actions = listOfNotNull(own, ActivityAction.Cancel),
    )
  }

  private fun queueActions() =
    listOfNotNull(
      ActivityAction.RetryFailed.takeIf { queue.items.any { it.step == DownloadStep.Failed } },
      if (queue.paused) ActivityAction.ResumeAll else ActivityAction.PauseAll.takeIf { downloading > 0 },
      ActivityAction.CancelAll,
    )

  private fun syncs() =
    listOfNotNull(
      if (sync.account != null && (sync.busy || sync.waiting.isNotEmpty()))
        ActivityRow("${SYNC}gist", "GitHub gist", sync.status())
      else null,
      sync.folder?.takeIf { it.busy }?.let { ActivityRow("${SYNC}folder", "Sync folder", it.status()) },
    )

  private fun status(): ActivityStatus? =
    when {
      offline ->
        ActivityStatus(
          StatusKind.Offline, "You're offline", "Scans, downloads and changes wait until you're back online."
        )
      sending > 0 ->
        ActivityStatus(
          StatusKind.Sending, "Sending $sending change${if (sending == 1) "" else "s"}",
          "With no answer, they are tried again."
        )
      queue.paused && downloading > 0 ->
        ActivityStatus(StatusKind.Paused, "Downloads paused", "Paused by you", ActivityAction.ResumeAll)
      reading -> {
        val done = run?.done ?: 0
        val left = run?.queue.orEmpty().size
        val total = done + left
        ActivityStatus(
          StatusKind.Reading, "Reading scan", if (total == 0) "Starting…" else "$done of $total manga",
          progress = if (total == 0) 0.0 else done.toDouble() / total, since = run?.startedAt,
          figures =
            listOf(
              ActivityFigure("With new chapters", run?.withNew.orEmpty().size),
              ActivityFigure("Sources skipped", run?.skipped.orEmpty().size),
              ActivityFigure("Left", left),
            ),
        )
      }
      scans.isNotEmpty() ->
        ActivityStatus(
          StatusKind.Scans, "${scans.size} scan${if (scans.size == 1) "" else "s"} running",
          "Started from each manga's sources",
        )
      else -> null
    }
}
