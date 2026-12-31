package com.anipoex.shared.community

import com.anipoex.shared.anilist.graphql.MangaDetailQuery
import com.anipoex.shared.anilist.graphql.fragment.MangaFigures
import com.anipoex.shared.anilist.graphql.type.MediaRankType
import com.anipoex.shared.library.CardStats
import com.anipoex.shared.tracking.ListStatus

/** AniList's own cut-offs, where its score faces change. */
enum class Band {
  Good,
  Fair,
  Poor;

  internal companion object {
    fun of(score: Int) = if (score >= 75) Good else if (score >= 60) Fair else Poor
  }
}

enum class FigureKind { Score, Members, TopRated, MostPopular, Favourites }

data class Figure(
  val kind: FigureKind,
  /** "72%", "120k", "#40". */
  val value: String,
  val label: String,
  /** What it counts. */
  val note: String,
  /** All of it, for a screen reader. */
  val spoken: String,
  /** Only of a score. */
  val band: Band? = null,
)

/** How many of its readers have it as [status]. */
data class Share(
  val status: ListStatus,
  /** 0 to 1, for the width of its bar. */
  val part: Double,
  /** "34%", rounded so that all of them add up to 100. */
  val percent: String,
)

/** What AniList's readers make of a manga; never empty. */
data class Community(val figures: List<Figure>, val shares: List<Share>) {
  val sharesSpoken: String
    get() = shares.joinToString { "${it.status.label} ${it.percent}" }
}

/** Null when AniList knows none of it. */
internal fun MangaDetailQuery.Media.community(): Community? {
  val known = mangaFigures
  val figures =
    listOfNotNull(
      known.weightedScore?.let {
        Figure(
          FigureKind.Score,
          "$it%",
          "Weighted score",
          "Members' scores, weighted by votes",
          "weighted score $it percent, members' scores weighted by votes",
          Band.of(it),
        )
      },
      counted(known.popularity, FigureKind.Members, "Members", "Have it on an AniList list"),
      known.best(),
      counted(favourites, FigureKind.Favourites, "Favourites", "Marked it as a favourite"),
    )
  val amounts = stats?.statusDistribution.orEmpty().associate { it?.status to (it?.amount ?: 0) }
  val shares = BAR.map { it to (amounts[it.raw] ?: 0) }.filter { it.second > 0 }.shares()
  return Community(figures, shares).takeIf { figures.isNotEmpty() || shares.isNotEmpty() }
}

private val BAR =
  listOf(ListStatus.Reading, ListStatus.Completed, ListStatus.Planning, ListStatus.Paused, ListStatus.Dropped)

private fun counted(count: Int?, kind: FigureKind, label: String, note: String): Figure? {
  val short = compactCount(count?.takeIf { it > 0 } ?: return null)
  return Figure(kind, short, label, note, "${spokenCount(short)} ${label.lowercase()}, ${note.lowercaseFirst()}")
}

private fun String.lowercaseFirst() = replaceFirstChar { it.lowercase() }

/** What a cover has room for. */
internal fun MangaFigures.stats(): CardStats {
  val rank = best()
  val members = popularity?.takeIf { it > 0 }?.let(::compactCount)
  val rated = rank?.kind == FigureKind.TopRated
  return CardStats(weightedScore?.let { "$it%" }, weightedScore?.let(Band::of), rank?.value, rated, members)
}

/** Of all time. Rated before popular on a tie; past the top 100 a rank doesn't help pick. */
private fun MangaFigures.best(): Figure? {
  val all = rankings.orEmpty().filterNotNull().filter { it.allTime == true && it.rank <= 100 }
  val best = all.minWithOrNull(compareBy({ it.rank }, { it.type != MediaRankType.RATED })) ?: return null
  val rated = best.type == MediaRankType.RATED
  val label = if (rated) "Top rated" else "Most popular"
  return Figure(
    if (rated) FigureKind.TopRated else FigureKind.MostPopular,
    "#${best.rank}",
    label,
    "#${best.rank} of all time on AniList",
    "${label.lowercase()}, number ${best.rank} of all time on AniList",
  )
}

/** "950", "1.2k", "120k", "1.2M", rounded down. */
internal fun compactCount(count: Int): String {
  fun short(unit: Int, letter: String): String {
    val whole = count / unit
    val tenth = count % unit * 10L / unit
    return if (whole < 10 && tenth > 0) "$whole.$tenth$letter" else "$whole$letter"
  }
  return when {
    count >= 1_000_000 -> short(1_000_000, "M")
    count >= 1_000 -> short(1_000, "k")
    else -> "$count"
  }
}

internal fun spokenCount(short: String) = short.replace("k", " thousand").replace("M", " million")

private fun List<Pair<ListStatus, Int>>.shares(): List<Share> {
  val total = sumOf { it.second.toLong() }.toDouble()
  val parts = map { it.second / total }
  return zip(roundTo100(parts)) { (status, amount), percent ->
    Share(status, amount / total, if (percent == 0) "<1%" else "$percent%")
  }
}

/** Whole percentages that add up to 100: the largest remainders round up. */
internal fun roundTo100(parts: List<Double>): List<Int> {
  val whole = parts.map { (it * 100).toInt() }
  val up = parts.indices.sortedByDescending { parts[it] * 100 - whole[it] }.take(100 - whole.sum()).toSet()
  return whole.mapIndexed { index, percent -> if (index in up) percent + 1 else percent }
}
