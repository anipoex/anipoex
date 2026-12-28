import Shared
import SwiftUI

struct DetailPane: View {
  let library: LibraryModel
  let detail: DetailModel
  let panes: Panes
  let onChange: (Panes) -> Void

  var body: some View {
    // Read here: a pushed page isn't made again when its parent changes.
    let lists = library.state
    // Signed out, or still opening: whose manga it is isn't known.
    let open = lists.lists.isEmpty ? nil : panes.manga?.int32Value
    let page = detail.state.manga.flatMap { $0.id == open ? $0 : nil }
    let nothing = open == nil && !(panes.manga != nil && lists.loading)
    Group {
      if nothing && panes.x > 0 {
        choose
      } else {
        PaneHeader(title: page?.title ?? "", panes: panes, back: panes.x == 0 ? { onChange(panes.back()) } : nil) {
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
          if let page {
            DetailPage(library: library, detail: detail, manga: page, wide: panes.detailIsWide).id(page.id)
          } else if nothing {
            choose
          } else if detail.state.failed {
            FailedDetail(detail: detail)
          } else {
            ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
          }
        }
      }
    }
    .onChange(of: open, initial: true) { if let open { detail.open(open) } }
  }

  private var choose: some View {
    ContentUnavailableView("Choose a manga", systemImage: "book").frame(maxHeight: .infinity)
  }
}

private struct FailedDetail: View {
  let detail: DetailModel

  var body: some View {
    ContentUnavailableView {
      Label("Couldn't load this manga", systemImage: "wifi.slash")
    } description: {
      Text("Check your connection and try again.")
    } actions: {
      Button("Retry", action: detail.retry)
    }
  }
}

private struct DetailPage: View {
  let library: LibraryModel
  let detail: DetailModel
  let manga: MangaDetail
  let wide: Bool

  var body: some View {
    ScrollView {
      Group {
        if wide {
          HStack(alignment: .top, spacing: 24) {
            VStack(alignment: .leading, spacing: 16) { summary }.frame(maxWidth: .infinity, alignment: .leading)
            VStack(alignment: .leading, spacing: 24) { about }.frame(maxWidth: .infinity, alignment: .leading)
          }
        } else {
          VStack(alignment: .leading, spacing: 24) {
            summary
            about
          }
          .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
      .padding(16)
    }
  }

  @ViewBuilder private var summary: some View {
    HStack(alignment: .top, spacing: 16) {
      Cover(url: manga.cover, color: manga.color, height: 180)
        .frame(width: 120, height: 180)
        .clipShape(.rect(cornerRadius: 12))
      VStack(alignment: .leading, spacing: 4) {
        Text(manga.title).font(.maple(.title3, .bold)).accessibilityAddTraits(.isHeader)
        ForEach([manga.author, manga.publication, manga.origin].compactMap(\.self), id: \.self) {
          Text($0).font(.subheadline).foregroundStyle(.secondary)
        }
      }
    }
    TrackingCard(library: library, detail: detail, manga: manga)
  }

  @ViewBuilder private var about: some View {
    if detail.state.failed { FailedDetail(detail: detail) }
    if let synopsis = manga.synopsis { Synopsis(text: synopsis) }
    if !manga.genres.isEmpty {
      DetailSection("Genres") { Text(manga.genres.joined(separator: " · ")) }
    }
    if manga.titles.count > 1 {
      DetailSection("Titles") {
        ForEach(manga.titles, id: \.self) { row in
          VStack(alignment: .leading, spacing: 2) {
            Text(row.label).font(.caption).foregroundStyle(.secondary)
            Text(row.title).textSelection(.enabled)
          }
        }
      }
    }
  }
}

private struct DetailSection<Content: View>: View {
  let title: String
  let content: Content

  init(_ title: String, @ViewBuilder content: () -> Content) {
    self.title = title
    self.content = content()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title).font(.maple(.headline, .bold)).accessibilityAddTraits(.isHeader)
      content
    }
  }
}

private struct Synopsis: View {
  let text: String

  @State private var whole = false
  @State private var full: CGFloat = 0
  @State private var folded: CGFloat = 0

  var body: some View {
    DetailSection("Synopsis") {
      Text(text)
        .lineLimit(whole ? nil : 3)
        .textSelection(.enabled)
        .onGeometryChange(for: CGFloat.self, of: \.size.height) { if !whole { folded = $0 } }
        .background {
          // The same text unfolded, only to know whether anything is cut.
          Text(text).fixedSize(horizontal: false, vertical: true).hidden()
            .onGeometryChange(for: CGFloat.self, of: \.size.height) { full = $0 }
        }
      if full > folded + 1 {
        Button(whole ? "Less" : "More") { whole.toggle() }.buttonStyle(.borderless)
      }
    }
  }
}
