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

/// VoiceOver's focus to the element labelled `label` when it changes, unless it
/// rests on another element of this view. `accessibilityFocused` can't reach it.
struct AccessibilityFocusModifier: ViewModifier {
  let label: String?
  @State private var frame = CGRect.zero

  func body(content: Content) -> some View {
    content
      .background(GeometryReader { geometry in
        Color.clear
          .onAppear { frame = geometry.frame(in: .global) }
          .onChange(of: geometry.frame(in: .global)) { frame = $0 }
      })
      .task(id: label) {
        guard let label, !label.isEmpty, UIAccessibility.isVoiceOverRunning else { return }
        // The element comes with a later frame: look for up to a second.
        for _ in 0..<20 {
          guard (try? await Task.sleep(nanoseconds: 50_000_000)) != nil else { return }
          let windows = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }.flatMap(\.windows).filter(\.isKeyWindow)
          // A removed element (the block it was on) is no longer in the tree
          if let focused = UIAccessibility.focusedElement(using: .notificationVoiceOver) as? NSObject,
             frame.contains(CGPoint(x: focused.accessibilityFrame.midX, y: focused.accessibilityFrame.midY)),
             windows.contains(where: { first(in: $0, where: { $0 === focused }) != nil }) {
            return
          }
          if let element = windows.lazy.compactMap({ first(in: $0, where: { $0.accessibilityLabel == label }) }).first {
            UIAccessibility.post(notification: .layoutChanged, argument: element)
            return
          }
        }
      }
  }
}

private func first(in node: NSObject, where match: (NSObject) -> Bool) -> NSObject? {
  if node.isAccessibilityElement { return match(node) ? node : nil }
  for case let child as NSObject in node.accessibilityElements ?? (node as? UIView)?.subviews ?? [] {
    if let found = first(in: child, where: match) { return found }
  }
  return nil
}
