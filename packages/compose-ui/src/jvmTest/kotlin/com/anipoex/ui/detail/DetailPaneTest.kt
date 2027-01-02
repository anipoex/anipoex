package com.anipoex.ui.detail

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.platform.WindowInfo
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.ComposeUiTest
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsEnabled
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.click
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onLast
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.test.runComposeUiTest
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import androidx.navigationevent.DirectNavigationEventInput
import androidx.navigationevent.NavigationEventDispatcher
import androidx.navigationevent.NavigationEventDispatcherOwner
import androidx.navigationevent.compose.LocalNavigationEventDispatcherOwner
import com.anipoex.shared.detail.DetailState
import com.anipoex.shared.detail.Details
import com.anipoex.shared.detail.HiddenSequels
import com.anipoex.shared.detail.MangaDetail
import com.anipoex.shared.detail.SequelCard
import com.anipoex.shared.detail.SequelRow
import com.anipoex.shared.detail.SequelState
import com.anipoex.shared.detail.TitleRow
import com.anipoex.shared.layout.Panes
import com.anipoex.shared.layout.Shown
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.ListOptions
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.MangaList
import com.anipoex.shared.library.Picked
import com.anipoex.shared.library.Publication
import com.anipoex.shared.library.Waiting
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.ReadDates
import com.anipoex.shared.tracking.ScoreScale
import com.anipoex.shared.tracking.TrackingForm
import com.anipoex.shared.tracking.today
import com.anipoex.ui.downloads.FakeDownloads
import com.anipoex.ui.community.FakeOpenThread
import com.anipoex.ui.community.FakeReviews
import com.anipoex.ui.community.FakeThreads
import com.anipoex.ui.home.FakeSequels
import com.anipoex.ui.reader.FakeReader
import com.anipoex.ui.trackers.FakeTracker
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

internal class OneManga(var form: TrackingForm?, scale: ScoreScale? = ScoreScale.Point10) : Library {
  override val state =
    MutableStateFlow(LibraryState(listOf(MangaList("CURRENT", "Reading", 1)), scale = scale, names = listOf("Best")))
  var removed = false
  var retried = false

  override fun tracking(manga: Int) = form

  override fun save(manga: Int, before: TrackingForm, after: TrackingForm): Job? {
    form = after
    state.value = state.value.copy(revision = state.value.revision + 1)
    return Job()
  }

  override fun remove(manga: Int): Job? {
    removed = true
    return null
  }

  override fun retry(manga: Int): Job? {
    retried = true
    return null
  }

  override fun discard(manga: Int) = Unit

  override suspend fun renameList(from: String, to: String) = null

  override suspend fun deleteList(name: String) = null

  override fun ids(list: String) = emptySet<Int>()

  override fun picked(manga: Set<Int>) = Picked(manga.size, null, emptyList())

  override fun setStatus(manga: Set<Int>, status: ListStatus, today: Day) = null

  override fun setList(manga: Set<Int>, list: String, holds: Boolean) = null

  override fun remove(manga: Set<Int>) = null

  var listProblem: String? = null

  override suspend fun createList(name: String): String? {
    if (listProblem == null) state.value = state.value.run { copy(names = names + name.trim()) }
    return listProblem
  }

  var refreshed = false

  override fun refresh(): Job {
    refreshed = true
    return Job()
  }

  override fun opened() = null

  override fun genres(list: String) = emptyList<String>()

  override fun browse(list: String, search: String, genre: String?, options: ListOptions) = emptyList<MangaItem>()

  override val problems = MutableSharedFlow<String>(extraBufferCapacity = 1)
}

private val page =
  MangaDetail(
    id = 1,
    title = "Name",
    cover = null,
    color = "#336699",
    banner = null,
    status = Publication.Finished,
    publication = "Finished · 2020",
    kind = "Manhwa",
    country = "South Korea",
    author = "Writer",
    titles = listOf(TitleRow("English", "Name"), TitleRow("Native", "名前")),
    genres = listOf("Action"),
    synopsis = "Long story. ".repeat(200),
    total = 40,
  )

internal class OnePage(manga: MangaDetail = page) : Details {
  override val state = MutableStateFlow(DetailState(manga))
  var retries = 0

  override fun open(manga: Int) = Unit

