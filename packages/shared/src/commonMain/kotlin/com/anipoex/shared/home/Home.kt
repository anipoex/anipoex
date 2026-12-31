package com.anipoex.shared.home

import com.anipoex.shared.Ago
import com.anipoex.shared.Saved
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.graphql.HomeActivityQuery
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.LibraryState
import com.anipoex.shared.library.ListOptions
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.SortBy
import com.anipoex.shared.library.work
import com.anipoex.shared.search.SearchParams
import com.anipoex.shared.session.Session
import com.anipoex.shared.timeAgo
import com.anipoex.shared.tracking.ListStatus
import kotlin.time.Clock
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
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

  data class Genres(val names: List<String>) : HomeSection {
    override val id = SectionId.Genres
  }

  data class Activities(override val id: SectionId, val items: List<Activity>) : HomeSection
}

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
private val NEWEST = ListOptions(sort = SortBy.Updated, ascending = false)

internal class AniListHome(
  aniList: AniList,
  private val session: Session,
  private val library: Library,
  layout: SavedHomeLayout,
  saved: Saved,
  scope: CoroutineScope,
  /** Told which of the manga shown AniList has in the user's lists. */
  onListed: (List<Int>) -> Unit = {},
  private val now: () -> Instant = Clock.System::now,
) : Home {
  private val feed = HomeFeed(aniList, session, layout.state, saved, scope, onListed, now)

  override val state: StateFlow<HomeState> =
    combine(layout.state, feed.state, library.state, session.state) { layout, feed, lists, _ ->
        if (session.token == null) HomeState() else state(layout, feed, lists)
      }
      .flowOn(Dispatchers.Default)
      .stateIn(scope, SharingStarted.Eagerly, HomeState())

  private fun state(layout: HomeLayout, feed: Feed, lists: LibraryState): HomeState {
    val shown =
      layout.visible.mapNotNull {
        when (it) {
          SectionId.Planning -> planning(lists)
          in FEED -> feed.section(it)
          else -> null
        }
      }
    val asked = layout.visible.filter { it in FEED || it == SectionId.Planning }
    // With one answer to show, the rest aren't worth a word.
    val failed = asked.isNotEmpty() && asked.all { feed.lacks(it, lists) }
    return HomeState(shown, failed, feed.retrying)
  }

  private fun Feed.lacks(id: SectionId, lists: LibraryState) =
    if (id == SectionId.Planning) lists.failed && lists.lists.isEmpty() else id in failed && id !in answers

  private fun planning(lists: LibraryState): HomeSection? {
    if (lists.loading) return HomeSection.Waiting(SectionId.Planning)
    val newest = library.browse(ListStatus.Planning.key, "", null, NEWEST).take(CARDS)
    return if (newest.isEmpty()) null else HomeSection.Mangas(SectionId.Planning, newest, more = null)
  }

  private fun Feed.section(id: SectionId): HomeSection? =
    when (val answer = answers[id]) {
      null -> if (id in failed) null else HomeSection.Waiting(id)
      is Answer.Found -> answer.items.take(CARDS).ifEmpty { null }?.let { HomeSection.Mangas(id, it, answer.params) }
      is Answer.Names -> answer.names.ifEmpty { null }?.let(HomeSection::Genres)
      is Answer.Done -> {
        // AniList's own page of whom the user follows has the user too.
        val others =
          answer.items.filter { it.userId != session.viewer?.id }.map { it.copy(ago = timeAgo(it.at, now())) }
        others.ifEmpty { null }?.let { HomeSection.Activities(id, it) }
      }
    }

  override fun opened() = feed.opened()

  override fun retry() {
    if (library.state.value.failed) library.refresh()
    feed.retry()
  }
}
