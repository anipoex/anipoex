package com.anipoex.ui.library

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.DropdownMenuGroup
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.DropdownMenuPopup
import androidx.compose.material3.Icon
import androidx.compose.material3.MenuDefaults
import androidx.compose.material3.Text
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
import com.anipoex.shared.library.Selection
import com.anipoex.shared.library.mangaUrl
import com.anipoex.ui.resources.Res
import com.anipoex.ui.resources.content_copy
import com.anipoex.ui.resources.open_in_new
import com.anipoex.ui.resources.select_check_box
import com.anipoex.ui.resources.share
import com.anipoex.ui.shell.open
import com.anipoex.ui.shell.rememberShare
import org.jetbrains.compose.resources.DrawableResource
import org.jetbrains.compose.resources.painterResource

/** What the cards of a list do; [shown] are its manga as they are on screen. */
internal class CardActions(
  val selection: Selection,
  val shown: List<Int>,
  val onSelect: (Selection) -> Unit,
  val onOpen: (Int) -> Unit,
) {
  /** Null while nothing is being selected. */
  fun picked(manga: Int): Boolean? = if (selection.active) manga in selection.picked else null

  fun tap(manga: Int) = if (selection.active) onSelect(selection.toggled(manga)) else onOpen(manga)

  fun toggle(manga: Int) = onSelect(if (selection.active) selection.toggled(manga) else selection.started(manga))

  fun all() = onSelect(selection.copy(active = true).all(shown))
}

/** A card or a row with its menu: a long press or a right click opens it. */
@Composable
internal fun Actionable(
  manga: Int,
  actions: CardActions,
  modifier: Modifier,
  content: @Composable (onMenu: (() -> Unit)?) -> Unit,
) {
  var menu by remember { mutableStateOf(false) }
  val onMenu = { menu = true }.takeUnless { actions.selection.active }
  Box(
    modifier.mouse(
      onMenu = { onMenu?.invoke() },
      onToggle = { actions.toggle(manga) },
      onRange = { actions.run { onSelect(selection.through(shown, manga)) } },
    )
  ) {
    content(onMenu)
    if (menu) CardMenu(manga, { actions.onSelect(Selection().started(manga)) }) { menu = false }
  }
}

/** Taken before the card sees them, or it would open too. */
@Composable
private fun Modifier.mouse(onMenu: () -> Unit, onToggle: () -> Unit, onRange: () -> Unit): Modifier {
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
            else -> continue
          }
        event.changes.forEach { it.consume() }
        action()
      }
    }
  }
}

@Composable
private fun CardMenu(manga: Int, onSelect: () -> Unit, onClose: () -> Unit) {
  val links = LocalUriHandler.current
  // Its replacement has no way to hold a text on every system.
  @Suppress("DEPRECATION") val clipboard = LocalClipboardManager.current
  val share = rememberShare()
  val url = mangaUrl(manga)
  DropdownMenuPopup(true, onClose) {
    @Composable
    fun Item(label: String, icon: DrawableResource, at: Int, count: Int, onClick: () -> Unit) =
      DropdownMenuItem(
        onClick = {
          onClose()
          onClick()
        },
        text = { Text(label) },
        shape = MenuDefaults.itemShape(at, count).shape,
        leadingIcon = { Icon(painterResource(icon), null) },
      )
    DropdownMenuGroup(MenuDefaults.groupShape(0, 2)) { Item("Select", Res.drawable.select_check_box, 0, 1, onSelect) }
    DropdownMenuGroup(MenuDefaults.groupShape(1, 2)) {
      if (share != null) Item("Share", Res.drawable.share, 0, 2) { share(url) }
      else Item("Copy link", Res.drawable.content_copy, 0, 2) { clipboard.setText(AnnotatedString(url)) }
      Item("Open on AniList", Res.drawable.open_in_new, 1, 2) { links.open(url) }
    }
  }
}
