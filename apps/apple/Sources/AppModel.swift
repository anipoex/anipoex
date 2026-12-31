import Foundation
import Shared

#if os(iOS)
  import UIKit
#endif

/// One per process, like the `Anipoex` it opens.
@MainActor
final class AppModel {
  let session: SessionModel
  let library: LibraryModel
  let detail: DetailModel
  let community: CommunityModel
  let sources: SourcesModel
  let reader: ReaderModel
  let sourceSettings: SourceSettingsModel
  let sync: SyncModel
  let panes: SavedPanes
  let extensions: ExtensionsModel
  let search: SearchModel
  /// Which page ⌘F and ⌘R are for.
  var page = Page.manga

  enum Page { case home, manga, extensions }

  init() {
    // Of this app alone: outside the sandbox every Mac app shares the parent.
    let folder = URL.applicationSupportDirectory.appending(path: Bundle.main.bundleIdentifier!)
    let anipoex = Anipoex(
      store: KeychainTokenStore("anilist_access_token"), gitHubStore: KeychainTokenStore("github_access_token"),
      saved: SavedDefaults(),
      clientId: Env.shared.ANILIST_CLIENT_ID_NATIVE, folder: folder.path(percentEncoded: false),
      engine: AppEngine(), folders: BookmarkedFolders.shared, deviceName: deviceName, deviceKind: deviceKind)
    session = SessionModel(session: anipoex.session)
    library = LibraryModel(library: anipoex.library, scan: anipoex.libraryScan, options: anipoex.listOptions)
    detail = DetailModel(details: anipoex.details)
    community = CommunityModel(reviews: anipoex.reviews, threads: anipoex.threads, openThread: anipoex.openThread)
    sources = SourcesModel(sources: anipoex.sources)
    reader = ReaderModel(reader: anipoex.reader)
    sourceSettings = SourceSettingsModel(settings: anipoex.sourceSettings)
    sync = SyncModel(sync: anipoex.sync)
    panes = anipoex.panes
    extensions = ExtensionsModel(catalog: anipoex.catalog)
    search = SearchModel(search: anipoex.search)
    _ = extensions.catalog.check()
  }

  func find() {
    switch page {
    case .home: search.find()
    case .manga: library.find()
    case .extensions: extensions.find()
    }
  }

  func refresh() async {
    switch page {
    // What was found stays as it is until it is asked for again.
    case .home: break
    case .manga: await library.refresh()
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
