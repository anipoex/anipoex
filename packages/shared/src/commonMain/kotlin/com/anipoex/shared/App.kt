package com.anipoex.shared

import com.anipoex.shared.activity.ActivityMonitor
import com.anipoex.shared.activity.EngineActivity
import com.anipoex.shared.activity.Named
import com.anipoex.shared.activity.OngoingWork
import com.anipoex.shared.activity.Work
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
import com.anipoex.shared.detail.SequelMarks
import com.anipoex.shared.detail.Sequels
import com.anipoex.shared.detail.SourceSequels
import com.anipoex.shared.detail.titleRows
import com.anipoex.shared.downloads.DownloadQueue
import com.anipoex.shared.downloads.Downloads
import com.anipoex.shared.downloads.EngineDownloads
import com.anipoex.shared.downloads.PathChapters
import com.anipoex.shared.downloads.Places
import com.anipoex.shared.downloads.Shelf
import com.anipoex.shared.downloads.address
import com.anipoex.shared.extensions.Catalog
import com.anipoex.shared.extensions.Engine
import com.anipoex.shared.extensions.EngineCatalog
import com.anipoex.shared.extensions.ExtensionDns
import com.anipoex.shared.extensions.Extensions
import com.anipoex.shared.extensions.RepoReader
import com.anipoex.shared.extensions.secureHttp
import com.anipoex.shared.home.AniListHome
import com.anipoex.shared.home.ContinueReading
import com.anipoex.shared.home.Home
import com.anipoex.shared.home.ReadNext
import com.anipoex.shared.home.Readings
import com.anipoex.shared.home.SavedHomeLayout
import com.anipoex.shared.layout.SavedPanes
import com.anipoex.shared.library.AniListLibrary
import com.anipoex.shared.library.Library
import com.anipoex.shared.library.SavedListOptions
import com.anipoex.shared.notices.Notices
import com.anipoex.shared.notices.Notifier
import com.anipoex.shared.reader.EngineReader
import com.anipoex.shared.reader.Positions
import com.anipoex.shared.reader.Reader
import com.anipoex.shared.search.AniListSearch
import com.anipoex.shared.search.MangaSearch
import com.anipoex.shared.session.Session
import com.anipoex.shared.session.TokenStore
import com.anipoex.shared.settings.ListRefresh
import com.anipoex.shared.settings.SavedTheme
import com.anipoex.shared.settings.SettingsIndex
import com.anipoex.shared.sources.BETWEEN_CHANGES
import com.anipoex.shared.sources.EngineLibraryScan
import com.anipoex.shared.sources.EngineSources
import com.anipoex.shared.sources.Files
import com.anipoex.shared.sources.LibraryScan
import com.anipoex.shared.sources.OFFLINE
import com.anipoex.shared.sources.News
import com.anipoex.shared.sources.NewsReader
import com.anipoex.shared.sources.SourceSettings
import com.anipoex.shared.sources.SourceStore
import com.anipoex.shared.sources.Sources
import com.anipoex.shared.stats.AniListStats
import com.anipoex.shared.stats.Stats
import com.anipoex.shared.sync.DeviceKind
import com.anipoex.shared.sync.Folders
import com.anipoex.shared.sync.Stamps
import com.anipoex.shared.sync.Sync
import com.anipoex.shared.sync.TargetsSync
import com.anipoex.shared.sync.http
import com.anipoex.shared.trackers.MangaUpdates
import com.anipoex.shared.trackers.MangaUpdatesTracker
import com.anipoex.shared.trackers.PoliteHttp
import com.anipoex.shared.trackers.Sends
import com.anipoex.shared.trackers.SiteAccount
import com.anipoex.shared.trackers.Tracker
import com.anipoex.shared.trackers.TrackerLinks
import com.anipoex.shared.tracking.ListStatus
import kotlin.time.Clock
import kotlin.time.Duration.Companion.seconds
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.mapNotNull
import kotlinx.coroutines.flow.merge
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import okio.Path.Companion.toPath

const val APP_NAME = "Anipoex Next"

const val SOURCE_CODE = "https://github.com/anipoex/anipoex"
const val RELEASE_NOTES = "$SOURCE_CODE/releases"

