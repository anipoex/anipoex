package com.anipoex.shared.tracking

import com.anipoex.shared.Saved
import kotlinx.serialization.SerializationException
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** A date as AniList takes it: with no parts, it erases the one there. */
@Serializable internal data class FuzzyDay(val year: Int? = null, val month: Int? = null, val day: Int? = null)

/** A date missing any part reads as none: a picker has no day to point at. */
internal fun FuzzyDay.whole(): Day? =
  if (year != null && month in 1..12 && day != null) Day(year, month!!, day) else null

/** Some day within it, for one that only says its year or its month. */
internal fun FuzzyDay.roughly(): Day? = year?.let { copy(month = month ?: 1, day = day ?: 1).whole() }

/** The fields the user changed; null is one left alone. */
@Serializable
internal data class Edits(
  val status: ListStatus? = null,
  val progress: Int? = null,
  val score: Double? = null,
  val startedAt: FuzzyDay? = null,
  val completedAt: FuzzyDay? = null,
  /** The whole set, which a save replaces. */
  val lists: List<String>? = null,
) {
  fun over(form: TrackingForm) =
    form.copy(
      status = status ?: form.status,
      progress = progress ?: form.progress,
      score = score ?: form.score,
      startedAt = if (startedAt == null) form.startedAt else startedAt.whole(),
      completedAt = if (completedAt == null) form.completedAt else completedAt.whole(),
      lists = lists ?: form.lists,
    )

  operator fun plus(later: Edits) =
    Edits(
      later.status ?: status,
      later.progress ?: progress,
      later.score ?: score,
      later.startedAt ?: startedAt,
      later.completedAt ?: completedAt,
      later.lists ?: lists,
    )
}

/** An untouched date stays out: a partial one reads as none, and would be erased. */
internal fun edits(before: TrackingForm, after: TrackingForm): Edits {
  fun date(before: Day?, after: Day?) =
    if (before == after) null else after?.let { FuzzyDay(it.year, it.month, it.day) } ?: FuzzyDay()
  return Edits(
    status = after.status.takeIf { it != before.status },
    progress = after.progress.takeIf { it != before.progress },
    score = after.score.takeIf { it != before.score },
    startedAt = date(before.startedAt, after.startedAt),
    completedAt = date(before.completedAt, after.completedAt),
    lists = after.lists.takeIf { it.toSet() != before.lists.toSet() },
  )
}

/** The chapter the user read to, which only ever raises the progress. */
@Serializable
internal data class Read(val progress: Int, val total: Int?, val day: Day) {
  fun over(form: TrackingForm) =
    if (progress > form.progress) form.withProgress(progress, total, day, ReadDates()) else form
}

/** The manga on AniList before the change, to tell what it did when the answer is lost. */
@Serializable
internal data class Before(val title: String?, val status: ListStatus?, val progress: Int, val score: Double) {
  val form
    get() = TrackingForm(status, progress, score)
}

/** A change to a list entry that AniList doesn't have yet. */
@Serializable
internal data class Pending(
  val edits: Edits = Edits(),
  /** Goes over [edits]. */
  val read: Read? = null,
  val remove: Boolean = false,
  /** Creates the entry; without it, one deleted elsewhere stays deleted. */
  val add: Boolean = false,
  /** AniList turned it down: it waits for the user. */
  val refused: Boolean = false,
  /** A list was deleted, so the lists go out even if AniList seems to have them. */
  val resave: Boolean = false,
  /** Null for one on no list. */
  val before: Before? = null,
)

/** What it does to the entry as AniList has it, [before]; null for one it doesn't have. */
internal fun Pending.says(before: TrackingForm?, scale: ScoreScale?): String {
  if (remove) return "Removed from list"
  val after = edits.over(before ?: TrackingForm()).let { read?.over(it) ?: it }
  return listOfNotNull(
    "Added to list".takeIf { add && before == null },
    after.status?.label.takeIf { after.status != before?.status },
    (if (before == null) "Chapter ${after.progress}" else "Chapter ${before.progress} → ${after.progress}")
      .takeIf { after.progress != (before?.progress ?: 0) },
    edits.score?.let { "Score ${scale?.label(it) ?: it}" },
    "Start date".takeIf { after.startedAt != before?.startedAt },
    "Finish date".takeIf { after.completedAt != before?.completedAt },
    "Custom lists".takeIf { edits.lists != null },
  ).joinToString(" · ")
}

/** The custom list [from] about to be called [to], or deleted when that is null. */
@Serializable
internal data class Relisting(
  val from: String,
  val to: String?,
  /** The lists of each manga that a deletion moves on AniList. */
  val lists: Map<Int, List<String>>,
) {
  fun over(names: List<String>) = names.mapNotNull { if (it == from) to else it }
}

