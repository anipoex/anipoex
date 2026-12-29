import Observation
import Shared

/// What AniList's readers say of the open manga, whichever view shows it.
@MainActor @Observable
final class CommunityModel {
  @ObservationIgnored private let source: any Reviews
  @ObservationIgnored private let forum: any Threads
  private(set) var reviews: Paged<Review>
  private(set) var threads: ThreadsState

  /// The manga whose discussions show instead of its reviews: here, as a rotation makes its page again.
  var discussing: Int32?

  init(reviews: any Reviews, threads: any Threads) {
    source = reviews
    forum = threads
    self.reviews = reviews.state.value as! Paged<Review>
    self.threads = threads.state.value as! ThreadsState
    WatchKt.watch(reviews) { [weak self] in self?.reviews = $0 }
    WatchKt.watch(threads) { [weak self] in self?.threads = $0 }
  }

  func moreReviews(tapped: Bool) { source.more(tapped: tapped) }

  func discuss(_ manga: Int32) { forum.open(manga: manga) }

  func moreThreads(tapped: Bool) { forum.more(tapped: tapped) }

  func sort(_ by: ThreadSort) { forum.sort(by: by) }
}
