import Observation
import Shared

@MainActor @Observable
final class HomeModel {
  @ObservationIgnored let home: any Home
  @ObservationIgnored let saved: SavedHomeLayout
  private(set) var state: HomeState
  private(set) var layout: HomeLayout
  /// Whether the layout's sheet is open.
  var arranging = false

  init(home: any Home, layout: SavedHomeLayout) {
    self.home = home
    saved = layout
    state = home.state.value as! HomeState
    self.layout = layout.state.value as! HomeLayout
    WatchKt.watch(home) { [weak self] in self?.state = $0 }
    layout.watch { [weak self] in self?.layout = $0 }
  }
}
