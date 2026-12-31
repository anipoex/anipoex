import Shared
import SwiftUI

/// Beyond this the pages stop growing with the window.
private let column: CGFloat = 800

/// How far down hides the controls.
private let hideAfter: CGFloat = 80

/// Every page of the chapter and its end, laid out by hand: SwiftUI's lazy stack can't zoom.
@MainActor
final class StripContent: NativeView {
  let model: ReaderModel
  private let count: Int
  private let strip: Strip
  private var list: Int32
  private var pages: [Int: PageView] = [:]
  /// Some page could be read: a chapter with none hasn't been.
  private var read = false
  private var end: NativeView?
  private var endHeight: CGFloat = 0
  private(set) var spot: Spot
  private var last: CGFloat = 0
  private var down: CGFloat = 0
  /// Its height changed, and with it where the place is.
  var onLay: () -> Void = {}
  /// A double tap, where.
  var onZoom: (CGPoint) -> Void = { _ in }

  init(model: ReaderModel, state: ReaderState) {
    self.model = model
    count = Int(state.pages)
    list = state.list
    strip = Strip(pages: state.pages)
    spot = model.reader.spot
    super.init(frame: .zero)
    let end = hosted(
      // As tall as it needs, whatever the height it is given.
      ChapterEnd(model: model).fixedSize(horizontal: false, vertical: true)
        .onGeometryChange(for: CGFloat.self, of: \.size.height) { [weak self] in self?.end(is: $0) }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top))
    addSubview(end)
    self.end = end
  }

  required init?(coder: NSCoder) { fatalError("Made in code only") }

  #if os(macOS)
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }
  #endif

  var height: CGFloat { strip.height + endHeight }

  /// Where the kept place is.
  var y: CGFloat { strip.y(spot: spot) }

  var across: CGFloat = 0 {
    didSet {
      guard across != oldValue else { return }
      strip.width = min(across, column)
      lay()
    }
  }

  /// The list was asked for again: those that failed can be too.
  func update(_ state: ReaderState) {
    guard state.list != list else { return }
    list = state.list
    for page in pages.values where page.failed { page.load() }
  }

  /// `area` is what the screen shows, in here; `top` where the bar ends.
  func show(_ area: CGRect, top: CGFloat, scale: CGFloat, moved: Bool) {
    guard strip.width > 0, area.height > 0 else { return }
    if moved { move(to: top, scale: scale) }
    last = top
    let from = area.minY - area.height
    let to = area.maxY + area.height
    let some = strip.between(from: from, to: to)
    let wanted = Int(some.first)...Int(some.last)
    for (index, page) in pages where !wanted.contains(index) {
      page.leave()
      pages[index] = nil
    }
    for index in wanted {
      let page = pages[index] ?? add(index)
      let frame = page.frame
      func part(_ y: CGFloat) -> Double { min(max((y - frame.minY) / max(frame.height, 1), 0), 1) }
      page.show(part(from)...part(to), width: Int(frame.width * pixels))
    }
    let seen = pages.filter { $0.value.frame.intersects(area) }
    if read, area.maxY > strip.height, !seen.isEmpty || area.minY >= strip.height,
      seen.allSatisfy({ $0.value.drawn || $0.value.failed })
    {
      model.reader.ended()
    }
  }

  private func move(to top: CGFloat, scale: CGFloat) {
    spot = strip.at(y: top)
    if model.page != Int(spot.page) { model.page = Int(spot.page) }
    model.reader.scrolled(spot: spot)
    let by = (top - last) * scale
    down = by < 0 ? 0 : down + by
    if top <= 0 {
      down = 0
      if !model.controls { model.controls = true }
    } else if down > hideAfter, model.controls, !spoken {
      model.controls = false
    }
  }

  private func add(_ index: Int) -> PageView {
    let page = PageView(index: index, model: model) { [weak self] ratio in
      if let ratio {
        self?.strip.measured(index: Int32(index), ratio: ratio)
        self?.read = true
      }
      self?.lay()
    }
    pages[index] = page
    listen(page)
    addSubview(page)
    place(page, index)
    return page
  }

  private func end(is height: CGFloat) {
    guard height != endHeight else { return }
    endHeight = height
    lay()
  }

  private func lay() {
    for (index, page) in pages { place(page, index) }
    end?.frame = CGRect(x: (across - strip.width) / 2, y: strip.height, width: strip.width, height: endHeight)
    onLay()
  }

  private func place(_ page: PageView, _ index: Int) {
    let top = strip.top(index: Int32(index))
    let bottom = index + 1 < count ? strip.top(index: Int32(index + 1)) : strip.height
    page.frame = CGRect(x: (across - strip.width) / 2, y: top, width: strip.width, height: bottom - top)
  }

  @objc private func toggle(_ tap: Tap) {
    guard (tap.view as? PageView)?.failed == false else { return }
    down = 0
    model.controls.toggle()
  }

  @objc private func zoom(_ tap: Tap) {
    if (tap.view as? PageView)?.failed == false { onZoom(tap.location(in: self)) }
  }

  #if os(macOS)
    private typealias Tap = NSClickGestureRecognizer

    /// A second click undoes the first's change, so neither waits.
    private func listen(_ page: PageView) {
      page.addGestureRecognizer(Tap(target: self, action: #selector(toggle)))
      let twice = Tap(target: self, action: #selector(zoom))
      twice.numberOfClicksRequired = 2
      page.addGestureRecognizer(twice)
    }

    private var pixels: CGFloat { window?.backingScaleFactor ?? 2 }
    private var spoken: Bool { NSWorkspace.shared.isVoiceOverEnabled }
  #else
    private typealias Tap = UITapGestureRecognizer

    private func listen(_ page: PageView) {
      let once = Tap(target: self, action: #selector(toggle))
      let twice = Tap(target: self, action: #selector(zoom))
      twice.numberOfTapsRequired = 2
      once.require(toFail: twice)
      page.addGestureRecognizer(once)
      page.addGestureRecognizer(twice)
    }

    private var pixels: CGFloat { traitCollection.displayScale }
    /// Hidden, the bar would take the way back with it.
    private var spoken: Bool { UIAccessibility.isVoiceOverRunning }
  #endif
}

#if os(macOS)
  struct PageStrip: NSViewRepresentable {
    let model: ReaderModel
    let state: ReaderState
    /// The window's toolbar, which the pages scroll under.
    let bar: CGFloat

    func makeNSView(context: Context) -> StripScroll { StripScroll(StripContent(model: model, state: state)) }

    func updateNSView(_ view: StripScroll, context: Context) {
      view.bar = bar
      view.content.update(state)
    }
  }

  final class StripScroll: NSScrollView {
    let content: StripContent
    private var placing = false

    var bar: CGFloat = 0 {
      didSet {
        guard bar != oldValue else { return }
        contentInsets.top = bar
        settle()
      }
    }

    init(_ content: StripContent) {
      self.content = content
      super.init(frame: .zero)
      automaticallyAdjustsContentInsets = false
      drawsBackground = false
      hasVerticalScroller = true
      hasHorizontalScroller = true
      autohidesScrollers = true
      allowsMagnification = true
      minMagnification = 1
      maxMagnification = ZoomKt.MAX_SCALE
      documentView = content
      contentView.postsBoundsChangedNotifications = true
      NotificationCenter.default.addObserver(
        self, selector: #selector(scrolled), name: NSView.boundsDidChangeNotification, object: contentView)
      content.onLay = { [weak self] in self?.settle() }
      content.onZoom = { [weak self] at in
        guard let self else { return }
        let still = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        (still ? self : animator()).setMagnification(ZoomKt.nextScale(scale: magnification), centeredAt: at)
      }
    }

    required init?(coder: NSCoder) { fatalError("Made in code only") }

    override func viewDidMoveToWindow() {
      super.viewDidMoveToWindow()
      window?.makeFirstResponder(content)
    }

    /// The arrows and the page keys are the system's own.
    override func keyDown(with event: NSEvent) {
      switch event.specialKey {
      case .home: jump(to: -inset)
      case .end: jump(to: content.height - contentView.bounds.height)
      default:
        guard event.charactersIgnoringModifiers == " " else { return super.keyDown(with: event) }
        if event.modifierFlags.contains(.shift) { pageUp(nil) } else { pageDown(nil) }
      }
    }

    private func jump(to y: CGFloat) {
      contentView.scroll(to: CGPoint(x: contentView.bounds.minX, y: max(y, -inset)))
      reflectScrolledClipView(contentView)
    }

    override func tile() {
      super.tile()
      content.across = contentView.frame.width
    }

    /// The content at its height, with the kept place where it was.
    private func settle() {
      guard content.across > 0 else { return }
      placing = true
      content.setFrameSize(CGSize(width: content.across, height: content.height))
      let x = contentView.bounds.minX
      contentView.scroll(
        to: contentView.constrainBoundsRect(
          CGRect(origin: CGPoint(x: x, y: content.y - inset), size: contentView.bounds.size)
        ).origin)
      reflectScrolledClipView(contentView)
      placing = false
      show(moved: false)
    }

    /// The bar's height, in the content's own points.
    private var inset: CGFloat { bar / magnification }

    @objc private func scrolled() { if !placing { show(moved: true) } }

    private func show(moved: Bool) {
      let area = contentView.bounds
      content.show(area, top: area.minY + inset, scale: magnification, moved: moved)
    }
  }
#else
  struct PageStrip: UIViewRepresentable {
    let model: ReaderModel
    let state: ReaderState
    let bar: CGFloat

    func makeUIView(context: Context) -> StripScroll { StripScroll(StripContent(model: model, state: state)) }

    func updateUIView(_ view: StripScroll, context: Context) {
      view.bar = bar
      view.content.update(state)
    }
  }

  final class StripScroll: UIScrollView, UIScrollViewDelegate {
    let content: StripContent
    private let edge = EdgeSwipe()
    private var placing = false

    /// The most it has been at this width: the pages must not jump as it hides.
    var bar: CGFloat = 0 {
      didSet {
        if bar > contentInset.top { settle() }
      }
    }

    init(_ content: StripContent) {
      self.content = content
      super.init(frame: .zero)
      contentInsetAdjustmentBehavior = .never
      minimumZoomScale = 1
      maximumZoomScale = ZoomKt.MAX_SCALE
      delegate = self
      addSubview(content)
      edge.addTarget(self, action: #selector(back))
      addGestureRecognizer(edge)
      edge.delegate = edge
      // A pinch can start at the edge too.
      edge.maximumNumberOfTouches = 1
      content.onLay = { [weak self] in self?.settle() }
      content.onZoom = { [weak self] in self?.zoom(at: $0) }
    }

    required init?(coder: NSCoder) { fatalError("Made in code only") }

    override func layoutSubviews() {
      super.layoutSubviews()
      guard bounds.width > 0, content.across != bounds.width else { return }
      contentInset.top = 0
      content.across = bounds.width
    }

    /// The content at its height, with the kept place where it was.
    private func settle() {
      guard content.across > 0 else { return }
      placing = true
      contentInset.top = max(contentInset.top, bar)
      contentInset.bottom = safeAreaInsets.bottom
      verticalScrollIndicatorInsets = contentInset
      let size = CGSize(width: content.across, height: content.height)
      content.bounds.size = size
      contentSize = CGSize(width: size.width * zoomScale, height: size.height * zoomScale)
      content.center = CGPoint(x: contentSize.width / 2, y: contentSize.height / 2)
      let lowest = max(contentSize.height + contentInset.bottom - bounds.height, -contentInset.top)
      let y = min(content.y * zoomScale - contentInset.top, lowest)
      // Set only when it changes, as a fling would end.
      if abs(contentOffset.y - y) > 0.5 { contentOffset.y = y }
      placing = false
      show(moved: false)
    }

    private func zoom(at point: CGPoint) {
      let scale = ZoomKt.nextScale(scale: zoomScale)
      let size = CGSize(width: bounds.width / scale, height: bounds.height / scale)
      let area = CGRect(origin: CGPoint(x: point.x - size.width / 2, y: point.y - size.height / 2), size: size)
      zoom(to: area, animated: !UIAccessibility.isReduceMotionEnabled)
    }

    @objc private func back() {
      guard edge.state == .ended, !content.model.controls, edge.translation(in: self).x > 0 else { return }
      if edge.translation(in: self).x > bounds.width / 3 || edge.velocity(in: self).x > 300 {
        content.model.reader.close()
      }
    }

    func viewForZooming(in scrollView: UIScrollView) -> UIView? { content }

    func scrollViewDidScroll(_ scrollView: UIScrollView) {
      // Turning moves it before the pages have their new width.
      if !placing, content.across == bounds.width { show(moved: true) }
    }

    private func show(moved: Bool) {
      let area = CGRect(
        x: contentOffset.x / zoomScale, y: contentOffset.y / zoomScale, width: bounds.width / zoomScale,
        height: bounds.height / zoomScale)
      content.show(area, top: area.minY + contentInset.top / zoomScale, scale: zoomScale, moved: moved)
    }
  }

  /// The system turns its own swipe back off while the bar is hidden.
  /// shortcut: the page doesn't follow the finger, until UIKit lets that swipe stay on
  private final class EdgeSwipe: UIPanGestureRecognizer, UIGestureRecognizerDelegate {
    private var start = CGPoint.zero

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
      super.touchesBegan(touches, with: event)
      start = location(in: nil)
      if location(in: view).x - (view?.bounds.minX ?? 0) > 30 { state = .failed }
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent) {
      let at = location(in: nil)
      if state == .possible, abs(at.y - start.y) > at.x - start.x { state = .failed }
      super.touchesMoved(touches, with: event)
    }

    /// Making the pages' drag wait for this one stopped it for good.
    func gestureRecognizer(_: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith _: UIGestureRecognizer) -> Bool {
      true
    }
  }
#endif
