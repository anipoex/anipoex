package com.anipoex.shared.stats

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Like `ActivityMonitor.look`. */
fun Stats.look(onChange: (StatsState) -> Unit): () -> Unit {
  val scope = MainScope()
  scope.launch { state.collect(onChange) }
  return { scope.cancel() }
}
