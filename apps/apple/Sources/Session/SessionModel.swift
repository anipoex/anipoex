import Accessibility
import Observation
import Shared

@MainActor @Observable
final class SessionModel {
  let session: Session
  private(set) var state: SessionState

  init(session: Session) {
    self.session = session
    state = session.state.value as! SessionState
    session.watch { [weak self] in self?.show($0) }
  }

  var signedIn: Bool { !(state is SessionStateSignedOut) }

  /// Why there is no session, when the user should know.
  var problem: String? { (state as? SessionStateSignedOut)?.problem }

  private func show(_ next: SessionState) {
    state = next
    if let problem { AccessibilityNotification.Announcement(problem).post() }
  }
}
