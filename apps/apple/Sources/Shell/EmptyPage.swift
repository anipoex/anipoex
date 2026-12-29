import Shared
import SwiftUI

/// What a page says when it has nothing to show, in its middle.
struct EmptyPage<Actions: View>: View {
  let title: String
  let message: String
  @ViewBuilder let actions: Actions

  @State private var face = FaceKt.randomFace()
  @ScaledMetric private var size: CGFloat = 48

  var body: some View {
    VStack(spacing: 12) {
      Group {
        Text(face).font(.system(size: size)).lineLimit(1).fixedSize().accessibilityHidden(true)
        Text(title).font(.maple(.headline, .bold))
        Text(message).font(.maple(.caption))
      }
      .foregroundStyle(.secondary)
      Group { actions }.modifier(MainAction()).controlSize(.small)
    }
    .multilineTextAlignment(.center)
    .padding(16)
    .frame(maxWidth: .infinity, maxHeight: .infinity)
  }
}

private struct MainAction: ViewModifier {
  func body(content: Content) -> some View {
    if #available(iOS 26, macOS 26, *) {
      content.buttonStyle(.glassProminent)
    } else {
      content.buttonStyle(.borderedProminent)
    }
  }
}
