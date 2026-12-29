import Shared
import SwiftUI

/// Asks for the next page when it shows, and says why there isn't one.
struct ListEnd<Item: AnyObject, Empty: View>: View {
  let list: Paged<Item>
  let what: String
  let more: (_ tapped: Bool) -> Void
  @ViewBuilder let empty: Empty

  var body: some View {
    // Always a row, or nothing would be there to ask from.
    Group {
      if list.ended {
        if list.items.isEmpty { empty } else { Color.clear.frame(height: 1).accessibilityHidden(true) }
      } else if list.failed && list.items.isEmpty {
        EmptyPage(title: "Couldn't load \(what)", message: "AniList didn't answer. Check your connection and try again.") {
          Button(app: "Try again", font: .app(.subheadline)) { more(true) }
        }
      } else if list.failed || list.paused {
        HStack {
          if list.failed { Text("Couldn't load more \(what)").foregroundStyle(.secondary) }
          Button(list.failed ? "Try again" : "Load more") { more(true) }.buttonStyle(.borderless)
        }
        .frame(maxWidth: .infinity)
      } else {
        // Tall at first: a shorter page would scroll back when its tab changes.
        ProgressView().padding(16)
          .frame(maxWidth: .infinity, minHeight: list.items.isEmpty ? 600 : nil, alignment: .top)
          .task(id: Asked(count: list.items.count, loading: list.loading)) {
            if list.loading { return }
            // Until the rows just added slide this one away, it would ask for
            // page after page.
            if !list.items.isEmpty { try? await Task.sleep(for: .milliseconds(400)) }
            if !Task.isCancelled { more(false) }
          }
      }
    }
    .onChange(of: list.failed) { _, failed in
      if failed { AccessibilityNotification.Announcement("Couldn't load \(what)").post() }
    }
    .listRowBackground(Color.clear)
    .listRowSeparator(.hidden)
  }
}

private struct Asked: Equatable {
  let count: Int
  let loading: Bool
}
