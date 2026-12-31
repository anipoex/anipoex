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
            MoveMenu(name: language.name, at: at, last: languages.count - 1) { move(language, to: $0) }
          }
        }
      }
      .onMoveOne { from, to in move(languages[from], to: to) }
    } header: {
      Text("Languages")
    } footer: {
      Text(options.languagesNote).font(.app(.footnote)).foregroundStyle(Color.secondary)
    }
  }

  private func move(_ language: Language, to: Int) {
    withAnimation { model.settings.move(language: language.code, to: Int32(to)) }
  }
}
