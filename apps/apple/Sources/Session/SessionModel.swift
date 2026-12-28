import Observation
import Shared

@MainActor @Observable
final class SessionModel {
  let session: Session
  private(set) var state: SessionState

  init(session: Session) {
    self.session = session
    state = session.state.value as! SessionState
    session.watch { [weak self] in self?.state = $0 }
  }
}
