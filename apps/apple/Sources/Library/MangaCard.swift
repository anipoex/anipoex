import Shared
import SwiftUI

struct MangaCard: View {
  let manga: MangaItem
  let title: TitlePosition
  let width: CGFloat
  let marked: Bool

  var body: some View {
    VStack(spacing: 6) {
      Cover(url: manga.cover, color: manga.color, height: width * 1.5)
        .frame(width: width, height: width * 1.5)
        .overlay(alignment: .topLeading) { StatusMark(publication: manga.publication).padding(6) }
        .overlay(alignment: .bottom) {
          if title == .split { progress.padding(6) } else if title == .over { over }
        }
        .clipShape(.rect(cornerRadius: 12))
        .overlay {
          if marked { RoundedRectangle(cornerRadius: 12).strokeBorder(.tint, lineWidth: 3) }
        }
      if title != .over {
        Text(manga.title)
          .font(.maple(.callout, .semibold))
          .lineLimit(2, reservesSpace: true)
          .frame(maxWidth: .infinity, alignment: .leading)
        if title == .below { progress }
        if let fraction = manga.fraction {
          // The system's bar is a whole AppKit view, too slow for one per card.
          Capsule().fill(.quaternary).frame(height: 4).overlay(alignment: .leading) {
            Capsule().fill(.tint).frame(width: width * fraction.doubleValue)
          }
        }
      }
    }
    .contentShape(.rect)
    .accessibilityElement()
    .accessibilityLabel(manga.spoken)
  }

  private var progress: some View {
    Text(manga.progress)
      .font(.maple(.caption, .medium))
      .lineLimit(1)
      .padding(.horizontal, 7)
      .padding(.vertical, 2)
      .background(.background.opacity(0.9), in: .capsule)
  }

  private var over: some View {
    VStack(spacing: 4) {
      progress
      Text(manga.title)
        .font(.maple(.callout, .semibold))
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.7), radius: 1.5, y: 1)
        .lineLimit(2)
        .multilineTextAlignment(.center)
    }
    .frame(maxWidth: .infinity)
    .padding(EdgeInsets(top: 48, leading: 8, bottom: 8, trailing: 8))
    .background(LinearGradient(colors: [.clear, .black.opacity(0.8)], startPoint: .top, endPoint: .bottom))
  }
}

/// Most of a list is still releasing: only the exceptions get a mark.
private struct StatusMark: View {
  let publication: Publication?

  var body: some View {
    switch publication {
    case .finished: mark("flag.checkered", .purple)
    case .hiatus: mark("pause.fill", .orange)
    case .cancelled: mark("xmark", .red)
    case .notyetreleased: mark("hourglass", .blue)
    default: EmptyView()
    }
  }

  private func mark(_ symbol: String, _ style: some ShapeStyle) -> some View {
    Image(systemName: symbol)
      .font(.caption2.bold())
      .foregroundStyle(.white)
      .frame(width: 20, height: 20)
      .background(style, in: .circle)
  }
}

struct MangaRow: View {
  let manga: MangaItem

  private var about: String {
    [manga.progress, manga.publication?.label].compactMap(\.self).joined(separator: " · ")
  }

  var body: some View {
    HStack(spacing: 12) {
      Cover(url: manga.cover, color: manga.color, height: 66)
        .frame(width: 44, height: 66)
        .clipShape(.rect(cornerRadius: 6))
      VStack(alignment: .leading, spacing: 4) {
        Text(manga.title).font(.maple(.body, .semibold)).lineLimit(2)
        Text(about).font(.maple(.callout)).foregroundStyle(.secondary).lineLimit(1)
      }
    }
    .accessibilityElement()
    .accessibilityLabel(manga.spoken)
  }
}

extension Font {
  /// The app's own font, growing with the system's text size.
  static func maple(_ style: TextStyle, _ weight: Weight = .regular) -> Font {
    #if os(macOS)
      let size = NSFont.preferredFont(forTextStyle: style.native).pointSize
    #else
      // The size at the default setting, which `relativeTo` then scales.
      let size = UIFont.preferredFont(
        forTextStyle: style.native, compatibleWith: UITraitCollection(preferredContentSizeCategory: .large)
      ).pointSize
    #endif
    return .custom("Maple Mono", size: size, relativeTo: style).weight(weight)
  }
}

#if os(macOS)
  private typealias NativeStyle = NSFont.TextStyle
#else
  private typealias NativeStyle = UIFont.TextStyle
#endif

extension Font.TextStyle {
  fileprivate var native: NativeStyle {
    switch self {
    case .title2: .title2
    case .callout: .callout
    case .caption: .caption1
    default: .body
    }
  }
}

extension MangaCard {
  /// Of the tallest kind, for a grid whose rows are all the same.
  @MainActor static func height(width: CGFloat, title: TitlePosition) -> CGFloat {
    let cover = width * 1.5
    if title == .over { return cover }
    #if os(macOS)
      func line(_ style: NSFont.TextStyle) -> CGFloat {
        let font = NSFont(name: "Maple Mono", size: NSFont.preferredFont(forTextStyle: style).pointSize)
        return NSLayoutManager().defaultLineHeight(for: font ?? .preferredFont(forTextStyle: style))
      }
    #else
      func line(_ style: UIFont.TextStyle) -> CGFloat { UIFont.preferredFont(forTextStyle: style).lineHeight }
    #endif
    let pill = title == .below ? 6 + line(.caption1) + 4 : 0
    return (cover + 6 + 2 * line(.callout) + pill + 6 + 4).rounded(.up)
  }
}
