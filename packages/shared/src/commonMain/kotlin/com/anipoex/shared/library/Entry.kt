package com.anipoex.shared.library

import com.anipoex.shared.anilist.graphql.fragment.MangaTracking
import com.anipoex.shared.anilist.graphql.fragment.MangaWork
import com.anipoex.shared.anilist.graphql.type.MediaStatus
import com.anipoex.shared.tracking.Edits
import com.anipoex.shared.tracking.FuzzyDay
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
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
) {
  val item =
    mangaItem(work.id, work.title, work.cover, work.color, work.publication, form.progress, work.chapters)

  val id
    get() = work.id
}

/** The lists deleted since the edit are left out: [names] are the account's now. */
internal fun Edits.over(form: TrackingForm, names: List<String>) =
  over(form).run { copy(lists = names.filter { it in lists }) }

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
  return Entry(
    work = work,
    form =
      TrackingForm(
        status = ListStatus.of(status),
        progress = progress ?: 0,
        score = score ?: 0.0,
        startedAt = startedAt?.run { FuzzyDay(year, month, day).whole() },
        completedAt = completedAt?.run { FuzzyDay(year, month, day).whole() },
        repeat = repeat ?: 0,
        lists = names.filter { it in held },
      ),
    key = id,
    updatedAt = updatedAt,
    createdAt = createdAt,
  )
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