/** One per process: Apollo refuses two clients on one file. [folder] is the app's own. */
class Anipoex(
  store: TokenStore,
  gitHubStore: TokenStore,
  mangaUpdatesStore: TokenStore,
  saved: Saved,
  clientId: String,
  folder: String,
  engine: Engine,
  folders: Folders,
  /** What the user's other devices call this one. */
  deviceName: String,
  deviceKind: DeviceKind,
  val version: String,
  notifier: Notifier,
) {
  private val scope = MainScope()
  private val aniList = AniList(cacheFile(folder))

  val session = Session(store, clientId, aniList, scope)

  private val settings = Settings(saved)
  val theme = SavedTheme(settings)
  val listRefresh = ListRefresh(settings, saved)
  private val extensions = Extensions(engine)
  private val installed = EngineCatalog(extensions, RepoReader(secureHttp()), saved, scope, settings = settings)
  val catalog: Catalog = installed
  val dns = ExtensionDns(extensions, scope)
  val sourceSettings = SourceSettings(settings, installed.installed, scope)
  private val sourceFiles = Files(folder.toPath() / "sources")
  private val sourceStore = SourceStore(saved, sourceFiles, scope)
  private val news = NewsReader(sourceStore, sourceFiles, installed.installed, scope)

  private val chapters = PathChapters(folder.toPath(), own = true)
  private val places: Places =
    Places(settings, folders, chapters, scope, sourceFiles.worker, (folder.toPath() / "moving.cbz").address()) {
      refreshShelf()
    }
  private val shelf: Shelf = Shelf(places::roots, sourceFiles.worker)

  private suspend fun refreshShelf() = shelf.refresh()

  private fun newsOf(manga: Int, read: Int): News {
    val said = news.of(manga, read)
    return shelf.counts.value[manga]?.let { said.copy(downloaded = it) } ?: said
  }

  private val trackerLinks = TrackerLinks(saved)
  private val siteAccount = SiteAccount(mangaUpdatesStore, saved)
  private val sends = Sends(saved, trackerLinks, { siteAccount.state.value.user != null })

  private val lists =
    AniListLibrary(
      aniList, session, saved, scope, listRefresh, ::newsOf,
      landed = { manga, title, before, after -> sends.landed(manga, title, before, after) },
    )
  val library: Library = lists

  private val mangaUpdates =
    MangaUpdatesTracker(
      MangaUpdates(PoliteHttp(http(), version)), siteAccount, trackerLinks, sends, lists, session, scope,
    )
  val tracker: Tracker = mangaUpdates

  /** Added from another device: until the library has it, its page would offer to add it. */
  private val onListed = { found: List<Int> ->
    if (found.any { library.tracking(it) == null }) library.refresh()
    Unit
  }

  val details: Details =
    AniListDetails(aniList, session, lists, sourceStore::keepSeason, scope, ::pageOpened) { onListed(listOf(it)) }
  val reviews: Reviews = AniListReviews(aniList, session, details, scope)

  private val readNext = ReadNext(aniList, lists, details.state, scope)
  private val suggested = readNext.suggestions.map { all -> all?.map { it.manga } }
  val search: MangaSearch = AniListSearch(aniList, session, saved, scope, suggested, onListed)

  private val forum = AniListThreads(aniList, session, saved, scope)
  val threads: Threads = forum
  val openThread: OpenThread = AniListOpenThread(aniList, session, forum, scope)

  /** On screen, once the system says so: it can start behind the others. */
  private val inFront = MutableStateFlow(false)

  fun front(inFront: Boolean) {
    this.inFront.value = inFront
    // Back, for what waited; leaving, before the pause after a save is over.
    mangaUpdates.sender.now()
    if (inFront) downloadQueue.unsuspend()
  }

  val connection =
    Connection(
      inFront, { library.state.value.waiting.count { !it.refused } + mangaUpdates.state.value.toSend.size }, scope,
    )

  private val sequelMarks = SequelMarks(saved)

  private fun pageOpened(manga: Int) = notices.clear(manga)

  private suspend fun newOf(manga: Int, since: Int) = engineSources.newOf(manga, since)

  private suspend fun sequelsOf(manga: List<Int>, ask: Boolean) = sourceSequels.news(manga, ask)

  /** Those opened since the start: they can be on no list. */
  private val opened = MutableStateFlow(emptyMap<Int, Named>())

  private fun named(manga: Int) = lists.work(manga)?.let { Named(it.title, it.cover) } ?: opened.value[manga]

  val notices = Notices(notifier, saved, inFront, ::named, ::newOf, ::sequelsOf, sequelMarks::told)

  private val engineSources: EngineSources =
    EngineSources(
      extensions,
      installed.installed,
      sourceStore,
      sourceFiles,
      sourceSettings.state,
      opened = details.state.map { it.manga },
      progressOf = { lists.tracking(it)?.progress ?: 0 },
      progressed = library.state,
      scope,
      connection::check,
      installed::readIcons,
      news = notices,
    )
  val sources: Sources = engineSources
  private val scans =
    EngineLibraryScan(
      engineSources,
      reading = { lists.ids(ListStatus.Reading.key).toList() },
      titles = { lists.work(it)?.titleRows().orEmpty() },
      slowAfter = { sourceSettings.state.value.slowSkip.takeIf { it > 0 }?.seconds },
      scope,
      notices,
    )
  val libraryScan: LibraryScan = scans

  val listOptions = SavedListOptions(saved, settings)

  private val positions = Positions(saved)
  private val continues =
    ContinueReading(
      reading = { lists.entries(ListStatus.Reading, ListStatus.Rereading) },
      ::newsOf,
      sourceStore,
      sourceFiles,
      positions,
    )
  private val sourceSequels: SourceSequels =
    SourceSequels(aniList, session, lists, sourceStore, sequelMarks, details.state, scope)
  val sequels: Sequels = sourceSequels
  val homeLayout = SavedHomeLayout(settings)
  private val readings = Readings(aniList, saved, Clock.System::now)
  val stats: Stats = AniListStats(aniList, session, lists, readings, saved, scope)
  val home: Home =
    AniListHome(
      aniList, session, readings, lists, homeLayout, continues.cards(library.state), readNext, sourceSequels.suggested,
      saved, scope, onListed,
    )

  private val downloadQueue = DownloadQueue(extensions, shelf, sourceFiles, saved, scope, connection)

  private val stored =
    EngineDownloads(
      extensions,
      shelf,
      downloadQueue,
      places,
      sourceStore,
      sourceFiles,
      installed.installed,
      engineSources.state,
      details.state,
      titleOf = { named(it)?.title },
      progressOf = { lists.tracking(it)?.progress ?: 0 },
      scope,
    )
  val downloads: Downloads = stored

  val reader: Reader =
    EngineReader(
      extensions, stored::book, positions, details.state, engineSources.state, lists, lists::keepRead,
      details::open, scope,
    )

  private val synced = sourceStore.tables + settings.table + installed.wanted + positions + sequelMarks + trackerLinks
  private val stamps = Stamps(Files(folder.toPath() / "sync"), synced, scope)
  val sync: Sync =
    TargetsSync(
      http(),
      Env.GITHUB_CLIENT_ID,
      gitHubStore,
      saved,
      settings,
      synced,
      stamps,
      places.forSync,
      deviceName,
      deviceKind,
      scope,
      landed = {
        installed.follow(stamps.now(installed.wanted).stamps.filterValues { it.deletedAt != null }.keys)
      },
    )
  val activity: ActivityMonitor =
    EngineActivity(
      scans, engineSources, sourceStore.scans, downloadQueue, library.state, mangaUpdates.state, sync.state,
      ::named,
      retry = { manga, onSite -> if (onSite) mangaUpdates.sender.retry(manga) else lists.retry(manga) },
      discard = { manga, onSite -> if (onSite) sends.discard(manga) else lists.discard(manga) },
      stored::act, scope, connection.online, connection.seen,
    )
  val ongoing =
    OngoingWork(
      sourceStore.scans, scans, downloadQueue, ::named, act = { activity.act(it) },
      ended = { notices.ended(Work.Downloads, it) }, scope,
    )
  val settingsIndex = SettingsIndex(activity, stats, theme, homeLayout, sync, version, sourceSettings, downloads, scope)
  val panes = SavedPanes(saved)

  init {
    scope.launch { news.changes.collect { lists.newsChanged() } }
    scope.launch {
      details.state.mapNotNull { it.manga }.collect { manga ->
        opened.update { it + (manga.id to Named(manga.title, manga.cover)) }
      }
    }
    scope.launch {
      connection.back.collect {
        library.opened()
        mangaUpdates.sender.now()
        sync.now()
      }
    }
    scope.launch {
      merge(engineSources.problems, scans.problems).collect { if (it == OFFLINE) connection.announced() }
    }
    scope.launch {
      shelf.counts.collect {
        lists.newsChanged()
        delay(BETWEEN_CHANGES)
      }
    }
  }
}
