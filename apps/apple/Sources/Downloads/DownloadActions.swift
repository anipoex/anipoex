import Shared
import SwiftUI

/// What a menu or a swipe offers, about a chapter when there is one.
struct DownloadButtons: View {
  let actions: [DownloadAction]
  let downloads: any Downloads
  var chapter: String?

  var body: some View {
    ForEach(actions, id: \.label) { action in
      Button(action.label, systemImage: action.symbol, role: action.destructive ? .destructive : nil) {
        downloads.act(action: action, chapter: chapter)
      }
    }
  }
}

/// For many manga, each from its own source.
struct BatchDownloads: View {
  let manga: Set<KotlinInt>
  let stored: Bool
  let downloads: any Downloads

  var body: some View {
    ForEach(PicksKt.batchPicks, id: \.label) { pick in
      Button(pick.label, systemImage: "arrow.down.circle") { _ = downloads.download(manga: manga, pick: pick) }
    }
    if stored {
      Button("Delete downloads", systemImage: "trash", role: .destructive) { downloads.delete(manga: manga) }
    }
  }
}

/// For the manga that is open.
struct DownloadsMenu: View {
  let manga: Int32
  /// Handed over: an open or closed Mac menu doesn't see the model change.
  let state: DownloadsState
  let downloads: any Downloads

  var body: some View {
    Menu {
      Group {
        Section("Download") {
          ForEach(DownloadPick.entries, id: \.label) { pick in
            Button(pick.label, systemImage: "arrow.down.circle") {
              _ = downloads.download(manga: [KotlinInt(int: manga)], pick: pick)
            }
            .disabled(!state.has(pick: pick))
          }
        }
        Section { DownloadButtons(actions: state.actions, downloads: downloads) }
      }
      .labelStyle(.titleAndIcon)
    } label: {
      Label("Download chapters", systemImage: "arrow.down.circle").labelStyle(.iconOnly)
        #if os(iOS)
          .font(.body).frame(width: 36, height: 36).contentShape(.rect.inset(by: -4))
        #endif
    }
    #if os(macOS)
      .menuStyle(.button).buttonStyle(.bordered).menuIndicator(.hidden)
    #else
      .buttonStyle(.plain).foregroundStyle(.secondary).modifier(GlassCapsule())
    #endif
    .fixedSize()
    .help("Download chapters")
  }
}

/// How a chapter's download goes: nothing for one that has none.
struct DownloadStatusIcon: View {
  let chapter: String
  let mark: DownloadMark
  let model: DownloadsModel

  var body: some View {
    switch mark.status {
    case .queued: Image(systemName: "clock").foregroundStyle(.secondary)
    case .running: ring(model.progress[chapter]?.doubleValue ?? 0, symbol: "pause.fill")
    case .paused: ring(mark.done, symbol: "play.fill")
    case .failed: Image(systemName: "exclamationmark.circle").foregroundStyle(.red)
    case .here: Image(systemName: "arrow.down.circle.fill").foregroundStyle(.tint)
    case .cloud: Image(systemName: "icloud").foregroundStyle(.secondary)
    default: EmptyView()
    }
  }

  /// On a Mac it is a button, so it shows what a click does.
  private func ring(_ done: Double, symbol: String) -> some View {
    ZStack {
      Circle().stroke(.quaternary, lineWidth: 2.5)
      Circle().trim(from: 0, to: done).stroke(.tint, style: StrokeStyle(lineWidth: 2.5, lineCap: .round))
        .rotationEffect(.degrees(-90))
        .animation(.easeOut, value: done)
      #if os(macOS)
        Image(systemName: symbol).font(.system(size: 7))
      #else
        if mark.status == .paused { Image(systemName: "pause.fill").font(.system(size: 7)) }
      #endif
    }
    .frame(width: 18, height: 18)
  }
}

#if os(macOS)
  /// Does the first of a chapter's actions, or opens the menu of one that is downloaded.
  struct DownloadControl: View {
    let chapter: ChapterRow
    let mark: DownloadMark
    let model: DownloadsModel

    var body: some View {
      let status = mark.status
      Group {
        if status == .here || status == .cloud {
          Menu {
            DownloadButtons(actions: status.actions, downloads: model.downloads, chapter: chapter.id)
              .labelStyle(.titleAndIcon)
          } label: {
            icon
          }
          .menuStyle(.button).menuIndicator(.hidden)
        } else if let action = status.actions.first {
          Button {
            model.downloads.act(action: action, chapter: chapter.id)
          } label: {
            icon
          }
          .help(mark.problem ?? action.label)
        }
      }
      .buttonStyle(.borderless)
      .accessibilityLabel(status.spoken(title: chapter.title))
    }

    private var icon: some View {
      Group {
        if mark.status == .none {
          Image(systemName: "arrow.down.circle").foregroundStyle(.secondary)
        } else {
          DownloadStatusIcon(chapter: chapter.id, mark: mark, model: model)
        }
      }
      .frame(width: 24, height: 24)
      .contentShape(.rect)
    }
  }
#endif

extension DownloadAction {
  var symbol: String {
    switch self {
    case .download: "arrow.down.circle"
    case .pause, .pauseall: "pause"
    case .resume, .resumeall: "play"
    case .retry, .retryfailed: "arrow.clockwise"
    case .delete_, .deleteall: "trash"
    default: "xmark.circle"
    }
  }
}
