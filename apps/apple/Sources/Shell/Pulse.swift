import SwiftUI

extension View {
  /// Of what holds a place until its answer comes.
  func pulses() -> some View { modifier(Pulse()) }
}

private struct Pulse: ViewModifier {
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  func body(content: Content) -> some View {
    content.phaseAnimator(reduceMotion ? [0.7] : [1, 0.45]) {
      $0.opacity($1)
    } animation: { _ in
      .easeInOut(duration: 0.7)
    }
  }
}
