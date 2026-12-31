import Observation
import Shared

enum SearchStep: Hashable {
  case results
  case stats
  case manga(Int32)
}

/// The search of AniList's catalog and what was opened from it or from Home, whichever view shows it.
@MainActor @Observable
final class SearchModel {
  @ObservationIgnored let search: any MangaSearch
  /// Once closed the last one stays, as its page takes a moment to leave.
  private(set) var state: SearchState
  private(set) var open: Bool
  private(set) var recent: [String]
  /// Goes up with every new question, which starts at the top.
  private(set) var answer = 0
  /// Opened from Home or from the results; the library has its own.
  var manga: Int32?
  /// Opened from Home's streak.
  var stats = false
  /// Asked to focus the field, which may not be there yet.
  var searching = false
  /// What the filters' sheet has while it is open.
  var draft: SearchParams?
  /// The first manga on screen, for the view that shows it next.
  @ObservationIgnored var top = 0

  init(search: any MangaSearch) {
    self.search = search
    let state = search.state.value as! SearchState
    self.state = state
    open = state.params != nil
    recent = search.recent.value as! [String]
    WatchKt.watch(search) { [weak self] in self?.show($0) }
    WatchKt.watchRecent(search) { [weak self] in self?.recent = $0 }
  }

  var path: [SearchStep] {
    get { (open ? [.results] : []) + (stats ? [.stats] : []) + (manga.map { [.manga($0)] } ?? []) }
    set {
      if newValue.count < path.count { manga = nil }
      if !newValue.contains(.stats) { stats = false }
      if open, !newValue.contains(.results) { search.close() }
    }
  }

  func ask(_ params: SearchParams) {
    stats = false
    search.open(params: params)
  }

  func find() {
    manga = nil
    stats = false
    searching = true
  }

  /// One search as the sheet closes, not one for each touch.
  func filter() {
    if let draft, draft != state.params { ask(draft) }
    draft = nil
  }

  private func show(_ next: SearchState) {
    let reopened = !open
    open = next.params != nil
    guard let params = next.params else {
      // It takes the one opened from it along; one opened from Home stays.
      if !reopened { manga = nil }
      draft = nil
      return
    }
    if reopened || params != state.params {
      answer += 1
      top = 0
    }
    state = next
  }
}

extension SearchParams {
  /// Every manga.
  static var all: SearchParams {
    SearchParams(
      text: "", genre: nil, format: nil, status: nil, country: nil, year: nil, years: nil, chapters: nil,
      volumes: nil, sort: nil, recommended: false)
  }

  /// One given as nil is cleared.
  func with(
    genre: String? = nil, format: SearchFormat?? = nil, status: Publication?? = nil, country: Country?? = nil,
    year: KotlinInt?? = nil, sort: SearchSort? = nil, recommended: Bool? = nil
  ) -> SearchParams {
    doCopy(
      text: text, genre: genre ?? self.genre, format: format ?? self.format, status: status ?? self.status,
      country: country ?? self.country, year: year ?? self.year, years: years, chapters: chapters, volumes: volumes,
      sort: sort ?? self.sort, recommended: recommended ?? self.recommended)
  }
}
