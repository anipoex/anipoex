package com.anipoex.ui.downloads

import com.anipoex.shared.community.Confirm
import com.anipoex.shared.downloads.DownloadAction
import com.anipoex.shared.downloads.DownloadMark
import com.anipoex.shared.downloads.DownloadPick
import com.anipoex.shared.downloads.DownloadPlace
import com.anipoex.shared.downloads.DownloadStatus
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.downloads.DownloadsState
import com.anipoex.shared.downloads.QueueLine
import com.anipoex.shared.downloads.SaveTo
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

internal class FakeDownloads : Downloads {
  val asked = mutableListOf<String>()
  override val state = MutableStateFlow(DownloadsState(picks = DownloadPick.entries.associateWith { 1 }))
  override val progress = MutableStateFlow(emptyMap<String, Double>())
  override val queue = MutableStateFlow<QueueLine?>(null)
  override val place = MutableStateFlow(DownloadPlace(note = "No sync folder: they stay on this device"))
  override val asking = MutableStateFlow<Confirm?>(null)
  override val said = MutableSharedFlow<String>()

  /** Whether there is a folder to go back to. */
  var folder = false

  fun mark(chapter: String, status: DownloadStatus, done: Double = 0.0, problem: String? = null) {
    state.value = state.value.run { copy(marks = marks + (chapter to DownloadMark(status, done, problem))) }
  }

  override fun answer(yes: Boolean) {
    asked += "answer $yes"
    asking.value = null
  }

  override fun act(action: DownloadAction, chapter: String?) {
    asked += listOfNotNull(action, chapter).joinToString(" ")
  }

  override fun download(manga: Set<Int>, pick: DownloadPick): Job {
    asked += "download ${manga.joinToString()} $pick"
    return Job().apply { complete() }
  }

  override fun delete(manga: Set<Int>) {
    asked += "delete ${manga.joinToString()}"
  }

  override fun saveTo(place: SaveTo): Boolean {
    if (place == SaveTo.Folder && !folder) return false
    asked += "save to $place"
    return true
  }

  override fun keepFolder(picked: String): Job {
    asked += "keep $picked"
    return Job().apply { complete() }
  }

  override fun opened() = Unit
}
