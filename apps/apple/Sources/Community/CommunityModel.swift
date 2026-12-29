import Observation
import Shared

/// What AniList's readers say of the open manga, whichever view shows it.
@MainActor @Observable
final class CommunityModel {
  @ObservationIgnored private let source: any Reviews
  @ObservationIgnored private let forum: any Threads
  @ObservationIgnored let openThread: any OpenThread
  private(set) var reviews: Paged<Review>
  private(set) var threads: ThreadsState
  /// The thread being read, or the last one: its sheet still shows it as it closes.
  private(set) var thread: OpenThreadState
  private(set) var reading = false
  private(set) var starting = false
  /// Which of the two its sheet shows, also as it closes.
  private(set) var showsForm = false
  /// What the forum couldn't do, until it was told.
  var problem: String?
  @ObservationIgnored private var gone: String?
  @ObservationIgnored private var forms = 0

  /// The manga whose discussions show instead of its reviews: here, as a rotation makes its page again.
  var discussing: Int32?

  init(reviews: any Reviews, threads: any Threads, openThread: any OpenThread) {
    source = reviews
    forum = threads
    self.openThread = openThread
    self.reviews = reviews.state.value as! Paged<Review>
    self.threads = threads.state.value as! ThreadsState
    thread = openThread.state.value as! OpenThreadState
    WatchKt.watch(reviews) { [weak self] in self?.reviews = $0 }
    WatchKt.watch(threads) { [weak self] in self?.threads = $0 }
    WatchKt.watch(openThread) { [weak self] in self?.show($0) }
    WatchKt.watchProblems(openThread) { [weak self] in self?.problem = $0 }
  }

  func moreReviews(tapped: Bool) { source.more(tapped: tapped) }

  func discuss(_ manga: Int32) { forum.open(manga: manga) }

  func moreThreads(tapped: Bool) { forum.more(tapped: tapped) }

  func sort(_ by: ThreadSort) { forum.sort(by: by) }

  /// Opens it once posted, unless its form was left, and says whether it was.
  func start(title: String, post: String, onDone: @escaping (Bool) -> Void) {
    let form = forms
    WatchKt.start(forum, title: title, post: post) { [weak self] thread in
      if let self, let thread, starting, forms == form { openThread.open(thread: thread) }
      onDone(thread != nil)
    }
  }

  /// Both are one sheet, so a posted thread takes the place of its form.
  var inSheet: Bool { reading || starting }

  func startThread() {
    forms += 1
    starting = true
    showsForm = true
  }

  func closeSheet() {
    starting = false
    openThread.close()
  }

  /// Only now can an alert show: not while the sheet still closes.
  func sheetClosed() {
    if let gone { problem = gone }
    gone = nil
  }

  private func show(_ next: OpenThreadState) {
    if let text = next.gone {
      gone = text
      openThread.close()
      return
    }
    reading = next.thread != nil
    if reading {
      thread = next
      starting = false
      showsForm = false
    }
  }
}
