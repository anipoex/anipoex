package com.anipoex.shared.home

import com.anipoex.shared.Ago
import com.anipoex.shared.Saved
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.graphql.HomeActivityQuery
import com.anipoex.shared.detail.SeasonCard
import com.anipoex.shared.extensions.tint
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.ListOptions
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.SortBy
import com.anipoex.shared.library.work
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.session.Session
import com.anipoex.shared.timeAgo
import com.anipoex.shared.tracking.Day
import com.anipoex.shared.tracking.ListStatus
import com.anipoex.shared.tracking.localDay
import kotlin.time.Clock
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.flowOn
import kotlinx.coroutines.flow.stateIn

/** What someone did with a manga of their list. */
data class Activity(
  val id: Int,
  val user: String,
  val avatar: String?,
  /** It reads before the title: "read chapter 12 of". */
  val action: String,
  val manga: Int,
  val title: String,
  val cover: String?,
  val color: String?,
  internal val userId: Int?,
  internal val at: Long,
  val ago: Ago = timeAgo(at),
) {
  val spoken: String
    get() = "$user $action $title, ${ago.spoken}"
}

internal fun HomeActivityQuery.OnListActivity.activity(): Activity? {
  val work = media?.mangaWork?.work() ?: return null
  return Activity(
    id = id,
    user = user?.name.orEmpty(),
    avatar = user?.avatar?.medium,
    action = progress?.ifEmpty { null }?.let { "$status $it of" } ?: status.orEmpty(),
    manga = work.id,
    title = work.title.orEmpty(),
    cover = work.cover,
    color = work.color,
    userId = user?.id,
    at = createdAt.toLong(),
  )
}

/** One with nothing to show is never there. */
sealed interface HomeSection {
  val id: SectionId

  /** Its answer is on the way: it keeps its place. */
  data class Waiting(override val id: SectionId) : HomeSection

  /** [more] finds the rest of them; null for a list of the user's. */
  data class Mangas(override val id: SectionId, val items: List<MangaItem>, val more: SearchParams?) : HomeSection

  /** See all is [more]; [hint], how to get suggestions while there are none. */
  data class ReadNext(val items: List<ReadNextCard>, val more: SearchParams, val hint: String?) : HomeSection {
    override val id = SectionId.Because
  }

  data class Continue(val items: List<ContinueCard>) : HomeSection {
    override val id = SectionId.Continue
  }

  data class Seasons(val items: List<SeasonCard>) : HomeSection {
    override val id = SectionId.Seasons
  }

  data class Reading(val card: ReadingCard) : HomeSection {
    override val id = SectionId.Reading
  }

  data class Genres(val names: List<String>) : HomeSection {
    override val id = SectionId.Genres
  }

  data class Activities(override val id: SectionId, val items: List<Activity>) : HomeSection
}

/** Behind a genre's initials, as an extension's. */
fun genreTint(genre: String, dark: Boolean) = tint(genre, dark)

data class HomeState(
  val sections: List<HomeSection> = emptyList(),
  /** AniList answered nothing, and nothing of its is known. */
  val failed: Boolean = false,
  val retrying: Boolean = false,
)

/** Call it from the main thread. */
interface Home {
  val state: StateFlow<HomeState>

  /** Home came to the front: asks for what is missing or old. */
  fun opened()

  /** Asks now for what failed. */
  fun retry()
}

private const val CARDS = 10
private const val SUGGESTED = 20
private val NEWEST = ListOptions(sort = SortBy.Updated, ascending = false)