/** What a new entry starts from, whatever a removed one held. */
private val FRESH = Edits(progress = 0, score = 0.0, startedAt = FuzzyDay(), completedAt = FuzzyDay(), lists = emptyList())

/** The changes one account is waiting to send, by manga, kept on the device. */
internal class PendingChanges(private val saved: Saved, private val known: (manga: Int) -> Before? = { null }) {
  var viewer: Int? = null
    private set

  var all: Map<Int, Pending> = emptyMap()
    private set

  /** Kept until AniList's names say whether it happened. */
  var relisting: Relisting? = null
    set(value) {
      field = value
      viewer?.let { saved.write(relistingKey(it), Json.encodeToString(value)) }
    }

  /** Whether there is something to send or to find out. */
  val waits
    get() = relisting != null || all.values.any { !it.refused }

  operator fun get(manga: Int) = all[manga]

  /** Null while nobody is signed in: what an account left waiting stays its own. */
  fun open(viewer: Int?) {
    this.viewer = viewer
    all = viewer?.let { read<Map<Int, Pending>>(key(it)) }.orEmpty()
    relisting = viewer?.let { read<Relisting?>(relistingKey(it)) }
  }

  fun edit(manga: Int, edits: Edits, add: Boolean) = set(mapOf(manga to edited(manga, edits, add)))

  fun read(manga: Int, read: Read) =
    set(mapOf(manga to (all[manga] ?: Pending()).copy(read = read, refused = false)))

  /** Many at once, written down once. */
  fun edit(edits: Map<Int, Edits>) = set(edits.mapValues { (manga, edits) -> edited(manga, edits, add = false) })

  private fun edited(manga: Int, edits: Edits, add: Boolean): Pending {
    val before = all[manga]
    val from = if (before?.remove == true) FRESH else before?.edits ?: Edits()
    val next = from + edits
    // The status AniList would give it, so it shows before the answer.
    val status = next.status ?: ListStatus.Reading.takeIf { add }
    // A status picked over a last chapter read isn't Completed again by it.
    val read =
      before?.read?.takeIf { edits.progress == null }?.run { if (edits.status == null) this else copy(total = null) }
    return Pending(next.copy(status = status), read, add = add || before?.add == true, resave = before?.resave == true)
  }

  fun remove(manga: Int) = remove(listOf(manga))

  fun remove(manga: List<Int>) = set(manga.associateWith { repair(it)?.copy(remove = true) ?: Pending(remove = true) })

  fun refuse(manga: Int) = again(manga, refused = true)

  fun retry(manga: Int) = again(manga, refused = false)

  private fun again(manga: Int, refused: Boolean) {
    all[manga]?.let { set(mapOf(manga to it.copy(refused = refused))) }
  }

  /** The [relisting] happened: every change speaks of the lists as they are now. */
  fun relisted() {
    val change = relisting ?: return
    val moved = all.mapValues { (_, it) -> it.copy(edits = it.edits.copy(lists = it.edits.lists?.let(change::over))) }
    val resaved =
      change.lists
        .mapValues { (manga, lists) ->
          val kept = moved[manga] ?: Pending()
          // Lists picked meanwhile win. A refused removal stays so: the lists don't change it.
          val refused = kept.refused && kept.remove
          kept.copy(edits = kept.edits.copy(lists = kept.edits.lists ?: lists), refused = refused, resave = true)
        }
    keep(moved + resaved)
    relisting = null
  }

  fun drop(manga: Int) = keep(all - manga)

  /** What the user gives up on; a deleted list's repair still has to go out. */
  fun discard(manga: Int) {
    val repair = repair(manga)
    if (repair == null || repair == all[manga]?.copy(refused = false)) drop(manga) else set(mapOf(manga to repair))
  }

  private fun repair(manga: Int) =
    all[manga]?.takeIf { it.resave }?.let { Pending(Edits(lists = it.edits.lists), resave = true, before = it.before) }

  private fun set(changes: Map<Int, Pending>) =
    keep(all + changes.mapValues { (manga, it) -> it.copy(before = all[manga]?.before ?: known(manga)) })

  private fun keep(next: Map<Int, Pending>) {
    val viewer = viewer ?: return
    all = next
    saved.write(key(viewer), Json.encodeToString(all))
  }

  private fun key(viewer: Int) = "pending.$viewer"

  private fun relistingKey(viewer: Int) = "relisting.$viewer"

  private inline fun <reified T> read(key: String): T? =
    try {
      saved.read(key)?.let { Json.decodeFromString<T>(it) }
    } catch (_: SerializationException) {
      null
    }
}
