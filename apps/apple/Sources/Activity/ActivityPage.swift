import Shared
import SwiftUI

/// All that runs or waits: scans, downloads, changes and syncs.
struct ActivityPage: View {
  let app: AppModel

  var body: some View {
    let model = app.settings
    let state = model.state
    Group {
      if state.empty == .all {
        EmptyPage(title: "All caught up", message: "Scans, downloads and changes waiting to be sent show up here.") {
          Button(app: "Scan Reading", font: .app(.subheadline)) {
            app.library.scan.start(everything: false, manga: nil)
          }
        }
        #if os(iOS)
          .background(Color(.systemGroupedBackground))
        #endif
      } else {
        list(state)
      }
    }
    .toolbar {
      if state.scanning {
        ToolbarItem {
          Button(ActivityAction.stopall.label, systemImage: "stop.fill") {
            model.activity.act(action: .stopall, row: nil)
          }
          .help(ActivityAction.stopall.label)
        }
      }
      if state.empty != .all { ToolbarItem { ActivityFilterMenu(state: state, activity: model.activity) } }
    }
    .modifier(WhileShown(start: model.watchActivity))
    .ask(Bindable(model).asking) {
      model.activity.answer(yes: false)
    } onConfirm: {
      model.activity.answer(yes: true)
    }
  }

  private func list(_ state: ActivityState) -> some View {
    let activity = app.settings.activity
    return List {
      AppRows {
        if let status = state.status { StatusSection(status: status, activity: activity) }
        ForEach(state.groups, id: \.section) { group in
          Section {
            ForEach(group.rows, id: \.id) { row in
              ActivityRowView(row: row, act: { act($0, row) }, toggle: { activity.toggle(row: row.id) }, open: open) {
                app.settings.path.append(.page(.sync))
              }
            }
          } header: {
            GroupTitle(group: group, activity: activity)
          } footer: {
            #if os(iOS)
              if let hint = group.section.hint { Text(hint).font(.app(.footnote)) }
            #endif
          }
        }
        if state.empty == .filter {
          Text("Nothing under this filter runs or waits.").foregroundStyle(.secondary)
            .frame(maxWidth: .infinity).listRowSeparator(.hidden).listRowBackground(Color.clear)
        }
      }
    }
    .font(nil)
    #if os(macOS)
      .listStyle(.inset)
    #endif
    .animation(.default, value: state.groups.map(\.section))
  }

  private func open(_ manga: Int32) {
    // One left open in the library would come up over this manga.
    app.reader.close()
    app.settings.manga = manga
  }

  private func act(_ action: ActivityAction, _ row: ActivityRow) {
    switch action {
    case .signin: app.tracker.signingIn = true
    case .choose:
      guard let manga = row.manga?.int32Value else { return }
      open(manga)
      app.tracker.asked = manga
    default: app.settings.activity.act(action: action, row: row.id)
    }
  }
}

private struct ActivityFilterMenu: View {
  /// Handed over: an open or closed Mac menu doesn't see the model change.
  let state: ActivityState
  let activity: any ActivityMonitor

  var body: some View {
    let on = state.filter != .all
    let counts = state.counts
    Menu {
      Picker("Filter", selection: Binding(get: { state.filter }, set: { activity.filter(filter: $0) })) {
        ForEach(ActivityFilter.entries, id: \.title) { filter in
          let count = counts[filter]?.intValue ?? 0
          Text(count == 0 ? filter.title : "\(filter.title) · \(count)").tag(filter)
        }
      }
      .pickerStyle(.inline).labelsHidden()
    } label: {
      Label(
        on ? "Filter, \(state.filter.title)" : "Filter",
        systemImage: on ? "line.3.horizontal.decrease.circle.fill" : "line.3.horizontal.decrease")
    }
    .menuIndicator(.hidden)
    .help("Filter")
  }
}

/// The most pressing of it all.
private struct StatusSection: View {
  let status: ActivityStatus
  let activity: any ActivityMonitor

  var body: some View {
    Section {
      HStack(alignment: .top, spacing: 12) {
        Image(systemName: status.kind.symbol).foregroundStyle(.tint).frame(width: 24).accessibilityHidden(true)
        VStack(alignment: .leading, spacing: 4) {
          Text(status.title).font(.app(.body, .semibold))
          Group {
            Text(status.line)
            if let started = status.started { Text(started) }
          }
          .font(.app(.footnote)).foregroundStyle(.secondary)
          if let progress = status.progress { ProgressView(value: progress.doubleValue) }
        }
        .accessibilityElement(children: .combine)
        if let action = status.action {
          Button(app: action.short_) { activity.act(action: action, row: nil) }.buttonStyle(.borderless)
        }
      }
      ForEach(status.figures, id: \.label) { figure in
        LabeledContent(figure.label) { Text("\(figure.count)").monospacedDigit() }
      }
    }
    .onChange(of: status.title) { AccessibilityNotification.Announcement(status.title).post() }
  }
}

private struct GroupTitle: View {
  let group: ActivityGroup
  let activity: any ActivityMonitor

  var body: some View {
    VStack(alignment: .leading, spacing: 2) {
      HStack(spacing: 16) {
        Text(group.title).font(.app(.subheadline, .semibold)).accessibilityAddTraits(.isHeader)
        Spacer()
        ForEach(group.actions, id: \.label) { action in
          Button(app: action.short_, role: action.destructive ? .destructive : nil, font: .app(.subheadline)) {
            activity.act(action: action, row: nil)
          }
          .buttonStyle(.borderless)
          .accessibilityLabel(action.label)
        }
      }
      if let note = group.section.note { Text(note).font(.app(.caption)).foregroundStyle(.secondary) }
    }
    .textCase(nil)
  }
}

extension StatusKind {
  fileprivate var symbol: String {
    switch self {
    case .offline: "wifi.slash"
    case .sending: "paperplane"
    case .paused: "pause"
    default: "sparkle.magnifyingglass"
    }
  }
}

#if os(iOS)
  extension ActivitySection {
    fileprivate var hint: String? {
      switch self {
      case .entries: "Swipe a change to discard it."
      case .unsent: "Swipe a change to retry or discard it."
      default: nil
      }
    }
  }
#endif
