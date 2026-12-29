package com.anipoex.ui.community

import com.anipoex.shared.community.Comment
import com.anipoex.shared.community.ForumThread
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.community.OpenThreadState
import com.anipoex.shared.community.Paged
import com.anipoex.shared.community.Person
import com.anipoex.shared.community.Review
import com.anipoex.shared.community.Reviews
import com.anipoex.shared.community.ThreadSort
import com.anipoex.shared.community.Threads
import com.anipoex.shared.community.ThreadsState
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow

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

  override suspend fun start(title: String, post: String): ForumThread? = null
}

internal class FakeOpenThread : OpenThread {
  override val state = MutableStateFlow(OpenThreadState())
  override val problems = MutableSharedFlow<String>(extraBufferCapacity = 1)

  override fun open(thread: ForumThread) {
    state.value = OpenThreadState(thread)
  }

  override fun close() {
    state.value = OpenThreadState()
  }

  override fun front(yes: Boolean) = Unit

  override fun more(tapped: Boolean) = Unit

  override fun jumpToLatest() = Unit

  override fun fromStart() = Unit

  override fun seeFresh() = Unit

  override fun toggleFold(root: Int) = Unit

  override fun toggleSpoilers(comment: Int) = Unit

  override fun reply(to: Comment) = Unit

  override fun edit(comment: Comment) = Unit

  override fun cancel() = Unit

  override fun draft(text: String) = Unit

  override fun send() = Unit

  override fun like(comment: Comment) = Unit

  override fun remove(comment: Comment) = Unit

  override fun subscribe(yes: Boolean) = Unit
}
