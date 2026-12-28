import Shared
import SwiftUI

/// Provisional, until the real detail.
struct DetailPane: View {
  let library: LibraryModel
  let panes: Panes
  let onChange: (Panes) -> Void

  var body: some View {
    let back = panes.x == 0 ? { onChange(panes.back()) } : nil
    // Read here: a pushed page isn't made again when its parent changes.
    if let manga = library.manga(panes.manga?.int32Value) {
      PaneHeader(title: manga.title, panes: panes, back: back) {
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
    } else if let back {
      PaneHeader(title: "", panes: panes, back: back) {
      } field: {
      } content: {
        nothing
      }
    } else {
      nothing
    }
  }

  private var nothing: some View {
    ContentUnavailableView("Choose a manga", systemImage: "book").frame(maxHeight: .infinity)
  }

  private func block(_ text: String) -> some View {
    RoundedRectangle(cornerRadius: 20).fill(.quaternary).frame(height: 180).overlay { Text(text) }
  }
}
