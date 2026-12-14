import ExpoModulesCore
import ExpoUI
import SwiftUI

/// SwiftUI modifiers @expo/ui lacks, for any of its components.
public class ModifiersModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Modifiers")

    OnCreate {
      ViewModifierRegistry.register("buttonRepeatBehavior") { _, _, _ in ButtonRepeatBehaviorModifier() }
      ViewModifierRegistry.register("accessibilityFocus") { params, _, _ in
        AccessibilityFocusModifier(label: params["label"] as? String, armed: params["armed"] as? Bool ?? false)
      }
    }

    OnDestroy {
      ViewModifierRegistry.unregister("buttonRepeatBehavior")
      ViewModifierRegistry.unregister("accessibilityFocus")
    }
  }
}

/// SwiftUI's own repeat: a held Button runs its action again and again. Before
/// iOS 17 a hold is one tap.
struct ButtonRepeatBehaviorModifier: ViewModifier {
  func body(content: Content) -> some View {
    if #available(iOS 17.0, *) {
      content.buttonRepeatBehavior(.enabled)
    } else {
      content
    }
  }
}

/// VoiceOver's focus to the element labelled `label` when it changes, unless the
/// user moved it after VoiceOver's own move off what left (`armed`).
struct AccessibilityFocusModifier: ViewModifier {
  let label: String?
  let armed: Bool
  @State private var moves = FocusMoves()
  // The move count once VoiceOver made its own move off what left
  @State private var settled: Int?

  func body(content: Content) -> some View {
    content
      .task(id: armed) {
        settled = nil
        guard armed, UIAccessibility.isVoiceOverRunning else { return }
        let start = moves.count
        for _ in 0..<20 where moves.count == start {
          guard (try? await Task.sleep(nanoseconds: 50_000_000)) != nil else { return }
        }
        settled = moves.count > start ? start + 1 : start
      }
      .task(id: label) {
        guard let label, !label.isEmpty, UIAccessibility.isVoiceOverRunning else { return }
        // The element comes with a later frame: look for up to a second, after
        // waiting out VoiceOver's own move.
        for _ in 0..<50 {
          guard (try? await Task.sleep(nanoseconds: 50_000_000)) != nil else { return }
          guard let settled else { continue }
          // Moved again since: the user took focus somewhere
          if moves.count != settled { return }
          let windows = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }.flatMap(\.windows).filter(\.isKeyWindow)
          if let element = windows.lazy.compactMap({ first(in: $0, where: { $0.accessibilityLabel == label }) }).first {
            UIAccessibility.post(notification: .layoutChanged, argument: element)
            return
          }
        }
      }
  }
}

/// VoiceOver's focus moves, counted while the view lives.
final class FocusMoves {
  private(set) var count = 0
  private var token: NSObjectProtocol?

  init() {
    token = NotificationCenter.default.addObserver(
      forName: UIAccessibility.elementFocusedNotification, object: nil, queue: .main
    ) { [weak self] _ in self?.count += 1 }
  }

  deinit { token.map(NotificationCenter.default.removeObserver) }
}

private func first(in node: NSObject, where match: (NSObject) -> Bool) -> NSObject? {
  if node.isAccessibilityElement { return match(node) ? node : nil }
  for case let child as NSObject in node.accessibilityElements ?? (node as? UIView)?.subviews ?? [] {
    if let found = first(in: child, where: match) { return found }
  }
  return nil
}
