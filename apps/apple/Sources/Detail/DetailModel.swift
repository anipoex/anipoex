import Observation
import Shared

enum DetailTab: String, CaseIterable { case chapters, discussions, reviews }

/// The page of the open manga, whichever view shows it.
@MainActor @Observable
final class DetailModel {
  @ObservationIgnored private let details: any Details
  @ObservationIgnored private let sequels: any Sequels
  let tracker: TrackerModel
  private(set) var state: DetailState
  /// What follows the open manga.
  private(set) var sequel: SequelState
  /// Here, as a rotation makes the page again.
  var tab = DetailTab.chapters
  @ObservationIgnored private var opened: Int32?

  init(details: any Details, sequels: any Sequels, tracker: TrackerModel) {
    self.details = details
    self.sequels = sequels
    self.tracker = tracker
    sequel = sequels.state.value as! SequelState
    state = details.state.value as! DetailState
    DetailsWatchKt.watch(details) { [weak self] in self?.state = $0 }
    DetailsWatchKt.watch(sequels) { [weak self] in self?.sequel = $0 }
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

  /// Not suggested again, here or on Home.
  func hide(_ sequel: Int32) { sequels.hide(sequel: sequel) }

  func show(_ hidden: [Int32]) { sequels.show(sequels: hidden.map { KotlinInt(int: $0) }) }

  func readDates(_ manga: Int32, onDone: @escaping (ReadDates) -> Void) {
    DetailsWatchKt.readDates(details, manga: manga, onDone: onDone)
  }
}
