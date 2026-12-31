import Foundation
import Observation
import Shared

/// What is downloaded of the open manga, and the queue of them all.
@MainActor @Observable
final class DownloadsModel {
  @ObservationIgnored let downloads: any Downloads
  private(set) var state: DownloadsState
  /// Read once from Kotlin, which copies them all for each row that asks.
  private(set) var marks: [String: DownloadMark] = [:]
  /// Of the chapters that are downloading, by their ids. Apart, as it changes with each page.
  private(set) var progress: [String: KotlinDouble] = [:]
  private(set) var queue: QueueLine?
  private(set) var place: DownloadPlace
  var asking: Confirm?
  var said: Said?

  init(downloads: any Downloads) {
    self.downloads = downloads
    state = downloads.state.value as! DownloadsState
    place = downloads.place.value as! DownloadPlace
    WatchKt.watch(downloads) { [weak self] in
      self?.state = $0
      self?.marks = $0.marks
    }
    WatchKt.watchProgress(downloads) { [weak self] in self?.progress = $0 }
    WatchKt.watchQueue(downloads) { [weak self] in self?.queue = $0 }
    WatchKt.watchPlace(downloads) { [weak self] in self?.place = $0 }
    WatchKt.watchAsking(downloads) { [weak self] in self?.asking = $0 }
    WatchKt.watchSaid(downloads) { [weak self] in self?.said = Said(text: $0, undo: nil) }
  }

  func use(_ folder: Result<URL, any Error>) {
    do {
      _ = downloads.keepFolder(picked: try BookmarkedFolders.shared.location(url: folder.get()))
    } catch {
      said = Said(text: SyncKt.SYNC_FOLDER_FAILED, undo: nil)
    }
  }
}
