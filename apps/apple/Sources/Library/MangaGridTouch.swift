#if os(iOS)
  import Shared
  import SwiftUI

  private let gutter: CGFloat = 16
  private let gap: CGFloat = 8

  struct MangaGrid: View {
    let manga: [MangaItem]
    let answer: Int
    let options: ListOptions
    let width: CGFloat
    let open: Int?
    let top: () -> Int
    let onTop: (Int) -> Void
    let onOpen: (Int32, _ full: Bool) -> Void

    @State private var position = ScrollPosition(idType: Int32.self)
    @State private var placed = false
    @State private var cursor: Int?
    /// A tap marks the card already: the ring is for who moves with the keys.
    @State private var keyed = false
    @FocusState private var focused: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var columns: Int { Int(options.columns(width: Int32(width), density: options.density)) }
    private var cell: CGFloat {
      max(0, (width - 2 * gutter - gap * CGFloat(columns - 1)) / CGFloat(columns))
    }

    var body: some View {
      ScrollView {
        LazyVGrid(
          columns: Array(repeating: GridItem(.fixed(cell), spacing: gap, alignment: .top), count: columns), spacing: 20
        ) {
          ForEach(manga, id: \.id) { item in
            Button {
              cursor = Int(item.id)
              keyed = false
              focused = true
              onOpen(item.id, false)
            } label: {
              MangaCard(manga: item, title: options.title, width: cell, marked: open == Int(item.id))
            }
            .buttonStyle(.plain)
            .overlay {
              if focused, cursor == Int(item.id), keyed || cursor != open {
                RoundedRectangle(cornerRadius: MangaCard.radius + 4).strokeBorder(.tint, lineWidth: 2).padding(-4)
              }
            }
            .accessibilityAddTraits(open == Int(item.id) ? .isSelected : [])
          }
        }
        .animation(reduceMotion || manga.count > slideLimit ? nil : .smooth, value: manga.map(\.id))
        .padding(.horizontal, gutter)
        .padding(.vertical, 12)
      }
      .scrollPosition($position)
      // As in `MangaRows`: the first report comes before the list is placed.
      .modifier(TopOfList(count: manga.count) { if placed { onTop($0) } })
      .onChange(of: answer) { position.scrollTo(edge: .top) }
      .onAppear {
        if !placed, let first, top() > 0 { position.scrollTo(id: first.id, anchor: .top) }
        placed = true
      }
      // Not `.activate`: like any list, Tab reaches it whatever the system setting.
      .focusable()
      .focused($focused)
      .focusEffectDisabled()
      .onChange(of: focused) { if focused, index == nil { cursor = open ?? first.map { Int($0.id) } } }
      .onKeyPress(.leftArrow) { move(-1) }
      .onKeyPress(.rightArrow) { move(1) }
      .onKeyPress(.upArrow) { move(-columns) }
      .onKeyPress(.downArrow) { move(columns) }
      .onKeyPress(.return) {
        guard let cursor else { return .ignored }
        onOpen(Int32(cursor), false)
        return .handled
      }
    }

    private var first: MangaItem? {
      let top = top()
      return manga.indices.contains(top) ? manga[top] : manga.first
    }

    private var index: Int? { manga.firstIndex { Int($0.id) == cursor } }

    private func move(_ by: Int) -> KeyPress.Result {
      keyed = true
      let next = (index ?? -by) + by
      guard manga.indices.contains(next) else { return .handled }
      cursor = Int(manga[next].id)
      position.scrollTo(id: manga[next].id)
      return .handled
    }
  }
#endif
