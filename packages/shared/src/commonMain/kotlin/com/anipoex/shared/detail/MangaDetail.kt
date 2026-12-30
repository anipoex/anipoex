package com.anipoex.shared.detail

import com.anipoex.shared.anilist.graphql.MangaDetailQuery
import com.anipoex.shared.anilist.graphql.type.MediaFormat
import com.anipoex.shared.community.Community
import com.anipoex.shared.community.PREVIEW
import com.anipoex.shared.community.Review
import com.anipoex.shared.community.community
import com.anipoex.shared.community.review
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.Work
import com.anipoex.shared.library.sortTitle
import com.anipoex.shared.library.work

/** One of a manga's names; [label] says which: "Romaji", "Native", "Also known as". */
data class TitleRow(val label: String, val title: String)

/** A manga's page, whoever reads it. */
data class MangaDetail(
  val id: Int,
  val title: String,
  val cover: String?,
  /** The cover's own color, as `#rrggbb`. */
  val color: String?,
  /** Wide art, which many lack. */
  val banner: String?,
  val status: Publication?,
  /** "Finished · 2020", or "Releasing · 2019" for the year it began. */
  val publication: String?,
  /** "Manhwa", "Light novel". */
  val kind: String?,
  val country: String?,
  val author: String?,
  /** Every name once, the shown one first. */
  val titles: List<TitleRow>,
  val genres: List<String>,
  val synopsis: String?,
  /** Null while AniList doesn't know the last chapter. */
  val total: Int?,
  /** Null while nothing is known of it. */
  val community: Community? = null,
  /** The most helpful [PREVIEW]; null while AniList hasn't said. */
  val reviews: List<Review>? = null,
)

/** What the library already knows, while AniList answers. */
internal fun Work.detail() =
  MangaDetail(
    id = id,
    title = title.orEmpty(),
    cover = cover,
    color = color,
    banner = null,
    status = publication,
    publication = publication?.label,
    kind = null,
    country = null,
    author = null,
    titles = titleRows(),
    genres = genres,
    synopsis = null,
    total = chapters?.takeIf { it > 0 },
  )

internal fun MangaDetailQuery.Media.detail(): MangaDetail {
  val work = mangaWork.work()
  val year =
    when (work.publication) {
      Publication.Finished -> endDate?.dateParts?.year
      Publication.Releasing -> startDate?.dateParts?.year
      else -> null
    }
  val country = COUNTRIES[countryOfOrigin?.toString()]
  return work
    .detail()
    .copy(
      banner = bannerImage,
      publication = joined(work.publication?.label, year?.toString()),
      kind = kind(format, country?.second),
      country = country?.first,
      author = staff?.author(),
      synopsis = description?.let(::plainText)?.takeIf { it.isNotEmpty() },
      community = community(),
      reviews = reviews?.nodes.orEmpty().mapNotNull { it?.mangaReview?.review() },
    )
}

private fun joined(vararg parts: String?) = parts.filterNotNull().joinToString(" · ").takeIf { it.isNotEmpty() }

private val COUNTRIES =
  mapOf("JP" to ("Japan" to "Manga"), "KR" to ("South Korea" to "Manhwa"), "CN" to ("China" to "Manhua"), "TW" to ("Taiwan" to "Manhua"))

private fun kind(format: MediaFormat?, ofCountry: String?): String? =
  when (format) {
    MediaFormat.NOVEL -> "Light novel"
    MediaFormat.ONE_SHOT -> "One shot"
    else -> ofCountry ?: "Manga".takeIf { format == MediaFormat.MANGA }
  }

/** By role, not first in the list: some titles bill the artist first. */
private fun MangaDetailQuery.Staff.author(): String? {
  val named = edges.orEmpty().filter { !it?.node?.name?.full.isNullOrEmpty() }
  return (named.find { it?.role.orEmpty().contains("story", ignoreCase = true) } ?: named.firstOrNull())?.node?.name?.full
}

internal fun Work.titleRows(): List<TitleRow> {
  val fields = listOf("English" to english, "Romaji" to romaji, "Native" to native)
  val shown = (fields.find { it.second == title }?.first ?: "Title") to title
  return (listOf(shown) + fields + synonyms.map { "Also known as" to it })
    .mapNotNull { (label, name) -> name?.takeIf { it.isNotBlank() }?.let { TitleRow(label, it) } }
    .distinctBy { sortTitle(it.title.trim()) }
}

private val BREAK = Regex("<br\\s*/?>", RegexOption.IGNORE_CASE)
private val TAG = Regex("<[^>]+>")
private val ENTITY = Regex("&(amp|lt|gt|quot|#039);")
private val ENTITIES = mapOf("amp" to "&", "lt" to "<", "gt" to ">", "quot" to "\"", "#039" to "'")
private val BLANKS = Regex("\n{3,}")

/** AniList's text is light HTML, so plain text loses nothing but its italics. */
internal fun plainText(html: String): String =
  html
    .replace(BREAK, "\n")
    .replace(TAG, "")
    .replace(ENTITY) { ENTITIES.getValue(it.groupValues[1]) }
    .replace(BLANKS, "\n\n")
    .trim()
