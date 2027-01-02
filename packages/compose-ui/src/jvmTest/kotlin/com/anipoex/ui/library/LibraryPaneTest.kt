package com.anipoex.ui.library

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertTextContains
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasScrollToIndexAction
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.performMouseInput
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.test.requestFocus
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.test.swipeDown
import androidx.compose.ui.test.swipeUp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.height
import androidx.compose.ui.unit.width
import com.anipoex.shared.Saved
import com.anipoex.shared.layout.PanePreset
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.layout.Shown
import com.anipoex.shared.library.Held
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.ListOptions
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.MangaList
import com.anipoex.shared.library.Picked
import com.anipoex.shared.library.PickedList
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.library.SortBy
import com.anipoex.shared.library.TitlePosition
import com.anipoex.shared.library.Tri
import com.anipoex.shared.session.SessionState
import com.anipoex.shared.session.Viewer
import com.anipoex.shared.sources.ScanProgress
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.ui.Shortcut
import com.anipoex.ui.downloads.FakeDownloads
import com.anipoex.ui.trackers.FakeTracker
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertTrue
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

private fun manga(id: Int, title: String = "Manga $id") =
  MangaItem(id, title, null, "#336699", null, "c.12/40", "$title, 12 of 40 chapters read", 0.3f)

internal class FakeLibrary(count: Int, private var names: List<String> = emptyList()) : Library {
  var manga = (1..count).map(::manga)
  override val state = MutableStateFlow(loaded(count, 1))

  private fun loaded(count: Int, revision: Int) =
    LibraryState(
      listOf(MangaList("CURRENT", "Reading", count), MangaList("PLANNING", "Planning", 0)) +
        names.map { MangaList("custom:$it", it, 12) },
      revision = revision,
      names = names,
    )

  fun answer(manga: List<MangaItem>) {
    this.manga = manga
    state.value = loaded(manga.size, state.value.revision + 1)
  }

  var refreshes = 0

  override fun refresh(): Job {
    refreshes++
    return Job().apply { complete() }
  }

  override fun opened() = null

  override fun genres(list: String) = if (list == "CURRENT") listOf("Action", "Drama") else emptyList()

  override fun browse(list: String, search: String, genre: String?, options: ListOptions) =
    if (list != "CURRENT" || options.started == Tri.Exclude || options.unread == Tri.Include) emptyList()
    else manga.filter { search in it.title }.let { if (options.ascending) it else it.reversed() }

  override fun tracking(manga: Int) = null

  /** Why the lists can't change, and what an answer waits for. */
  var listProblem: String? = null
  var listAnswer: Job = Job().apply { complete() }

  private suspend fun lists(names: List<String>): String? {
    listAnswer.join()
    if (listProblem == null) {
      this.names = names
      answer(manga)
    }
    return listProblem
  }

  override suspend fun createList(name: String) = lists(names + name.trim())

  override fun save(manga: Int, before: TrackingForm, after: TrackingForm) = null

  override fun remove(manga: Int) = null

  override suspend fun renameList(from: String, to: String) = lists(names.map { if (it == from) to.trim() else it })

  override suspend fun deleteList(name: String) = lists(names - name)

  /** The manga of each custom list, by its key. */
  val held = mutableMapOf<String, Set<Int>>()

  override fun ids(list: String) = if (list == "CURRENT") manga.map { it.id }.toSet() else held[list].orEmpty()

  /** What was asked of the picked manga. */
  val asked = mutableListOf<String>()

  override fun picked(manga: Set<Int>) =
    Picked(manga.size, ListStatus.Reading, listOf(PickedList("Best", Held.Some), PickedList("Later", Held.All)))

  override fun setStatus(manga: Set<Int>, status: ListStatus, today: Day): Job? {
    asked += "$status ${manga.sorted()}"
    answer(this.manga.filter { it.id !in manga })
    return null
  }

  override fun setList(manga: Set<Int>, list: String, holds: Boolean): Job? {
    asked += "$list $holds ${manga.sorted()}"
    return null
  }

  override fun remove(manga: Set<Int>): Job? {
    asked += "remove ${manga.sorted()}"
    return null
  }

  override fun retry(manga: Int) = null

  override fun discard(manga: Int) = Unit

  override val problems = MutableSharedFlow<String>()
}

internal class NoMemory : Saved {
  override fun read(key: String) = null

  override fun write(key: String, value: String) = Unit
}

