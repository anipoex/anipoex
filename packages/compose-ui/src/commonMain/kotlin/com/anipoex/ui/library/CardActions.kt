package com.anipoex.ui.library

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerEventType
import androidx.compose.ui.input.pointer.isCtrlPressed
import androidx.compose.ui.input.pointer.isMetaPressed
import androidx.compose.ui.input.pointer.isSecondaryPressed
import androidx.compose.ui.input.pointer.isShiftPressed
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.AnnotatedString
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.library.MangaItem
import com.anipoex.shared.library.Selection
import com.anipoex.shared.library.mangaUrl
import com.anipoex.shared.sources.LibraryScan
import com.anipoex.ui.downloads.batch
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.add
import com.anipoex.ui.resources.content_copy
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.resources.select_check_box
import com.anipoex.ui.resources.share
import com.anipoex.ui.shell.ActionMenu
import com.anipoex.ui.shell.Choice
import com.anipoex.ui.shell.Titled
import com.anipoex.ui.shell.open
import com.anipoex.ui.shell.rememberShare

/** What the cards of a list do; [shown] are its manga as they are on screen. */
internal class CardActions(
  val selection: Selection,
  val shown: List<Int>,
  /** Null in the catalog, whose cards aren't selected nor scanned. */
  val scan: LibraryScan?,
  val onSelect: (Selection) -> Unit,
  /** What adds a manga to the lists; null for one already there. */
  val add: (MangaItem) -> (() -> Unit)? = { null },
  val downloads: Downloads? = null,
  val onOpen: (Int) -> Unit,
) {
  /** Null while nothing is being selected. */
  fun picked(manga: Int): Boolean? = if (selection.active) manga in selection.picked else null

  fun tap(manga: Int) = if (selection.active) onSelect(selection.toggled(manga)) else onOpen(manga)

  fun toggle(manga: Int) =
    if (scan == null) onOpen(manga)
    else onSelect(if (selection.active) selection.toggled(manga) else selection.started(manga))

  fun range(manga: Int) = if (scan == null) onOpen(manga) else onSelect(selection.through(shown, manga))

  fun all() = onSelect(selection.copy(active = true).all(shown))
}

/** A card or a row with its menu: a long press or a right click opens it. */
@Composable
internal fun Actionable(
  manga: MangaItem,
  actions: CardActions,
  modifier: Modifier,
  content: @Composable (onMenu: (() -> Unit)?) -> Unit,
) {
  var menu by remember { mutableStateOf(false) }
  val onMenu = { menu = true }.takeUnless { actions.selection.active }
  Box(
    modifier.mouse(
      onMenu = { onMenu?.invoke() },
      onToggle = { actions.toggle(manga.id) },
      onRange = { actions.range(manga.id) },
    )
  ) {
    content(onMenu)
    if (menu) CardMenu(manga, actions) { menu = false }
  }
}

/** Taken before the card sees them, or it would open too. */
@Composable
internal fun Modifier.mouse(
  onMenu: () -> Unit,
  onToggle: (() -> Unit)? = null,
  onRange: (() -> Unit)? = null,
): Modifier {
  val menu by rememberUpdatedState(onMenu)
  val toggle by rememberUpdatedState(onToggle)
  val range by rememberUpdatedState(onRange)
  return pointerInput(Unit) {
    awaitPointerEventScope {
      while (true) {
        val event = awaitPointerEvent(PointerEventPass.Initial)
        if (event.type != PointerEventType.Press) continue
        val keys = event.keyboardModifiers
        val action =
          when {
            event.buttons.isSecondaryPressed -> menu
            keys.isShiftPressed -> range
            keys.isCtrlPressed || keys.isMetaPressed -> toggle
            else -> null
          } ?: continue
        event.changes.forEach { it.consume() }
        action()
      }
    }
  }
}

@Composable
private fun CardMenu(manga: MangaItem, actions: CardActions, onClose: () -> Unit) {
  val links = LocalUriHandler.current
  // Its replacement has no way to hold a text on every system.
  @Suppress("DEPRECATION") val clipboard = LocalClipboardManager.current
  val share = rememberShare()
  val url = mangaUrl(manga.id)
  ActionMenu(
    true,
    onClose,
    listOfNotNull(
      actions.scan?.let {
        Choice("Select", Res.drawable.select_check_box) { actions.onSelect(Selection().started(manga.id)) }
      },
      actions.add(manga)?.let { Choice("Add to Planning", Res.drawable.add, pick = it) },
    ),
    actions.scan?.let { scan ->
      Titled(manga.title, scanChoices(!manga.scanning) { scan.scan(manga.id, everything = it) })
    }.orEmpty(),
    actions.downloads?.batch(setOf(manga.id), "Download", manga.downloaded > 0).orEmpty(),
    listOf(
      if (share != null) Choice("Share", Res.drawable.share) { share(url) }
      else Choice("Copy link", Res.drawable.content_copy) { clipboard.setText(AnnotatedString(url)) },
      Choice("Open on AniList", Res.drawable.open_in_new) { links.open(url) },
    ),
  )
}
