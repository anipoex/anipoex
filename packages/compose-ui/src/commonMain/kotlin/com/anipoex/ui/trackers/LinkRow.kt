package com.anipoex.ui.trackers

import androidx.compose.foundation.Image
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import com.anipoex.shared.sources.Tone
import com.anipoex.shared.trackers.LinkQuestion
import com.anipoex.shared.trackers.SITE
import com.anipoex.shared.trackers.TrackerAction
import com.anipoex.shared.trackers.TrackerState
import com.anipoex.shared.trackers.UNLINK_AND_REMOVE
import com.anipoex.shared.trackers.unlinking
import com.anipoex.ui.detail.fill
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.cancel
import com.anipoex.ui.resources.edit_note
import com.anipoex.ui.resources.mangaupdates
import com.anipoex.ui.resources.more_vert
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.resources.person
import com.anipoex.ui.resources.send
import com.anipoex.ui.resources.swap_horiz
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.open
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.delay
import org.jetbrains.compose.resources.painterResource

/** What the user did to a link; [TrackerAction.Open] is the row's own. */
internal class LinkActions(
  val signIn: () -> Unit,
  val choose: () -> Unit,
  val send: () -> Unit,
  val change: () -> Unit,
  val unlink: (remove: Boolean) -> Unit,
)

/** How the manga is doing there; [note] says what goes on with a link instead. */
@Composable
internal fun LinkRow(
  state: TrackerState,
  manga: Int,
  listed: Boolean,
  note: String?,
  failed: Boolean,
  actions: LinkActions,
  modifier: Modifier = Modifier,
) {
  // "Sent 2m ago" gets old while it is open.
  var tick by remember(state) { mutableIntStateOf(0) }
  LaunchedEffect(state) {
    while (true) {
      delay(30.seconds)
      tick++
    }
  }
  val row = remember(state, manga, listed, tick) { state.row(manga, listed) } ?: return
  val links = LocalUriHandler.current
  var open by remember { mutableStateOf(false) }
  var leaving by remember { mutableStateOf(false) }
  fun act(action: TrackerAction) {
    when (action) {
      TrackerAction.SignIn -> actions.signIn()
      TrackerAction.Choose -> actions.choose()
      TrackerAction.SendNow -> actions.send()
      TrackerAction.Open -> row.page?.let(links::open)
      TrackerAction.Change -> actions.change()
      TrackerAction.Unlink -> leaving = true
    }
  }
  val colors = MaterialTheme.colorScheme
  Surface(
    { row.tap?.let(::act) ?: run { open = true } },
    modifier.fillMaxWidth().semantics { role = Role.Button },
    shape = MaterialTheme.shapes.large,
    color = colors.surfaceContainerHighest,
  ) {
    Row(Modifier.padding(12.dp), Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
      Image(
        painterResource(Res.drawable.mangaupdates),
        null,
        Modifier.size(24.dp).clip(MaterialTheme.shapes.extraSmall),
      )
      Column(Modifier.weight(1f)) {
        // Windows reads only the descriptions once any part has one.
        Text(SITE, Modifier.semantics { contentDescription = SITE }, style = MaterialTheme.typography.titleMedium)
        val tone = if (note == null) row.kind.tone else if (failed) Tone.Bad else Tone.Neutral
        Text(
          note ?: row.text,
          Modifier.semantics {
            contentDescription = note ?: row.spoken
            // Not each minute that goes by.
            if (tick == 0 || note != null) liveRegion = LiveRegionMode.Polite
          },
          color = if (tone == Tone.Neutral) colors.onSurfaceVariant else tone.fill,
          style = MaterialTheme.typography.bodyMedium,
        )
      }
      if (row.tap == null)
        Box {
          Icon(painterResource(Res.drawable.more_vert), null, tint = colors.onSurfaceVariant)
          val (last, rest) = row.actions.partition { it == TrackerAction.Unlink }
          fun choices(all: List<TrackerAction>) = all.map { Choice(it.label, it.icon) { act(it) } }
          ActionMenu(open, { open = false }, choices(rest), choices(last))
        }
    }
  }
  if (leaving)
    AskUnlink(state.name != null, { leaving = false }) {
      leaving = false
      actions.unlink(it)
    }
}

private val TrackerAction.icon
  get() =
    when (this) {
      TrackerAction.SignIn -> Res.drawable.person
      TrackerAction.Choose -> Res.drawable.edit_note
      TrackerAction.SendNow -> Res.drawable.send
      TrackerAction.Open -> Res.drawable.open_in_new
      TrackerAction.Change -> Res.drawable.swap_horiz
      TrackerAction.Unlink -> Res.drawable.cancel
    }

@Composable
private fun AskUnlink(signedIn: Boolean, onCancel: () -> Unit, onUnlink: (remove: Boolean) -> Unit) {
  val ask = unlinking(signedIn)
  val red = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)
  AlertDialog(
    onDismissRequest = onCancel,
    title = { Text(ask.title) },
    text = ask.description?.let { { Text(it) } },
    confirmButton = {
      Stacked {
        TextButton({ onUnlink(false) }, colors = red) { Text(ask.confirm) }
        if (signedIn) TextButton({ onUnlink(true) }, colors = red) { Text(UNLINK_AND_REMOVE) }
        TextButton(onCancel) { Text(ask.cancel) }
      }
    },
  )
}

/** Before a link is made: which side's values to keep, when they differ. */
@Composable
internal fun AskLink(question: LinkQuestion, onCancel: () -> Unit, onKeep: (mine: Boolean) -> Unit) =
  AlertDialog(
    onDismissRequest = onCancel,
    title = { Text(question.title) },
    text = { Text(question.text) },
    confirmButton = {
      Stacked {
        question.options.forEach { TextButton({ onKeep(it.mine) }) { Text(it.label) } }
        TextButton(onCancel) { Text("Cancel") }
      }
    },
  )

/** Too long to sit side by side. */
@Composable
private fun Stacked(buttons: @Composable () -> Unit) =
  Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.End) { buttons() }
