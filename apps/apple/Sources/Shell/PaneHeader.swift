import Shared
import SwiftUI

/// Side by side each pane needs its own header; alone, only one with a menu.
struct PaneHeader<Actions: View, Field: View, Content: View>: View {
  let title: String
  let panes: Panes
  var back: (() -> Void)?
  /// Turns the title into the menu of lists.
  var lists: LibraryModel?
  @ViewBuilder let actions: Actions
  @ViewBuilder let field: Field
  @ViewBuilder let content: Content

  var body: some View {
    if panes.fits || lists != nil {
      VStack(spacing: 0) {
        VStack(spacing: 4) {
          HStack(spacing: 4) {
            if let back { Button(action: back) { HeaderIcon("Back", "chevron.backward") } }
            if let lists { ListMenu(title: title, model: lists) } else { heading }
            Spacer()
            actions
          }
          .buttonStyle(.plain)
          .menuStyle(.button)
          .frame(height: 44)
          field
        }
        .padding(.horizontal, 16)
        .padding(.bottom, 8)
        .background(.bar)
        content.frame(maxHeight: .infinity)
      }
      #if os(iOS)
        .toolbar(.hidden, for: .navigationBar)
      #endif
    } else {
      VStack(spacing: 0) {
        field.padding(.horizontal, 16).padding(.bottom, 8)
        content.frame(maxHeight: .infinity)
      }
      .navigationTitle(title)
      .toolbar { ToolbarItemGroup { actions } }
    }
  }

  private var heading: some View {
    Text(title).font(.maple(.title2, .bold)).lineLimit(1).accessibilityAddTraits(.isHeader)
  }
}

private struct ListMenu: View {
  let title: String
  let model: LibraryModel

  var body: some View {
    Menu {
      Picker("List", selection: Bindable(model).list) {
        ForEach(model.state.lists, id: \.key) { Text("\($0.title) · \($0.count)").tag($0.key) }
      }
      .pickerStyle(.inline)
      .labelsHidden()
    } label: {
      HStack(spacing: 6) {
        Text(title).font(.maple(.title2, .bold)).lineLimit(1)
        Image(systemName: "chevron.down").font(.footnote.bold()).foregroundStyle(.secondary)
      }
      .frame(minHeight: 44)
      .contentShape(.rect)
    }
    .accessibilityLabel("\(title), change list")
    .accessibilityAddTraits(.isHeader)
  }
}

/// The whole square takes the click, not only the glyph.
struct HeaderIcon: View {
  #if os(macOS)
    private static let side: CGFloat = 28
  #else
    private static let side: CGFloat = 44
  #endif

  let title: String
  let image: String

  init(_ title: String, _ image: String) {
    self.title = title
    self.image = image
  }

  var body: some View {
    Label(title, systemImage: image)
      .labelStyle(.iconOnly)
      .frame(width: Self.side, height: Self.side)
      .contentShape(.rect)
      .help(title)
  }
}

/// Where the divider goes and, for a narrow library, what it shows.
struct LayoutMenu: View {
  let panes: Panes
  let model: LibraryModel
  let onChange: (Panes) -> Void

  private let presets: [(PanePreset, String)] = [
    (.grid, "Grid Only"), (.inspector, "With Inspector"), (.twopanes, "Two Panes"),
    (.detail, "Full Detail"),
  ]

  var body: some View {
    Menu {
      ForEach(presets, id: \.1) { preset, label in
        Toggle(
          label,
          isOn: Binding(
            get: { panes.preset == preset }, set: { _ in onChange(panes.preset(preset: preset)) })
        )
        .disabled(preset == .detail && panes.manga == nil)
      }
      if panes.libraryIsNarrow {
        Divider()
        let rows = model.options.narrowAsRows
        Button(rows ? "Show as Grid" : "Show as List") { model.set(model.options.with(narrowAsRows: !rows)) }
      }
    } label: {
      HeaderIcon("Layout", "sidebar.trailing")
    }
    .menuIndicator(.hidden)
    .fixedSize()
  }
}
