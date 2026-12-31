package com.anipoex.shared.library

import com.anipoex.shared.community.Band
import com.anipoex.shared.community.spokenCount
import com.anipoex.shared.sources.News

enum class Publication(val label: String) {
  Releasing("Releasing"),
  Finished("Finished"),
  Hiatus("Hiatus"),
  NotYetReleased("Not yet released"),
  Cancelled("Cancelled"),
}

/** What AniList's readers think of a manga; null for what isn't known. */
data class CardStats(
  /** "72%". */
  val score: String?,
  val band: Band?,
  /** "#12" of all time, of the best [rated] or else of the most popular. */
  val rank: String?,
  val rated: Boolean,
  /** The lists that hold it: "338k". */
  val members: String?,
) {
  internal val spoken
    get() =
      listOfNotNull(
        rank?.let { "number ${it.drop(1)} ${if (rated) "top rated" else "most popular"}" },
        score?.let { "score ${it.dropLast(1)} percent" } ?: "no score",
        members?.let { "${spokenCount(it)} members" },
      )
}

/** What a card or a row shows. */
data class MangaItem(
  val id: Int,
  val title: String,
  val cover: String?,
  /** The cover's own color, as `#rrggbb`. */
  val color: String?,
  val publication: Publication?,
  /** `c.12/40`, or `c.12` while the total is unknown. */
  val progress: String,
  /** What a screen reader says for the whole card. */
  val spoken: String,
  /** The share read, 0 to 1. */
  val fraction: Float?,
  /** Chapters to read in its source; null when unknown. */
  val unread: Int? = null,
  /** Up to date in its source, while another one has more. */
  val ahead: Boolean = false,
  /** Its sources are being read. */
  val scanning: Boolean = false,
  /** Chapters downloaded, from every source. */
  val downloaded: Int = 0,
  /** In the catalog's cards, which show it instead of what the user read. */
  val stats: CardStats? = null,
  /** In the catalog, whether AniList has it in the user's lists. */
  val listed: Boolean = false,
  /** In the catalog, the largest cover AniList has. */
  val art: String? = null,
) {
  internal fun with(news: News): MangaItem {
    if (news.unread == null && !news.scanning && news.downloaded == 0) return this
    val ahead = news.ahead.takeIf { it > 0 && news.unread == 0 }
    val said =
      listOfNotNull(
        spoken,
        news.unread?.let { if (it == 0) "up to date" else "$it unread" },
        ahead?.let { "another source has $it more ${if (it == 1) "chapter" else "chapters"}" },
        "${news.downloaded} downloaded".takeIf { news.downloaded > 0 },
        "scanning sources".takeIf { news.scanning },
      )
    return copy(
      spoken = said.joinToString(), unread = news.unread, ahead = ahead != null, scanning = news.scanning,
      downloaded = news.downloaded,
    )
  }
}

internal fun mangaItem(
  id: Int,
  title: String?,
  cover: String?,
  color: String?,
  publication: Publication?,
  read: Int,
  total: Int?,
): MangaItem {
  val known = total?.takeIf { it > 0 }
  val said = if (known == null) "$read chapters read" else "$read of $known chapters read"
  return MangaItem(
    id = id,
    title = title.orEmpty(),
    cover = cover,
    color = color,
    publication = publication,
    progress = if (known == null) "c.$read" else "c.$read/$known",
    spoken = listOfNotNull(title, publication?.label, said).joinToString(", "),
    fraction = known?.let { (read.toFloat() / it).coerceAtMost(1f) },
  )
}

/** A manga of the catalog, whoever reads it. */
internal fun Work.item(stats: CardStats, listed: Boolean, art: String?): MangaItem {
  val said = listOfNotNull(title, publication?.label) + stats.spoken
  return MangaItem(
    id = id,
    title = title.orEmpty(),
    cover = cover,
    color = color,
    publication = publication,
    progress = "",
    spoken = said.joinToString(),
    fraction = null,
    stats = stats,
    listed = listed,
    art = art,
  )
}

/** Its page on AniList. */
fun mangaUrl(manga: Int) = "https://anilist.co/manga/$manga"
