import Shared
import SwiftUI

struct AdaptiveShell: View {
  let app: AppModel
  @State private var tab = Place.list("CURRENT")
  @State private var panes: Panes?
  #if os(iOS)
    @Environment(\.horizontalSizeClass) private var width
  #endif

  var body: some View {
    @Bindable var library = app.library
    @Bindable var community = app.community
    @Bindable var sources = app.sources
    @Bindable var extensions = app.extensions
    @Bindable var sync = app.sync
    @Bindable var reader = app.reader
    @Bindable var downloads = app.downloads
    @Bindable var sourceSettings = app.sourceSettings
    @Bindable var tracker = app.tracker
    GeometryReader { window in
      let compact = PanesKt.isCompact(
        windowWidth: Int32(window.size.width), windowHeight: Int32(window.size.height))
      let landscape = window.size.width > window.size.height

      #if os(macOS)
        NavigationSplitView {
          sidebar.navigationSplitViewColumnWidth(min: 180, ideal: 200, max: 280)
        } detail: {
          switch tab {
          case .home: HomePage(app: app, active: true)
          case .extensions: ExtensionsPage(model: app.extensions)
          case .settings: SettingsPane(app: app, active: true)
          case .list(let key): manga(key, landscape: landscape, compact: compact)
          }
        }
      #else
        TabView(selection: Binding(get: { tab }, set: choose)) {
          Tab("Home", systemImage: "house", value: Place.home) { HomePage(app: app, active: tab == .home) }
          Tab("Manga", systemImage: "book", value: Place.list("CURRENT")) {
            manga(app.library.list, landscape: landscape, compact: compact)
          }
          Tab("Extensions", systemImage: "puzzlepiece.extension", value: Place.extensions) {
            ExtensionsPage(model: app.extensions)
          }
          .badge(Int(app.extensions.state.updates))
          Tab("Settings", systemImage: "gearshape", value: Place.settings) {
            SettingsPane(app: app, active: tab == .settings)
          }
          .badge(app.settings.badge)
        }
        .tabViewStyle(.sidebarAdaptable)
        .modifier(ContinueBar(app: app, shown: continues))
      #endif
    }
    .task(id: Kept(panes)) {
      // Once it settles: a drag passes through every width.
      guard let panes, (try? await Task.sleep(for: .milliseconds(300))) != nil else { return }
      app.panes.write(panes: panes)
    }
    .onAppear { panes = panes ?? app.panes.read() }
    .onChange(of: tab) { before, tab in
      // Each has its own open manga, and the reader goes over the one it was opened from.
      let found = app.settings.manga != nil && (tab == .settings || before == .settings)
      if tab == .home || before == .home || found { app.reader.close() }
    }
    // Nothing of one account may reach the next.
    .onChange(of: app.session.signedIn) {
      guard !app.session.signedIn else { return }
      app.search.manga = nil
      app.search.stats = false
      app.settings.manga = nil
      panes = panes?.closed()
    }
    .onChange(of: app.library.state.lists.map(\.key), follow)
    .onChange(of: app.opened != nil, initial: true, open)
    .onChange(of: app.library.followsScan) {
      guard app.library.followsScan else { return }
      app.library.followsScan = false
      showActivity(.scans)
    }
    .onChange(of: tracker.asked != nil && tracker.asked == app.detail.state.manga?.id) { _, here in
      guard here else { return }
      tracker.asked = nil
      app.library.editing = true
    }
    .onChange(of: app.library.searching) { if app.library.searching { showLibrary() } }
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
    #if os(iOS)
      .sheet(isPresented: $library.choosing) { ListOptionsSheet(model: app.library) }
    #endif
    .sheet(isPresented: $sources.choosing) {
      sources.sources.stopTitles(source: nil)
    } content: {
      SourcesSheet(model: app.sources, stored: app.downloads.state.stored)
    }
    .offsetSheet(app.sources, when: !sources.choosing)
    .sheet(
      isPresented: Binding(get: { app.search.draft != nil }, set: { if !$0 { app.search.filter() } })
    ) { FiltersSheet(model: app.search) }
    .sheet(isPresented: Bindable(app.home).arranging) { HomeLayoutSheet(model: app.home) }
    .sheet(isPresented: $tracker.signingIn) { SiteSignInSheet(model: tracker) }
    .sheet(isPresented: $library.managing) { ManageListsSheet(model: app.library) }
    .sheet(isPresented: $extensions.managing) { ReposSheet(model: app.extensions) }
    .sheet(
      isPresented: Binding(
        get: { sync.state.connecting != nil }, set: { if !$0 { sync.sync.cancelConnect() } })
    ) { ConnectSheet(model: sync) }
    .modifier(UndoBar(said: $sync.said, bar: tabBar) {})
    .modifier(UndoBar(said: $downloads.said, bar: tabBar) {})
    .modifier(UndoBar(said: $sourceSettings.said, bar: tabBar) {})
    .modifier(UndoBar(said: $library.scanned, bar: tabBar) { library.scan.undo() })
    .modifier(UndoBar(said: $library.done, bar: tabBar) { library.undo() })
    .modifier(UndoBar(said: $reader.said, bar: reader.open ? 0 : tabBar) {})
    .modifier(
      UndoBar(said: Bindable(app).said, bar: reader.open ? 0 : tabBar) {
        app.opened = OpeningActivity(filter: .send)
      })
    .ask($downloads.asking) {
      downloads.downloads.answer(yes: false)
    } onConfirm: {
      downloads.downloads.answer(yes: true)
    }
    // Here, as a change can fail long after its sheet closed.
    .tell($library.problem, when: !app.library.editing && !app.library.managing)
    .tell($library.scanProblem, when: !app.library.editing && !app.library.managing)
    .tell($community.problem, when: !app.community.inSheet)
    .tell($sources.problem, when: !sources.choosing)
    .tell($extensions.problem, when: !extensions.managing)
    // Last, so that the sheets get it too.
    .font(.app(.body))
    .modifier(Themed(theme: app.theme.theme))
  }

