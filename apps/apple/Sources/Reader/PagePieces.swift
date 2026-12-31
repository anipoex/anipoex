import ImageIO
import Shared
import SwiftUI

#if os(macOS)
  typealias NativeView = NSView
#else
  typealias NativeView = UIView
#endif

/// In the drawn image's pixels: under the 8,192 every GPU here takes as one texture.
private let pieceHeight = 4096

/// Of the next piece, under it: scaled, the edge between two would show.
private let overlap = 2

/// An image is drawn no wider than this, or than the screen if it is wider.
private let sharpest = 2048

/// One page of the strip, with only the pieces near the screen in memory.
@MainActor
final class PageView: NativeView {
  private let index: Int
  private let model: ReaderModel
  /// Its height over its width, or nil when it failed.
  private let onSettle: (Double?) -> Void
  private var image: PageImage?
  private var pieces: [Int: CALayer] = [:]
  /// Of its height, from 0 to 1.
  private var near: ClosedRange<Double> = 0...0
  private var width = 0
  private var loading: Task<Void, Never>?
  private var drawing: Task<Void, Never>?
  private var notice: NativeView?
  private(set) var failed = false
  /// Its Retry was pressed: how it ends is said.
  private var asked = false

  init(index: Int, model: ReaderModel, onSettle: @escaping (Double?) -> Void) {
    self.index = index
    self.model = model
    self.onSettle = onSettle
    super.init(frame: .zero)
    clipsToBounds = true
    #if os(macOS)
      wantsLayer = true
      setAccessibilityElement(true)
      setAccessibilityRole(.image)
    #endif
    load()
  }

  required init?(coder: NSCoder) { fatalError("Made in code only") }

  var drawn: Bool { image != nil && !failed }

  func load() {
    loading?.cancel()
    failed = false
    tell()
    loading = Task { [weak self, model, index] in
      do {
        let image = try await PageImage.open(await model.image(index))
        guard !Task.isCancelled, let self else { return }
        self.image = image
        onSettle(Double(image.height) / Double(image.width))
        draw()
      } catch {
        if !Task.isCancelled { self?.fail() }
      }
    }
  }

  /// `width` in the screen's pixels.
  func show(_ near: ClosedRange<Double>, width: Int) {
    self.near = near
    self.width = width
    draw()
  }

  func leave() {
    loading?.cancel()
    drawing?.cancel()
    removeFromSuperview()
  }

  private func fail() {
    failed = true
    for piece in pieces.values { piece.removeFromSuperlayer() }
    pieces = [:]
    tell()
    say()
    onSettle(nil)
  }

  /// Asks for the whole list again: the addresses of its images expire.
  private func retry() async {
    asked = true
    if await !model.reload() { say() }
  }

  private func say() {
    guard asked else { return }
    asked = false
    #if os(iOS)
      // The button that had the focus is gone.
      if !failed { return UIAccessibility.post(notification: .layoutChanged, argument: self) }
    #endif
    let end = failed ? "Couldn't load page \(index + 1)" : "Page \(index + 1) loaded"
    AccessibilityNotification.Announcement(end).post()
  }

  private func draw() {
    guard let image, width > 0, !failed else { return }
    let size = image.drawn(for: width)
    let last = (size.height - 1) / pieceHeight
    func piece(_ at: Double) -> Int { min(max(Int(at * Double(size.height)) / pieceHeight, 0), last) }
    let wanted = piece(near.lowerBound)...piece(near.upperBound)
    for (at, layer) in pieces where !wanted.contains(at) {
      layer.removeFromSuperlayer()
      pieces[at] = nil
    }
    guard drawing == nil, let next = wanted.first(where: { pieces[$0] == nil }) else { return }
    drawing = Task { [weak self] in
      let made = try? await image.piece(next, of: size)
      guard !Task.isCancelled, let self else { return }
      drawing = nil
      guard let made else { return fail() }
      add(made, at: next)
      draw()
    }
  }

  private func add(_ made: CGImage, at index: Int) {
    let piece = CALayer()
    piece.contents = made
    // An edge smoothed on its own would show as a line.
    piece.edgeAntialiasingMask = []
    piece.zPosition = CGFloat(index)
    pieces[index] = piece
    #if os(macOS)
      layer?.addSublayer(piece)
    #else
      layer.addSublayer(piece)
    #endif
    place()
    tell()
    say()
  }

