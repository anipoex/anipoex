import Shared
import SwiftUI

/// For a grid that loads as it goes: what was read, and how to ask for more.
struct Paging {
  let found: Paged<MangaItem>
  let more: (_ tapped: Bool) -> Void
}

/// From these columns on, a cover is short of room for its marks.
let dense = 4

#if os(macOS)
  import AppKit

  private let gap: CGFloat = 8

  /// AppKit's grid: it recycles its cards, where `LazyVGrid` builds each one
  /// again. Its rows too: picking 2000 in a `List` froze it for six seconds.
  struct MangaGrid: NSViewRepresentable {
    let manga: [MangaItem]
    let answer: Int
    let options: ListOptions
    let asRows: Bool
    let width: CGFloat
    /// The window's toolbar, which the cards scroll under: AppKit doesn't see it here.
    let bar: CGFloat
    let open: Int?
    let top: () -> Int
    let onTop: (Int) -> Void
    let actions: CardActions
    var paging: Paging?

    func makeCoordinator() -> GridSource { GridSource(self) }

    func makeNSView(context: Context) -> NSScrollView {
      let view = GridView()
      view.source = context.coordinator
      view.collectionViewLayout = GridLayout()
      view.dataSource = context.coordinator
      view.register(CardItem.self, forItemWithIdentifier: CardItem.id)
      view.isSelectable = true
      view.backgroundColors = [.clear]
      view.setAccessibilityLabel("Manga")
      let scroll = NSScrollView()
      scroll.documentView = view
      scroll.hasVerticalScroller = true
      scroll.drawsBackground = false
      scroll.automaticallyAdjustsContentInsets = false
      scroll.contentInsets.top = bar
      scroll.contentView.postsBoundsChangedNotifications = true
      context.coordinator.attach(view, start: top())
      return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) { context.coordinator.show(self) }
  }

  @MainActor
  final class GridSource: NSObject, NSCollectionViewDataSource {
    private(set) var grid: MangaGrid
    private weak var view: GridView?
    /// Nil once the list is where it starts.
    private var start: Int?

    init(_ grid: MangaGrid) { self.grid = grid }

    var columns: Int {
      grid.asRows ? 1 : Int(grid.options.columns(width: Int32(grid.width), density: grid.options.density))
    }

    private var layout: GridLayout? { view?.collectionViewLayout as? GridLayout }

    func attach(_ view: GridView, start: Int) {
      self.view = view
      self.start = start
      NotificationCenter.default.addObserver(
        self, selector: #selector(scrolled), name: NSView.boundsDidChangeNotification,
        object: view.enclosingScrollView?.contentView)
    }

    func show(_ next: MangaGrid) {
      let before = grid
      if next.answer != before.answer {
        start = nil
        scroll(to: 0)
        view?.layoutSubtreeIfNeeded()
      }
      // Loads the old cards first, so the new ones have something to move from.
      let loaded = view?.numberOfItems(inSection: 0) == before.manga.count
      grid = next
      guard let view, let layout else { return }
      view.enclosingScrollView?.contentInsets.top = next.bar
      if layout.columns != columns || layout.title != next.options.title || layout.asRows != next.asRows {
        let top = layout.firstVisible
        layout.columns = columns
        layout.title = next.options.title
        layout.asRows = next.asRows
        layout.invalidateLayout()
        if layout.ready { scroll(to: top) }
      }
      if before.manga != next.manga {
        // The same manga stays first on screen, wherever the answer put it.
        let top = layout.firstVisible
        let first = before.manga.indices.contains(top) ? before.manga[top].id : nil
        let selected = view.selectionIndexPaths.first.map { before.manga[$0.item].id }
        let index = next.manga.firstIndex { $0.id == first }
        // One that also scrolls would move the cards twice.
        let still = top == 0 || index == nil || index == top
        if loaded, still, view.window != nil, !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion {
          if max(before.manga.count, next.manga.count) > slideLimit {
            fade()
          } else {
            slide(from: before.manga, to: next.manga)
          }
        } else {
          view.reloadData()
        }
        let kept = next.manga.firstIndex { $0.id == selected }
        view.selectionIndexPaths = kept.map { [IndexPath(item: $0, section: 0)] } ?? []
        if !still, let index { scroll(to: index) }
      }
      refresh()
    }

    private func fade() {
      let fade = CATransition()
      fade.duration = 0.3
      view?.superview?.layer?.add(fade, forKey: "fade")
      view?.reloadData()
    }

    private func slide(from old: [MangaItem], to new: [MangaItem]) {
      guard let view else { return }
      let path = { IndexPath(item: $0, section: 0) }
      let known = Dictionary(old.map { ($0.id, $0) }, uniquingKeysWith: { first, _ in first })
      NSAnimationContext.runAnimationGroup { context in
        context.duration = 0.3
        view.animator().performBatchUpdates {
          for change in new.map(\.id).difference(from: old.map(\.id)).inferringMoves() {
            switch change {
            case .remove(let at, _, nil): view.deleteItems(at: [path(at)])
            case .insert(let at, _, nil): view.insertItems(at: [path(at)])
            case .insert(let at, _, let from?): view.moveItem(at: path(from), to: path(at))
            case .remove: break
            }
          }
        }
      }
      let changed = new.indices.filter { at in known[new[at].id].map { $0 != new[at] } ?? false }
      if !changed.isEmpty { view.reloadItems(at: Set(changed.map(path))) }
    }

    /// Back to where the list was, once the grid is tall enough to get there.
    func arrived() {
      guard let start, let view, let layout, layout.ready else { return }
      guard view.frame.height >= layout.collectionViewContentSize.height else { return }
      view.scroll(NSPoint(x: 0, y: layout.offset(of: min(start, grid.manga.count - 1))))
      self.start = nil
    }

    var showsFocus: Bool { view?.keyed == true }

    /// Redraws the cards on screen.
    func refresh() {
      for item in view?.visibleItems() ?? [] { (item as? CardItem)?.draw() }
    }

    func manga(at path: IndexPath?) -> MangaItem? {
      path.flatMap { grid.manga.indices.contains($0.item) ? grid.manga[$0.item] : nil }
    }

    /// Where the keyboard starts: the open manga, or the first on screen.
    var entry: IndexPath? {
      let open = grid.manga.firstIndex { Int($0.id) == grid.open }
      return grid.manga.isEmpty ? nil : IndexPath(item: open ?? layout?.firstVisible ?? 0, section: 0)
    }

    private func scroll(to index: Int) {
      guard let view, let layout, grid.manga.indices.contains(index) else { return }
      view.layoutSubtreeIfNeeded()
      view.scroll(NSPoint(x: 0, y: layout.offset(of: index)))
    }

    @objc private func scrolled() {
      if start == nil, let layout, layout.ready { grid.onTop(layout.firstVisible) }
      reachedEnd()
    }

    /// Asks for the next page when the last row shows.
    func reachedEnd() {
      guard let paging = grid.paging, let view, let layout, layout.ready else { return }
      let found = paging.found
      if found.loading || found.failed || found.paused || found.ended { return }
      // Until the last page is laid out, its end isn't the grid's.
      guard view.numberOfItems(inSection: 0) == found.items.count else { return }
      let end = layout.collectionViewContentSize.height - layout.itemSize.height
      if view.visibleRect.maxY > end { paging.more(false) }
    }

    func collectionView(_ view: NSCollectionView, numberOfItemsInSection section: Int) -> Int {
      grid.manga.count
    }

    func collectionView(_ view: NSCollectionView, itemForRepresentedObjectAt path: IndexPath) -> NSCollectionViewItem {
      let item = view.makeItem(withIdentifier: CardItem.id, for: path) as! CardItem
      item.source = self
      item.manga = manga(at: path)
      item.draw()
      return item
    }
  }

  final class GridView: NSCollectionView, NSMenuItemValidation {
    weak var source: GridSource?

    override func layout() {
      if let grid = collectionViewLayout as? GridLayout, grid.stale { grid.invalidateLayout() }
      super.layout()
      source?.arrived()
      source?.reachedEnd()
    }

    /// A click marks the card already: the ring is for who moves with the keys.
    private(set) var keyed = false

    override func mouseDown(with event: NSEvent) {
      keyed = false
      super.mouseDown(with: event)
      let path = indexPathForItem(at: convert(event.locationInWindow, from: nil))
      guard let source, let path, let manga = source.manga(at: path) else { return }
      let actions = source.grid.actions
      if event.modifierFlags.contains(.shift) {
        actions.range(to: manga.id)
      } else if event.modifierFlags.contains(.command) {
        // AppKit takes a second one out of its own selection, where the keys start.
        selectionIndexPaths = [path]
        actions.toggle(manga.id)
      } else {
        actions.tap(manga.id, full: event.clickCount == 2)
      }
    }

    override func keyDown(with event: NSEvent) {
      keyed = true
      guard let source, let manga = source.manga(at: selectionIndexPaths.first) else {
        return super.keyDown(with: event)
      }
      switch event.keyCode {
      case 36, 76: source.grid.actions.tap(manga.id)
      case 49: source.grid.actions.toggle(manga.id)
      default:
        super.keyDown(with: event)
        // Like Mail: moving along the rows opens them.
        let next = source.manga(at: selectionIndexPaths.first)
        if source.grid.asRows, !source.grid.actions.selection.active, let next, next.id != manga.id {
          source.grid.actions.tap(next.id)
        }
      }
    }

    override func selectAll(_ sender: Any?) { source?.grid.actions.all() }

    /// AppKit turns Select All off in a grid whose own selection is of one.
    func validateMenuItem(_ item: NSMenuItem) -> Bool { true }

    override func becomeFirstResponder() -> Bool {
      keyed = NSApp.currentEvent?.type == .keyDown
      defer {
        if selectionIndexPaths.isEmpty, let entry = source?.entry { selectionIndexPaths = [entry] }
        DispatchQueue.main.async { [weak source] in source?.refresh() }
      }
      return super.becomeFirstResponder()
    }

    override func resignFirstResponder() -> Bool {
      defer { DispatchQueue.main.async { [weak source] in source?.refresh() } }
      return super.resignFirstResponder()
    }
  }

  /// Equal cards in rows: their height is that of the tallest kind.
  final class GridLayout: NSCollectionViewFlowLayout {
    var columns = 1
    var title = TitlePosition.split
    var asRows = false
    private var measured: (width: CGFloat, title: TitlePosition, asRows: Bool)?

    var ready: Bool { measured != nil }

    var firstVisible: Int {
      guard ready, let y = collectionView?.enclosingScrollView?.contentView.bounds.minY else { return 0 }
      return max(0, Int(((y + bar - sectionInset.top) / (itemSize.height + minimumLineSpacing)).rounded())) * columns
    }

    func offset(of index: Int) -> CGFloat {
      CGFloat(index / columns) * (itemSize.height + minimumLineSpacing) - bar
    }

    private var gutter: CGFloat { asRows ? 8 : 16 }

    private var bar: CGFloat { collectionView?.enclosingScrollView?.contentInsets.top ?? 0 }

    /// The clip's width counts: a scroller that is always shown takes some.
    private var cell: CGFloat? {
      guard let width = collectionView?.enclosingScrollView?.contentView.bounds.width, width > 2 * gutter
      else { return nil }
      return ((width - 2 * gutter - gap * CGFloat(columns - 1)) / CGFloat(columns)).rounded(.down)
    }

    /// The pane was resized since the cards were measured.
    var stale: Bool { cell != nil && cell != measured?.width }

    override func prepare() {
      if let cell, stale || measured?.title != title || measured?.asRows != asRows {
        sectionInset = NSEdgeInsets(top: asRows ? 4 : 12, left: gutter, bottom: asRows ? 4 : 12, right: gutter)
        minimumInteritemSpacing = gap
        minimumLineSpacing = asRows ? 0 : title == .over ? gap : 20
        itemSize = NSSize(width: cell, height: asRows ? 78 : MangaCard.height(width: cell, title: title))
        measured = (cell, title, asRows)
      }
      super.prepare()
    }

    override func shouldInvalidateLayout(forBoundsChange bounds: NSRect) -> Bool {
      bounds.width != collectionView?.bounds.width
    }

    /// Without it a new width keeps the cards at their old size.
    override func invalidationContext(forBoundsChange bounds: NSRect) -> NSCollectionViewLayoutInvalidationContext {
      let context = super.invalidationContext(forBoundsChange: bounds)
      (context as? NSCollectionViewFlowLayoutInvalidationContext)?.invalidateFlowLayoutDelegateMetrics = true
      return context
    }
  }

  final class CardItem: NSCollectionViewItem {
    static let id = NSUserInterfaceItemIdentifier("manga")

    weak var source: GridSource?
    var manga: MangaItem?
    private var host: NSHostingView<Card>? { view as? NSHostingView<Card> }

    override var isSelected: Bool { didSet { if isSelected != oldValue { draw() } } }

    override func loadView() {
      let host = NSHostingView(rootView: Card())
      host.sizingOptions = []
      view = host
    }

    func draw() {
      guard let source, let manga else { return }
      let grid = source.grid
      let focused = isSelected && view.window?.firstResponder === collectionView && source.showsFocus
      host?.rootView = Card(
        manga: manga, title: grid.asRows ? nil : grid.options.title, marked: grid.open == Int(manga.id),
        focused: focused,
        dense: source.columns >= dense,
        actions: grid.actions)
    }

    struct Card: View {
      var manga: MangaItem?
      /// Nil for a row.
      var title: TitlePosition? = .split
      var marked = false
      var focused = false
      var dense = false
      var actions: CardActions?

      var body: some View {
        if let manga, let actions {
          let picked = actions.picked?.contains(manga.id)
          Group {
            if let title {
              GeometryReader { cell in
                MangaCard(
                  manga: manga, title: title, width: cell.size.width, marked: marked, picked: picked, dense: dense)
              }
            } else {
              row(manga, picked)
            }
          }
          .overlay {
            if focused {
              RoundedRectangle(cornerRadius: title == nil ? 10 : MangaCard.radius + 4)
                .strokeBorder(.tint, lineWidth: 2)
                .padding(title == nil ? 0 : -4)
            }
          }
          .accessibilityElement(children: .combine)
          .accessibilityAddTraits(marked || picked == true ? [.isButton, .isSelected] : .isButton)
          .accessibilityAction { actions.tap(manga.id) }
          .contextMenu { CardMenu(manga: manga, actions: actions) }
          .accented()
        }
      }

      private func row(_ manga: MangaItem, _ picked: Bool?) -> some View {
        HStack {
          MangaRow(manga: manga)
          Spacer(minLength: 0)
          if let picked { PickMark(picked: picked) }
        }
        .padding(.horizontal, 8)
        .frame(maxHeight: .infinity)
        .background(
          marked || picked == true ? AnyShapeStyle(.tint.opacity(0.25)) : AnyShapeStyle(.clear),
          in: .rect(cornerRadius: 10)
        )
        .contentShape(.rect)
      }
    }
  }
#endif
