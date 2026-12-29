import Shared
import SwiftUI

/// The custom lists: make, rename and delete them.
struct ManageListsSheet: View {
  @Bindable var model: LibraryModel

  @State private var renaming: String?
  @State private var asking: MangaList?
  @State private var deleting: String?
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let lists = model.state.lists.filter(\.custom)
    NavigationStack {
      Form {
        ListNameSection(library: model.library, names: lists.map(\.title), renaming: renaming) { _ in renaming = nil }
          .id(renaming)
        Section {
          if lists.isEmpty { Text("No custom lists yet").foregroundStyle(.secondary) }
          ForEach(lists, id: \.key) { row($0).disabled(renaming != nil || deleting != nil) }
        } footer: {
          Text("Custom lists group manga already on your list. Deleting one keeps its manga under their status.")
            .font(.app(.footnote))
            .foregroundStyle(Color.secondary)
        }
      }
      .formStyle(.grouped)
      .sheetTitle("Custom lists")
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button(app: "Close") { dismiss() } } }
      .ask(
        Binding(get: { asking.map(ShelvesKt.leavingList(list:)) }, set: { if $0 == nil { asking = nil } }),
        onConfirm: delete)
    }
    .tell($model.problem, when: model.managing)
    #if os(macOS)
      .frame(width: 440, height: 460)
    #endif
  }

  private func row(_ list: MangaList) -> some View {
    LabeledContent {
      if deleting == list.title {
        ProgressView().controlSize(.small)
      } else {
        #if os(macOS)
          Menu("Actions for \(list.title)", systemImage: "ellipsis") { actions(list) }
            .labelStyle(.iconOnly).menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
        #endif
      }
    } label: {
      Text(list.title)
      Text("\(list.count) manga").font(.app(.subheadline))
    }
    #if os(iOS)
      .accessibilityElement(children: .combine)
    #endif
    .contentShape(.rect)
    .contextMenu { actions(list) }
    .swipeActions(allowsFullSwipe: false) {
      // Not `.destructive`, which takes the row away before asking.
      Button("Delete", systemImage: "trash") { asking = list }.tint(.red)
      Button("Rename", systemImage: "pencil") { renaming = list.title }.tint(.orange)
    }
  }

  private func actions(_ list: MangaList) -> some View {
    Group {
      Button("Rename", systemImage: "pencil") { renaming = list.title }
      Button("Delete", systemImage: "trash", role: .destructive) { asking = list }
    }
    .labelStyle(.titleAndIcon)
  }

  private func delete() {
    guard let list = asking?.title else { return }
    deleting = list
    WatchKt.deleteList(model.library, name: list) { error in
      deleting = nil
      // Said by the shell when this sheet is closed by then.
      if let error { model.problem = error }
    }
  }
}
