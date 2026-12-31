import Shared
import SwiftUI

/// Sliding 2000 cards to a new order froze the app for almost half a second.
let slideLimit = 500

#if os(iOS)
  /// What a narrow library shows beside an open manga.
  struct MangaRows: View {
    let manga: [MangaItem]
    let answer: Int
    let open: Int?
    let top: () -> Int
    let onTop: (Int) -> Void
    let actions: CardActions

    @State private var placed = false
    /// Entering edit mode, the list empties its own selection and reports it.
    @State private var settled = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var selecting: Bool { actions.selection.active }

    private var selection: Binding<Set<Int32>> {
      Binding(
        get: { actions.picked ?? Set(open.map { [Int32($0)] } ?? []) },
        set: { next in
          guard selecting == settled else { return }
          if selecting || next.count > 1 { actions.pick(next) } else if let id = next.first { actions.tap(id) }
        })
    }

    var body: some View {
      ScrollViewReader { list in
        List(manga, id: \.id, selection: selection) { item in
          MangaRow(manga: item)
            .frame(maxWidth: .infinity, alignment: .leading)
            .contentShape(.rect)
            .contextMenu { CardMenu(manga: item, actions: actions) }
            // The system's solid blue leaves the gray line unreadable, and its
            // white text would be lost on this one.
            .foregroundStyle(Color(.label), Color(.secondaryLabel))
            .listRowBackground(
              open == Int(item.id) || actions.picked?.contains(item.id) == true
                ? Accent.shared.color.opacity(0.15) : nil)
        }
        .listStyle(.plain)
        .environment(\.editMode, .constant(selecting ? .active : .inactive))
        .onChange(of: selecting, initial: true) { Task { settled = selecting } }
        .animation(reduceMotion || manga.count > slideLimit ? nil : .smooth, value: manga.map(\.id))
        // Its first report, before it is placed, would erase where the grid was.
        .modifier(TopOfList(count: manga.count) { if placed { onTop($0) } })
        .onAppear {
          let top = top()
          if !placed, manga.indices.contains(top), top > 0 { list.scrollTo(manga[top].id, anchor: .top) }
          placed = true
        }
        // Sliding and going to the top at once left the list blank for a moment.
        .id(answer)
        .transition(.opacity)
      }
      .animation(reduceMotion ? nil : .smooth(duration: 0.3), value: answer)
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
#endif