@OptIn(ExperimentalTestApi::class)
class LibraryPaneTest {
  private val options = SavedListOptions(NoMemory())
  private val scan = FakeScan()
  private val shortcuts = MutableSharedFlow<Shortcut>(extraBufferCapacity = 1)
  private var panes by mutableStateOf(Panes(412, compact = true))
  private var session by mutableStateOf<SessionState>(SessionState.SignedIn(Viewer(7, "Reader", null)))

  private fun app(library: FakeLibrary = FakeLibrary(2_000), check: ComposeUiTest.(FakeLibrary) -> Unit) =
    runComposeUiTest {
      val model = LibraryModel(library, options, scan, FakeDownloads(), FakeTracker(), shortcuts) {}
      setContent {
        Box(Modifier.requiredSize(panes.width.dp, 800.dp)) { LibraryPane(model, session, panes) { panes = it } }
      }
      settle()
      check(library)
    }

  /** The list is worked out on another thread. */
  private fun ComposeUiTest.settle() {
    waitForIdle()
    Thread.sleep(100)
    waitForIdle()
  }

  private val ComposeUiTest.cards
    get() = onAllNodes(hasContentDescription("chapters read", substring = true)).fetchSemanticsNodes()

  private fun ComposeUiTest.scrollTo(id: Int) {
    onNode(hasScrollToIndexAction() and scrollsDown)
      .performScrollToNode(hasContentDescription("Manga $id, 12 of 40 chapters read"))
    waitForIdle()
  }

  private val scrollsDown =
    SemanticsMatcher("scrolls down") { SemanticsProperties.VerticalScrollAxisRange in it.config }

  private val ComposeUiTest.firstTitle
    get() =
      cards.minWith(compareBy({ it.boundsInRoot.top }, { it.boundsInRoot.left })).config[
          SemanticsProperties.ContentDescription].single().substringBefore(',')

  private fun ComposeUiTest.card(id: Int) = onNodeWithContentDescription("Manga $id, 12 of 40 chapters read")

  @Test
  fun composesOnlyVisibleManga() = app {
    assertTrue(cards.size in 4..60, "${cards.size} cards")
    scrollTo(1_500)
    assertTrue(cards.size in 4..60, "${cards.size} cards")
  }

  @Test
  fun aCardSaysItsProgress() = app { card(1).assertIsDisplayed() }

  @Test
  fun aNewSortStartsAtTheTop() = app {
    scrollTo(900)
    options.set(options.state.value.sortedBy(SortBy.Title))
    waitUntil(timeoutMillis = 5_000) { firstTitle == "Manga 2000" }
  }

  @Test
  fun aRefreshKeepsThePosition() = app { library ->
    scrollTo(900)
    val first = firstTitle
    library.answer(listOf(manga(5_000, "New")) + library.manga)
    settle()
    onNodeWithContentDescription("$first,", substring = true).assertIsDisplayed()
  }

  @Test
  fun theOpenMangaSurvivesAFilter() = app {
    panes = Panes(963)
    settle()
    card(1).performClick()
    assertEquals(1, panes.manga)
    options.set(ListOptions(started = Tri.Exclude))
    settle()
    onNodeWithText("No manga match these filters.").assertIsDisplayed()
    assertEquals(1, panes.manga)
    onNodeWithText("Clear filters").performClick()
    settle()
    card(1).assertIsDisplayed()
  }

  @Test
  fun searchFindsAndSaysWhenNothingMatches() = app(FakeLibrary(30)) {
    onNode(hasSetTextAction()).performTextInput("Manga 30")
    mainClock.advanceTimeBy(200)
    settle()
    assertEquals(1, cards.size)
    onNode(hasSetTextAction()).performTextInput("x")
    mainClock.advanceTimeBy(200)
    settle()
    onNodeWithText("Nothing here").assertIsDisplayed()
  }

  @Test
  fun eachStateSaysWhatToDo() = app { library ->
    library.state.value = LibraryState(failed = true)
    settle()
    onNodeWithText("Retry").assertIsDisplayed()
    library.state.value = LibraryState(loading = true, failed = true)
    settle()
    onNodeWithText("Retry").assertDoesNotExist()
    library.state.value = LibraryState()
    settle()
    onNodeWithText("Sign in").assertIsDisplayed()
    session = SessionState.SignedOut("AniList ended this session. Sign in again.")
    settle()
    onNodeWithText("AniList ended this session. Sign in again.").assertIsDisplayed()
  }

