import Shared
import SwiftUI

/// What the cards and the rows of a list do.
@MainActor struct CardActions {
  let model: LibraryModel
  let shown: [MangaItem]
  let onOpen: (Int32, _ full: Bool) -> Void
  /// Found in AniList's catalog, where nothing is selected nor scanned.
  let catalog: Bool
  let selection: Selection
  /// Read once, as each read from Kotlin copies them all. Nil while nothing is being selected.
  let picked: Set<Int32>?

  init(model: LibraryModel, shown: [MangaItem], onOpen: @escaping (Int32, _ full: Bool) -> Void) {
    self.model = model
    self.shown = shown
    self.onOpen = onOpen
    catalog = false
    selection = model.selection
    picked = selection.active ? Set(selection.picked.map(\.int32Value)) : nil
  }

  init(model: LibraryModel, onOpenFound: @escaping (Int32) -> Void) {
    self.model = model
    shown = []
    onOpen = { manga, _ in onOpenFound(manga) }
    catalog = true
    selection = .none
    picked = nil
  }

  func tap(_ manga: Int32, full: Bool = false) {
    if selection.active { toggle(manga) } else { onOpen(manga, full) }
  }

  func toggle(_ manga: Int32) {
    if catalog { return onOpen(manga, false) }
    model.selection =
      selection.active ? selection.toggled(manga: manga) : selection.started(manga: KotlinInt(int: manga))
  }

  func range(to manga: Int32) {
    if catalog { return onOpen(manga, false) }
    model.selection = selection.through(shown: shown.ids, manga: manga)
  }

  func pick(_ manga: Set<Int32>) {
    model.selection = Selection(active: true, picked: Set(manga.map { KotlinInt(int: $0) }), last: nil)
  }

  func all() {
    if catalog { return }
    model.selection = (selection.active ? selection : selection.started(manga: nil)).all(shown: shown.ids)
  }
}

extension [MangaItem] {
  fileprivate var ids: [KotlinInt] { map { KotlinInt(int: $0.id) } }
}

extension Selection {
  static var none: Selection { Selection(active: false, picked: [], last: nil) }

  var title: String { picked.isEmpty ? "Select manga" : "\(picked.count) selected" }
}

extension View {
  /// What an iPhone lifts while its menu is open.
  @ViewBuilder func menuShape(radius: CGFloat) -> some View {
    #if os(iOS)
      contentShape(.contextMenuPreview, .rect(cornerRadius: radius))
    #else
      self
    #endif
  }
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
        if actions.catalog {
          if actions.model.lacks(manga) {
            Button("Add to Planning", systemImage: "plus") { actions.model.plan(manga.id) }
          }
        } else {
          Section { Button("Select", systemImage: "checkmark.circle") { actions.toggle(manga.id) } }
          Section(manga.title) { ScanButtons { actions.model.scan.scan(manga: manga.id, everything: $0) } }
            .disabled(manga.scanning)
          Section("Download") {
            BatchDownloads(
              manga: [KotlinInt(int: manga.id)], stored: manga.downloaded > 0, downloads: actions.model.downloads)
          }
        }
        Section {
          ShareLink(item: url)
          Button("Open on AniList", systemImage: "arrow.up.right") { openURL(url) }
        }
      }
      .labelStyle(.titleAndIcon)
    }
  }
}

