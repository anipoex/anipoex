import Shared
import SwiftUI

struct FilterMenu: View {
  let model: LibraryModel
  let list: String

  private var options: ListOptions { model.options }
  private var active: Bool { options.filtered || model.genres[list] != nil }

  var body: some View {
    // Every answer can bring new genres.
    let _ = model.state.revision
    Menu {
      Picker("Genre", selection: Bindable(model).genres[list]) {
        Text("All genres").tag(String?.none)
        ForEach(model.library.genres(list: list), id: \.self) { Text($0).tag(String?.some($0)) }
      }
      .pickerStyle(.menu)
      tri("Started", options.started) { options.with(started: $0) }
      tri("Completed", options.completed) { options.with(completed: $0) }
      if active {
        Divider()
        Button("Clear filters") {
          model.genres[list] = nil
          model.set(options.unfiltered())
        }
      }
    } label: {
      HeaderIcon(active ? "Filter, on" : "Filter", "line.3.horizontal.decrease")
        .foregroundStyle(active ? AnyShapeStyle(.tint) : AnyShapeStyle(.primary))
    }
    .menuIndicator(.hidden)
    .fixedSize()
  }

  private func tri(_ title: String, _ value: Tri, _ next: @escaping (Tri) -> ListOptions) -> some View {
    Picker(title, selection: Binding(get: { value }, set: { model.set(next($0)) })) {
      ForEach([Tri.any, .include, .exclude], id: \.label) { Text($0.label).tag($0) }
    }
    .pickerStyle(.menu)
  }
}

struct SortMenu: View {
  let model: LibraryModel
  let width: CGFloat

  private var options: ListOptions { model.options }

  var body: some View {
    Menu {
      Picker("Sort", selection: sort) {
        ForEach([SortBy.title, .chapters, .updated, .added, .score], id: \.label) { Text($0.label).tag($0) }
      }
      .pickerStyle(.inline)
      Picker("Direction", selection: ascending) {
        Text("Ascending").tag(true)
        Text("Descending").tag(false)
      }
      .pickerStyle(.inline)
      Section("Display") {
        Picker("Columns", selection: change(\.density) { options.with(density: $0) }) {
          ForEach([Int32(-1), 0, 1], id: \.self) {
            Text("\(options.columns(width: Int32(width), density: $0))").tag($0)
          }
        }
        Picker("Title", selection: change(\.title) { options.with(title: $0) }) {
          Text("Below").tag(TitlePosition.below)
          Text("Split").tag(TitlePosition.split)
          Text("Over").tag(TitlePosition.over)
        }
      }
      .pickerStyle(.menu)
    } label: {
      HeaderIcon("Sort and display", "arrow.up.arrow.down")
    }
    .menuIndicator(.hidden)
    .fixedSize()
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

  private func change<Value>(
    _ value: KeyPath<ListOptions, Value>, _ next: @escaping (Value) -> ListOptions
  ) -> Binding<Value> {
    Binding(get: { options[keyPath: value] }, set: { model.set(next($0)) })
  }
}
