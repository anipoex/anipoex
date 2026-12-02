package expo.modules.localnotifications

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.util.UUID

class NotificationRecord : Record {
  @Field val id: String = ""
  @Field val title: String = ""
  @Field val body: String = ""
  @Field val image: String? = null
  @Field val url: String = ""
  @Field val group: String = ""
  @Field val sortKey: String = ""
  @Field val silent: Boolean = false
}

class SummaryRecord : Record {
  @Field val group: String = ""
  @Field val title: String = ""
  @Field val body: String = ""
  @Field val url: String = ""
}

/**
 * Standard notifications in one group under a summary, each with its image
 * as the large icon and a deep link on tap, as Mihon's library update does.
 * https://github.com/mihonapp/mihon/blob/main/app/src/main/java/eu/kanade/tachiyomi/data/library/LibraryUpdateNotifier.kt
 */
class LocalNotificationsModule : Module() {
  private val context: Context get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("LocalNotifications")

    Events("onOpen")

    // A tap that launched the app arrives here too, as JS starts listening.
    OnStartObserving {
      observe { url -> sendEvent("onOpen", mapOf("url" to url)) }
    }

    OnStopObserving {
      observe(null)
    }

    Function("allowed") {
      NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    AsyncFunction("post") { record: NotificationRecord ->
      val builder = builder(record.group, record.url, record.id)
        .setContentTitle(record.title)
        .setContentText(record.body)
        .setSortKey(record.sortKey)
        .setSilent(record.silent)
      record.image?.let { Uri.parse(it).path }?.let(::largeIcon)?.let(builder::setLargeIcon)
      notify(record.id, builder)
    }

    AsyncFunction("postSummary") { record: SummaryRecord ->
      val builder = builder(record.group, record.url, summaryTag(record.group))
        .setContentTitle(record.title)
        .setContentText(record.body)
        .setGroupSummary(true)
        .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
      notify(summaryTag(record.group), builder)
    }

    // The group's notifications still showing, summary aside.
    Function("shown") { group: String ->
      context.getSystemService(NotificationManager::class.java).activeNotifications
        .filter { it.notification.group == group && !NotificationCompat.isGroupSummary(it.notification) }
        .map {
          mapOf(
            "id" to it.tag,
            "title" to it.notification.extras.getCharSequence(NotificationCompat.EXTRA_TITLE)?.toString().orEmpty(),
            "sortKey" to it.notification.sortKey.orEmpty(),
          )
        }
    }

    Function("cancel") { id: String ->
      NotificationManagerCompat.from(context).cancel(id, 0)
    }

    Function("cancelSummary") { group: String ->
      NotificationManagerCompat.from(context).cancel(summaryTag(group), 0)
    }

    // The app's notification page, or its App info before Android 8.
    Function("openSettings") {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
          .putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
      } else {
        Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
      }
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }

  private fun summaryTag(group: String) = "summary-$group"

  private fun builder(group: String, url: String, tag: String): NotificationCompat.Builder {
    ensureChannel()
    // Not a VIEW intent: React Native would also open it, or drop it (OpenListener).
    val intent = requireNotNull(context.packageManager.getLaunchIntentForPackage(context.packageName))
      .setAction(ACTION_OPEN)
      .putExtra(EXTRA_URL, url)
      .putExtra(EXTRA_ID, UUID.randomUUID().toString())
    val tap = PendingIntent.getActivity(
      context,
      tag.hashCode(),
      intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    // No setOnlyAlertOnce: a manga posted again while still showing must sound.
    return NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.ic_stat_notification)
      .setGroup(group)
      .setAutoCancel(true)
      .setContentIntent(tap)
  }

  // Covers come at full size; the large icon is 64 dp.
  private fun largeIcon(path: String): Bitmap? {
    val size = context.resources.getDimensionPixelSize(android.R.dimen.notification_large_icon_width)
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(path, bounds)
    var sample = 1
    while (bounds.outWidth / (sample * 2) >= size && bounds.outHeight / (sample * 2) >= size) sample *= 2
    return BitmapFactory.decodeFile(path, BitmapFactory.Options().apply { inSampleSize = sample })
  }

  // Denied, the post is dropped: the scan's own end still shows in the app.
  private fun notify(tag: String, builder: NotificationCompat.Builder) {
    try {
      NotificationManagerCompat.from(context).notify(tag, 0, builder.build())
    } catch (_: SecurityException) {}
  }

  private fun ensureChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    // Run each time: it updates an existing channel's name and description.
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(
      NotificationChannel(CHANNEL, "New chapters", NotificationManager.IMPORTANCE_DEFAULT).apply {
        description = "When a scan finds new chapters for a manga"
      },
    )
  }

  companion object {
    const val ACTION_OPEN = "expo.modules.localnotifications.OPEN"
    const val EXTRA_URL = "url"
    const val EXTRA_ID = "id"
    private const val CHANNEL = "new_chapters"

    // The activity listener and the module run on different threads.
    private var pending: String? = null
    private var listener: ((String) -> Unit)? = null

    /** Hands a tapped link to JS, or keeps it until JS listens. */
    @Synchronized
    fun open(url: String) {
      listener?.invoke(url) ?: run { pending = url }
    }

    @Synchronized
    private fun observe(next: ((String) -> Unit)?) {
      listener = next
      if (next != null) pending?.let { pending = null; next(it) }
    }
  }
}
