import Shared
import SwiftUI

struct Badge: View {
  let text: String
  var tone = Tone.neutral

  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let fill = tone.fill(dark: scheme == .dark)
    Text(text).font(.app(.caption)).lineLimit(1).minimumScaleFactor(0.7)
      .foregroundStyle(fill == nil ? .primary : scheme == .dark && tone != .bad ? Color.black : .white)
      .padding(.horizontal, 6)
      .padding(.vertical, 2)
      .background(fill.map(AnyShapeStyle.init) ?? AnyShapeStyle(.fill.tertiary), in: .capsule)
  }
}

extension Tone {
  /// The system's green, blue and orange are too light under white text.
  func fill(dark: Bool) -> Color? {
    switch self {
    case .good: Color(hex: dark ? "#7BDB8F" : "#1B7F3B")
    case .info: Color(hex: dark ? "#9CCAFF" : "#0B61A4")
    case .warning: Color(hex: dark ? "#FFB86B" : "#8A5100")
    case .bad: .red
    default: nil
    }
  }
}
