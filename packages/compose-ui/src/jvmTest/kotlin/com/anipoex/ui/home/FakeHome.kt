package com.anipoex.ui.home

import com.anipoex.shared.detail.SequelState
import com.anipoex.shared.detail.Sequels
import com.anipoex.shared.home.Home
import com.anipoex.shared.home.HomeSection
import com.anipoex.shared.home.HomeState
import kotlinx.coroutines.flow.MutableStateFlow

internal class FakeHome(vararg sections: HomeSection) : Home {
  override val state = MutableStateFlow(HomeState(sections.toList()))
  val asked = mutableListOf<String>()

  override fun opened() {
    asked += "opened"
  }

  override fun retry() {
    asked += "retry"
  }
}

internal class FakeSequels : Sequels {
  override val state = MutableStateFlow(SequelState())
  val asked = mutableListOf<String>()

  override fun hide(sequel: Int) {
    asked += "hide $sequel"
  }

  override fun show(sequels: List<Int>) {
    asked += "show $sequels"
  }
}
