import Observation
import Shared

/// The library and how the user looks at it, whichever view shows it.
@MainActor @Observable
final class LibraryModel: Searchable {
  @ObservationIgnored let library: any Library
  @ObservationIgnored private let saved: SavedListOptions
  private(set) var state: LibraryState
  private(set) var options: ListOptions

  /// Where there is no sidebar to choose it from.
  var list = "CURRENT" { didSet { selection = .none } }
  var selection = Selection.none
  var search = ""
  var query = ""
  var genres: [String: String] = [:]
  /// A change AniList turned down, to tell the user.
  var problem: String?
  /// Whether the tracking sheet is open, which says `problem` itself: no alert opens over it.
  var editing = false
  /// Whether the custom lists' sheet is open.
  var managing = false
  /// Whether the options' sheet is open.
  var choosing = false
  /// The list's, which the column counts depend on.
  var width: CGFloat = 0
  var searching = false

  /// The first manga on screen of each list, for the view that shows it next.
  @ObservationIgnored var tops: [String: Int] = [:]

  init(library: any Library, options: SavedListOptions) {
    self.library = library
    saved = options
    state = library.state.value as! LibraryState
    self.options = options.state.value as! ListOptions
    WatchKt.watch(library) { [weak self] in self?.show($0) }
    WatchKt.watchProblems(library) { [weak self] in self?.problem = $0 }
    options.watch { [weak self] in self?.options = $0 }
  }

  func set(_ options: ListOptions) { saved.set(options: options) }

  func find() { searching = true }

  func refresh() async {
    await withCheckedContinuation { done in WatchKt.refresh(library) { done.resume() } }
  }

  /// Nil when the manga is on no list.
  func tracking(_ manga: Int32) -> TrackingForm? {
    // Read so that every answer and change is seen.
    _ = state.revision
    return library.tracking(manga: manga)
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
    unread: Tri? = nil, started: Tri? = nil, completed: Tri? = nil, density: Int32? = nil,
    title: TitlePosition? = nil, narrowAsRows: Bool? = nil
  ) -> ListOptions {
    doCopy(
      unread: unread ?? self.unread, started: started ?? self.started, completed: completed ?? self.completed,
      sort: sort, ascending: ascending, density: density ?? self.density, title: title ?? self.title,
      narrowAsRows: narrowAsRows ?? self.narrowAsRows)
  }
}
