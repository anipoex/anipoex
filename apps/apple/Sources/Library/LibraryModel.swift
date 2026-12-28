import Observation
import Shared

/// The library and how the user looks at it, whichever view shows it.
@MainActor @Observable
final class LibraryModel {
  @ObservationIgnored let library: any Library
  @ObservationIgnored private let saved: SavedListOptions
  private(set) var state: LibraryState
  private(set) var options: ListOptions

  /// Where there is no sidebar to choose it from.
  var list = "CURRENT"
  /// What is typed; `query` is what the list answers, once the typing stops.
  var search = ""
  var query = ""
  var genres: [String: String] = [:]
  /// Counts the requests, so asking twice focuses the field twice.
  private(set) var searches = 0

  /// The first manga on screen of each list, for the view that shows it next.
  @ObservationIgnored var tops: [String: Int] = [:]

  init(library: any Library, options: SavedListOptions) {
    self.library = library
    saved = options
    state = library.state.value as! LibraryState
    self.options = options.state.value as! ListOptions
    WatchKt.watch(library) { [weak self] in self?.show($0) }
    options.watch { [weak self] in self?.options = $0 }
  }

  func set(_ options: ListOptions) { saved.set(options: options) }

  func find() { searches += 1 }

  func refresh() async {
    await withCheckedContinuation { done in WatchKt.refresh(library) { done.resume() } }
  }

  func manga(_ id: Int32?) -> MangaItem? {
    // Every answer can rename or drop the open manga.
    _ = state.revision
    return id.flatMap { library.find(manga: $0) }
  }

  private func show(_ next: LibraryState) {
    state = next
    guard next.lists.isEmpty else { return }
    // Nothing of one account may reach the next.
    list = "CURRENT"
    search = ""
    query = ""
    genres = [:]
    tops = [:]
  }
}

extension ListOptions {
  func with(
    started: Tri? = nil, completed: Tri? = nil, density: Int32? = nil, title: TitlePosition? = nil,
    narrowAsRows: Bool? = nil
  ) -> ListOptions {
    doCopy(
      started: started ?? self.started, completed: completed ?? self.completed, sort: sort,
      ascending: ascending, density: density ?? self.density, title: title ?? self.title,
      narrowAsRows: narrowAsRows ?? self.narrowAsRows)
  }
}
