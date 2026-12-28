import Shared
import SwiftUI

/// What a narrow library shows beside an open manga.
struct MangaRows: View {
  let manga: [MangaItem]
  let open: Int?
  let top: () -> Int
  let onTop: (Int) -> Void
  let onOpen: (Int32) -> Void

  @State private var placed = false
  @Environment(\.accessibilityReduceMotion) private var reduceMotion

  /// Like Mail: moving the selection opens the manga beside the list.
  private var selection: Binding<Int32?> {
    Binding(get: { open.map(Int32.init) }, set: { if let id = $0 { onOpen(id) } })
  }

  var body: some View {
    ScrollViewReader { list in
      List(manga, id: \.id, selection: selection) { item in
        MangaRow(manga: item)
          #if os(iOS)
            // The system's solid blue leaves the gray line unreadable, and its
            // white text would be lost on this one.
            .foregroundStyle(Color(.label), Color(.secondaryLabel))
            .listRowBackground(open == Int(item.id) ? Color.accentColor.opacity(0.15) : nil)
          #endif
      }
      .listStyle(.plain)
      .animation(reduceMotion ? nil : .smooth, value: manga.map(\.id))
      // Its first report, before it is placed, would erase where the grid was.
      .modifier(TopOfList(count: manga.count) { if placed { onTop($0) } })
      .onAppear {
        let top = top()
        if !placed, manga.indices.contains(top), top > 0 { list.scrollTo(manga[top].id, anchor: .top) }
        placed = true
      }
    }
  }
}

/// Which item is first on screen: the grid and the rows each go on from there.
struct TopOfList: ViewModifier {
  let count: Int
  let onTop: (Int) -> Void

  func body(content: Content) -> some View {
    content.onScrollGeometryChange(for: Int.self) { scroll in
      guard scroll.contentSize.height > 0 else { return 0 }
      let hidden = (scroll.contentOffset.y + scroll.contentInsets.top) / scroll.contentSize.height
      return max(0, Int((hidden * CGFloat(count)).rounded()))
    } action: { _, top in
      onTop(top)
    }
  }
}
