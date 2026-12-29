package com.anipoex.shared.community

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Gone
import com.anipoex.shared.session.Session
import com.apollographql.apollo.exception.ApolloException
import kotlin.time.Clock
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch

data class OpenThreadState(
  /** Null while none is open. */
  val thread: ForumThread? = null,
  val post: ThreadRow.Reply? = null,
  /** Oldest first, the only order AniList gives. */
  val comments: Paged<ThreadRow> = Paged(),
  /** "2 new comments": they came at the end since the user last looked. */
  val fresh: String? = null,
  /** There are pages between what is read and the last one. */
  val canJump: Boolean = false,
  /** It began at the last page, not at the first. */
  val jumped: Boolean = false,
  /** Someone deleted it: there is nothing left to show. */
  val gone: Boolean = false,
)

/** Untouched for this long, it asks for nothing. */
private val IDLE = 5.minutes
private val HOLD = 2.minutes

/** The thread that is open, one at a time. Call it from the main thread. */
interface OpenThread {
  val state: StateFlow<OpenThreadState>

  /** One of the list's. */
  fun open(thread: ForumThread)

  fun close()

  /** Whether the app is in front: behind others it asks for nothing. */
  fun front(yes: Boolean)

  /** Asks for the next page: when the end shows, or when its button is [tapped]. */
  fun more(tapped: Boolean = false)

  /** To the last page, where the newest comments are. */
  fun jumpToLatest()

  fun fromStart()

  /** The new comments are at the end, or on a page yet to load. */
  fun seeFresh()

  fun toggleFold(root: Int)

  fun toggleSpoilers(comment: Int)
}

internal class AniListOpenThread(
  private val aniList: AniList,
  private val session: Session,
  private val threads: AniListThreads,
  private val scope: CoroutineScope,
  private val now: () -> Instant = Clock.System::now,
  private val pause: suspend () -> Unit = { delay(1.minutes) },
) : OpenThread {
  private val mutableState = MutableStateFlow(OpenThreadState())
  override val state: StateFlow<OpenThreadState> = mutableState

  private var pages: Pager<Node>? = null
  private var start = 1
  private var last = 1
  private var unfolded = emptySet<Int>()
  private var revealed = emptySet<Int>()
  private var fresh = 0
  private var freshPage = false
  private var pace = Pace(now)

  private var work: Job? = null
  private var usedAt = now()
  private var heldUntil = Instant.DISTANT_PAST
  private var front = true

  override fun open(thread: ForumThread) {
    close()
    mutableState.value = OpenThreadState(thread)
    pace = Pace(now)
    from(1)
    work = scope.launch {
      launch { check(thread.id) }
      while (true) {
        pause()
        poll(thread.id)
      }
    }
  }

  override fun close() {
    work?.cancel()
    pages?.cancel()
    pages = null
    unfolded = emptySet()
    revealed = emptySet()
    mutableState.value = OpenThreadState()
  }

  override fun front(yes: Boolean) {
    front = yes
  }

  override fun more(tapped: Boolean) {
    used()
    pages?.more(tapped)
  }

  override fun jumpToLatest() = from(last)

  override fun fromStart() = from(1)

  override fun seeFresh() {
    val more = freshPage
    seen()
    if (more) more(tapped = true)
    show()
  }

  override fun toggleFold(root: Int) {
    used()
    unfolded = if (root in unfolded) unfolded - root else unfolded + root
    show()
  }

  override fun toggleSpoilers(comment: Int) {
    revealed = if (comment in revealed) revealed - comment else revealed + comment
    show()
  }

  private fun used() {
    usedAt = now()
  }

  private fun seen() {
    fresh = 0
    freshPage = false
  }

  private fun from(page: Int) {
    val thread = state.value.thread ?: return
    used()
    seen()
    pages?.cancel()
    start = page
    last = page
    val comments =
      Pager<Node>(session, scope, pace, next = page, id = { it.comment.id }, show = { show() }) { token, asked ->
        val (comments, lastPage) = aniList.comments(token, thread.id, asked)
        last = lastPage
        comments
      }
    pages = comments
    comments.more(tapped = true)
  }

  /** Its row may be minutes old. */
  private suspend fun check(id: Int) {
    try {
      session.ask { aniList.thread(it, id) }?.let(::put)
    } catch (_: Gone) {
      gone(id)
    } catch (_: ApolloException) {
      // What the row said stays.
    }
  }

  private fun gone(id: Int) {
    threads.remove(id)
    pages?.cancel()
    work?.cancel()
    mutableState.value = state.value.copy(gone = true)
  }

  private fun put(thread: ForumThread) {
    threads.replace(thread)
    mutableState.value = state.value.copy(thread = thread)
    show()
  }

  /** The last page read, again: AniList can't say what is new. */
  private suspend fun poll(id: Int) {
    val pages = pages ?: return
    if (!front || now() - usedAt > IDLE || now() < heldUntil) return
    if (pages.next == start || pages.list.loading) return
    val asked = pages.next - 1
    val had = pages.list
    val (page, lastPage) =
      try {
        session.ask { aniList.comments(it, id, asked) } ?: return
      } catch (error: ApolloException) {
        if (error.limited) heldUntil = now() + HOLD
        return
      }
    // The user paged or jumped meanwhile.
    if (this.pages !== pages || pages.next != asked + 1 || pages.list.loading) return
    last = lastPage
    val known = pages.list.items.mapTo(mutableSetOf()) { it.comment.id }
    fresh += page.items.count { it.comment.id !in known }
    if (had.ended && page.next) freshPage = true
    pages.edit { it.copy(merged(it.items, page.items), ended = !page.next) }
  }

  private fun show() {
    val thread = state.value.thread ?: return
    val pages = pages ?: return
    val list = pages.list
    val rows = rows(list.items, unfolded, revealed)
    mutableState.value =
      state.value.copy(
        post = thread.post?.let { rows(listOf(Node(it)), emptySet(), revealed).single() as ThreadRow.Reply },
        comments = Paged(rows, list.loading, list.failed, list.paused, list.ended),
        fresh = if (fresh > 0) "$fresh new ${if (fresh == 1) "comment" else "comments"}" else "New comments".takeIf { freshPage },
        canJump = start == 1 && last >= pages.next,
        jumped = start > 1,
      )
  }
}

/** Oldest first, so a page read again takes the place of all it covers. */
internal fun merged(held: List<Node>, page: List<Node>): List<Node> {
  val first = page.firstOrNull()?.comment?.id ?: return held
  return held.filter { it.comment.id < first } + page
}
