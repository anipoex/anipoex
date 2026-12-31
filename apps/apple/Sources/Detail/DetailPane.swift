import Shared
import SwiftUI

struct DetailPane: View {
  let library: LibraryModel
  let detail: DetailModel
  let community: CommunityModel
  let sources: SourcesModel
  let reader: ReaderModel
  let panes: Panes
  let onChange: (Panes) -> Void

  /// The name went up under the bar, which shows it from there on.
  @State private var nameOut = false

  var body: some View {
    // Read here: a pushed page isn't made again when its parent changes.
    let lists = library.state
    // Signed out, or still opening: whose manga it is isn't known.
    let open = lists.lists.isEmpty ? nil : panes.manga?.int32Value
    let page = detail.state.manga.flatMap { $0.id == open ? $0 : nil }
    let nothing = open == nil && !(panes.manga != nil && lists.loading)
    Group {
      if let page {
        DetailPage(
          library: library, detail: detail, community: community, sources: sources, reader: reader, manga: page,
          panes: panes, nameOut: $nameOut
        )
        .id(page.id)
      } else if panes.manga != nil, open == nil, lists.failed {
        LibraryFailed(model: library)
      } else if nothing {
        EmptyPage(title: "Choose a manga", message: "Its details open here.") {}
      } else if detail.state.failed {
        FailedDetail(detail: detail)
      } else {
        ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .modifier(PushedTitle(title: panes.fits ? nil : nameOut ? page?.title ?? "" : ""))
    .onChange(of: open, initial: true) { if let open { detail.open(open) } }
    // Another tab can have opened its own meanwhile.
    .onAppear { if let open { detail.open(open) } }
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
      Button(app: "Retry", font: .app(.subheadline), action: detail.retry)
    }
  }
}

private struct DetailPage: View {
  let library: LibraryModel
  let detail: DetailModel
  let community: CommunityModel
  let sources: SourcesModel
  let reader: ReaderModel
  let manga: MangaDetail
  let panes: Panes
  @Binding var nameOut: Bool

  @State private var scroll = Scroll()

  var body: some View {
    @Bindable var sources = sources
    page.background { Hero(manga: manga, scroll: scroll) }
      .safeAreaInset(edge: .bottom, alignment: .trailing) {
        if let resume = reader.resume {
          ResumeButton(resume: resume) {
            if let chapter = resume.chapter { reader.reader.open(chapter: chapter.id) } else { sources.choosing = true }
          }
        }
      }
      .modifier(
        UndoBar(said: sources.choosing ? .constant(nil) : $sources.switched, bar: reader.resume == nil ? 0 : 56) {
          sources.sources.undo()
        })
      #if os(macOS)
        .overlay(alignment: .top) { BarBack(scroll: scroll) }
        .toolbarBackgroundVisibility(.hidden, for: .windowToolbar)
      #endif
  }

  @ViewBuilder private var page: some View {
    if panes.detailIsWide {
      HStack(spacing: 0) {
        ScrollView { facts.padding(16) }.modifier(Scrolls(scroll: scroll))
        VStack(spacing: 0) {
          TabSwitch(detail: detail).padding(16)
          list { rows }
        }
        .frame(maxWidth: .infinity)
      }
    } else {
      list {
        Section {
          Group {
            facts
            TabSwitch(detail: detail)
          }
          .listRowInsets(EdgeInsets(top: 12, leading: 0, bottom: 12, trailing: 0))
          .listRowBackground(Color.clear)
          .listRowSeparator(.hidden)
        }
        rows
      }
      .modifier(Scrolls(scroll: scroll))
    }
  }

  @ViewBuilder private var rows: some View {
    if detail.tab == .chapters {
      ChapterRows(model: sources, reader: reader, total: manga.total)
    } else {
      CommunityRows(community: community, manga: manga.id, discussing: detail.tab == .discussions)
    }
  }

  private func list(@ViewBuilder content: () -> some View) -> some View {
    List { AppRows(content: content) }
      .font(nil)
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
      .refreshable { await refresh() }
  }

