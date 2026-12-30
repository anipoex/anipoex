package com.anipoex.ui.library

import com.anipoex.shared.sources.LibraryScan
import com.anipoex.shared.sources.Said
import com.anipoex.shared.sources.ScanProgress
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

/** Notes what it was asked for. */
internal class FakeScan : LibraryScan {
  override val state = MutableStateFlow<ScanProgress?>(null)
  override val said = MutableSharedFlow<Said>(extraBufferCapacity = 1)
  override val problems = MutableSharedFlow<String>(extraBufferCapacity = 1)

  val asked = mutableListOf<String>()

  override fun start(everything: Boolean, manga: Set<Int>?) {
    asked += "start ${manga ?: "Reading"}" + if (everything) " again" else ""
  }

  override fun scan(manga: Int, everything: Boolean) {
    asked += "scan $manga" + if (everything) " again" else ""
  }

  override fun stop() {
    asked += "stop"
  }

  override fun undo() {
    asked += "undo"
  }
}
