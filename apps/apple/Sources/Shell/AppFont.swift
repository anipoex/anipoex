import SwiftUI

/// Which font the whole app has, chosen only here.
private let family = "Maple Mono"

#if os(macOS)
  typealias NativeFont = NSFont
  private typealias NativeDescriptor = NSFontDescriptor
#else
  typealias NativeFont = UIFont
  private typealias NativeDescriptor = UIFontDescriptor
#endif

extension Font {
  /// Grows with the system's text size.
  static func app(_ style: TextStyle, _ weight: Weight = .regular) -> Font {
    #if os(macOS)
      let size = NSFont.preferredFont(forTextStyle: style.native).pointSize
    #else
      // The size at the default setting, which `relativeTo` then scales.
      let size = UIFont.preferredFont(
        forTextStyle: style.native, compatibleWith: UITraitCollection(preferredContentSizeCategory: .large)
      ).pointSize
    #endif
    return .custom(family, size: size, relativeTo: style).weight(weight)
  }

  /// Slanted here, as SwiftUI, unlike Compose, doesn't do it for a font with no italic.
  static func appItalic(_ style: TextStyle, bold: Bool) -> Font {
    var slant = CGAffineTransform(a: 1, b: 0, c: 0.2, d: 1, tx: 0, ty: 0)
    let upright = NativeFont.app(style.native, bold ? .bold : .regular) as CTFont
    return Font(CTFontCreateCopyWithAttributes(upright, 0, &slant, nil))
  }
}

extension NativeFont {
  static func app(_ style: TextStyle, _ weight: Weight = .regular) -> NativeFont {
    app(size: preferredFont(forTextStyle: style).pointSize, weight)
  }

  fileprivate static func app(size: CGFloat, _ weight: Weight) -> NativeFont {
    let descriptor = NativeDescriptor(fontAttributes: [
      .family: family, .traits: [NativeDescriptor.TraitKey.weight: weight],
    ])
    #if os(macOS)
      return NSFont(descriptor: descriptor, size: size) ?? .systemFont(ofSize: size, weight: weight)
    #else
      return UIFont(descriptor: descriptor, size: size)
    #endif
  }
}

extension Font.TextStyle {
  fileprivate var native: NativeFont.TextStyle {
    switch self {
    case .largeTitle: .largeTitle
    case .title: .title1
    case .title2: .title2
    case .title3: .title3
    case .headline: .headline
    case .subheadline: .subheadline
    case .callout: .callout
    case .footnote: .footnote
    case .caption: .caption1
    case .caption2: .caption2
    default: .body
    }
  }
}

extension Button where Label == Text {
  /// For a bar and, on the Mac, for a button with a shape: both set the
  /// system's font, and only the text's own stays.
  init(
    app title: String, role: ButtonRole? = nil, font: Font = .app(.body), action: @escaping @MainActor () -> Void
  ) {
    self.init(role: role, action: action) { Text(title).font(font) }
  }
}

/// A Mac's list sets the system's font on its rows, and ignores one put back
/// that equals its own, so it has none.
struct AppRows<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View { Group { content }.font(.app(.body)) }
}

#if os(iOS)
  /// For what UIKit draws, which doesn't read SwiftUI's font. Only what shows later takes it.
  @MainActor func dressSystemBars() {
    let bar = UINavigationBar.appearance()
    bar.titleTextAttributes = [.font: UIFont.app(.headline, .semibold)]
    bar.largeTitleTextAttributes = [.font: UIFont.app(.largeTitle, .bold)]
    let tabs = UITabBarAppearance()
    for layout in [tabs.stackedLayoutAppearance, tabs.inlineLayoutAppearance, tabs.compactInlineLayoutAppearance] {
      for state in [layout.normal, layout.selected] {
        state.titleTextAttributes = [.font: UIFont.app(size: 10, .medium)]
      }
    }
    UITabBar.appearance().standardAppearance = tabs
    UISegmentedControl.appearance().setTitleTextAttributes([.font: UIFont.app(.footnote, .medium)], for: .normal)
  }
#endif

extension View {
  /// `navigationTitle` in the app's font, which the Mac's bar has no way to take.
  /// Goes after the page's `.toolbar`, or its buttons stay beside the title.
  @ViewBuilder func pageTitle(_ title: String) -> some View {
    #if os(macOS)
      navigationTitle(title).toolbar(removing: .title).toolbar {
        if #available(macOS 26, *) {
          BarTitle(title: title).sharedBackgroundVisibility(.hidden)
          // The system's title was what kept the buttons at the other end.
          ToolbarSpacer(.flexible, placement: .navigation)
        } else {
          BarTitle(title: title)
          ToolbarItem(placement: .navigation) { Spacer() }
        }
      }
    #else
      navigationTitle(title)
    #endif
  }
}

#if os(macOS)
  private struct BarTitle: ToolbarContent {
    let title: String

    var body: some ToolbarContent {
      ToolbarItem(placement: .navigation) {
        Text(title).font(.app(.title3, .semibold)).lineLimit(1).padding(.horizontal, 8)
          .accessibilityAddTraits(.isHeader)
      }
    }
  }
#endif
