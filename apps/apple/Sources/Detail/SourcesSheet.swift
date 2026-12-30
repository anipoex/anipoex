import Shared
import SwiftUI

/// Every source, the best to read from first; a tap chooses it and closes.
struct SourcesSheet: View {
  @Bindable var model: SourcesModel

  @State private var search = ""
  @State private var failed: SourceRow?
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let state = model.state
    let shown = state.find(name: search).sources
    NavigationStack {
      VStack(spacing: 0) {
        #if os(macOS)
          reading.frame(maxWidth: .infinity, alignment: .leading).padding(.horizontal, 16)
          TextField("Search sources", text: $search).textFieldStyle(.roundedBorder).padding(16)
        #endif
        if shown.isEmpty {
          let none = search.isEmpty
          EmptyPage(
            title: none ? "No sources installed" : "No sources found",
            message: none ? "Install an extension from the Extensions tab." : "No source has that name."
          ) {}
        } else {
          list(shown)
        }
      }
      #if os(iOS)
        .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search sources")
        .autocorrectionDisabled()
      #endif
      .sheetTitle("Sources (\(state.sources.count))")
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button(app: "Close") { dismiss() } } }
      .alert(
        "Couldn't read \(failed?.source.name ?? "")",
        isPresented: Binding(get: { failed != nil }, set: { if !$0 { failed = nil } }), presenting: failed
      ) { _ in
        Button("Close", role: .cancel) {}
      } message: {
        Text($0.error ?? "")
      }
    }
    .tell($model.problem, when: model.choosing)
    .onAppear { model.sources.loadIcons() }
    #if os(macOS)
      .frame(width: 460, height: 560)
    #else
      // An iPad's half is a card of two rows.
      .presentationDetents(UIDevice.current.userInterfaceIdiom == .pad ? [.large] : [.medium, .large])
    #endif
  }

  private var reading: some View {
    Text(model.state.reading).font(.app(.subheadline)).foregroundStyle(Color.secondary)
  }

  private func list(_ rows: [SourceRow]) -> some View {
    List {
      AppRows {
        Section {
          ForEach(rows, id: \.source.id) { row in
            SourceLine(row: row, model: model, failed: $failed) {
              model.sources.choose(source: row.source.id)
              dismiss()
            }
          }
        } header: {
          #if os(iOS)
            reading.textCase(nil)
          #endif
        }
      }
    }
    .font(nil)
    #if os(macOS)
      .listStyle(.inset)
    #endif
  }
}

private struct SourceLine: View {
  let row: SourceRow
  let model: SourcesModel
  @Binding var failed: SourceRow?
  let choose: () -> Void

  @Environment(\.openURL) private var openURL
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    Button(action: choose) {
      HStack(spacing: 12) {
        Avatar(
          name: row.source.baseName, url: row.source.icon, letters: row.source.initials,
          color: row.source.tint(dark: scheme == .dark), shape: AnyShape(.rect(cornerRadius: 9)))
        VStack(alignment: .leading, spacing: 4) {
          Text(row.source.baseName).font(.app(.body)).lineLimit(1)
          HStack(spacing: 6) {
            Badge(text: row.language)
            Badge(text: row.status.label, tone: row.status.tone)
            if let chapter = row.status.chapter { Badge(text: chapter) }
            if let age = row.status.age { Text("· \(age)").font(.app(.caption)).foregroundStyle(.secondary) }
          }
        }
        Spacer(minLength: 0)
        if row.chosen { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(.tint) }
      }
      .contentShape(.rect)
    }
    #if os(macOS)
      .buttonStyle(.plain)
    #else
      .foregroundStyle(Color(.label), Color(.secondaryLabel))
    #endif
    .accessibilityLabel(row.spoken)
    .accessibilityAddTraits(row.chosen ? .isSelected : [])
    .contextMenu { actions.labelStyle(.titleAndIcon) }
    .swipeActions(allowsFullSwipe: false) { website.tint(.blue) }
  }

  @ViewBuilder private var website: some View {
    if row.website {
      Button("Open website", systemImage: "safari") { model.openWebsite(row.source.id, with: openURL) }
    }
  }

  @ViewBuilder private var actions: some View {
    website
    if row.error != nil { Button("See error", systemImage: "exclamationmark.triangle") { failed = row } }
    if row.chosen { Button("Deselect", systemImage: "xmark.circle") { model.sources.deselect() } }
  }
}
