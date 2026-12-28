import Observation
import Shared

/// The page of the open manga, whichever view shows it.
@MainActor @Observable
final class DetailModel {
  @ObservationIgnored private let details: any Details
  private(set) var state: DetailState

  init(details: any Details) {
    self.details = details
    state = details.state.value as! DetailState
    DetailsWatchKt.watch(details) { [weak self] in self?.state = $0 }
  }

  func open(_ manga: Int32) { details.open(manga: manga) }

  func retry() { _ = details.retry() }

  func readDates(_ manga: Int32, onDone: @escaping (ReadDates) -> Void) {
    DetailsWatchKt.readDates(details, manga: manga, onDone: onDone)
  }
}
