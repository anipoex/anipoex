import SwiftUI

extension View {
  /// A sheet that closes only by `onClose`, which can ask first.
  @ViewBuilder func keepsOpen(_ keep: Bool, onClose: @escaping () -> Void) -> some View {
    #if os(iOS)
      background(DismissalGuard(keep: keep, onClose: onClose))
    #else
      interactiveDismissDisabled(keep)
    #endif
  }
}

#if os(iOS)
  /// `interactiveDismissDisabled` tells nobody that someone tried to close it.
  ///
  /// https://developer.apple.com/documentation/uikit/uiadaptivepresentationcontrollerdelegate
  private struct DismissalGuard: UIViewControllerRepresentable {
    let keep: Bool
    let onClose: () -> Void

    func makeUIViewController(context: Context) -> Listener { Listener() }

    func updateUIViewController(_ listener: Listener, context: Context) {
      listener.keep = keep
      listener.onClose = onClose
    }

    final class Listener: UIViewController, UIAdaptivePresentationControllerDelegate, UIGestureRecognizerDelegate {
      var keep = false
      var onClose = {}
      /// UIKit only asks on the main thread, which its signatures don't say.
      private nonisolated(unsafe) weak var system: (any UIAdaptivePresentationControllerDelegate)?
      private weak var sheet: UIView?

      override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        var sheet: UIViewController = self
        while let parent = sheet.parent { sheet = parent }
        guard let presentation = sheet.presentationController, presentation.delegate !== self else { return }
        self.sheet = sheet.view
        system = presentation.delegate
        presentation.delegate = self
        // The delegate hears of a swipe, but not of a tap outside.
        let tap = UITapGestureRecognizer(target: self, action: #selector(tapped))
        tap.cancelsTouchesInView = false
        tap.delegate = self
        presentation.containerView?.addGestureRecognizer(tap)
      }

      // Without this the dimmed background's own tap wins.
      func gestureRecognizer(
        _ gesture: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer
      ) -> Bool { true }

      @objc private func tapped(_ tap: UITapGestureRecognizer) {
        guard keep, let sheet, !sheet.bounds.contains(tap.location(in: sheet)) else { return }
        onClose()
      }

      func presentationControllerShouldDismiss(_ controller: UIPresentationController) -> Bool { !keep }

      func presentationControllerDidAttemptToDismiss(_ controller: UIPresentationController) { onClose() }

      // SwiftUI is the real delegate: it still gets everything else.
      override func responds(to selector: Selector!) -> Bool {
        super.responds(to: selector) || system?.responds(to: selector) == true
      }

      override func forwardingTarget(for selector: Selector!) -> Any? { system }
    }
  }
#endif
