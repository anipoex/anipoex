import Shared
import SwiftUI

struct DetailPane: View {
  let library: LibraryModel
  let detail: DetailModel
  let community: CommunityModel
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
      if let page {
        DetailPage(library: library, detail: detail, community: community, manga: page, wide: panes.detailIsWide)
          .id(page.id)
      } else if nothing {
        EmptyPage(title: "Choose a manga", message: "Its details open here.") {}
      } else if detail.state.failed {
        FailedDetail(detail: detail)
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .modifier(PushedTitle(title: panes.fits ? nil : page?.title ?? ""))
    .onChange(of: open, initial: true) { if let open { detail.open(open) } }
  }
}

/// Side by side the bar says the list's name instead.
private struct PushedTitle: ViewModifier {
  let title: String?

  func body(content: Content) -> some View {
    if let title {
      content.navigationTitle(title).toolbarTitleDisplayMode(.inline)
    } else {
      content
    }
  }
}

private struct FailedDetail: View {
  let detail: DetailModel

  var body: some View {
    EmptyPage(title: "Couldn't load this manga", message: "Check your connection and try again.") {
      Button("Retry", action: detail.retry)
    }
  }
}

private struct DetailPage: View {
  let library: LibraryModel
  let detail: DetailModel
  let community: CommunityModel
  let manga: MangaDetail
  let wide: Bool

  var body: some View {
    if wide {
      HStack(spacing: 0) {
        ScrollView { facts.padding(16) }
        VStack(spacing: 0) {
          CommunitySwitch(community: community, manga: manga.id).padding(16)
          list { CommunityRows(community: community, manga: manga.id) }
        }
        .frame(maxWidth: .infinity)
      }
    } else {
      list {
        Section {
          Group {
            facts
            CommunitySwitch(community: community, manga: manga.id)
          }
          .listRowInsets(EdgeInsets(top: 12, leading: 0, bottom: 12, trailing: 0))
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)
        }
        CommunityRows(community: community, manga: manga.id)
      }
    }
  }

  private func list(@ViewBuilder content: () -> some View) -> some View {
    List(content: content)
      #if os(macOS)
        .listStyle(.inset)
      #else
        .listStyle(.insetGrouped)
        .listSectionSpacing(0)
        .contentMargins(.horizontal, 16, for: .scrollContent)
        .contentMargins(.top, 4, for: .scrollContent)
      #endif
      // The page's own, as beside it.
      .scrollContentBackground(.hidden)
  }

  private var facts: some View {
    VStack(alignment: .leading, spacing: 24) {
      header
      TrackingCard(library: library, manga: manga)
      about
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  private var header: some View {
    HStack(alignment: .top, spacing: 16) {
      DetailCover(manga: manga)
      VStack(alignment: .leading, spacing: 4) {
        Text(manga.title).font(.maple(.title3, .bold)).accessibilityAddTraits(.isHeader)
          // A list's row would cut it to one line.
          .fixedSize(horizontal: false, vertical: true)
        ForEach([manga.author, manga.publication, manga.origin].compactMap(\.self), id: \.self) {
          Text($0).font(.subheadline).foregroundStyle(.secondary)
        }
      }
    }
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

/// Opens the community figures, when AniList has any.
private struct DetailCover: View {
  let manga: MangaDetail
  @State private var open = false

  var body: some View {
    let cover = Cover(url: manga.cover, color: manga.color, height: 180)
      .frame(width: 120, height: 180)
      .clipShape(.rect(cornerRadius: 12))
    if let community = manga.community {
      Button { open = true } label: { cover }
        .buttonStyle(.plain)
        .accessibilityLabel("Cover")
        .accessibilityHint("Shows community figures")
        .popover(isPresented: $open) { Figures(community: community).presentationCompactAdaptation(.popover) }
    } else {
      cover
    }
  }
}

private struct CommunitySwitch: View {
  let community: CommunityModel
  let manga: Int32

  var body: some View {
    Picker(
      "Community",
      selection: Binding(get: { community.discussing == manga }, set: { community.discussing = $0 ? manga : nil })
    ) {
      Text("Discussions").tag(true)
      Text("Reviews").tag(false)
    }
    .pickerStyle(.segmented)
    .labelsHidden()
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
