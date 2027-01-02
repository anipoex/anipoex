import Foundation
import Observation
import Shared

#if os(iOS)
  import UIKit
#endif

/// One per process, like the `Anipoex` it opens.
@MainActor @Observable
final class AppModel {
  let session: SessionModel
  let library: LibraryModel
  let detail: DetailModel
  let community: CommunityModel
  let sources: SourcesModel
  let reader: ReaderModel
  let downloads: DownloadsModel
  let sourceSettings: SourceSettingsModel
  let sync: SyncModel
  let panes: SavedPanes
  let extensions: ExtensionsModel
  let search: SearchModel
  let home: HomeModel
  let settings: SettingsModel
  let theme: ThemeModel
  let tracker: TrackerModel
  let stats: StatsModel
  let version: String
  let notices: Notices
  let front: (Bool) -> Void
  let offScreen: OffScreen
  /// Of the connection, when it goes or comes back.
  var said: Said?
  /// What a notification, or a notice in the app, asked for.
  var opened: Opening?
  /// Which page ⌘F and ⌘R are for.
  var page = Page.manga

  private var opening: (() -> Void)?

  enum Page { case home, manga, extensions, settings }

  init() {
    // Of this app alone: outside the sandbox every Mac app shares the parent.
    let folder = URL.applicationSupportDirectory.appending(path: Bundle.main.bundleIdentifier!)
    let notifications = Notifications()
    let anipoex = Anipoex(
      store: KeychainTokenStore("anilist_access_token"), gitHubStore: KeychainTokenStore("github_access_token"),
      mangaUpdatesStore: KeychainTokenStore("mangaupdates_session_token"),
      saved: SavedDefaults(),
      clientId: Env.shared.ANILIST_CLIENT_ID_NATIVE, folder: folder.path(percentEncoded: false),
      engine: AppEngine(), folders: BookmarkedFolders.shared, deviceName: deviceName, deviceKind: deviceKind,
      version: Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "",
      notifier: notifications)
    session = SessionModel(session: anipoex.session)
    library = LibraryModel(
      library: anipoex.library, scan: anipoex.libraryScan, downloads: anipoex.downloads, options: anipoex.listOptions,
      tracker: anipoex.tracker)
    tracker = TrackerModel(tracker: anipoex.tracker)
    detail = DetailModel(details: anipoex.details, sequels: anipoex.sequels, tracker: tracker)
    community = CommunityModel(reviews: anipoex.reviews, threads: anipoex.threads, openThread: anipoex.openThread)
    sources = SourcesModel(sources: anipoex.sources)
    reader = ReaderModel(reader: anipoex.reader)
    downloads = DownloadsModel(downloads: anipoex.downloads)
    sourceSettings = SourceSettingsModel(settings: anipoex.sourceSettings, dns: anipoex.dns, notices: anipoex.notices)
    sync = SyncModel(sync: anipoex.sync, refresh: anipoex.listRefresh)
    panes = anipoex.panes
    extensions = ExtensionsModel(catalog: anipoex.catalog)
    search = SearchModel(search: anipoex.search)
    home = HomeModel(home: anipoex.home, layout: anipoex.homeLayout)
    settings = SettingsModel(activity: anipoex.activity, index: anipoex.settingsIndex)
    stats = StatsModel(stats: anipoex.stats)
    theme = ThemeModel(saved: anipoex.theme)
    version = anipoex.version
    notices = anipoex.notices
    front = { anipoex.front(inFront: $0) }
    offScreen = OffScreen(anipoex.ongoing)
    notifications.open = { [notices] in notices.open(link: $0) }
    notices.watchOpening { [weak self] in self?.opened = $0 }
    anipoex.connection.watchSaid { [weak self] in self?.said = $0 }
    _ = extensions.catalog.check()
  }

  func find() {
    switch page {
    case .home: search.find()
    case .manga: library.find()
    case .extensions: extensions.find()
    case .settings: break
    }
  }

  /// The chapter of a Continue card, or its manga's page when that can't open.
  func read(_ card: ContinueCard) {
    let manga = card.manga.id
    guard let chapter = card.chapter else { return search.manga = manga }
    stopReading()
    opening = WatchKt.open(reader.reader, manga: manga, chapter: chapter.id) { [self] opened in
      if !opened.boolValue { search.manga = manga }
    }
  }

  /// Something else was opened while a Continue card was on its way.
  func stopReading() {
    opening?()
    opening = nil
  }

  func refresh() async {
    switch page {
    // What was found stays as it is until it is asked for again.
    case .home: home.home.opened()
    case .manga, .settings: await library.refresh()
    case .extensions: await extensions.refresh()
    }
  }
}

#if os(macOS)
  private let deviceName = "Mac"
  @MainActor private var deviceKind: DeviceKind { .computer }
#else
  /// "iPhone" or "iPad": the name the user gave it takes an entitlement.
  @MainActor private var deviceName: String { UIDevice.current.name }
  @MainActor private var deviceKind: DeviceKind { UIDevice.current.userInterfaceIdiom == .pad ? .tablet : .phone }
#endif
