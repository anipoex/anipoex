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
        AccessibilityFocusModifier(label: params["label"] as? String)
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

/// VoiceOver's focus to the element labelled `label` when it changes.
/// `accessibilityFocused` reaches only the view it's on, so this finds it in UIKit.
struct AccessibilityFocusModifier: ViewModifier {
  let label: String?

  func body(content: Content) -> some View {
    content.task(id: label) {
      guard let label, !label.isEmpty, UIAccessibility.isVoiceOverRunning else { return }
      // The element comes with a later frame: look for up to a second.
      for _ in 0..<20 {
        try? await Task.sleep(nanoseconds: 50_000_000)
        let windows = UIApplication.shared.connectedScenes
          .compactMap { $0 as? UIWindowScene }.flatMap(\.windows).filter(\.isKeyWindow)
        if let element = windows.lazy.compactMap({ find(label, in: $0) }).first {
          UIAccessibility.post(notification: .layoutChanged, argument: element)
          return
        }
      }
    }
  }
}

private func find(_ label: String, in node: NSObject) -> NSObject? {
  if node.isAccessibilityElement { return node.accessibilityLabel == label ? node : nil }
  let children = node.accessibilityElements ?? (node as? UIView)?.subviews ?? []
  return children.lazy.compactMap { ($0 as? NSObject).flatMap { find(label, in: $0) } }.first
}
