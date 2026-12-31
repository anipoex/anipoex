import Shared
import SwiftUI

/// Says what changed over the page for a while, with a way back.
struct UndoBar: ViewModifier {
  @Binding var said: Said?
  /// Of a tab bar this page draws under the notice.
  var bar: CGFloat = 0
  let undo: () -> Void

  @Environment(\.accessibilityVoiceOverEnabled) private var spoken

  func body(content: Content) -> some View {
    content.overlay(alignment: .bottom) {
      ZStack {
        if let said {
          HStack(spacing: 16) {
            Text(said.text).font(.app(.callout)).lineLimit(4).padding(.vertical, 12)
            if let action = said.undo {
              Button {
                undo()
                self.said = nil
              } label: {
                Text(action).font(.app(.callout, .bold)).padding(.vertical, 12).contentShape(.rect)
              }
              .buttonStyle(.plain)
              .foregroundStyle(.tint)
            }
          }
          .padding(.horizontal, 20)
          .modifier(GlassCapsule())
          .padding(16)
          .padding(.bottom, bar)
          .transition(.move(edge: .bottom).combined(with: .opacity))
          .task(id: said) {
            let way = said.undo.map { ". \($0) is at the end of the page." } ?? ""
            AccessibilityNotification.Announcement(said.text + way).post()
            guard (try? await Task.sleep(for: .seconds(spoken ? 15 : 10))) != nil else { return }
            self.said = nil
          }
        }
      }
      .animation(.snappy, value: said)
    }
    // Its wait ends with the page, and the next one would say it again.
    .onDisappear { said = nil }
  }
}

struct GlassCapsule: ViewModifier {
  func body(content: Content) -> some View {
    if #available(iOS 26, macOS 26, *) {
      content.glassEffect(.regular, in: .capsule)
    } else {
      content.background(.regularMaterial, in: .capsule)
    }
  }
}
