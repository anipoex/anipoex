import Shared
import SwiftUI

/// Where the divider goes and, for a narrow library, what it shows: a row of pictures each.
struct LayoutMenu: View {
  let panes: Panes
  let model: LibraryModel
  let onChange: (Panes) -> Void

  private let presets: [(preset: PanePreset, name: String, symbol: String)] = [
    (.grid, "Grid Only", "square.grid.3x3"), (.inspector, "With Inspector", "sidebar.trailing"),
    (.twopanes, "Two Panes", "rectangle.split.2x1"), (.detail, "Full Detail", "doc.richtext"),
  ]

  var body: some View {
    Menu {
      Picker("Layout", selection: preset) {
        // A picker can't turn off one choice.
        ForEach(presets.filter { $0.preset != .detail || panes.manga != nil }, id: \.name) {
          Label($0.name, systemImage: $0.symbol).tag(PanePreset?.some($0.preset))
        }
      }
      if panes.libraryIsNarrow {
        Picker("Show As", selection: rows) {
          Label("Show as List", systemImage: "list.bullet").tag(true)
          Label("Show as Grid", systemImage: "square.grid.2x2").tag(false)
        }
      }
    } label: {
      let shown = presets.first { $0.preset == panes.preset }
      Label("Layout", systemImage: shown?.symbol ?? "rectangle.split.2x1")
    }
    .pickerStyle(.palette)
    .menuIndicator(.hidden)
    .help("Layout")
  }

  private var preset: Binding<PanePreset?> {
    Binding(get: { panes.preset }, set: { if let next = $0 { onChange(panes.preset(preset: next)) } })
  }

  private var rows: Binding<Bool> {
    Binding(get: { model.options.narrowAsRows }, set: { model.set(model.options.with(narrowAsRows: $0)) })
  }
}
