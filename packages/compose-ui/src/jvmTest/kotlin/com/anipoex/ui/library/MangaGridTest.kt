package com.anipoex.ui.library

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.lazy.grid.rememberLazyGridState
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.dp
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Selection
import com.anipoex.shared.library.TitlePosition
import com.anipoex.ui.downloads.DownloadsBadge
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue

@OptIn(ExperimentalTestApi::class)
class MangaGridTest {
  private var manga by mutableStateOf((1..4).map(::item))
  private var width by mutableStateOf(400)

  @Test fun aNewOrderSlidesInTheGrid() = slides(rows = false)

  @Test fun aNewOrderSlidesInTheRows() = slides(rows = true)

  /** A card that lags behind the divider would look loose. */
  @Test fun aResizeMovesTheCardsAtOnce() = list(rows = false) {
    width = 700
    mainClock.advanceTimeByFrame()
    val first = place()
    mainClock.advanceTimeBy(1_000)
    assertEquals(place(), first)
  }

  @Test fun aTitleOverTheCoverLeavesEvenGaps() = assertEquals(8f to 8f, gaps(TitlePosition.Over))

  @Test fun aTitleBelowNeedsMoreRoom() = assertEquals(8f to 20f, gaps(TitlePosition.Below))

  @Test
  fun aCardCountsItsNewChapters() {
    manga = listOf(item(1).copy(unread = 3), item(2).copy(unread = 0), item(3).copy(unread = 7, scanning = true))
    runComposeUiTest {
      setContent { Column { manga.forEach { NewsBadge(it) } } }
      onNodeWithText("3").assertExists()
      onNodeWithText("0").assertExists()
      onNodeWithText("7").assertDoesNotExist()
    }
  }

  @Test
  fun aCardCountsItsDownloads() = runComposeUiTest {
    setContent { Column { listOf(0, 7, 100).forEach { DownloadsBadge(it) } } }
    onNodeWithText("7").assertExists()
    onNodeWithText("0").assertDoesNotExist()
    onNodeWithText("100").assertDoesNotExist()
  }

  /** Between columns and between rows. */
  private fun gaps(title: TitlePosition): Pair<Float, Float> {
    var found = 0f to 0f
    list(rows = false, title) {
      val (first, beside, under) = (1..3).map {
        onNodeWithContentDescription("Spoken $it").fetchSemanticsNode().boundsInRoot
      }
      found = beside.left - first.right to under.top - first.bottom
    }
    return found
  }

  private fun slides(rows: Boolean) = list(rows) {
    val from = place()
    manga = manga.reversed()
    val steps =
      (1..60).map {
        mainClock.advanceTimeByFrame()
        place()
      }
    assertTrue(steps.last() != from, "it stayed at $from")
    val between = steps.distinct().count { it != from && it != steps.last() }
    assertTrue(between >= 5, "it jumped: $from, ${steps.distinct()}")
  }

  private fun ComposeUiTest.place(): Offset {
    waitForIdle()
    return onNodeWithContentDescription("Spoken 4").fetchSemanticsNode().positionInRoot
  }

  private val still = CardActions(Selection(), emptyList(), FakeScan(), {}) {}

  private fun list(
    rows: Boolean,
    title: TitlePosition = TitlePosition.Below,
    check: ComposeUiTest.() -> Unit,
  ) = runComposeUiTest {
    setContent {
      Box(Modifier.requiredSize(width.dp, 700.dp)) {
        if (rows) MangaRows(manga, width, { null }, still, rememberLazyListState()) {}
        else MangaGrid(manga, width, 2, title, { null }, still, rememberLazyGridState()) {}
      }
    }
    mainClock.advanceTimeBy(1_000)
    mainClock.autoAdvance = false
    check()
  }

  private fun item(id: Int) = MangaItem(id, "Manga $id", null, null, null, "c.$id", "Spoken $id", null)
}
