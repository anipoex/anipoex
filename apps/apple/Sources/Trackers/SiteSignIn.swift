import Shared
import SwiftUI

/// On its own; the tracking sheet has it as a page.
struct SiteSignInSheet: View {
  let model: TrackerModel

  var body: some View {
    NavigationStack { SiteSignInPage(model: model) { model.signingIn = false } }
      #if os(macOS)
        .frame(width: 440, height: 260)
      #else
        .presentationDetents([.medium, .large])
      #endif
  }
}

/// Done once the account is in, or on Cancel; gone before that, it keeps nothing.
struct SiteSignInPage: View {
  let model: TrackerModel
  let onDone: () -> Void

  @State private var name = ""
  @State private var password = ""
  @FocusState private var focus: Field?

  private enum Field { case name, password }

  var body: some View {
    let busy = model.state.signingIn
    Form {
      Section {
        TextField("Username", text: $name).textContentType(.username).autocorrectionDisabled()
          #if os(iOS)
            .textInputAutocapitalization(.never)
          #endif
          .focused($focus, equals: .name)
          .submitLabel(.next)
          .onSubmit { focus = .password }
        SecureField("Password", text: $password).textContentType(.password)
          .focused($focus, equals: .password)
          .submitLabel(.go)
          .onSubmit(send)
      } footer: {
        VStack(alignment: .leading, spacing: 8) {
          if let problem = model.state.problem { Text(problem).foregroundStyle(.red) }
          Text("Your password goes only to MangaUpdates and isn't kept. The sign-in stays on this device.")
            // Or it dims twice: a footer is secondary already.
            .foregroundStyle(Color.secondary)
        }
        .font(.app(.footnote))
        .frame(maxWidth: .infinity, alignment: .leading)
      }
    }
    .formStyle(.grouped)
    .sheetTitle("Sign in to MangaUpdates", lines: 2)
    .navigationBarBackButtonHidden()
    .toolbar {
      ToolbarItem(placement: .cancellationAction) { Button(app: "Cancel") { onDone() } }
      ToolbarItem(placement: .confirmationAction) {
        if busy {
          ProgressView().controlSize(.small).accessibilityLabel("Signing in")
        } else {
          Button(app: "Sign in", action: send).disabled(!ready)
        }
      }
    }
    // The Mac ignores a focus asked for in `onAppear`.
    .task {
      name = model.state.name ?? ""
      focus = name.isEmpty ? .name : .password
    }
    .onChange(of: model.state.problem) { _, problem in
      guard let problem else { return }
      AccessibilityNotification.Announcement(problem).post()
      focus = .password
    }
    .onChange(of: model.state.name != nil && !model.state.expired) { _, signedIn in if signedIn { onDone() } }
    .onDisappear { model.tracker.stopSignIn() }
  }

  private var ready: Bool { !name.trimmingCharacters(in: .whitespaces).isEmpty && !password.isEmpty }

  private func send() {
    if ready && !model.state.signingIn { model.tracker.signIn(name: name, password: password) }
  }
}

/// The user's account there.
struct SiteAccountSection: View {
  let model: TrackerModel
  let onSignOut: () -> Void

  var body: some View {
    let state = model.state
    Section("Also send saves to") {
      LabeledContent {
        HStack {
          // A lapsed one can be given up too.
          if state.name != nil {
            Button(app: "Sign out") { onSignOut() }.accessibilityLabel("Sign out of MangaUpdates")
          }
          if state.name == nil || state.expired {
            Button(app: "Sign in") { model.signingIn = true }.accessibilityLabel("Sign in to MangaUpdates")
          }
        }
        #if os(iOS)
          // Or the row would press them both.
          .buttonStyle(.borderless)
        #endif
      } label: {
        Text("MangaUpdates")
        Text(line).font(.app(.footnote)).foregroundStyle(state.expired ? .red : Color.secondary)
      }
    }
  }

  private var line: String {
    guard let name = model.state.name else { return "Your saves can go to your list there too" }
    return model.state.expired ? "Sign in again as \(name) to send what waits" : "Signed in as \(name)"
  }
}
