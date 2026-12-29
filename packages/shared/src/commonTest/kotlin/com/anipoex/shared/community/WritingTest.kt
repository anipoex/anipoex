package com.anipoex.shared.community

import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.offline
import com.apollographql.apollo.api.http.HttpResponse
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertFalse
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.getAndUpdate
import kotlinx.coroutines.yield
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.int

private fun saved(id: Int) =
  json(200, """{"data":{"SaveThreadComment":${commentJson(id, user = 7).replace(""","childComments":null""", "")}}}""")

private fun deleted(field: String, yes: Boolean = true) =
  json(200, """{"data":{"$field":{"__typename":"Deleted","deleted":$yes}}}""")

class WritingTest {
  private val Forum.writing
    get() = open.state.value.writing

  private fun Forum.comment(id: Int) =
    open.state.value.comments.items.filterIsInstance<ThreadRow.Reply>().first { it.comment.id == id }

  private suspend fun Forum.sent() = open.state.first { it.writing.status != SendStatus.Sending }.writing.status

  private suspend fun Forum.send(text: String): SendStatus {
    open.draft(text)
    open.send()
    return sent()
  }

  @Test
  fun aCommentJoinsTheEnd() = forumTest { forum ->
    forum.openFirst()
    forum.write = { saved(13) }
    assertEquals(SendStatus.Idle, forum.send(" Hi "))
    assertEquals("Hi", forum.variable("SaveThreadComment", "comment").content)
    assertFalse("parentCommentId" in forum.server.variables.getValue("SaveThreadComment"))
    assertEquals(listOf("11", "12", "13"), forum.ids)
    assertEquals(2, forum.open.state.value.thread?.comments)
    assertEquals(2, forum.list.state.value.list.items.first().comments, "its row too")
    assertEquals(Fill("", 1), forum.writing.fill, "the field empties")
  }

  @Test
  fun aReadThatWasOnItsWayKeepsMyComment() = forumTest { forum ->
    forum.openFirst()
    val asked = CompletableDeferred<Unit>()
    val answer = CompletableDeferred<HttpResponse>()
    forum.comments = { asked.complete(Unit); answer.await() }
    val minute = async { forum.pass(1) }
    asked.await()
    forum.write = { saved(13) }
    forum.send("Hi")
    answer.complete(commentsJson(commentJson(11), commentJson(12)))
    minute.await()
    assertEquals(listOf("11", "12", "13"), forum.ids)
  }

  @Test
  fun afterAFullPageItIsOnTheNext() = forumTest { forum ->
    val full = Array(25) { commentJson(100 + it) }
    forum.comments = { page -> if (page == 1) commentsJson(*full) else commentsJson(commentJson(200, user = 7), last = 2) }
    forum.openFirst()
    forum.write = { saved(200) }
    forum.send("Hi")
    forum.open.state.first { it.comments.items.size == 26 }
    assertEquals("200", forum.ids.last())
  }

  @Test
  fun aReplyShowsUnderItsParentUnfolded() = forumTest { forum ->
    val replies = (21..24).joinToString(prefix = "[", postfix = "]") { commentJson(it) }
    forum.comments = { commentsJson(commentJson(11, replies)) }
    forum.openFirst()
    forum.open.reply(forum.comment(22).comment)
    assertEquals(Target.Reply(22, "user-22"), forum.writing.target)
    forum.write = { saved(30) }
    forum.send("Hi")
    assertEquals(22, forum.variable("SaveThreadComment", "parentCommentId").int)
    assertEquals(listOf("11", "21", "22", "fold-11", "30", "23", "24"), forum.ids)
    assertEquals("user-22", forum.comment(30).parent)
    assertEquals(Target.Thread, forum.writing.target)
  }

  @Test
  fun aFailedSendKeepsTheDraft() = forumTest { forum ->
    forum.openFirst()
    assertEquals(SendStatus.Failed, forum.send("Hi"))
    assertEquals(0 to true, forum.writing.fill.turn to forum.writing.canSend)
    assertEquals(1, forum.asked("SaveThreadComment"), "never again by itself")
    assertEquals("Discard this comment?", forum.writing.leaving?.title)
  }

  @Test
  fun aSecondTapSendsNothing() = forumTest { forum ->
    forum.openFirst()
    val answer = CompletableDeferred<HttpResponse>()
    forum.write = { answer.await() }
    forum.open.draft("Hi")
    forum.open.send()
    forum.open.send()
    assertEquals("Your comment is still sending", forum.writing.leaving?.title)
    forum.open.draft("Hi, more")
    answer.complete(saved(13))
    forum.sent()
    assertEquals(1, forum.asked("SaveThreadComment"))
    assertEquals(0 to true, forum.writing.fill.turn to forum.writing.canSend, "what was typed meanwhile stays")
  }

