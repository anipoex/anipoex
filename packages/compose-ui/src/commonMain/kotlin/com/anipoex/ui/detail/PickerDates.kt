package com.anipoex.ui.detail

import com.anipoex.shared.tracking.Day
import kotlin.time.Instant

/** A date picker counts in UTC. Null for a day that no calendar has, as AniList can hold one. */
internal val Day.utcMillis: Long?
  get() {
    fun Int.digits(count: Int) = toString().padStart(count, '0')
    return Instant.parseOrNull("${year.digits(4)}-${month.digits(2)}-${day.digits(2)}T00:00:00Z")?.toEpochMilliseconds()
  }

internal fun utcDay(millis: Long): Day {
  val (year, month, day) = Instant.fromEpochMilliseconds(millis).toString().take(10).split('-').map(String::toInt)
  return Day(year, month, day)
}
