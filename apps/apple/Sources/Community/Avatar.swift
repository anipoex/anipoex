import SwiftUI

/// The first letter of the name when there is no picture.
struct Avatar: View {
  let name: String
  let url: String?
  var size: CGFloat = 40

  var body: some View {
    Cover(url: url, color: nil, height: size)
      .overlay {
        if url == nil { Text(name.prefix(1).uppercased()).font(.maple(.callout, .bold)).foregroundStyle(.secondary) }
      }
      .frame(width: size, height: size)
      .clipShape(.circle)
      .accessibilityHidden(true)
  }
}
