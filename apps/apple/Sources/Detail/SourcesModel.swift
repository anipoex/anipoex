import Observation
import Shared
import SwiftUI

/// Where the open manga is read from, whichever view shows it.
@MainActor @Observable
final class SourcesModel {
  @ObservationIgnored let sources: any Sources
  private(set) var state: SourcesState
  /// Read once, as every reading copies the whole Kotlin list.
  private(set) var chapters: [ChapterRow]
  private(set) var next: [ChapterRow]
  private(set) var earlier: [ChapterRow]
  /// Whether the sources' sheet is open.
  var choosing = false
  /// The chapter offset being edited.
  var offset: OffsetForm?
  /// The last change by the menu or a scan, while it can be undone.
  var switched: Said?
  var problem: String?

  init(sources: any Sources) {
    self.sources = sources
    let state = sources.state.value as! SourcesState
    self.state = state
    chapters = state.chapters
    next = state.next
    earlier = state.earlier
    WatchKt.watch(sources) { [weak self] in
      self?.state = $0
      self?.chapters = $0.chapters
      self?.next = $0.next
      self?.earlier = $0.earlier
    }
    WatchKt.watchProblems(sources) { [weak self] in self?.problem = $0 }
    WatchKt.watchSwitched(sources) { [weak self] in self?.switched = $0 }
  }

  func refresh() async {
    await withCheckedContinuation { done in WatchKt.refresh(sources) { done.resume() } }
  }

  func editOffset(_ source: String) {
    WatchKt.offset(sources, source: source) { [weak self] in self?.offset = $0 }
  }

  /// Of the result at `page`, or the manga's own.
  func openWebsite(_ source: String, page: String? = nil, with open: OpenURLAction) {
    WatchKt.website(sources, source: source, page: page) { if let url = $0 { open(url) } }
  }
}
