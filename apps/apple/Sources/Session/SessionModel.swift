import Observation
import Shared

@MainActor @Observable
final class SessionModel {
  let session = Session(store: KeychainTokenStore(), clientId: Env.shared.ANILIST_CLIENT_ID_NATIVE)
  private(set) var state: SessionState

  init() {
    state = session.state.value as! SessionState
    session.watch { [weak self] in self?.state = $0 }
  }
}
