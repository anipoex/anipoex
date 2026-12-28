package com.anipoex.shared.library

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Library.watch(onChange: (LibraryState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun SavedListOptions.watch(onChange: (ListOptions) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Library.watchProblems(onProblem: (String) -> Unit) {
  MainScope().launch { problems.collect(onProblem) }
}

fun Library.createList(name: String, onDone: (problem: String?) -> Unit) {
  MainScope().launch { onDone(createList(name)) }
}

/** Swift 6 can't wait for a `Job` from the main actor. */
fun Library.refresh(onDone: () -> Unit) {
  MainScope().launch {
    refresh().join()
    onDone()
  }
}
