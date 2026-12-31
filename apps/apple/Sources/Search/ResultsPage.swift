import Shared
import SwiftUI

struct ResultsPage: View {
  let model: SearchModel
  let library: LibraryModel

  var body: some View {
    let params = model.state.params ?? .all
    content(params)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .modifier(
        CatalogSearch(
          model: model, asked: params.text, prompt: params.recommended ? "Search recommendations" : "Search AniList"))
      .toolbar {
        ToolbarItem { ResultsMenu(params: params, onChange: model.ask) }
        ToolbarItem {
          let on = params.filters.count
          Button(
            on > 0 ? "Filters, \(on) set" : "Filters",
            systemImage: on > 0 ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease"
          ) {
            model.draft = params
          }
          .help("Filters")
        }
      }
      .pageTitle(params.genre ?? (params.recommended ? "For you" : "Search"))
      #if os(iOS)
        .toolbarTitleDisplayMode(.inline)
      #else
        // The one the grid needs stays behind once it is gone.
        .toolbarBackgroundVisibility(model.state.found.items.isEmpty ? .hidden : .automatic, for: .windowToolbar)
      #endif
  }

  @ViewBuilder private func content(_ params: SearchParams) -> some View {
    let found = model.state.found
    if !found.items.isEmpty {
      let manga = found.items as! [MangaItem]
      GeometryReader { page in
        let actions = CardActions(model: library, onOpenFound: { model.manga = $0 })
        let paging = Paging(found: found) { model.search.more(tapped: $0) }
        #if os(macOS)
          MangaGrid(
            manga: manga, answer: model.answer, options: library.options, asRows: false, width: page.size.width,
            bar: page.safeAreaInsets.top, open: nil, top: { model.top }, onTop: { model.top = $0 }, actions: actions,
            paging: paging
          )
          .ignoresSafeArea(edges: .top)
        #else
          MangaGrid(
            manga: manga, answer: model.answer, options: library.options, width: page.size.width, open: nil,
            top: { model.top }, onTop: { model.top = $0 }, actions: actions, paging: paging)
        #endif
      }
      #if os(macOS)
        .safeAreaInset(edge: .bottom, spacing: 0) {
          NextPage(paging: Paging(found: found) { model.search.more(tapped: $0) })
        }
      #endif
    } else if found.ended, params.recommended {
      if params == .all.with(recommended: true) {
        EmptyPage(
          title: "Nothing to suggest yet", message: "Open a manga you read and its suggestions show up here."
        ) {}
      } else {
        EmptyPage(
          title: "No recommendations match",
          message: params.text.isEmpty
            ? "Try other filters, or turn them off." : "None match “\(params.text)”. Try other words or filters."
        ) {
          Button(app: "Search AniList", font: .app(.subheadline)) { model.ask(params.with(recommended: false)) }
        }
      }
    } else if found.ended {
      EmptyPage(
        title: "Nothing on AniList",
        message: params.text.isEmpty ? "No manga match these filters." : "No manga match “\(params.text)”."
      ) {
        if !params.filters.isEmpty {
          Button(app: "Clear filters", font: .app(.subheadline)) { model.ask(params.unfiltered()) }
        }
      }
    } else if found.failed || found.paused {
      EmptyPage(title: "Couldn't search AniList", message: "Check your connection and try again.") {
        Button(app: "Retry", font: .app(.subheadline)) { model.search.more(tapped: true) }
      }
    } else {
      ProgressView().accessibilityLabel("Searching")
    }
  }
}

private struct ResultsMenu: View {
  let params: SearchParams
  let onChange: (SearchParams) -> Void

  var body: some View {
    Menu {
      Group {
        Picker("Sort", selection: Binding(get: { params.order }, set: { onChange(params.with(sort: $0)) })) {
          ForEach(params.sorts, id: \.name) { Label($0.label, systemImage: $0.symbol).tag($0) }
        }
        .pickerStyle(.inline)
        Picker("Format", selection: Binding(get: { params.format }, set: { onChange(params.with(format: $0)) })) {
          Label("All", systemImage: "square.grid.2x2").tag(SearchFormat?.none)
          ForEach(SearchFormat.entries, id: \.name) {
            Label($0.label, systemImage: $0 == .manga ? "books.vertical" : "book.closed").tag(SearchFormat?.some($0))
          }
        }
        .pickerStyle(.inline)
        if !params.recommended {
          Button("For you", systemImage: "sparkles") { onChange(params.with(recommended: true)) }
        }
        if !params.removable.isEmpty {
          Section("Filters") {
            ForEach(params.removable, id: \.label) { filter in
              Button("Remove \(filter.label)", systemImage: "xmark") { onChange(filter.without) }
            }
          }
        }
      }
      .labelStyle(.titleAndIcon)
    } label: {
      Label("Sort and format", systemImage: "arrow.up.arrow.down")
    }
    .menuIndicator(.hidden)
    .help("Sort and format")
  }
}

extension SearchSort {
  fileprivate var symbol: String {
    switch self {
    case .title: "textformat.abc"
    case .popularity: "person.2"
    case .score: "star"
    case .trending: "flame"
    case .favorites: "heart"
    case .added: "calendar.badge.plus"
    case .released: "calendar"
    default: "text.magnifyingglass"
    }
  }
}

#if os(macOS)
  /// Under the grid, as AppKit's has no room for it after the cards.
  private struct NextPage: View {
    let paging: Paging

    var body: some View {
      let found = paging.found
      HStack {
        if found.loading {
          ProgressView().controlSize(.small).accessibilityLabel("Loading more manga")
        } else if found.failed || found.paused {
          if found.failed { Text("Couldn't load more manga").foregroundStyle(.secondary) }
          Button(found.failed ? "Try again" : "Load more") { paging.more(true) }.buttonStyle(.borderless)
        }
      }
      .padding(.vertical, found.loading || found.failed || found.paused ? 8 : 0)
      .frame(maxWidth: .infinity)
      .background(.bar)
      .onChange(of: found.failed) {
        if found.failed { AccessibilityNotification.Announcement("Couldn't load more manga").post() }
      }
    }
  }
#endif
