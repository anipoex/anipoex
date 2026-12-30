import Observation
import Shared
import SwiftUI

@MainActor @Observable
final class SourceSettingsModel {
  @ObservationIgnored let settings: SourceSettings
  private(set) var options: SourceOptions

  init(settings: SourceSettings) {
    self.settings = settings
    options = settings.state.value as! SourceOptions
    settings.watch { [weak self] in self?.options = $0 }
  }
}

/// How a manga gets its source by itself.
struct SourceSettingsSections: View {
  let model: SourceSettingsModel

  var body: some View {
    let options = model.options
    Section("Sources") {
      Toggle(isOn: Binding(get: { options.autoPick }, set: { model.settings.setAutoPick(on: $0) })) {
        Text("Auto-pick a source")
        // Already dimmed on iOS: `.secondary` would dim it twice.
        Text(options.autoPickNote).font(.app(.footnote)).foregroundStyle(Color.secondary)
      }
      MenuPicker(
        title: "Skip slow sources", note: options.slowSkipNote,
        value: SourceSettingsKt.slowSkipLabel(seconds: options.slowSkip),
        selection: Binding(get: { options.slowSkip }, set: { model.settings.setSlowSkip(seconds: $0) })
      ) {
        ForEach(SourceSettingsKt.slowSkips.map(\.int32Value), id: \.self) {
          Text(SourceSettingsKt.slowSkipLabel(seconds: $0)).tag($0)
        }
      }
    }
    Section {
      let languages = options.languages
      ForEach(Array(languages.enumerated()), id: \.element.code) { at, language in
        HStack {
          Text(language.name)
          Spacer()
          if languages.count > 1 {
            // The Mac's form has no drag to reorder.
            RowMenu(title: "Move \(language.name)") { moves(language, at: at, last: languages.count - 1) }
          }
        }
      }
      .onMove { from, to in
        guard let from = from.first else { return }
        // SwiftUI counts the moved row where it was.
        move(languages[from], to: to > from ? to - 1 : to)
      }
    } header: {
      Text("Languages")
    } footer: {
      Text(options.languagesNote).font(.app(.footnote)).foregroundStyle(Color.secondary)
    }
  }

  @ViewBuilder private func moves(_ language: Language, at: Int, last: Int) -> some View {
    Button("Move up", systemImage: "arrow.up") { move(language, to: at - 1) }.disabled(at == 0)
    Button("Move down", systemImage: "arrow.down") { move(language, to: at + 1) }.disabled(at == last)
    Button("Move to top", systemImage: "arrow.up.to.line") { move(language, to: 0) }.disabled(at == 0)
  }

  private func move(_ language: Language, to: Int) {
    withAnimation { model.settings.move(language: language.code, to: Int32(to)) }
  }
}
