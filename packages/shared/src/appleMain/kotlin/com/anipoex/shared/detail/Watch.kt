package com.anipoex.shared.detail

import com.anipoex.shared.tracking.ReadDates
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Details.watch(onChange: (DetailState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Details.readDates(manga: Int, onDone: (ReadDates) -> Unit) {
  MainScope().launch { onDone(readDates(manga)) }
}
