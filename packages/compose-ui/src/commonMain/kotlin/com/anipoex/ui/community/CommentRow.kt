package com.anipoex.ui.community

import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyItemScope
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.Confirm
import com.anipoex.shared.community.Line
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.community.ThreadLayout
import com.anipoex.shared.community.ThreadRow
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.content_copy
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.edit
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.resources.reply
import com.anipoex.ui.resources.thumb_up
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.open
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** Read as one sentence; a tap on it, or a long press, opens its menu. */
@Composable
internal fun LazyItemScope.CommentRow(row: ThreadRow.Reply, thread: OpenThread) {
  val comment = row.comment
  val still = row.deleting || comment.deleted
  val avatar = if (row.indent == 0) ThreadLayout.ROOT_AVATAR else ThreadLayout.REPLY_AVATAR
  var menu by remember { mutableStateOf(false) }
  Column(Modifier.animateItem().threadRow(row)) {
    Box {
      Row(
        Modifier.fillMaxWidth()
          .combinedClickable(enabled = !still, onClickLabel = "Show actions", onLongClick = { menu = true }) { menu = true }
          .semantics { contentDescription = row.spoken },
        Arrangement.spacedBy(8.dp),
      ) {
        Avatar(comment.person.name, comment.person.avatar, size = avatar.dp)
        Column(Modifier.weight(1f).clearAndSetSemantics {}, Arrangement.spacedBy(4.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically) {
            val style = MaterialTheme.typography.labelLarge
            Text(comment.person.name, Modifier.weight(1f, fill = false), maxLines = 1, overflow = TextOverflow.Ellipsis, style = style)
            val to = row.replyTo?.let { " · @$it" }.orEmpty()
            Text("$to · ${comment.ago.short}", color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, style = style)
          }
          CommentText(comment.blocks, row.revealed)
        }
      }
      CommentMenu(menu, row, thread) { menu = false }
    }
    when {
      row.deleting ->
        Text(
          "Deleting…",
          Modifier.padding(start = (avatar + 8).dp, top = 12.dp, bottom = 12.dp),
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          style = MaterialTheme.typography.bodySmall,
        )
      // A text button's own margin, so its icon starts where the text does.
      !still -> Quick(row, thread, Modifier.padding(start = (avatar + 8 - 12).dp))
    }
  }
}

/** What most want from a comment, without its menu. */
@Composable
private fun Quick(row: ThreadRow.Reply, thread: OpenThread, modifier: Modifier) {
  val comment = row.comment
  val colors = MaterialTheme.colorScheme
  Row(modifier, Arrangement.spacedBy(4.dp), Alignment.CenterVertically) {
    TextButton(
      { thread.like(comment) },
      Modifier.semantics {
        contentDescription = "Like, ${comment.likes}"
        stateDescription = if (comment.liked) "Liked" else "Not liked"
      },
      colors =
        if (comment.liked)
          ButtonDefaults.textButtonColors(containerColor = colors.secondaryContainer, contentColor = colors.onSecondaryContainer)
        else ButtonDefaults.textButtonColors(contentColor = colors.onSurfaceVariant),
    ) {
      Icon(painterResource(Res.drawable.thumb_up), null, Modifier.size(16.dp))
      Text(if (comment.likes > 0) "${comment.likes}" else "Like", Modifier.padding(start = 4.dp).clearAndSetSemantics {})
    }
    if (row.allowed.reply)
      TextButton(
        { thread.reply(comment) },
        Modifier.semantics { contentDescription = "Reply to ${comment.person.name}" },
        colors = ButtonDefaults.textButtonColors(contentColor = colors.onSurfaceVariant),
      ) {
        Text("Reply", Modifier.clearAndSetSemantics {})
      }
    if (comment.hasSpoiler)
      TextButton({ thread.toggleSpoilers(comment.id) }) { Text(if (row.revealed) "Hide spoiler" else "Show spoiler") }
  }
}

private class Choice(val label: String, val icon: DrawableResource, val pick: () -> Unit)

@Composable
private fun CommentMenu(open: Boolean, row: ThreadRow.Reply, thread: OpenThread, onClose: () -> Unit) {
  val comment = row.comment
  val links = LocalUriHandler.current
  // Its replacement has no way to hold a text on every system.
  @Suppress("DEPRECATION") val clipboard = LocalClipboardManager.current
  var asking by remember { mutableStateOf(false) }
  val what = if (comment.id < 0) "thread" else "comment"
  val delete = "Delete" + if (comment.id < 0) " thread" else ""

  DropdownMenuPopup(open, onClose) {
    val choices = buildList {
      if (row.allowed.reply) add(Choice("Reply", Res.drawable.reply) { thread.reply(comment) })
      add(Choice(if (comment.liked) "Unlike" else "Like", Res.drawable.thumb_up) { thread.like(comment) })
      add(Choice("Copy text", Res.drawable.content_copy) { clipboard.setText(AnnotatedString(comment.plain(row.revealed))) })
      comment.links(row.revealed).forEach { add(Choice(it.label, Res.drawable.open_in_new) { links.open(it.url) }) }
      comment.url?.let { add(Choice("Open on AniList", Res.drawable.open_in_new) { links.open(it) }) }
    }
    val own = buildList {
      if (row.allowed.edit) add(Choice("Edit", Res.drawable.edit) { thread.edit(comment) })
      if (row.allowed.remove) add(Choice(delete, Res.drawable.delete) { asking = true })
    }
    val groups = listOf(choices, own).filter { it.isNotEmpty() }
    groups.forEachIndexed { at, group ->
      DropdownMenuGroup(
        if (groups.size == 1) MenuDefaults.groupShapes() else MenuDefaults.groupShape(at, groups.size),
        // The default is the sheet's own colour.
        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh,
      ) {
        group.forEach {
          DropdownMenuItem(
            onClick = {
              onClose()
              it.pick()
            },
            text = { Text(it.label) },
            shape = MenuDefaults.standaloneItemShape,
            leadingIcon = { Icon(painterResource(it.icon), null) },
          )
        }
      }
    }
  }
  if (asking)
    Ask(Confirm("Delete this $what?", null, "Delete", "Cancel", destructive = true), { asking = false }) {
      asking = false
      thread.remove(comment)
    }
}

@Composable
internal fun LazyItemScope.FoldRow(row: ThreadRow.Fold, thread: OpenThread) {
  Box(Modifier.animateItem().threadRow(row)) {
    TextButton(
      { thread.toggleFold(row.root) },
      Modifier.semantics { stateDescription = if (row.open) "Expanded" else "Collapsed" },
    ) {
      Text(row.label)
    }
  }
}

/** Sets the row in as far as it goes, over its lines. */
@Composable
private fun Modifier.threadRow(row: ThreadRow): Modifier =
  fillMaxWidth()
    .drawLines(row.lines, MaterialTheme.colorScheme.outlineVariant)
    .padding(start = GUTTER + (row.indent * ThreadLayout.INDENT).dp, end = GUTTER)
    .padding(top = if (row is ThreadRow.Reply) ThreadLayout.TOP.dp else 0.dp)

private fun Modifier.drawLines(lines: List<Line>, color: Color) = drawBehind {
  lines.forEach {
    val top = it.y.dp.toPx()
    val height = it.height?.dp?.toPx() ?: (size.height - top)
    drawRect(color, Offset((GUTTER + it.x.dp).toPx(), top), Size(it.width.dp.toPx(), height))
  }
}
