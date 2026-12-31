import Foundation
import Observation
import Shared

#if os(iOS)
  import UIKit
#endif

@MainActor @Observable
final class SyncModel {
  @ObservationIgnored let sync: any Sync
  @ObservationIgnored let refresh: ListRefresh
  private(set) var state: SyncState
  private(set) var refreshes: RefreshOptions
  var said: Said?

  init(sync: any Sync, refresh: ListRefresh) {
    self.sync = sync
    self.refresh = refresh
    state = sync.state.value as! SyncState
    refreshes = refresh.state.value as! RefreshOptions
    refresh.watch { [weak self] in self?.refreshes = $0 }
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
