import Shared
import SwiftUI

struct LibraryPane: View {
  let model: LibraryModel
  let session: SessionModel
  let list: String
  let panes: Panes
  let onChange: (Panes) -> Void

  var body: some View {
    let state = model.state
    if let list = state.lists.first(where: { $0.key == list }) ?? state.lists.first {
      MangaListPage(model: model, list: list, panes: panes, onChange: onChange)
        .id(list.key)
    } else if state.failed {
      ContentUnavailableView {
        Label("Couldn't load your library", systemImage: "wifi.slash")
      } description: {
        Text("Check your connection and try again.")
      } actions: {
        Button("Retry") { Task { await model.refresh() } }
      }
    } else if state.loading {
      ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
    } else {
      ContentUnavailableView {
        Label("Your library lives in AniList", systemImage: "books.vertical")
      } description: {
        Text("Sign in to see your lists.")
      } actions: {
        SignInButton(model: session)
      }
    }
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

  @State private var search: String
  @State private var manga: [MangaItem]?
  @State private var asked: Question?
  /// A new identity is the plain way back to the top.
  @State private var answer = 0

  init(model: LibraryModel, list: MangaList, panes: Panes, onChange: @escaping (Panes) -> Void) {
    self.model = model
    self.list = list
    self.panes = panes
    self.onChange = onChange
    _search = State(initialValue: model.search)
  }

  private var question: Question {
    Question(search: search, genre: model.genres[list.key], options: model.options)
  }
  private var beside: Bool { panes.fits && panes.x < panes.width }
  private var open: Int? { beside ? panes.manga?.intValue : nil }
  private var asRows: Bool { panes.fits && panes.libraryIsNarrow && model.options.narrowAsRows }
  private var width: CGFloat {
    panes.fits ? max(CGFloat(panes.x), CGFloat(PanesKt.LIBRARY_MIN)) : CGFloat(panes.width)
  }
  private var lists: LibraryModel? {
    #if os(iOS)
      model
    #else
      nil
    #endif
  }

  var body: some View {
    PaneHeader(title: list.title, panes: panes, lists: lists) {
      FilterMenu(model: model, list: list.key)
      SortMenu(model: model, width: width)
      if panes.fits { LayoutMenu(panes: panes, model: model, onChange: onChange) }
    } field: {
      SearchField(model: model)
    } content: {
      content
    }
    .task(id: model.search) {
      // The same wait as the other apps, so a fast typist sorts once.
      guard model.search != search, (try? await Task.sleep(for: .milliseconds(150))) != nil else { return }
      search = model.search
    }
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
    .onChange(of: model.state.revision) { ask() }
  }

  private func ask() {
    // A refresh can take the last manga of the chosen genre with it.
    if let genre = question.genre, !model.library.genres(list: list.key).contains(genre) {
      model.genres[list.key] = nil
    }
    manga = model.library.browse(
      list: list.key, search: search, genre: model.genres[list.key], options: model.options)
  }

  @ViewBuilder private var content: some View {
    if let manga {
      let top = { model.tops[list.key] ?? 0 }
      let onTop: (Int) -> Void = { model.tops[list.key] = $0 }
      VStack(spacing: 0) {
        if model.state.failed {
          Label("Couldn't refresh your library", systemImage: "wifi.slash")
            .font(.maple(.callout)).foregroundStyle(.secondary).padding(.vertical, 8)
        }
        Group {
          if manga.isEmpty {
            nothing
          } else if asRows {
            MangaRows(manga: manga, open: open, top: top, onTop: onTop) { open($0, full: false) }
          } else {
            MangaGrid(
              manga: manga, options: model.options, width: width, open: open,
              top: top, onTop: onTop, onOpen: open)
          }
        }
        .id(answer)
      }
      #if os(iOS)
        .refreshable { await model.refresh() }
      #endif
    }
  }

  private func open(_ id: Int32, full: Bool) {
    let next = panes.opened(manga: id)
    onChange(full && panes.fits ? next.preset(preset: .detail) : next)
  }

  private var nothing: some View {
    let words = search.trimmingCharacters(in: .whitespaces)
    let genre = model.genres[list.key]
    let filtered = model.options.filtered
    return ContentUnavailableView {
      Label("Nothing here", systemImage: "books.vertical")
    } description: {
      if !words.isEmpty {
        Text("We couldn't find any manga for “\(words)”.")
      } else if filtered {
        Text("No manga match these filters.")
      } else if let genre {
        Text("No manga in “\(genre)” yet.")
      } else {
        Text("This list is empty.")
      }
    } actions: {
      if filtered { Button("Clear filters") { model.set(model.options.unfiltered()) } }
      if genre != nil { Button("Show all") { model.genres[list.key] = nil } }
    }
  }
}

/// Holds the text apart: beside the grid, each key rebuilt it.
private struct SearchField: View {
  @Bindable var model: LibraryModel
  @FocusState private var focused: Bool

  var body: some View {
    HStack(spacing: 6) {
      Image(systemName: "magnifyingglass").foregroundStyle(.secondary).accessibilityHidden(true)
      TextField("Search manga", text: $model.search)
        .textFieldStyle(.plain)
        .focused($focused)
        .onExitCommandIfMac {
          model.search = ""
          focused = false
        }
      if !model.search.isEmpty {
        Button("Clear search", systemImage: "xmark.circle.fill") { model.search = "" }
          .labelStyle(.iconOnly)
          .buttonStyle(.plain)
          .foregroundStyle(.secondary)
      }
    }
    .padding(.horizontal, 10)
    .padding(.vertical, 6)
    .background(.quaternary, in: .rect(cornerRadius: 8))
    .onChange(of: model.searches) { focused = true }
  }
}

extension View {
  @ViewBuilder fileprivate func onExitCommandIfMac(_ action: @escaping () -> Void) -> some View {
    #if os(macOS)
      onExitCommand(perform: action)
    #else
      self
    #endif
  }
}
