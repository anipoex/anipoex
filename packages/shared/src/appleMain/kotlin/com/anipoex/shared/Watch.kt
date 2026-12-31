package com.anipoex.shared

import com.anipoex.shared.sources.Said
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.launch

/** Like `Session.watch`. */
fun Connection.watchSaid(onSaid: (Said) -> Unit) {
  MainScope().launch { said.collect(onSaid) }
}
