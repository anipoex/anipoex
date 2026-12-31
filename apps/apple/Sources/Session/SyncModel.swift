import Foundation
import Observation
import Shared

#if os(iOS)
  import UIKit
#endif

@MainActor @Observable
final class SyncModel {
  @ObservationIgnored let sync: any Sync
  private(set) var state: SyncState
  var said: Said?

  init(sync: any Sync) {
    self.sync = sync
    state = sync.state.value as! SyncState
    WatchKt.watch(sync) { [weak self] in self?.state = $0 }
    WatchKt.watchSaid(sync) { [weak self] in self?.said = Said(text: $0, undo: nil) }
  }

  func use(_ folder: Result<URL, any Error>) {
    do {
      _ = sync.useFolder(picked: try BookmarkedFolders.shared.location(url: folder.get()))
    } catch {
      said = Said(text: SyncKt.SYNC_FOLDER_FAILED, undo: nil)
    }
  }

  #if os(iOS)
    /// Sends what waits before the system stops the app.
    func left() {
      var task = UIBackgroundTaskIdentifier.invalid
      let end = { @MainActor in
        UIApplication.shared.endBackgroundTask(task)
        task = .invalid
      }
      task = UIApplication.shared.beginBackgroundTask(withName: "Sync", expirationHandler: end)
      WatchKt.left(sync) { end() }
    }
  #endif
}
