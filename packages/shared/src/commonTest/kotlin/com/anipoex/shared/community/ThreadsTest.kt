package com.anipoex.shared.community

import com.anipoex.shared.Memory
import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.library.MemoryStore
import com.anipoex.shared.session.Session
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Duration.Companion.minutes
import kotlin.time.Duration.Companion.seconds
import kotlin.time.Instant
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.runTest
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonPrimitive

internal fun threadJson(id: Int, pinned: Boolean = false, comments: Int = 1, locked: Boolean = false) =
  """{"__typename":"Thread","id":$id,"title":"Thread $id\n","body":"Post $id","isSticky":$pinned,"isLocked":$locked,
  "isSubscribed":false,"isLiked":false,"replyCount":$comments,"likeCount":3,"repliedAt":100,"createdAt":50,"siteUrl":null,
  "user":{"__typename":"User","id":7,"name":"Reader","avatar":null},"replyUser":{"__typename":"User","id":2,"name":"user-2"}}"""

internal fun threadsJson(vararg threads: String, next: Boolean = false) =
  json(
    200,
    """{"data":{"Page":{"__typename":"Page","pageInfo":{"__typename":"PageInfo","hasNextPage":$next},
    "threads":[${threads.joinToString()}]}}}""",
  )

internal fun commentJson(id: Int, replies: String = "null", user: Int = id) =
  """{"__typename":"ThreadComment","id":$id,"comment":"c$id","createdAt":$id,"likeCount":0,"isLiked":false,"isLocked":false,
  "siteUrl":null,"user":{"__typename":"User","id":$user,"name":"user-$user","avatar":null},"childComments":$replies}"""

internal fun commentsJson(vararg comments: String, last: Int = 1, next: Boolean = false) =
  json(
    200,
    """{"data":{"Page":{"__typename":"Page","pageInfo":{"__typename":"PageInfo","hasNextPage":$next,"lastPage":$last},
    "threadComments":[${comments.joinToString()}]}}}""",
  )

/** A forum that answers what the test says, and where time passes only when it says so. */
internal class Forum(scope: CoroutineScope, saved: Memory = Memory()) {
  var threads: suspend () -> HttpResponse = { threadsJson(threadJson(1), threadJson(2)) }
  var thread: suspend () -> HttpResponse = { json(200, """{"data":{"Thread":${threadJson(1)}}}""") }
  var comments: suspend (page: Int) -> HttpResponse = { commentsJson(commentJson(11), commentJson(12)) }
  var write: suspend (String) -> HttpResponse = { offline() }

  val server: FakeAniList = FakeAniList {
    when (it) {
      "Viewer" -> viewer()
      "MangaThreads" -> threads()
      "OneThread" -> thread()
      "ForumReplies" -> comments(variable("ForumReplies", "page").int)
      else -> write(it)
    }
  }
  var now = Instant.fromEpochSeconds(0)
  private val minutes = Channel<Unit>()
  private val pausing = MutableStateFlow(false)
  val client = AniList(Device(), server)
  val session = Session(MemoryStore("abc"), "5", client, scope)
  val list = AniListThreads(client, session, saved, scope, ::now)
  val open = AniListOpenThread(client, session, list, scope, ::now) {
      pausing.value = true
      minutes.receive()
    }

  /** The open thread has done all it does in [count] minutes. */
  suspend fun pass(count: Int) = repeat(count) {
    pausing.first { it }
    pausing.value = false
    now += 1.minutes
    minutes.send(Unit)
    pausing.first { it }
  }

  fun variable(operation: String, name: String) = server.variables.getValue(operation).getValue(name).jsonPrimitive

  fun asked(operation: String) = server.asked.count { it == operation }

  suspend fun listed() = list.state.first { !it.list.loading }

  suspend fun read() = open.state.first { !it.comments.loading }

  suspend fun openFirst(): OpenThreadState {
    list.open(1)
    open.open(listed().list.items.first())
    return read()
  }

  val ids
    get() = open.state.value.comments.items.map { it.key }
}

internal fun forumTest(body: suspend TestScope.(Forum) -> Unit) =
  runTest(timeout = 10.seconds) {
    val forum = Forum(backgroundScope)
    forum.session.refresh().join()
    body(forum)
  }

class ThreadsTest {
  @Test
  fun eachSortKeepsItsOwnPages() = forumTest { forum ->
    forum.list.open(1)
    assertEquals(listOf(1, 2), forum.listed().list.items.map { it.id })
    forum.threads = { threadsJson(threadJson(3)) }
    forum.list.sort(ThreadSort.Popular)
    assertEquals(listOf(3), forum.listed().list.items.map { it.id })
    forum.list.sort(ThreadSort.Latest)
    assertEquals(listOf(1, 2), forum.list.state.value.list.items.map { it.id })
    assertEquals(2, forum.asked("MangaThreads"))
  }

  @Test
  fun theSortStaysOnTheDevice() = runTest {
    val saved = Memory()
    Forum(backgroundScope, saved).list.sort(ThreadSort.New)
    assertEquals(ThreadSort.New, Forum(backgroundScope, saved).list.state.value.sort)
  }

