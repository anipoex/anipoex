import Shared
import SwiftUI

/// The chapters of the chosen source, in its order. As in `CommunityRows`, the
/// rows have a section of their own.
struct ChapterRows: View {
  let model: SourcesModel
  let reader: ReaderModel
  let downloads: DownloadsModel
  let manga: Int32
  /// How many AniList says there are.
  let total: KotlinInt?

  var body: some View {
    let state = model.state
    let read = state.progress
    Section {
      HStack(spacing: 12) {
        Text(state.counted(total: total)).font(.app(.caption)).foregroundStyle(.secondary).lineLimit(1)
          .layoutPriority(2)
        Spacer(minLength: 0)
        if state.chosen != nil {
          DownloadsMenu(manga: manga, state: downloads.state, downloads: downloads.downloads)
        }
        SourceControl(model: model).layoutPriority(1)
      }
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
    }
    SeasonGroup(title: "Next season", chapters: model.next, read: false, reader: reader, downloads: downloads)
    Section {
      ForEach(model.chapters, id: \.id) {
        ChapterLine(
          chapter: $0, read: ChaptersKt.isRead(progress: read, number: $0.number), reader: reader,
          downloads: downloads, resume: reader.resume)
      }
    }
    SeasonGroup(title: "Earlier seasons", chapters: model.earlier, read: true, reader: reader, downloads: downloads)
    Section {
      Group {
        if let notice = state.notice {
          EmptyPage(title: notice.title, message: notice.description_) {
            if let label = notice.search, let chosen = state.chosen {
              Button(app: label, font: .app(.subheadline)) {
                model.sources.searchTitles(sources: [chosen.id])
                model.choosing = true
              }
            }
            if let remedy = notice.remedy {
              let button = Button(app: remedy.label, font: .app(.subheadline)) { fix(remedy) }
              if notice.search == nil { button } else { button.buttonStyle(.borderless) }
            }
          }
        } else if state.loading {
          // Tall: a shorter page would scroll back when its tab changes.
          ProgressView().padding(16).frame(maxWidth: .infinity, minHeight: 600, alignment: .top)
            .accessibilityLabel("Loading chapters")
        }
      }
      .listRowBackground(Color.clear)
      .listRowSeparator(.hidden)
    }
  }

  private func fix(_ remedy: Remedy) {
    if remedy == .retry { _ = model.sources.refresh() } else { model.choosing = true }
  }
}

/// Another season's on the same page, under a row that opens them.
private struct SeasonGroup: View {
  let title: String
  let chapters: [ChapterRow]
  let read: Bool
  let reader: ReaderModel
  let downloads: DownloadsModel

  @State private var open = false

  var body: some View {
    if !chapters.isEmpty {
      Section {
        Button {
          withAnimation { open.toggle() }
        } label: {
          HStack(spacing: 8) {
            Text(title).font(.app(.callout))
            Badge(text: "\(chapters.count)")
            Spacer(minLength: 0)
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(.secondary)
              .rotationEffect(.degrees(open ? 90 : 0))
          }
          .padding(.vertical, 4)
          .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("\(title), \(chapters.count)")
        .accessibilityValue(open ? "Expanded" : "Collapsed")
        .accessibilityAddTraits(.isHeader)
        .listRowBackground(Color.detailRow)
        if open {
          ForEach(chapters, id: \.id) {
            ChapterLine(chapter: $0, read: read, reader: reader, downloads: downloads)
          }
        }
      }
      #if os(iOS)
        .listSectionSpacing(8)
      #endif
    }
  }
}

/// A tap opens it; a long press or a right click, its menu.
private struct ChapterLine: View {
  let chapter: ChapterRow
  let read: Bool
  let reader: ReaderModel
  let downloads: DownloadsModel
  var resume: Resume?

  var body: some View {
    let page = resume?.reading == chapter.id ? resume?.page : nil
    let mark = downloads.marks[chapter.id] ?? DownloadMark(status: .none, done: 0, problem: nil)
    HStack(spacing: 8) {
      row(page, mark)
      #if os(macOS)
        DownloadControl(chapter: chapter, mark: mark, model: downloads)
      #endif
    }
    .listRowBackground(Color.detailRow)
    .contextMenu {
      Group {
        if page != nil {
          Section { Button("Clear page progress", systemImage: "xmark.circle") { reader.reader.clearPage() } }
        }
        Section(mark.problem ?? "") { buttons(mark.status.actions) }
        Section { buttons(mark.status.more) }
      }
      .labelStyle(.titleAndIcon)
    }
    .swipeActions(allowsFullSwipe: false) {
      ForEach(mark.status.actions, id: \.label) { action in
        // With the destructive role the row would go before it is confirmed.
        Button(action.short_, systemImage: action.symbol) {
          downloads.downloads.act(action: action, chapter: chapter.id)
        }
        .tint(action.destructive ? .red : action == .cancel ? .gray : .blue)
      }
    }
  }

