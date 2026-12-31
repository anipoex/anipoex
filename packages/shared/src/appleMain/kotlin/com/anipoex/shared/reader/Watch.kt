package com.anipoex.shared.reader

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Reader.watch(onChange: (ReaderState?) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Reader.watchResume(onChange: (Resume?) -> Unit) {
  MainScope().launch { resume.collect(onChange) }
}

fun Reader.watchSaid(onSaid: (String) -> Unit) {
  MainScope().launch { said.collect(onSaid) }
}
