import Foundation
import Shared

/// The Expo app's entries, so replacing it keeps its sessions.
///
/// See https://github.com/expo/expo/tree/main/packages/expo-secure-store/ios
final class KeychainTokenStore: TokenStore {
  private let account: Data

  init(_ name: String) {
    account = Data(name.utf8)
  }

  private var entry: [CFString: Any] {
    [
      kSecClass: kSecClassGenericPassword,
      kSecAttrService: "app:no-auth",
      kSecAttrGeneric: account,
      kSecAttrAccount: account,
    ]
  }

  func read() -> String? {
    var query = entry
    query[kSecReturnData] = true
    var found: CFTypeRef?
    guard SecItemCopyMatching(query as CFDictionary, &found) == errSecSuccess,
      let data = found as? Data
    else { return nil }
    return String(data: data, encoding: .utf8)
  }

  func write(token: String?) -> Bool {
    let deleted = SecItemDelete(entry as CFDictionary)
    guard deleted == errSecSuccess || deleted == errSecItemNotFound else { return false }
    guard let token else { return true }
    var item = entry
    item[kSecValueData] = Data(token.utf8)
    item[kSecAttrAccessible] = kSecAttrAccessibleWhenUnlocked
    return SecItemAdd(item as CFDictionary, nil) == errSecSuccess
  }
}