  @Test
  fun anotherAccountStartsAfresh() = runComposeUiTest {
    val library = FakeLibrary(30)
    val model = LibraryModel(library, options, scan, FakeDownloads(), FakeTracker(), shortcuts) {}
    var away by mutableStateOf(false)
    setContent {
      val kept = rememberSaveableStateHolder()
      Box(Modifier.requiredSize(412.dp, 800.dp)) {
        if (!away) kept.SaveableStateProvider("manga") { LibraryPane(model, session, panes) { panes = it } }
      }
    }
    settle()
    onNode(hasSetTextAction()).performTextInput("Manga 30")
    away = true
    waitForIdle()
    away = false
    settle()
    onNode(hasSetTextAction()).assertTextContains("Manga 30")

    away = true
    waitForIdle()
    session = SessionState.SignedIn(Viewer(8, "Other", null))
    away = false
    settle()
    onNodeWithText("Manga 30").assertDoesNotExist()
  }

  @Test
  fun aRowSaysItsProgress() = app {
    panes = Panes(963, manga = 1).moved(300)
    settle()
    card(1).assertIsDisplayed()
  }

  @Test
  fun arrowsMoveAndEnterOpens() = app {
    panes = Panes(963)
    settle()
    val columns = options.state.value.columns(panes.x)
    card(1).requestFocus()
    // Far enough to leave the first screen, and never out by the side.
    val keys = List(columns) { Key.DirectionRight } + List(12) { Key.DirectionDown } + Key.Enter
    keys.forEach {
      onRoot().performKeyInput { pressKey(it) }
      waitForIdle()
    }
    assertEquals(columns + 12 * columns, panes.manga)
  }

  @Test
  fun aMediumPaneChoosesTheListFromAMenu() = app {
    panes = Panes(963, shown = Shown.Library)
    settle()
    onNodeWithContentDescription("Planning, 0").assertIsDisplayed()
    panes = Panes(963, manga = 1).moved(600)
    settle()
    onNodeWithContentDescription("Planning, 0").assertDoesNotExist()
    val button = onNodeWithContentDescription("List: Reading, 2000")
    val search = onNode(hasSetTextAction()).getBoundsInRoot()
    assertTrue(button.getBoundsInRoot().run { left >= search.right && top < search.bottom }, "not beside the search")
    button.performClick()
    waitForIdle()
    onNodeWithText("Planning").performClick()
    settle()
    onNodeWithContentDescription("List: Planning, 0").assertIsDisplayed()
    onNodeWithText("This list is empty.").assertIsDisplayed()
  }

  @Test
  fun theSearchTakesTheWholeBarWhileTyping() = app {
    val field = onNode(hasSetTextAction())
    val before = field.getBoundsInRoot().width
    field.performClick()
    waitForIdle()
    onNodeWithContentDescription("List options").assertDoesNotExist()
    assertTrue(field.getBoundsInRoot().width > before + 80.dp)
    field.performTextInput("zzz")
    onNodeWithContentDescription("Close search").performClick()
    waitForIdle()
    onNodeWithText("zzz").assertDoesNotExist()
    onNodeWithContentDescription("List options").assertIsDisplayed()
  }

  @Test
  fun shortcutsFindAndRefresh() = app { library ->
    shortcuts.tryEmit(Shortcut.Find)
    waitForIdle()
    onNode(hasSetTextAction()).assertIsFocused()
    shortcuts.tryEmit(Shortcut.Refresh)
    waitForIdle()
    assertEquals(1, library.refreshes)
  }

  @Test
  fun itsTabPressedAgainOpensTheOptions() = app {
    shortcuts.tryEmit(Shortcut.Tab)
    waitForIdle()
    onNodeWithText("Started").assertIsDisplayed()
    onNodeWithText("Unread").performClick()
    waitForIdle()
    assertEquals(Tri.Include, options.state.value.unread)
    settle()
    assertEquals(0, cards.size)
  }

  @Test
  fun signingOutForgetsThePages() = runComposeUiTest {
    val library = FakeLibrary(3)
    val model = LibraryModel(library, options, scan, FakeDownloads(), FakeTracker(), shortcuts) {}
    model.pages["CURRENT"] = MangaPage(emptyList(), emptyList(), library.manga)
    setContent { ForgetPages(model) }
    waitForIdle()
    assertEquals(1, model.pages.size)
    library.state.value = LibraryState()
    waitForIdle()
    assertEquals(0, model.pages.size)
  }

  @Test
  fun aNarrowPaneShowsRowsWhereTheGridWas() = app {
    panes = Panes(963, manga = 1)
    settle()
    scrollTo(900)
    val first = firstTitle
    panes = panes.moved(300)
    settle()
    onNodeWithText(first).assertIsDisplayed()
  }

