package com.anipoex.shared.session

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Swift can't collect a flow. Runs on the main thread for as long as the app does. */
fun Session.watch(onChange: (SessionState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}
