import SwiftUI

@main
struct AnipoexApp: App {
  var body: some Scene {
    WindowGroup {
      AdaptiveShell()
        #if os(macOS)
          .frame(minWidth: 640, minHeight: 480)
        #endif
    }
    #if os(macOS)
      .defaultSize(width: 1180, height: 760)
    #endif
  }
}
