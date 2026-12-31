import Shared
import SwiftUI

/// What Home shows under its search.
struct HomeSections: View {
  /// On a wide window they go in a column of their own.
  private static let side: Set<SectionId> = [.genres, .following, .global]

  let app: AppModel
  @State private var wide = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    let state = app.home.state
    if app.home.layout.visible.isEmpty {
      EmptyPage(title: "Nothing on Home", message: "Turn on some sections.") {
        Button(app: "Customize home", font: .app(.subheadline)) { app.home.arranging = true }
      }
    } else {
      let aside = state.sections.filter { wide && Self.side.contains($0.id) }
      ScrollView {
        HStack(alignment: .top, spacing: 0) {
          LazyVStack(spacing: 24) {
            sections(state.sections.filter { !wide || !Self.side.contains($0.id) })
            if state.failed {
              EmptyPage(title: "Couldn't reach AniList", message: "Check your connection and try again.") {
                Button(app: state.retrying ? "Trying again…" : "Try again", font: .app(.subheadline)) {
                  app.home.home.retry_()
                }
              }
            }
            Button(app: "Customize home", font: .app(.subheadline)) { app.home.arranging = true }
              .buttonStyle(.bordered).buttonBorderShape(.capsule)
          }
          if !aside.isEmpty { LazyVStack(spacing: 24) { sections(aside) }.frame(width: 300) }
        }
        .padding(.vertical, 16)
        .animation(reduceMotion ? nil : .smooth, value: state.sections.map(\.id))
        .frame(maxWidth: 1800)
        .frame(maxWidth: .infinity)
      }
      .onGeometryChange(for: Bool.self, of: { $0.size.width >= 1024 }) { wide = $0 }
    }
  }

  private func sections(_ shown: [any HomeSection]) -> some View {
    ForEach(shown, id: \.id) { SectionRow(section: $0, app: app).transition(.opacity) }
  }
}

private struct SectionRow: View {
  let section: any HomeSection
  let app: AppModel

  var body: some View {
    switch section {
    case let it as HomeSectionContinue:
      Rail(section: it.id, items: it.items, id: \.manga.id) { card in
        ContinueItem(card: card) {
          app.read(card)
        } onOpen: {
          open(card.manga.id)
        }
      }
    case let it as HomeSectionSeasons:
      Rail(section: it.id, items: it.items, id: \.manga.id) { card in
        SeasonItem(card: card, onOpen: open) {
          app.library.plan(card.manga.id)
        } onHide: {
          app.detail.hide(card.manga.id)
          app.library.tell("Won't suggest it again") { app.detail.show([card.manga.id]) }
        }
      }
    case let it as HomeSectionReadNext:
      Rail(section: it.id, onMore: { app.search.ask(it.more) }, hint: it.hint, items: it.items, id: \.manga.id) {
        card in
        ReadNextItem(card: card, adds: !app.library.state.lists.isEmpty) {
          open(card.manga.id)
        } onAdd: {
          app.library.plan(card.manga.id)
        }
      }
    case let it as HomeSectionMangas where it.id == .trending:
      Shelf(section: it.id, onMore: more(it)) { TrendingCards(manga: Array(it.items.prefix(8)), onOpen: open) }
    case let it as HomeSectionMangas:
      let actions = CardActions(model: app.library, onOpenFound: open)
      Rail(section: it.id, onMore: more(it), items: it.items, id: \.id) { manga in
        Button {
          open(manga.id)
        } label: {
          MangaCard(
            manga: manga, title: app.library.options.title, width: coverWidth, marked: false, picked: nil, dense: true)
          .frame(width: coverWidth)
        }
        .buttonStyle(.plain)
        .menuShape(radius: MangaCard.radius)
        .contextMenu { CardMenu(manga: manga, actions: actions) }
      }
    case let it as HomeSectionGenres:
      Shelf(section: it.id) { genres(it.names) }
    case let it as HomeSectionActivities:
      Shelf(section: it.id) { ActivityRows(items: it.items, onOpen: open) }
    case let it as HomeSectionReading:
      Shelf(section: it.id) { Streak(card: it.card) { app.search.stats = true } }
    default:
      Shelf(section: section.id) { Placeholder(section: section.id) }
    }
  }

  private func open(_ manga: Int32) { app.search.manga = manga }

  private func more(_ section: HomeSectionMangas) -> (() -> Void)? {
    section.more.map { params in { app.search.ask(params) } }
  }

  private func genres(_ names: [String]) -> some View {
    ScrollView(.horizontal, showsIndicators: false) {
      LazyHGrid(rows: Array(repeating: GridItem(.fixed(GenreTile.size.height), spacing: 8), count: 2), spacing: 8) {
        ForEach(names, id: \.self) { genre in
          GenreTile(genre: genre) { app.search.ask(SearchParams.all.with(genre: genre)) }
        }
      }
    }
    .contentMargins(.horizontal, 16, for: .scrollContent)
    .frame(height: 2 * GenreTile.size.height + 8)
  }
}

