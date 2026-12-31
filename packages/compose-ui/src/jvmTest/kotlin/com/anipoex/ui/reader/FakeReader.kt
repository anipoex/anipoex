package com.anipoex.ui.reader

import com.anipoex.shared.reader.Ending
import com.anipoex.shared.reader.Reader
import com.anipoex.shared.reader.ReaderState
import com.anipoex.shared.reader.Resume
import com.anipoex.shared.reader.Spot
import com.anipoex.shared.sources.ChapterRow
import java.awt.Color
import java.awt.image.BufferedImage
import java.io.File
import javax.imageio.ImageIO
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

/** A page of [height] on [width], red at its top half and blue below. */
internal fun picture(height: Int, width: Int = 100): String {
  val image = BufferedImage(width, height, BufferedImage.TYPE_INT_RGB)
  image.createGraphics().run {
    color = Color.RED
    fillRect(0, 0, width, height / 2)
    color = Color.BLUE
    fillRect(0, height / 2, width, height)
    dispose()
  }
  val file = File.createTempFile("page", ".png").apply { deleteOnExit() }
  ImageIO.write(image, "png", file)
  return file.toURI().toString()
}

internal class FakeReader(private val pages: List<suspend () -> String> = emptyList()) : Reader {
  override val resume = MutableStateFlow<Resume?>(null)
  override val state = MutableStateFlow<ReaderState?>(null)
  override val said = MutableSharedFlow<String>()
  override var spot = Spot()
  val asked = mutableListOf<String>()
  val spots = mutableListOf<Spot>()
  var reloads = true

  fun show(chapter: Int = 6, visit: Int = 1, ending: Ending? = null) {
    val row = ChapterRow("/$chapter", chapter.toDouble(), "Chapter $chapter", "", null, null)
    val opened = ReaderState(row, "One", "Chapter $chapter", pages.size, loading = false)
    state.value = opened.copy(visit = visit, next = "Load chapter ${chapter + 1}", ending = ending)
  }

  fun end(ending: Ending?) {
    state.value = state.value?.copy(ending = ending)
  }

  override fun open(chapter: String) {
    asked += "open $chapter"
  }

  /** Whether the source still has what is asked for. */
  var has = true

  override suspend fun open(manga: Int, chapter: String): Boolean {
    asked += "open $manga $chapter"
    return has
  }

  override fun next() {
    asked += "next"
  }

  override fun close() {
    asked += "close"
    state.value = null
  }

  override suspend fun image(index: Int): String = pages[index]()

  override suspend fun reload(): Boolean {
    asked += "reload"
    if (reloads) state.value = state.value?.run { copy(list = list + 1) }
    return reloads
  }

  override fun scrolled(spot: Spot) {
    spots += spot
  }

  override fun left() = Unit

  override fun ended() {
    asked += "ended"
  }

  override fun add() {
    asked += "add"
  }

  override fun notNow() {
    asked += "notNow"
  }

  override fun undo() {
    asked += "undo"
  }

  override fun clearPage() {
    asked += "clearPage"
  }
}