  @Test
  fun theEmptyTextIsInTheMiddle() = app {
    options.set(ListOptions(started = Tri.Exclude))
    settle()
    val chips = onNodeWithText("All genres").getBoundsInRoot().bottom
    val middle = (chips + 800.dp) / 2
    val title = onNodeWithText("Nothing here").getBoundsInRoot()
    val button = onNodeWithText("Clear filters").getBoundsInRoot()
    assertTrue(title.top < middle && middle < button.bottom, "$title and $button around $middle")
  }

  @Test
  fun aNarrowGridKeepsTheChosenTitle() = app {
    options.set(ListOptions(narrowAsRows = false, title = TitlePosition.Split))
    panes = Panes(963, manga = 1).moved(300)
    settle()
    val card = card(1).getBoundsInRoot()
    assertTrue(card.height > card.width * 1.5f + 20.dp, "$card has no title under the cover")
  }

  @Test
  fun theFirstTabStartsAtTheEdge() = app {
    assertEquals(0.dp, onNodeWithContentDescription("Reading, 2000").getBoundsInRoot().left)
  }

  @Test
  fun aPictureChoosesTheLayout() = app {
    panes = Panes(963, manga = 1).moved(300)
    settle()
    onNodeWithContentDescription("Layout").performClick()
    onNodeWithContentDescription("Show as grid").performClick()
    waitForIdle()
    assertEquals(false, options.state.value.narrowAsRows)
    onNodeWithContentDescription("Layout").performClick()
    onNodeWithContentDescription("Grid only").performClick()
    waitForIdle()
    assertEquals(PanePreset.Grid, panes.preset)
  }

  @Test
  fun aPullRefreshes() = app { library ->
    val before = library.refreshes
    onNode(hasScrollToIndexAction() and scrollsDown).performTouchInput { swipeDown() }
    settle()
    assertEquals(before + 1, library.refreshes)
  }

  @Test
  fun anEmptyPageNeverTintsTheBar() = app {
    options.set(ListOptions(started = Tri.Exclude))
    settle()
    fun corner() = onRoot().captureToImage().toPixelMap()[1, 1].toArgb()
    val before = corner()
    repeat(3) { onRoot().performTouchInput { swipeUp() } }
    repeat(3) { onRoot().performTouchInput { swipeDown(startY = centerY) } }
    settle()
    assertEquals(before, corner())
  }

  @Test
  fun aWheelLeavesTheTopAsItWas() = app {
    panes = Panes(963)
    settle()
    val chip = onNodeWithText("Action").fetchSemanticsNode().boundsInRoot
    fun header(): List<Int> {
      val image = onRoot().captureToImage().toPixelMap()
      return (0..chip.bottom.toInt()).flatMap { y -> (0 until image.width).map { image[it, y].toArgb() } }
    }
    val before = header()
    val list = onNode(hasScrollToIndexAction() and scrollsDown)
    list.performMouseInput {
      moveTo(center)
      scroll(20f)
    }
    settle()
    // Past the top: what is left over reaches the refresh, which never sees a wheel let go.
    repeat(12) {
      list.performMouseInput { scroll(-6f) }
      mainClock.advanceTimeBy(8)
    }
    settle()
    assertTrue(before == header(), "the header changed, or the refresh hangs over the list")
  }

  @Test
  fun onlyReadingOffersTheScan() = app(FakeLibrary(3)) {
    onNodeWithContentDescription("More").performClick()
    waitForIdle()
    onNodeWithText("Scan for new chapters").performClick()
    waitForIdle()
    assertEquals(listOf("start Reading"), scan.asked)
    onNodeWithContentDescription("Planning", substring = true).performClick()
    settle()
    onNodeWithContentDescription("More").performClick()
    waitForIdle()
    onNodeWithText("Manage lists…").assertIsDisplayed()
    onNodeWithText("Scan for new chapters").assertDoesNotExist()
  }

  @Test
  fun aRunningScanSaysHowFarAndCanBeStopped() = app(FakeLibrary(3)) {
    scan.state.value = ScanProgress(12, 40)
    waitForIdle()
    onNodeWithContentDescription("More, scanning").performClick()
    waitForIdle()
    onNodeWithText("Scanning 12 of 40").assertIsDisplayed()
    onNodeWithText("Rescan everything").assertDoesNotExist()
    onNodeWithText("Stop scan").performClick()
    waitForIdle()
    assertEquals(listOf("stop"), scan.asked)
  }
}
