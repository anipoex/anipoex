package com.anipoex.shared.community

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Reviews.watch(onChange: (Paged<Review>) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Threads.watch(onChange: (ThreadsState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun OpenThread.watch(onChange: (OpenThreadState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}