  override fun retry(): Job? {
    retries++
    return null
  }

  var read = CompletableDeferred(ReadDates())

  override suspend fun readDates(manga: Int) = read.await()
}

@OptIn(ExperimentalTestApi::class)
class DetailPaneTest {
  private val reading = TrackingForm(ListStatus.Reading, 12, startedAt = today())
  private val details = OnePage()
  private val reviews = FakeReviews()
  private val threads = FakeThreads()

  private val sequels = FakeSequels()
  private val tracker = FakeTracker()
  private val told = mutableListOf<Pair<String, () -> Unit>>()

  private fun model(library: OneManga) =
    DetailModel(
      library,
      details,
      reviews,
      threads,
      FakeOpenThread(),
      FakeSources(),
      FakeReader(),
      FakeDownloads(),
      sequels,
      tracker,
    ) { it, undo ->
      told += it to undo
    }

  private fun app(library: OneManga, width: Int = 412, font: Float = 1f, check: ComposeUiTest.() -> Unit) =
    runComposeUiTest {
      setContent {
        CompositionLocalProvider(LocalDensity provides Density(1f, font)) {
          Box(Modifier.requiredSize(width.dp, 700.dp)) {
            DetailPane(model(library), Panes(width, compact = true, manga = 1), 1) {}
          }
        }
      }
      waitForIdle()
      check()
    }

  private fun ComposeUiTest.tap(text: String) {
    onNodeWithText(text).performClick()
    waitForIdle()
  }

  private fun ComposeUiTest.edit(field: String) {
    tap("12/40")
    tap(field)
  }

  @Test
  fun completingSaysWhatElseChangesAndSaves() {
    val library = OneManga(reading)
    app(library) {
      edit("Status")
      onNodeWithText("OK").assertIsNotEnabled()
      tap("Completed")
      onNodeWithText("Progress → 40/40").assertIsDisplayed()
      onNodeWithText("Finish date → ${today().label}").assertIsDisplayed()
      assertEquals(reading, library.form, "not before OK")
      tap("OK")
      onNodeWithText("Custom lists").assertIsDisplayed()
      onNodeWithText("40/40").assertExists()
    }
    assertEquals(ListStatus.Completed to today(), library.form?.run { status to completedAt })
  }

  @Test
  fun theBarNeverDarkensAsItFolds() = app(OneManga(reading)) {
    fun light() = onRoot().captureToImage().toPixelMap()[200, 4].luminance()
    val open = light()
    onRoot().performTouchInput {
      down(Offset(centerX, 600f))
      moveBy(Offset(0f, -20f))
    }
    repeat(6) {
      onRoot().performTouchInput { moveBy(Offset(0f, -12f)) }
      waitForIdle()
      assertTrue(light() >= open, "step $it")
    }
  }

  @Test
  fun aPageAskedForWithItsSheetOpensItOnce() = runComposeUiTest {
    val model = model(OneManga(reading)).apply { editing = 1 }
    setContent {
      Box(Modifier.requiredSize(412.dp, 700.dp)) { DetailPane(model, Panes(412, compact = true, manga = 1), 1) {} }
    }
    waitForIdle()
    onNodeWithText("Custom lists").assertIsDisplayed()
    assertNull(model.editing)
  }

  @Test
  fun removingSaysItLeavesTheOtherSiteToo() = app(OneManga(reading)) {
    tracker.note = "It also leaves your other list."
    tap("12/40")
    onNodeWithContentDescription("More actions").performClick()
    waitForIdle()
    tap("Remove from list")
    onNodeWithText("This action cannot be undone. It also leaves your other list.").assertIsDisplayed()
  }

  @Test
  fun cancelLeadsBackWithNothingSaved() {
    val library = OneManga(reading)
    app(library) {
      edit("Status")
      tap("Dropped")
      tap("Cancel")
      onNodeWithText("Custom lists").assertIsDisplayed()
    }
    assertEquals(reading, library.form)
  }

