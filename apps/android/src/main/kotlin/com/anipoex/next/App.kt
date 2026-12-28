package com.anipoex.next

import android.app.Application
import anipoex.android.AndroidEngine
import com.anipoex.shared.Anipoex
import com.anipoex.shared.Env

class App : Application() {
  val engine by lazy { AndroidEngine(this) }

  // Outlives the activity, which can be recreated while the browser is in front.
  val anipoex by lazy {
    Anipoex(SecureTokenStore(this), SavedPreferences(this), Env.ANILIST_CLIENT_ID_NATIVE, filesDir.path)
  }
}