  @Test
  fun aReadThatAlreadyBringsMyReplyShowsItOnce() = forumTest { forum ->
    forum.openFirst()
    val answer = CompletableDeferred<HttpResponse>()
    forum.write = { answer.await() }
    forum.open.reply(forum.comment(11).comment)
    forum.open.draft("Hi")
    forum.open.send()
    forum.comments = { commentsJson(commentJson(11, "[${commentJson(30, user = 7)}]"), commentJson(12)) }
    forum.pass(1)
    answer.complete(saved(30))
    forum.sent()
    assertEquals(listOf("11", "30", "12"), forum.ids)
  }

  @Test
  fun aSendFromAnEarlierVisitLeavesThisOneAlone() = forumTest { forum ->
    forum.thread = { offline() }
    val thread = forum.openFirst().thread!!
    val answers = listOf(CompletableDeferred<HttpResponse>(), CompletableDeferred())
    val sends = MutableStateFlow(0)
    forum.write = { answers[sends.getAndUpdate { it + 1 }].await() }
    forum.open.draft("First")
    forum.open.send()
    sends.first { it == 1 }
    forum.open.close()
    forum.open.open(thread)
    forum.read()
    forum.open.draft("Second")
    forum.open.send()
    sends.first { it == 2 }
    // The first one ends, and the second still flies.
    answers[0].complete(saved(12))
    forum.open.state.first { it.thread?.comments == 2 }
    repeat(20) { yield() }
    assertEquals(SendStatus.Sending to false, forum.writing.run { status to canSend })
    answers[1].complete(saved(13))
    assertEquals(SendStatus.Idle, forum.sent())
  }

  @Test
  fun whatWasSentDoesNotComeBackAfterAnEdit() = forumTest { forum ->
    forum.openFirst()
    val answer = CompletableDeferred<HttpResponse>()
    forum.write = { answer.await() }
    forum.open.draft("Hi")
    forum.open.send()
    forum.open.edit(forum.comment(12).comment)
    answer.complete(saved(13))
    forum.sent()
    assertEquals(Target.Edit(12) to "c12", forum.writing.run { target to fill.text })
    forum.open.cancel()
    assertEquals("" to false, forum.writing.run { fill.text to canSend })
  }

  @Test
  fun whatIsTypedWhileAnEditFliesStays() = forumTest { forum ->
    forum.openFirst()
    val answer = CompletableDeferred<HttpResponse>()
    forum.write = { answer.await() }
    forum.open.edit(forum.comment(12).comment)
    forum.open.draft("Better")
    forum.open.send()
    forum.open.draft("Better still")
    answer.complete(saved(12))
    forum.sent()
    assertEquals(Triple(Target.Edit(12), "c12", true), forum.writing.run { Triple(target, fill.text, canSend) })
  }

  @Test
  fun editingGivesTheOldDraftBack() = forumTest { forum ->
    forum.openFirst()
    forum.open.draft("Half a thought")
    forum.open.edit(forum.comment(12).comment)
    assertEquals("c12", forum.writing.fill.text)
    forum.write = { saved(12) }
    forum.send("Better")
    assertEquals("Better", forum.comment(12).comment.text)
    assertEquals(Target.Thread to "Half a thought", forum.writing.run { target to fill.text })
  }

  @Test
  fun onlyMineCanChange() = forumTest { forum ->
    forum.comments = { commentsJson(commentJson(11), commentJson(12, user = 7)) }
    forum.openFirst()
    assertEquals(Allowed(reply = true, edit = false, remove = false), forum.comment(11).allowed)
    assertEquals(Allowed(reply = true, edit = true, remove = true), forum.comment(12).allowed)
    assertTrue(forum.open.state.value.post!!.allowed.remove, "the thread is mine")
  }

  @Test
  fun aLockedThreadTakesNoReplies() = forumTest { forum ->
    forum.threads = { threadsJson(threadJson(1, locked = true)) }
    forum.thread = { offline() }
    forum.comments = { commentsJson(commentJson(12, user = 7)) }
    forum.openFirst()
    assertEquals(Allowed(reply = false, edit = false, remove = false), forum.comment(12).allowed)
    assertEquals(Allowed(reply = false, edit = false, remove = true), forum.open.state.value.post!!.allowed)
  }

  @Test
  fun aDeletedCommentWithRepliesStays() = forumTest { forum ->
    forum.comments = { commentsJson(commentJson(11, "[${commentJson(21)}]"), commentJson(12)) }
    forum.openFirst()
    forum.write = { deleted("DeleteThreadComment") }
    forum.open.remove(forum.comment(12).comment)
    assertTrue(forum.comment(12).deleting)
    assertEquals("Your comment is still being deleted", forum.writing.leaving?.title)
    forum.open.state.first { it.comments.items.size == 2 }
    forum.open.remove(forum.comment(11).comment)
    forum.open.state.first { state -> state.comments.items.any { it is ThreadRow.Reply && it.comment.text == "Comment deleted" } }
    assertEquals(listOf("11", "21"), forum.ids)
    assertFalse(forum.comment(11).allowed.reply)
    assertNull(forum.writing.leaving)
  }