  // Escape on a desktop comes the same way.
  @Test
  fun goingBackLeavesTheFieldThenTheSheet() {
    for (width in listOf(412, 900)) runComposeUiTest {
      val system = DirectNavigationEventInput()
      val owner =
        object : NavigationEventDispatcherOwner {
          override val navigationEventDispatcher = NavigationEventDispatcher().apply { addInput(system) }
        }
      window(OneManga(reading), owner) { width }
      edit("Status")
      runOnIdle { system.backCompleted() }
      onNodeWithText("Custom lists").assertIsDisplayed()
      runOnIdle { system.backCompleted() }
      waitForIdle()
      onNodeWithText("Custom lists").assertDoesNotExist()
    }
  }

  @Test
  fun completingWaitsForTheReadDates() {
    val library = OneManga(reading)
    details.read = CompletableDeferred()
    app(library) {
      edit("Status")
      tap("Completed")
      onNodeWithText("OK").assertIsNotEnabled()
      details.read.complete(ReadDates(completedAt = Day(2025, 5, 4)))
      waitForIdle()
      tap("OK")
    }
    assertEquals(ListStatus.Completed to Day(2025, 5, 4), library.form?.run { status to completedAt })
  }

  @Test
  fun anotherLayoutKeepsWhatWasChosen() = runComposeUiTest {
    val library = OneManga(reading)
    var width by mutableStateOf(412)
    setContent {
      Box(Modifier.requiredSize(width.dp, 700.dp)) {
        DetailPane(model(library), Panes(width, compact = true, manga = 1), 1) {}
      }
    }
    edit("Status")
    tap("Completed")
    width = 900
    waitForIdle()
    onNodeWithText("OK").assertIsEnabled()
  }

  @Test
  fun aResizedWindowKeepsTheSheetOpen() = runComposeUiTest {
    var width by mutableStateOf(412)
    setContent {
      Box(Modifier.requiredSize(width.dp, 700.dp)) {
        DetailPane(model(OneManga(reading)), Panes(width, compact = true, manga = 1), 1) {}
      }
    }
    tap("12/40")
    width = 900
    waitForIdle()
    onNodeWithText("Custom lists").assertIsDisplayed()
  }

  @Test
  fun typingTheProgress() {
    val library = OneManga(reading)
    app(library) {
      edit("Progress")
      val field = onNodeWithContentDescription("Chapters read")
      field.performTextReplacement("")
      onNodeWithText("OK").assertIsNotEnabled()
      field.performTextReplacement("2x7")
      onNodeWithContentDescription("One chapter more").performClick()
      tap("OK")
      tap("Progress")
      field.performTextReplacement("99")
      onNodeWithText("Status → Completed", substring = true).assertIsDisplayed()
    }
    assertEquals(28, library.form?.progress)
  }

  /** The app in a window of its own size, which decides between sheet and dialog. */
  private fun ComposeUiTest.window(
    library: OneManga,
    owner: NavigationEventDispatcherOwner? = null,
    width: () -> Int,
  ) = setContent {
    val real = LocalWindowInfo.current
    val window =
      object : WindowInfo by real {
        override val containerDpSize = DpSize(width().dp, 700.dp)
      }
    val system = owner ?: LocalNavigationEventDispatcherOwner.current!!
    CompositionLocalProvider(LocalWindowInfo provides window, LocalNavigationEventDispatcherOwner provides system) {
      DetailPane(model(library), Panes(412, compact = true, manga = 1), 1) {}
    }
  }

  /** The search can open a manga before the lists ever loaded. */
  @Test
  fun aMangaWithoutTheListsSaysWhy() {
    val library = OneManga(null)
    library.state.value = LibraryState(failed = true)
    app(library) {
      onNodeWithText("Couldn't load your library").assertExists()
      tap("Retry")
    }
    assertTrue(library.refreshed)
  }

  @Test
  fun aWindowThatShrinksKeepsWhatWasChosen() = runComposeUiTest {
    var width by mutableStateOf(900)
    window(OneManga(reading)) { width }
    edit("Status")
    tap("Completed")
    for (next in listOf(412, 900)) {
      width = next
      waitForIdle()
      onNodeWithText("OK").assertIsEnabled()
    }
  }

  @Test
  fun aListMadeHereStartsChosen() {
    val library = OneManga(reading)
    app(library) {
      edit("Custom lists")
      onNodeWithText("New list").performTextInput(" Later ")
      onNodeWithContentDescription("Create list").performClick()
      waitForIdle()
      onNodeWithText("Later").assertIsDisplayed()
      tap("OK")
    }
    assertEquals(listOf("Later"), library.form?.lists)
  }

