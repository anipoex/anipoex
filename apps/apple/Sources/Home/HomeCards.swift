import Shared
import SwiftUI

private let round: CGFloat = 20
let coverWidth: CGFloat = 112

struct ContinueItem: View {
  let card: ContinueCard
  let onRead: () -> Void
  let onOpen: () -> Void

  var body: some View {
    let manga = card.manga
    let reads = card.chapter != nil
    Button(action: onRead) {
      HStack(spacing: 12) {
        Cover(url: manga.cover, color: manga.color, height: 76)
          .frame(width: 52, height: 76)
          .clipShape(.rect(cornerRadius: 10))
          .overlay {
            Image(systemName: reads ? "play.fill" : "info").font(.system(size: 12, weight: .bold))
              .foregroundStyle(Accent.shared.ink)
              .frame(width: 28, height: 28)
              .background(.tint, in: .circle)
          }
        VStack(alignment: .leading, spacing: 6) {
          Text(manga.title).font(.app(.callout, .semibold)).lineLimit(1)
          HStack(spacing: 6) {
            Badge(text: manga.progress)
            if let unread = manga.unread?.intValue, unread > 0 { Badge(text: "+\(unread)", tone: .good) }
          }
          if let fraction = manga.fraction {
            Capsule().fill(.quaternary).frame(height: 4).overlay(alignment: .leading) {
              GeometryReader { bar in Capsule().fill(.tint).frame(width: bar.size.width * fraction.doubleValue) }
            }
          }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
      }
      .padding(12)
      .frame(width: 250)
      .background(.fill.quaternary, in: .rect(cornerRadius: round))
      .contentShape(.rect(cornerRadius: round))
    }
    .buttonStyle(.plain)
    .accessibilityLabel(card.spoken)
    .menuShape(radius: round)
    .contextMenu {
      Group {
        if reads { Button(card.action, systemImage: "play", action: onRead) }
        Button("Open details", systemImage: "info.circle", action: onOpen)
      }
      .labelStyle(.titleAndIcon)
    }
  }
}

struct ReadNextItem: View {
  let card: ReadNextCard
  /// Until the lists load, nothing can be added.
  let adds: Bool
  let onOpen: () -> Void
  let onAdd: () -> Void

  var body: some View {
    let manga = card.manga
    VStack(alignment: .leading, spacing: 8) {
      Button(action: onOpen) {
        HStack(alignment: .top, spacing: 12) {
          Cover(url: manga.cover, color: manga.color, height: 96)
            .frame(width: 64, height: 96)
            .clipShape(.rect(cornerRadius: 10))
          VStack(alignment: .leading, spacing: 4) {
            Text(manga.title).font(.app(.callout, .semibold)).lineLimit(2)
            Text(card.why).font(.app(.caption)).foregroundStyle(.secondary).lineLimit(2)
            Spacer(minLength: 0)
            stats
          }
          .multilineTextAlignment(.leading)
          .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(height: 96)
        .contentShape(.rect)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(card.spoken)
      if adds {
        Button(app: "Add to Planning", font: .app(.subheadline, .medium)) { onAdd() }
          .buttonStyle(.bordered).buttonBorderShape(.capsule)
          #if os(macOS)
            .controlSize(.small)
          #endif
          .accessibilityLabel("Add \(manga.title) to Planning")
          .padding(.leading, 76)
      }
    }
    .padding(12)
    .frame(width: 296)
    .background(.fill.quaternary, in: .rect(cornerRadius: round))
  }

  private var stats: some View {
    HStack(spacing: 8) {
      if let stats = card.manga.stats {
        if let score = stats.score { Badge(text: score, tone: stats.band?.tone ?? .neutral) }
        ForEach([stats.members, stats.rank].compactMap(\.self), id: \.self) { Text($0) }
      }
    }
    .font(.app(.caption)).foregroundStyle(.secondary).lineLimit(1)
  }
}

struct SeasonItem: View {
  let card: SeasonCard
  let onOpen: (Int32) -> Void
  let onAdd: () -> Void
  let onHide: () -> Void

  var body: some View {
    Button {
      onOpen(card.manga.id)
    } label: {
      VStack(alignment: .leading, spacing: 2) {
        MangaCard(manga: card.manga, title: .below, width: coverWidth, marked: false, picked: nil)
        Text(card.caption).font(.app(.caption)).foregroundStyle(.secondary)
          .lineLimit(2, reservesSpace: true).multilineTextAlignment(.leading)
          .accessibilityHidden(true)
      }
      .frame(width: coverWidth)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
    .menuShape(radius: MangaCard.radius)
    .contextMenu {
      Group {
        Button("Add to Planning", systemImage: "plus", action: onAdd)
        Button("Open \(card.afterTitle)", systemImage: "arrow.up.right") { onOpen(card.after) }
        Button("Not interested", systemImage: "eye.slash", action: onHide)
      }
      .labelStyle(.titleAndIcon)
    }
  }
}

struct GenreTile: View {
  static let size = CGSize(width: 150, height: 64)

  let genre: String
  let onOpen: () -> Void
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: 16)
    Button(action: onOpen) {
      Text(genre).font(.app(.callout, .semibold)).lineLimit(2).multilineTextAlignment(.leading)
        .padding(12)
        .frame(width: Self.size.width, height: Self.size.height, alignment: .bottomLeading)
        .background(Color(hex: HomeKt.genreTint(genre: genre, dark: scheme == .dark)) ?? .gray, in: shape)
        .contentShape(shape)
    }
    .buttonStyle(.plain)
  }
}

/// What others did with their lists.
struct ActivityRows: View {
  let items: [Activity]
  let onOpen: (Int32) -> Void