  @Test
  fun comingBackAsksOnlyWhenItIsOld() = forumTest { forum ->
    forum.list.open(1)
    forum.listed()
    forum.list.open(1)
    assertEquals(1, forum.asked("MangaThreads"))
    forum.now += 11.minutes
    forum.list.open(1)
    forum.listed()
    assertEquals(2, forum.asked("MangaThreads"))
  }

  @Test
  fun aRowSaysWhoCommentedLast() = forumTest { forum ->
    forum.threads = { threadsJson(threadJson(1, pinned = true)) }
    forum.list.open(1)
    val thread = forum.listed().list.items.single()
    assertEquals("Thread 1", thread.title)
    assertTrue(thread.latest.startsWith("user-2 replied "))
    assertTrue(thread.spoken.startsWith("Thread 1, pinned, by Reader, 1 comment, user-2 replied "))
  }

  @Test
  fun aFirstPageThatFailsOffersRetry() = forumTest { forum ->
    forum.threads = { offline() }
    forum.list.open(1)
    assertTrue(forum.listed().list.failed)
    forum.threads = { threadsJson() }
    forum.list.more(tapped = true)
    assertEquals(true to 0, forum.listed().list.run { ended to items.size })
  }
}

class OpenThreadTest {
  @Test
  fun aThreadOpensOnItsPost() = forumTest { forum ->
    val state = forum.openFirst()
    assertEquals("Post 1", state.post?.comment?.text)
    assertEquals(listOf("11", "12"), forum.ids)
    assertTrue(state.comments.ended)
  }

  @Test
  fun jumpToLatestOpensTheLastPage() = forumTest { forum ->
    forum.comments = { page -> commentsJson(commentJson(page * 10), last = 4, next = page < 4) }
    assertTrue(forum.openFirst().canJump)
    forum.open.jumpToLatest()
    val state = forum.read()
    assertEquals(listOf("40"), forum.ids)
    assertEquals(true to false, state.jumped to state.canJump)
    forum.open.fromStart()
    forum.read()
    assertEquals(listOf("10"), forum.ids)
  }

  @Test
  fun newCommentsWaitBehindThePill() = forumTest { forum ->
    forum.openFirst()
    forum.comments = { commentsJson(commentJson(11), commentJson(12), commentJson(13)) }
    forum.pass(1)
    assertEquals("1 new comment", forum.read().fresh)
    assertEquals(listOf("11", "12", "13"), forum.ids)
    forum.open.seeFresh()
    assertNull(forum.open.state.value.fresh)
  }

  @Test
  fun aPageThatBeganIsLoadedFromThePill() = forumTest { forum ->
    forum.openFirst()
    forum.comments = { page -> if (page == 1) commentsJson(commentJson(11), commentJson(12), last = 2, next = true) else commentsJson(commentJson(20), last = 2) }
    forum.pass(1)
    assertEquals("New comments", forum.read().fresh)
    forum.open.seeFresh()
    forum.read()
    assertEquals(listOf("11", "12", "20"), forum.ids)
  }

  @Test
  fun itAsksEachMinuteOnlyWhileInUse() = forumTest { forum ->
    forum.openFirst()
    forum.open.front(false)
    forum.pass(3)
    assertEquals(1, forum.asked("ForumReplies"))
    forum.open.front(true)
    forum.pass(9)
    assertEquals(3, forum.asked("ForumReplies"), "until five minutes untouched")
  }

  @Test
  fun aRateLimitPausesTheReading() = forumTest { forum ->
    forum.openFirst()
    forum.comments = { json(429, "{}") }
    forum.pass(2)
    assertEquals(2, forum.asked("ForumReplies"))
    assertFalse(forum.open.state.value.comments.failed)
  }

  @Test
  fun aDeletedThreadLeavesTheList() = forumTest { forum ->
    forum.thread = { json(404, """{"errors":[{"message":"Not Found.","status":404}],"data":{"Thread":null}}""") }
    forum.openFirst()
    forum.open.state.first { it.gone == "This thread no longer exists" }
    assertEquals(listOf(2), forum.list.state.value.list.items.map { it.id })
  }

  @Test
  fun aSpoilerIsShownWhenAsked() = forumTest { forum ->
    forum.openFirst()
    forum.open.toggleSpoilers(-1)
    assertTrue(forum.open.state.value.post!!.revealed)
    forum.open.toggleSpoilers(-1)
    assertFalse(forum.open.state.value.post!!.revealed)
  }

  @Test
  fun aFoldOpensWithoutAsking() = forumTest { forum ->
    val replies = (21..24).joinToString(prefix = "[", postfix = "]") { commentJson(it) }
    forum.comments = { commentsJson(commentJson(11, replies)) }
    forum.openFirst()
    assertEquals(listOf("11", "21", "22", "fold-11"), forum.ids)
    forum.open.toggleFold(11)
    assertEquals(6, forum.ids.size)
    assertEquals(1, forum.asked("ForumReplies"))
  }
}
