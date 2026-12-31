import Shared
import SwiftUI

/// Its sections, the search of AniList's catalog and the manga opened from either.
struct HomePage: View {
  let app: AppModel
  /// Whether its tab is the open one.
  let active: Bool

  var body: some View {
    // The Mac empties the path of a stack it takes away, which would close the search.
    let path = Binding(get: { app.search.path }, set: { if app.page == .home { app.search.path = $0 } })
    NavigationStack(path: path) {
      start
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .pageTitle("Home")
        .opensReader(app.reader, when: active && app.search.path.isEmpty)
        .navigationDestination(for: SearchStep.self) { step in
          switch step {
          case .results: ResultsPage(model: app.search, library: app.library)
          case .stats: StatsPage(model: app.stats) { app.search.manga = $0 }.pageTitle("Stats")
          case .manga(let manga): FoundManga(app: app, manga: manga, active: active) { app.search.manga = $0 }
          }
        }
    }
  }

  @ViewBuilder private var start: some View {
    if app.session.signedIn {
      HomeSections(app: app)
        .modifier(CatalogSearch(model: app.search))
        .onAppear { app.home.home.opened() }
        .onDisappear { app.stopReading() }
    } else {
      EmptyPage(title: "Every manga on AniList", message: app.session.problem ?? "Sign in to search them.") {
        SignInButton(model: app.session, font: .app(.subheadline))
      }
    }
  }
}

/// A page of its own, however wide, over whatever opened it.
struct FoundManga: View {
  let app: AppModel
  let manga: Int32
  let active: Bool
  /// Another manga, or none.
  let onChange: (Int32?) -> Void

  var body: some View {
    GeometryReader { page in
      DetailPane(
        library: app.library, detail: app.detail, community: app.community, sources: app.sources, reader: app.reader,
        downloads: app.downloads, active: active,
        panes: Panes(
          width: Int32(page.size.width), compact: true, manga: KotlinInt(int: manga), shown: .detail, library: nil)
      ) { onChange($0.manga?.int32Value) }
    }
    .opensReader(app.reader, when: active)
  }
}
