import ImageIO
import SwiftUI

/// Decoded covers, since `AsyncImage` keeps none and flashed on every scroll.
@MainActor private let decoded: NSCache<NSString, CGImage> = {
  let cache = NSCache<NSString, CGImage>()
  cache.totalCostLimit = 96 * 1024 * 1024
  return cache
}()

private let covers: URLSession = {
  let config = URLSessionConfiguration.default
  config.urlCache = URLCache(memoryCapacity: 0, diskCapacity: 256 * 1024 * 1024)
  // A cover's address changes with it: the saved one is good, also offline.
  config.requestCachePolicy = .returnCacheDataElseLoad
  return URLSession(configuration: config)
}()

struct Cover: View {
  let url: String?
  let color: String?
  /// In points, the longest side: decoding any larger wastes memory.
  let height: CGFloat
  /// Shows all of it, at its start, instead of filling the space.
  var whole = false

  @Environment(\.displayScale) private var scale
  @State private var loaded: (key: String, image: CGImage)?

  /// In steps, or dragging the divider would decode every cover again and again.
  private var pixels: Int { Int((height * scale / 160).rounded(.up)) * 160 }
  private var key: String { "\(pixels) \(url ?? "")" }

  var body: some View {
    Rectangle()
      .fill(whole ? AnyShapeStyle(.clear) : color.flatMap(Color.init(hex:)).map(AnyShapeStyle.init) ?? AnyShapeStyle(.quaternary))
      .overlay(alignment: whole ? .leading : .center) {
        // A recycled card still holds the cover of the manga before.
        if let image = decoded.object(forKey: key as NSString) ?? (loaded?.key == key ? loaded?.image : nil) {
          Image(decorative: image, scale: 1).resizable().aspectRatio(contentMode: whole ? .fit : .fill)
        }
      }
      .clipped()
      .task(id: key) {
        guard let url, decoded.object(forKey: key as NSString) == nil,
          let image = await load(url, pixels: pixels)
        else { return }
        decoded.setObject(image, forKey: key as NSString, cost: image.bytesPerRow * image.height)
        // Off screen by now: only the cache may hold it.
        if !Task.isCancelled { loaded = (key, image) }
      }
      .onDisappear { loaded = nil }
  }
}

/// Decoded here rather than on the first draw, off the main thread.
@concurrent private func load(_ url: String, pixels: Int) async -> CGImage? {
  guard let url = URL(string: url), let (data, _) = try? await covers.data(from: url),
    let source = CGImageSourceCreateWithData(data as CFData, nil)
  else { return nil }
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceShouldCacheImmediately: true,
    kCGImageSourceThumbnailMaxPixelSize: pixels,
  ]
  return CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary)
}

extension Color {
  init?(hex: String) {
    guard let value = UInt32(hex.dropFirst(), radix: 16) else { return nil }
    self.init(
      red: Double(value >> 16 & 0xFF) / 255, green: Double(value >> 8 & 0xFF) / 255,
      blue: Double(value & 0xFF) / 255)
  }
}
