import Shared
import SwiftUI

@main
struct AnipoexApp: App {
  @State private var model: SessionModel
  private let extensions = Extensions(engine: AppEngine())

  init() {
    // Of this app alone: outside the sandbox every Mac app shares the parent.
    let folder = URL.applicationSupportDirectory.appending(path: Bundle.main.bundleIdentifier!)
    let anipoex = Anipoex(
      store: KeychainTokenStore(), saved: SavedDefaults(),
      clientId: Env.shared.ANILIST_CLIENT_ID_NATIVE, folder: folder.path(percentEncoded: false))
    _model = State(initialValue: SessionModel(session: anipoex.session))
  }

  var body: some Scene {
    #if os(macOS)
      Window("Anipoex Next", id: "main") {
        AdaptiveShell(model: model, extensions: extensions).frame(minWidth: 640, minHeight: 480)
      }
      .defaultSize(width: 1180, height: 760)
    #else
      WindowGroup { AdaptiveShell(model: model, extensions: extensions) }
    #endif
  }
}
