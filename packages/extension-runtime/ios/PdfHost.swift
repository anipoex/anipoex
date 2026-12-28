import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// The runtime's `PdfRenderer` (`pdf*`, PdfRenderer.kt), on a file by its path.
enum PdfHost {
  static func answer(_ method: String, _ argsJson: String) -> String {
    do {
      let args = (try JSONSerialization.jsonObject(with: Data(argsJson.utf8))) as? [String: Any] ?? [:]
      return ChallengeHost.envelope(["result": try call(method, args)])
    } catch {
      return ChallengeHost.envelope(["error": (error as? PdfError)?.message ?? error.localizedDescription])
    }
  }

  // Opened each time: Core Graphics reads only the parts it draws.
  private static func call(_ method: String, _ args: [String: Any]) throws -> Any {
    guard let document = CGPDFDocument(URL(fileURLWithPath: args["path"] as? String ?? "") as CFURL) else {
      throw PdfError(message: "File not in PDF format or corrupted")
    }
    guard document.isUnlocked else { throw PdfError(message: "Password required") }
    if method == "pdfPages" { return document.numberOfPages }
    // Core Graphics counts pages from 1.
    guard let page = document.page(at: (args["index"] as? Int ?? -1) + 1) else { throw PdfError(message: "Invalid page index") }
    let box = page.getBoxRect(.cropBox).size
    let size = page.rotationAngle % 180 == 0 ? box : CGSize(width: box.height, height: box.width)
    if method == "pdfSize" { return [size.width, size.height] }
    return try render(page, size, width: args["width"] as? Int ?? 0, height: args["height"] as? Int ?? 0)
  }

  private static func render(_ page: CGPDFPage, _ size: CGSize, width: Int, height: Int) throws -> String {
    guard let space = CGColorSpace(name: CGColorSpace.sRGB),
          let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: space,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
      throw PdfError(message: "Could not make a \(width)×\(height) bitmap")
    }
    context.scaleBy(x: CGFloat(width) / size.width, y: CGFloat(height) / size.height)
    // Turns the page and moves its crop box to 0,0; it never enlarges, so the
    // scale above does.
    context.concatenate(page.getDrawingTransform(.cropBox, rect: CGRect(origin: .zero, size: size), rotate: 0, preserveAspectRatio: true))
    context.clip(to: page.getBoxRect(.cropBox))
    context.drawPDFPage(page)
    let png = NSMutableData()
    guard let image = context.makeImage(),
          let destination = CGImageDestinationCreateWithData(png, UTType.png.identifier as CFString, 1, nil) else {
      throw PdfError(message: "Could not draw the page")
    }
    CGImageDestinationAddImage(destination, image, nil)
    guard CGImageDestinationFinalize(destination) else { throw PdfError(message: "Could not draw the page") }
    return png.base64EncodedString()
  }
}

private struct PdfError: Error {
  let message: String
}
