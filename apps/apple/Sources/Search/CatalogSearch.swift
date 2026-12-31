import Shared
import SwiftUI

/// AniList's search on a page's bar. Typing asks nothing: it suggests.
struct CatalogSearch: ViewModifier {
  let model: SearchModel
  /// What the page already answers; empty on the one it starts from.
  let asked: String
  let prompt: String

  @State private var text: String
  @FocusState private var focused: Bool
  private var placement = PageSearchPlacement()

  init(model: SearchModel, asked: String = "", prompt: String = "Search AniList") {
    self.model = model
    self.asked = asked
    self.prompt = prompt
    _text = State(initialValue: asked)
  }

  func body(content: Content) -> some View {
    content
      .modifier(Leaving(text: $text, focused: focused, asked: asked) { model.search.submit(text: "") })
      .searchable(text: $text, placement: placement.value, prompt: prompt)
      .searchFocused($focused)
      .searchSuggestions { suggestions }
      .autocorrectionDisabled()
      .onSubmit(of: .search) { submit(text) }
      .onChange(of: asked) { text = asked }
      // Not in `onAppear`, where the Mac ignores it.
      .task(id: model.searching) {
        guard model.searching else { return }
        focused = true
        model.searching = false
      }
  }

  @ViewBuilder private var suggestions: some View {
    let draft = text.trimmingCharacters(in: .whitespaces)
    if !draft.isEmpty, draft != asked {
      Group {
        Button("Search “\(draft)”", systemImage: "magnifyingglass") { submit(draft) }
        // Read so that forgetting them is seen.
        let matching = model.recent.isEmpty ? [] : model.search.matching(draft: draft)
        if !matching.isEmpty {
          Section {
            ForEach(matching, id: \.self) { recent in
              Button(recent, systemImage: "clock") { submit(recent) }
            }
            Button("Clear recent searches", systemImage: "trash", role: .destructive) { model.search.forget() }
          } header: {
            Text("Recent").font(.app(.subheadline, .semibold))
          }
        }
      }
      .font(.app(.body))
      .labelStyle(.titleAndIcon)
    }
  }

  private func submit(_ words: String) {
    text = words
    focused = false
    model.search.submit(text: words)
  }
}

/// Tells a field that was emptied from one that was left, which empties it too.
private struct Leaving: ViewModifier {
  private struct Field: Equatable {
    let empty: Bool
    let searching: Bool
  }

  @Binding var text: String
  let focused: Bool
  let asked: String
  let onClear: () -> Void

  @Environment(\.isSearching) private var searching
  @Environment(\.dismissSearch) private var dismiss

  func body(content: Content) -> some View {
    content
      #if os(iOS)
        // While it searches, an iPhone hides the way back and the page's buttons.
        .onChange(of: focused) { if !focused { dismiss() } }
      #endif
      .task(id: Field(empty: text.isEmpty, searching: searching)) {
        guard text.isEmpty, !asked.isEmpty else { return }
        #if os(iOS)
          guard (try? await Task.sleep(for: .milliseconds(100))) != nil else { return }
          if !searching {
            text = asked
            return
          }
        #endif
        onClear()
      }
  }
}
