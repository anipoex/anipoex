import Shared
import SwiftUI

struct SyncSettingsSections: View {
  let model: SyncModel

  var body: some View {
    let state = model.state
    Section {
      if let account = state.account {
        GitHubRow(account: account, state: state, sync: model.sync)
        MenuPicker(
          title: "Check for changes", note: SyncKt.SYNC_MINUTES_NOTE,
          value: SyncKt.syncMinutesLabel(minutes: state.minutes),
          selection: Binding(get: { state.minutes }, set: { model.sync.every(minutes: $0) })
        ) {
          ForEach(SyncKt.syncMinutes.map(\.int32Value), id: \.self) {
            Text(SyncKt.syncMinutesLabel(minutes: $0)).tag($0)
          }
        }
      } else {
        LabeledContent {
          Button(app: "Connect") { _ = model.sync.connect() }
        } label: {
          Text("GitHub")
          Text("Not connected").font(.app(.footnote))
        }
      }
    } header: {
      HStack(spacing: 6) {
        Text("Sync")
        WhenItSyncs(moments: state.moments)
      }
    } footer: {
      Text(SyncKt.SYNC_NOTE).font(.app(.footnote)).foregroundStyle(Color.secondary)
    }
    if !state.devices.isEmpty {
      Section("Devices") {
        ForEach(state.devices, id: \.id) { device in
          DeviceRow(device: device, sync: model.sync)
        }
      }
    }
  }
}

private struct WhenItSyncs: View {
  let moments: String
  @State private var open = false

  var body: some View {
    Button {
      open = true
    } label: {
      Label(SyncKt.SYNC_HELP, systemImage: "info.circle").labelStyle(.iconOnly).contentShape(.rect)
    }
    .buttonStyle(.borderless)
    .popover(isPresented: $open) {
      VStack(alignment: .leading, spacing: 12) {
        Text(SyncKt.SYNC_HELP).font(.app(.subheadline, .semibold)).accessibilityAddTraits(.isHeader)
        Text(moments).font(.app(.subheadline))
      }
      .textCase(nil)
      .foregroundStyle(Color.primary)
      .fixedSize(horizontal: false, vertical: true)
      .frame(width: 300, alignment: .leading)
      .padding(16)
      .presentationCompactAdaptation(.popover)
    }
  }
}

private struct GitHubRow: View {
  let account: SyncAccount
  let state: SyncState
  let sync: any Sync
  @State private var asking: Confirm?

  var body: some View {
    HStack(spacing: 12) {
      Avatar(name: account.login, url: account.avatarUrl)
      VStack(alignment: .leading, spacing: 8) {
        VStack(alignment: .leading, spacing: 2) {
          Text(account.login)
          Text(state.status()).font(.app(.footnote))
            .foregroundStyle(state.busy || state.problem == nil ? Color.secondary : .red)
            .fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine)
        // Beside it, an iPhone leaves the problem a few letters a line.
        if state.revoked && !state.busy {
          Button(app: "Reconnect") { _ = sync.connect() }.buttonStyle(.borderless)
        }
      }
      Spacer(minLength: 0)
      if state.busy {
        ProgressView().controlSize(.small).accessibilityLabel("Syncing")
      }
      RowMenu(title: "Actions for \(account.login)") { actions }
    }
    .contentShape(.rect)
    .contextMenu { actions.labelStyle(.titleAndIcon) }
    .ask($asking) { _ = sync.disconnect() }
  }

  @ViewBuilder private var actions: some View {
    Button("Sync now", systemImage: "arrow.clockwise") { _ = sync.now() }.disabled(state.busy)
    if let gist = account.gistUrl.flatMap(URL.init(string:)) {
      Link(destination: gist) { Label("Open gist on GitHub", systemImage: "arrow.up.right.square") }
    }
    Button("Disconnect", systemImage: "icloud.slash", role: .destructive) { asking = SyncKt.disconnecting() }
  }
}

private struct DeviceRow: View {
  let device: SyncedDevice
  let sync: any Sync
  @State private var asking: Confirm?

  var body: some View {
    HStack(spacing: 12) {
      Label {
        VStack(alignment: .leading, spacing: 2) {
          Text(device.title)
          if let detail = device.detail() { Text(detail).font(.app(.footnote)).foregroundStyle(Color.secondary) }
        }
      } icon: {
        // As wide as the widest, so the titles line up.
        Image(systemName: symbol).frame(width: 32)
      }
      Spacer(minLength: 0)
      if device.current {
        Badge(text: "This device")
      } else {
        RowMenu(title: "Actions for \(device.title)") {
          Button("Forget", systemImage: "trash", role: .destructive) { asking = SyncKt.forgetting(device: device) }
        }
      }
    }
    .accessibilityElement(children: device.current ? .combine : .contain)
    .ask($asking) { _ = sync.forget(device: device) }
  }

  private var symbol: String {
    switch device.kind {
    case .phone: "iphone"
    case .tablet: "ipad"
    case .computer: "laptopcomputer"
    case .browser: "globe"
    default: "macbook.and.iphone"
    }
  }
}

/// The code to type on GitHub; it closes by itself once that is done.
struct ConnectSheet: View {
  let model: SyncModel
  @Environment(\.openURL) private var openURL
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    let connecting = model.state.connecting
    NavigationStack {
      ScrollView {
        VStack(alignment: .leading, spacing: 16) {
          Text("Enter this code on GitHub. It connects here by itself.").foregroundStyle(.secondary)
          Text(connecting?.code ?? "····-····")
            .font(.app(.title2, .semibold))
            .textSelection(.enabled)
            .accessibilityLabel(connecting?.code ?? "Loading code")
            .frame(maxWidth: .infinity)
            .padding(.vertical, 16)
            .background(.tint.opacity(0.15), in: .rect(cornerRadius: 16))
          if let problem = connecting?.problem {
            action("Try again") { _ = model.sync.connect() }
            Text(problem).foregroundStyle(.red)
          } else {
            action("Copy code and open GitHub") {
              guard let connecting, let code = connecting.code else { return }
              copy(code)
              if let url = connecting.address.flatMap(URL.init(string:)) { openURL(url) }
            }
            .disabled(connecting?.code == nil)
            HStack(spacing: 8) {
              ProgressView().controlSize(.small)
              Text("Waiting for GitHub…").foregroundStyle(.secondary)
            }
            .accessibilityElement(children: .combine)
          }
        }
        .font(.app(.callout))
        .padding(16)
      }
      .scrollBounceBehavior(.basedOnSize)
      .sheetTitle("Connect GitHub")
      .toolbar { ToolbarItem(placement: .cancellationAction) { Button(app: "Close") { dismiss() } } }
    }
    .onChange(of: connecting?.problem) { _, problem in
      if let problem { AccessibilityNotification.Announcement(problem).post() }
    }
    #if os(macOS)
      .frame(width: 400, height: 300)
    #else
      .presentationDetents([.height(340), .large])
    #endif
  }

  private func action(_ title: String, run: @escaping () -> Void) -> some View {
    Button(action: run) { Text(title).font(.app(.body, .medium)).frame(maxWidth: .infinity) }
      .buttonStyle(.borderedProminent)
      .buttonBorderShape(.capsule)
      .controlSize(.large)
  }
}
