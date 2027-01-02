package com.anipoex.next

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.anipoex.shared.activity.Ongoing
import com.anipoex.shared.activity.Work
import com.anipoex.shared.notices.Notice
import com.anipoex.shared.notices.Notifier
import com.anipoex.shared.notices.groupOf
import com.anipoex.ui.library.coverBitmap
import kotlin.time.Duration.Companion.milliseconds
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

private const val NEWS = "new_chapters"
private const val WORK = "work"
private const val GROUP = "new-chapters"
private const val SUMMARY = "summary-$GROUP"

private const val OPEN = "com.anipoex.next.OPEN"
private const val LINK = "link"

/** Of a progress bar. */
private const val PARTS = 1000

/** Android drops what an app posts past some 5 each second, and the scan's own progress counts. */
private val BETWEEN_POSTS = 250.milliseconds

/** What a pressed notification opens. Opened again from the recent apps, the intent is an old one. */
val Intent.link: String?
  get() = if (action != OPEN || flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) null else getStringExtra(LINK)

/**
 * Grouped under a summary, as Mihon's library update posts them.
 * @see https://github.com/mihonapp/mihon/blob/main/app/src/main/java/eu/kanade/tachiyomi/data/library/LibraryUpdateNotifier.kt
 */
class Notifications(private val context: Context) : Notifier {
  private val scope = MainScope()
  private val manager = NotificationManagerCompat.from(context)

  /** Of the open activity: only one can ask the user. */
  var permission: (() -> Unit)? = null
  private var waiting = emptyList<(Boolean) -> Unit>()

  override val perManga
    get() = true

  override fun ask(then: (Boolean) -> Unit) {
    val asks = permission
    val granted =
      Build.VERSION.SDK_INT < 33 ||
        context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
    if (granted || asks == null) return check(then)
    waiting += then
    if (waiting.size == 1) asks()
  }

  fun answered() {
    val all = waiting
    waiting = emptyList()
    all.forEach(::check)
  }

  override fun check(then: (Boolean) -> Unit) {
    channels()
    val muted = Build.VERSION.SDK_INT >= 26 && manager.getNotificationChannel(NEWS)?.importance == 0
    then(manager.areNotificationsEnabled() && !muted)
  }

  override fun show(notices: List<Notice>, then: () -> Unit) {
    scope.launch {
      val covers = notices.map { async { cover(it.cover) } }.awaitAll()
      // Before its children: with the shade open, Android broke the group otherwise.
      group(notices)
      notices.zip(covers) { notice, cover ->
        val built =
          builder(NEWS, notice.link)
            .setContentTitle(notice.title)
            .setContentText(notice.body)
            .setLargeIcon(cover)
            .setGroup(GROUP)
            .setSortKey(notice.sortKey)
            .setSilent(!notice.loud)
        delay(BETWEEN_POSTS)
        post(notice.id, built)
      }
      then()
    }
  }

  suspend fun cover(url: String?): Bitmap? {
    val side = context.resources.getDimensionPixelSize(android.R.dimen.notification_large_icon_width)
    return url?.let { withTimeoutOrNull(5.seconds) { context.coverBitmap(it, side) } }
  }

  private val shown
    get() =
      context.getSystemService(NotificationManager::class.java).activeNotifications.filter {
        it.notification.group == GROUP && !NotificationCompat.isGroupSummary(it.notification)
      }

  /** Its count and names follow what shows and what is [coming]. */
  private fun group(coming: List<Notice>, gone: String? = null) {
    val left = shown.filter { old -> old.tag != gone && coming.none { it.id == old.tag } }.map { it.notification }
    val all =
      left.map { it.sortKey.orEmpty() to it.extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty() } +
        coming.map { it.sortKey to it.title }
    if (all.isEmpty()) return manager.cancel(SUMMARY, 0)
    val summary = groupOf(all.sortedBy { it.first }.map { it.second })
    val built =
      builder(NEWS, summary.link)
        .setContentTitle(summary.title)
        .setContentText(summary.body)
        .setGroup(GROUP)
        .setGroupSummary(true)
        .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
    post(SUMMARY, built)
  }

  override fun clear(id: String) {
    if (shown.none { it.tag == id }) return
    manager.cancel(id, 0)
    group(emptyList(), gone = id)
  }

  override fun ended(work: Work, text: String) =
    post("ended-$work", builder(WORK, work.link).setContentTitle(work.ended).setContentText(text))

  /** Of [WorkService], whose button [stop] is. */
  fun ongoing(now: Ongoing, cover: Bitmap?, stop: PendingIntent): Notification {
    val built =
      builder(WORK, now.link)
        .setContentTitle(now.title)
        .setContentText(now.text)
        .setSubText(now.note)
        .setLargeIcon(cover)
        .setProgress(PARTS, ((now.progress ?: 0.0) * PARTS).toInt(), now.progress == null)
        .addAction(0, now.action, stop)
        .setAutoCancel(false)
        .setOngoing(true)
        .setSilent(true)
        // The system waits 10 s to show it otherwise.
        .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
    return built.build()
  }

  override fun openSettings() {
    val page =
      if (Build.VERSION.SDK_INT >= 26)
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
      else Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
    context.startActivity(page.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
  }

  private fun builder(channel: String, link: String): NotificationCompat.Builder {
    channels()
    val intent =
      Intent(context, MainActivity::class.java)
        .setAction(OPEN)
        .putExtra(LINK, link)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    // No setOnlyAlertOnce: a manga posted again while it still shows must sound.
    return NotificationCompat.Builder(context, channel)
      .setSmallIcon(R.drawable.ic_stat_notification)
      .setAutoCancel(true)
      .setContentIntent(PendingIntent.getActivity(context, link.hashCode(), intent, flags))
  }

  private fun post(tag: String, notification: NotificationCompat.Builder) {
    try {
      manager.notify(tag, 0, notification.build())
    } catch (_: SecurityException) {
      // Not allowed: the app says it too.
    }
  }

  private fun channels() {
    if (Build.VERSION.SDK_INT < 26) return
    val news = NotificationChannel(NEWS, "New chapters", NotificationManager.IMPORTANCE_DEFAULT)
    news.description = "When a scan finds new chapters for a manga"
    val work = NotificationChannel(WORK, "Scans and downloads", NotificationManager.IMPORTANCE_LOW)
    work.description = "What goes on while the app is closed, and how it ended"
    manager.createNotificationChannels(listOf(news, work))
  }
}
