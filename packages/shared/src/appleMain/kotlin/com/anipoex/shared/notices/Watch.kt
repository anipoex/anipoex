package com.anipoex.shared.notices

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Notices.watch(onChange: (NoticeOptions?) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

/** Each is taken as it is given. */
fun Notices.watchOpening(onOpen: (Opening) -> Unit) {
  MainScope().launch {
    opening.filterNotNull().collect {
      taken()
      onOpen(it)
    }
  }
}
