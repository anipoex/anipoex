package com.anipoex.shared.activity

import com.anipoex.shared.community.Confirm
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Until what it returns is called: Activity is kept up only while somebody looks. */
fun ActivityMonitor.look(onChange: (ActivityState) -> Unit): () -> Unit {
  val scope = MainScope()
  scope.launch { state.collect(onChange) }
  return { scope.cancel() }
}

/** Like `Session.watch`. */
fun ActivityMonitor.watchBadge(onChange: (Int) -> Unit) {
  MainScope().launch { badge.collect(onChange) }
}

fun ActivityMonitor.watchAsking(onChange: (Confirm?) -> Unit) {
  MainScope().launch { asking.collect(onChange) }
}

fun OngoingWork.watch(onChange: (List<Ongoing>) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}
