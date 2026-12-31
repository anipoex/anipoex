package com.anipoex.shared.tracking

import kotlin.time.Clock
import kotlin.time.Instant
import kotlinx.serialization.Serializable

private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** A calendar day, with no time zone; [month] goes from 1 to 12. */
@Serializable
data class Day(val year: Int, val month: Int, val day: Int) {
  val label
    get() = "${MONTHS[month - 1]} $day, $year"
}

/** Days since the first of 1970, so one after another differ by 1. */
internal val Day.number: Long
  get() {
    fun two(part: Int) = "$part".padStart(2, '0')
    return Instant.parse("$year-${two(month)}-${two(day)}T00:00:00Z").epochSeconds / 86_400
  }

/** The device's calendar day at that moment. */
internal expect fun localDay(epochSeconds: Long): Day

fun today(): Day = localDay(Clock.System.now().epochSeconds)
