import Charts
import Shared
import SwiftUI

struct StatsFigures: View {
  let all: [Kpi]
  let compact: Bool

  var body: some View {
    let columns = compact ? 1 : 2
    Grid(horizontalSpacing: 10, verticalSpacing: 10) {
      ForEach(Array(stride(from: 0, to: all.count, by: columns)), id: \.self) { first in
        GridRow { ForEach(all[first..<min(first + columns, all.count)], id: \.kind) { Figure(kpi: $0) } }
      }
    }
  }
}

private struct Figure: View {
  let kpi: Kpi
  @Environment(\.colorScheme) private var scheme

  private var good: Color { Tone.good.fill(dark: scheme == .dark) ?? .green }

  var body: some View {
    StatsCard(spacing: 8) {
      HStack(spacing: 6) {
        Image(systemName: kpi.kind.symbol).font(.system(size: 13))
        Text(kpi.kind.title).font(.app(.subheadline)).lineLimit(1)
      }
      .foregroundStyle(.secondary)
      HStack(alignment: .firstTextBaseline, spacing: 3) {
        Text(kpi.value).font(.app(.title, .semibold)).lineLimit(1)
        if let unit = kpi.unit { Text(unit).font(.app(.caption)).foregroundStyle(.secondary).fixedSize() }
        Spacer(minLength: 0)
        if let note = kpi.note { Tinted(text: note, color: .secondary) }
        if let delta = kpi.delta {
          switch delta.trend {
          case .up: Tinted(text: "▲ \(delta.text)", color: good)
          case .down: Tinted(text: "▼ \(delta.text)", color: .red)
          default: Tinted(text: delta.text, color: .secondary)
          }
        }
      }
      if let bars = kpi.bars { spark(bars.map(\.doubleValue), kpi.kind == .finished ? good : Accent.shared.color) }
      if let strip = kpi.strip { cells(strip.map(\.boolValue)) }
    }
    .accessibilityElement()
    .accessibilityLabel(kpi.spoken)
  }

  /// A bar a day, for the shape alone.
  private func spark(_ values: [Double], _ color: Color) -> some View {
    let most = max(values.max() ?? 1, 1)
    return HStack(alignment: .bottom, spacing: 2) {
      ForEach(Array(values.enumerated()), id: \.offset) { _, value in
        RoundedRectangle(cornerRadius: 2).fill(value > 0 ? color : color.opacity(0.16))
          .frame(height: max(3, 28 * value / most))
      }
    }
    .frame(height: 28, alignment: .bottom)
  }

  private func cells(_ days: [Bool]) -> some View {
    HStack(spacing: days.count > 14 ? 1 : 3) {
      ForEach(Array(days.enumerated()), id: \.offset) { _, read in
        RoundedRectangle(cornerRadius: days.count > 14 ? 1.5 : 4)
          .fill(read ? AnyShapeStyle(.tint) : AnyShapeStyle(.tint.opacity(0.16)))
          .frame(height: 18)
      }
    }
    .frame(height: 28)
  }
}

extension KpiKind {
  fileprivate var symbol: String {
    switch self {
    case .chapters: "book.closed"
    case .days: "calendar"
    case .streak: "flame"
    default: "checkmark.circle"
    }
  }
}

/// Each day or week next to the one before it.
struct Chapters: View {
  let stats: PeriodStats
  let period: Period
  let compact: Bool
  /// The bars held or pointed at.
  @State private var held: String?

  var body: some View {
    StatsCard(spacing: 14) {
      HStack {
        Text("Chapters").font(.app(.headline, .semibold))
        Spacer()
        HStack(spacing: 10) {
          legend(1, compact ? "Now" : period.now)
          legend(Self.faint, compact ? "Before" : period.before)
        }
      }
      .accessibilityElement()
      .accessibilityLabel(stats.summary)
      .accessibilityAddTraits(.isHeader)
      chart
    }
  }

  private static let faint = 0.4

  private func legend(_ strength: Double, _ name: String) -> some View {
    HStack(spacing: 4) {
      Circle().fill(.tint.opacity(strength)).frame(width: 8, height: 8)
      Text(name).font(.app(.caption)).foregroundStyle(.secondary).fixedSize()
    }
  }

  private var chart: some View {
    let bars = Array(stats.bars.enumerated())
    let steps = Int(stats.steps)
    let color = Accent.shared.color
    return Chart {
      ForEach(bars, id: \.offset) { at, bar in
        BarMark(x: .value("Day", "\(at)"), y: .value("Chapters", bar.before), width: .ratio(0.8))
          .position(by: .value("When", "before")).foregroundStyle(color.opacity(Self.faint)).cornerRadius(4)
        BarMark(x: .value("Day", "\(at)"), y: .value("Chapters", bar.now), width: .ratio(0.8))
          .position(by: .value("When", "now")).foregroundStyle(color).cornerRadius(4)
      }
      if let held, let at = Int(held), stats.bars.indices.contains(at) {
        RuleMark(x: .value("Day", held)).foregroundStyle(.secondary.opacity(0.3))
          .annotation(position: .top, overflowResolution: .init(x: .fit(to: .chart), y: .fit(to: .chart))) {
            Text(stats.bars[at].spoken).font(.app(.caption)).padding(6)
              .background(.regularMaterial, in: .rect(cornerRadius: 8))
          }
      }
    }
    .chartXSelection(value: $held)
    .chartYScale(domain: 0...Int(stats.top))
    .chartYAxis {
      AxisMarks(position: .leading, values: (0...steps).map { Int(stats.top) * $0 / steps }) {
        AxisGridLine()
        AxisValueLabel().font(.app(.caption2))
      }
    }
    .chartXAxis {
      AxisMarks { mark in
        AxisValueLabel {
          if let at = mark.as(String.self).flatMap(Int.init), stats.bars.indices.contains(at) {
            Text(compact ? stats.bars[at].short_ : stats.bars[at].label).font(.app(.caption2))
          }
        }
      }
    }
    .frame(height: 180)
    .accessibilityElement()
    .accessibilityChildren {
      ForEach(bars, id: \.offset) { _, bar in Rectangle().accessibilityLabel(bar.spoken) }
    }
  }
}
