import Shared
import SwiftUI

/// A tap shows what it has inside or, without any, opens its manga.
struct ActivityRowView: View {
  let row: ActivityRow
  let activity: any ActivityMonitor
  let open: (Int32) -> Void
  let openSync: () -> Void

  var body: some View {
    HStack(spacing: 12) {
      if row.child {
        content.padding(.leading, 16)
      } else if let manga = row.manga?.int32Value {
        Button {
          if row.open == nil { open(manga) } else { toggle() }
        } label: {
          content.contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityValue(row.open.map { $0.boolValue ? "Expanded" : "Collapsed" } ?? "")
      } else if row.isSync {
        Button(action: openSync) {
          HStack {
            content
            Image(systemName: "chevron.right").imageScale(.small).foregroundStyle(.tertiary).accessibilityHidden(true)
          }
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
      } else {
        content
        #if os(iOS)
          ForEach(row.actions, id: \.label) { action in
            Button(app: action.short_) { act(action) }.buttonStyle(.borderless)
          }
        #endif
      }
      #if os(macOS)
        if hasMenu { RowMenu(title: "Actions for \(row.title)") { menu } }
      #endif
    }
    .contextMenu { if hasMenu { menu.labelStyle(.titleAndIcon) } }
    // Not `.destructive`, which takes the row away before anyone is asked.
    .swipeActions(allowsFullSwipe: false) {
      // Beside the row's own "Cancel" it would pass for it; the group's title has it too.
      ForEach(row.actions.reversed().filter { $0 != .cancelall }, id: \.label) { action in
        Button(action.short_, systemImage: action.symbol) { act(action) }.tint(action.destructive ? .red : .blue)
      }
    }
  }

  private var content: some View {
    HStack(spacing: 12) {
      if let place = row.place { Text("\(place)").font(.app(.subheadline, .medium)).foregroundStyle(.secondary) }
      if row.child {
        if let mark = row.marks.first {
          Image(systemName: mark.symbol).foregroundStyle(mark.color).frame(width: 24).accessibilityHidden(true)
        }
      } else if row.manga != nil {
        Cover(url: row.cover, color: nil, height: 48).frame(width: 34, height: 48).clipShape(.rect(cornerRadius: 6))
          .accessibilityHidden(true)
      }
      VStack(alignment: .leading, spacing: 4) {
        Text(row.title).font(row.child ? .app(.callout) : .app(.body, .medium)).lineLimit(1)
        if row.open == false, !row.marks.isEmpty { Marks(marks: row.marks) }
        if !row.line.isEmpty {
          Text(row.line).font(.app(.footnote))
            .foregroundStyle(row.problem ? AnyShapeStyle(.red) : AnyShapeStyle(.secondary))
        }
        if let progress = row.progress {
          // In a button it would be read as the bar alone; the line says how far it is.
          ProgressView(value: progress.doubleValue).accessibilityHidden(!row.child)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      if let open = row.open {
        Image(systemName: open.boolValue ? "chevron.up" : "chevron.down").imageScale(.small)
          .foregroundStyle(.secondary).accessibilityHidden(true)
      }
    }
  }

  private var hasMenu: Bool { !row.child && row.manga != nil || !row.actions.isEmpty }

  @ViewBuilder private var menu: some View {
    if !row.child, let manga = row.manga?.int32Value {
      Button("Open manga", systemImage: "book") { open(manga) }
      if let shown = row.open?.boolValue {
        let inside = row.marks.isEmpty ? "chapters" : "sources"
        Button(shown ? "Hide \(inside)" : "Show \(inside)", systemImage: shown ? "chevron.up" : "chevron.down") {
          toggle()
        }
      }
    }
    ForEach([false, true], id: \.self) { destructive in
      Section {
        ForEach(row.actions.filter { $0.destructive == destructive }, id: \.label) { action in
          Button(action.label, systemImage: action.symbol, role: destructive ? .destructive : nil) { act(action) }
        }
      }
    }
  }

  private func act(_ action: ActivityAction) { activity.act(action: action, row: row.id) }

  private func toggle() { withAnimation { activity.toggle(row: row.id) } }
}

/// How each source goes, at a glance; the line below says it in words.
private struct Marks: View {
  let marks: [SourceStep]

  var body: some View {
    HStack(spacing: 2) {
      // Those still to finish go last.
      let going = marks.filter { $0 == .waiting || $0 == .scanning }
      let done = marks.filter { $0 != .waiting && $0 != .scanning }
      ForEach(Array((done + going).enumerated()), id: \.offset) { Capsule().fill($1.color) }
    }
    .frame(height: 4)
    .accessibilityHidden(true)
  }
}

extension SourceStep {
  fileprivate var symbol: String {
    switch self {
    case .scanning: "sparkle.magnifyingglass"
    case .found: "checkmark.circle"
    case .nomatch: "questionmark.circle"
    case .error: "exclamationmark.circle"
    case .skipped: "hourglass"
    case .stopped: "stop.circle"
    default: "clock"
    }
  }

  fileprivate var color: Color {
    switch self {
    case .scanning: .blue
    case .found: .green
    case .error: .red
    case .skipped: .orange
    case .waiting: .gray.opacity(0.3)
    default: .gray
    }
  }
}

extension ActivityAction {
  fileprivate var symbol: String {
    switch self {
    case .stopmanga, .stopsource, .stopall: "stop.fill"
    case .scannext: "arrow.up.to.line"
    case .remove, .clear: "minus.circle"
    case .moveup: "arrow.up"
    case .pause, .pauseall: "pause"
    case .resume, .resumeall: "play"
    case .cancel, .cancelmanga, .cancelall: "xmark.circle"
    case .discard: "trash"
    default: "arrow.clockwise"
    }
  }
}
