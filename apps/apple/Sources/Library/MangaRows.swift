import Shared
import SwiftUI

/// What a narrow library shows beside an open manga.
struct MangaRows: View {
  let manga: [MangaItem]
  let open: Int?
  let top: () -> Int
  let onTop: (Int) -> Void
  let onOpen: (Int32) -> Void

  /// Like Mail: moving the selection opens the manga beside the list.
  private var selection: Binding<Int32?> {
    Binding(get: { open.map(Int32.init) }, set: { if let id = $0 { onOpen(id) } })
  }

  var body: some View {
    ScrollViewReader { list in
      List(manga, id: \.id, selection: selection) { MangaRow(manga: $0) }
        .listStyle(.plain)
        .modifier(TopOfList(count: manga.count, onTop: onTop))
        .onAppear {
          let top = top()
          if manga.indices.contains(top), top > 0 { list.scrollTo(manga[top].id, anchor: .top) }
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
