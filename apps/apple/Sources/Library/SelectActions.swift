import Shared
import SwiftUI

/// What the cards and the rows of a list do.
@MainActor struct CardActions {
  let model: LibraryModel
  let shown: [MangaItem]
  let onOpen: (Int32, _ full: Bool) -> Void
  let selection: Selection
  /// Read once, as each read from Kotlin copies them all. Nil while nothing is being selected.
  let picked: Set<Int32>?

  init(model: LibraryModel, shown: [MangaItem], onOpen: @escaping (Int32, _ full: Bool) -> Void) {
    self.model = model
    self.shown = shown
    self.onOpen = onOpen
    selection = model.selection
    picked = selection.active ? Set(selection.picked.map(\.int32Value)) : nil
  }

  func tap(_ manga: Int32, full: Bool = false) {
    if selection.active { toggle(manga) } else { onOpen(manga, full) }
  }

  func toggle(_ manga: Int32) {
    model.selection =
      selection.active ? selection.toggled(manga: manga) : selection.started(manga: KotlinInt(int: manga))
  }

  func range(to manga: Int32) { model.selection = selection.through(shown: shown.ids, manga: manga) }

  func pick(_ manga: Set<Int32>) {
    model.selection = Selection(active: true, picked: Set(manga.map { KotlinInt(int: $0) }), last: nil)
  }

  func all() { model.selection = (selection.active ? selection : selection.started(manga: nil)).all(shown: shown.ids) }
}

extension [MangaItem] {
  fileprivate var ids: [KotlinInt] { map { KotlinInt(int: $0.id) } }
}

extension Selection {
  static var none: Selection { Selection(active: false, picked: [], last: nil) }

  var title: String { picked.isEmpty ? "Select manga" : "\(picked.count) selected" }
}

/// Opened by a long press or a right click.
struct CardMenu: View {
  let manga: MangaItem
  let actions: CardActions

  @Environment(\.openURL) private var openURL

  var body: some View {
    let url = URL(string: MangaItemKt.mangaUrl(manga: manga.id))!
    if !actions.selection.active {
      Group {
        Section { Button("Select", systemImage: "checkmark.circle") { actions.toggle(manga.id) } }
        Section {
          ShareLink(item: url)
          Button("Open on AniList", systemImage: "arrow.up.right") { openURL(url) }
        }
      }
      .labelStyle(.titleAndIcon)
    }
  }
}

/// The bars' buttons while selecting.
struct SelectToolbar: ToolbarContent {
  let model: LibraryModel
  let shown: [MangaItem]

  #if os(iOS)
    private let place = ToolbarItemPlacement.bottomBar
  #else
    private let place = ToolbarItemPlacement.automatic
  #endif

  var body: some ToolbarContent {
    // The revision, so that a change to them shows in the menus.
    let _ = model.state.revision
    let picked = model.library.picked(manga: model.selection.picked)
    ToolbarItemGroup(placement: place) {
      StatusMenu(model: model, picked: picked)
      #if os(iOS)
        Spacer()
      #endif
      ListsMenu(model: model, picked: picked)
      #if os(iOS)
        Spacer()
      #endif
      RemoveButton(model: model, count: picked.count)
    }
    ToolbarItem {
      Menu("Select more", systemImage: "checklist") {
        Group {
          Button("Select All", systemImage: "checkmark.circle.badge.plus") {
            model.selection = model.selection.all(shown: shown.ids)
          }
          Button("Deselect All", systemImage: "circle.badge.minus") {
            model.selection = Selection.none.started(manga: nil)
          }
          Button("Invert Selection", systemImage: "circle.dotted.and.circle") {
            model.selection = model.selection.inverted(shown: shown.ids)
          }
        }
        .labelStyle(.titleAndIcon)
      }
      .menuIndicator(.hidden)
      .help("Select more")
    }
    ToolbarItem {
      Button("Done") { model.selection = .none }
        #if os(iOS)
          .keyboardShortcut(.cancelAction)
        #endif
    }
  }
}

private struct StatusMenu: View {
  let model: LibraryModel
  let picked: Picked

  var body: some View {
    Menu("Status", systemImage: "book") {
      ForEach(ListStatus.entries, id: \.key) { status in
        Toggle(
          status.label, systemImage: status.symbol,
          isOn: Binding(
            get: { status == picked.status },
            set: { _ in
              model.library.setStatus(manga: model.selection.picked, status: status, today: DayKt.today())
            }))
      }
      .labelStyle(.titleAndIcon)
    }
    .menuIndicator(.hidden)
    .disabled(picked.count == 0)
    .help("Status")
  }
}

private struct ListsMenu: View {
  let model: LibraryModel
  let picked: Picked

  var body: some View {
    Menu("Custom lists", systemImage: "list.bullet") {
      ForEach(picked.lists, id: \.name) { list in
        // Two that differ are how the system draws a dash.
        Toggle(list.name, sources: list.held == .some ? [holds(list), .constant(false)] : [holds(list)], isOn: \.self)
      }
      ManageListsButton(model: model)
    }
    .menuIndicator(.hidden)
    .disabled(picked.count == 0)
    .help("Custom lists")
  }

  private func holds(_ list: PickedList) -> Binding<Bool> {
    Binding(
      get: { list.held != .none },
      set: { model.library.setList(manga: model.selection.picked, list: list.name, holds: $0) })
  }
}

private struct RemoveButton: View {
  let model: LibraryModel
  let count: Int32
  @State private var asking: Confirm?

  var body: some View {
    Button("Remove from list", systemImage: "trash") { asking = SelectionKt.leavingLibrary(count: count) }
      .disabled(count == 0)
      .help("Remove from list")
      .ask($asking) { model.library.remove(manga_: model.selection.picked) }
  }
}
