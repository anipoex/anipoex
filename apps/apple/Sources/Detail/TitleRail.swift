import Shared
import SwiftUI

private let cover = CGSize(width: 80, height: 120)

/// What a source found for the title, under its row.
struct TitleRail: View {
  let source: SourceItem
  let rail: Rail
  /// The match can't change meanwhile.
  let scanning: Bool
  let model: SourcesModel

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if rail.loading {
        Placeholders()
      } else if !rail.cards.isEmpty {
        ScrollView(.horizontal, showsIndicators: false) {
          // A recycled row has no height until a card is measured.
          LazyHStack(alignment: .top, spacing: 10) { cards }.frame(minHeight: cover.height)
        }
        .contentMargins(.horizontal, 16, for: .scrollContent)
      }
      if rail.failed {
        HStack(spacing: 8) {
          Text("Couldn't search").foregroundStyle(.red)
          Button(app: "Retry", font: .app(.subheadline)) { model.sources.searchTitles(sources: [source.id]) }
            .buttonStyle(.borderless)
        }
        .font(.app(.subheadline)).padding(.horizontal, 16)
      }
      if rail.empty {
        Text("No results").font(.app(.subheadline)).foregroundStyle(.secondary).padding(.horizontal, 16)
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 12, trailing: 0))
    .listRowSeparator(.hidden, edges: .top)
  }

  @ViewBuilder private var cards: some View {
    let all = rail.cards
    ForEach(all, id: \.url) { card in
      HStack(alignment: .top, spacing: 10) {
        Result(card: card, source: source, scanning: scanning, model: model)
        if card.current && card.url == all.first?.url && all.count > 1 { Divider().frame(height: cover.height) }
      }
    }
    if rail.more {
      Button {
        model.sources.moreTitles(source: source.id)
      } label: {
        Group {
          if rail.loadingMore {
            ProgressView().controlSize(.small)
          } else {
            Text("More").font(.app(.caption, .medium))
          }
        }
        .frame(width: cover.width, height: cover.height)
        .background(.fill.tertiary, in: .rect(cornerRadius: MangaCard.radius))
      }
      .buttonStyle(.plain)
      .accessibilityLabel("More")
      // Again while there is room left.
      .task(id: all.count) { model.sources.moreTitles(source: source.id) }
    }
  }
}

private struct Placeholders: View {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  var body: some View {
    HStack(spacing: 10) {
      ForEach(0..<4, id: \.self) { _ in
        RoundedRectangle(cornerRadius: MangaCard.radius).fill(.fill.tertiary)
          .frame(width: cover.width, height: cover.height)
      }
    }
    .phaseAnimator(reduceMotion ? [0.7] : [1, 0.45]) {
      $0.opacity($1)
    } animation: { _ in
      .easeInOut(duration: 0.7)
    }
    .padding(.horizontal, 16)
    .accessibilityElement()
    .accessibilityLabel("Searching")
  }
}

/// A tap opens all that can be done with it.
private struct Result: View {
  let card: RailCard
  let source: SourceItem
  let scanning: Bool
  let model: SourcesModel

  @Environment(\.openURL) private var openURL

  var body: some View {
    Menu {
      Section(card.title) { actions }.labelStyle(.titleAndIcon)
    } label: {
      VStack(alignment: .leading, spacing: 6) {
        Cover(url: card.cover, color: nil, height: cover.height, headers: source.headers)
          .frame(width: cover.width, height: cover.height)
          .clipShape(.rect(cornerRadius: MangaCard.radius))
          .overlay(alignment: .topTrailing) { if let mark = card.mark { MarkBadge(mark: mark).padding(6) } }
        Text(card.title).font(.app(.caption)).lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
      }
      .frame(width: cover.width, alignment: .leading)
      .contentShape(.rect)
    }
    .menuStyle(.button)
    .menuIndicator(.hidden)
    .buttonStyle(.plain)
    .accessibilityLabel(card.spoken)
  }

  @ViewBuilder private var actions: some View {
    if !card.current {
      Button("Use as match", systemImage: "checkmark.circle") {
        _ = model.sources.match(source: source.id, url: card.url)
      }
      .disabled(scanning)
    } else if card.removable {
      Button("Remove match", systemImage: "xmark.circle") { _ = model.sources.unmatch(source: source.id) }
        .disabled(scanning)
    }
    Button("Open website", systemImage: "safari") {
      model.openWebsite(source.id, page: card.url, with: openURL)
    }
  }
}

/// Each has a shape of its own, not only a colour.
private struct MarkBadge: View {
  let mark: Mark

  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let dark = scheme == .dark
    let (symbol, tone): (String, Tone?) =
      switch mark {
      case .bytitle: ("tag.fill", .good)
      case .similar: ("info", .warning)
      default: ("checkmark", nil)
      }
    Image(systemName: symbol).font(.system(size: 11, weight: .bold))
      .foregroundStyle(tone != nil && dark ? .black : .white)
      .frame(width: 24, height: 24)
      .background(tone?.fill(dark: dark).map(AnyShapeStyle.init) ?? AnyShapeStyle(.tint), in: .circle)
      // The card says it. On the Mac it would be a button of its own.
      .accessibilityHidden(true)
  }
}
