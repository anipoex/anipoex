import ExtensionHost
import Shared

/// The system's engine, as the shared core asks for it.
final class AppEngine: Engine {
  private let host = HostedEngine()

  func call(method: String, args: String, reply: @escaping (String) -> Void) {
    host.call(method: method, args: args, reply: reply)
  }
}
