package com.anipoex.ui.detail

import com.anipoex.shared.tracking.Day
import java.time.LocalDate
import kotlin.test.Test
import kotlin.test.assertEquals

class PickerDatesTest {
  @Test
  fun everyDayMatchesTheCalendar() {
    var date = LocalDate.of(1899, 12, 1)
    while (date.year < 2101) {
      val day = Day(date.year, date.monthValue, date.dayOfMonth)
      assertEquals(date.toEpochDay() * 86_400_000, day.utcMillis)
      assertEquals(day, utcDay(day.utcMillis!! + 1))
      date = date.plusDays(1)
    }
  }
}
