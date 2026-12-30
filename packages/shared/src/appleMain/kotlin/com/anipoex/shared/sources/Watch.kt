package com.anipoex.shared.sources

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Sources.watch(onChange: (SourcesState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Sources.watchProblems(onProblem: (String) -> Unit) {
  MainScope().launch { problems.collect(onProblem) }
}

fun Sources.watchSwitched(onSwitch: (Switched) -> Unit) {
  MainScope().launch { switched.collect(onSwitch) }
}

fun SourceSettings.watch(onChange: (SourceOptions) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

/** Swift 6 can't wait for a `Job` from the main actor. */
fun Sources.refresh(onDone: () -> Unit) {
  MainScope().launch {
    refresh().join()
    onDone()
  }
}

fun Sources.website(source: String, onFound: (String?) -> Unit) {
  MainScope().launch { onFound(website(source)) }
}
