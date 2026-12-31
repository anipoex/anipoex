import Shared
import SwiftUI

#if os(iOS)
  /// The lists, where there is no sidebar to show them.
  struct ListMenu: View {
    let model: LibraryModel

    var body: some View {
      Menu {
        ForEach(model.state.lists, id: \.key) { list in
          Toggle(isOn: Binding(get: { model.list == list.key }, set: { _ in model.list = list.key })) {
            Text(list.title)
            Text("\(list.count) manga")
            Image(systemName: list.symbol)
          }
        }
        if !model.state.lists.isEmpty { ManageListsButton(model: model) }
      } label: {
        Label("Change list", systemImage: "list.bullet")
      }
    }
  }
#endif

/// Last in a menu of lists.
struct ManageListsButton: View {
  let model: LibraryModel

  var body: some View {
    Section { Button("Manage lists…", systemImage: "pencil") { model.managing = true }.labelStyle(.titleAndIcon) }
  }
}

#if os(macOS)
  struct FilterMenu: View {
    let model: LibraryModel
    let list: String

    var body: some View {
      let active = model.filtered(list)
      Menu {
        Group {
          FilterChoices(model: model, list: list)
          if active {
            Divider()
            ClearFilters(model: model, list: list)
          }
        }
        .labelStyle(.titleAndIcon)
      } label: {
        Label(
          active ? "Filter, on" : "Filter",
          systemImage: active ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease")
      }
      .menuIndicator(.hidden)
      .help("Filter")
    }
  }

  struct SortMenu: View {
    let model: LibraryModel

    var body: some View {
      Menu {
        Group {
          SortChoices(model: model)
          Section("Display") { DisplayChoices(model: model) }
        }
        .labelStyle(.titleAndIcon)
      } label: {
        Label("Sort and display", systemImage: "arrow.up.arrow.down")
      }
      .menuIndicator(.hidden)
      .help("Sort and display")
    }
  }
#else
  /// Opens the sheet, as a second tap on the tab does.
  struct OptionsButton: View {
    let model: LibraryModel
    let list: String

    var body: some View {
      let active = model.filtered(list)
      Button(
        active ? "List options, filtered" : "List options",
        systemImage: active ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease"
      ) {
        model.choosing = true
      }
    }
  }

  struct ListOptionsSheet: View {
    let model: LibraryModel
    @Environment(\.dismiss) private var dismiss

    var body: some View {
      NavigationStack {
        Form {
          Section("Filter") {
            FilterChoices(model: model, list: model.list)
            if model.filtered(model.list) { ClearFilters(model: model, list: model.list) }
          }
          Section("Display") { DisplayChoices(model: model) }
          SortChoices(model: model)
        }
        .sheetTitle("Options")
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button(app: "Close") { dismiss() } } }
      }
      .presentationDetents([.medium, .large])
    }
  }
#endif

private struct FilterChoices: View {
  let model: LibraryModel
  let list: String

  private var options: ListOptions { model.options }

  var body: some View {
    // Every answer can bring new genres.
    let _ = model.state.revision
    MenuPicker(
      title: "Genre", symbol: "tag", value: model.genres[list] ?? "All genres", selection: Bindable(model).genres[list]
    ) {
      Text("All genres").tag(String?.none)
      ForEach(model.library.genres(list: list), id: \.self) { Text($0).tag(String?.some($0)) }
    }
    tri("Unread", "sparkles", options.unread) { options.with(unread: $0) }
    tri("Started", "book", options.started) { options.with(started: $0) }
    tri("Downloaded", "arrow.down.circle", options.downloaded) { options.with(downloaded: $0) }
    tri("Completed", "flag.checkered", options.completed) { options.with(completed: $0) }
  }

  private func tri(_ title: String, _ symbol: String, _ value: Tri, _ next: @escaping (Tri) -> ListOptions) -> some View {
    MenuPicker(
      title: title, symbol: symbol, value: value.label,
      selection: Binding(get: { value }, set: { model.set(next($0)) })
    ) {
      ForEach([(Tri.any, "circle"), (.include, "checkmark.circle"), (.exclude, "minus.circle")], id: \.1) {
        Label($0.label, systemImage: $1).tag($0)
      }
    }
  }
}

