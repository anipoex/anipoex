package com.anipoex.shared.community

import com.anipoex.shared.Ago
import com.anipoex.shared.anilist.graphql.ForumRepliesQuery
import com.anipoex.shared.anilist.graphql.SaveThreadCommentMutation
import com.anipoex.shared.timeAgo

data class Person(val id: Int, val name: String, val avatar: String?)

/** A thread's comment, or its opening post, which takes the thread's id as a negative. */
data class Comment(
  val id: Int,
  val person: Person,
  /** AniList's markdown. */
  val text: String,
  val createdAt: Long,
  val likes: Int,
  val liked: Boolean,
  val locked: Boolean,
  val url: String?,
  /** It stays while others answer it. */
  val deleted: Boolean = false,
) {
  val blocks: List<Block> by lazy { parseMarkdown(text) }
  val hasSpoiler
    get() = blocks.hasSpoiler

  val ago
    get() = timeAgo(createdAt)

  fun links(revealed: Boolean): List<CommentLink> = blocks.links(revealed)

  fun plain(revealed: Boolean): String = blocks.plain(revealed)
}

/** [count] and its word: "1 comment", "2 comments". */
internal fun counted(count: Int, word: String) = "$count $word${if (count == 1) "" else "s"}"

internal data class Node(val comment: Comment, val replies: List<Node> = emptyList())

internal fun ForumRepliesQuery.ThreadComment.node(): Node? {
  val person = user?.let { Person(it.id, it.name, it.avatar?.medium) } ?: return null
  val text = comment ?: return null
  return Node(
    Comment(id, person, text, createdAt.toLong(), likeCount, isLiked == true, isLocked == true, siteUrl),
    nodes(childComments),
  )
}

internal fun SaveThreadCommentMutation.SaveThreadComment.comment(): Comment? {
  val person = user?.let { Person(it.id, it.name, it.avatar?.medium) } ?: return null
  return Comment(id, person, comment ?: return null, createdAt.toLong(), likeCount, isLiked == true, isLocked == true, siteUrl)
}

/** AniList doesn't type its replies: one that isn't whole goes, with its own. */
internal fun nodes(replies: Any?): List<Node> = (replies as? List<*>).orEmpty().mapNotNull { node(it as? Map<*, *>) }

private fun node(reply: Map<*, *>?): Node? {
  val user = reply?.get("user") as? Map<*, *> ?: return null
  val person =
    Person(user["id"] as? Int ?: return null, user["name"] as? String ?: return null, (user["avatar"] as? Map<*, *>)?.get("medium") as? String)
  val comment =
    Comment(
      id = reply["id"] as? Int ?: return null,
      person = person,
      text = reply["comment"] as? String ?: return null,
      createdAt = (reply["createdAt"] as? Number)?.toLong() ?: 0,
      likes = reply["likeCount"] as? Int ?: 0,
      liked = reply["isLiked"] == true,
      locked = reply["isLocked"] == true,
      url = reply["siteUrl"] as? String,
    )
  return Node(comment, nodes(reply["childComments"]))
}

/** A piece of a row's lines, in dp or points; without a [height] it runs to the row's foot. */
data class Line(val x: Int, val y: Int, val width: Int, val height: Int?)

/** A row of the thread's list. */
sealed interface ThreadRow {
  val key: String
  /** How far in, 0 to 2: deeper replies stay there and say whom they answer. */
  val indent: Int
  val lines: List<Line>

  data class Reply(
    val comment: Comment,
    override val indent: Int,
    override val lines: List<Line>,
    /** Whom it answers, when the lines can't show it. */
    val replyTo: String?,
    /** Whom it answers, for a screen reader, which doesn't read lines. */
    val parent: String?,
    /** Its spoilers are shown. */
    val revealed: Boolean,
    val allowed: Allowed,
    /** On its way out. */
    val deleting: Boolean = false,
  ) : ThreadRow {
    override val key
      get() = "${comment.id}"

    /** The row as one sentence. */
    val spoken: String
      get() {
        val who = comment.person.name + parent?.let { ", reply to $it" }.orEmpty()
        val likes = if (comment.likes > 0) counted(comment.likes, "like") else ""
        return "$who, ${comment.ago.spoken}: ${sentences(listOf(comment.blocks.spoken(revealed), likes))}"
      }
  }

  /** Stands for the [count] replies a long tree hides, or folds them back once [open]. */
  data class Fold(
    val root: Int,
    val count: Int,
    val open: Boolean,
    override val indent: Int,
    override val lines: List<Line>,
  ) : ThreadRow {
    override val key
      get() = "fold-$root"

    val label
      get() = if (open) "Hide replies" else "View $count more replies"
  }
}

private const val MAX_INDENT = 2
private const val SHOWN_REPLIES = 2

