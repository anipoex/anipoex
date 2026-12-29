package com.anipoex.shared.library

import com.anipoex.shared.anilist.graphql.LibraryQuery
import com.anipoex.shared.anilist.graphql.type.ScoreFormat
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.ScoreScale

/** The user's library as AniList last gave it. */
internal class Collection(
  val entries: List<Entry>,
  /** The custom lists' names as AniList has them, repeats too: an entry is in one by its position. */
  val account: List<String>,
  val scale: ScoreScale?,
) {
  val names = account.distinct()
  private val byManga by lazy { entries.associateBy { it.id } }

  fun find(manga: Int): Entry? = byManga[manga]

  /** Null takes the manga out. */
  fun with(manga: Int, entry: Entry?) =
    Collection(entries.filter { it.id != manga } + listOfNotNull(entry), account, scale)
}

/** Every list of the library, statuses first, by its key. */
internal class Shelves(entries: List<Entry>, names: List<String>) {
  private val byManga = entries.associateBy { it.id }
  private val byKey: Map<String, List<Entry>>
  val lists: List<MangaList>

  init {
    val byStatus = entries.groupBy { it.form.status }
    val shelves =
      ListStatus.entries.map { MangaList(it.key, it.label, byStatus[it].orEmpty().size) to byStatus[it].orEmpty() } +
        names.map { name ->
          val held = entries.filter { name in it.form.lists }
          MangaList("$CUSTOM$name", name, held.size) to held
        }
    lists = shelves.map { it.first }
    byKey = shelves.associate { (list, held) -> list.key to held }
  }

  operator fun get(key: String): List<Entry> = byKey[key].orEmpty()

  fun find(manga: Int): Entry? = byManga[manga]
}

/** Why a new list can't take [name], or null when it can. */
fun listNameError(name: String, names: List<String>): String? =
  when {
    name.isBlank() -> "Enter a name"
    names.any { it.equals(name.trim(), ignoreCase = true) } -> "You already have this list"
    else -> null
  }

/** Asked before deleting a custom list. */
fun leavingList(list: MangaList) =
  Confirm(
    "Delete “${list.title}”?",
    (if (list.count == 0) "" else "Its ${list.count} manga ${if (list.count == 1) "stays" else "stay"} on your list under their status. ") +
      "This also deletes it on AniList.",
    confirm = "Delete",
    cancel = "Cancel",
    destructive = true,
  )

/** AniList repeats an entry in each group that holds it. */
internal fun LibraryQuery.MediaListCollection.collection(): Collection {
  val options = user?.mediaListOptions
  val names = options?.mangaList?.customLists.orEmpty().filterNotNull()
  val entries =
    lists.orEmpty().flatMap { it?.entries.orEmpty() }.filterNotNull().distinctBy { it.mangaTracking.id }.mapNotNull {
      it.mangaTracking.entry(it.media?.mangaWork?.work() ?: return@mapNotNull null, names)
    }
  return Collection(entries.distinctBy { it.id }, names, options?.scoreFormat?.scale())
}

private fun ScoreFormat.scale(): ScoreScale? =
  when (this) {
    ScoreFormat.POINT_100 -> ScoreScale.Point100
    ScoreFormat.POINT_10_DECIMAL -> ScoreScale.Point10Decimal
    ScoreFormat.POINT_10 -> ScoreScale.Point10
    ScoreFormat.POINT_5 -> ScoreScale.Point5
    ScoreFormat.POINT_3 -> ScoreScale.Point3
    ScoreFormat.UNKNOWN__ -> null
  }
