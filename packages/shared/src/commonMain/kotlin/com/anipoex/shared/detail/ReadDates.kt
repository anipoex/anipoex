package com.anipoex.shared.detail

import com.anipoex.shared.anilist.graphql.fragment.ReadActivity
import com.anipoex.shared.tracking.ReadDates
import com.anipoex.shared.tracking.localDay

private const val COMPLETED = "completed"
private val FROM_ONE = Regex("1(\\s.*)?")

/**
 * The first read is the start only when it was chapter 1. A reread gives none:
 * the reads before an earlier Completed belong to that one.
 */
internal fun readDates(latest: List<ReadActivity>, earliest: List<ReadActivity>, rereading: Boolean): ReadDates {
  fun ReadActivity.reads() = !progress.isNullOrEmpty() || status == COMPLETED
  fun ReadActivity.day() = localDay(createdAt.toLong())
  val finish = latest.find { it.reads() }?.takeIf { it.progress != null }?.day()
  if (rereading || latest.any { it.status == COMPLETED }) return ReadDates(completedAt = finish)
  val first = earliest.find { it.reads() }?.takeIf { FROM_ONE.matches(it.progress.orEmpty()) }
  return ReadDates(startedAt = first?.day(), completedAt = finish)
}