/// A section's title over what it shows.
private struct Shelf<Buttons: View, Content: View>: View {
  let section: SectionId
  var onMore: (() -> Void)?
  @ViewBuilder var buttons: Buttons
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      HStack(spacing: 12) {
        Text(section.title).font(.app(.title3, .bold)).accessibilityAddTraits(.isHeader)
        Spacer(minLength: 0)
        if let onMore {
          Button(app: "See all", font: .app(.subheadline)) { onMore() }.buttonStyle(.borderless)
            .accessibilityLabel("See all: \(section.title)")
        }
        buttons
      }
      .padding(.horizontal, 16)
      content
    }
    .frame(maxWidth: .infinity, alignment: .leading)
  }
}

extension Shelf where Buttons == EmptyView {
  init(section: SectionId, onMore: (() -> Void)? = nil, @ViewBuilder content: () -> Content) {
    self.init(section: section, onMore: onMore, buttons: { EmptyView() }, content: content)
  }
}

/// Cards in a row that goes sideways.
private struct Rail<Item, Card: View>: View {
  /// What a cover's shadow takes past it.
  private static var shade: CGFloat { 16 }

  let section: SectionId
  var onMore: (() -> Void)?
  var hint: String?
  let items: [Item]
  let id: KeyPath<Item, Int32>
  @ViewBuilder let card: (Item) -> Card

  @State private var position = ScrollPosition()
  @State private var reach = Reach()
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    Shelf(section: section, onMore: onMore) {
      #if os(macOS)
        if reach.back || reach.forward {
          HStack(spacing: 4) {
            arrow("Previous in \(section.title)", "chevron.left", by: -0.8).disabled(!reach.back)
            arrow("Next in \(section.title)", "chevron.right", by: 0.8).disabled(!reach.forward)
          }
        }
      #endif
    } content: {
      if let hint { Text(hint).font(.app(.subheadline)).foregroundStyle(.secondary).padding(.horizontal, 16) }
      ScrollView(.horizontal, showsIndicators: false) {
        LazyHStack(alignment: .top, spacing: 10) { ForEach(items, id: id, content: card) }
          .padding(.vertical, Self.shade)
          .animation(reduceMotion ? nil : .smooth, value: items.map { $0[keyPath: id] })
      }
      .contentMargins(.horizontal, 16, for: .scrollContent)
      .scrollPosition($position)
      #if os(macOS)
        .onScrollGeometryChange(for: Reach.self, of: Reach.init) { reach = $1 }
      #endif
      .padding(.vertical, -Self.shade)
    }
  }

  #if os(macOS)
    /// For a mouse, which may have no way to scroll sideways.
    private func arrow(_ title: String, _ symbol: String, by share: CGFloat) -> some View {
      Button(title, systemImage: symbol) {
        withAnimation(reduceMotion ? nil : .smooth) {
          position.scrollTo(x: min(max(reach.x + share * reach.width, 0), reach.end))
        }
      }
      .labelStyle(.iconOnly).buttonStyle(.borderless).help(title)
    }
  #endif
}

/// How far a rail went. In steps, or each frame of a scroll would draw it again.
private struct Reach: Equatable {
  var x: CGFloat = 0
  var width: CGFloat = 0
  var end: CGFloat = 0
  var back: Bool { x > 0 }
  var forward: Bool { x < end }

  init() {}

  init(_ scroll: ScrollGeometry) {
    width = scroll.containerSize.width
    end = max(scroll.contentSize.width + scroll.contentInsets.leading + scroll.contentInsets.trailing - width, 0)
    let gone = scroll.contentOffset.x + scroll.contentInsets.leading
    // Going back to an end can stop a pixel short of it.
    x = gone >= end - 1 ? end : min((max(gone - 1, 0) / 40).rounded(.up) * 40, end - 1)
  }
}

/// What a section takes, so the ones below don't jump when it comes.
private struct Placeholder: View {
  let section: SectionId

  var body: some View {
    let (width, height) = room
    HStack(spacing: 10) {
      ForEach(0..<(width == nil ? 1 : 12), id: \.self) { _ in
        RoundedRectangle(cornerRadius: 20).fill(.fill.tertiary).frame(width: width, height: height)
      }
    }
    .padding(.horizontal, 16)
    // As many as fit, cut at the edge.
    .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
    .clipped()
    .pulses()
    .accessibilityElement()
    .accessibilityLabel("Loading \(section.title)")
  }

  /// Without a width, all of it.
  private var room: (CGFloat?, CGFloat) {
    switch section {
    case .continue_: (250, 100)
    case .reading: (nil, 108)
    case .trending: (300, 210)
    case .because: (296, 156)
    case .genres: (GenreTile.size.width, 136)
    case .following, .global: (nil, 400)
    default: (coverWidth, 220)
    }
  }
}
