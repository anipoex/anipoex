import SwiftUI

@main
struct AnipoexApp: App {
  @State private var app = AppModel()
  @Environment(\.scenePhase) private var phase

  var body: some Scene {
    #if os(macOS)
      Window("Anipoex Next", id: "main") {
        AdaptiveShell(app: app).frame(minWidth: 640, minHeight: 480)
      }
      .defaultSize(width: 1180, height: 760)
      .commands {
        CommandGroup(after: .textEditing) {
          Button("Find Manga") { app.library.find() }.keyboardShortcut("f")
        }
        CommandGroup(before: .toolbar) {
          Button("Refresh Library") { Task { await app.library.refresh() } }.keyboardShortcut("r")
        }
      }
      .onChange(of: phase) { opened() }
    #else
      WindowGroup { AdaptiveShell(app: app) }
        .onChange(of: phase) { opened() }
    #endif
  }

  /// Back in front: the library asks again when its last answer is old.
  private func opened() {
    if phase == .active { _ = app.library.library.opened() }
  }
}