  @Test
  fun aListThatCantBeMadeKeepsItsName() {
    val library = OneManga(reading)
    app(library) {
      edit("Custom lists")
      val field = onNodeWithText("New list")
      field.performTextInput("best")
      onNodeWithContentDescription("Create list").performClick()
      waitForIdle()
      onNodeWithText("You already have this list").assertIsDisplayed()

      library.listProblem = "Couldn't create the list"
      onNodeWithText("best").performTextReplacement("Later")
      onNodeWithText("You already have this list").assertDoesNotExist()
      onNodeWithContentDescription("Create list").performClick()
      waitForIdle()
      onNodeWithText("Couldn't create the list").assertIsDisplayed()
      onNodeWithText("Later").assertExists()
      onNodeWithText("OK").assertIsNotEnabled()
    }
  }

  @Test
  fun aMangaOffTheListStartsWithAnyField() {
    val library = OneManga(null)
    app(library) {
      tap("Add to list")
      tap("Custom lists")
      tap("Best")
      tap("OK")
    }
    assertEquals(TrackingForm(lists = listOf("Best")), library.form)
  }

  @Test
  fun aMangaOffTheListHasNothingToRemove() = app(OneManga(null)) {
    tap("Add to list")
    onNodeWithContentDescription("More actions").performClick()
    onNodeWithText("Remove from list").assertIsNotEnabled()
  }

  @Test
  fun removingAsksFirst() {
    val library = OneManga(reading)
    app(library) {
      tap("12/40")
      onNodeWithContentDescription("More actions").performClick()
      waitForIdle()
      tap("Remove from list")
      assertEquals(false, library.removed)
      tap("Remove")
      onNodeWithText("Custom lists").assertDoesNotExist()
    }
    assertEquals(true, library.removed)
  }

  @Test
  fun aSaveTurnedDownIsSaidInTheSheet() {
    val library = OneManga(reading)
    app(library) {
      tap("12/40")
      library.problems.tryEmit("Couldn't save your changes")
      waitForIdle()
      onNodeWithText("Couldn't save your changes").assertIsDisplayed()
    }
  }

  @Test
  fun theScoreWaitsForTheAccountsScale() = app(OneManga(reading, scale = null)) {
    tap("12/40")
    onNodeWithText("Score").assertIsNotEnabled()
  }

  @Test
  fun theScoreFollowsTheAccountsScale() {
    for ((scale, asked, kept) in listOf(Triple(ScoreScale.Point10Decimal, 7.46f, 7.5), Triple(ScoreScale.Point5, 3f, 3.0), Triple(ScoreScale.Point100, 86.4f, 86.0))) {
      val library = OneManga(reading, scale)
      app(library) {
        edit("Score")
        onNodeWithContentDescription("Score").performSemanticsAction(SemanticsActions.SetProgress) { it(asked) }
        tap("OK")
      }
      assertEquals(kept, library.form?.score, "$scale")
    }
  }

  @Test
  fun aStarIsTheScoreItStandsFor() {
    val library = OneManga(reading)
    app(library) {
      edit("Score")
      // Eleven places: no score, then the ten stars.
      onNodeWithContentDescription("Score").performTouchInput { click(Offset(width * 7.5f / 11, centerY)) }
      tap("OK")
    }
    assertEquals(7.0, library.form?.score)
  }

  @Test
  fun aScoreAndADateCanBeRemoved() {
    val library = OneManga(reading.copy(score = 8.0))
    app(library) {
      edit("Score")
      tap("Remove")
      tap("Started")
      tap("Remove")
    }
    assertEquals(reading.copy(startedAt = null), library.form)
  }

  @Test
  fun aDateTheCalendarCantShowStillOpens() {
    for (day in listOf(Day(202, 3, 4), Day(2024, 2, 30))) {
      val library = OneManga(reading.copy(startedAt = day))
      app(library) {
        edit(day.label)
        onNodeWithText("OK").assertIsNotEnabled()
        tap("Remove")
      }
      assertEquals(null, library.form?.startedAt)
    }
  }

