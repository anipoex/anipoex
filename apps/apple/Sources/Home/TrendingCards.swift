import Shared
import SwiftUI

/// The first of Trending, moving on by themselves.
struct TrendingCards: View {
  private static let card = CGSize(width: 300, height: 210)
  private static let stay = Duration.seconds(6)

  let manga: [MangaItem]
  let onOpen: (Int32) -> Void

  @State private var at: Int32?
  /// No more fit after those on screen.
  @State private var ended = false
  @State private var held = false
  @State private var hovered = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @Environment(\.accessibilityVoiceOverEnabled) private var spoken
  #if os(macOS)
    @Environment(\.appearsActive) private var front
  #else
    @Environment(\.scenePhase) private var phase
    private var front: Bool { phase == .active }
  #endif

  private struct Stay: Equatable {
    let at: Int32?
    let moves: Bool
  }

  var body: some View {
    ScrollView(.horizontal, showsIndicators: false) {
      LazyHStack(spacing: 10) {
        ForEach(Array(manga.enumerated()), id: \.element.id) { index, item in card(item, place: index + 1) }
      }
      .scrollTargetLayout()
    }
    .contentMargins(.horizontal, 16, for: .scrollContent)
    .scrollTargetBehavior(.viewAligned)
    .scrollPosition(id: $at)
    .onScrollGeometryChange(for: Bool.self, of: { $0.visibleRect.maxX >= $0.contentSize.width }) { ended = $1 }
    .onScrollPhaseChange { _, next in held = next == .tracking || next == .interacting || next == .decelerating }
    .onHover { hovered = $0 }
    .frame(height: Self.card.height)
    .task(id: Stay(at: at, moves: front && !held && !hovered && !reduceMotion && !spoken)) {
      guard front, !held, !hovered, !reduceMotion, !spoken else { return }
      guard (try? await Task.sleep(for: Self.stay)) != nil else { return }
      let next = (manga.firstIndex { $0.id == at } ?? 0) + 1
      withAnimation(.smooth(duration: 0.6)) { at = manga[ended || next >= manga.count ? 0 : next].id }
    }
  }

  private func card(_ item: MangaItem, place: Int) -> some View {
    Button {
      onOpen(item.id)
    } label: {
      Cover(url: item.art ?? item.cover, color: item.color, height: Self.card.width * 1.5)
        .overlay {
          LinearGradient(
            stops: [.init(color: .clear, location: 0.3), .init(color: .black.opacity(0.75), location: 1)],
            startPoint: .top, endPoint: .bottom)
        }
        .overlay(alignment: .bottomLeading) {
          VStack(alignment: .leading, spacing: 2) {
            Text("#\(place) trending").font(.app(.caption, .semibold)).opacity(0.85)
            Text(item.title).font(.app(.title3, .bold)).lineLimit(2).multilineTextAlignment(.leading)
          }
          .foregroundStyle(.white)
          .padding(16)
        }
        .frame(width: Self.card.width, height: Self.card.height)
        .clipShape(.rect(cornerRadius: MangaCard.radius))
        .contentShape(.rect(cornerRadius: MangaCard.radius))
    }
    .buttonStyle(.plain)
    .accessibilityLabel("#\(place) trending, \(item.title)")
  }
}
