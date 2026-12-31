package com.anipoex.shared.search

import com.anipoex.shared.anilist.graphql.MangaSearchQuery
import com.anipoex.shared.anilist.graphql.type.MediaFormat
import com.anipoex.shared.anilist.graphql.type.MediaSort
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.raw
import com.anipoex.shared.tracking.today
import com.apollographql.apollo.api.Optional

/** AniList has no manhwa or manhua: they are manga of another [Country]. */
enum class SearchFormat(val label: String, internal val raw: MediaFormat) {
  Manga("Manga", MediaFormat.MANGA),
  OneShot("One-shot", MediaFormat.ONE_SHOT),
}

enum class Country(val label: String, val code: String) {
  Japan("Japan", "JP"),
  Korea("South Korea", "KR"),
  China("China", "CN"),
  Taiwan("Taiwan", "TW"),
}

/** In AniList's order. */
enum class SearchSort(val label: String, internal val raw: MediaSort) {
  Relevance("Relevance", MediaSort.SEARCH_MATCH),
  Title("Title", MediaSort.TITLE_ROMAJI),
  Popularity("Popularity", MediaSort.POPULARITY_DESC),
  Score("Weighted Score", MediaSort.SCORE_DESC),
  Trending("Trending", MediaSort.TRENDING_DESC),
  Favorites("Favorites", MediaSort.FAVOURITES_DESC),
  Added("Date Added", MediaSort.ID_DESC),
  Released("Release Date", MediaSort.START_DATE_DESC),
}

/** Both ends count; one left out is open. */
data class Span(val min: Int?, val max: Int?)

/** What can be asked between two values, and how far its control goes. */
enum class SearchRange(val label: String, val min: Int) {
  Years("Years", 1940),
  Chapters("Chapters", 0),
  Volumes("Volumes", 0);

  /** The years reach the next one, for what is announced. */
  val max: Int
    get() =
      when (this) {
        Years -> today().year + 1
        Chapters -> 500
        Volumes -> 50
      }

  /** Between two values, in any order. A side at its end is open; null when both are. */
  fun span(one: Int, other: Int): Span? {
    val from = minOf(one, other).takeIf { it > min }
    val to = maxOf(one, other).takeIf { it < max }
    return if (from == null && to == null) null else Span(from, to)
  }

  /** "85–196 chapters", "From 2012", or "Any". */
  fun label(span: Span?): String {
    val (min, max) = span ?: return "Any"
    val years = this == Years
    val unit = if (years) "" else " ${label.lowercase()}"
    return when {
      min != null && max != null -> "$min–$max$unit"
      min != null -> if (years) "From $min" else "$min+$unit"
      else -> if (years) "Until $max" else "Up to $max$unit"
    }
  }
}

/** One that is on, and the search [without] it. */
data class ActiveFilter(val label: String, val without: SearchParams)

/** What is asked of AniList; with nothing chosen, every manga. */
data class SearchParams(
  val text: String = "",
  val genre: String? = null,
  val format: SearchFormat? = null,
  val status: Publication? = null,
  val country: Country? = null,
  /** Started that year. */
  val year: Int? = null,
  val years: Span? = null,
  val chapters: Span? = null,
  val volumes: Span? = null,
  /** The one picked; [order] is the one in effect. */
  val sort: SearchSort? = null,
  /** Only among what is suggested to the user, on the device. */
  val recommended: Boolean = false,
) {
  /** To the text, or as the suggestions are ranked. */
  private val relevant
    get() = text.isNotEmpty() || recommended

  val sorts: List<SearchSort>
    get() = if (relevant) SearchSort.entries else SearchSort.entries - SearchSort.Relevance

  val order: SearchSort
    get() = sort?.takeIf { it in sorts } ?: if (relevant) SearchSort.Relevance else SearchSort.Popularity

  operator fun get(range: SearchRange): Span? =
    when (range) {
      SearchRange.Years -> years
      SearchRange.Chapters -> chapters
      SearchRange.Volumes -> volumes
    }

  fun with(range: SearchRange, span: Span?): SearchParams =
    when (range) {
      SearchRange.Years -> copy(years = span)
      SearchRange.Chapters -> copy(chapters = span)
      SearchRange.Volumes -> copy(volumes = span)
    }

  /** Those of the filters' sheet. */
  val filters: List<ActiveFilter>
    get() =
      listOfNotNull(
        status?.let { ActiveFilter(it.label, copy(status = null)) },
        country?.let { ActiveFilter(it.label, copy(country = null)) },
        year?.let { ActiveFilter("$it", copy(year = null)) },
      ) +
        SearchRange.entries.mapNotNull { range ->
          this[range]?.let { ActiveFilter(range.label(it), with(range, null)) }
        }

  /** Those from outside the sheet too. */
  val removable: List<ActiveFilter>
    get() =
      listOfNotNull(
        ActiveFilter("For you", copy(recommended = false)).takeIf { recommended },
        genre?.let { ActiveFilter(it, copy(genre = null)) },
      ) + filters

  /** Without the sheet's. */
  fun unfiltered(): SearchParams = SearchParams(text, genre, format, sort = sort, recommended = recommended)
}

/** AniList's bounds leave their value out. A date is `YYYYMMDD`, with zeros for what isn't known. */
internal fun SearchParams.query(page: Int) =
  MangaSearchQuery(
    page = page,
    search = Optional.presentIfNotNull(text.ifEmpty { null }),
    genre = Optional.presentIfNotNull(genre),
    format = Optional.presentIfNotNull(format?.raw),
    country = Optional.presentIfNotNull(country?.code),
    status = Optional.presentIfNotNull(status?.raw),
    sort = Optional.present(listOf(order.raw)),
    startDateLike = Optional.presentIfNotNull(year?.let { "$it%" }),
    startDateGreater = Optional.presentIfNotNull(years?.min?.let { it * 10_000 - 1 }),
    startDateLesser = Optional.presentIfNotNull(years?.max?.let { (it + 1) * 10_000 }),
    chaptersGreater = Optional.presentIfNotNull(chapters?.min?.minus(1)),
    chaptersLesser = Optional.presentIfNotNull(chapters?.max?.plus(1)),
    volumesGreater = Optional.presentIfNotNull(volumes?.min?.minus(1)),
    volumesLesser = Optional.presentIfNotNull(volumes?.max?.plus(1)),
  )
