package com.anipoex.next

import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.anipoex.shared.activity.Ongoing
import com.anipoex.shared.activity.Work
import kotlin.time.Duration.Companion.hours
import kotlin.time.Duration.Companion.milliseconds
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.conflate
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.launch

private const val STOP = "com.anipoex.next.STOP"

/** What Android 15 gives a day to a service of this type. */
private val BUDGET = 6.hours

/** Android drops the updates of an app that posts more than a few each second. */
private val BETWEEN_UPDATES = 500.milliseconds

/** Starts [WorkService] when something goes on. */
class BackgroundWork(private val app: App) {
  private val scope = MainScope()
  private val ongoing = app.anipoex.ongoing.state

  init {
    scope.launch {
      ongoing.map { now -> now.map { it.work } }.distinctUntilChanged().collect { if (it.isNotEmpty()) start() }
    }
  }

  /** It can have been refused, or stopped by the system, while the app was off screen. */
  fun inFront() {
    if (ongoing.value.isNotEmpty()) start()
  }

  private fun start() {
    app.notifications.ask {}
    try {
      ContextCompat.startForegroundService(app, Intent(app, WorkService::class.java))
    } catch (_: IllegalStateException) {
      // From the background: the work goes on as it can until the app is back.
    }
  }
}

/**
 * Keeps what the user started going off screen: Android freezes any other app
 * soon after it leaves, as with Mihon's downloads.
 * @see https://github.com/mihonapp/mihon/blob/main/app/src/main/java/eu/kanade/tachiyomi/data/download/DownloadWorker.kt
 */
class WorkService : Service() {
  private val scope = MainScope()
  private var showing: Job? = null
  private var awake: PowerManager.WakeLock? = null
  private var started = 0
  private val covers = MutableStateFlow(emptyMap<String, Bitmap?>())

  private val app
    get() = application as App

  private val ongoing
    get() = app.anipoex.ongoing

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    started = startId
    Work.entries.find { it.name == intent?.action?.removePrefix("$STOP.") }?.let(ongoing::stop)
    val now = ongoing.state.value
    // Android asks for it at once, even when the work ended meanwhile.
    val none = Ongoing(Work.Scan, Work.Scan.ended, "", progress = 1.0, cover = null, action = "Stop")
    if (show(now.ifEmpty { listOf(none) }) && now.isNotEmpty()) keep() else end()
    // A killed app has no work left to keep alive.
    return START_NOT_STICKY
  }

  private fun keep() {
    if (awake == null) {
      awake =
        getSystemService(PowerManager::class.java)
          .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "anipoex:work")
          .apply { acquire(BUDGET.inWholeMilliseconds) }
    }
    if (showing != null) return
    showing =
      scope.launch {
        combine(ongoing.state, covers) { now, _ -> now }.conflate().collect { now ->
          if (now.isEmpty() || !show(now)) return@collect end()
          now.forEach { load(it.cover ?: return@forEach) }
          delay(BETWEEN_UPDATES)
        }
      }
  }

  private fun load(cover: String) {
    if (cover in covers.value) return
    // Only those shown now: a scan goes through hundreds.
    val shown = ongoing.state.value.mapNotNullTo(HashSet()) { it.cover }
    covers.value = covers.value.filterKeys { it in shown } + (cover to null)
    scope.launch {
      val bitmap = app.notifications.cover(cover) ?: return@launch
      if (cover in covers.value) covers.value += cover to bitmap
    }
  }

  /** The first is the service's own; another goes beside it. False when Android gives no more time today. */
  private fun show(now: List<Ongoing>): Boolean {
    val manager = NotificationManagerCompat.from(this)
    now.forEachIndexed { at, one ->
      val stop = Intent(this, WorkService::class.java).setAction("$STOP.${one.work}")
      val pressed = PendingIntent.getService(this, 0, stop, PendingIntent.FLAG_IMMUTABLE)
      val notification = app.notifications.ongoing(one, covers.value[one.cover], pressed)
      if (at == 0) {
        try {
          ServiceCompat.startForeground(this, one.work.id, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } catch (_: IllegalStateException) {
          return false
        }
      } else {
        try {
          manager.notify(one.work.id, notification)
        } catch (_: SecurityException) {
          // Not allowed: Activity shows it.
        }
      }
    }
    for (work in Work.entries) if (now.none { it.work == work }) manager.cancel(work.id)
    return true
  }

  private val Work.id
    get() = ordinal + 1

  private fun end() {
    ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
    // Not one asked for since: without its notification, Android ends the app.
    stopSelf(started)
  }

  /** Android 15 takes its time back. */
  override fun onTimeout(startId: Int, fgsType: Int) {
    ongoing.expired()
    end()
  }

  override fun onDestroy() {
    scope.cancel()
    awake?.takeIf { it.isHeld }?.release()
    NotificationManagerCompat.from(this).run { Work.entries.forEach { cancel(it.id) } }
    super.onDestroy()
  }
}
