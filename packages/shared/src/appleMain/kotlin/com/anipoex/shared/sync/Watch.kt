package com.anipoex.shared.sync

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Sync.watch(onChange: (SyncState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Sync.watchSaid(onSaid: (String) -> Unit) {
  MainScope().launch { said.collect(onSaid) }
}

/** Swift 6 can't wait for a `Job` from the main actor. */
fun Sync.left(onDone: () -> Unit) {
  MainScope().launch {
    left()?.join()
    onDone()
  }
}
