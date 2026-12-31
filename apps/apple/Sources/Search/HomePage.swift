import Shared
import SwiftUI

/// The way into AniList's catalog: its search, what it finds and the manga opened from there.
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
        .navigationDestination(for: SearchStep.self) { step in
          switch step {
          case .results: ResultsPage(model: app.search, library: app.library)
          case .manga(let manga): FoundManga(app: app, manga: manga, active: active)
          }
        }
    }
  }

  @ViewBuilder private var start: some View {
    if app.session.signedIn {
      EmptyPage(title: "Every manga on AniList", message: "Search by title, or browse and narrow it down.") {
        Button(app: "Browse popular manga", font: .app(.subheadline)) { app.search.ask(.all) }
      }
      .modifier(CatalogSearch(model: app.search))
    } else {
      EmptyPage(title: "Every manga on AniList", message: app.session.problem ?? "Sign in to search them.") {
        SignInButton(model: app.session, font: .app(.subheadline))
      }
    }
  }
}

private struct FoundManga: View {
  let app: AppModel
  let manga: Int32
  let active: Bool

  var body: some View {
    GeometryReader { page in
      DetailPane(
        library: app.library, detail: app.detail, community: app.community, sources: app.sources, reader: app.reader,
        // Always a page of its own, however wide.
        panes: Panes(
          width: Int32(page.size.width), compact: true, manga: KotlinInt(int: manga), shown: .detail, library: nil)
      ) { _ in }
    }
    .opensReader(app.reader, when: active)
  }
}
