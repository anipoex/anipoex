import Shared
import SwiftUI

/// Provisional, until the real detail.
struct DetailPane: View {
  let panes: Panes
  let manga: MangaItem?
  let onChange: (Panes) -> Void

  var body: some View {
    if let manga {
      PaneHeader(title: manga.title, panes: panes, back: panes.x == 0 ? { onChange(panes.back()) } : nil) {
        if panes.fits && panes.x > 0 {
          Button { onChange(panes.preset(preset: .detail)) } label: {
            HeaderIcon("Full detail", "arrow.up.left.and.arrow.down.right")
          }
          Button { onChange(panes.preset(preset: .grid)) } label: {
            HeaderIcon("Close detail", "xmark")
          }
        }
      } field: {
      } content: {
        ScrollView {
          HStack(spacing: 16) {
            Cover(url: manga.cover, color: manga.color, height: 180)
              .frame(width: 120, height: 180)
              .clipShape(.rect(cornerRadius: 12))
            block("Progress and synopsis")
            if panes.detailIsWide { block("Chapters") }
          }
          .padding(16)
        }
      }
    } else {
      ContentUnavailableView("Choose a manga", systemImage: "book")
        .frame(maxHeight: .infinity)
    }
  }

  private func block(_ text: String) -> some View {
    RoundedRectangle(cornerRadius: 20).fill(.quaternary).frame(height: 180).overlay { Text(text) }
  }
}
