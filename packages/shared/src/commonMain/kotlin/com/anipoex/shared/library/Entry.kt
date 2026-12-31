package com.anipoex.shared.library

import com.anipoex.shared.anilist.graphql.fragment.MangaTracking
import com.anipoex.shared.anilist.graphql.fragment.MangaWork
import com.anipoex.shared.anilist.graphql.type.MediaStatus
import com.anipoex.shared.tracking.FuzzyDay
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.Pending
import com.anipoex.shared.tracking.Relisting
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.shared.tracking.roughly
import com.anipoex.shared.tracking.whole

/** A manga, whoever reads it. */
internal class Work(
  val id: Int,
  val title: String?,
  val cover: String?,
  val color: String?,
  val publication: Publication?,
  val chapters: Int?,
  val english: String?,
  val romaji: String?,
  val native: String?,
  val synonyms: List<String>,
  val genres: List<String>,
) {
  /** Every title and synonym, in lower case. */
  val names = (listOf(title, english, romaji, native) + synonyms).filterNotNull().map { it.lowercase() }.distinct()

  val sortTitle = title?.let(::sortTitle)
}

/** A manga on the user's list. */
internal class Entry(
  val work: Work,
  val form: TrackingForm,
  /** AniList's id for the entry; null until it has one. */
  val key: Int?,
  val updatedAt: Int?,
  val createdAt: Int?,
  /** [form] with a day for the dates that miss a part, which it reads as none. */
  val dated: TrackingForm = form,
) {
  val item =
    mangaItem(work.id, work.title, work.cover, work.color, work.publication, form.progress, work.chapters)

  val id
    get() = work.id

  fun relisted(change: Relisting) =
    Entry(work, form.relisted(change), key, updatedAt, createdAt, dated.relisted(change))

  private fun TrackingForm.relisted(change: Relisting) = copy(lists = change.over(lists))
}

/** The lists deleted since the edit are left out: [names] are the account's now. */
internal fun Pending.over(form: TrackingForm, names: List<String>): TrackingForm {
  val edited = edits.over(form).run { copy(lists = names.filter { it in lists }) }
  return read?.over(edited) ?: edited
}

internal fun MangaWork.work() =
  Work(
    id = id,
    title = title?.userPreferred?.takeIf { it.isNotEmpty() },
    cover = coverImage?.large,
    color = coverImage?.color,
    publication = status?.shown(),
    chapters = chapters,
    english = title?.english,
    romaji = title?.romaji,
    native = title?.native,
    synonyms = synonyms.orEmpty().filterNotNull(),
    genres = genres.orEmpty().filterNotNull(),
  )

internal fun MangaTracking.entry(work: Work, names: List<String>): Entry {
  // Every custom list by name, true for those holding the entry.
  val held = (customLists as? Map<*, *>)?.filterValues { it == true }?.keys.orEmpty()
  val started = startedAt?.run { FuzzyDay(year, month, day) }
  val completed = completedAt?.run { FuzzyDay(year, month, day) }
  val form =
    TrackingForm(
      status = ListStatus.of(status),
      progress = progress ?: 0,
      score = score ?: 0.0,
      startedAt = started?.whole(),
      completedAt = completed?.whole(),
      repeat = repeat ?: 0,
      lists = names.filter { it in held },
    )
  return Entry(
    work = work,
    form = form,
    key = id,
    updatedAt = updatedAt,
    createdAt = createdAt,
    dated = form.copy(startedAt = started?.roughly(), completedAt = completed?.roughly()),
  )
}

internal val Publication.raw
  get() =
    when (this) {
      Publication.Releasing -> MediaStatus.RELEASING
      Publication.Finished -> MediaStatus.FINISHED
      Publication.Hiatus -> MediaStatus.HIATUS
      Publication.NotYetReleased -> MediaStatus.NOT_YET_RELEASED
      Publication.Cancelled -> MediaStatus.CANCELLED
    }

private fun MediaStatus.shown(): Publication? =
  when (this) {
    MediaStatus.RELEASING -> Publication.Releasing
    MediaStatus.FINISHED -> Publication.Finished
    MediaStatus.HIATUS -> Publication.Hiatus
    MediaStatus.NOT_YET_RELEASED -> Publication.NotYetReleased
    MediaStatus.CANCELLED -> Publication.Cancelled
    MediaStatus.UNKNOWN__ -> null
  }
