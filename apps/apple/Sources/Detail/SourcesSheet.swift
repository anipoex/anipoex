import Shared
import SwiftUI

/// Every source, the best to read from first; a tap chooses it and closes.
struct SourcesSheet: View {
  @Bindable var model: SourcesModel
  /// How many chapters are downloaded from each.
  let stored: [String: KotlinInt]

  @State private var search = ""
  /// The title to search, while one is.
  @State private var title = ""
  #if os(iOS)
    @State private var detent = PresentationDetent.medium
    @FocusState private var typing: Bool
  #endif
  @State private var failure: Failure?
  /// Waiting for the reason to leave it out.
  @State private var excluding: SourceRow?
  @State private var resetting: Confirm?
  @Environment(\.dismiss) private var dismiss
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  #if os(macOS)
    // Return presses whatever is `.primaryAction`.
    private static let aside = ToolbarItemPlacement.automatic
  #else
    private static let aside = ToolbarItemPlacement.primaryAction
  #endif

  var body: some View {
    let state = model.state
    let shown = state.find(name: search)
    let count = state.sources.count + state.excluded.count
    NavigationStack {
      VStack(spacing: 0) {
        #if os(macOS)
          status.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 16)
          if let query = state.title {
            HStack {
              TextField("Title to search", text: $title).textFieldStyle(.roundedBorder).onSubmit(submit)
              TitlesMenu(query: query, typed: $title, model: model).menuStyle(.borderlessButton).fixedSize()
            }
            .padding(16)
          } else {
            TextField("Search sources", text: $search).textFieldStyle(.roundedBorder).padding(16)
          }
        #endif
        if shown.sources.isEmpty && shown.excluded.isEmpty {
          EmptyPage(
            title: count == 0 ? "No sources installed" : "No sources found",
            message: count == 0 ? "Install an extension from the Extensions tab." : "No source has that name."
          ) {}
        } else {
          list(shown.sources, shown.excluded)
        }
      }
      #if os(iOS)
        .searchable(
          text: state.title == nil ? $search : $title, placement: .navigationBarDrawer(displayMode: .always),
          prompt: state.title == nil ? "Search sources" : "Title to search"
        )
        .searchFocused($typing)
        .autocorrectionDisabled()
        .onSubmit(of: .search, submit)
        // Cancel empties it, and until it has closed it ignores the title put back.
        .task(id: title.isEmpty && !typing) {
          await Task.yield()
          if title.isEmpty, !typing, let text = state.title?.text { title = text }
        }
      #endif
      // An iPhone cuts the count off beside a search's three buttons.
      .sheetTitle(state.title == nil ? "Sources (\(count))" : "Sources")
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button(app: "Close") { dismiss() } }
        if count > 0 {
          #if os(iOS)
            if let query = state.title {
              ToolbarItem(placement: Self.aside) { TitlesMenu(query: query, typed: $title, model: model) }
            }
          #endif
          ToolbarItem(placement: Self.aside) { SearchMenu(state: state, model: model) }
        }
        ToolbarItem(placement: Self.aside) {
          if state.scan != nil {
            ProgressView().controlSize(.small).accessibilityLabel(state.reading)
          } else if count > 0 {
            Button("Scan all sources", systemImage: "arrow.clockwise") { _ = model.sources.scan() }
              .labelStyle(.iconOnly)
              .help("Scan all sources")
          }
        }
      }
      .alert(
        "Couldn't read \(failure?.source.name ?? "")",
        isPresented: Binding(get: { failure != nil }, set: { if !$0 { failure = nil } }), presenting: failure
      ) { failure in
        Button(failure.excluded ? "Include" : "Rescan") {
          let id = failure.source.id
          _ = failure.excluded ? model.sources.include(source: id) : model.sources.rescan(source: id)
        }
        Button("Close", role: .cancel) {}
      } message: {
        Text($0.error)
      }
    }
    .modifier(UndoBar(said: $model.switched) { model.sources.undo() })
    .alert(
      "Exclude \(excluding?.source.name ?? "")",
      isPresented: Binding(get: { excluding != nil }, set: { if !$0 { excluding = nil } }), presenting: excluding
    ) { row in
      Reasons(row: row, model: model)
      Button("Cancel", role: .cancel) {}
    }
    .ask($resetting) { _ = model.sources.resetExcluded() }
    .offsetSheet(model, when: model.choosing)
    .tell($model.problem, when: model.choosing)
    .onAppear { model.sources.loadIcons() }
    .onChange(of: state.title?.text, initial: true) { _, text in
      title = text ?? ""
      #if os(iOS)
        // Half has no room for what is found.
        if text != nil { detent = .large }
      #endif
    }
    #if os(macOS)
      .frame(width: 460, height: 560)
    #else
      // An iPad's half is a card of two rows.
      .presentationDetents(
        UIDevice.current.userInterfaceIdiom == .pad ? [.large] : [.medium, .large], selection: $detent)
    #endif
  }

  /// An answered title goes on in the field; an empty one isn't searched.
  private func submit() {
    if model.state.title != nil { model.sources.searchTitle(title: title) }
  }

  private var status: some View {
    VStack(alignment: .leading, spacing: 8) {
      Text(model.state.reading).font(.app(.subheadline)).foregroundStyle(Color.secondary)
      if let scan = model.state.scan {
        ProgressView(value: Double(scan.done), total: Double(scan.total)).accessibilityHidden(true)
      }
      if let start = model.state.seasonStart { SeasonLine(start: start) }
    }
  }

  private func list(_ sources: [SourceRow], _ excluded: [ExcludedRow]) -> some View {
    List {
      AppRows {
        Section {
          if sources.isEmpty { Text("No sources").foregroundStyle(.secondary) }
          ForEach(sources, id: \.source.id) { row in
            SourceLine(
              row: row, stored: stored[row.source.id]?.int32Value ?? 0, model: model, failure: $failure,
              excluding: $excluding
            ) {
              model.sources.choose(source: row.source.id)
              dismiss()
            }
            if let rail = row.rail {
              TitleRail(source: row.source, rail: rail, scanning: row.scanning, model: model)
            }
          }
        } header: {
          VStack(alignment: .leading, spacing: 12) {
            #if os(iOS)
              status
            #endif
            SectionName(title: "Available", count: sources.count)
          }
          .textCase(nil)
        }
        if !excluded.isEmpty {
          Section {
            ForEach(excluded, id: \.source.id) { row in
              ExcludedLine(row: row, model: model, failure: $failure)
              if let rail = row.rail {
                TitleRail(source: row.source, rail: rail, scanning: row.scanning, model: model)
              }
            }
          } header: {
            HStack {
              SectionName(title: "Excluded", count: excluded.count)
              Spacer()
              RowMenu(title: "Excluded sources actions") { manage }
            }
            .textCase(nil)
          }
        }
      }
    }
    .font(nil)
    .animation(
      reduceMotion ? nil : .default,
      value: sources.map { "\($0.source.id) \($0.rail != nil)" } + excluded.map { "\($0.source.id) \($0.rail != nil)" }
    )
    #if os(macOS)
      .listStyle(.inset)
    #endif
  }

  @ViewBuilder private var manage: some View {
    let state = model.state
    let idle = state.excluded.filter { $0.rail == nil }.map(\.source.id)
    if idle.isEmpty {
      Button("Stop searching", systemImage: "minus.magnifyingglass") {
        for row in state.excluded { model.sources.stopTitles(source: row.source.id) }
      }
    } else {
      Button("Search titles", systemImage: "doc.text.magnifyingglass") { model.sources.searchTitles(sources: idle) }
    }
    if state.excluded.contains(where: { !$0.byHand }) {
      Button("Retry auto-excluded", systemImage: "arrow.clockwise") { _ = model.sources.retryExcluded() }
        .disabled(state.busy)
    }
    Button("Reset all", systemImage: "arrow.uturn.backward", role: .destructive) {
      resetting = SourcesKt.resettingExclusions()
    }
    .disabled(state.busy)
  }
}

