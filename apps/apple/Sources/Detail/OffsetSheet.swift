import Shared
import SwiftUI

/// How many chapters a source counts before this season's: nothing changes until OK.
private struct OffsetSheet: View {
  let form: OffsetForm
  let save: (Int?) -> Void

  @State private var value: Int?
  @State private var custom: Bool

  init(form: OffsetForm, save: @escaping (Int?) -> Void) {
    self.form = form
    self.save = save
    _value = State(initialValue: Int(form.value))
    _custom = State(initialValue: form.own != nil)
  }

  var body: some View {
    let note = value.map { form.note(value: Int32($0), custom: custom) }
    let ready = value.map { form.isChanged(value: Int32($0), custom: custom) } ?? false
    NavigationStack {
      ScrollView {
        VStack(spacing: 16) {
          Text(form.source.name).font(.app(.subheadline)).foregroundStyle(.secondary)
          ChapterCount(value: typed, name: form.label, caption: form.label)
          if let note {
            Text(note).font(.app(.footnote)).foregroundStyle(.secondary)
              .frame(maxWidth: .infinity, alignment: .leading)
          }
          if custom {
            Button(app: form.automaticLabel) {
              value = Int(form.automatic)
              custom = false
            }
            .buttonStyle(.bordered)
          }
        }
        .padding(16)
      }
      .announcing(note.map { [$0] } ?? [])
      .confirming(form.title, ready: ready) { save(custom ? value : nil) }
    }
    #if os(macOS)
      .frame(width: 400, height: 340)
    #else
      .presentationDetents([.height(400), .large])
    #endif
  }

  private var typed: Binding<Int?> {
    Binding(
      get: { value },
      set: {
        value = $0
        if let next = $0 { custom = form.isCustom(value: Int32(next)) }
      })
  }
}

/// For the menu of a source, while its page numbers on.
struct OffsetButton: View {
  let row: SourceRow
  let model: SourcesModel

  var body: some View {
    if row.offsetEditable {
      Button("Chapter offset…", systemImage: "number") { model.editOffset(row.source.id) }
    }
  }
}

extension View {
  /// From the shell or from the sources' sheet: a view shows one sheet at a time.
  func offsetSheet(_ model: SourcesModel, when here: Bool) -> some View {
    sheet(isPresented: Binding(get: { here && model.offset != nil }, set: { if !$0 { model.offset = nil } })) {
      if let form = model.offset {
        OffsetSheet(form: form) {
          _ = model.sources.keepOffset(source: form.source.id, offset: $0.map { KotlinInt(value: Int32($0)) })
        }
      }
    }
  }
}
