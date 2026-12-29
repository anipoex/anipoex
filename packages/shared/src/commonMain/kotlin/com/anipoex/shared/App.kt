package com.anipoex.shared

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.cacheFile
import com.anipoex.shared.community.AniListOpenThread
import com.anipoex.shared.community.AniListReviews
import com.anipoex.shared.community.AniListThreads
import com.anipoex.shared.community.OpenThread
import com.anipoex.shared.community.Reviews
import com.anipoex.shared.community.Threads
import com.anipoex.shared.detail.AniListDetails
import com.anipoex.shared.detail.Details
import com.anipoex.shared.extensions.Catalog
import com.anipoex.shared.extensions.Engine
import com.anipoex.shared.extensions.EngineCatalog
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.RepoReader
import com.anipoex.shared.layout.SavedPanes
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.TokenStore
import com.apollographql.apollo.network.http.DefaultHttpEngine
import kotlinx.coroutines.MainScope

const val APP_NAME = "Anipoex Next"

/** One per process: Apollo refuses two clients on one file. [folder] is the app's own. */
class Anipoex(store: TokenStore, saved: Saved, clientId: String, folder: String, engine: Engine) {
  private val scope = MainScope()
  private val aniList = AniList(cacheFile(folder))

  val session = Session(store, clientId, aniList, scope)

  private val lists = AniListLibrary(aniList, session, saved, scope)
  val library: Library = lists
  val details: Details = AniListDetails(aniList, session, lists, scope)
  val reviews: Reviews = AniListReviews(aniList, session, details, scope)

  private val forum = AniListThreads(aniList, session, saved, scope)
  val threads: Threads = forum
  val openThread: OpenThread = AniListOpenThread(aniList, session, forum, scope)

  /** Asks the engine only when needed: Java takes a moment to start. */
  val extensions = Extensions(engine)
  val catalog: Catalog = EngineCatalog(extensions, RepoReader(DefaultHttpEngine()), saved, scope)

  val listOptions = SavedListOptions(saved)
  val panes = SavedPanes(saved)
}
