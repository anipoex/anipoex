import ImageIO
import SwiftUI
import UniformTypeIdentifiers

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
  /// Shows all of it, at its start, instead of filling the space, and says
  /// when it can't.
  var whole = false
  /// Shown until there is a picture.
  var letters: String?
  /// Some hosts give the picture only with these.
  var headers: [String: String] = [:]

  @Environment(\.displayScale) private var scale
  @State private var loaded: (key: String, image: CGImage)?
  @State private var failed: String?

  /// In steps, or dragging the divider would decode every cover again and again.
  private var pixels: Int { Int((height * scale / 160).rounded(.up)) * 160 }
  private var key: String { "\(pixels) \(url ?? "")" }

  var body: some View {
    // A recycled card still holds the cover of the manga before.
    let image = decoded.object(forKey: key as NSString) ?? (loaded?.key == key ? loaded?.image : nil)
    Rectangle()
      // A logo with clear edges would show it as a border.
      .fill(whole || image != nil ? AnyShapeStyle(.clear) : color.flatMap(Color.init(hex:)).map(AnyShapeStyle.init) ?? AnyShapeStyle(.quaternary))
      .overlay(alignment: whole ? .leading : .center) {
        if let image {
          Image(decorative: image, scale: 1).resizable().aspectRatio(contentMode: whole ? .fit : .fill)
        } else if whole, failed == key {
          Text("This image didn't load. Open it on the web.").font(.app(.caption)).foregroundStyle(.secondary)
        } else if let letters {
          Text(letters).font(.app(.callout, .bold)).foregroundStyle(color == nil ? .secondary : .primary)
        }
      }
      .clipped()
      .task(id: key) {
        guard let url, image == nil else { return }
        // Another view with the same picture got it first.
        if let kept = decoded.object(forKey: key as NSString) {
          loaded = (key, kept)
          return
        }
        guard let image = await load(url, headers: headers, pixels: pixels) else {
          if !Task.isCancelled { failed = key }
          return
        }
        decoded.setObject(image, forKey: key as NSString, cost: image.bytesPerRow * image.height)
        // Off screen by now: only the cache may hold it.
        if !Task.isCancelled { loaded = (key, image) }
      }
      .onDisappear { loaded = nil }
  }
}

/// A copy of its own for the system, which takes the file away.
func coverFile(_ url: String) async -> URL? {
  guard let url = URL(string: url), let (data, response) = try? await covers.data(from: url),
    let type = response.mimeType.flatMap({ UTType(mimeType: $0) })?.preferredFilenameExtension
  else { return nil }
  let file = URL.temporaryDirectory.appending(path: "\(UUID().uuidString).\(type)")
  return (try? data.write(to: file)) == nil ? nil : file
}

/// Decoded here rather than on the first draw, off the main thread.
@concurrent private func load(_ url: String, headers: [String: String], pixels: Int) async -> CGImage? {
  guard let url = URL(string: url) else { return nil }
  var request = URLRequest(url: url)
  for (name, value) in headers { request.setValue(value, forHTTPHeaderField: name) }
  guard let (data, _) = try? await covers.data(for: request),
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

#if os(iOS)
  /// Small enough to travel inside a Live Activity's state.
  func smallCover(_ url: String) async -> Data? {
    guard let image = await load(url, headers: [:], pixels: 128).map(UIImage.init(cgImage:)) else { return nil }
    return [0.6, 0.4, 0.2].lazy.compactMap { image.jpegData(compressionQuality: $0) }.first { $0.count < 2000 }
  }
#endif

extension Color {
  init?(hex: String) {
    guard let value = UInt32(hex.dropFirst(), radix: 16) else { return nil }
    self.init(
      red: Double(value >> 16 & 0xFF) / 255, green: Double(value >> 8 & 0xFF) / 255,
      blue: Double(value & 0xFF) / 255)
  }
}
