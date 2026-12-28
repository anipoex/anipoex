package com.anipoex.shared

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.cacheFile
import com.anipoex.shared.layout.SavedPanes
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.TokenStore
import kotlinx.coroutines.MainScope

const val APP_NAME = "Anipoex Next"

/** One per process: Apollo refuses two clients on one file. [folder] is the app's own. */
class Anipoex(store: TokenStore, saved: Saved, clientId: String, folder: String) {
  private val scope = MainScope()
  private val aniList = AniList(cacheFile(folder))

  val session = Session(store, clientId, aniList, scope)
  val library: Library = AniListLibrary(aniList, session, saved, scope)
  val listOptions = SavedListOptions(saved)
  val panes = SavedPanes(saved)
}
