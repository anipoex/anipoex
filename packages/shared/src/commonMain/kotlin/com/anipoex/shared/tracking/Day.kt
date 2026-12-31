package com.anipoex.shared.tracking

import kotlin.time.Clock
import kotlinx.serialization.Serializable

private val MONTHS = listOf("Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec")

/** A calendar day, with no time zone; [month] goes from 1 to 12. */
@Serializable
data class Day(val year: Int, val month: Int, val day: Int) {
  val label
    get() = "${MONTHS[month - 1]} $day, $year"
}

/** The device's calendar day at that moment. */
internal expect fun localDay(epochSeconds: Long): Day

fun today(): Day = localDay(Clock.System.now().epochSeconds)
