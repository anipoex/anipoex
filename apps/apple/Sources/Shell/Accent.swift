import Observation
import Shared
import SwiftUI

/// The chosen palette's color and what is drawn over it. Shared, as a view hosted in
/// AppKit gets no environment from the page around it.
@MainActor @Observable
final class Accent {
  static let shared = Accent()
  var palette = Palette.default_

  var color: Color { palette.color }
  var ink: Color { palette.onColor }

  private init() {}
}

extension Palette {
  /// The Expo app's primaries.
  var color: Color {
    switch self {
    case .ink: Color(light: 0x262626, dark: 0xF5F5F5)
    case .moon: Color(light: 0x5E6AD2, dark: 0x5E6AD2)
    case .grass: Color(light: 0x24B47E, dark: 0x3ECF8E)
    default: Color(light: 0x6F3FB3, dark: 0xB27CF0)
    }
  }

  /// White where it reads over the palette's color, and black where it doesn't.
  var onColor: Color {
    switch self {
    case .moon: Color.white
    case .grass: Color.black
    default: Color(light: 0xFFFFFF, dark: 0x000000)
    }
  }
}

#if os(macOS)
  private typealias NativeColor = NSColor
#else
  private typealias NativeColor = UIColor
#endif

extension Color {
  fileprivate init(light: Int, dark: Int) {
    func native(_ hex: Int) -> NativeColor {
      func part(_ shift: Int) -> CGFloat { CGFloat(hex >> shift & 0xFF) / 255 }
      return NativeColor(red: part(16), green: part(8), blue: part(0), alpha: 1)
    }
    #if os(macOS)
      self.init(
        nsColor: NSColor(name: nil) { native($0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? dark : light) })
    #else
      self.init(uiColor: UIColor { native($0.userInterfaceStyle == .dark ? dark : light) })
    #endif
  }
}

extension View {
  func accented() -> some View { modifier(Accented()) }

  /// For the label of what is filled with the accent.
  func onAccent() -> some View { modifier(OnAccent()) }
}

private struct Accented: ViewModifier {
  func body(content: Content) -> some View { content.tint(Accent.shared.color) }
}

/// Never an `if`: a new identity would close the file picker a button opened.
private struct OnAccent: ViewModifier {
  @Environment(\.isEnabled) private var enabled
  #if os(macOS)
    /// The Mac takes the fill's color away while its window is behind.
    @Environment(\.appearsActive) private var filled
  #else
    private let filled = true
  #endif

  func body(content: Content) -> some View {
    content.foregroundStyle(
      !enabled ? AnyShapeStyle(.secondary) : filled ? AnyShapeStyle(Accent.shared.ink) : AnyShapeStyle(.primary))
  }
}

/// Dresses the whole window, its alerts and sheets too.
struct Themed: ViewModifier {
  let theme: Theme

  func body(content: Content) -> some View {
    content.accented()
      .onAppear(perform: dress)
      .onChange(of: theme, dress)
  }

  private func dress() {
    #if os(macOS)
      NSApp.appearance =
        switch theme.mode {
        case .light: NSAppearance(named: .aqua)
        case .dark: NSAppearance(named: .darkAqua)
        default: nil
        }
    #else
      for scene in UIApplication.shared.connectedScenes {
        for window in (scene as? UIWindowScene)?.windows ?? [] {
          window.tintColor = UIColor(Accent.shared.color)
          window.overrideUserInterfaceStyle =
            switch theme.mode {
            case .light: .light
            case .dark: .dark
            default: .unspecified
            }
        }
      }
    #endif
  }
}