  private func buttons(_ actions: [DownloadAction]) -> some View {
    DownloadButtons(actions: actions, downloads: downloads.downloads, chapter: chapter.id)
  }

  private func row(_ page: String?, _ mark: DownloadMark) -> some View {
    let about = [chapter.date, page ?? ""].filter { !$0.isEmpty }.joined(separator: " · ")
    return Button {
      reader.reader.open(chapter: chapter.id)
    } label: {
      HStack(spacing: 8) {
        VStack(alignment: .leading, spacing: 2) {
          HStack(spacing: 6) {
            if read { Image(systemName: "checkmark").font(.caption).foregroundStyle(.tint).accessibilityLabel("Read") }
            Text(chapter.title).font(.app(.callout)).lineLimit(1)
          }
          if !about.isEmpty { Text(about).font(.app(.caption)).foregroundStyle(.secondary) }
        }
        .opacity(read ? 0.64 : 1)
        Spacer(minLength: 0)
        if resume?.chapter?.id == chapter.id { Badge(text: "Next", tone: .good) }
        #if os(iOS)
          if mark.status != .none {
            DownloadStatusIcon(chapter: chapter.id, mark: mark, model: downloads)
              .accessibilityElement().accessibilityLabel(mark.status.label)
          }
        #endif
      }
      .padding(.vertical, 4)
      .contentShape(.rect)
    }
    .buttonStyle(.plain)
  }
}

/// Its name opens every source; the arrow, a menu to change in one step.
private struct SourceControl: View {
  let model: SourcesModel

  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let name = model.state.chosen?.name ?? "Source"
    #if os(macOS)
      Menu {
        SourceMenu(state: model.state, model: model)
      } label: {
        Text(name).font(.app(.body))
      } primaryAction: {
        model.choosing = true
      }
      .menuStyle(.button)
      .buttonStyle(.bordered)
      .fixedSize()
      .overlay(alignment: .topTrailing) { dot.offset(x: 2, y: -2) }
      .accessibilityLabel("\(name), \(model.state.switchLabel)")
    #else
      HStack(spacing: 0) {
        Button {
          model.choosing = true
        } label: {
          Text(name).font(.app(.subheadline)).lineLimit(1).padding(.leading, 14).padding(.trailing, 8)
            .frame(minHeight: 36).contentShape(.rect.inset(by: -4))
        }
        .buttonStyle(.plain)
        .accessibilityHint("Shows every source")
        Divider().frame(height: 16)
        Menu {
          SourceMenu(state: model.state, model: model)
        } label: {
          Image(systemName: "chevron.down").font(.footnote.weight(.semibold))
            .overlay(alignment: .topTrailing) { dot.offset(x: 5, y: -5) }
            .frame(minWidth: 40, minHeight: 36).contentShape(.rect.inset(by: -4))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(model.state.switchLabel)
      }
      .foregroundStyle(.secondary)
      .modifier(GlassCapsule())
    #endif
  }

  @ViewBuilder private var dot: some View {
    if model.state.ahead > 0, let good = Tone.good.fill(dark: scheme == .dark) {
      Circle().fill(good).frame(width: 7, height: 7).allowsHitTesting(false).accessibilityHidden(true)
    }
  }
}

private struct SourceMenu: View {
  /// Handed over: an open or closed Mac menu doesn't see the model change.
  let state: SourcesState
  let model: SourcesModel

  @Environment(\.openURL) private var openURL

  var body: some View {
    let chosen = state.sources.first(where: \.chosen)
    Group {
      if let chosen {
        Section {
          Button("Refresh", systemImage: "arrow.clockwise") { _ = model.sources.refresh() }
          if chosen.website {
            Button("Open website", systemImage: "safari") { model.openWebsite(chosen.source.id, with: openURL) }
          }
          OffsetButton(row: chosen, model: model)
        }
      }
      Section("Switch to") {
        if state.switches.isEmpty {
          Button(chosen == nil ? "No source matched" : "No other source matched") {}.disabled(true)
        }
        ForEach(state.switches, id: \.source.id) { other in
          Button {
            model.sources.switchTo(source: other.source.id)
          } label: {
            Text(other.source.name)
            Text(other.unread > 0 ? "\(other.chapter) · +\(other.unread)" : other.chapter)
          }
          .accessibilityLabel("\(other.source.name), \(other.spoken)")
        }
      }
      Section { Button("More sources…", systemImage: "puzzlepiece.extension") { model.choosing = true } }
    }
    .labelStyle(.titleAndIcon)
  }
}