/// Where this season starts in the chosen source; a tap says why.
private struct SeasonLine: View {
  let start: SeasonStart

  @State private var open = false
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    Button {
      open = true
    } label: {
      Label(start.line, systemImage: "info.circle").font(.app(.subheadline)).contentShape(.rect)
    }
    .buttonStyle(.plain)
    .foregroundStyle(Tone.warning.fill(dark: scheme == .dark) ?? .orange)
    .popover(isPresented: $open) {
      VStack(alignment: .leading, spacing: 12) {
        Text(start.text)
        Text(start.note).foregroundStyle(.secondary)
      }
      .font(.app(.subheadline))
      .fixedSize(horizontal: false, vertical: true)
      .frame(width: 280, alignment: .leading)
      .padding(16)
      .presentationCompactAdaptation(.popover)
    }
  }
}

/// Searches a title in many sources, for the user to choose the manga's page.
private struct SearchMenu: View {
  let state: SourcesState
  let model: SourcesModel

  var body: some View {
    let searching = state.title != nil
    Menu {
      Group {
        ForEach(state.presets, id: \.label) { preset in
          Button(preset.label, systemImage: "doc.text.magnifyingglass") {
            model.sources.searchTitles(sources: preset.sources)
          }
        }
        if let stop = state.stopSearching {
          Section {
            Button(stop, systemImage: "minus.magnifyingglass", role: .destructive) {
              model.sources.stopTitles(source: nil)
            }
          }
        }
      }
      .labelStyle(.titleAndIcon)
    } label: {
      Label("Search titles", systemImage: "doc.text.magnifyingglass").labelStyle(.iconOnly)
        .foregroundStyle(searching ? AnyShapeStyle(.tint) : AnyShapeStyle(.primary))
    }
    .menuIndicator(.hidden)
    .help("Search titles")
    .accessibilityAddTraits(searching ? .isSelected : [])
  }
}

