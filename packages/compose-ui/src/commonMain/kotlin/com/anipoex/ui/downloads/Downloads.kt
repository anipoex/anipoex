package com.anipoex.ui.downloads

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Badge
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.downloads.DownloadAction
import com.anipoex.shared.downloads.DownloadMark
import com.anipoex.shared.downloads.DownloadPick
import com.anipoex.shared.downloads.DownloadStatus
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.downloads.DownloadsState
import com.anipoex.shared.downloads.badge
import com.anipoex.shared.downloads.batchPicks
import com.anipoex.shared.sources.ChapterRow
import com.anipoex.shared.sources.Tone
import com.anipoex.ui.detail.fill
import com.anipoex.ui.detail.ink
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.cancel
import com.anipoex.ui.resources.cloud
import com.anipoex.ui.resources.delete
import com.anipoex.ui.resources.download
import com.anipoex.ui.resources.download_done
import com.anipoex.ui.resources.error
import com.anipoex.ui.resources.hourglass
import com.anipoex.ui.resources.pause
import com.anipoex.ui.resources.play_arrow
import com.anipoex.ui.resources.refresh
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Ask
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.Titled
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

private val DownloadAction.icon
  get() =
    when (this) {
      DownloadAction.Download -> Res.drawable.download
      DownloadAction.Pause,
      DownloadAction.PauseAll -> Res.drawable.pause
      DownloadAction.Resume,
      DownloadAction.ResumeAll -> Res.drawable.play_arrow
      DownloadAction.Retry,
      DownloadAction.RetryFailed -> Res.drawable.refresh
      DownloadAction.Cancel,
      DownloadAction.CancelManga,
      DownloadAction.CancelAll -> Res.drawable.cancel
      DownloadAction.Delete,
      DownloadAction.DeleteAll -> Res.drawable.delete
    }

internal fun Downloads.choices(actions: List<DownloadAction>, chapter: String? = null) =
  actions.map { Choice(it.label, it.icon) { act(it, chapter) } }

/** For many manga, each from its own source. */
internal fun Downloads.batch(manga: Set<Int>, title: String?, stored: Boolean): List<Choice> {
  val all =
    batchPicks.map { Choice(it.label, Res.drawable.download) { download(manga, it) } } +
      listOfNotNull(Choice("Delete downloads", Res.drawable.delete) { delete(manga) }.takeIf { stored })
  return if (title == null) all else Titled(title, all)
}

/** What it asks before it deletes, or takes much space: over any page. */
@Composable
internal fun Asking(downloads: Downloads) {
  val asked by downloads.asking.collectAsState()
  asked?.let { Ask(it, { downloads.answer(false) }) { downloads.answer(true) } }
}

/** For the manga that is open. */
@Composable
internal fun DownloadsMenu(manga: Int, state: DownloadsState, downloads: Downloads) {
  var open by remember { mutableStateOf(false) }
  Box {
    IconButton({ open = true }) { Icon(painterResource(Res.drawable.download), "Download chapters") }
    ActionMenu(
      open,
      { open = false },
      Titled(
        "Download",
        DownloadPick.entries.map {
          Choice(it.label, Res.drawable.download, state.has(it)) { downloads.download(setOf(manga), it) }
        },
      ),
      downloads.choices(state.actions),
    )
  }
}

/** A chapter's: a tap does the first of its actions, or opens the menu that has the others. */
@Composable
internal fun DownloadButton(chapter: ChapterRow, mark: DownloadMark, downloads: Downloads, onMenu: (() -> Unit)?) {
  val action = mark.status.actions.first()
  IconButton(
    onMenu ?: { downloads.act(action, chapter.id) },
    Modifier.semantics {
      contentDescription = mark.status.spoken(chapter.title)
      onClick(if (onMenu == null) action.label else "Show actions", null)
    },
  ) {
    val colors = MaterialTheme.colorScheme
    when (mark.status) {
      DownloadStatus.None -> Mark(Res.drawable.download)
      DownloadStatus.Queued -> Mark(Res.drawable.hourglass)
      DownloadStatus.Failed -> Icon(painterResource(Res.drawable.error), null, tint = colors.error)
      DownloadStatus.Here -> Icon(painterResource(Res.drawable.download_done), null, tint = colors.primary)
      DownloadStatus.Cloud -> Mark(Res.drawable.cloud)
      DownloadStatus.Paused -> Ring(mark.done, Res.drawable.play_arrow)
      DownloadStatus.Running -> {
        // Read only here: it changes with each page.
        val progress by downloads.progress.collectAsState()
        Ring(progress[chapter.id] ?: 0.0, Res.drawable.pause)
      }
    }
  }
}

@Composable
private fun Mark(icon: DrawableResource) =
  Icon(painterResource(icon), null, tint = MaterialTheme.colorScheme.onSurfaceVariant)

@Composable
private fun Ring(done: Double, icon: DrawableResource) {
  val shown by animateFloatAsState(done.toFloat())
  Box(contentAlignment = Alignment.Center) {
    CircularProgressIndicator({ shown }, Modifier.size(28.dp), strokeWidth = 3.dp)
    Icon(painterResource(icon), null, Modifier.size(16.dp))
  }
}

/** How many a manga or a source has; the number goes when it's too long. */
@Composable
internal fun DownloadsBadge(count: Int, modifier: Modifier = Modifier) {
  if (count == 0) return
  Badge(modifier, Tone.Info.fill, Tone.Info.ink) {
    Icon(painterResource(Res.drawable.download_done), null, Modifier.size(12.dp))
    badge(count)?.let { Text(it, Modifier.padding(start = 2.dp)) }
  }
}
