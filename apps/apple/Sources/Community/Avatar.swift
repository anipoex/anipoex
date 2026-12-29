import SwiftUI

/// The first letter of the name, or `letters`, until there is a picture.
struct Avatar: View {
  let name: String
  let url: String?
  var size: CGFloat = 40
  var letters: String?
  var shape = AnyShape(.circle)

  var body: some View {
    Cover(url: url, color: nil, height: size, letters: letters ?? name.prefix(1).uppercased())
      .frame(width: size, height: size)
      .clipShape(shape)
      .accessibilityHidden(true)
  }
}
