import SwiftUI

@MainActor
protocol Searchable: AnyObject, Observable {
  /// What is typed; `query` is what the list answers, once the typing stops.
  var search: String { get set }
  var query: String { get set }
  /// Counts the requests, so asking twice focuses the field twice.
  var searches: Int { get }
}

/// Reads the text apart: beside the grid, each key rebuilt it.
struct Search<Model: Searchable>: ViewModifier {
  @Bindable var model: Model
  let prompt: String
  @FocusState private var focused: Bool
  #if os(iOS)
    @Environment(\.verticalSizeClass) private var height
    @Environment(\.horizontalSizeClass) private var width
  #endif

  /// On an iPhone held upright it stays under the large title.
  private var placement: SearchFieldPlacement {
    #if os(iOS)
      height == .regular && width == .compact ? .navigationBarDrawer(displayMode: .always) : .automatic
    #else
      .toolbar
    #endif
  }

  func body(content: Content) -> some View {
    content
      .searchable(text: $model.search, placement: placement, prompt: prompt)
      .searchFocused($focused)
      .onChange(of: model.searches) { focused = true }
      .task(id: model.search) {
        // The same wait as the other apps, so a fast typist sorts once.
        guard model.query != model.search, (try? await Task.sleep(for: .milliseconds(150))) != nil else { return }
        model.query = model.search
      }
  }
}
