#if os(macOS)
  import Shared
  import SwiftUI

  /// A bar on the Dock's icon while something goes on. The Mac also slows down an
  /// app nobody looks at, unless it says it is busy.
  @MainActor
  final class OffScreen {
    private var busy: (any NSObjectProtocol)?
    private var shown: Double?

    init(_ ongoing: OngoingWork) {
      ongoing.watch { [weak self] in self?.take($0) }
    }

    private func take(_ now: [Ongoing]) {
      if now.isEmpty {
        busy.map(ProcessInfo.processInfo.endActivity)
        busy = nil
      } else if busy == nil {
        busy = ProcessInfo.processInfo.beginActivity(
          options: .userInitiatedAllowingIdleSystemSleep, reason: "Scanning or downloading")
      }
      show(now.lazy.compactMap(\.whole).first?.doubleValue)
    }

    private func show(_ progress: Double?) {
      // In hundredths: every change draws the icon again.
      let next = progress.map { ($0 * 100).rounded() / 100 }
      guard next != shown else { return }
      shown = next
      let tile = NSApplication.shared.dockTile
      tile.contentView = next.map { NSHostingView(rootView: DockIcon(progress: $0)) }
      tile.display()
    }
  }

  private struct DockIcon: View {
    let progress: Double

    var body: some View {
      Image(nsImage: NSApplication.shared.applicationIconImage).resizable()
        .overlay(alignment: .bottom) {
          GeometryReader { space in
            Capsule().fill(.black.opacity(0.6))
            Capsule().fill(.white).padding(2)
              .frame(width: max(space.size.height, space.size.width * progress))
          }
          .frame(height: 14).padding(.horizontal, 20).padding(.bottom, 18)
        }
    }
  }
#endif
