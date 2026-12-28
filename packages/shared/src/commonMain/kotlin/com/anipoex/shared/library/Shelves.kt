package com.anipoex.shared.library

import com.anipoex.shared.anilist.graphql.LibraryQuery
import com.anipoex.shared.anilist.graphql.type.MediaListStatus
import com.anipoex.shared.anilist.graphql.type.MediaStatus

/** A manga on the user's list. */
internal class Entry(
  val id: Int,
  val status: MediaListStatus?,
  val progress: Int,
  val updatedAt: Int?,
  val createdAt: Int?,
  /** Null when unscored, which AniList says with a 0. */
  val score: Double?,
  val title: String?,
  val names: List<String>,
  val cover: String?,
  val color: String?,
  val genres: List<String>,
  val publication: MediaStatus?,
  val chapters: Int?,
)

internal class Shelf(val list: MangaList, val entries: List<Entry>)

/** Every list of the library, statuses first, by its key. */
internal class Shelves(shelves: List<Shelf>) {
  private val byKey = shelves.associate { it.list.key to it.entries }
  val lists = shelves.map { it.list }

  operator fun get(key: String): List<Entry> = byKey[key].orEmpty()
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
  val title = media.title
  Entry(
    id = media.id,
    status = entry.status,
    progress = entry.progress ?: 0,
    updatedAt = entry.updatedAt,
    createdAt = entry.createdAt,
    score = entry.score?.takeIf { it > 0 },
    title = title?.userPreferred?.takeIf { it.isNotEmpty() },
    names =
      (listOf(title?.userPreferred, title?.english, title?.romaji, title?.native) + media.synonyms.orEmpty())
        .filterNotNull()
        .map { it.lowercase() }
        .distinct(),
    cover = media.coverImage?.large,
    color = media.coverImage?.color,
    genres = media.genres.orEmpty().filterNotNull(),
    publication = media.status,
    chapters = media.chapters,
  )
}