/** How a thread's rows are drawn on every system, in dp or points. */
object ThreadLayout {
  /** How far right of its parent a reply sits. */
  const val INDENT = 36
  const val ROOT_AVATAR = 32
  const val REPLY_AVATAR = 24
  /** Above a row's avatar. */
  const val TOP = 10
  internal const val LINE = 2
}

/** Which lines pass by a row: [guides] has one a level left of it. */
private class Spot(val indent: Int, val guides: List<Boolean>)

/** What the rows show beside their comments, which are named by their ids. */
internal class Shown(
  val unfolded: Set<Int> = emptySet(),
  val revealed: Set<Int> = emptySet(),
  val deleting: Set<Int> = emptySet(),
  /** The viewer. */
  val me: Int? = null,
  val locked: Boolean = false,
) {
  fun allowed(comment: Comment): Allowed {
    val mine = comment.person.id == me
    // The viewer's own thread can go even when it's locked.
    if (comment.id < 0) return Allowed(reply = !locked, edit = false, remove = mine)
    val open = !locked && !comment.locked && !comment.deleted
    return Allowed(reply = open, edit = open && mine, remove = open && mine)
  }
}

/** One row for each comment and reply, in reading order. */
internal fun rows(roots: List<Node>, shown: Shown): List<ThreadRow> = roots.flatMap { rows(it, shown) }

private class Flat(val comment: Comment, val depth: Int, val parent: String?) {
  val indent = minOf(depth, MAX_INDENT)
}

private fun Node.flat(depth: Int = 0, parent: String? = null): List<Flat> =
  listOf(Flat(comment, depth, parent)) + replies.flatMap { it.flat(depth + 1, comment.person.name) }

private fun rows(root: Node, state: Shown): List<ThreadRow> {
  val all = root.flat()
  val unfolded = root.comment.id in state.unfolded
  val shown = 1 + SHOWN_REPLIES
  // "View 1 more reply" would take the room of the reply itself.
  val folds = all.size > shown + 1
  val visible = if (folds && !unfolded) all.take(shown) else all
  // The closed fold is a row to reach; the open one passes on what goes by it.
  val indents = visible.map { it.indent } + if (folds && !unfolded) listOf(1) else emptyList()
  val spots = indents.indices.map { spot(indents, it) }
  val rows =
    visible.mapIndexed { index, flat ->
      val opens = (indents.getOrNull(index + 1) ?: 0) > flat.indent
      ThreadRow.Reply(
        flat.comment,
        flat.indent,
        lines(spots[index], opens),
        replyTo = flat.parent.takeIf { flat.depth > MAX_INDENT },
        parent = flat.parent,
        revealed = flat.comment.id in state.revealed,
        allowed = state.allowed(flat.comment),
        deleting = flat.comment.id in state.deleting,
      )
    }
  if (!folds) return rows
  val count = all.size - shown
  if (!unfolded) return rows + ThreadRow.Fold(root.comment.id, count, open = false, indent = 1, lines = lines(spots.last(), false))
  val next = spots[shown]
  val passing = Spot(next.indent, next.guides.mapIndexed { level, on -> on || level == next.indent - 1 })
  val fold = ThreadRow.Fold(root.comment.id, count, open = true, indent = next.indent, lines = lines(passing, false))
  return rows.take(shown) + fold + rows.drop(shown)
}

/** A level's line goes on to the next row one indent in, unless one at or left of it comes first. */
private fun spot(indents: List<Int>, at: Int): Spot {
  fun goesOn(level: Int): Boolean {
    val next = (at + 1..indents.lastIndex).firstOrNull { indents[it] <= level + 1 }
    return next != null && indents[next] == level + 1
  }
  return Spot(indents[at], List(indents[at], ::goesOn))
}

private fun lineX(level: Int): Int =
  with(ThreadLayout) { if (level == 0) ROOT_AVATAR / 2 else level * INDENT + REPLY_AVATAR / 2 } - ThreadLayout.LINE / 2

/** What a row draws for itself: the lines passing by, the elbow into it and the start of its replies' line. */
private fun lines(spot: Spot, opens: Boolean): List<Line> = with(ThreadLayout) {
  buildList {
    spot.guides.forEachIndexed { level, on ->
      val x = lineX(level)
      if (level < spot.indent - 1) {
        if (on) add(Line(x, 0, LINE, null))
      } else {
        val elbow = TOP + REPLY_AVATAR / 2
        add(Line(x, 0, LINE, if (on) null else elbow + LINE / 2))
        add(Line(x, elbow - LINE / 2, spot.indent * INDENT - x, LINE))
      }
    }
    if (opens) add(Line(lineX(spot.indent), TOP + if (spot.indent == 0) ROOT_AVATAR else REPLY_AVATAR, LINE, null))
  }
}
