import Shared
import SwiftUI

struct AdaptiveShell: View {
  let app: AppModel
  @State private var tab = Place.list("CURRENT")
  @State private var panes: Panes?

  var body: some View {
    GeometryReader { window in
      let compact = PanesKt.isCompact(
        windowWidth: Int32(window.size.width), windowHeight: Int32(window.size.height))
      let landscape = window.size.width > window.size.height

      #if os(macOS)
        NavigationSplitView {
          sidebar.navigationSplitViewColumnWidth(min: 180, ideal: 200, max: 280)
        } detail: {
          switch tab {
          case .home: Text("Home")
          case .extensions: ExtensionsPage(extensions: app.extensions)
          case .settings: SettingsPage(model: app.session)
          case .list(let key): manga(key, landscape: landscape, compact: compact)
          }
        }
      #else
        TabView(selection: $tab) {
          Tab("Home", systemImage: "house", value: Place.home) { Text("Home") }
          Tab("Manga", systemImage: "book", value: Place.list("CURRENT")) {
            manga(app.library.list, landscape: landscape, compact: compact)
          }
          Tab("Extensions", systemImage: "puzzlepiece.extension", value: Place.extensions) {
            ExtensionsPage(extensions: app.extensions)
          }
          Tab("Settings", systemImage: "gearshape", value: Place.settings) { SettingsPage(model: app.session) }
        }
        .tabViewStyle(.sidebarAdaptable)
      #endif
    }
    .task(id: Kept(panes)) {
      // Once it settles: a drag passes through every width.
      guard let panes, (try? await Task.sleep(for: .milliseconds(300))) != nil else { return }
      app.panes.write(panes: panes)
    }
    .onAppear { panes = panes ?? app.panes.read() }
  }

  #if os(macOS)
    private var sidebar: some View {
      // A click on empty space would leave nothing selected.
      List(selection: Binding(get: { tab }, set: { if let next = $0 { tab = next } })) {
        Label("Home", systemImage: "house").tag(Place.home)
        Section("My List") {
          ForEach(app.library.state.lists, id: \.key) { list in
            Label(list.title, systemImage: list.symbol).badge(Int(list.count)).tag(Place.list(list.key))
          }
          if app.library.state.lists.isEmpty {
            Label("Reading", systemImage: "book").tag(Place.list("CURRENT"))
          }
        }
        Section {
          Label("Extensions", systemImage: "puzzlepiece.extension").tag(Place.extensions)
          Label("Settings", systemImage: "gearshape").tag(Place.settings)
        }
      }
    }
  #endif

  private func manga(_ list: String, landscape: Bool, compact: Bool) -> some View {
    GeometryReader { page in
      let chosen =
        panes
        ?? Panes(width: 0, compact: false, manga: nil, shown: landscape ? .both : .library, library: nil)
      MangaPanes(
        app: app, list: list, panes: chosen.resized(width: Int32(page.size.width), compact: compact),
        onChange: { panes = $0 })
    }
  }
}

private enum Place: Hashable {
  case home, extensions, settings
  case list(String)
}

/// What the saved position holds.
private struct Kept: Equatable {
  let shown: Shown?
  let library: KotlinInt?

  init(_ panes: Panes?) {
    shown = panes?.shown
    library = panes?.library
  }
}

extension MangaList {
  fileprivate var symbol: String {
    switch key {
    case "CURRENT": "book"
    case "PLANNING": "bookmark"
    case "COMPLETED": "checkmark.circle"
    case "PAUSED": "pause.circle"
    case "DROPPED": "xmark.circle"
    case "REPEATING": "arrow.clockwise.circle"
    default: "list.bullet"
    }
  }
}