/// The names the manga is known by, to search another.
private struct TitlesMenu: View {
  let query: TitleQuery
  @Binding var typed: String
  let model: SourcesModel

  var body: some View {
    Menu {
      ForEach(query.choices, id: \.self) { title in
        Toggle(title, isOn: Binding(get: { title == typed }, set: { _ in search(title) }))
      }
    } label: {
      Label("AniList titles", systemImage: "arrow.right.arrow.left").labelStyle(.iconOnly)
    }
    .menuIndicator(.hidden)
    .help("AniList titles")
  }

  private func search(_ title: String) {
    typed = title
    model.sources.searchTitle(title: title)
  }
}

/// For the menu of a source's row.
private struct SearchSource: View {
  let source: SourceItem
  let searching: Bool
  let model: SourcesModel

  var body: some View {
    if searching {
      Button("Stop searching \(source.baseName)", systemImage: "minus.magnifyingglass") {
        model.sources.stopTitles(source: source.id)
      }
    } else {
      Button("Search on \(source.baseName)", systemImage: "doc.text.magnifyingglass") {
        model.sources.searchTitles(sources: [source.id])
      }
    }
  }
}

/// What a source said, and the way to ask it again.
private struct Failure {
  let source: SourceItem
  let error: String
  var excluded = false
}

private struct SectionName: View {
  let title: String
  let count: Int

  var body: some View {
    Text("\(title) (\(count))").font(.app(.subheadline, .semibold)).accessibilityAddTraits(.isHeader)
  }
}

private struct SourceLine: View {
  let row: SourceRow
  let stored: Int32
  let model: SourcesModel
  @Binding var failure: Failure?
  @Binding var excluding: SourceRow?
  let choose: () -> Void

  var body: some View {
    Button(action: choose) {
      SourceCell(source: row.source, scanning: row.scanning) {
        Badge(text: row.language)
        if row.challenged { Image(systemName: "cloud.fill").font(.caption).foregroundStyle(.orange) }
        Badge(text: row.status.label, tone: row.status.tone)
        if let chapter = row.status.chapter { Badge(text: chapter) }
        DownloadsMark(count: stored)
        ForEach([row.status.age?.compact, row.earlier].compactMap { $0 }, id: \.self) {
          Text("· \($0)").font(.app(.caption)).foregroundStyle(.secondary).lineLimit(1)
        }
      } trailing: {
        if row.chosen { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(.tint) }
      }
    }
    #if os(macOS)
      .buttonStyle(.plain)
    #else
      .foregroundStyle(Color(.label), Color(.secondaryLabel))
    #endif
    .accessibilityLabel(stored == 0 ? row.spoken : "\(row.spoken), \(stored) downloaded")
    .accessibilityAddTraits(row.chosen ? .isSelected : [])
    .contextMenu { actions.labelStyle(.titleAndIcon) }
    .swipeActions(allowsFullSwipe: false) {
      read
      Website(title: "Website", source: row.source, exists: row.website, model: model).tint(.blue)
    }
    .swipeActions(edge: .leading, allowsFullSwipe: false) {
      // With the destructive role the row would go before a reason is picked.
      Button("Exclude", systemImage: "eye.slash") { excluding = row }.tint(.red)
    }
  }

