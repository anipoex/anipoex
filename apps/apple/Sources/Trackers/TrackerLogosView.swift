import Shared
import SwiftUI

/// Where a manga is tracked, with a mark on the one that needs something.
struct TrackerLogosView: View {
  let logos: TrackerLogos

  var body: some View {
    HStack(spacing: 6) {
      MarkedLogo(name: "anilist", kind: logos.aniList)
      if let site = logos.site { MarkedLogo(name: "mangaupdates", kind: site) }
    }
    .accessibilityElement()
    .accessibilityLabel(logos.label)
  }
}

struct TrackerLogo: View {
  let name: String
  var size: CGFloat = 20

  var body: some View {
    image.resizable().frame(width: size, height: size).clipShape(.rect(cornerRadius: size / 5))
      .accessibilityHidden(true)
  }

  /// `Image(name)` only looks in an asset catalog, and these are plain files.
  private var image: Image {
    #if os(macOS)
      Image(nsImage: NSImage(named: name) ?? NSImage())
    #else
      Image(uiImage: UIImage(named: name) ?? UIImage())
    #endif
  }
}

private struct MarkedLogo: View {
  let name: String
  let kind: TrackerKind
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    TrackerLogo(name: name).opacity(kind == .signedout ? 0.5 : 1)
      .overlay(alignment: .bottomTrailing) {
        // They differ by shape too, not only by color.
        if let fill = kind.mark.fill(dark: scheme == .dark) {
          Image(systemName: kind.mark == .bad ? "xmark" : "arrow.up")
            .resizable().scaledToFit().fontWeight(.bold).padding(3)
            .foregroundStyle(scheme == .dark && kind.mark != .bad ? .black : .white)
            .frame(width: 12, height: 12)
            .background(fill, in: .circle)
            .padding(1)
            .background(.background, in: .circle)
            .offset(x: 5, y: 5)
        }
      }
  }
}
