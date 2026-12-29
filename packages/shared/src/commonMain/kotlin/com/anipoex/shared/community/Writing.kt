package com.anipoex.shared.community

/** What the field writes. */
sealed interface Target {
  val comment: Int?

  /** A comment on the thread. */
  data object Thread : Target {
    override val comment = null
  }

  data class Reply(override val comment: Int, val name: String) : Target

  data class Edit(override val comment: Int) : Target
}

enum class SendStatus { Idle, Sending, Failed }

/** What the field must hold: it takes [text] each time [turn] changes, and the user types over it. */
data class Fill(val text: String = "", val turn: Int = 0)

/** Asked before closing; [description] is null when the title says it all. */
data class Confirm(
  val title: String,
  val description: String?,
  val confirm: String,
  val cancel: String,
  /** What was written is lost for sure. */
  val destructive: Boolean = false,
)

data class Writing(
  val target: Target = Target.Thread,
  val status: SendStatus = SendStatus.Idle,
  val fill: Fill = Fill(),
  /** The field takes the focus each time it changes. */
  val focus: Int = 0,
  val canSend: Boolean = false,
  /** Null when closing loses nothing. */
  val leaving: Confirm? = null,
)

/** What the user may do to a comment. */
data class Allowed(val reply: Boolean, val edit: Boolean, val remove: Boolean)

private fun stay(title: String, description: String) = Confirm(title, description, confirm = "Leave", cancel = "Stay")

private fun discard(what: String) = Confirm("Discard this $what?", null, confirm = "Discard", cancel = "Keep editing", destructive = true)

internal fun leavingComment(status: SendStatus, drafted: Boolean, deletingThread: Boolean, deletingComment: Boolean): Confirm? =
  when {
    deletingThread -> stay("The thread is still being deleted", "If you leave, Discussions may show it until it refreshes.")
    status == SendStatus.Sending -> stay("Your comment is still sending", "If you leave and it fails, what you wrote is lost.")
    deletingComment -> stay("Your comment is still being deleted", "If you leave and it fails, the comment stays.")
    drafted -> discard("comment")
    else -> null
  }

/** For the sheet of a new thread. */
fun leavingNewThread(title: String, post: String, sending: Boolean): Confirm? =
  when {
    sending -> stay("Your thread is still posting", "If you leave and it fails, what you wrote is lost.")
    title.isNotEmpty() || post.isNotEmpty() -> discard("thread")
    else -> null
  }

private const val TITLE = 6
private const val POST = 10

/** AniList's own limits; what is typed past them is cut. */
const val LONGEST_TITLE = 120
const val LONGEST_POST = 30_000
const val LONGEST_COMMENT = 12_000

/** Why a new thread can't be posted yet; null once it can. */
fun threadProblem(title: String, post: String): String? =
  when {
    title.trim().length < TITLE -> "The title needs at least $TITLE characters."
    post.trim().length < POST -> "The post needs at least $POST characters."
    else -> null
  }

/** A field's text, and where its cursor goes. */
data class Marked(val text: String, val cursor: Int)

/** The selection inside AniList's spoiler marks; without one, the cursor goes between them. */
fun wrapSpoiler(text: String, start: Int, end: Int): Marked {
  val from = minOf(start, end).coerceIn(0, text.length)
  val to = maxOf(start, end).coerceIn(0, text.length)
  return Marked(
    "${text.substring(0, from)}~!${text.substring(from, to)}!~${text.substring(to)}",
    if (from == to) from + 2 else to + 4,
  )
}

/** The tree with one comment changed, or without it when [change] gives null. */
internal fun List<Node>.edited(comment: Int, change: (Node) -> Node?): List<Node> =
  if (none { it.holds(comment) }) this
  else mapNotNull {
    when {
      it.comment.id == comment -> change(it)
      it.holds(comment) -> it.copy(replies = it.replies.edited(comment, change))
      else -> it
    }
  }

internal fun Node.holds(comment: Int): Boolean = this.comment.id == comment || replies.any { it.holds(comment) }

internal fun List<Node>.find(comment: Int): Node? =
  firstNotNullOfOrNull { if (it.comment.id == comment) it else it.replies.find(comment) }
