package com.anipoex.shared.downloads

import com.anipoex.shared.community.Confirm
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Downloads.watch(onChange: (DownloadsState) -> Unit) {
  MainScope().launch { state.collect(onChange) }
}

fun Downloads.watchProgress(onChange: (Map<String, Double>) -> Unit) {
  MainScope().launch { progress.collect(onChange) }
}

fun Downloads.watchQueue(onChange: (QueueLine?) -> Unit) {
  MainScope().launch { queue.collect(onChange) }
}

fun Downloads.watchPlace(onChange: (DownloadPlace) -> Unit) {
  MainScope().launch { place.collect(onChange) }
}

fun Downloads.watchAsking(onChange: (Confirm?) -> Unit) {
  MainScope().launch { asking.collect(onChange) }
}

fun Downloads.watchSaid(onSaid: (String) -> Unit) {
  MainScope().launch { said.collect(onSaid) }
}
