package com.anipoex.ui.community

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyItemScope
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.Badge
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.ExperimentalMaterial3ExpressiveApi
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.LoadingIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.SegmentedListItem
import androidx.compose.material3.SelectableDropdownMenuItem
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.anipoex.shared.community.ForumThread
import com.anipoex.shared.community.Paged
import com.anipoex.shared.community.Review
import com.anipoex.shared.community.ThreadSort
import com.anipoex.shared.community.ThreadsState
import com.anipoex.shared.community.forumUrl
import com.anipoex.shared.community.reviewsUrl
import com.anipoex.ui.library.GUTTER
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.add
import com.anipoex.ui.resources.arrow_drop_down
import com.anipoex.ui.resources.fiber_new
import com.anipoex.ui.resources.local_fire_department
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.resources.schedule
import com.anipoex.ui.resources.thumb_up
import com.anipoex.ui.shell.ActionGroup
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.Message
import com.anipoex.ui.shell.open
import org.jetbrains.compose.resources.painterResource

internal fun LazyListScope.reviews(manga: Int, list: Paged<Review>, onMore: (tapped: Boolean) -> Unit) {
  itemsIndexed(list.items, { _, it -> "review-${it.id}" }, { _, _ -> "review" }) { index, it ->
    ReviewRow(it, index, list.items.size)
  }
  item("reviews-end", "end") {
    val links = LocalUriHandler.current
    ListEnd(
      list,
      "reviews",
      "No reviews yet",
      "Reviews written on AniList show here. Write the first one there.",
      "Open reviews on AniList" to { links.open(reviewsUrl(manga)) },
      onMore = onMore,
    )
  }
}

internal fun LazyListScope.discussions(
  manga: Int,
  state: ThreadsState,
  onSort: (ThreadSort) -> Unit,
  onMore: (tapped: Boolean) -> Unit,
  onStart: () -> Unit,
  onOpen: (ForumThread) -> Unit,
) {
  val list = if (state.manga == manga) state.list else Paged(loading = true)
  item("sort", "sort") {
    Row(Modifier.fillMaxWidth().padding(bottom = 4.dp), Arrangement.SpaceBetween, Alignment.CenterVertically) {
      SortMenu(manga, state.sort, onSort)
      TextButton(onStart) {
        Icon(painterResource(Res.drawable.add), null, Modifier.padding(end = 8.dp).size(18.dp))
        Text("New thread")
      }
    }
  }
  itemsIndexed(list.items, { _, it -> "thread-${it.id}" }, { _, _ -> "thread" }) { index, it ->
    DiscussionRow(it, index, list.items.size) { onOpen(it) }
  }
  item("threads-end", "end") {
    ListEnd(
      list,
      "discussions",
      "No discussions yet",
      "Nobody has started a thread for this manga.",
      onMore = onMore,
    )
  }
}

@Composable
private fun LazyItemScope.ReviewRow(review: Review, index: Int, count: Int) {
  val links = LocalUriHandler.current
  Segment(
    index,
    count,
    "${review.spoken}, opens on AniList",
    onClick = { links.open(review.url) },
    leading = { Avatar(review.author, review.avatar) },
    overline = { Text(review.author, maxLines = 1, overflow = TextOverflow.Ellipsis) },
    supporting = {
      Row(Modifier.padding(top = 4.dp), Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
        review.score?.let {
          Text("$it/100", color = review.band!!.color, fontWeight = FontWeight.SemiBold)
          Text("·")
        }
        Icon(painterResource(Res.drawable.thumb_up), null, Modifier.size(16.dp))
        Text("${review.votes}")
      }
    },
    trailing = { Icon(painterResource(Res.drawable.open_in_new), null, Modifier.size(18.dp)) },
  ) {
    Text(review.summary, maxLines = 4, overflow = TextOverflow.Ellipsis)
  }
}

@Composable
private fun LazyItemScope.DiscussionRow(thread: ForumThread, index: Int, count: Int, onClick: () -> Unit) {
  Segment(
    index,
    count,
    thread.spoken,
    onClick,
    leading = { Avatar(thread.author.name, thread.author.avatar) },
    supporting = { Text(thread.latest, maxLines = 1, overflow = TextOverflow.Ellipsis) },
    trailing = {
      if (thread.pinned)
        Badge(containerColor = MaterialTheme.colorScheme.primary, contentColor = MaterialTheme.colorScheme.onPrimary) {
          Text("Pinned")
        }
      else Text("${thread.comments}")
    },
  ) {
    Text(thread.title, maxLines = 2, overflow = TextOverflow.Ellipsis)
  }
}

