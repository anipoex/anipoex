package com.anipoex.shared.community

import com.anipoex.shared.Ago
import com.anipoex.shared.Saved
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.graphql.fragment.MangaThread
import com.anipoex.shared.anilist.graphql.type.ThreadSort as RawSort
import com.anipoex.shared.session.Session
import com.anipoex.shared.timeAgo
import kotlin.time.Clock
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

enum class ThreadSort(val label: String, internal val raw: List<RawSort>) {
  Latest("Latest", listOf(RawSort.IS_STICKY, RawSort.REPLIED_AT_DESC)),
  New("New", listOf(RawSort.IS_STICKY, RawSort.ID_DESC)),
  Popular("Popular", listOf(RawSort.REPLY_COUNT_DESC)),
}

/** A thread of AniList's forum about a manga. */
data class ForumThread(
  val id: Int,
  val title: String,
  val author: Person,
  val pinned: Boolean,
  val locked: Boolean,
  val subscribed: Boolean,
  val comments: Int,
  val createdAt: Long,
  /** Who commented last, and when. */
  val last: Pair<String, Long>?,
  /** What its author wrote; null when AniList lost it. */
  val post: Comment?,
) {
  private fun told(ago: (Ago) -> String) =
    last?.let { (name, at) -> "$name replied ${ago(timeAgo(at))}" } ?: "Posted ${ago(timeAgo(createdAt))}"

  /** "user-2 replied 2h ago". */
  val latest: String
    get() = told(Ago::short)

  /** The row as one sentence, for a screen reader. */
  val spoken: String
    get() =
      listOfNotNull(
          title,
          "pinned".takeIf { pinned },
          "locked".takeIf { locked },
          "by ${author.name}",
          commentsLabel,
          told(Ago::spoken),
        )
        .joinToString()

  val commentsLabel: String
    get() = counted(comments, "comment")
}

internal fun MangaThread.thread(): ForumThread {
  val author = user?.let { Person(it.id, it.name, it.avatar?.medium) } ?: Person(0, "Someone", null)
  val post =
    body?.let { Comment(-id, author, it, createdAt.toLong(), likeCount, isLiked == true, isLocked == true, siteUrl) }
  val last = repliedAt?.let { at -> replyUser?.let { it.name to at.toLong() } }
  return ForumThread(
    id,
    title?.trim().orEmpty().ifEmpty { "Untitled thread" },
    author,
    isSticky == true,
    isLocked == true,
    isSubscribed == true,
    replyCount ?: 0,
    createdAt.toLong(),
    last,
    post,
  )
}

data class ThreadsState(
  val sort: ThreadSort,
  /** Whose they are: another one may have just opened. */
  val manga: Int? = null,
  val list: Paged<ForumThread> = Paged(),
)

/** All the threads of a manga, on AniList. */
fun forumUrl(manga: Int) = "https://anilist.co/forum/recent?media=$manga"

/** The discussions of a manga. Call it from the main thread. */
interface Threads {
  val state: StateFlow<ThreadsState>

  /** Each time the list shows: it asks only for another manga, or what it has is old. */
  fun open(manga: Int)

  /** Asks for the next page: when the end shows, or when its button is [tapped]. */
  fun more(tapped: Boolean = false)

  fun sort(by: ThreadSort)

  /** Posts a new thread, even if who asked goes away; null when AniList didn't take it. */
  suspend fun start(title: String, post: String): ForumThread?
}

private const val SORT = "device.threadSort"
private val OLD = 10.minutes

internal class AniListThreads(
  private val aniList: AniList,
  private val session: Session,
  private val saved: Saved,
  private val scope: CoroutineScope,
  private val now: () -> Instant = Clock.System::now,
) : Threads {
  private val pace = Pace(now)
  private val mutableState = MutableStateFlow(ThreadsState(readSort()))
  override val state: StateFlow<ThreadsState> = mutableState

  /** Whose manga, and for which account: likes are its own. */
  private var opened: Pair<Int, String?>? = null
  private var readAt = Instant.DISTANT_PAST
  private val lists = mutableMapOf<ThreadSort, Pager<ForumThread>>()

  override fun open(manga: Int) {
    val open = manga to session.token
    if (open == opened && now() - readAt < OLD) return
    opened = open
    readAt = now()
    lists.values.forEach { it.cancel() }
    lists.clear()
    show()
  }

  override fun more(tapped: Boolean) {
    lists[state.value.sort]?.more(tapped)
  }

  override fun sort(by: ThreadSort) {
    if (by == state.value.sort) return
    lists[state.value.sort]?.cancel()
    saved.write(SORT, by.name.lowercase())
    mutableState.value = state.value.copy(sort = by)
    show()
  }

  /** The list of the sort in use, asked for once. */
  private fun show() {
    val manga = opened?.first ?: return
    val sort = state.value.sort
    val list =
      lists.getOrPut(sort) {
        Pager(session, scope, pace, id = ForumThread::id, show = { if (state.value.sort == sort) put(it) }) { token, page ->
          aniList.threads(token, manga, sort, page)
        }
      }
    mutableState.value = ThreadsState(sort, manga, list.list)
    if (list.next == 1) list.more(tapped = true)
  }

  private fun put(list: Paged<ForumThread>) {
    mutableState.value = state.value.copy(list = list)
  }

  private fun readSort() = ThreadSort.entries.find { it.name.lowercase() == saved.read(SORT) } ?: ThreadSort.Latest

  fun find(thread: Int): ForumThread? = lists.values.firstNotNullOfOrNull { list -> list.list.items.find { it.id == thread } }

  /** In every sort that has it. */
  fun replace(thread: ForumThread) = edit { items -> items.map { if (it.id == thread.id) thread else it } }

  fun remove(thread: Int) = edit { items -> items.filter { it.id != thread } }

  override suspend fun start(title: String, post: String): ForumThread? {
    val open = opened ?: return null
    return scope
      .async {
        session.tried { aniList.startThread(it, open.first, title.trim(), post.trim()) }?.also { if (opened == open) add(it) }
      }
      .await()
  }

  /** First after the pinned ones. Popular counts comments, so it waits for its next read. */
  private fun add(thread: ForumThread) {
    for (sort in listOf(ThreadSort.Latest, ThreadSort.New)) {
      lists[sort]?.edit { list ->
        val (pinned, rest) = list.items.filter { it.id != thread.id }.partition(ForumThread::pinned)
        list.copy(items = pinned + thread + rest)
      }
    }
  }

  private fun edit(change: (List<ForumThread>) -> List<ForumThread>) {
    lists.values.forEach { list -> list.edit { it.copy(items = change(it.items)) } }
  }
}