  /// An iPad has its tabs at the top.
  private var tabBar: CGFloat {
    #if os(iOS)
      if width != .compact { 0 } else { continues ? 112 : 56 }
    #else
      0
    #endif
  }

  #if os(iOS)
    /// Whether a page of the open tab leaves going on reading to the tabs' bar.
    private var continues: Bool {
      let opened =
        switch tab {
        case .home: app.search.manga != nil
        case .settings: app.settings.manga != nil
        case .list: panes.map { $0.x < $0.width } == true
        case .extensions: false
        }
      return ContinueBar.fits(width) && opened && app.reader.resume != nil && !app.reader.open
    }
  #endif

  private var covered: Bool { panes?.covered ?? false }

  private func showLibrary() {
    if covered { panes = panes?.back() }
  }

  /// Stays on the open list when it is renamed; a deleted one leaves Reading.
  private func follow(_ before: [String], _ now: [String]) {
    #if os(macOS)
      guard case .list(let open) = tab else { return }
    #else
      let open = app.library.list
    #endif
    guard !now.isEmpty, !now.contains(open) else { return }
    let index = before.count == now.count ? before.firstIndex(of: open) : nil
    let next = index.map { now[$0] } ?? "CURRENT"
    let selection = app.library.selection
    #if os(macOS)
      tab = .list(next)
    #else
      app.library.list = next
    #endif
    app.library.selection = index == nil ? .none : selection
  }

  #if os(macOS)
    private var sidebar: some View {
      // A click on empty space would leave nothing selected.
      List(selection: Binding(get: { tab }, set: { if let next = $0 { choose(next) } })) {
        AppRows {
          Label("Home", systemImage: "house").tag(Place.home)
          Section {
            ForEach(app.library.state.lists, id: \.key) { list in
              Label(list.title, systemImage: list.symbol).badge(count(list.count)).tag(Place.list(list.key))
            }
            if app.library.state.lists.isEmpty {
              Label("Reading", systemImage: "book").tag(Place.list("CURRENT"))
            } else {
              Button("Manage lists…", systemImage: "pencil") { app.library.managing = true }.buttonStyle(.plain)
            }
          } header: {
            Text("My List").font(.app(.subheadline, .semibold))
          }
          Section {
            Label("Extensions", systemImage: "puzzlepiece.extension")
              .badge(count(app.extensions.state.updates)).tag(Place.extensions)
            Label("Settings", systemImage: "gearshape").badge(count(Int32(app.settings.badge))).tag(Place.settings)
          }
        }
      }
      .font(nil)
    }

    private func count(_ number: Int32) -> Text? {
      number > 0 ? Text("\(number)").font(.app(.subheadline, .medium)) : nil
    }

    private func choose(_ next: Place) {
      if next != tab { app.library.selection = .none }
      go(next)
      if case .list = next { showLibrary() }
    }
  #else
    /// The open tab, tapped again, brings its page's sheet.
    private func choose(_ next: Place) {
      guard next == tab else { return go(next) }
      switch next {
      // Over a manga, an iPhone goes back to the list by itself.
      case .list: app.library.choosing = !covered && !app.library.state.lists.isEmpty
      case .extensions: app.extensions.managing = true
      case .home: app.search.path = []
      case .settings: app.settings.path = []
      }
    }
  #endif

  /// What a notification asked for, over whatever is open.
  private func open() {
    guard let opened = app.opened else { return }
    app.opened = nil
    app.reader.close()
    if let manga = opened as? OpeningManga {
      app.search.manga = manga.id
      go(.home)
    } else if let activity = opened as? OpeningActivity {
      showActivity(activity.filter)
    }
  }

  private func showActivity(_ filter: ActivityFilter) {
    app.settings.path = []
    app.settings.showActivity(filter)
    go(.settings)
  }

  /// The page first: what the one that leaves still writes is told apart by it.
  private func go(_ next: Place) {
    app.page =
      switch next {
      case .home: .home
      case .extensions: .extensions
      case .settings: .settings
      case .list: .manga
      }
    tab = next
  }

  private func manga(_ list: String, landscape: Bool, compact: Bool) -> some View {
    GeometryReader { page in
      let chosen =
        panes
        ?? Panes(width: 0, compact: false, manga: nil, shown: landscape ? .both : .library, library: nil)
      MangaPanes(
        app: app, list: list, active: tab != .home && tab != .settings,
        panes: chosen.resized(width: Int32(page.size.width), compact: compact),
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
