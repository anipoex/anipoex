package com.anipoex.next

import androidx.activity.ComponentActivity
import androidx.browser.auth.AuthTabIntent
import androidx.browser.customtabs.CustomTabsClient
import androidx.core.net.toUri
import com.anipoex.shared.session.Session

private const val CHROME = "com.android.chrome"

/** Create it with the activity: Android only delivers the answer to a launcher that exists by then. */
class SignIn(private val activity: ComponentActivity, private val session: Session) {
  private val launcher =
    AuthTabIntent.registerActivityResultLauncher(activity) { result ->
      val redirect = result.resultUri.takeIf { result.resultCode == AuthTabIntent.RESULT_OK }
      session.answer(redirect?.toString())
    }

  /**
   * Only through an Auth Tab, which hands the redirect to this app alone. A plain tab would send
   * `anipoex://` to whichever installed app declares it.
   */
  fun open() {
    val browser =
      listOfNotNull(CustomTabsClient.getPackageName(activity, null), CHROME).firstOrNull {
        CustomTabsClient.isAuthTabSupported(activity, it)
      }
    if (browser == null) {
      session.fail("Signing in needs an up-to-date Chrome on this device.")
      return
    }
    AuthTabIntent.Builder()
      .build()
      .apply { intent.setPackage(browser) }
      .launch(launcher, session.signInUrl.toUri(), "anipoex")
  }
}
