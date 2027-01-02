package com.anipoex.next

import android.app.Application
import android.os.Build
import android.provider.Settings
import anipoex.android.AndroidEngine
import com.anipoex.shared.Anipoex
import com.anipoex.shared.Env
import com.anipoex.shared.sync.DeviceKind
import com.anipoex.shared.sync.DocumentFolders

class App : Application() {
  val folders by lazy { DocumentFolders(this) }
  val notifications by lazy { Notifications(this) }
  val work by lazy { BackgroundWork(this) }

  // Outlives the activity, which can be recreated while the browser is in front.
  val anipoex by lazy {
    Anipoex(
      SecureTokenStore(this, "anilist_access_token"),
      SecureTokenStore(this, "github_access_token"),
      SecureTokenStore(this, "mangaupdates_session_token"),
      SavedPreferences(this),
      Env.ANILIST_CLIENT_ID_NATIVE,
      filesDir.path,
      AndroidEngine(this),
      folders,
      // As the user named it, not its model code.
      Settings.Global.getString(contentResolver, Settings.Global.DEVICE_NAME) ?: Build.MODEL,
      if (resources.configuration.smallestScreenWidthDp < 600) DeviceKind.Phone else DeviceKind.Tablet,
      packageManager.getPackageInfo(packageName, 0).versionName.orEmpty(),
      notifications,
    )
  }
}
