import Observation
import Shared

/// The extensions and how the user looks at them, whichever view shows them.
@MainActor @Observable
final class ExtensionsModel: Searchable {
  @ObservationIgnored let catalog: any Catalog
  private(set) var state: CatalogState

  var search = ""
  var query = ""
  private(set) var searches = 0
  var filter = ExtensionFilter.all
  /// Nil for the user's own.
  var language: String?
  /// Waiting for a yes to uninstall it.
  var leaving: Extension?
  /// Whether the repositories' sheet is open.
  var managing = false
  var problem: String?
  @ObservationIgnored private var asked = false

  init(catalog: any Catalog) {
    self.catalog = catalog
    state = catalog.state.value as! CatalogState
    WatchKt.watch(catalog) { [weak self] in self?.state = $0 }
    WatchKt.watchProblems(catalog) { [weak self] in self?.problem = $0 }
  }

  /// Nothing narrows the list.
  var unfiltered: Bool { filter == .all && language == nil }

  func clear() {
    filter = .all
    language = nil
    search = ""
    query = ""
  }

  /// Loads the first time only: it starts the engine and reads every repository.
  func opened() {
    if !asked { _ = catalog.refresh() }
    asked = true
  }

  func find() { searches += 1 }

  func refresh() async {
    await withCheckedContinuation { done in WatchKt.refresh(catalog) { done.resume() } }
  }
}
