package com.anipoex.shared.library

enum class Publication(val label: String) {
  Releasing("Releasing"),
  Finished("Finished"),
  Hiatus("Hiatus"),
  NotYetReleased("Not yet released"),
  Cancelled("Cancelled"),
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
)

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

/** Its page on AniList. */
fun mangaUrl(manga: Int) = "https://anilist.co/manga/$manga"
