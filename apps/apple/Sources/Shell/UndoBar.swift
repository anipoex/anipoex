import Shared
import SwiftUI

/// Says what changed over the page for a while, with a way back.
struct UndoBar: ViewModifier {
  @Binding var said: Switched?
  let undo: () -> Void

  @Environment(\.accessibilityVoiceOverEnabled) private var spoken

  func body(content: Content) -> some View {
    content.overlay(alignment: .bottom) {
      ZStack {
        if let said {
          HStack(spacing: 16) {
            Text(said.text).font(.app(.callout)).lineLimit(2)
            Button {
              undo()
              self.said = nil
            } label: {
              Text(said.undo).font(.app(.callout, .bold)).padding(.vertical, 12).contentShape(.rect)
            }
            .buttonStyle(.plain)
            .foregroundStyle(.tint)
          }
          .padding(.horizontal, 20)
          .modifier(GlassCapsule())
          .padding(16)
          .transition(.move(edge: .bottom).combined(with: .opacity))
          .task(id: said) {
            AccessibilityNotification.Announcement("\(said.text). \(said.undo) is at the end of the page.").post()
            guard (try? await Task.sleep(for: .seconds(spoken ? 15 : 5))) != nil else { return }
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