  @Test
  fun aRefusedChangeCanBeRetried() {
    val library = OneManga(reading)
    library.state.value = library.state.value.copy(waiting = listOf(Waiting(1, "Name", refused = true)))
    app(library) { onNodeWithText("Retry").performClick() }
    assertEquals(true, library.retried)
  }

  @Test
  fun longTextAndLargeFontsStillFit() = app(OneManga(reading), width = 320, font = 2f) {
    onNodeWithText("More").performScrollTo().performClick()
    waitForIdle()
    onNodeWithText("Less").performScrollTo().assertIsDisplayed()
    onNodeWithText("12/40").performScrollTo().performClick()
    waitForIdle()
    onNodeWithText("Custom lists").performScrollTo().assertIsDisplayed()
    tap("Status")
    onNodeWithText("Dropped").performScrollTo().performClick()
    onNodeWithText("OK").assertIsDisplayed().assertIsEnabled()
  }

  @Test
  fun theNameShowsOnceAndTheOthersInAMenu() = app(OneManga(reading)) {
    // A bar that collapses draws its title twice, one of them unseen.
    assertEquals(1, onAllNodesWithText("Name").fetchSemanticsNodes().size)
    tap("名前")
    onNodeWithText("Native").assertIsDisplayed()
    onAllNodesWithText("名前").onLast().performClick()
    waitForIdle()
    onNodeWithText("Native").assertDoesNotExist()
  }

  @Test
  fun aFailedPageOffersRetryUnderWhatIsKnown() {
    details.state.value = DetailState(page.copy(synopsis = null), failed = true)
    app(OneManga(reading), width = 900) {
      onNodeWithText("12/40").assertIsDisplayed()
      onNodeWithText("Retry").performClick()
    }
    assertEquals(1, details.retries)
  }

  @Test
  fun aMangaThatIsGoneStillLeadsBack() = runComposeUiTest {
    val library = OneManga(null).apply { state.value = LibraryState() }
    var panes by mutableStateOf(Panes(963, manga = 1, shown = Shown.Detail))
    setContent { DetailPane(model(library), panes, 1) { panes = it } }
    onNodeWithText("Choose a manga").assertIsDisplayed()
    onNodeWithContentDescription("Back").performClick()
    assertEquals(Shown.Both, panes.shown)
  }

  @Test
  fun theNextSeasonIsPlannedOrHidden() {
    val library = OneManga(null)
    val next = SequelRow(2, "Two", null, "From chapter 41", "Two, from chapter 41")
    sequels.state.value = SequelState(1, SequelCard("Next season", listOf(next), next))
    app(library) {
      onNodeWithContentDescription("Add Two to Planning").performScrollTo().performClick()
      assertEquals("Added to Planning", told.last().first)
      assertEquals(TrackingForm(status = ListStatus.Planning), library.form)
      told.last().second()
      assertTrue(library.removed)
      onNodeWithContentDescription("Hide Two").performClick()
      assertEquals("Hidden. Two stays under Next season.", told.last().first)
      told.last().second()
      assertEquals(listOf("hide 2", "show [2]"), sequels.asked)
    }
  }

  @Test
  fun hiddenSeasonsAreBroughtBackTogether() {
    sequels.state.value = SequelState(1, hidden = HiddenSequels(listOf(2, 3), listOf("Two", "Three")))
    app(OneManga(reading)) {
      onNodeWithContentDescription("Show Two and Three").performScrollTo().performClick()
      assertEquals(listOf("show [2, 3]"), sequels.asked)
      // Of the manga open before, until this one's are known.
      sequels.state.value = sequels.state.value.copy(manga = 9)
      waitForIdle()
      onNodeWithContentDescription("Show Two and Three").assertDoesNotExist()
    }
  }

  @Test
  fun aSeasonOpensItsPage() = runComposeUiTest {
    val next = SequelRow(2, "Two", null, "From chapter 41", "Two, from chapter 41")
    sequels.state.value = SequelState(1, SequelCard("Next season", listOf(next), null))
    var panes = Panes(412, compact = true, manga = 1)
    setContent { DetailPane(model(OneManga(null)), panes, 1) { panes = it } }
    onNodeWithContentDescription("Two, from chapter 41").performScrollTo().performClick()
    assertEquals(2, panes.manga)
  }
}
