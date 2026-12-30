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
  /// Whether the sources' sheet is open.
  var choosing = false
  /// The last change by the menu or a scan, while it can be undone.
  var switched: Switched?
  var problem: String?

  init(sources: any Sources) {
    self.sources = sources
    let state = sources.state.value as! SourcesState
    self.state = state
    chapters = state.chapters
    WatchKt.watch(sources) { [weak self] in
      self?.state = $0
      self?.chapters = $0.chapters
    }
    WatchKt.watchProblems(sources) { [weak self] in self?.problem = $0 }
    WatchKt.watchSwitched(sources) { [weak self] in self?.switched = $0 }
  }

  func refresh() async {
    await withCheckedContinuation { done in WatchKt.refresh(sources) { done.resume() } }
  }

  func openWebsite(_ source: String, with open: OpenURLAction) {
    WatchKt.website(sources, source: source) { if let url = $0 { open(url) } }
  }
}
