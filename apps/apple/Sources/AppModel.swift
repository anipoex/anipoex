import Foundation
import Shared

/// One per process, like the `Anipoex` it opens.
@MainActor
final class AppModel {
  let session: SessionModel
  let library: LibraryModel
  let detail: DetailModel
  let community: CommunityModel
  let sources: SourcesModel
  let sourceSettings: SourceSettingsModel
  let panes: SavedPanes
  let extensions: ExtensionsModel
  /// Which page ⌘F and ⌘R are for.
  var inExtensions = false

  init() {
    // Of this app alone: outside the sandbox every Mac app shares the parent.
    let folder = URL.applicationSupportDirectory.appending(path: Bundle.main.bundleIdentifier!)
    let anipoex = Anipoex(
      store: KeychainTokenStore("anilist_access_token"), saved: SavedDefaults(),
      clientId: Env.shared.ANILIST_CLIENT_ID_NATIVE, folder: folder.path(percentEncoded: false),
      engine: AppEngine())
    session = SessionModel(session: anipoex.session)
    library = LibraryModel(library: anipoex.library, scan: anipoex.libraryScan, options: anipoex.listOptions)
    detail = DetailModel(details: anipoex.details)
    community = CommunityModel(reviews: anipoex.reviews, threads: anipoex.threads, openThread: anipoex.openThread)
    sources = SourcesModel(sources: anipoex.sources)
    sourceSettings = SourceSettingsModel(settings: anipoex.sourceSettings)
    panes = anipoex.panes
    extensions = ExtensionsModel(catalog: anipoex.catalog)
    _ = extensions.catalog.check()
  }

  func find() { if inExtensions { extensions.find() } else { library.find() } }

  func refresh() async { if inExtensions { await extensions.refresh() } else { await library.refresh() } }
}
