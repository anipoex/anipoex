package com.anipoex.ui.activity

import com.anipoex.shared.activity.ActivityMonitor
import com.anipoex.shared.activity.ActivityAction
import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.activity.ActivityState
import com.anipoex.shared.community.Confirm
import kotlinx.coroutines.flow.MutableStateFlow

/** Notes what it was asked for. */
internal class FakeActivity(start: ActivityState = ActivityState()) : ActivityMonitor {
  override val state = MutableStateFlow(start)
  override val label = MutableStateFlow("")
  override val badge = MutableStateFlow(0)
  override val asking = MutableStateFlow<Confirm?>(null)
  val asked = mutableListOf<String>()

  override fun filter(filter: ActivityFilter) {
    asked += "filter $filter"
  }

  override fun toggle(row: String) {
    asked += "toggle $row"
  }

  override fun act(action: ActivityAction, row: String?) {
    asked += listOfNotNull(action, row).joinToString(" ")
  }

  override fun answer(yes: Boolean) {
    asked += "answer $yes"
    asking.value = null
  }
}