/** One of a joined list, read as the one sentence [spoken]. */
@Composable
private fun LazyItemScope.Segment(
  index: Int,
  count: Int,
  spoken: String,
  onClick: () -> Unit,
  leading: @Composable () -> Unit,
  supporting: @Composable () -> Unit,
  trailing: @Composable () -> Unit,
  overline: (@Composable () -> Unit)? = null,
  headline: @Composable () -> Unit,
) {
  val quiet = Modifier.clearAndSetSemantics {}
  SegmentedListItem(
    onClick,
    ListItemDefaults.segmentedShapes(index, count),
    Modifier.animateItem().semantics { role = Role.Button },
    leadingContent = leading,
    overlineContent = overline?.let { { Box(quiet) { it() } } },
    supportingContent = { Box(quiet) { supporting() } },
    trailingContent = { Box(quiet) { trailing() } },
    // Its own is the page's.
    colors = ListItemDefaults.segmentedColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh),
  ) {
    Box(Modifier.clearAndSetSemantics { contentDescription = spoken }) { headline() }
  }
}

@Composable
private fun SortMenu(manga: Int, chosen: ThreadSort, onSort: (ThreadSort) -> Unit) {
  val links = LocalUriHandler.current
  var open by remember { mutableStateOf(false) }
  Box {
    TextButton({ open = true }, Modifier.semantics { contentDescription = "Sort, ${chosen.label}" }) {
      Text(chosen.label, Modifier.clearAndSetSemantics {})
      Icon(painterResource(Res.drawable.arrow_drop_down), null)
    }
    DropdownMenuPopup(open, { open = false }) {
      DropdownMenuGroup(MenuDefaults.groupShape(0, 2)) {
        ThreadSort.entries.forEachIndexed { index, sort ->
          SelectableDropdownMenuItem(
            selected = sort == chosen,
            onClick = {
              open = false
              onSort(sort)
            },
            text = { Text(sort.label) },
            leadingIcon = { Icon(painterResource(sort.icon), null) },
            selectedLeadingIcon = { Icon(painterResource(sort.icon), null) },
            shapes = MenuDefaults.itemShape(index, ThreadSort.entries.size),
          )
        }
      }
      ActionGroup(
        listOf(Choice("Open the forum on AniList", Res.drawable.open_in_new) { links.open(forumUrl(manga)) }),
        { open = false },
        1,
        2,
      )
    }
  }
}

private val ThreadSort.icon
  get() =
    when (this) {
      ThreadSort.Latest -> Res.drawable.schedule
      ThreadSort.New -> Res.drawable.fiber_new
      ThreadSort.Popular -> Res.drawable.local_fire_department
    }

/** [NextPage], also for a list with nothing yet. */
@Composable
internal fun LazyItemScope.ListEnd(
  list: Paged<*>,
  what: String,
  emptyTitle: String,
  emptyText: String,
  vararg emptyActions: Pair<String, () -> Unit>,
  onMore: (tapped: Boolean) -> Unit,
) {
  val whole = Modifier.fillMaxWidth().padding(vertical = 24.dp)
  when {
    list.ended -> if (list.items.isEmpty()) Message(emptyTitle, emptyText, *emptyActions, modifier = whole)
    list.failed && list.items.isEmpty() ->
      Message(
        "Couldn't load $what",
        "AniList didn't answer. Check your connection and try again.",
        "Try again" to { onMore(true) },
        modifier = whole,
      )
    // As tall as the page at first: a shorter one would scroll back when the tab changes.
    else -> NextPage(list, what, if (list.items.isEmpty()) Modifier.fillParentMaxHeight() else Modifier, onMore)
  }
}

/** After what was read: loads the next page as it shows, or offers to. */
@OptIn(ExperimentalMaterial3ExpressiveApi::class)
@Composable
internal fun NextPage(list: Paged<*>, what: String, modifier: Modifier = Modifier, onMore: (tapped: Boolean) -> Unit) {
  if (list.ended) return
  if (list.failed || list.paused)
    Row(Modifier.fillMaxWidth().padding(top = 8.dp), Arrangement.Center, Alignment.CenterVertically) {
      if (list.failed)
        Text(
          "Couldn't load more $what",
          Modifier.weight(1f, fill = false).semantics { liveRegion = LiveRegionMode.Polite },
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      TextButton({ onMore(true) }) { Text(if (list.failed) "Try again" else "Load more") }
    }
  else {
    val read = list.items.size
    // A lazy list keeps this alive for a while after a page pushes it out of view.
    var shownAfter by remember { mutableStateOf<Int?>(null) }
    val due = shownAfter == read && !list.loading
    LaunchedEffect(read, due) { if (due) onMore(false) }
    val placed =
      Modifier.layout { measurable, constraints ->
        val spinner = measurable.measure(constraints)
        layout(spinner.width, spinner.height) {
          spinner.place(0, 0)
          shownAfter = read
        }
      }
    Box(placed.then(modifier).fillMaxWidth().padding(GUTTER), Alignment.TopCenter) { LoadingIndicator() }
  }
}
