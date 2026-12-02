package expo.modules.localnotifications

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

class LocalNotificationsPackage : Package {
  override fun createReactActivityLifecycleListeners(
    activityContext: Context,
  ): List<ReactActivityLifecycleListener> = listOf(OpenListener(activityContext))
}

/**
 * Catches a tap's deep link, as expo-linking's listener does:
 * https://github.com/expo/expo/blob/main/packages/expo-linking/android/src/main/java/expo/modules/linking/LinkingReactActivityLifecycleListener.kt
 * React Native drops a new intent that comes before its context is ready (the
 * task kept, its process killed), and reads only the activity's first intent.
 */
private class OpenListener(context: Context) : ReactActivityLifecycleListener {
  // The activity is still being built here and has no base context yet.
  private val opened by lazy {
    context.getSharedPreferences("local-notifications", Context.MODE_PRIVATE)
  }

  override fun onCreate(activity: Activity?, savedInstanceState: Bundle?) {
    activity?.intent?.let(::receive)
  }

  override fun onNewIntent(intent: Intent?): Boolean {
    intent?.let(::receive)
    return false
  }

  private fun receive(intent: Intent) {
    if (intent.action != LocalNotificationsModule.ACTION_OPEN) return
    val url = intent.getStringExtra(LocalNotificationsModule.EXTRA_URL) ?: return
    // A restarted activity gets its first intent again, the tap that started
    // it, even after later taps: the last few opened ids drop that replay.
    val id = intent.getStringExtra(LocalNotificationsModule.EXTRA_ID) ?: return
    val seen = opened.getString(OPENED, null)?.split(",").orEmpty()
    if (id in seen) return
    // Written before the link opens: a kill right after must not lose it.
    opened.edit().putString(OPENED, (seen + id).takeLast(10).joinToString(",")).commit()
    LocalNotificationsModule.open(url)
  }

  companion object {
    private const val OPENED = "opened"
  }
}
