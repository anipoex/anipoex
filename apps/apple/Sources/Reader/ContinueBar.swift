#if os(iOS)
  import Shared
  import SwiftUI

  /// Goes on reading the open manga from over the tabs, as Music does with a song.
  struct ContinueBar: ViewModifier {
    let app: AppModel
    let shown: Bool

    /// The first iOS 26 can't take the bar away.
    static func fits(_ width: UserInterfaceSizeClass?) -> Bool {
      if #available(iOS 26.1, *) { width == .compact } else { false }
    }

    func body(content: Content) -> some View {
      if #available(iOS 26.1, *) {
        content.tabViewBottomAccessory(isEnabled: shown) {
          if let resume = app.reader.resume { Bar(app: app, resume: resume) }
        }
      } else {
        content
      }
    }
  }

  @available(iOS 26.0, *)
  private struct Bar: View {
    let app: AppModel
    let resume: Resume

    @Environment(\.tabViewBottomAccessoryPlacement) private var placement
    @Environment(\.colorScheme) private var scheme

    var body: some View {
      let source = app.sources.state.chosen
      Button {
        app.reader.goOn(app.sources)
      } label: {
        HStack(spacing: 10) {
          Image(systemName: resume.chapter == nil ? "puzzlepiece.extension" : "play.fill")
          if let source {
            Avatar(
              name: source.baseName, url: source.icon, size: 28, letters: source.initials,
              color: source.tint(dark: scheme == .dark), shape: AnyShape(.rect(cornerRadius: 7)))
          }
          VStack(alignment: .leading, spacing: 1) {
            Text(resume.label).font(.app(.callout, .semibold))
            if placement != .inline, let source {
              Text(source.name).font(.app(.caption)).foregroundStyle(.secondary)
            }
          }
          .lineLimit(1)
          Spacer(minLength: 0)
          if let badge = resume.badge { Badge(text: badge) }
        }
        .padding(.horizontal, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(resume.spoken)
    }
  }
#endif
