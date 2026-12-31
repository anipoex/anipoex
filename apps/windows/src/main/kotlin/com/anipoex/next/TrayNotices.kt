package com.anipoex.next

import com.anipoex.shared.APP_NAME
import com.anipoex.shared.activity.ActivityFilter
import com.anipoex.shared.notices.Notice
import com.anipoex.shared.notices.Notifier
import com.anipoex.shared.notices.Opening
import com.anipoex.shared.notices.SCAN_ENDED
import java.awt.AWTException
import java.awt.Color
import java.awt.SystemTray
import java.awt.TrayIcon
import java.awt.image.BufferedImage

/** Java gives Windows only a message from the tray, one at a time: how each scan ended. */
class TrayNotices(private val open: (link: String) -> Unit) : Notifier {
  private var icon: TrayIcon? = null

  override val perManga
    get() = false

  override fun ask(then: (Boolean) -> Unit) = then(true)

  override fun check(then: (Boolean) -> Unit) = then(true)

  override fun show(notices: List<Notice>) = Unit

  override fun clear(id: String) = Unit

  override fun openSettings() = Unit

  override fun ended(text: String) {
    if (!SystemTray.isSupported()) return
    gone()
    // The message goes with its icon, so that stays until the window is back.
    val next = TrayIcon(picture(SystemTray.getSystemTray().trayIconSize.width), APP_NAME)
    next.addActionListener { open(Opening.Activity(ActivityFilter.Scans).link) }
    try {
      SystemTray.getSystemTray().add(next)
    } catch (_: AWTException) {
      return
    }
    icon = next
    next.displayMessage(SCAN_ENDED, text, TrayIcon.MessageType.NONE)
  }

  fun gone() {
    icon?.let(SystemTray.getSystemTray()::remove)
    icon = null
  }
}

/** A plain square until the app has its own icon. */
private fun picture(side: Int) =
  BufferedImage(side, side, BufferedImage.TYPE_INT_ARGB).apply {
    createGraphics().run {
      color = Color(0x3B, 0x6E, 0xF5)
      fillRoundRect(0, 0, side, side, side / 3, side / 3)
      dispose()
    }
  }
