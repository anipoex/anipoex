import SwiftUI

@main
struct AnipoexApp: App {
  @State private var app = AppModel()
  #if os(iOS)
    @Environment(\.scenePhase) private var phase

    init() { dressSystemBars() }
  #endif

  var body: some Scene {
    #if os(macOS)
      Window("Anipoex Next", id: "main") {
        AdaptiveShell(app: app).frame(minWidth: 640, minHeight: 480)
          // The scene's phase stays active behind other apps.
          .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
            opened()
          }
      }
      .defaultSize(width: 1180, height: 760)
      .commands {
        CommandGroup(after: .textEditing) {
          Button("Find") { app.find() }.keyboardShortcut("f")
        }
        CommandGroup(before: .toolbar) {
          Button("Refresh") { Task { await app.refresh() } }.keyboardShortcut("r")
        }
      }
    #else
      WindowGroup { AdaptiveShell(app: app) }
        .onChange(of: phase) {
          if phase == .active { opened() }
          if phase == .background { app.sync.left() }
        }
    #endif
  }

  /// Back in front: the library asks again when its last answer is old.
  private func opened() {
    _ = app.library.library.opened()
    app.sync.sync.cameBack()
  }
}
