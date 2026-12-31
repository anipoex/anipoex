import SwiftUI

/// Moves a row of a list the user orders, for who can't drag it.
struct MoveMenu: View {
  let name: String
  let at: Int
  let last: Int
  let onMove: (_ to: Int) -> Void

  var body: some View {
    RowMenu(title: "Move \(name)") {
      Button("Move up", systemImage: "arrow.up") { onMove(at - 1) }.disabled(at == 0)
      Button("Move down", systemImage: "arrow.down") { onMove(at + 1) }.disabled(at == last)
      Button("Move to top", systemImage: "arrow.up.to.line") { onMove(0) }.disabled(at == 0)
    }
  }
}

extension DynamicViewContent {
  func onMoveOne(_ move: @escaping (_ from: Int, _ to: Int) -> Void) -> some DynamicViewContent {
    onMove { from, to in
      guard let from = from.first else { return }
      // SwiftUI counts the moved row where it was.
      move(from, to > from ? to - 1 : to)
    }
  }
}