#if os(iOS)
  /// As in Photos: the bar takes the tabs' place, with the count between what picks and what acts.
  struct SelectToolbar: ToolbarContent {
    let model: LibraryModel
    let shown: [MangaItem]

    var body: some ToolbarContent {
      ToolbarItem(placement: .bottomBar) { SelectMenu(title: "Selection", model: model, shown: shown) }
      ToolbarItem(placement: .bottomBar) { Spacer() }
      if #available(iOS 26, *) {
        count.sharedBackgroundVisibility(.hidden)
      } else {
        count
      }
      ToolbarItem(placement: .bottomBar) { Spacer() }
      ToolbarItem(placement: .bottomBar) { ActionsMenu(model: model) }
    }

    private var count: some ToolbarContent {
      ToolbarItem(placement: .bottomBar) {
        Text("\(model.selection.picked.count) Selected").font(.app(.body, .semibold)).fixedSize()
      }
    }
  }

  private struct ActionsMenu: View {
    let model: LibraryModel
    @State private var asking: Confirm?

    var body: some View {
      // The revision, so that a change to them shows in the menus.
      let _ = model.state.revision
      let picked = model.library.picked(manga: model.selection.picked)
      Menu("Actions", systemImage: "ellipsis.circle") {
        Group {
          StatusMenu(model: model, picked: picked)
          ListsMenu(model: model, picked: picked)
          Section { ScanButtons { model.scan.start(everything: $0, manga: model.selection.picked) } }
            .disabled(picked.count == 0)
          Menu("Downloads", systemImage: "arrow.down.circle") {
            BatchDownloads(manga: model.selection.picked, stored: true, downloads: model.downloads)
          }
          .disabled(picked.count == 0)
          Section {
            Button("Remove from list", systemImage: "trash", role: .destructive) {
              asking = SelectionKt.leavingLibrary(count: picked.count, note: nil)
            }
            .disabled(picked.count == 0)
          }
        }
        .labelStyle(.titleAndIcon)
      }
      // Not in the menu, which is gone by then.
      .ask($asking) { model.library.remove(manga_: model.selection.picked) }
    }
  }
#else
  /// The window's buttons while selecting.
  struct SelectToolbar: ToolbarContent {
    let model: LibraryModel
    let shown: [MangaItem]

    var body: some ToolbarContent {
      // The revision, so that a change to them shows in the menus.
      let _ = model.state.revision
      let picked = model.library.picked(manga: model.selection.picked)
      ToolbarItemGroup {
        StatusMenu(model: model, picked: picked)
        ListsMenu(model: model, picked: picked)
        Menu("Scan", systemImage: "sparkle.magnifyingglass") {
          ScanButtons { model.scan.start(everything: $0, manga: model.selection.picked) }.labelStyle(.titleAndIcon)
        }
        .menuIndicator(.hidden)
        .disabled(picked.count == 0)
        .help("Scan")
        Menu("Downloads", systemImage: "arrow.down.circle") {
          BatchDownloads(manga: model.selection.picked, stored: true, downloads: model.downloads)
            .labelStyle(.titleAndIcon)
        }
        .menuIndicator(.hidden)
        .disabled(picked.count == 0)
        .help("Downloads")
        RemoveButton(model: model, count: picked.count)
      }
      ToolbarItem { SelectMenu(title: "Select more", model: model, shown: shown) }
      ToolbarItem { Button(app: "Done") { model.selection = .none } }
    }
  }
#endif

private struct SelectMenu: View {
  let title: String
  let model: LibraryModel
  let shown: [MangaItem]

  var body: some View {
    Menu(title, systemImage: "checklist") {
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
    .help(title)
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
      .disabled(picked.count == 0)
      ManageListsButton(model: model)
    }
    .menuIndicator(.hidden)
    .help("Custom lists")
  }

  private func holds(_ list: PickedList) -> Binding<Bool> {
    Binding(
      get: { list.held != .none },
      set: { model.library.setList(manga: model.selection.picked, list: list.name, holds: $0) })
  }
}

#if os(macOS)
  private struct RemoveButton: View {
    let model: LibraryModel
    let count: Int32
    @State private var asking: Confirm?

    var body: some View {
      Button("Remove from list", systemImage: "trash") { asking = SelectionKt.leavingLibrary(count: count, note: nil) }
        .disabled(count == 0)
        .help("Remove from list")
        .ask($asking) { model.library.remove(manga_: model.selection.picked) }
    }
  }
#endif
