package com.anipoex.shared.tracking

import java.util.Calendar
import java.util.GregorianCalendar

internal actual fun localDay(epochSeconds: Long): Day =
  GregorianCalendar().run {
    timeInMillis = epochSeconds * 1000
    Day(get(Calendar.YEAR), get(Calendar.MONTH) + 1, get(Calendar.DAY_OF_MONTH))
  }
