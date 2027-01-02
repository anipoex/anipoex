import Observation
import Shared

/// The user's MangaUpdates, whichever view shows it.
@MainActor @Observable
final class TrackerModel {
  @ObservationIgnored let tracker: any Tracker
  private(set) var state: any TrackerState
  /// Kept once closed, for the page that slides away.
  private(set) var search: LinkSearch?
  private(set) var searching = false
  private var choice: LinkChoice?
  /// What was just linked, for a moment.
  private var linked: Linked?
  /// Whether the sign-in's own sheet is open.
  var signingIn = false
  /// The manga whose tracking sheet opens with its page.
  var asked: Int32?

  init(tracker: any Tracker) {
    self.tracker = tracker
    state = tracker.state.value as! any TrackerState
    WatchKt.watch(tracker) { [weak self] in self?.state = $0 }
    WatchKt.watchSearch(tracker) { [weak self] in
      if let next = $0 { self?.search = next }
      self?.searching = $0 != nil
    }
    WatchKt.watchChoice(tracker) { [weak self] in self?.choice = $0 }
    WatchKt.watchLinked(tracker) { [weak self] in self?.tell($0) }
  }

  /// A link of another manga can still be under way.
  func choice(of manga: Int32) -> LinkChoice? { choice?.manga == manga ? choice : nil }

  /// What goes on with a link, in place of how the manga is.
  func note(of manga: Int32) -> String? {
    choice(of: manga)?.note ?? (linked?.manga == manga ? linked?.text : nil)
  }

  func closeLink() {
    tracker.closeSearch()
    tracker.closeChoice()
  }

  private func tell(_ what: Linked) {
    linked = what
    Task {
      try? await Task.sleep(for: .seconds(4))
      if linked === what { linked = nil }
    }
  }
}