  private func refresh() async {
    async let page: Void = detail.refresh()
    await sources.refresh()
    await page
  }

  private var facts: some View {
    VStack(alignment: .leading, spacing: 24) {
      header
      TrackingCard(library: library, manga: manga)
      about
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }

  /// Filling a Mac's window, the bar has the name; an iPad's has the tabs there.
  private var showsName: Bool {
    #if os(macOS)
      !panes.fits || panes.x > 0
    #else
      true
    #endif
  }

  private var header: some View {
    HStack(alignment: .bottom, spacing: 16) {
      DetailCover(manga: manga)
      VStack(alignment: .leading, spacing: 8) {
        if showsName {
          Text(manga.title).font(.app(.title3, .bold)).accessibilityAddTraits(.isHeader)
            // A list's row would cut it to one line.
            .fixedSize(horizontal: false, vertical: true)
            .onGeometryChange(for: Bool.self, of: { $0.frame(in: .scrollView).maxY < 0 }) { nameOut = $0 }
        }
        if let author = manga.author { Fact(symbol: "person", text: author) }
        if let publication = manga.publication {
          Fact(symbol: manga.status?.symbol ?? "calendar", text: publication, tint: manga.status?.color)
        }
        if let kind = manga.kind { Fact(symbol: "tag", text: kind) }
        if let country = manga.country { Fact(symbol: "globe", text: country) }
        if manga.titles.count > 1 { Titles(titles: manga.titles) }
      }
    }
  }

  @ViewBuilder private var about: some View {
    if detail.state.failed { FailedDetail(detail: detail) }
    if let synopsis = manga.synopsis { Synopsis(text: synopsis) }
    if !manga.genres.isEmpty {
      DetailSection("Genres") { Text(manga.genres.joined(separator: " · ")) }
    }
  }
}

/// Goes on reading from where it was left.
private struct ResumeButton: View {
  let resume: Resume
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      HStack(spacing: 8) {
        Image(systemName: resume.chapter == nil ? "puzzlepiece.extension" : "play.fill")
        Text(resume.label).font(.app(.body, .semibold))
        if let badge = resume.badge { Text(badge).font(.app(.caption, .medium)).opacity(0.8) }
      }
      .padding(.horizontal, 4)
    }
    .modifier(MainAction())
    .buttonBorderShape(.capsule)
    .controlSize(.large)
    .accessibilityLabel(resume.spoken)
    .padding(16)
  }
}

/// How far the page went, apart: only the art follows each frame.
@MainActor @Observable
private final class Scroll { var y: CGFloat = 0 }

private struct Scrolls: ViewModifier {
  let scroll: Scroll

  func body(content: Content) -> some View {
    content.onScrollGeometryChange(for: CGFloat.self, of: { min($0.contentOffset.y + $0.contentInsets.top, Hero.height) }) {
      scroll.y = $1
    }
  }
}

#if os(macOS)
  /// The Mac's toolbar is opaque and would hide the art, so each pane draws its own.
  struct BarBack: View {
    fileprivate var scroll: Scroll?

    var body: some View {
      Color.clear.frame(height: 0)
        .background(.bar, ignoresSafeAreaEdges: .top)
        .opacity(scroll.map { min(max($0.y / 24, 0), 1) } ?? 1)
        .allowsHitTesting(false)
    }
  }
#endif

/// The manga's art behind the bar and the cover, fading into the page.
private struct Hero: View {
  static let height: CGFloat = 360

  let manga: MangaDetail
  let scroll: Scroll

  var body: some View {
    Color.clear.overlay(alignment: .top) {
      Cover(url: manga.banner ?? manga.cover, color: manga.color, height: 600)
        .blur(radius: 6, opaque: true)
        .mask {
          LinearGradient(
            stops: [
              .init(color: .black.opacity(0.35), location: 0), .init(color: .black.opacity(0.3), location: 0.5),
              .init(color: .clear, location: 1),
            ], startPoint: .top, endPoint: .bottom)
        }
        // Pulled down, it stretches to stay under the bar.
        .frame(height: Self.height + max(-scroll.y, 0))
        .offset(y: -max(scroll.y, 0))
    }
    .ignoresSafeArea(edges: .top)
    .allowsHitTesting(false)
    .accessibilityHidden(true)
  }
}

