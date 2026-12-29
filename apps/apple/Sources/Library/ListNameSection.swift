import Shared
import SwiftUI

/// Names a new list, or `renaming`, as a section of a form.
struct ListNameSection: View {
  let library: any Library
  let names: [String]
  var renaming: String?
  /// With the name once saved, or nil when it was left as it was.
  let onDone: (String?) -> Void
  @State private var name = ""
  @State private var problem: String?
  @State private var busy = false
  @FocusState private var focused: Bool

  var body: some View {
    Section {
      HStack {
        TextField(renaming == nil ? "New list" : "New name", text: $name)
          .focused($focused)
          .onSubmit(save)
          .onChange(of: name) { problem = nil }
          .disabled(busy)
        if busy {
          ProgressView().controlSize(.small)
        } else {
          if renaming != nil { action("Cancel rename", "xmark.circle.fill") { onDone(nil) }.tint(.secondary) }
          action(
            renaming == nil ? "Create list" : "Save name",
            renaming == nil ? "plus.circle.fill" : "checkmark.circle.fill",
            save
          )
          .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
        }
      }
    } header: {
      if let renaming { Text("Rename “\(renaming)”") }
    } footer: {
      if let problem { Text(problem).font(.app(.footnote)).foregroundStyle(.red) }
    }
    // Not `onAppear`, too early for the Mac to focus the field.
    .task {
      guard let renaming else { return }
      name = renaming
      focused = true
    }
  }

  private func action(_ title: String, _ symbol: String, _ run: @escaping () -> Void) -> some View {
    Button(action: run) {
      Label(title, systemImage: symbol).labelStyle(.iconOnly)
        #if os(iOS)
          .frame(width: 44, height: 44, alignment: .trailing)
          .contentShape(.rect)
        #endif
    }
    .buttonStyle(.borderless)
  }

  private func save() {
    if let error = ShelvesKt.listNameError(name: name, names: names.filter { $0 != renaming }) { return say(error) }
    busy = true
    let done = { (error: String?) in
      busy = false
      if let error { return say(error) }
      onDone(name.trimmingCharacters(in: .whitespaces))
      name = ""
    }
    if let renaming {
      WatchKt.renameList(library, from: renaming, to: name, onDone: done)
    } else {
      WatchKt.createList(library, name: name, onDone: done)
    }
  }

  private func say(_ error: String) {
    problem = error
    AccessibilityNotification.Announcement(error).post()
  }
}
