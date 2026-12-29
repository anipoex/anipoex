import Shared
import SwiftUI

struct ExtensionsPage: View {
  @Bindable var model: ExtensionsModel
  #if os(iOS)
    @Environment(\.horizontalSizeClass) private var width
  #endif

  var body: some View {
    NavigationStack {
      content
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .modifier(Search(model: model, prompt: "Search extensions"))
        .toolbar {
          ToolbarItem { ExtensionFilterMenu(model: model) }
          ToolbarItem { Button("Repositories", systemImage: "shippingbox") { model.managing = true } }
        }
        .pageTitle("Extensions")
        .ask(
          Binding(
            get: { model.leaving.map(ExtensionKt.uninstalling(extension:)) },
            set: { if $0 == nil { model.leaving = nil } })
        ) {
          if let item = model.leaving { _ = model.catalog.uninstall(pkg: item.pkg) }
        }
    }
    .onAppear { model.opened() }
  }

  @ViewBuilder private var content: some View {
    let state = model.state
    let sections = state.sections(filter: model.filter, language: model.language, search: model.query)
    Group {
      if !sections.isEmpty {
        list(sections)
      } else if state.loading {
        ProgressView().accessibilityLabel("Loading extensions")
      } else {
        #if os(iOS)
          // Only what scrolls can be pulled to refresh.
          ScrollView { nothing.containerRelativeFrame(.vertical) }
        #else
          nothing
        #endif
      }
    }
    #if os(iOS)
      .refreshable { await model.refresh() }
    #endif
  }

  @ViewBuilder private func list(_ sections: [ExtensionSection]) -> some View {
    #if os(iOS)
      if width == .compact {
        List {
          ForEach(sections, id: \.title) { section in
            Section {
              ForEach(section.extensions, id: \.pkg) { item in
                ExtensionRow(item: item, model: model)
                  .swipeActions(allowsFullSwipe: false) {
                    if item.installed, item.operation == nil {
                      // Not `.destructive`, which takes the row away before asking.
                      Button("Uninstall", systemImage: "trash") { model.leaving = item }.tint(.red)
                    }
                  }
              }
            } header: {
              ExtensionsTitle(section: section, model: model)
            }
          }
          if model.state.loading { loading }
        }
        .id(question)
      } else {
        grid(sections)
      }
    #else
      GeometryReader { page in
        ExtensionGrid(sections: sections, model: model, question: question, bar: page.safeAreaInsets.top)
          .ignoresSafeArea(edges: .top)
      }
      .safeAreaInset(edge: .bottom, spacing: 0) { if model.state.loading { loading } }
    #endif
  }

  #if os(iOS)
    private func grid(_ sections: [ExtensionSection]) -> some View {
      ScrollView {
        LazyVGrid(
          columns: [GridItem(.adaptive(minimum: ExtensionCard.minWidth), spacing: ExtensionCard.gap)],
          spacing: ExtensionCard.gap
        ) {
          ForEach(sections, id: \.title) { section in
            Section {
              ForEach(section.extensions, id: \.pkg) { ExtensionCard(item: $0, model: model) }
            } header: {
              ExtensionsTitle(section: section, model: model).frame(height: 44)
            }
          }
        }
        .padding([.horizontal, .bottom], 16)
        if model.state.loading { loading }
      }
      // Another question starts at the top.
      .id(question)
    }
  #endif

  private var question: [String?] { [model.filter.name, model.language, model.query] }

  private var loading: some View {
    ProgressView().frame(maxWidth: .infinity).padding().accessibilityLabel("Loading extensions")
  }

  @ViewBuilder private var nothing: some View {
    if model.state.repos.isEmpty, model.state.extensions.isEmpty {
      EmptyPage(title: "No repositories", message: "Add an extension repository to browse extensions.") {
        Button(app: "Add a repository", font: .app(.subheadline)) { model.managing = true }
      }
    } else {
      let current = model.filter == .updates && model.language == nil && model.query.isEmpty
      EmptyPage(
        title: "Nothing here", message: current ? "Every extension is up to date." : "No extensions match this filter."
      ) {
        Button(app: "Clear filters", font: .app(.subheadline)) { model.clear() }
      }
    }
  }
}

struct ExtensionsTitle: View {
  let section: ExtensionSection
  let model: ExtensionsModel

  var body: some View {
    HStack {
      Text("\(section.title) · \(section.extensions.count)").font(.app(.headline, .bold))
        .accessibilityAddTraits(.isHeader)
      Spacer()
      if section.extensions.contains(where: { $0.hasUpdate && $0.operation == nil }) {
        Button("Update all") { _ = model.catalog.updateAll() }.buttonStyle(.borderless)
      }
    }
    .textCase(nil)
  }
}

private struct ExtensionFilterMenu: View {
  @Bindable var model: ExtensionsModel

  var body: some View {
    Menu {
      Group {
        Picker("Show", selection: $model.filter) {
          ForEach(ExtensionFilter.entries, id: \.name) { Label($0.name, systemImage: $0.symbol).tag($0) }
        }
        .pickerStyle(.inline)
        Picker("Language", systemImage: "globe", selection: $model.language) {
          Text("Your languages").tag(String?.none)
          Text("All languages").tag(String?.some(LanguageKt.ALL_LANGUAGES))
          Divider()
          ForEach(model.state.choices, id: \.code) { Text($0.name).tag(String?.some($0.code)) }
        }
        .pickerStyle(.menu)
        if !model.unfiltered {
          Divider()
          Button("Clear filters", systemImage: "xmark") { model.clear() }
        }
      }
      .labelStyle(.titleAndIcon)
    } label: {
      Label(
        model.unfiltered ? "Filter" : "Filter, on",
        systemImage: model.unfiltered ? "line.3.horizontal.decrease" : "line.3.horizontal.decrease.circle.fill")
    }
    .menuIndicator(.hidden)
    .help("Filter")
  }
}

extension ExtensionFilter {
  fileprivate var symbol: String {
    switch self {
    case .installed: "checkmark.circle"
    case .available: "arrow.down.circle"
    case .updates: "arrow.clockwise.circle"
    default: "puzzlepiece.extension"
    }
  }
}
