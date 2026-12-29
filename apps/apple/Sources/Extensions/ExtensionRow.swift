import Shared
import SwiftUI

/// Its main action at the end; all of them in its menu.
struct ExtensionRow: View {
  let item: Extension
  let model: ExtensionsModel

  @Environment(\.colorScheme) private var scheme

  var body: some View {
    HStack(spacing: 12) {
      Avatar(
        name: item.name, url: item.icon, letters: item.initials, color: item.tint(dark: scheme == .dark),
        shape: AnyShape(.rect(cornerRadius: 9)))
      VStack(alignment: .leading, spacing: 2) {
        Text(item.name).font(.app(.body)).lineLimit(1)
        if item.operation == nil {
          badges
        } else {
          Text(item.details).font(.app(.caption)).foregroundStyle(.secondary)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
      .accessibilityElement(children: .combine)
      trailing
    }
    .contentShape(.rect)
    .contextMenu { actions }
  }

  private var badges: some View {
    HStack(spacing: 6) {
      Badge(text: item.language.code.uppercased())
      if item.nsfw { Badge(text: "18+", warns: true) }
      Badge(text: item.versions)
    }
    .accessibilityElement()
    .accessibilityLabel(item.details)
  }

  @ViewBuilder private var trailing: some View {
    if item.operation != nil {
      // The text under the name says which.
      ProgressView().controlSize(.small).accessibilityHidden(true)
    } else if !item.installed {
      Button(app: "Install", font: .app(.callout, .bold)) { _ = model.catalog.install(pkg: item.pkg) }
        .buttonStyle(.bordered).modifier(Pill()).accessibilityLabel("Install \(item.name)")
    } else if item.hasUpdate {
      Button(app: "Update", font: .app(.callout, .bold)) { _ = model.catalog.update(pkg: item.pkg) }
        .buttonStyle(.borderedProminent).modifier(Pill()).accessibilityLabel("Update \(item.name)")
    } else {
      RowMenu(title: "Actions for \(item.name)") { actions }
    }
  }

  private var actions: some View {
    Group {
      if item.operation == nil {
        if !item.installed {
          Button("Install", systemImage: "arrow.down.circle") { _ = model.catalog.install(pkg: item.pkg) }
        } else if item.hasUpdate {
          Button("Update", systemImage: "arrow.clockwise") { _ = model.catalog.update(pkg: item.pkg) }
        }
      }
      if let website = item.website.flatMap(URL.init(string:)) {
        Link(destination: website) { Label("Open website", systemImage: "safari") }
      }
      if item.installed, item.operation == nil {
        Button("Uninstall", systemImage: "trash", role: .destructive) { model.leaving = item }
      }
    }
    .labelStyle(.titleAndIcon)
  }
}

private struct Badge: View {
  let text: String
  var warns = false

  var body: some View {
    Text(text).font(.app(.caption)).foregroundStyle(warns ? .white : .primary).lineLimit(1).minimumScaleFactor(0.7)
      .padding(.horizontal, 6)
      .padding(.vertical, 2)
      .background(warns ? AnyShapeStyle(.red) : AnyShapeStyle(.fill.tertiary), in: .capsule)
  }
}

/// A row on its own, for a grid.
struct ExtensionCard: View {
  static let minWidth: CGFloat = 340
  static let gap: CGFloat = 8

  let item: Extension
  let model: ExtensionsModel

  var body: some View {
    ExtensionRow(item: item, model: model)
      .padding(12)
      .background(.fill.quaternary, in: .rect(cornerRadius: 12))
  }
}

private struct Pill: ViewModifier {
  func body(content: Content) -> some View {
    content.buttonBorderShape(.capsule).controlSize(.small).fixedSize()
  }
}

/// The three dots at the end of a row.
struct RowMenu<Actions: View>: View {
  let title: String
  @ViewBuilder let actions: Actions

  var body: some View {
    Menu {
      actions
    } label: {
      Label(title, systemImage: "ellipsis").labelStyle(.iconOnly)
        #if os(iOS)
          .frame(width: 44, height: 44)
          .contentShape(.rect)
        #endif
    }
    #if os(macOS)
      .menuStyle(.borderlessButton).menuIndicator(.hidden)
    #endif
    .fixedSize()
  }
}
