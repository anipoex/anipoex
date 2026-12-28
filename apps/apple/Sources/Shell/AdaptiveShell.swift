import Shared
import SwiftUI

struct AdaptiveShell: View {
  let model: SessionModel
  let extensions: Extensions
  @State private var tab = "Manga"
  @State private var panes: Panes?

  var body: some View {
    GeometryReader { window in
      let compact = PanesKt.isCompact(
        windowWidth: Int32(window.size.width), windowHeight: Int32(window.size.height))
      let landscape = window.size.width > window.size.height

      TabView(selection: $tab) {
        Tab("Home", systemImage: "house", value: "Home") { Text("Home") }
        Tab("Manga", systemImage: "book", value: "Manga") {
          GeometryReader { page in
            let chosen =
              panes
              ?? Panes(
                width: 0, compact: false, manga: nil, shown: landscape ? .both : .library, library: nil)
            MangaPanes(
              panes: chosen.resized(width: Int32(page.size.width), compact: compact),
              onChange: { panes = $0 })
          }
        }
        Tab("Extensions", systemImage: "puzzlepiece.extension", value: "Extensions") {
          ExtensionsPage(extensions: extensions)
        }
        Tab("Settings", systemImage: "gearshape", value: "Settings") { SettingsPage(model: model) }
      }
      .tabViewStyle(.sidebarAdaptable)
    }
  }
}