private struct Fact: View {
  let symbol: String
  let text: String
  var tint: Color?
  var lines: Int?

  var body: some View {
    HStack(spacing: 8) {
      Image(systemName: symbol).font(.caption).foregroundStyle(tint ?? .secondary).frame(width: 16)
        .accessibilityHidden(true)
      Text(text).font(.app(.subheadline)).foregroundStyle(.secondary).lineLimit(lines)
    }
  }
}

/// The other names in a line; all of them in its bubble, each to copy.
private struct Titles: View {
  let titles: [TitleRow]
  @State private var open = false

  var body: some View {
    Button { open = true } label: {
      Fact(symbol: "character.bubble", text: titles.dropFirst().map(\.title).joined(separator: " · "), lines: 1)
        .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityHint("Shows every title")
    .popover(isPresented: $open) {
      ScrollView {
        VStack(alignment: .leading, spacing: 0) { ForEach(titles, id: \.self, content: row) }.padding(.vertical, 8)
      }
      .scrollBounceBehavior(.basedOnSize)
      .frame(width: 300)
      .frame(maxHeight: 420)
      .presentationCompactAdaptation(.popover)
    }
  }

  private func row(_ row: TitleRow) -> some View {
    Button {
      copy(row.title)
      open = false
    } label: {
      HStack(spacing: 12) {
        VStack(alignment: .leading, spacing: 2) {
          Text(row.label).font(.app(.caption)).foregroundStyle(.secondary)
          Text(row.title).font(.app(.callout)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
        }
        Spacer(minLength: 0)
        Image(systemName: "doc.on.doc").foregroundStyle(.secondary).accessibilityHidden(true)
      }
      .padding(.horizontal, 16)
      .padding(.vertical, 8)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .accessibilityHint("Copies the title")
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

private struct TabSwitch: View {
  @Bindable var detail: DetailModel

  var body: some View {
    #if os(macOS)
      Segments(name: "Shown", labels: DetailTab.allCases.map(\.title), picked: index)
    #else
      Picker("Shown", selection: $detail.tab) {
        ForEach(DetailTab.allCases, id: \.self) { Text($0.title).tag($0) }
      }
      .pickerStyle(.segmented)
      .labelsHidden()
    #endif
  }

  #if os(macOS)
    private var index: Binding<Int> {
      Binding(
        get: { DetailTab.allCases.firstIndex(of: detail.tab) ?? 0 }, set: { detail.tab = DetailTab.allCases[$0] })
    }
  #endif
}

extension DetailTab {
  fileprivate var title: String { rawValue.capitalized }
}

#if os(macOS)
  /// AppKit's, as the Mac's segmented `Picker` takes no font.
  private struct Segments: NSViewRepresentable {
    let name: String
    let labels: [String]
    @Binding var picked: Int

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> NSSegmentedControl {
      let control = NSSegmentedControl(
        labels: labels, trackingMode: .selectOne, target: context.coordinator, action: #selector(Coordinator.pick))
      control.segmentDistribution = .fillEqually
      control.setContentHuggingPriority(.defaultLow, for: .horizontal)
      control.setAccessibilityLabel(name)
      return control
    }

    func updateNSView(_ control: NSSegmentedControl, context: Context) {
      context.coordinator.onPick = { picked = $0 }
      control.font = .app(.body)
      control.selectedSegment = picked
    }

    @MainActor final class Coordinator: NSObject {
      var onPick: (Int) -> Void = { _ in }

      @objc func pick(_ control: NSSegmentedControl) { onPick(control.selectedSegment) }
    }
  }
#endif

private struct DetailSection<Content: View>: View {
  let title: String
  let content: Content

  init(_ title: String, @ViewBuilder content: () -> Content) {
    self.title = title
    self.content = content()
  }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(title).font(.app(.headline, .bold)).accessibilityAddTraits(.isHeader)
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
