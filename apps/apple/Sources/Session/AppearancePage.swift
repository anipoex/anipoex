import Observation
import Shared
import SwiftUI

@MainActor @Observable
final class ThemeModel {
  @ObservationIgnored let saved: SavedTheme
  private(set) var theme: Theme { didSet { Accent.shared.palette = theme.palette } }

  init(saved: SavedTheme) {
    self.saved = saved
    theme = saved.state.value as! Theme
    Accent.shared.palette = theme.palette
    saved.watch { [weak self] in self?.theme = $0 }
  }
}

struct AppearancePage: View {
  let model: ThemeModel

  var body: some View {
    let theme = model.theme
    Form {
      Section {
        MenuPicker(
          title: "Theme", value: theme.mode.name,
          selection: Binding(get: { theme.mode }, set: { model.saved.set(mode: $0) })
        ) {
          ForEach(ThemeMode.entries, id: \.self) { Text($0.name).tag($0) }
        }
      }
      Section("Palette") {
        ScrollView(.horizontal, showsIndicators: false) {
          HStack(spacing: 12) {
            ForEach(Palette.entries, id: \.self) { palette in
              PaletteCard(palette: palette, picked: palette == theme.palette) { model.saved.set(palette: palette) }
            }
          }
          .padding(16)
        }
        .listRowInsets(EdgeInsets())
      }
    }
  }
}

private struct PaletteCard: View {
  let palette: Palette
  let picked: Bool
  let pick: @MainActor () -> Void

  var body: some View {
    Button(action: pick) {
      VStack(spacing: 7) {
        preview
        Text(palette.name).font(.app(.footnote, picked ? .semibold : .regular))
          .foregroundStyle(picked ? Color.primary : Color.secondary)
      }
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityElement(children: .ignore)
    .accessibilityLabel(palette.name)
    .accessibilityAddTraits(picked ? [.isButton, .isSelected] : .isButton)
    .accessibilityAction(.default, pick)
  }

  /// A manga's page in miniature.
  private var preview: some View {
    VStack(alignment: .leading, spacing: 7) {
      HStack(alignment: .bottom, spacing: 6) {
        Image(systemName: "book.closed.fill").font(.system(size: 14)).foregroundStyle(palette.color)
          .frame(width: 44, height: 66)
          .background(palette.color.opacity(0.2), in: .rect(cornerRadius: 6))
        VStack(alignment: .leading, spacing: 4) {
          bar(54, 0.85)
          bar(38, 0.65)
          bar(27, 0.45)
        }
      }
      HStack(spacing: 4) {
        ForEach([26, 32, 22], id: \.self) { Capsule().fill(.quaternary).frame(width: $0, height: 11) }
      }
      VStack(alignment: .leading, spacing: 5) {
        HStack {
          Capsule().fill(palette.color).frame(width: 34, height: 5)
          Spacer()
          bar(18, 0.45)
        }
        Capsule().fill(.quaternary).frame(height: 3).overlay(alignment: .leading) {
          Capsule().fill(palette.color).frame(width: 56)
        }
      }
      .padding(7)
      .background(.quaternary.opacity(0.5), in: .rect(cornerRadius: 8))
    }
    .padding(8)
    .frame(width: 120)
    .background(.background, in: .rect(cornerRadius: 16))
    .overlay {
      RoundedRectangle(cornerRadius: 16)
        .strokeBorder(picked ? AnyShapeStyle(palette.color) : AnyShapeStyle(.separator), lineWidth: picked ? 3 : 1)
    }
    .overlay(alignment: .topTrailing) {
      if picked {
        Image(systemName: "checkmark").font(.system(size: 11, weight: .bold)).foregroundStyle(palette.onColor)
          .frame(width: 22, height: 22)
          .background(palette.color, in: .circle)
          .padding(8)
      }
    }
  }

  private func bar(_ width: CGFloat, _ opacity: Double) -> some View {
    Capsule().fill(.primary.opacity(opacity)).frame(width: width, height: 5)
  }
}