  var body: some View {
    VStack(spacing: 0) {
      ForEach(items, id: \.id) { item in
        if item.id != items.first?.id { Divider().padding(.leading, 64) }
        Button {
          onOpen(item.manga)
        } label: {
          row(item)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(item.spoken)
      }
    }
    .background(.fill.quaternary, in: .rect(cornerRadius: round))
    .padding(.horizontal, 16)
  }

  private func row(_ item: Activity) -> some View {
    HStack(spacing: 12) {
      Avatar(name: item.user, url: item.avatar)
      VStack(alignment: .leading, spacing: 2) {
        Text("\(item.user) \(item.action) · \(item.ago.short_)").font(.app(.caption)).foregroundStyle(.secondary)
          .lineLimit(3)
        Text(item.title).font(.app(.callout, .medium)).lineLimit(1)
      }
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      Cover(url: item.cover, color: item.color, height: 50)
        .frame(width: 34, height: 50)
        .clipShape(.rect(cornerRadius: 6))
    }
    .padding(.horizontal, 12)
    .padding(.vertical, 8)
    .contentShape(.rect)
  }
}

struct Streak: View {
  let card: ReadingCard
  let onOpen: @MainActor () -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      HStack(spacing: 12) {
        Image(systemName: "flame.fill").font(.title3).foregroundStyle(.white)
          .frame(width: 40, height: 40)
          .background(.orange.gradient, in: .rect(cornerRadius: 12))
        VStack(alignment: .leading, spacing: 2) {
          Text(card.streak).font(.app(.title3, .bold))
          Text(card.week).font(.app(.subheadline)).foregroundStyle(.secondary)
        }
      }
      HStack(spacing: 4) {
        ForEach(Array(card.days.enumerated()), id: \.offset) { _, read in
          Capsule().fill(read.boolValue ? AnyShapeStyle(.orange) : AnyShapeStyle(.quaternary)).frame(height: 6)
        }
      }
    }
    .padding(16)
    .background(.fill.quaternary, in: .rect(cornerRadius: round))
    .contentShape(.rect(cornerRadius: round))
    .onTapGesture(perform: onOpen)
    .padding(.horizontal, 16)
    .accessibilityElement()
    .accessibilityLabel(card.spoken)
    .accessibilityAddTraits(.isButton)
    .accessibilityAction(.default, onOpen)
  }
}
