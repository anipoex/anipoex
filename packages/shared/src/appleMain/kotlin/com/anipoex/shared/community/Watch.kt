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

fun OpenThread.watchProblems(onProblem: (String) -> Unit) {
  MainScope().launch { problems.collect(onProblem) }
}

fun Threads.start(title: String, post: String, onDone: (ForumThread?) -> Unit) {
  MainScope().launch { onDone(start(title, post)) }
}
