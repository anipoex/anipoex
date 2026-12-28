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

  #if os(macOS)
    @State private var shown = false
  #endif

  var body: some View {
    #if os(macOS)
      // A menu sets its pictures off centre, past the room for a checkmark.
      Button { shown = true } label: { label }
        .help("Layout")
        .popover(isPresented: $shown) {
          VStack(spacing: 8) { choices }.pickerStyle(.segmented).labelsHidden().labelStyle(.iconOnly).padding(12)
        }
    #else
      Menu { choices } label: { label }
        .pickerStyle(.palette)
        .menuIndicator(.hidden)
    #endif
  }

  private var label: some View {
    let shown = presets.first { $0.preset == panes.preset }
    return Label("Layout", systemImage: shown?.symbol ?? "rectangle.split.2x1")
  }

  @ViewBuilder private var choices: some View {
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
  }

  private var preset: Binding<PanePreset?> {
    Binding(get: { panes.preset }, set: { if let next = $0 { onChange(panes.preset(preset: next)) } })
  }

  private var rows: Binding<Bool> {
    Binding(get: { model.options.narrowAsRows }, set: { model.set(model.options.with(narrowAsRows: $0)) })
  }
}
