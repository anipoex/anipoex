package com.anipoex.shared.detail

import com.anipoex.shared.Saved
import com.anipoex.shared.sync.SavedTable
import kotlin.time.Clock
import kotlinx.serialization.builtins.serializer

private const val HIDDEN = "hiddenAt"
private const val TOLD = "noticedAt"

/** When the user hid each sequel, and when a notice told of it, by `manga/hiddenAt` as it syncs. */
internal class SequelMarks(saved: Saved) : SavedTable<Long>(saved, "sequel-marks", Long.serializer()) {
  fun isHidden(sequel: Int) = "$sequel/$HIDDEN" in changes.value

  /** On any device. */
  fun wasTold(sequel: Int) = "$sequel/$TOLD" in changes.value

  fun hide(sequel: Int) = mark(sequel, HIDDEN)

  fun told(sequel: Int) = mark(sequel, TOLD)

  private fun mark(sequel: Int, what: String) =
    put { it + ("$sequel/$what" to Clock.System.now().toEpochMilliseconds()) }

  fun show(sequels: List<Int>) = put { it - sequels.map { id -> "$id/$HIDDEN" }.toSet() }
}
