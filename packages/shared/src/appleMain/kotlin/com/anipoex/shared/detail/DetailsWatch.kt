package com.anipoex.shared.detail

import com.anipoex.shared.tracking.ReadDates
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Details.watch(onChange: (DetailState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

/** Swift 6 can't wait for a `Job` from the main actor. */
fun Details.refresh(onDone: () -> Unit) {
  MainScope().launch {
    retry()?.join()
    onDone()
  }
}

fun Details.readDates(manga: Int, onDone: (ReadDates) -> Unit) {
  MainScope().launch { onDone(readDates(manga)) }
}

fun Sequels.watch(onChange: (SequelState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}
