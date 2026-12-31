package com.anipoex.shared.settings

import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/** Like `ActivityMonitor.look`. */
fun SettingsIndex.look(onChange: (Map<SettingsPage, String>) -> Unit): () -> Unit {
  val scope = MainScope()
  scope.launch { values.collect(onChange) }
  return { scope.cancel() }
}
