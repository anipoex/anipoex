import Observation
import Shared
import SwiftUI

enum SettingsStep: Hashable {
  case page(SettingsPage)
  case manga(Int32)
}

/// What Settings has open and what each page is set to, whichever view shows it.
@MainActor @Observable
final class SettingsModel {
  @ObservationIgnored let activity: any ActivityMonitor
  @ObservationIgnored private let index: SettingsIndex
  private(set) var values: [SettingsPage: String] = [:]
  private(set) var state: ActivityState
  /// The changes not sent.
  private(set) var badge = 0
  var asking: Confirm?
  var path: [SettingsStep] = [] {
    // Opened from the index, it shows everything.
    didSet { if !path.contains(.page(.activity)) { activity.filter(filter: .all) } }
  }

  init(activity: any ActivityMonitor, index: SettingsIndex) {
    self.activity = activity
    self.index = index
    state = activity.state.value as! ActivityState
    WatchKt.watchBadge(activity) { [weak self] in self?.badge = $0.intValue }
    WatchKt.watchAsking(activity) { [weak self] in self?.asking = $0 }
  }

  /// Opened from Activity; the library and Home have their own.
  var manga: Int32? {
    get { path.lazy.compactMap { if case .manga(let manga) = $0 { manga } else { nil } }.first }
    set {
      path.removeAll { if case .manga = $0 { true } else { false } }
      if let newValue { path.append(.manga(newValue)) }
    }
  }

  func showActivity(_ filter: ActivityFilter) {
    activity.filter(filter: filter)
    path.append(.page(.activity))
  }

  func watchValues() -> () -> Void { index.look { [weak self] in self?.values = $0 } }

  func watchActivity() -> () -> Void { WatchKt.look(activity) { [weak self] in self?.state = $0 } }
}

/// Keeps up what costs to know only while the view shows.
struct WhileShown: ViewModifier {
  let start: () -> () -> Void
  @State private var stop: (() -> Void)?

  func body(content: Content) -> some View {
    content
      .onAppear {
        stop?()
        stop = start()
      }
      .onDisappear {
        stop?()
        stop = nil
      }
  }
}
