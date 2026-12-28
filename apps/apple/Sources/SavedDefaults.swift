import Foundation
import Shared

final class SavedDefaults: Saved {
  func read(key: String) -> String? { UserDefaults.standard.string(forKey: key) }

  func write(key: String, value: String) { UserDefaults.standard.set(value, forKey: key) }
}
