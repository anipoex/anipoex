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
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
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
  /** It was deleted, and this says so: there is nothing left to show. */
  val gone: String? = null,
  val writing: Writing = Writing(),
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

  /** What went wrong, for a passing message. */
  val problems: SharedFlow<String>

  fun reply(to: Comment)

  /** Fills the field with it; the draft it had comes back after. */
  fun edit(comment: Comment)

  /** Back to a comment on the thread; the draft stays. */
  fun cancel()

  /** What the field holds, as it's typed. */
  fun draft(text: String)

  fun send()

  fun like(comment: Comment)

  /** The thread itself, when it's the opening post. The user already said yes. */
  fun remove(comment: Comment)

  fun subscribe(yes: Boolean)
}

private const val PER_PAGE = 25
private const val DELETED = "Comment deleted"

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

  private val mutableProblems = MutableSharedFlow<String>(extraBufferCapacity = 1)
  override val problems: SharedFlow<String> = mutableProblems

  private val likes =
    Likes(
      scope,
      send = { comment -> session.tried { aniList.flipLike(it, comment) } },
      show = { comment, like -> change(comment) { it.copy(liked = like.liked, likes = like.count) } },
      failed = { problem("Couldn't change the like") },
    )
  private var draft = ""
  /** What the field had when an edit began. */
  private var kept: String? = null
  private var deleting = emptySet<Int>()
  /** The threads whose bell AniList hasn't answered for. */
  private val ringing = mutableSetOf<Int>()
  private var account: String? = null

  init {
    scope.launch { session.state.collect { if (state.value.thread != null && session.token != account) close() } }
  }

  private val writing
    get() = state.value.writing

  override fun open(thread: ForumThread) {
    close()
    account = session.token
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
    deleting = emptySet()
    draft = ""
    kept = null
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
      gone(id, "This thread no longer exists")
    } catch (_: ApolloException) {
      // What the row said stays.
    }
  }

  private fun gone(id: Int, why: String) {
    threads.remove(id)
    if (state.value.thread?.id != id) return
    pages?.cancel()
    work?.cancel()
    mutableState.value = state.value.copy(gone = why)
  }

  override fun reply(to: Comment) {
    aim(if (to.id < 0) Target.Thread else Target.Reply(to.id, to.person.name))
  }

  override fun edit(comment: Comment) {
    aim(Target.Edit(comment.id))
  }

  override fun cancel() = aim(Target.Thread, focus = false)

  private fun aim(target: Target, focus: Boolean = true) {
    used()
    val before = writing
    val status = if (before.status == SendStatus.Sending) before.status else SendStatus.Idle
    write(before.copy(target = target, status = status, focus = before.focus + if (focus) 1 else 0))
    if (target == before.target) return
    if (target is Target.Edit) {
      if (kept == null) kept = draft
      fill(pages?.list?.items?.find(target.comment)?.comment?.text.orEmpty())
    } else {
      kept?.let(::fill)
      kept = null
    }
  }

  private fun fill(text: String) {
    draft = text
    write(writing.copy(fill = Fill(text, writing.fill.turn + 1)))
  }

  override fun draft(text: String) {
    used()
    draft = text
    write(writing)
  }

  private fun write(next: Writing) {
    val drafted = draft.isNotBlank()
    mutableState.value =
      state.value.copy(
        writing =
          next.copy(
            canSend = drafted && next.status != SendStatus.Sending,
            leaving =
              leavingComment(next.status, drafted, deletingThread = deleting.any { it < 0 }, deletingComment = deleting.any { it > 0 }),
          )
      )
  }

  override fun send() {
    val thread = state.value.thread ?: return
    val text = draft
    val target = writing.target
    if (!writing.canSend) return
    write(writing.copy(status = SendStatus.Sending))
    val visit = work
    scope.launch {
      val sent = session.tried { deliver(it, thread.id, target, text.trim()) } != null
      // Closed meanwhile, and maybe opened again.
      if (state.value.thread == null || work !== visit) return@launch
      write(writing.copy(status = if (sent) SendStatus.Idle else SendStatus.Failed))
      if (!sent) return@launch
      // What was kept for after an edit is posted already.
      if (target !is Target.Edit && kept == text) kept = ""
      // Text typed while it flew stays, and so does what it's for.
      if (draft != text) return@launch
      fill("")
      if (writing.target == target) cancel()
    }
  }

  private suspend fun deliver(token: String, thread: Int, target: Target, text: String) {
    if (target is Target.Edit) {
      aniList.editComment(token, target.comment, text)
      change(target.comment) { it.copy(text = text) }
      return
    }
    val parent = (target as? Target.Reply)?.comment
    val saved = Node(aniList.comment(token, thread, parent, text))
    count(thread, 1)
    if (state.value.thread?.id == thread) add(saved, parent)
  }

  private fun add(saved: Node, parent: Int?) {
    val pages = pages ?: return
    val items = pages.list.items
    if (parent != null) {
      items.find { it.holds(parent) }?.let { unfolded += it.comment.id }
      pages.edit { list -> list.copy(items = list.items.edited(parent) { it.copy(replies = it.replies.with(saved)) }) }
    } else if (pages.list.ended && !(items.isNotEmpty() && items.size % PER_PAGE == 0)) {
      pages.edit { list -> list.copy(items = list.items.with(saved)) }
    } else if (pages.list.ended) {
      // The last page was full, so it began the next one.
      pages.edit { it.copy(ended = false) }
      pages.more(tapped = true)
    }
  }

  override fun like(comment: Comment) {
    used()
    likes.tap(comment.id, Like(comment.liked, comment.likes))
  }

  override fun remove(comment: Comment) {
    val thread = state.value.thread?.id ?: return
    if (comment.id in deleting) return
    deleting += comment.id
    write(writing)
    show()
    scope.launch {
      val deleted =
        session.tried {
          if (comment.id < 0) aniList.deleteThread(it, thread) else aniList.deleteComment(it, comment.id)
        } != null
      if (state.value.thread?.id == thread) {
        deleting -= comment.id
        write(writing)
        show()
      }
      when {
        !deleted -> problem(if (comment.id < 0) "Couldn't delete the thread" else "Couldn't delete the comment")
        comment.id < 0 -> gone(thread, "Thread deleted")
        else -> {
          if (writing.target.comment == comment.id) cancel()
          pages?.edit { list ->
            list.copy(
              items =
                list.items.edited(comment.id) { node ->
                  node.copy(comment = node.comment.copy(text = DELETED, deleted = true)).takeIf { node.replies.isNotEmpty() }
                }
            )
          }
          count(thread, -1)
        }
      }
    }
  }

  override fun subscribe(yes: Boolean) {
    val thread = state.value.thread ?: return
    if (thread.subscribed == yes || !ringing.add(thread.id)) return
    put(thread.copy(subscribed = yes))
    scope.launch {
      val done = session.tried { aniList.subscribe(it, thread.id, yes) } != null
      ringing -= thread.id
      // Also when done: the thread may have been read from before.
      find(thread.id)?.let { put(it.copy(subscribed = yes == done)) }
      if (!done) problem("Couldn't change the subscription")
    }
  }

  /** The list may have been read again without it. */
  private fun find(thread: Int) = state.value.thread?.takeIf { it.id == thread } ?: threads.find(thread)

  private fun problem(what: String) {
    mutableProblems.tryEmit(what)
  }

  /** A comment, a reply or, by its negative id, a thread's post, wherever it shows. */
  private fun change(comment: Int, change: (Comment) -> Comment) {
    if (comment < 0) find(-comment)?.let { put(it.copy(post = it.post?.let(change))) }
    else pages?.edit { list -> list.copy(items = list.items.edited(comment) { it.copy(comment = change(it.comment)) }) }
  }

  private fun count(thread: Int, more: Int) {
    find(thread)?.let { put(it.copy(comments = maxOf(0, it.comments + more))) }
  }

  private fun put(thread: ForumThread) {
    threads.replace(thread)
    if (state.value.thread?.id != thread.id) return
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
    // The user paged, jumped or wrote meanwhile, and this may not have it.
    if (this.pages !== pages || pages.list !== had) return
    last = lastPage
    val known = had.items.mapTo(mutableSetOf()) { it.comment.id }
    fresh += page.items.count { it.comment.id !in known }
    if (had.ended && page.next) freshPage = true
    pages.edit { it.copy(merged(it.items, page.items), ended = !page.next) }
  }

  private fun show() {
    val thread = state.value.thread ?: return
    val pages = pages ?: return
    val list = pages.list
    val shown = Shown(unfolded, revealed, deleting, session.viewer?.id, thread.locked)
    val rows = rows(list.items, shown)
    mutableState.value =
      state.value.copy(
        post = thread.post?.let { rows(listOf(Node(it)), shown).single() as ThreadRow.Reply },
        comments = Paged(rows, list.loading, list.failed, list.paused, list.ended),
        fresh = if (fresh > 0) "$fresh new ${if (fresh == 1) "comment" else "comments"}" else "New comments".takeIf { freshPage },
        canJump = start == 1 && last >= pages.next,
        jumped = start > 1,
      )
  }
}

/** A read may have brought it already. */
private fun List<Node>.with(saved: Node) = filter { it.comment.id != saved.comment.id } + saved

/** Oldest first, so a page read again takes the place of all it covers. */
internal fun merged(held: List<Node>, page: List<Node>): List<Node> {
  val first = page.firstOrNull()?.comment?.id ?: return held
  return held.filter { it.comment.id < first } + page
}