internal class AniListHome(
  aniList: AniList,
  private val session: Session,
  readings: Readings,
  private val library: AniListLibrary,
  layout: SavedHomeLayout,
  continues: Flow<List<ContinueCard>?>,
  readNext: ReadNext,
  seasons: Flow<List<SeasonCard>?>,
  saved: Saved,
  scope: CoroutineScope,
  /** Told which of the manga shown AniList has in the user's lists. */
  onListed: (List<Int>) -> Unit = {},
  private val now: () -> Instant = Clock.System::now,
) : Home {
  /** The day Home last opened, so what goes by days follows; null until it first does. */
  private val shown = MutableStateFlow<Day?>(null)

  /** What the device worked out; a null is on its way. */
  private class Own(
    val continues: List<ContinueCard>?,
    val suggestions: List<Suggestion>?,
    val seasons: List<SeasonCard>?,
    val today: Day?,
  )

  /** Nothing is read from the disk for a Home that doesn't show it. */
  @OptIn(ExperimentalCoroutinesApi::class)
  private fun <T> Flow<T?>.whileShown(id: SectionId, layout: SavedHomeLayout): Flow<T?> =
    combine(shown, layout.state) { shown, layout -> shown != null && id in layout.visible }
      .distinctUntilChanged()
      .flatMapLatest { if (it) this else flowOf(null) }

  private val suggestions =
    readNext.suggestions.whileShown(SectionId.Because, layout).stateIn(scope, SharingStarted.Eagerly, null)
  private val own =
    combine(
      continues.whileShown(SectionId.Continue, layout),
      suggestions,
      seasons.whileShown(SectionId.Seasons, layout),
      shown,
      ::Own,
    )

  private val wanted =
    combine(layout.state, suggestions, session.state) { layout, suggestions, _ -> wanted(layout, suggestions) }
      .stateIn(scope, SharingStarted.Eagerly, wanted(layout.state.value, null))
  private val feed = HomeFeed(aniList, session, readings, wanted, saved, scope, onListed, now)

  override val state: StateFlow<HomeState> =
    combine(layout.state, feed.state, library.state, own, session.state) { layout, feed, lists, own, _ ->
        if (session.token == null) HomeState() else state(layout, feed, lists, own)
      }
      .flowOn(Dispatchers.Default)
      .stateIn(scope, SharingStarted.Eagerly, HomeState())

  private fun wanted(layout: HomeLayout, suggestions: List<Suggestion>?) =
    layout.visible.filter {
      when (it) {
        SectionId.Because -> suggestions?.isEmpty() == true
        // It is asked for by the viewer's id.
        SectionId.Reading -> session.viewer != null
        else -> it in FEED
      }
    }

  private fun state(layout: HomeLayout, feed: Feed, lists: LibraryState, own: Own): HomeState {
    val shown =
      layout.visible.mapNotNull {
        when (it) {
          SectionId.Continue ->
            if (own.continues == null) HomeSection.Waiting(it)
            else own.continues.ifEmpty { null }?.let(HomeSection::Continue)
          SectionId.Seasons -> own.seasons?.ifEmpty { null }?.let(HomeSection::Seasons)
          SectionId.Because -> readNext(feed, lists, own.suggestions)
          SectionId.Planning -> planning(lists)
          // Without the viewer's id it was never asked for.
          SectionId.Reading -> if (session.viewer == null && lists.failed) null else feed.section(it)
          in FEED -> feed.section(it)
          else -> null
        }
      }
    val asked = wanted(layout, own.suggestions) + layout.visible.filter { it == SectionId.Planning }
    // With one answer to show, the rest aren't worth a word.
    val failed = asked.isNotEmpty() && asked.all { feed.lacks(it, lists) }
    return HomeState(shown, failed, feed.retrying)
  }

  private fun Feed.lacks(id: SectionId, lists: LibraryState) =
    if (id == SectionId.Planning) lists.failed && lists.lists.isEmpty() else id in failed && id !in answers

  private fun readNext(feed: Feed, lists: LibraryState, suggestions: List<Suggestion>?): HomeSection? {
    if (suggestions == null) return HomeSection.Waiting(SectionId.Because)
    val cards = suggestions.take(SUGGESTED).map { ReadNextCard(it.manga.item, it.why(lists.scale)) }
    if (cards.isNotEmpty()) return HomeSection.ReadNext(cards, SearchParams(recommended = true), hint = null)
    val best = feed.answers[SectionId.Because] as? Answer.Found ?: return feed.section(SectionId.Because)
    val top =
      best.items.filter { !it.listed && library.tracking(it.id) == null }.take(SUGGESTED).map {
        ReadNextCard(it, "Top rated in ${best.params.year}")
      }
    if (top.isEmpty()) return null
    return HomeSection.ReadNext(top, best.params, hint = "Open a manga you read to get picks for you")
  }

  private fun planning(lists: LibraryState): HomeSection? {
    if (lists.loading) return HomeSection.Waiting(SectionId.Planning)
    val newest = library.browse(ListStatus.Planning.key, "", null, NEWEST).take(CARDS)
    return if (newest.isEmpty()) null else HomeSection.Mangas(SectionId.Planning, newest, more = null)
  }

  private fun Feed.section(id: SectionId): HomeSection? =
    when (val answer = answers[id]) {
      null -> if (id in failed) null else HomeSection.Waiting(id)
      is Answer.Found -> answer.items.take(CARDS).ifEmpty { null }?.let { HomeSection.Mangas(id, it, answer.params) }
      is Answer.Log -> HomeSection.Reading(answer.log.card(now().epochSeconds))
      is Answer.Names -> answer.names.ifEmpty { null }?.let(HomeSection::Genres)
      is Answer.Done -> {
        // AniList's own page of whom the user follows has the user too.
        val others =
          answer.items.filter { it.userId != session.viewer?.id }.map { it.copy(ago = timeAgo(it.at, now())) }
        others.ifEmpty { null }?.let { HomeSection.Activities(id, it) }
      }
    }

  override fun opened() {
    shown.value = localDay(now().epochSeconds)
    feed.opened()
  }

  override fun retry() {
    if (library.state.value.failed) library.refresh()
    feed.retry()
  }
}
