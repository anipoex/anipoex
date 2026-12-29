package com.anipoex.shared.community

import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull
import kotlin.test.assertTrue
import kotlin.time.Clock

private fun reply(id: Any, vararg replies: Any?, user: Any? = mapOf("id" to 9, "name" to "user-$id")): Map<String, Any?> =
  mapOf("id" to id, "comment" to "c$id", "user" to user, "childComments" to replies.toList())

internal fun node(id: Int, vararg replies: Node, text: String = "c$id") =
  Node(Comment(id, Person(id, "user-$id", null), text, 0, 0, liked = false, locked = false, url = null), replies.toList())

class CommentsTest {
  /** 1 › 2 › 3 › 4, then 2's sibling 5 › 6. */
  private val tree = node(1, node(2, node(3, node(4))), node(5, node(6)))
  private val open = rows(listOf(tree), unfolded = setOf(1), revealed = emptySet())
  private val replies = open.filterIsInstance<ThreadRow.Reply>()

  @Test
  fun aBrokenReplyIsDroppedWithItsOwn() {
    val nodes = nodes(listOf(reply(1, reply(2, reply(3), user = null), reply("4"), reply(5), "junk", null)))
    assertEquals(listOf(1), nodes.map { it.comment.id })
    assertEquals(listOf(5), nodes.single().replies.map { it.comment.id })
    assertEquals(emptyList(), nodes(mapOf("not" to "a list")))
  }

  @Test
  fun pastTwoIndentsItSaysWhomItAnswers() {
    assertEquals(listOf(1, 2, 3, 4, 5, 6), replies.map { it.comment.id })
    assertEquals(listOf(0, 1, 2, 2, 1, 2), replies.map { it.indent })
    assertEquals(listOf(null, null, null, "user-3", null, null), replies.map { it.replyTo })
    assertNull(replies[0].parent)
    assertEquals("user-2", replies[2].parent)
  }

  @Test
  fun longRepliesFoldToTwo() {
    val folded = rows(listOf(tree), emptySet(), emptySet())
    assertEquals(listOf("1", "2", "3", "fold-1"), folded.map { it.key })
    assertEquals("View 3 more replies", (folded.last() as ThreadRow.Fold).label)
    assertEquals(listOf("1", "2", "3", "fold-1", "4"), open.map { it.key }.take(5), "it stays in place")
    val short = node(1, node(2), node(3), node(4))
    assertEquals(4, rows(listOf(short), emptySet(), emptySet()).size, "never for just one more")
  }

  @Test
  fun theLinesReachTheNextReply() {
    fun ThreadRow.passing() = lines.filter { it.height == null }.map { it.x }
    val (one, two, three) = replies
    assertEquals(listOf(15), one.passing(), "the start of its replies")
    assertEquals(listOf(15, 47), two.passing(), "5 follows, and 3 is its own")
    assertEquals(listOf(15, 47), three.passing(), "4 sits under it as a sibling")
    assertEquals(listOf(47), replies[4].passing(), "nothing follows 5 but its own")
    assertEquals(emptyList(), replies[5].passing())
    assertEquals(Line(47, 0, 2, 23) to Line(47, 21, 25, 2), replies[5].lines.takeLast(2).run { first() to last() }, "its elbow")
  }

  @Test
  fun anOpenFoldPassesTheLinesOn() {
    val fold = open.filterIsInstance<ThreadRow.Fold>().single()
    assertEquals(listOf<Int?>(null, null), fold.lines.filter { it.width == 2 }.map { it.height })
    val chain = rows(listOf(node(1, node(2, node(3, node(4, node(5)))))), setOf(1), emptySet())
    assertEquals(listOf(47), chain[3].lines.filter { it.width == 2 }.map { it.x }, "nothing continues at the first level")
  }

  @Test
  fun aCommentIsReadAsOneSentence() {
    val at = Clock.System.now().epochSeconds - 3700
    val comment = node(2, text = "Same").comment.copy(createdAt = at, likes = 2)
    val row = ThreadRow.Reply(comment, 1, emptyList(), null, "user-3", revealed = false)
    assertEquals("user-2, reply to user-3, 1 hour ago: Same. 2 likes", row.spoken)
  }

  @Test
  fun aPageReadAgainTakesTheOldOnesPlace() {
    fun ids(held: List<Int>, page: List<Int>) = merged(held.map { node(it) }, page.map { node(it) }).map { it.comment.id }
    assertEquals(listOf(1, 2, 3, 5), ids(listOf(1, 2, 3), listOf(3, 5)))
    assertEquals(listOf(1), ids(listOf(1), emptyList()))
  }

  @Test
  fun aVeryLongThreadIsQuick() {
    val chain = (2..400).fold(node(1)) { inner, id -> node(id, inner) }
    val wide = Node(node(500).comment, (501..3000).map { node(it) })
    assertTrue(rows(listOf(chain, wide), setOf(400, 500), emptySet()).size > 2900)
  }
}
