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
        AccessibilityFocusModifier(
          label: params["label"] as? String,
          watching: params["watching"] as? Bool ?? false,
          armed: params["armed"] as? Bool ?? false,
          fallback: params["fallback"] as? String
        )
      }
      ViewModifierRegistry.register("fold") { params, _, _ in
        FoldModifier(open: params["open"] as? Bool ?? true)
      }
    }

    OnDestroy {
      ViewModifierRegistry.unregister("buttonRepeatBehavior")
      ViewModifierRegistry.unregister("accessibilityFocus")
      ViewModifierRegistry.unregister("fold")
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

/// The content at its full height or at none, under the `animation` after it.
struct FoldModifier: ViewModifier {
  let open: Bool

  func body(content: Content) -> some View {
    FoldLayout(openness: open ? 1 : 0) { content }
  }
}

/// A `frame` reports its final height at once and what is below jumps there. A
/// layout with animatable data is measured again on each frame.
struct FoldLayout: Layout {
  var openness: CGFloat

  var animatableData: CGFloat {
    get { openness }
    set { openness = newValue }
  }

  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let size = subviews.first?.sizeThatFits(ProposedViewSize(width: proposal.width, height: nil)) ?? .zero
    return CGSize(width: size.width, height: size.height * openness)
  }

  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(width: proposal.width, height: nil))
  }
}

/// VoiceOver's focus to the element labelled `label` when it changes, unless the
/// user moved it since `watching`, past VoiceOver's own move as `armed`.
struct AccessibilityFocusModifier: ViewModifier {
  let label: String?
  let watching: Bool
  let armed: Bool
  let fallback: String?
  @StateObject private var moves = FocusMoves()
  // The move count as `watching` turned on
  @State private var start: Int?
  // The count after VoiceOver's own move off what left, or -1 if the user moved
  @State private var settled: Int?

  func body(content: Content) -> some View {
    content
      .task(id: watching) { start = watching ? moves.count : nil }
      .task(id: armed) {
        settled = nil
        guard armed, UIAccessibility.isVoiceOverRunning else { return }
        // Moved while the work ran: what left wasn't holding focus
        if let start, moves.count != start {
          settled = -1
          return
        }
        let at = moves.count
        for _ in 0..<20 where moves.count == at {
          guard (try? await Task.sleep(nanoseconds: 50_000_000)) != nil else { return }
        }
        settled = moves.count > at ? at + 1 : at
      }
      .task(id: label) {
        guard let label, !label.isEmpty, UIAccessibility.isVoiceOverRunning else { return }
        // The element comes with a later frame; ends before Home clears the title
        let deadline = Date().addingTimeInterval(2)
        while Date() < deadline {
          guard (try? await Task.sleep(nanoseconds: 50_000_000)) != nil else { return }
          guard let settled else { continue }
          // Moved again since: the user took focus somewhere
          if moves.count != settled { break }
          let windows = UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }.flatMap(\.windows).filter(\.isKeyWindow)
          if let element = windows.lazy.compactMap({ first(in: $0, where: { $0.accessibilityLabel == label }) }).first {
            UIAccessibility.post(notification: .layoutChanged, argument: element)
            return
          }
        }
        // Queued, or it cuts off what VoiceOver reads after the user's move
        if let fallback {
          let queued = NSAttributedString(string: fallback, attributes: [.accessibilitySpeechQueueAnnouncement: true])
          UIAccessibility.post(notification: .announcement, argument: queued)
        }
      }
  }
}

/// VoiceOver's focus moves, counted while the view lives.
final class FocusMoves: ObservableObject {
  private(set) var count = 0
  private var token: NSObjectProtocol?

  init() {
    token = NotificationCenter.default.addObserver(
      forName: UIAccessibility.elementFocusedNotification, object: nil, queue: .main
    ) { [weak self] note in
      // The value is an NSString: compared as one, a typed cast can't fail silently
      let by = note.userInfo?[UIAccessibility.assistiveTechnologyUserInfoKey] as? String
      if by == UIAccessibility.AssistiveTechnologyIdentifier.notificationVoiceOver.rawValue { self?.count += 1 }
    }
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
