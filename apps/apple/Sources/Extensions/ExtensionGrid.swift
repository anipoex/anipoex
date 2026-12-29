#if os(macOS)
  import AppKit
  import Shared
  import SwiftUI

  /// AppKit's grid, which recycles its cards: a fast scroll of `LazyVGrid` fell
  /// to 13 frames a second.
  struct ExtensionGrid: NSViewRepresentable {
    let sections: [ExtensionSection]
    let model: ExtensionsModel
    /// Another one starts at the top.
    let question: [String?]
    /// The window's toolbar, which the cards scroll under: AppKit doesn't see it here.
    let bar: CGFloat

    func makeCoordinator() -> Source { Source(self) }

    func makeNSView(context: Context) -> NSScrollView {
      let view = NSCollectionView()
      view.collectionViewLayout = layout()
      view.backgroundColors = [.clear]
      view.setAccessibilityLabel("Extensions")
      let scroll = NSScrollView()
      scroll.documentView = view
      scroll.hasVerticalScroller = true
      scroll.drawsBackground = false
      scroll.automaticallyAdjustsContentInsets = false
      context.coordinator.attach(view)
      return scroll
    }

    func updateNSView(_ scroll: NSScrollView, context: Context) {
      scroll.contentInsets.top = bar
      context.coordinator.show(self)
    }

    private func layout() -> NSCollectionViewLayout {
      NSCollectionViewCompositionalLayout { _, environment in
        let width = environment.container.effectiveContentSize.width - 32
        let columns = max(1, Int((width + ExtensionCard.gap) / (ExtensionCard.minWidth + ExtensionCard.gap)))
        let group = NSCollectionLayoutGroup.horizontal(
          layoutSize: .init(widthDimension: .fractionalWidth(1), heightDimension: .absolute(64)),
          subitem: .init(
            layoutSize: .init(
              widthDimension: .fractionalWidth(1 / CGFloat(columns)), heightDimension: .fractionalHeight(1))),
          count: columns)
        group.interItemSpacing = .fixed(ExtensionCard.gap)
        let section = NSCollectionLayoutSection(group: group)
        section.interGroupSpacing = ExtensionCard.gap
        section.contentInsets = .init(top: 0, leading: 16, bottom: 12, trailing: 16)
        section.boundarySupplementaryItems = [
          .init(
            layoutSize: .init(widthDimension: .fractionalWidth(1), heightDimension: .absolute(44)),
            elementKind: NSCollectionView.elementKindSectionHeader, alignment: .top)
        ]
        return section
      }
    }

    @MainActor
    final class Source {
      private var grid: ExtensionGrid
      private weak var view: NSCollectionView?
      private var data: NSCollectionViewDiffableDataSource<String, String>?

      init(_ grid: ExtensionGrid) { self.grid = grid }

      func attach(_ view: NSCollectionView) {
        self.view = view
        view.register(Item.self, forItemWithIdentifier: Item.id)
        view.register(
          Header.self, forSupplementaryViewOfKind: NSCollectionView.elementKindSectionHeader, withIdentifier: Header.id)
        data = .init(collectionView: view) { [weak self] view, path, _ in
          let item = view.makeItem(withIdentifier: Item.id, for: path)
          self?.draw(item, at: path)
          return item
        }
        data?.supplementaryViewProvider = { [weak self] view, kind, path in
          let header = view.makeSupplementaryView(ofKind: kind, withIdentifier: Header.id, for: path) as! Header
          self?.draw(header, at: path)
          return header
        }
      }

      func show(_ next: ExtensionGrid) {
        let asked = next.question != grid.question
        grid = next
        var snapshot = NSDiffableDataSourceSnapshot<String, String>()
        for section in next.sections {
          snapshot.appendSections([section.title])
          snapshot.appendItems(section.extensions.map(\.pkg))
        }
        let still = asked || view?.window == nil || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        data?.apply(snapshot, animatingDifferences: !still)
        guard let view else { return }
        if asked { view.scroll(NSPoint(x: 0, y: -next.bar)) }
        // The same extension, with another version or at work.
        for path in view.indexPathsForVisibleItems() {
          if let item = view.item(at: path) { draw(item, at: path) }
        }
        let kind = NSCollectionView.elementKindSectionHeader
        for path in view.indexPathsForVisibleSupplementaryElements(ofKind: kind) {
          if let header = view.supplementaryView(forElementKind: kind, at: path) { draw(header, at: path) }
        }
      }

      private func draw(_ item: NSCollectionViewItem, at path: IndexPath) {
        guard grid.sections.indices.contains(path.section) else { return }
        let extensions = grid.sections[path.section].extensions
        guard extensions.indices.contains(path.item) else { return }
        (item.view as? NSHostingView<ExtensionCard?>)?.rootView = ExtensionCard(
          item: extensions[path.item], model: grid.model)
      }

      private func draw(_ header: NSView?, at path: IndexPath) {
        guard grid.sections.indices.contains(path.section) else { return }
        (header as? Header)?.host.rootView = ExtensionsTitle(section: grid.sections[path.section], model: grid.model)
      }
    }

    private final class Item: NSCollectionViewItem {
      static let id = NSUserInterfaceItemIdentifier("extension")

      override func loadView() {
        let host = NSHostingView<ExtensionCard?>(rootView: nil)
        host.sizingOptions = []
        view = host
      }
    }

    private final class Header: NSView, NSCollectionViewElement {
      static let id = NSUserInterfaceItemIdentifier("title")
      let host = NSHostingView<ExtensionsTitle?>(rootView: nil)

      override init(frame: NSRect) {
        super.init(frame: frame)
        host.sizingOptions = []
        host.frame = bounds
        host.autoresizingMask = [.width, .height]
        addSubview(host)
      }

      required init?(coder: NSCoder) { nil }
    }
  }
#endif
