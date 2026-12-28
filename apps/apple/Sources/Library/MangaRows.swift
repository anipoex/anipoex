import Shared
import SwiftUI

/// Sliding 2000 cards to a new order froze the app for almost half a second.
let slideLimit = 500

/// What a narrow library shows beside an open manga.
struct MangaRows: View {
  let manga: [MangaItem]
  let answer: Int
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
      .animation(reduceMotion || manga.count > slideLimit ? nil : .smooth, value: manga.map(\.id))
      // Its first report, before it is placed, would erase where the grid was.
      .modifier(TopOfList(count: manga.count) { if placed { onTop($0) } })
      .onAppear {
        let top = top()
        if !placed, manga.indices.contains(top), top > 0 { list.scrollTo(manga[top].id, anchor: .top) }
        placed = true
      }
      #if os(iOS)
        // Sliding and going to the top at once left the list blank for a moment.
        .id(answer)
        .transition(.opacity)
      #else
        .onChange(of: answer) { if let first = manga.first { list.scrollTo(first.id, anchor: .top) } }
      #endif
    }
    #if os(iOS)
      .animation(reduceMotion ? nil : .smooth(duration: 0.3), value: answer)
    #endif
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
