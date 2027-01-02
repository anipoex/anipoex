package com.anipoex.shared.trackers

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Tracker.watch(onChange: (TrackerState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Tracker.watchSearch(onChange: (LinkSearch?) -> Unit) {
  MainScope().launch { search.collect(onChange) }
}

fun Tracker.watchChoice(onChange: (LinkChoice?) -> Unit) {
  MainScope().launch { choice.collect(onChange) }
}

fun Tracker.watchLinked(onLinked: (String) -> Unit) {
  MainScope().launch { linked.collect(onLinked) }
}
