import Shared
import SwiftUI

@main
struct AnipoexApp: App {
  @State private var app = AppModel()
  #if os(macOS)
    @NSApplicationDelegateAdaptor private var quitting: Quitting
  #else
    @Environment(\.scenePhase) private var phase

    init() { dressSystemBars() }
  #endif

  var body: some Scene {
    #if os(macOS)
      Window("Anipoex Next", id: "main") {
        AdaptiveShell(app: app).frame(minWidth: 640, minHeight: 480)
          .onAppear { quitting.app = app }
          // The scene's phase stays active behind other apps.
          .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
            opened()
          }
          .onReceive(NotificationCenter.default.publisher(for: NSApplication.didResignActiveNotification)) { _ in
            app.front(false)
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
      WindowGroup {
        // Of a pressed Live Activity.
        AdaptiveShell(app: app).onOpenURL { app.notices.open(link: String($0.path().dropFirst())) }
      }
        .onChange(of: phase) {
          if phase == .active {
            opened()
            app.offScreen.back()
          }
          if phase == .background {
            app.front(false)
            app.offScreen.left()
            // First, so that what it keeps is sent too.
            app.reader.reader.left()
            app.sync.left()
          }
        }
    #endif
  }

  /// Back in front: the library asks again when its last answer is old.
  private func opened() {
    app.front(true)
    app.notices.opened()
    _ = app.library.library.opened_()
    if app.page == .home { app.home.home.opened() }
    app.downloads.downloads.opened()
    app.sync.sync.cameBack()
  }
}

#if os(macOS)
  /// Quits once what waits is sent, or after a few seconds.
  @MainActor
  private final class Quitting: NSObject, NSApplicationDelegate {
    var app: AppModel?

    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
      guard let app else { return .terminateNow }
      self.app = nil
      sender.hide(nil)
      // The first answer ends the app, so the other never comes.
      app.reader.reader.left()
      WatchKt.left(app.sync.sync) { sender.reply(toApplicationShouldTerminate: true) }
      Task {
        try? await Task.sleep(for: .seconds(5))
        sender.reply(toApplicationShouldTerminate: true)
      }
      return .terminateLater
    }
  }
#endif
