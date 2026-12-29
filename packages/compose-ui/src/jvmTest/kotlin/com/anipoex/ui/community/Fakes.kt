package com.anipoex.ui.community

import com.anipoex.shared.community.Allowed
import com.anipoex.shared.community.Comment
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.community.Fill
import com.anipoex.shared.community.ForumThread
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.community.OpenThreadState
import com.anipoex.shared.community.Paged
import com.anipoex.shared.community.Person
import com.anipoex.shared.community.Review
import com.anipoex.shared.community.Reviews
import com.anipoex.shared.community.Target
import com.anipoex.shared.community.ThreadRow
import com.anipoex.shared.community.ThreadSort
import com.anipoex.shared.community.Threads
import com.anipoex.shared.community.ThreadsState
import com.anipoex.shared.community.Writing
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update

internal fun review(id: Int) = Review(id, "user-$id", null, 80, 12, "Summary $id.", "https://example.com/$id")

internal fun thread(id: Int, pinned: Boolean = false) =
  ForumThread(id, "Thread $id", Person(id, "user-$id", null), pinned, false, false, 4, 0, null, null)

internal class FakeReviews : Reviews {
  override val state = MutableStateFlow(Paged<Review>(ended = true))
  val asked = mutableListOf<Boolean>()

  override fun more(tapped: Boolean) {
    asked += tapped
  }
}

internal class FakeThreads : Threads {
  override val state = MutableStateFlow(ThreadsState(ThreadSort.Latest, 1, Paged(ended = true)))
  val opened = mutableListOf<Int>()

  override fun open(manga: Int) {
    opened += manga
  }

  override fun more(tapped: Boolean) = Unit

  override fun sort(by: ThreadSort) {
    state.value = state.value.copy(sort = by)
  }

  /** What a new thread gets back. */
  var answer = CompletableDeferred<ForumThread?>()

  override suspend fun start(title: String, post: String): ForumThread? = answer.await()
}

internal fun comment(id: Int, name: String, text: String, likes: Int = 0) =
  Comment(id, Person(id, name, null), text, 0, likes, liked = false, locked = false, url = "https://example.com/$id")

internal fun row(comment: Comment, parent: String? = null, mine: Boolean = false, revealed: Boolean = false) =
  ThreadRow.Reply(comment, if (parent == null) 0 else 1, emptyList(), null, parent, revealed, Allowed(true, mine, mine))

/** Writes down what it is asked, and moves only what a sheet needs to answer the user. */
internal class FakeOpenThread : OpenThread {
  override val state = MutableStateFlow(OpenThreadState())
  override val problems = MutableSharedFlow<String>(extraBufferCapacity = 1)
  val said = mutableListOf<String>()

  fun shows(vararg rows: ThreadRow) {
    state.value = OpenThreadState(thread(1), row(comment(-1, "user-1", "The post")), Paged(rows.toList(), ended = true))
  }

  fun writes(change: (Writing) -> Writing) = state.update { it.copy(writing = change(it.writing)) }

  override fun open(thread: ForumThread) {
    state.value = OpenThreadState(thread, comments = Paged(ended = true))
  }

  override fun close() {
    said += "close"
    state.value = OpenThreadState()
  }

  override fun front(yes: Boolean) {
    said += "front $yes"
  }

  override fun more(tapped: Boolean) = Unit

  override fun jumpToLatest() = Unit

  override fun fromStart() = Unit

  override fun seeFresh() {
    said += "see fresh"
  }

  override fun toggleFold(root: Int) {
    said += "fold $root"
  }

  override fun toggleSpoilers(comment: Int) {
    said += "spoilers $comment"
  }

  override fun reply(to: Comment) = writes { it.copy(target = Target.Reply(to.id, to.person.name), focus = it.focus + 1) }

  override fun edit(comment: Comment) = writes {
    it.copy(target = Target.Edit(comment.id), fill = Fill(comment.text, it.fill.turn + 1), focus = it.focus + 1)
  }

  override fun cancel() = writes { it.copy(target = Target.Thread) }

  override fun draft(text: String) = writes {
    val discard = Confirm("Discard this comment?", null, "Discard", "Keep editing", destructive = true)
    it.copy(canSend = text.isNotBlank(), leaving = discard.takeIf { text.isNotBlank() })
  }

  override fun send() {
    said += "send"
  }

  override fun like(comment: Comment) {
    said += "like ${comment.id}"
  }

  override fun remove(comment: Comment) {
    said += "remove ${comment.id}"
  }

  override fun subscribe(yes: Boolean) {
    said += "subscribe $yes"
  }
}
