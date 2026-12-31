import Shared
import SwiftUI

struct MangaCard: View {
  static let radius: CGFloat = 24

  let manga: MangaItem
  let title: TitlePosition
  let width: CGFloat
  let marked: Bool
  /// Nil while nothing is being selected.
  let picked: Bool?
  /// The score goes without its "%".
  var dense = false

  var body: some View {
    VStack(spacing: 6) {
      Cover(url: manga.cover, color: manga.color, height: width * 1.5)
        .frame(width: width, height: width * 1.5)
        .overlay(alignment: .topLeading) {
          if let stats = manga.stats {
            Standing(stats: stats, dense: dense).padding(8)
          } else {
            StatusMark(publication: manga.publication).padding(8)
          }
        }
        .overlay(alignment: .topTrailing) {
          Group {
            if let picked {
              PickMark(picked: picked)
            } else {
              VStack(alignment: .trailing, spacing: 4) {
                NewsMark(manga: manga)
                DownloadsMark(count: manga.downloaded)
              }
            }
          }
          .padding(8)
        }
        .overlay(alignment: .bottom) {
          if title == .split { progress.padding(8) } else if title == .over { over }
        }
        .clipShape(.rect(cornerRadius: Self.radius))
        .overlay {
          if marked || picked == true { RoundedRectangle(cornerRadius: Self.radius).strokeBorder(.tint, lineWidth: 3) }
        }
        .modifier(GlassCover(color: manga.color.flatMap(Color.init(hex:))))
      if title != .over {
        Text(manga.title)
          .font(.app(.callout, .semibold))
          .lineLimit(2, reservesSpace: true)
          .frame(maxWidth: .infinity, alignment: .leading)
        if title == .below { progress }
        if let fraction = manga.fraction {
          // The system's bar is a whole AppKit view, too slow for one per card.
          Capsule().fill(.quaternary).frame(height: 4).overlay(alignment: .leading) {
            Capsule().fill(.tint).frame(width: width * fraction.doubleValue)
          }
        }
      }
    }
    .contentShape(.rect)
    .accessibilityElement()
    .accessibilityLabel(manga.spoken)
  }

  /// How far the user read or, in the catalog, how many readers have it.
  @ViewBuilder private var progress: some View {
    if let stats = manga.stats {
      if let members = stats.members { caption(members, symbol: "person.2.fill") }
    } else if !manga.progress.isEmpty {
      caption(manga.progress)
    }
  }

  private func caption(_ text: String, symbol: String? = nil) -> some View {
    HStack(spacing: 3) {
      if let symbol { Image(systemName: symbol).imageScale(.small) }
      Text(text)
    }
    .font(.app(.caption, .medium))
    .lineLimit(1)
    .padding(.horizontal, 7)
    .padding(.vertical, 2)
    .background(.background.opacity(0.9), in: .capsule)
  }

  private var over: some View {
    VStack(spacing: 4) {
      progress
      Text(manga.title)
        .font(.app(.callout, .semibold))
        .foregroundStyle(.white)
        .shadow(color: .black.opacity(0.7), radius: 1.5, y: 1)
        .lineLimit(2)
        .multilineTextAlignment(.center)
    }
    .frame(maxWidth: .infinity)
    .padding(EdgeInsets(top: 48, leading: 8, bottom: 8, trailing: 8))
    .background(LinearGradient(colors: [.clear, .black.opacity(0.8)], startPoint: .top, endPoint: .bottom))
  }
}

/// Lit by the cover's own color.
private struct GlassCover: ViewModifier {
  let color: Color?

  func body(content: Content) -> some View {
    let shape = RoundedRectangle(cornerRadius: MangaCard.radius)
    Group {
      #if os(macOS)
        // Drawn: the system's glass on each card halves the frames of a scroll.
        content.overlay { shape.strokeBorder(Self.rim, lineWidth: 1.5) }
      #else
        if #available(iOS 26, *) {
          // Interactive, it swallows the first tap of the card's menu.
          content.glassEffect(.regular.tint(color), in: shape)
        } else {
          content
        }
      #endif
    }
    .background { if let color { shape.fill(color).shadow(color: color.opacity(0.4), radius: 9, y: 6) } }
  }

  #if os(macOS)
    private static let rim = LinearGradient(
      colors: [.white.opacity(0.8), .white.opacity(0.1), .white.opacity(0.45)], startPoint: .topLeading,
      endPoint: .bottomTrailing)
  #endif
}

/// The rank and the score, in the top corners. Short of room, the rank loses its symbol, then goes.
private struct Standing: View {
  let stats: CardStats
  let dense: Bool

  var body: some View {
    let score = stats.score.map { dense ? $0.replacing("%", with: "") : $0 } ?? "–"
    ViewThatFits(in: .horizontal) {
      if let rank = stats.rank {
        corners(score) { mark(rank, symbol: stats.rated ? "trophy.fill" : "chart.line.uptrend.xyaxis") }
        corners(score) { mark(rank) }
      }
      corners(score) {}
    }
  }

