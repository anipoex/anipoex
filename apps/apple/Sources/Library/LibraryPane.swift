import Shared
import SwiftUI

struct LibraryPane: View {
  let model: LibraryModel
  let session: SessionModel
  let list: String
  let panes: Panes
  let onChange: (Panes) -> Void

  var body: some View {
    // Behind the manga its time would run out unseen.
    page.modifier(UndoBar(said: panes.covered ? .constant(nil) : Bindable(model).scanned) { model.scan.undo() })
  }

  @ViewBuilder private var page: some View {
    let state = model.state
    if let list = state.lists.first(where: { $0.key == list }) ?? state.lists.first {
      MangaListPage(model: model, list: list, panes: panes, onChange: onChange)
        .id(list.key)
    } else if state.loading {
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    } else if state.failed {
      LibraryFailed(model: model)
    } else {
      EmptyPage(title: "Your library lives in AniList", message: session.problem ?? "Sign in to see your lists.") {
        SignInButton(model: session, font: .app(.subheadline))
      }
    }
  }
}

struct LibraryFailed: View {
  let model: LibraryModel

  var body: some View {
    EmptyPage(title: "Couldn't load your library", message: "Check your connection and try again.") {
      Button(app: "Retry", font: .app(.subheadline)) { Task { await model.refresh() } }
    }
  }
}

/// Beside the detail it is the window's, which hides it with the library.
struct LibrarySearch: ViewModifier {
  let model: LibraryModel
  let shown: Bool

  func body(content: Content) -> some View {
    if shown { content.modifier(Search(model: model, prompt: "Search manga")) } else { content }
  }
}

private struct MangaListPage: View {
  /// What decides the result: when it changes, the list starts at the top.
  private struct Question: Equatable {
    let search: String
    let genre: String?
    let filters: ListOptions

    init(search: String, genre: String?, options: ListOptions) {
      self.search = search
      self.genre = genre
      // How it looks asks nothing new.
      filters = options.with(density: 0, title: .below, narrowAsRows: true)
    }
  }

  let model: LibraryModel
  let list: MangaList
  let panes: Panes
  let onChange: (Panes) -> Void

  @State private var manga: [MangaItem]?
  @State private var asked: Question?
  /// Goes up with every new question, which starts at the top.
  @State private var answer = 0

  private var question: Question {
    Question(search: model.query, genre: model.genres[list.key], options: model.options)
  }
  private var beside: Bool { panes.fits && panes.x < panes.width }
  private var selecting: Bool { model.selection.active }
  private var open: Int? { beside && !selecting ? panes.manga?.intValue : nil }
  private var asRows: Bool { panes.fits && panes.libraryIsNarrow && model.options.narrowAsRows }
  private var width: CGFloat {
    panes.fits ? max(CGFloat(panes.x), CGFloat(PanesKt.LIBRARY_MIN)) : CGFloat(panes.width)
  }

  var body: some View {
    content
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .modifier(LibrarySearch(model: model, shown: !panes.fits))
      .toolbar {
        if selecting { SelectToolbar(model: model, shown: manga ?? []) }
        #if os(iOS)
          if panes.x > 0 {
            ToolbarItem { ListMenu(model: model) }
            ToolbarItem { OptionsButton(model: model, list: list.key) }
            if !selecting {
              ToolbarItem { more }
            }
          }
        #else
          if panes.x > 0, !selecting {
            ToolbarItem { FilterMenu(model: model, list: list.key) }
            ToolbarItem { SortMenu(model: model) }
            ToolbarItem { more }
          }
        #endif
        if panes.fits, !selecting { ToolbarItem { LayoutMenu(panes: panes, model: model, onChange: onChange) } }
        #if os(iOS)
          if selecting {
            if #available(iOS 26, *) { ToolbarSpacer(.fixed) }
            ToolbarItem {
              Button("Close", systemImage: "xmark") { model.selection = .none }.keyboardShortcut(.cancelAction)
            }
          }
        #endif
      }
      #if os(iOS)
        .toolbarVisibility(selecting ? .hidden : .automatic, for: .tabBar)
      #endif
      .onChange(of: width, initial: true) { model.width = width }
      .onChange(of: question, initial: true) {
        // Coming back from the detail runs this again, with nothing new to ask.
        guard asked != question else { return }
        if asked != nil {
          model.tops[list.key] = 0
          answer += 1
        }
        asked = question
        ask()
      }
      .onChange(of: model.state.revision) {
        ask()
        model.selection = model.selection.kept(listed: model.library.ids(list: list.key))
      }
  }

  private var more: some View {
    MoreMenu(model: model, reading: list.key == ListStatus.reading.key, scanning: model.scanning)
  }

  private func ask() {
    // A refresh can take the last manga of the chosen genre with it.
    if let genre = question.genre, !model.library.genres(list: list.key).contains(genre) {
      model.genres[list.key] = nil
    }
    manga = model.library.browse(
      list: list.key, search: model.query, genre: model.genres[list.key], options: model.options)
  }

  @ViewBuilder private var content: some View {
    if let manga {
      let top = { model.tops[list.key] ?? 0 }
      let onTop: (Int) -> Void = { model.tops[list.key] = $0 }
      let actions = CardActions(model: model, shown: manga, onOpen: open)
      Group {
        if manga.isEmpty {
          #if os(iOS)
            // Only what scrolls can be pulled to refresh.
            ScrollView { nothing.containerRelativeFrame(.vertical) }
          #else
            nothing
          #endif
        } else {
          #if os(macOS)
            GeometryReader { page in
              MangaGrid(
                manga: manga, answer: answer, options: model.options, asRows: asRows, width: width,
                bar: page.safeAreaInsets.top,
                open: open, top: top, onTop: onTop, actions: actions
              )
              .ignoresSafeArea(edges: .top)
            }
          #else
            if asRows {
              MangaRows(manga: manga, answer: answer, open: open, top: top, onTop: onTop, actions: actions)
            } else {
              MangaGrid(
                manga: manga, answer: answer, options: model.options, width: width, open: open,
                top: top, onTop: onTop, actions: actions)
            }
          #endif
        }
      }
      .safeAreaInset(edge: .bottom, spacing: 0) {
        if model.state.failed {
          Label("Couldn't refresh your library", systemImage: "wifi.slash")
            .font(.app(.callout)).foregroundStyle(.secondary)
            .frame(maxWidth: .infinity).padding(.vertical, 8).background(.bar)
        }
      }
      #if os(iOS)
        .refreshable { await model.refresh() }
      #else
        .onExitCommand { model.selection = .none }
      #endif
    } else {
      // With no view at all nothing appears, and the list is never asked for.
      Color.clear
    }
  }

  private func open(_ id: Int32, full: Bool) {
    let next = panes.opened(manga: id)
    onChange(full && panes.fits ? next.preset(preset: .detail) : next)
  }

  private var nothing: some View {
    let words = model.query.trimmingCharacters(in: .whitespaces)
    let genre = model.genres[list.key]
    let filtered = model.options.filtered
    let message =
      if !words.isEmpty {
        "We couldn't find any manga for “\(words)”."
      } else if filtered {
        "No manga match these filters."
      } else if let genre {
        "No manga in “\(genre)” yet."
      } else {
        "This list is empty."
      }
    return EmptyPage(title: "Nothing here", message: message) {
      if filtered { Button(app: "Clear filters", font: .app(.subheadline)) { model.set(model.options.unfiltered()) } }
      if genre != nil { Button(app: "Show all", font: .app(.subheadline)) { model.genres[list.key] = nil } }
    }
  }
}