  private func place() {
    notice?.frame = bounds
    guard let image else { return }
    let total = CGFloat(image.drawn(for: width).height)
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    for (at, piece) in pieces {
      guard let rows = (piece.contents as! CGImage?)?.height else { continue }
      let top = CGFloat(at * pieceHeight) / total * bounds.height
      piece.frame = CGRect(x: 0, y: top, width: bounds.width, height: CGFloat(rows) / total * bounds.height)
    }
    CATransaction.commit()
  }

  /// Says that it is on its way or that it failed, until there is something to see.
  private func tell() {
    let number = index + 1
    let name = failed ? nil : drawn ? "Page \(number)" : "Loading page \(number)"
    #if os(macOS)
      setAccessibilityElement(!failed)
      setAccessibilityLabel(name)
    #else
      isAccessibilityElement = !failed
      accessibilityLabel = name
      accessibilityTraits = failed ? .none : .image
    #endif
    notice?.removeFromSuperview()
    notice = nil
    guard pieces.isEmpty else { return }
    let notice = hosted(PageNotice(number: number, failed: failed) { [weak self] in await self?.retry() })
    notice.frame = bounds
    addSubview(notice)
    self.notice = notice
  }

  #if os(macOS)
    override var isFlipped: Bool { true }

    override func layout() {
      super.layout()
      place()
    }
  #else
    override func layoutSubviews() {
      super.layoutSubviews()
      place()
    }
  #endif
}

@MainActor func hosted(_ view: some View) -> NativeView {
  #if os(macOS)
    let host = NSHostingView(rootView: view.accented())
    host.sizingOptions = []
    host.safeAreaRegions = []
    return host
  #else
    let host = UIHostingConfiguration { view.accented() }.margins(.all, 0).makeContentView()
    host.insetsLayoutMarginsFromSafeArea = false
    return host
  #endif
}

private struct PageNotice: View {
  let number: Int
  let failed: Bool
  let onRetry: () async -> Void

  @State private var asking = false

  var body: some View {
    VStack(spacing: 12) {
      if failed {
        Text(asking ? "Loading page \(number)…" : "Couldn't load page \(number)").font(.app(.callout))
          .foregroundStyle(.secondary)
        Button {
          asking = true
          Task {
            await onRetry()
            asking = false
          }
        } label: {
          Text("Retry").font(.app(.body)).opacity(asking ? 0 : 1).overlay {
            if asking { ProgressView().controlSize(.small) }
          }
        }
        .buttonStyle(.bordered)
        .disabled(asking)
      } else {
        ProgressView()
      }
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .background(.fill.quaternary)
  }
}

private struct PageImage: Sendable {
  struct Size { let width: Int, height: Int }

  let url: URL
  let width: Int
  let height: Int

  @concurrent static func open(_ address: String?) async throws -> PageImage {
    guard let address, let url = URL(string: address), let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let about = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
      let width = about[kCGImagePropertyPixelWidth] as? Int, let height = about[kCGImagePropertyPixelHeight] as? Int,
      width > 0, height > 0
    else { throw CocoaError(.fileReadCorruptFile) }
    return PageImage(url: url, width: width, height: height)
  }

  func drawn(for screen: Int) -> Size {
    let across = min(width, max(screen, sharpest))
    return Size(width: across, height: max(height * across / width, 1))
  }

  @concurrent func piece(_ index: Int, of size: Size) async throws -> CGImage {
    let top = index * pieceHeight
    let rows = min(pieceHeight + overlap, size.height - top)
    guard let source = CGImageSourceCreateWithURL(url as CFURL, nil),
      let whole = CGImageSourceCreateImageAtIndex(source, 0, [kCGImageSourceShouldCache: false] as CFDictionary),
      let context = CGContext(
        data: nil, width: size.width, height: rows, bitsPerComponent: 8, bytesPerRow: 0,
        space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipFirst.rawValue)
    else { throw CocoaError(.fileReadCorruptFile) }
    context.interpolationQuality = .high
    context.setFillColor(gray: 1, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: size.width, height: rows))
    // Core Graphics counts from the bottom.
    context.draw(whole, in: CGRect(x: 0, y: top + rows - size.height, width: size.width, height: size.height))
    guard let piece = context.makeImage() else { throw CocoaError(.fileReadTooLarge) }
    return piece
  }
}
