import Shared
import SwiftUI

/// A comment's AniList markdown; a tap opens a link, or an image whole.
struct CommentText: View {
  let blocks: [any Block]
  let revealed: Bool

  @Environment(\.openURL) private var openURL

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      ForEach(Array(blocks.enumerated()), id: \.offset) { _, block in
        if let text = block as? BlockText {
          Text(drawn(text))
            .foregroundStyle(text.quote ? .secondary : .primary)
            .padding(.leading, text.quote ? 11 : 0)
            .overlay(alignment: .leading) { if text.quote { Rectangle().fill(.separator).frame(width: 3) } }
        } else if let image = block as? BlockImage {
          if image.spoiler && !revealed {
            Text("Spoiler").bold().foregroundStyle(.secondary)
          } else {
            Cover(url: image.url, color: nil, height: 320, whole: true)
              .frame(height: 140)
              .contentShape(.rect)
              .onTapGesture { openURL(image.url) }
          }
        }
      }
    }
    .font(.app(.callout))
    // A list's row would cut it to one line.
    .fixedSize(horizontal: false, vertical: true)
  }

  private func drawn(_ block: BlockText) -> AttributedString {
    block.shown(revealed: revealed).reduce(into: AttributedString()) { whole, span in
      let hidden = span.spoiler && !revealed
      var piece = AttributedString(span.text)
      var intent: InlinePresentationIntent = []
      if span.bold || hidden { intent.insert(.stronglyEmphasized) }
      if span.italic { piece.font = .appItalic(.callout, bold: span.bold || hidden) }
      if span.strike { intent.insert(.strikethrough) }
      piece.inlinePresentationIntent = intent
      if hidden { piece.foregroundColor = .secondary }
      piece.link = span.link.flatMap(URL.init(string:))
      whole += piece
    }
  }
}
