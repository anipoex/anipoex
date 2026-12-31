import Observation
import Shared
import SwiftUI

@MainActor @Observable
final class StatsModel {
  @ObservationIgnored let stats: any Stats
  private(set) var state: StatsState

  init(stats: any Stats) {
    self.stats = stats
    state = stats.state.value as! StatsState
  }

  func look() -> () -> Void { WatchKt.look(stats) { [weak self] in self?.state = $0 } }
}

/// How much is read, against the days before.
struct StatsPage: View {
  let model: StatsModel
  let onOpen: @MainActor (Int32) -> Void
  @State private var narrow = false
  @Environment(\.dynamicTypeSize) private var letters
  #if os(iOS)
    @Environment(\.scenePhase) private var phase
  #endif

  var body: some View {
    let state = model.state
    // One figure a row, and short names.
    let compact = narrow || letters >= .xxLarge
    ScrollView {
      VStack(alignment: .leading, spacing: 16) {
        VStack(alignment: .leading, spacing: 12) {
          Text(state.stats?.range ?? " ").font(.app(.subheadline)).foregroundStyle(.secondary)
          Segments(name: "Period", labels: Period.entries.map(\.name), picked: period)
        }
        if let notice = state.notice {
          HStack {
            Text(notice).font(.app(.subheadline)).foregroundStyle(.secondary)
            Spacer()
            Button(app: "Try again", font: .app(.subheadline)) { model.stats.retry_() }
          }
        }
        if let stats = state.stats {
          StatsFigures(all: stats.kpis, compact: compact)
          Chapters(stats: stats, period: state.period, compact: compact)
        } else {
          Missing(failed: state.failed, title: "Couldn't load your reading") { model.stats.retry_() }
        }
        Genres(genres: state.genres, failed: state.failed, compact: compact) { model.stats.retry_() }
        if let recent = state.recent, !recent.isEmpty { Recent(rows: recent, compact: compact, onOpen: onOpen) }
        if state.listFailed { Missing(failed: true, title: "Couldn't load your list") { model.stats.retry_() } }
        if let page = state.page.flatMap(URL.init(string:)) {
          Link(destination: page) {
            Label("Full stats on AniList", systemImage: "arrow.up.right").font(.app(.body)).foregroundStyle(.tint)
          }
          .frame(maxWidth: .infinity)
        }
      }
      .padding(16)
      .frame(maxWidth: 672)
      .frame(maxWidth: .infinity)
    }
    .onGeometryChange(for: Bool.self, of: { $0.size.width < 340 }) { narrow = $0 }
    .modifier(WhileShown(start: model.look))
    .onAppear { model.stats.opened() }
    // Back in front it may be another day.
    #if os(macOS)
      .onReceive(NotificationCenter.default.publisher(for: NSApplication.didBecomeActiveNotification)) { _ in
        model.stats.opened()
      }
    #else
      .onChange(of: phase) { if phase == .active { model.stats.opened() } }
    #endif
  }

  private var period: Binding<Int?> {
    Binding(
      get: { Period.entries.firstIndex(of: model.state.period) },
      set: { if let at = $0 { model.stats.show(period: Period.entries[at]) } })
  }
}

private struct Missing: View {
  let failed: Bool
  let title: String
  let retry: @MainActor () -> Void

  var body: some View {
    Group {
      if failed {
        EmptyPage(title: title, message: "Check your connection.") {
          Button(app: "Try again", font: .app(.subheadline)) { retry() }
        }
      } else {
        ProgressView()
      }
    }
    .frame(maxWidth: .infinity, minHeight: 160)
  }
}

struct StatsCard<Content: View>: View {
  var spacing: CGFloat = 12
  @ViewBuilder let content: Content

  var body: some View {
    VStack(alignment: .leading, spacing: spacing) { content }
      .padding(16)
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
      .background(.fill.quaternary, in: .rect(cornerRadius: 22))
  }
}

private struct Genres: View {
  let genres: [GenreShare]?
  let failed: Bool
  let compact: Bool
  let retry: @MainActor () -> Void

  var body: some View {
    StatsCard(spacing: 14) {
      HStack {
        Text("Top genres").font(.app(.headline, .semibold))
        Spacer()
        Text(compact ? "All" : "All time").font(.app(.subheadline)).foregroundStyle(.secondary)
      }
      .accessibilityElement()
      .accessibilityLabel("Top genres, all time")
      .accessibilityAddTraits(.isHeader)
      if let genres {
        if genres.isEmpty { Text("No chapters read yet").foregroundStyle(.secondary) }
        ForEach(genres, id: \.name) { genre in
          VStack(alignment: .leading, spacing: 6) {
            HStack {
              Text(genre.name).lineLimit(1)
              Spacer()
              Text(genre.chapters).font(.app(.subheadline)).foregroundStyle(.secondary)
            }
            Capsule().fill(.quaternary).frame(height: 5).overlay(alignment: .leading) {
              GeometryReader { bar in Capsule().fill(.tint).frame(width: bar.size.width * genre.part) }
            }
            if let share = genre.share { Text(share).font(.app(.footnote)).foregroundStyle(.secondary) }
          }
          .accessibilityElement()
          .accessibilityLabel(genre.spoken)
        }
      } else {
        Missing(failed: failed, title: "Couldn't load your genres", retry: retry)
      }
    }
  }
}

private struct Recent: View {
  let rows: [RecentRow]
  let compact: Bool
  let onOpen: @MainActor (Int32) -> Void
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    VStack(alignment: .leading, spacing: 10) {
      Text("Recently updated").font(.app(.headline, .semibold)).accessibilityAddTraits(.isHeader)
      VStack(spacing: 0) {
        ForEach(rows, id: \.manga) { row in
          Button {
            onOpen(row.manga)
          } label: {
            label(row)
          }
          .buttonStyle(.plain)
          .accessibilityElement(children: .ignore)
          .accessibilityLabel(row.spoken)
          .accessibilityAddTraits(.isButton)
          .accessibilityAction { onOpen(row.manga) }
          if row.manga != rows.last?.manga { Divider().padding(.leading, 66) }
        }
      }
      .background(.fill.quaternary, in: .rect(cornerRadius: 22))
    }
  }

  private func label(_ row: RecentRow) -> some View {
    let tone = row.tone.map { $0.fill(dark: scheme == .dark) ?? .secondary } ?? Accent.shared.color
    let status = Tinted(text: row.status.label, color: tone)
    return HStack(spacing: 12) {
      Cover(url: row.cover, color: nil, height: 54).frame(width: 38, height: 54).clipShape(.rect(cornerRadius: 8))
      VStack(alignment: .leading, spacing: 4) {
        Text(row.title).font(.app(.body, .medium)).lineLimit(1)
        Text(row.detail).font(.app(.footnote)).foregroundStyle(.secondary).lineLimit(1)
        if compact { status }
      }
      Spacer(minLength: 0)
      if !compact { status }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 10)
    .contentShape(.rect)
  }
}

struct Tinted: View {
  let text: String
  let color: Color

  var body: some View {
    // Over its own wash, the plain color falls to 2:1; this much ink leaves 5:1.
    Text(text).font(.app(.caption, .semibold)).foregroundStyle(color.mix(with: .primary, by: 0.35)).fixedSize()
      .padding(.horizontal, 7)
      .padding(.vertical, 2)
      .background(color.opacity(0.16), in: .rect(cornerRadius: 8))
  }
}
