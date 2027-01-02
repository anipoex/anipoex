import Shared
import SwiftUI

/// How the manga is doing there, and what can be done about it.
struct LinkRow: View {
  let model: TrackerModel
  let manga: MangaDetail
  let listed: Bool
  let onSignIn: () -> Void

  @State private var unlinking = false
  @Environment(\.colorScheme) private var scheme
  @Environment(\.openURL) private var openURL

  var body: some View {
    if let row = model.state.row(manga: manga.id, listed: listed) {
      Group {
        if let tap = row.tap {
          Button {
            act(tap, row)
          } label: {
            content(row, icon: "chevron.right")
          }.buttonStyle(.plain)
        } else {
          Menu {
            menu(row)
          } label: {
            content(row, icon: "ellipsis")
          }
          .menuStyle(.button).buttonStyle(.plain).menuIndicator(.hidden)
        }
      }
      .accessibilityLabel("MangaUpdates")
      .accessibilityValue(note ?? row.spoken)
      // What it is, not each minute that goes by.
      .onChange(of: row.kind) { say(row.spoken) }
      .onChange(of: note) { _, note in if let note { say(note) } }
      .alert(ask.title, isPresented: $unlinking) {
        Button(ask.confirm, role: .destructive) { model.tracker.unlink(manga: manga.id, remove: false) }
        if model.state.name != nil {
          Button(TrackerRowKt.UNLINK_AND_REMOVE, role: .destructive) {
            model.tracker.unlink(manga: manga.id, remove: true)
          }
        }
        Button(ask.cancel, role: .cancel) {}
      } message: {
        Text(ask.description_ ?? "")
      }
    }
  }

  private var note: String? { model.note(of: manga.id) }

  private var ask: Confirm { TrackerRowKt.unlinking(signedIn: model.state.name != nil) }

  private func content(_ row: TrackerRow, icon: String) -> some View {
    HStack(spacing: 12) {
      TrackerLogo(name: "mangaupdates", size: 24)
      VStack(alignment: .leading, spacing: 2) {
        Text("MangaUpdates").font(.app(.body, .medium))
        // "Sent 2m ago" gets old while it is open.
        TimelineView(.periodic(from: .now, by: 30)) { _ in
          Text(note ?? model.state.row(manga: manga.id, listed: listed)?.text ?? row.text)
            .font(.app(.subheadline)).foregroundStyle(tint(row)).multilineTextAlignment(.leading)
        }
        // The Mac reads each part of a menu's label as its own button.
        .accessibilityHidden(true)
      }
      Spacer(minLength: 0)
      Image(systemName: icon).foregroundStyle(.secondary).accessibilityHidden(true)
    }
    .padding(12)
    .background(.primary.opacity(0.06), in: .rect(cornerRadius: 16))
    .contentShape(.rect(cornerRadius: 16))
  }

  private func tint(_ row: TrackerRow) -> AnyShapeStyle {
    let tone = note == nil ? row.kind.tone : model.choice(of: manga.id)?.failed == true ? .bad : .neutral
    return tone.fill(dark: scheme == .dark).map(AnyShapeStyle.init) ?? AnyShapeStyle(.secondary)
  }

  private func menu(_ row: TrackerRow) -> some View {
    ForEach([false, true], id: \.self) { last in
      Section {
        ForEach(row.actions.filter { ($0 == .unlink) == last }, id: \.label) { action in
          Button(action.label, systemImage: action.symbol, role: last ? .destructive : nil) { act(action, row) }
        }
      }
    }
    .labelStyle(.titleAndIcon)
  }

  private func act(_ action: TrackerAction, _ row: TrackerRow) {
    switch action {
    case .signin: onSignIn()
    case .choose: model.tracker.choose(manga: manga.id, title: manga.title)
    case .sendnow: model.tracker.sendNow(manga: manga.id)
    case .open: if let page = row.page.flatMap(URL.init(string:)) { openURL(page) }
    case .change: model.tracker.openSearch(manga: manga.id, title: manga.title)
    default: unlinking = true
    }
  }

  private func say(_ what: String) { AccessibilityNotification.Announcement(what).post() }
}

extension TrackerAction {
  fileprivate var symbol: String {
    switch self {
    case .signin: "person.crop.circle"
    case .choose: "square.and.pencil"
    case .sendnow: "paperplane"
    case .open: "safari"
    case .change: "arrow.left.arrow.right"
    default: "xmark.circle"
    }
  }
}

extension View {
  /// Before a link is made: which side's values to keep, when they differ.
  func asksLink(_ model: TrackerModel, of manga: Int32) -> some View {
    let question = model.choice(of: manga)?.question
    return alert(
      question?.title ?? "", isPresented: Binding(get: { question != nil }, set: { _ in }), presenting: question
    ) { question in
      ForEach(question.options, id: \.label) { option in
        Button(option.label) { model.tracker.keep(mine: option.mine) }
      }
      Button("Cancel", role: .cancel) { model.tracker.closeChoice() }
    } message: {
      Text($0.text)
    }
  }
}