  @ViewBuilder private var read: some View {
    let id = row.source.id
    if row.scanning {
      Button("Stop", systemImage: "xmark") { model.sources.stop(source: id) }
    } else {
      Button("Rescan", systemImage: "arrow.clockwise") { _ = model.sources.rescan(source: id) }
    }
  }

  @ViewBuilder private var actions: some View {
    read
    SearchSource(source: row.source, searching: row.rail != nil, model: model)
    Website(title: "Open website", source: row.source, exists: row.website, model: model)
    if let error = row.error {
      Button("See error", systemImage: "exclamationmark.circle") { failure = Failure(source: row.source, error: error) }
    }
    OffsetButton(row: row, model: model)
    if row.chosen { Button("Deselect", systemImage: "xmark.circle") { model.sources.deselect() } }
    Menu("Exclude", systemImage: "eye.slash") { Reasons(row: row, model: model) }
  }
}

private struct ExcludedLine: View {
  let row: ExcludedRow
  let model: SourcesModel
  @Binding var failure: Failure?

  var body: some View {
    SourceCell(source: row.source, scanning: row.scanning) {
      Badge(text: row.language)
      if row.scanning {
        Badge(text: row.scanningLabel)
      } else {
        Badge(text: row.reason.badge, tone: row.reason.tone)
        Badge(text: row.by)
      }
    } trailing: {
      if !row.scanning {
        Button(app: "Include", font: .app(.subheadline, .semibold)) { include() }
          .buttonStyle(.borderless)
          .foregroundStyle(.tint)
          .accessibilityLabel("Include \(row.source.name)")
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(row.spoken)
    .contextMenu { actions.labelStyle(.titleAndIcon) }
    .swipeActions(allowsFullSwipe: false) {
      Website(title: "Website", source: row.source, exists: row.website, model: model).tint(.blue)
    }
  }

  @ViewBuilder private var actions: some View {
    if row.scanning {
      Button("Stop", systemImage: "xmark") { model.sources.stop(source: row.source.id) }
    } else {
      Button("Include", systemImage: "arrow.uturn.backward", action: include)
    }
    SearchSource(source: row.source, searching: row.rail != nil, model: model)
    Website(title: "Open website", source: row.source, exists: row.website, model: model)
    if let error = row.error {
      Button("See error", systemImage: "exclamationmark.circle") {
        failure = Failure(source: row.source, error: error, excluded: true)
      }
    }
  }

  private func include() { _ = model.sources.include(source: row.source.id) }
}

/// What the rows of both sections share.
private struct SourceCell<Badges: View, Trailing: View>: View {
  let source: SourceItem
  let scanning: Bool
  @ViewBuilder let badges: Badges
  @ViewBuilder let trailing: Trailing

  @Environment(\.colorScheme) private var scheme

  var body: some View {
    HStack(spacing: 12) {
      Avatar(
        name: source.baseName, url: source.icon, letters: source.initials,
        color: source.tint(dark: scheme == .dark), shape: AnyShape(.rect(cornerRadius: 9))
      )
      .overlay {
        if scanning { ProgressView().controlSize(.small).padding(5).background(.background.opacity(0.9), in: .circle) }
      }
      VStack(alignment: .leading, spacing: 4) {
        Text(source.baseName).font(.app(.body)).lineLimit(1)
        HStack(spacing: 6) { badges }
      }
      Spacer(minLength: 0)
      trailing
    }
    .contentShape(.rect)
  }
}

private struct Website: View {
  let title: String
  let source: SourceItem
  let exists: Bool
  let model: SourcesModel

  @Environment(\.openURL) private var openURL

  var body: some View {
    if exists { Button(title, systemImage: "safari") { model.openWebsite(source.id, with: openURL) } }
  }
}

/// Why a source is left out, the likely reason first.
private struct Reasons: View {
  let row: SourceRow
  let model: SourcesModel

  var body: some View {
    ForEach(row.reasons, id: \.menu) { reason in
      Button(reason.menu, systemImage: reason.symbol, role: .destructive) {
        _ = model.sources.exclude(source: row.source.id, reason: reason)
      }
    }
    // A submenu doesn't take its menu's.
    .labelStyle(.titleAndIcon)
  }
}

extension Reason {
  fileprivate var symbol: String {
    switch self {
    case .behind: "hourglass"
    case .numbers: "exclamationmark.triangle"
    case .nomatch: "minus.magnifyingglass"
    case .error: "exclamationmark.circle"
    default: "eye.slash"
    }
  }
}
