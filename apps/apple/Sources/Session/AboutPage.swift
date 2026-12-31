import Shared
import SwiftUI

struct AboutPage: View {
  let version: String

  var body: some View {
    Form {
      Section { LabeledContent("Version", value: version) }
      Section {
        link("Release notes", "doc.text", AppKt.RELEASE_NOTES)
        link("Source code", "chevron.left.forwardslash.chevron.right", AppKt.SOURCE_CODE)
      }
    }
  }

  private func link(_ title: String, _ symbol: String, _ address: String) -> some View {
    Link(destination: URL(string: address)!) {
      LabeledContent {
        Image(systemName: "arrow.up.right").accessibilityHidden(true)
      } label: {
        Label(title, systemImage: symbol)
      }
      .contentShape(.rect)
    }
    #if os(macOS)
      .buttonStyle(.plain)
    #endif
  }
}
