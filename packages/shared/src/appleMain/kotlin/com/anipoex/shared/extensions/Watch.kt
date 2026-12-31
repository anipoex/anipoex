package com.anipoex.shared.extensions

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Catalog.watch(onChange: (CatalogState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Catalog.watchProblems(onProblem: (String) -> Unit) {
  MainScope().launch { problems.collect(onProblem) }
}

fun Catalog.find(address: String, onFound: (FoundRepo) -> Unit) {
  MainScope().launch { onFound(find(address)) }
}

/** Swift 6 can't wait for a `Job` from the main actor. */
fun Catalog.refresh(onDone: () -> Unit) {
  MainScope().launch {
    refresh().join()
    onDone()
  }
}

fun ExtensionDns.watch(onChange: (Dns?) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun ExtensionDns.watchProblems(onProblem: (String) -> Unit) {
  MainScope().launch { problems.collect(onProblem) }
}
