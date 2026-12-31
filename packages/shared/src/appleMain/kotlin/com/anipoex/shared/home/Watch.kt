package com.anipoex.shared.home

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Home.watch(onChange: (HomeState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun SavedHomeLayout.watch(onChange: (HomeLayout) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}
