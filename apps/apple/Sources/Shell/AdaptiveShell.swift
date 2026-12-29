import Shared
import SwiftUI

struct AdaptiveShell: View {
  let app: AppModel
  @State private var tab = Place.list("CURRENT")
  @State private var panes: Panes?

  var body: some View {
    @Bindable var library = app.library
    @Bindable var community = app.community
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
          case .settings: SettingsPage(model: app.session, library: app.library)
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
          Tab("Settings", systemImage: "gearshape", value: Place.settings) {
            SettingsPage(model: app.session, library: app.library)
          }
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
    .onChange(of: app.library.searches) { showLibrary() }
    .onChange(of: app.library.query) { if !app.library.query.isEmpty { showLibrary() } }
    // Here, as a rotation makes the detail's views again and would close it.
    .sheet(isPresented: Binding(get: { app.library.editing }, set: { app.library.editing = $0 })) {
      if let manga = app.detail.state.manga { TrackingSheet(library: app.library, detail: app.detail, manga: manga) }
    }
    .sheet(
      isPresented: Binding(get: { app.community.inSheet }, set: { if !$0 { app.community.closeSheet() } }),
      onDismiss: app.community.sheetClosed
    ) {
      if app.community.showsForm {
        NewThreadSheet(community: app.community)
      } else {
        ThreadSheet(community: app.community)
      }
    }
    // Here, as a change can fail long after its sheet closed.
    .tell($library.problem, when: !app.library.editing)
    .tell($community.problem, when: !app.community.inSheet)
  }

  /// Out from under a manga that fills the pane.
  private func showLibrary() {
    if let current = panes, current.x == 0 { panes = current.back() }
  }

  #if os(macOS)
    private var sidebar: some View {
      // A click on empty space would leave nothing selected.
      List(selection: Binding(get: { tab }, set: { if let next = $0 { choose(next) } })) {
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

    private func choose(_ next: Place) {
      if next != tab { app.library.selection = .none }
      tab = next
      if case .list = next { showLibrary() }
    }
  #endif

  private func manga(_ list: String, landscape: Bool, compact: Bool) -> some View {
    GeometryReader { page in
      let chosen =
        panes
        ?? Panes(width: 0, compact: false, manga: nil, shown: landscape ? .both : .library, library: nil)
      MangaPanes(
        app: app, list: list, panes: chosen.resized(width: Int32(page.size.width), compact: compact),
        onChange: { panes = $0 }
      )
      .onChange(of: page.size.width) { panes = panes?.resized(width: Int32(page.size.width), compact: compact) }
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
  var symbol: String { ListStatus.entries.first { $0.key == key }?.symbol ?? "list.bullet" }
}

extension ListStatus {
  var symbol: String {
    switch self {
    case .reading: "book"
    case .planning: "bookmark"
    case .completed: "checkmark.circle"
    case .paused: "pause.circle"
    case .dropped: "xmark.circle"
    default: "arrow.clockwise.circle"
    }
  }
}
