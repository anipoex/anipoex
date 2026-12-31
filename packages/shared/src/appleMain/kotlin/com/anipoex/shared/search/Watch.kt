package com.anipoex.shared.search

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun MangaSearch.watch(onChange: (SearchState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun MangaSearch.watchRecent(onChange: (List<String>) -> Unit) {
  MainScope().launch { recent.collect(onChange) }
}
