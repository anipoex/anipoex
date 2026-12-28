package com.anipoex.next

import android.app.Application
import com.anipoex.shared.Env
import com.anipoex.shared.session.Session

class App : Application() {
  // Outlives the activity, which can be recreated while the browser is in front.
  val session by lazy { Session(SecureTokenStore(this), Env.ANILIST_CLIENT_ID_NATIVE) }
}
