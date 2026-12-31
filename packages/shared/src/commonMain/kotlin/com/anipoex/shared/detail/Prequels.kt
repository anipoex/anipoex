package com.anipoex.shared.detail

import com.anipoex.shared.anilist.graphql.MangaDetailQuery
import com.anipoex.shared.anilist.graphql.fragment.DateParts
import com.anipoex.shared.anilist.graphql.fragment.MangaPrequels
import com.anipoex.shared.anilist.graphql.type.MediaFormat
import com.anipoex.shared.anilist.graphql.type.MediaRelation
import com.anipoex.shared.anilist.graphql.type.MediaStatus
import com.anipoex.shared.anilist.graphql.type.MediaType
import com.anipoex.shared.library.work
import com.anipoex.shared.sources.Prequel
import com.anipoex.shared.sources.Season
import kotlin.time.Instant

/** How many prequels back a page may number on from. It also ends a loop in the relations. */
private const val DEPTH = 3

/** [stoppedAt] is the prequel with no total, which no page can be counted past. */
internal class Chain(val season: Season, val stoppedAt: Int? = null)

/** Its first possible day in ms; none without a year. */
internal fun DateParts.day(): Long? {
  val year = year ?: return null
  fun two(part: Int?) = "${part ?: 1}".padStart(2, '0')
  return Instant.parseOrNull("$year-${two(month)}-${two(day)}T00:00:00Z")?.toEpochMilliseconds()
}

/** In print, and no one-shot. */
private fun MangaPrequels.each(relation: MediaRelation) =
  relations?.edges.orEmpty().filter { it?.relationType == relation }.mapNotNull { it?.node }.filter {
    it.type == MediaType.MANGA && it.format != MediaFormat.NOVEL && it.format != MediaFormat.ONE_SHOT
  }

/** One that began after the manga did is a spin-off set earlier. */
private fun MangaPrequels.prequel(start: Long?) =
  each(MediaRelation.PREQUEL).find {
    val from = it.startDate?.dateParts?.day()
    start == null || from == null || from <= start
  }

/** The first to begin after the manga did; one from before is a spin-off. */
internal fun MangaPrequels.sequel(start: Long?): Sequel? =
  each(MediaRelation.SEQUEL)
    .map { Sequel(it.mangaWork.work(), it.startDate?.dateParts?.day()) }
    .filter { start == null || it.start == null || it.start >= start }
    .minByOrNull { it.start ?: Long.MAX_VALUE }

private fun MangaPrequels.Node.prequel(): Prequel? {
  val total = chapters?.takeIf { it > 0 } ?: return null
  val titles = listOf(title?.romaji, title?.english, title?.native) + synonyms.orEmpty()
  return Prequel(id, titles.filterNot { it.isNullOrEmpty() }.filterNotNull(), total, startDate?.dateParts?.day(), endDate?.dateParts?.day())
}

/** What came before [media], asking [next] for each prequel's own. */
internal suspend fun chain(media: MangaDetailQuery.Media, next: suspend (Int) -> MangaPrequels?): Chain {
  val start = media.startDate?.dateParts?.day()
  // While it runs, a total is AniList's guess or an old count.
  val total = media.mangaWork.chapters?.takeIf { it > 0 && media.mangaWork.status == MediaStatus.FINISHED }
  val sequel = true.takeIf { total != null && media.mangaPrequels.each(MediaRelation.SEQUEL).isNotEmpty() }
  val prequels = mutableListOf<Prequel>()
  fun chain(stoppedAt: Int? = null) = Chain(Season(start, total, sequel, prequels), stoppedAt)
  var node = media.mangaPrequels.prequel(start)
  while (node != null) {
    prequels += node.prequel() ?: return chain(node.id)
    if (prequels.size == DEPTH) break
    node = next(node.id)?.prequel(prequels.last().start)
  }
  return chain()
}
