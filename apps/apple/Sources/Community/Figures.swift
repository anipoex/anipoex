import Shared
import SwiftUI

/// What AniList's readers make of a manga, in the bubble its cover opens.
struct Figures: View {
  let community: Community

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        ForEach(community.figures, id: \.kind, content: row)
        if !community.shares.isEmpty { shares }
      }
      .padding(16)
    }
    .scrollBounceBehavior(.basedOnSize)
    .frame(width: 320)
    .frame(maxHeight: 480)
  }

  private func row(_ figure: Figure) -> some View {
    HStack(spacing: 12) {
      Image(systemName: figure.kind.symbol).foregroundStyle(figure.band?.color ?? .secondary).frame(width: 24)
      VStack(alignment: .leading, spacing: 2) {
        Text(figure.label).font(.app(.callout, .semibold))
        Text(figure.note).font(.app(.caption)).foregroundStyle(.secondary)
      }
      .fixedSize(horizontal: false, vertical: true)
      Spacer(minLength: 0)
      Text(figure.value).font(.app(.title3, .bold)).fixedSize()
    }
    .accessibilityElement()
    .accessibilityLabel(figure.spoken)
  }

  private var shares: some View {
    VStack(alignment: .leading, spacing: 10) {
      GeometryReader { bar in
        let room = bar.size.width - 2 * CGFloat(community.shares.count - 1)
        HStack(spacing: 2) {
          ForEach(community.shares, id: \.status) { share in
            Rectangle().fill(share.status.color).frame(width: max(room, 0) * share.part)
          }
        }
      }
      .frame(height: 12)
      .clipShape(.capsule)
      LazyVGrid(columns: [GridItem(.adaptive(minimum: 120), alignment: .leading)], alignment: .leading, spacing: 4) {
        ForEach(community.shares, id: \.status) { share in
          HStack(spacing: 6) {
            Circle().fill(share.status.color).frame(width: 8, height: 8)
            Text("\(share.status.label) \(share.percent)").font(.app(.caption)).foregroundStyle(.secondary)
          }
        }
      }
    }
    .accessibilityElement()
    .accessibilityLabel("Readers: \(community.sharesSpoken)")
  }
}

extension Band {
  var color: Color {
    switch self {
    case .good: .green
    case .fair: .orange
    default: .red
    }
  }
}

extension FigureKind {
  fileprivate var symbol: String {
    switch self {
    case .score: "star.fill"
    case .members: "person.2.fill"
    case .toprated: "trophy.fill"
    case .mostpopular: "chart.line.uptrend.xyaxis"
    default: "heart.fill"
    }
  }
}

extension ListStatus {
  @MainActor fileprivate var color: Color {
    switch self {
    case .completed: .green
    case .planning: .orange
    case .paused: .gray
    case .dropped: .red
    default: Accent.shared.color
    }
  }
}
