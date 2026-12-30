import Observation
import Shared

enum DetailTab: String, CaseIterable { case chapters, discussions, reviews }

/// The page of the open manga, whichever view shows it.
@MainActor @Observable
final class DetailModel {
  @ObservationIgnored private let details: any Details
  private(set) var state: DetailState
  /// Here, as a rotation makes the page again.
  var tab = DetailTab.chapters
  @ObservationIgnored private var opened: Int32?

  init(details: any Details) {
    self.details = details
    state = details.state.value as! DetailState
    DetailsWatchKt.watch(details) { [weak self] in self?.state = $0 }
  }

  func open(_ manga: Int32) {
    if manga != opened { tab = .chapters }
    opened = manga
    details.open(manga: manga)
  }

  func retry() { _ = details.retry() }

  func refresh() async {
    await withCheckedContinuation { done in DetailsWatchKt.refresh(details) { done.resume() } }
  }

  func readDates(_ manga: Int32, onDone: @escaping (ReadDates) -> Void) {
    DetailsWatchKt.readDates(details, manga: manga, onDone: onDone)
  }
}
