import Shared
import SwiftUI

struct LibraryPane: View {
  let panes: Panes
  let onChange: (Panes) -> Void

  private var rows: Bool { panes.fits && panes.libraryIsNarrow }
  private var columns: [GridItem] {
    rows ? [GridItem()] : [GridItem(.adaptive(minimum: panes.compact ? 80 : 120), spacing: 12)]
  }

  var body: some View {
    PaneHeader(title: "Reading", panes: panes) {
      if panes.fits { PresetMenu(panes: panes, onChange: onChange) }
    } content: {
      LazyVGrid(columns: columns, spacing: 12) {
        ForEach(0..<60) { manga in
          let marked = panes.fits && panes.x < panes.width && panes.manga?.intValue == manga
          Button {
            onChange(panes.opened(manga: Int32(manga)))
          } label: {
            RoundedRectangle(cornerRadius: 12)
              .fill(marked ? AnyShapeStyle(.tint) : AnyShapeStyle(.quaternary))
              .frame(height: rows ? 64 : panes.compact ? 118 : 180)
              .overlay(alignment: .bottomLeading) {
                Text("Manga \(manga)")
                  .foregroundStyle(marked ? AnyShapeStyle(.white) : AnyShapeStyle(.primary))
                  .padding(10)
              }
          }
          .buttonStyle(.plain)
          .accessibilityAddTraits(marked ? .isSelected : [])
        }
      }
      .padding(.horizontal, 16)
    }
  }
}

struct DetailPane: View {
  let panes: Panes
  let onChange: (Panes) -> Void

  var body: some View {
    if let manga = panes.manga {
      PaneHeader(
        title: "Manga \(manga)", panes: panes, back: panes.x == 0 ? { onChange(panes.back()) } : nil
      ) {
        if panes.fits && panes.x > 0 {
          Button { onChange(panes.preset(preset: .detail)) } label: {
            HeaderIcon("Full detail", "arrow.up.left.and.arrow.down.right")
          }
          Button { onChange(panes.preset(preset: .grid)) } label: {
            HeaderIcon("Close detail", "xmark")
          }
        }
      } content: {
        HStack(spacing: 16) {
          block("Cover, progress and synopsis")
          if panes.detailIsWide { block("Chapters") }
        }
        .padding(.horizontal, 16)
      }
    } else {
      ContentUnavailableView("Choose a manga", systemImage: "book")
    }
  }

  private func block(_ text: String) -> some View {
    RoundedRectangle(cornerRadius: 20).fill(.quaternary).frame(height: 320).overlay { Text(text) }
  }
}

private struct PresetMenu: View {
  let panes: Panes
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
    } label: {
      HeaderIcon("Layout", "sidebar.trailing")
    }
    .menuIndicator(.hidden)
    .fixedSize()
  }
}

/// Side by side each pane needs its own header; alone, the system's title does.
private struct PaneHeader<Actions: View, Content: View>: View {
  let title: String
  let panes: Panes
  var back: (() -> Void)?
  @ViewBuilder let actions: Actions
  @ViewBuilder let content: Content

  var body: some View {
    if panes.fits {
      ScrollView { content }.safeAreaInset(edge: .top) {
        HStack(spacing: 4) {
          if let back { Button(action: back) { HeaderIcon("Back", "chevron.backward") } }
          Text(title).font(.title2.bold()).lineLimit(1).accessibilityAddTraits(.isHeader)
          Spacer()
          actions
        }
        .buttonStyle(.plain)
        .menuStyle(.button)
        .padding(.horizontal, 16)
        .frame(height: 52)
        .background(.bar)
      }
    } else {
      ScrollView { content }.navigationTitle(title)
    }
  }
}

/// The whole square takes the click, not only the glyph.
private struct HeaderIcon: View {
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
