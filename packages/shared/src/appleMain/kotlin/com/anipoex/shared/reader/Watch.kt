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

/** The address of a page's file, or null when it couldn't be had. */
fun Reader.image(index: Int, onDone: (String?) -> Unit) {
  MainScope().launch {
    val address =
      try {
        image(index)
      } catch (_: Exception) {
        null
      }
    onDone(address)
  }
}

fun Reader.reload(onDone: (Boolean) -> Unit) {
  MainScope().launch { onDone(reload()) }
}

/** What it returns gives up the wait. */
fun Reader.open(manga: Int, chapter: String, onDone: (Boolean) -> Unit): () -> Unit {
  val opening = MainScope().launch { onDone(open(manga, chapter)) }
  return { opening.cancel() }
}
