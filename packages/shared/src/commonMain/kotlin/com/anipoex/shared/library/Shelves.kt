package com.anipoex.shared.library

import com.anipoex.shared.anilist.graphql.LibraryQuery
import com.anipoex.shared.anilist.graphql.type.MediaListStatus
import com.anipoex.shared.anilist.graphql.type.MediaStatus

/** A manga on the user's list. */
internal class Entry(
  val item: MangaItem,
  val status: MediaListStatus?,
  val progress: Int,
  val updatedAt: Int?,
  val createdAt: Int?,
  /** Null when unscored, which AniList says with a 0. */
  val score: Double?,
  val chapters: Int?,
  /** Every title and synonym, in lower case. */
  val names: List<String>,
  val genres: List<String>,
  val sortTitle: String?,
) {
  val id
    get() = item.id
}

internal class Shelf(val list: MangaList, val entries: List<Entry>)

/** Every list of the library, statuses first, by its key. */
internal class Shelves(shelves: List<Shelf>) {
  private val byKey = shelves.associate { it.list.key to it.entries }
  val lists = shelves.map { it.list }

  operator fun get(key: String): List<Entry> = byKey[key].orEmpty()

  fun find(manga: Int): MangaItem? = byKey.values.firstNotNullOfOrNull { list -> list.find { it.id == manga } }?.item
}

private val STATUSES =
  listOf(
    MediaListStatus.CURRENT to "Reading",
    MediaListStatus.PLANNING to "Planning",
    MediaListStatus.COMPLETED to "Completed",
    MediaListStatus.PAUSED to "Paused",
    MediaListStatus.DROPPED to "Dropped",
    MediaListStatus.REPEATING to "Rereading",
  )

/** AniList repeats an entry in each group that holds it: its status decides. */
internal fun LibraryQuery.Data.shelves(): Shelves {
  val groups = MediaListCollection?.lists.orEmpty().filterNotNull()
  val entries = groups.flatMap { it.manga() }.distinctBy { it.id }.associateBy { it.id }
  val byStatus = entries.values.groupBy { it.status }
  val names = MediaListCollection?.user?.mediaListOptions?.mangaList?.customLists.orEmpty().filterNotNull()

  fun shelf(key: String, title: String, manga: List<Entry>) = Shelf(MangaList(key, title, manga.size), manga)
  return Shelves(
    STATUSES.map { (status, title) -> shelf(status.rawValue, title, byStatus[status].orEmpty()) } +
      names.distinctBy { it.lowercase() }.map { name ->
        // A group's name comes back with its first letter capitalized.
        val held = groups.filter { it.isCustomList == true && it.name.equals(name, ignoreCase = true) }
        shelf("custom:$name", name, held.flatMap { it.manga() }.distinctBy { it.id })
      }
  )
}

private fun LibraryQuery.List.manga(): List<Entry> = entries.orEmpty().mapNotNull { entry ->
  val media = entry?.media ?: return@mapNotNull null
  val names = media.title
  val title = names?.userPreferred?.takeIf { it.isNotEmpty() }
  val progress = entry.progress ?: 0
  Entry(
    item =
      mangaItem(
        id = media.id,
        title = title,
        cover = media.coverImage?.large,
        color = media.coverImage?.color,
        publication = media.status?.shown(),
        read = progress,
        total = media.chapters,
      ),
    status = entry.status,
    progress = progress,
    updatedAt = entry.updatedAt,
    createdAt = entry.createdAt,
    score = entry.score?.takeIf { it > 0 },
    chapters = media.chapters,
    names =
      (listOf(title, names?.english, names?.romaji, names?.native) + media.synonyms.orEmpty())
        .filterNotNull()
        .map { it.lowercase() }
        .distinct(),
    genres = media.genres.orEmpty().filterNotNull(),
    sortTitle = title?.let(::sortTitle),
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
