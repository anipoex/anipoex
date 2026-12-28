import SwiftUI

@main
struct AnipoexApp: App {
  @State private var model = SessionModel()

  var body: some Scene {
    #if os(macOS)
      Window("Anipoex Next", id: "main") {
        AdaptiveShell(model: model).frame(minWidth: 640, minHeight: 480)
      }
      .defaultSize(width: 1180, height: 760)
    #else
      WindowGroup { AdaptiveShell(model: model) }
    #endif
  }
}