  @Test
  fun aRefusedDeleteKeepsTheComment() = forumTest { forum ->
    forum.openFirst()
    forum.write = { deleted("DeleteThreadComment", yes = false) }
    val problem = async { forum.open.problems.first() }
    testScheduler.runCurrent()
    forum.open.remove(forum.comment(12).comment)
    assertEquals("Couldn't delete the comment", problem.await())
    assertFalse(forum.comment(12).deleting)
  }

  @Test
  fun deletingTheThreadClosesIt() = forumTest { forum ->
    val post = forum.openFirst().post!!.comment
    forum.write = { deleted("DeleteThread") }
    forum.open.remove(post)
    forum.open.state.first { it.gone == "Thread deleted" }
    assertEquals(1, forum.variable("DeleteThread", "id").int)
    assertEquals(listOf(2), forum.list.state.value.list.items.map { it.id })
  }

  @Test
  fun thePostIsLikedAsAThread() = forumTest { forum ->
    val post = forum.openFirst().post!!.comment
    forum.write = {
      json(200, """{"data":{"ToggleLikeV2":{"__typename":"Thread","id":1,"likeCount":9,"isLiked":true}}}""")
    }
    forum.open.like(post)
    assertEquals(4, forum.open.state.value.post!!.comment.likes, "at once")
    forum.open.state.first { it.post!!.comment.likes == 9 }
    assertEquals("THREAD", forum.variable("ToggleLike", "type").content)
    assertEquals(1, forum.variable("ToggleLike", "id").int)
  }

  @Test
  fun aRefusedSubscriptionGoesBack() = forumTest { forum ->
    forum.openFirst()
    forum.open.subscribe(true)
    assertEquals(true, forum.open.state.value.thread?.subscribed)
    forum.open.state.first { it.thread?.subscribed == false }
  }

  @Test
  fun aSecondTapOnTheBellWaits() = forumTest { forum ->
    forum.openFirst()
    val problem = async { forum.open.problems.first() }
    testScheduler.runCurrent()
    forum.open.subscribe(true)
    forum.open.subscribe(false)
    problem.await()
    assertEquals(false, forum.open.state.value.thread?.subscribed)
    assertEquals(1, forum.asked("ToggleThreadSubscription"))
  }

  @Test
  fun aLateReadDoesNotUndoTheBell() = forumTest { forum ->
    val row = CompletableDeferred<HttpResponse>()
    val answer = CompletableDeferred<HttpResponse>()
    forum.thread = { row.await() }
    forum.openFirst()
    forum.write = { answer.await() }
    forum.open.subscribe(true)
    row.complete(json(200, """{"data":{"Thread":${threadJson(1)}}}"""))
    forum.open.state.first { it.thread?.subscribed == false }
    answer.complete(json(200, """{"data":{"ToggleThreadSubscription":{"__typename":"Thread","id":1,"isSubscribed":true}}}"""))
    forum.open.state.first { it.thread?.subscribed == true }
  }

  @Test
  fun signingOutClosesTheThread() = forumTest { forum ->
    forum.openFirst()
    forum.session.signOut()
    forum.open.state.first { it.thread == null }
  }

  @Test
  fun aCommentDeletedElsewhereGoesToo() = forumTest { forum ->
    forum.openFirst()
    forum.write = { json(404, """{"errors":[{"message":"Not Found.","status":404}],"data":{"DeleteThreadComment":null}}""") }
    forum.open.remove(forum.comment(12).comment)
    forum.open.state.first { it.comments.items.size == 1 }
    assertEquals(listOf("11"), forum.ids)
  }

  @Test
  fun aNewThreadGoesAfterThePinnedOnes() = forumTest { forum ->
    forum.threads = { threadsJson(threadJson(3, pinned = true), threadJson(1)) }
    forum.list.open(1)
    forum.listed()
    assertNull(forum.list.start("A new thread", "What do you think?"))
    forum.write = { json(200, """{"data":{"SaveThread":${threadJson(9)}}}""") }
    assertEquals(9, forum.list.start(" A new thread ", "What do you think?")?.id)
    assertEquals("A new thread", forum.variable("SaveThread", "title").content)
    assertEquals(listOf(3, 9, 1), forum.list.state.value.list.items.map { it.id })
    assertFalse(forum.server.variables.getValue("SaveThread").values.any { it is JsonNull })
  }

  @Test
  fun aNewThreadNeedsSixAndTenCharacters() {
    assertEquals("The title needs at least 6 characters.", threadProblem(" Short ", "A long enough post"))
    assertEquals("The post needs at least 10 characters.", threadProblem("A fine title", " too short "))
    assertNull(threadProblem("A fine title", "A long enough post"))
  }

  @Test
  fun spoilerMarksGoAroundTheSelection() {
    assertEquals(Marked("it was ~!her!~", 14), wrapSpoiler("it was her", 7, 10))
    assertEquals(Marked("a~!!~b", 3), wrapSpoiler("ab", 1, 1))
    assertEquals(Marked("a~!bc!~", 7), wrapSpoiler("abc", 3, 1))
    assertEquals(Marked("ab~!!~", 4), wrapSpoiler("ab", 9, 9))
  }
}
