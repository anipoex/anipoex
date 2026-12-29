package com.anipoex.shared.community

import kotlin.time.Clock
import kotlin.time.Instant

/** "5m ago", and how a screen reader says it: "5 minutes ago". */
data class Ago(val short: String, val spoken: String)

internal fun timeAgo(at: Long, now: Instant = Clock.System.now()): Ago {
  val minutes = (now.epochSeconds - at) / 60
  val hours = minutes / 60
  val days = hours / 24
  fun ago(count: Long, unit: String, word: String) =
    Ago("$count$unit ago", "$count $word${if (count == 1L) "" else "s"} ago")
  return when {
    minutes < 1 -> Ago("just now", "just now")
    hours < 1 -> ago(minutes, "m", "minute")
    days < 1 -> ago(hours, "h", "hour")
    days < 7 -> ago(days, "d", "day")
    days < 30 -> ago(days / 7, "w", "week")
    days < 365 -> ago(maxOf(1, days * 12 / 365), "mo", "month")
    else -> ago(days / 365, "y", "year")
  }
}
