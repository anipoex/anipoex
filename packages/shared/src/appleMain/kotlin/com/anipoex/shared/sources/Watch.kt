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

fun Sources.watchSwitched(onSwitch: (Said) -> Unit) {
  MainScope().launch { switched.collect(onSwitch) }
}

fun LibraryScan.watch(onChange: (ScanProgress?) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun LibraryScan.watchSaid(onSaid: (Said) -> Unit) {
  MainScope().launch { said.collect(onSaid) }
}

fun LibraryScan.watchProblems(onProblem: (String) -> Unit) {
  MainScope().launch { problems.collect(onProblem) }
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

fun Sources.offset(source: String, onFound: (OffsetForm?) -> Unit) {
  MainScope().launch { onFound(offset(source)) }
}

fun Sources.website(source: String, page: String?, onFound: (String?) -> Unit) {
  MainScope().launch { onFound(website(source, page)) }
}
