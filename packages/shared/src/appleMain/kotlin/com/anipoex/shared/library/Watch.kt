package com.anipoex.shared.library

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Library.watch(onChange: (LibraryState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}