/// On iOS the system's own draws its value in the system's font.
struct MenuPicker<Value: Hashable, Choices: View>: View {
  let title: String
  var symbol: String?
  var note: String?
  let value: String
  let selection: Binding<Value>
  @ViewBuilder let choices: Choices

  var body: some View {
    #if os(macOS)
      Picker(selection: selection) {
        choices
      } label: {
        if let symbol { Label(title, systemImage: symbol) } else { Text(title) }
        if let note { Text(note).font(.app(.footnote)) }
      }
      .pickerStyle(.menu)
    #else
      Menu {
        Picker(title, selection: selection) { choices }.pickerStyle(.inline).labelsHidden()
      } label: {
        LabeledContent {
          HStack(spacing: 6) {
            Text(value)
            Image(systemName: "chevron.up.chevron.down").imageScale(.small).accessibilityHidden(true)
          }
          .foregroundStyle(.tint)
        } label: {
          if let symbol {
            Label {
              Text(title).foregroundStyle(Color.primary)
            } icon: {
              Image(systemName: symbol)
            }
          } else {
            Text(title).foregroundStyle(Color.primary)
          }
          if let note { Text(note).font(.app(.footnote)).foregroundStyle(Color.secondary) }
        }
        .multilineTextAlignment(.leading)
        .contentShape(.rect)
      }
    #endif
  }
}

private struct ClearFilters: View {
  let model: LibraryModel
  let list: String

  var body: some View {
    Button("Clear filters", systemImage: "xmark") {
      model.genres[list] = nil
      model.set(model.options.unfiltered())
    }
  }
}

private struct SortChoices: View {
  let model: LibraryModel

  private var options: ListOptions { model.options }

  var body: some View {
    Picker("Sort", selection: sort) {
      ForEach([SortBy.title, .unread, .chapters, .updated, .added, .score], id: \.label) {
        Label($0.label, systemImage: $0.symbol).tag($0)
      }
    }
    .pickerStyle(.inline)
    Picker("Direction", selection: ascending) {
      Label("Ascending", systemImage: "arrow.up").tag(true)
      Label("Descending", systemImage: "arrow.down").tag(false)
    }
    .pickerStyle(.inline)
  }

  private var sort: Binding<SortBy> {
    Binding(get: { options.sort }, set: { if $0 != options.sort { model.set(options.sortedBy(by: $0)) } })
  }

  /// Asking for the order in use again turns it around.
  private var ascending: Binding<Bool> {
    Binding(
      get: { options.ascending },
      set: { if $0 != options.ascending { model.set(options.sortedBy(by: options.sort)) } })
  }
}

private struct DisplayChoices: View {
  let model: LibraryModel

  private var options: ListOptions { model.options }

  var body: some View {
    MenuPicker(
      title: "Columns", symbol: "square.grid.3x3", value: columns(options.density),
      selection: change(\.density) { options.with(density: $0) }
    ) {
      ForEach([Int32(-1), 0, 1], id: \.self) { Text(columns($0)).tag($0) }
    }
    MenuPicker(
      title: "Title", symbol: "textformat", value: titles.first { $0.0 == options.title }?.1 ?? "",
      selection: change(\.title) { options.with(title: $0) }
    ) {
      ForEach(titles, id: \.0) { Label($1, systemImage: $2).tag($0) }
    }
  }

  private let titles: [(TitlePosition, String, String)] = [
    (.below, "Below", "text.below.photo"), (.split, "Split", "square.split.1x2"), (.over, "Over", "photo"),
  ]

  private func columns(_ density: Int32) -> String {
    "\(options.columns(width: Int32(model.width), density: density))"
  }

  private func change<Value>(
    _ value: KeyPath<ListOptions, Value>, _ next: @escaping (Value) -> ListOptions
  ) -> Binding<Value> {
    Binding(get: { options[keyPath: value] }, set: { model.set(next($0)) })
  }
}

extension LibraryModel {
  fileprivate func filtered(_ list: String) -> Bool { options.filtered || genres[list] != nil }
}

extension SortBy {
  fileprivate var symbol: String {
    switch self {
    case .title: "textformat.abc"
    case .unread: "sparkles"
    case .chapters: "book"
    case .updated: "clock"
    case .added: "calendar.badge.plus"
    default: "star"
    }
  }
}
