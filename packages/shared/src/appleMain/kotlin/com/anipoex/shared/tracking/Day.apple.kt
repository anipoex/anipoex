package com.anipoex.shared.tracking

import platform.Foundation.NSCalendar
import platform.Foundation.NSCalendarIdentifierGregorian
import platform.Foundation.NSCalendarUnitDay
import platform.Foundation.NSCalendarUnitMonth
import platform.Foundation.NSCalendarUnitYear
import platform.Foundation.NSDate
import platform.Foundation.dateWithTimeIntervalSince1970

internal actual fun localDay(epochSeconds: Long): Day {
  // Not the device's own calendar, which may be Buddhist or Japanese.
  val parts =
    NSCalendar(NSCalendarIdentifierGregorian)
      .components(
        NSCalendarUnitYear or NSCalendarUnitMonth or NSCalendarUnitDay,
        NSDate.dateWithTimeIntervalSince1970(epochSeconds.toDouble()),
      )
  return Day(parts.year.toInt(), parts.month.toInt(), parts.day.toInt())
}