  private func corners(_ score: String, @ViewBuilder rank: () -> some View) -> some View {
    HStack(spacing: 0) {
      rank()
      Spacer(minLength: 4)
      mark(score, symbol: "star.fill", tone: stats.band?.tone ?? .neutral)
    }
  }

  private func mark(_ text: String, symbol: String? = nil, tone: Tone = .neutral) -> some View {
    HStack(spacing: 2) {
      if let symbol { Image(systemName: symbol).imageScale(.small) }
      Text(text)
    }
    .lineLimit(1)
    .modifier(CornerMark(tone: tone))
  }
}

extension Band {
  var tone: Tone {
    switch self {
    case .good: .good
    case .fair: .warning
    default: .bad
    }
  }
}

/// Holds on a cover of any color, and on a plain row.
private struct CornerMark: ViewModifier {
  let tone: Tone
  @Environment(\.colorScheme) private var scheme

  func body(content: Content) -> some View {
    let fill = tone.fill(dark: scheme == .dark)
    content
      .font(.app(.caption, .semibold))
      .foregroundStyle(fill == nil ? Color.primary : scheme == .dark && tone != .bad ? .black : .white)
      .padding(.horizontal, 7)
      .padding(.vertical, 2)
      .background(fill.map(AnyShapeStyle.init) ?? AnyShapeStyle(.background), in: .capsule)
      .overlay { Capsule().strokeBorder(.primary.opacity(0.25), lineWidth: 1) }
  }
}

/// Most of a list is still releasing: only the exceptions get a mark.
private struct StatusMark: View {
  let publication: Publication?

  var body: some View {
    if let publication, publication != .releasing {
      Image(systemName: publication.symbol)
        .font(.caption2.bold())
        .foregroundStyle(.white)
        .frame(width: 20, height: 20)
        .background(publication.color, in: .circle)
    }
  }
}

extension Publication {
  var symbol: String {
    switch self {
    case .finished: "flag.checkered"
    case .hiatus: "pause.fill"
    case .cancelled: "xmark"
    case .notyetreleased: "hourglass"
    default: "play.fill"
    }
  }

  var color: Color {
    switch self {
    case .finished: .purple
    case .hiatus: .orange
    case .cancelled: .red
    case .notyetreleased: .blue
    default: .green
    }
  }
}

/// The chapters to read, with a dot when only another source has more.
struct NewsMark: View {
  let manga: MangaItem

  @Environment(\.colorScheme) private var scheme

  var body: some View {
    if manga.scanning {
      ProgressView().controlSize(.small).padding(4).background(.background.opacity(0.9), in: .circle)
    } else if let unread = manga.unread?.intValue {
      let good = Tone.good.fill(dark: scheme == .dark) ?? .green
      HStack(spacing: 3) {
        Text(String(unread))
        if manga.ahead { Circle().fill(good).frame(width: 6, height: 6) }
      }
      .modifier(CornerMark(tone: unread == 0 ? .neutral : .good))
    }
  }
}

/// How many chapters are downloaded; the number goes when it is too long.
struct DownloadsMark: View {
  let count: Int32

  var body: some View {
    if count > 0 {
      HStack(spacing: 2) {
        Image(systemName: "arrow.down").imageScale(.small)
        if let text = DownloadsKt.badge(count: count) { Text(text) }
      }
      .modifier(CornerMark(tone: .info))
    }
  }
}

struct PickMark: View {
  let picked: Bool

  var body: some View {
    Image(systemName: picked ? "checkmark.circle.fill" : "circle")
      .font(.title2)
      .foregroundStyle(picked ? Accent.shared.ink : .white, picked ? AnyShapeStyle(.tint) : AnyShapeStyle(.white))
      .background(.black.opacity(0.35), in: .circle)
  }
}

struct MangaRow: View {
  let manga: MangaItem

  private var about: String {
    [manga.progress, manga.publication?.label].compactMap(\.self).joined(separator: " · ")
  }

  var body: some View {
    HStack(spacing: 12) {
      Cover(url: manga.cover, color: manga.color, height: 66)
        .frame(width: 44, height: 66)
        .clipShape(.rect(cornerRadius: 6))
      VStack(alignment: .leading, spacing: 4) {
        Text(manga.title).font(.app(.body, .semibold)).lineLimit(2)
        Text(about).font(.app(.callout)).foregroundStyle(.secondary).lineLimit(1)
      }
      Spacer(minLength: 0)
      DownloadsMark(count: manga.downloaded)
      NewsMark(manga: manga)
    }
    .accessibilityElement()
    .accessibilityLabel(manga.spoken)
  }
}

#if os(macOS)
  extension MangaCard {
    /// Of the tallest kind, for a grid whose rows are all the same.
    @MainActor static func height(width: CGFloat, title: TitlePosition) -> CGFloat {
      let cover = width * 1.5
      if title == .over { return cover }
      func line(_ style: NSFont.TextStyle) -> CGFloat { NSLayoutManager().defaultLineHeight(for: .app(style)) }
      let pill = title == .below ? 6 + line(.caption1) + 4 : 0
      return (cover + 6 + 2 * line(.callout) + pill + 6 + 4).rounded(.up)
    }
  }
#endif
