import Shared
import SwiftUI

/// Every page of Settings with what it is set to.
struct SettingsIndexPage: View {
  let model: SettingsModel
  let session: SessionModel

  var body: some View {
    Form {
      Section { account }
      ForEach(SettingsGroup.entries, id: \.title) { group in
        Section(group.title) {
          ForEach(group.pages(signedIn: session.signedIn), id: \.title) { page in
            let value = model.values[page] ?? ""
            row(page, title: page.title, line: value.isEmpty ? page.note : value) { Tile(page: page) }
              .badge(page == .activity ? badge : nil)
          }
        }
      }
    }
    .formStyle(.grouped)
    .pageTitle("Settings")
    .modifier(WhileShown(start: model.watchValues))
  }

  @ViewBuilder private var account: some View {
    if let signedIn = session.state as? SessionStateSignedIn {
      row(.account, title: signedIn.viewer?.name ?? "Signed in", line: "AniList") {
        if let viewer = signedIn.viewer {
          Avatar(name: viewer.name, url: viewer.avatarUrl, size: Tile.size)
        } else {
          Tile(page: .account)
        }
      }
    } else {
      row(
        .account, title: "AniList", line: session.problem ?? "Sign in to see your library",
        failed: session.problem != nil
      ) { Tile(page: .account) }
    }
  }

  private var badge: Text? {
    guard model.badge > 0 else { return nil }
    return Text("\(model.badge)").font(.app(.subheadline, .medium))
      .accessibilityLabel(ActivityRowsKt.unsent(count: Int32(model.badge)))
  }

  private func row(
    _ page: SettingsPage, title: String, line: String?, failed: Bool = false, @ViewBuilder icon: () -> some View
  ) -> some View {
    NavigationLink(value: SettingsStep.page(page)) {
      HStack(spacing: 12) {
        icon()
        VStack(alignment: .leading, spacing: 2) {
          Text(title)
          if let line {
            Text(line).font(.app(.footnote)).lineLimit(2)
              .foregroundStyle(failed ? AnyShapeStyle(.red) : AnyShapeStyle(.secondary))
          }
        }
      }
    }
  }
}

/// The page's icon as the system's Settings draw theirs.
private struct Tile: View {
  static let size: CGFloat = 30
  let page: SettingsPage

  var body: some View {
    Image(systemName: page.symbol).font(.system(size: 15)).foregroundStyle(.white)
      .frame(width: Self.size, height: Self.size)
      .background(Color(hex: page.tint) ?? .gray, in: .rect(cornerRadius: 7))
      .accessibilityHidden(true)
  }
}

extension SettingsPage {
  fileprivate var symbol: String {
    switch self {
    case .activity: "waveform.path.ecg"
    case .stats: "chart.bar.fill"
    case .appearance: "paintbrush.fill"
    case .home: "house.fill"
    case .sync: "arrow.triangle.2.circlepath"
    case .sources: "text.magnifyingglass"
    case .downloads: "arrow.down.circle.fill"
    case .about: "info.circle.fill"
    default: "person.fill"
    }
  }

  fileprivate var tint: String {
    switch self {
    case .activity: "#007AFF"
    case .stats: "#FF9500"
    case .appearance: "#AF52DE"
    case .home: "#34C759"
    case .sync: "#5856D6"
    case .sources: "#FF2D55"
    case .downloads: "#30B0C7"
    default: "#8E8E93"
    }
  }
}
