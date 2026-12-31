import SwiftUI

@MainActor
protocol Searchable: AnyObject, Observable {
  /// What is typed; `query` is what the list answers, once the typing stops.
  var search: String { get set }
  var query: String { get set }
  /// Asked to focus the field, which may not be there yet.
  var searching: Bool { get set }
}

/// Reads the text apart: beside the grid, each key rebuilt it.
struct Search<Model: Searchable>: ViewModifier {
  @Bindable var model: Model
  let prompt: String
  @FocusState private var focused: Bool
  private var placement = PageSearchPlacement()

  init(model: Model, prompt: String) {
    self.model = model
    self.prompt = prompt
  }

  func body(content: Content) -> some View {
    content
      .searchable(text: $model.search, placement: placement.value, prompt: prompt)
      .searchFocused($focused)
      // Not in `onAppear`, where the Mac ignores it.
      .task(id: model.searching) {
        guard model.searching else { return }
        focused = true
        model.searching = false
      }
      .task(id: model.search) {
        // The same wait as the other apps, so a fast typist sorts once.
        guard model.query != model.search, (try? await Task.sleep(for: .milliseconds(150))) != nil else { return }
        model.query = model.search
      }
  }
}

/// On an iPhone held upright the field stays under the title.
struct PageSearchPlacement: DynamicProperty {
  #if os(iOS)
    @Environment(\.verticalSizeClass) private var height
    @Environment(\.horizontalSizeClass) private var width
  #endif

  @MainActor var value: SearchFieldPlacement {
    #if os(iOS)
      height == .regular && width == .compact ? .navigationBarDrawer(displayMode: .always) : .automatic
    #else
      .toolbar
    #endif
  }
}
